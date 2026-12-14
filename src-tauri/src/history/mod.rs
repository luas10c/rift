pub mod db;
pub mod masking;

use crate::config::{self, AppConfig, HistoryConfig};
use crate::history::db::{
    HistoryDatabase, HistoryListFilter, HistoryListPage, HistoryRecord, HistoryStats,
    NewHistoryEntry,
};
use crate::history::masking::{
    extract_sql_context, mask_sensitive_sql, scrub_credentials_text, truncate_sql,
};
use log::{info, warn};
use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, RecvTimeoutError, SyncSender};
use std::sync::{Arc, Mutex, RwLock};
use std::thread;
use tauri::{AppHandle, Emitter, State};
use time::{Duration, OffsetDateTime};

pub const HISTORY_CHANGED_EVENT: &str = "history://changed";
pub const HISTORY_WARNING_EVENT: &str = "history://warning";
const BATCH_SIZE: usize = 32;
const PRUNE_EVERY_INSERTS: usize = 200;

#[derive(Debug, Clone)]
pub struct QueryExecutionEvent {
    pub executed_at: String,
    pub connection_id: Option<String>,
    pub connection: Option<String>,
    pub host: Option<String>,
    pub database: Option<String>,
    pub sql: String,
    pub duration_ms: i64,
    pub rows: Option<i64>,
    pub status: &'static str,
    pub error: Option<String>,
    pub source: Option<String>,
    pub internal: bool,
}

enum WriterCommand {
    Insert(Box<NewHistoryEntry>),
    Flush(mpsc::Sender<()>),
    PruneNow(mpsc::Sender<Result<usize, String>>),
    ToggleFavorite(i64, mpsc::Sender<Result<HistoryRecord, String>>),
    DeleteIds(Vec<i64>, mpsc::Sender<Result<usize, String>>),
    Clear(bool, mpsc::Sender<Result<usize, String>>),
    Shutdown,
}

type PendingOnChanged = Box<dyn FnMut(usize) + Send + 'static>;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum HistoryInitState {
    Pending,
    Ready,
    Failed,
}

pub struct HistoryState {
    pub db_path: PathBuf,
    settings: Arc<RwLock<HistoryConfig>>,
    sender: Mutex<Option<SyncSender<WriterCommand>>>,
    reader: Mutex<Option<HistoryDatabase>>,
    init_warning: Mutex<Option<String>>,
    writer_handle: Mutex<Option<thread::JoinHandle<()>>>,
    init_state: Mutex<HistoryInitState>,
    pending_on_changed: Mutex<Option<PendingOnChanged>>,
    app_handle: Option<AppHandle>,
}

impl Drop for HistoryState {
    fn drop(&mut self) {
        if let Ok(mut guard) = self.sender.lock() {
            if let Some(tx) = guard.take() {
                let _ = tx.send(WriterCommand::Shutdown);
            }
        }
        if let Ok(mut h) = self.writer_handle.lock() {
            if let Some(handle) = h.take() {
                let _ = handle.join();
            }
        }
    }
}

fn flush_batch_with<F>(
    writer_db: &mut HistoryDatabase,
    batch: &mut Vec<NewHistoryEntry>,
    settings: &Arc<RwLock<HistoryConfig>>,
    inserts_since_prune: &mut usize,
    last_prune_at: &mut OffsetDateTime,
    on_changed: &mut F,
) where
    F: FnMut(usize),
{
    if batch.is_empty() {
        return;
    }
    let count = batch.len();
    match writer_db.insert_batch(batch) {
        Ok(_) => {
            *inserts_since_prune += count;
            on_changed(count);
        }
        Err(err) => {
            warn!("History async write batch failed ({count} items dropped): {err}");
        }
    }
    batch.clear();

    let should_prune = *inserts_since_prune >= PRUNE_EVERY_INSERTS
        || (OffsetDateTime::now_utc() - *last_prune_at) >= Duration::hours(24);
    if should_prune {
        if let Ok(cfg) = settings.read() {
            if let Err(err) = writer_db.prune_retention(
                cfg.max_records,
                cfg.max_age_days,
                OffsetDateTime::now_utc(),
            ) {
                warn!("Periodic history retention pruning failed: {err}");
            }
        }
        *inserts_since_prune = 0;
        *last_prune_at = OffsetDateTime::now_utc();
    }
}

fn run_prune_now(
    writer_db: &mut HistoryDatabase,
    settings: &Arc<RwLock<HistoryConfig>>,
) -> Result<usize, String> {
    settings
        .read()
        .map_err(|_| "settings poisoned".to_string())
        .and_then(|cfg| {
            writer_db
                .prune_retention(cfg.max_records, cfg.max_age_days, OffsetDateTime::now_utc())
                .map_err(|e| e.to_string())
        })
}

/// Handles every non-Insert command on the writer thread. Returns `false`
/// when the thread should shut down. Pending inserts are flushed first so
/// mutations stay ordered after the writes that preceded them, and all
/// mutations run on this single connection instead of contending with it.
fn handle_writer_command<F>(
    command: WriterCommand,
    writer_db: &mut HistoryDatabase,
    batch: &mut Vec<NewHistoryEntry>,
    settings: &Arc<RwLock<HistoryConfig>>,
    inserts_since_prune: &mut usize,
    last_prune_at: &mut OffsetDateTime,
    on_changed: &mut F,
) -> bool
where
    F: FnMut(usize),
{
    match command {
        WriterCommand::Insert(_) => true,
        WriterCommand::Flush(ack) => {
            flush_batch_with(
                writer_db,
                batch,
                settings,
                inserts_since_prune,
                last_prune_at,
                on_changed,
            );
            let _ = ack.send(());
            true
        }
        WriterCommand::PruneNow(ack) => {
            flush_batch_with(
                writer_db,
                batch,
                settings,
                inserts_since_prune,
                last_prune_at,
                on_changed,
            );
            let _ = ack.send(run_prune_now(writer_db, settings));
            true
        }
        WriterCommand::ToggleFavorite(id, ack) => {
            flush_batch_with(
                writer_db,
                batch,
                settings,
                inserts_since_prune,
                last_prune_at,
                on_changed,
            );
            let _ = ack.send(writer_db.toggle_favorite(id).map_err(|e| e.to_string()));
            true
        }
        WriterCommand::DeleteIds(ids, ack) => {
            flush_batch_with(
                writer_db,
                batch,
                settings,
                inserts_since_prune,
                last_prune_at,
                on_changed,
            );
            let _ = ack.send(writer_db.delete_ids(&ids).map_err(|e| e.to_string()));
            true
        }
        WriterCommand::Clear(keep_favorites, ack) => {
            flush_batch_with(
                writer_db,
                batch,
                settings,
                inserts_since_prune,
                last_prune_at,
                on_changed,
            );
            let _ = ack.send(writer_db.clear(keep_favorites).map_err(|e| e.to_string()));
            true
        }
        WriterCommand::Shutdown => {
            flush_batch_with(
                writer_db,
                batch,
                settings,
                inserts_since_prune,
                last_prune_at,
                on_changed,
            );
            false
        }
    }
}

fn spawn_writer_thread<F>(
    _db_path: PathBuf,
    mut writer_db: HistoryDatabase,
    settings: Arc<RwLock<HistoryConfig>>,
    mut on_changed: F,
) -> std::io::Result<(SyncSender<WriterCommand>, thread::JoinHandle<()>)>
where
    F: FnMut(usize) + Send + 'static,
{
    let (tx, rx) = mpsc::sync_channel::<WriterCommand>(1024);

    let handle = thread::Builder::new()
        .name("rift-history-writer".to_string())
        .spawn(move || {
            let mut inserts_since_prune: usize = 0;
            let mut last_prune_at = OffsetDateTime::now_utc();

            // Run startup retention cleanup outside the UI thread.
            let _ = run_prune_now(&mut writer_db, &settings);

            let mut batch: Vec<NewHistoryEntry> = Vec::with_capacity(BATCH_SIZE);

            loop {
                let first = match rx.recv() {
                    Ok(command) => command,
                    Err(_) => {
                        flush_batch_with(
                            &mut writer_db,
                            &mut batch,
                            &settings,
                            &mut inserts_since_prune,
                            &mut last_prune_at,
                            &mut on_changed,
                        );
                        return;
                    }
                };

                match first {
                    WriterCommand::Insert(entry) => {
                        batch.push(*entry);
                        while batch.len() < BATCH_SIZE {
                            match rx.recv_timeout(std::time::Duration::from_millis(25)) {
                                Ok(WriterCommand::Insert(next)) => batch.push(*next),
                                Ok(command) => {
                                    if !handle_writer_command(
                                        command,
                                        &mut writer_db,
                                        &mut batch,
                                        &settings,
                                        &mut inserts_since_prune,
                                        &mut last_prune_at,
                                        &mut on_changed,
                                    ) {
                                        return;
                                    }
                                    break;
                                }
                                Err(RecvTimeoutError::Timeout) => break,
                                Err(RecvTimeoutError::Disconnected) => {
                                    flush_batch_with(
                                        &mut writer_db,
                                        &mut batch,
                                        &settings,
                                        &mut inserts_since_prune,
                                        &mut last_prune_at,
                                        &mut on_changed,
                                    );
                                    return;
                                }
                            }
                        }
                        flush_batch_with(
                            &mut writer_db,
                            &mut batch,
                            &settings,
                            &mut inserts_since_prune,
                            &mut last_prune_at,
                            &mut on_changed,
                        );
                    }
                    command => {
                        if !handle_writer_command(
                            command,
                            &mut writer_db,
                            &mut batch,
                            &settings,
                            &mut inserts_since_prune,
                            &mut last_prune_at,
                            &mut on_changed,
                        ) {
                            return;
                        }
                    }
                }
            }
        })?;

    Ok((tx, handle))
}

const AUTO_READ_SOURCES: &[&str] = &[
    "search",
    "items",
    "creatures",
    "quests",
    "gameobjects",
    "explorer",
    "tooltip",
];

fn is_read_only_sql(sql: &str) -> bool {
    let trimmed = sql.trim_start();
    let head: String = trimmed
        .split_whitespace()
        .next()
        .unwrap_or("")
        .to_ascii_uppercase();
    matches!(
        head.as_str(),
        "SELECT" | "SHOW" | "DESCRIBE" | "DESC" | "EXPLAIN"
    )
}

fn should_skip_auto_read(event: &QueryExecutionEvent, cfg: &HistoryConfig) -> bool {
    if cfg.record_read_queries || event.status == "error" {
        return false;
    }
    if !is_read_only_sql(&event.sql) {
        return false;
    }
    match event.source.as_deref() {
        Some(src) => AUTO_READ_SOURCES.contains(&src),
        None => true,
    }
}

impl HistoryState {
    pub fn new_for_app(app: &AppHandle, config_dir: &Path, app_config: &AppConfig) -> Self {
        // Lazy: the SQLite files are opened on first use, not during setup,
        // so cold start never waits on disk I/O or schema migration. A
        // corruption warning surfaces later via `history_stats`.
        let db_path = config_dir.join("history.db");
        let app_handle = app.clone();
        let mut state = Self::new_with_emitter(db_path, app_config.history.clone(), move |count| {
            let _ = app_handle.emit(HISTORY_CHANGED_EVENT, count);
        });
        state.app_handle = Some(app.clone());
        state
    }

    pub fn new_with_emitter<F>(
        db_path: PathBuf,
        initial_settings: HistoryConfig,
        on_changed: F,
    ) -> Self
    where
        F: FnMut(usize) + Send + 'static,
    {
        Self {
            db_path,
            settings: Arc::new(RwLock::new(initial_settings)),
            sender: Mutex::new(None),
            reader: Mutex::new(None),
            init_warning: Mutex::new(None),
            writer_handle: Mutex::new(None),
            init_state: Mutex::new(HistoryInitState::Pending),
            pending_on_changed: Mutex::new(Some(Box::new(on_changed))),
            app_handle: None,
        }
    }

    /// Opens the writer/reader connections and spawns the writer thread on
    /// first use. Failures degrade to `Err` (history disabled) instead of
    /// aborting the app.
    fn ensure_initialized(&self) -> Result<(), String> {
        let mut init = self.init_state.lock().unwrap_or_else(|e| e.into_inner());
        match *init {
            HistoryInitState::Ready => Ok(()),
            HistoryInitState::Failed => Err(self
                .init_warning
                .lock()
                .ok()
                .and_then(|g| g.clone())
                .unwrap_or_else(|| "history database unavailable".to_string())),
            HistoryInitState::Pending => {
                let on_changed = self
                    .pending_on_changed
                    .lock()
                    .unwrap_or_else(|e| e.into_inner())
                    .take()
                    .unwrap_or_else(|| Box::new(|_: usize| {}) as PendingOnChanged);

                match HistoryDatabase::open_resilient(&self.db_path) {
                    Ok(writer_db) => {
                        let fts5 = writer_db.fts5_enabled;
                        let warning = writer_db.corruption_warning.clone();
                        let reader =
                            HistoryDatabase::open_read_only_handle(&self.db_path, fts5).ok();
                        match spawn_writer_thread(
                            self.db_path.clone(),
                            writer_db,
                            Arc::clone(&self.settings),
                            on_changed,
                        ) {
                            Ok((tx, handle)) => {
                                info!(
                                    "Query history SQLite initialized at {}",
                                    self.db_path.display()
                                );
                                if let Ok(mut guard) = self.sender.lock() {
                                    *guard = Some(tx);
                                }
                                if let Ok(mut guard) = self.writer_handle.lock() {
                                    *guard = Some(handle);
                                }
                                if let Ok(mut guard) = self.reader.lock() {
                                    *guard = reader;
                                }
                                if let Ok(mut guard) = self.init_warning.lock() {
                                    *guard = warning.clone();
                                }
                                *init = HistoryInitState::Ready;
                                if let (Some(warning), Some(app)) = (warning, &self.app_handle) {
                                    let _ = app.emit(HISTORY_WARNING_EVENT, warning);
                                }
                                Ok(())
                            }
                            Err(err) => {
                                let msg = format!("failed to spawn history writer thread: {err}");
                                warn!("Query history disabled: {msg}");
                                if let Ok(mut guard) = self.init_warning.lock() {
                                    *guard = Some(msg.clone());
                                }
                                *init = HistoryInitState::Failed;
                                Err(msg)
                            }
                        }
                    }
                    Err(err) => {
                        warn!("Query history disabled due to SQLite initialization error: {err}");
                        if let Ok(mut guard) = self.init_warning.lock() {
                            *guard = Some(err.clone());
                        }
                        *init = HistoryInitState::Failed;
                        Err(err)
                    }
                }
            }
        }
    }

    pub fn record_query(&self, event: QueryExecutionEvent) {
        if event.internal {
            return;
        }
        let cfg = match self.settings.read() {
            Ok(g) => g.clone(),
            Err(_) => return,
        };
        if !cfg.enabled || should_skip_auto_read(&event, &cfg) {
            return;
        }

        let clean_sql = if cfg.mask_sensitive {
            mask_sensitive_sql(&event.sql)
        } else {
            event.sql
        };
        let (final_sql, sql_truncated) = truncate_sql(&clean_sql, cfg.max_sql_bytes as usize);
        let (target_table, where_signature) = extract_sql_context(&final_sql);
        let clean_error = event.error.map(|e| scrub_credentials_text(&e));

        let entry = NewHistoryEntry {
            executed_at: event.executed_at,
            connection_id: event.connection_id,
            connection: event.connection,
            host: event.host,
            database: event.database,
            sql: final_sql,
            sql_truncated,
            duration_ms: Some(event.duration_ms),
            rows: event.rows,
            status: event.status.to_string(),
            error: clean_error,
            source: event.source,
            target_table,
            where_signature,
        };

        if self.ensure_initialized().is_err() {
            return;
        }

        if let Ok(guard) = self.sender.lock() {
            if let Some(ref tx) = *guard {
                if let Err(err) = tx.try_send(WriterCommand::Insert(Box::new(entry))) {
                    warn!("Dropped history record (async queue unavailable): {err}");
                }
            }
        }
    }

    pub fn flush_sync(&self) {
        if self.ensure_initialized().is_err() {
            return;
        }
        let tx_opt = self.sender.lock().ok().and_then(|g| g.clone());
        if let Some(tx) = tx_opt {
            let (ack_tx, ack_rx) = mpsc::channel();
            if tx.send(WriterCommand::Flush(ack_tx)).is_ok() {
                let _ = ack_rx.recv_timeout(std::time::Duration::from_secs(5));
            }
        }
    }

    pub fn prune_now(&self) -> Result<usize, String> {
        self.ensure_initialized()?;
        let tx_opt = self.sender.lock().ok().and_then(|g| g.clone());
        if let Some(tx) = tx_opt {
            let (ack_tx, ack_rx) = mpsc::channel();
            tx.send(WriterCommand::PruneNow(ack_tx))
                .map_err(|e| format!("Failed scheduling prune: {e}"))?;
            ack_rx
                .recv_timeout(std::time::Duration::from_secs(5))
                .map_err(|e| format!("Timed out waiting for prune: {e}"))?
        } else {
            Ok(0)
        }
    }

    pub fn settings(&self) -> HistoryConfig {
        self.settings.read().map(|g| g.clone()).unwrap_or_default()
    }

    pub fn apply_settings(&self, next: HistoryConfig) -> HistoryConfig {
        let sanitized = HistoryConfig {
            enabled: next.enabled,
            max_records: next.max_records.clamp(100, 1_000_000),
            max_age_days: next.max_age_days.clamp(1, 3_650),
            mask_sensitive: next.mask_sensitive,
            max_sql_bytes: next.max_sql_bytes.clamp(1_024, 1_048_576),
            record_read_queries: next.record_read_queries,
        };
        if let Ok(mut guard) = self.settings.write() {
            *guard = sanitized.clone();
        }
        sanitized
    }

    pub fn list(&self, filter: &HistoryListFilter) -> Result<HistoryListPage, String> {
        self.flush_sync();
        let guard = self
            .reader
            .lock()
            .map_err(|_| "History reader lock poisoned".to_string())?;
        let Some(ref db) = *guard else {
            return Err("History database is unavailable".to_string());
        };
        db.list(filter)
    }

    pub fn get(&self, id: i64) -> Result<Option<HistoryRecord>, String> {
        self.ensure_initialized()?;
        let guard = self
            .reader
            .lock()
            .map_err(|_| "History reader lock poisoned".to_string())?;
        let Some(ref db) = *guard else {
            return Err("History database is unavailable".to_string());
        };
        db.get_by_id(id)
    }

    pub fn toggle_favorite(&self, id: i64) -> Result<HistoryRecord, String> {
        self.ensure_initialized()?;
        let tx = self.writer_sender()?;
        let (ack_tx, ack_rx) = mpsc::channel();
        tx.send(WriterCommand::ToggleFavorite(id, ack_tx))
            .map_err(|e| format!("Failed scheduling history update: {e}"))?;
        ack_rx
            .recv_timeout(std::time::Duration::from_secs(5))
            .map_err(|e| format!("Timed out waiting for history update: {e}"))?
    }

    pub fn delete(&self, ids: &[i64]) -> Result<usize, String> {
        self.ensure_initialized()?;
        let tx = self.writer_sender()?;
        let (ack_tx, ack_rx) = mpsc::channel();
        tx.send(WriterCommand::DeleteIds(ids.to_vec(), ack_tx))
            .map_err(|e| format!("Failed scheduling history delete: {e}"))?;
        ack_rx
            .recv_timeout(std::time::Duration::from_secs(5))
            .map_err(|e| format!("Timed out waiting for history delete: {e}"))?
    }

    pub fn clear(&self, keep_favorites: bool) -> Result<usize, String> {
        self.ensure_initialized()?;
        let tx = self.writer_sender()?;
        let (ack_tx, ack_rx) = mpsc::channel();
        tx.send(WriterCommand::Clear(keep_favorites, ack_tx))
            .map_err(|e| format!("Failed scheduling history clear: {e}"))?;
        ack_rx
            .recv_timeout(std::time::Duration::from_secs(5))
            .map_err(|e| format!("Timed out waiting for history clear: {e}"))?
    }

    fn writer_sender(&self) -> Result<SyncSender<WriterCommand>, String> {
        self.sender
            .lock()
            .ok()
            .and_then(|g| g.clone())
            .ok_or_else(|| "History database is unavailable".to_string())
    }

    pub fn stats(&self) -> Result<HistoryStats, String> {
        self.flush_sync();
        let guard = self
            .reader
            .lock()
            .map_err(|_| "History reader lock poisoned".to_string())?;
        let Some(ref db) = *guard else {
            return Err("History database is unavailable".to_string());
        };
        let mut st = db.stats(&self.db_path)?;
        if st.corruption_warning.is_none() {
            if let Ok(w) = self.init_warning.lock() {
                st.corruption_warning = w.clone();
            }
        }
        Ok(st)
    }

    pub fn export(
        &self,
        format: &str,
        filter: &HistoryListFilter,
        dest_path: &Path,
    ) -> Result<usize, String> {
        self.flush_sync();
        let guard = self
            .reader
            .lock()
            .map_err(|_| "History reader lock poisoned".to_string())?;
        let Some(ref db) = *guard else {
            return Err("History database is unavailable".to_string());
        };
        db.export_to_file(filter, format, dest_path)
    }
}

#[tauri::command]
pub fn history_list(
    state: State<'_, HistoryState>,
    filter: Option<HistoryListFilter>,
) -> Result<HistoryListPage, String> {
    state.list(&filter.unwrap_or_default())
}

#[tauri::command]
pub fn history_get(
    state: State<'_, HistoryState>,
    id: i64,
) -> Result<Option<HistoryRecord>, String> {
    state.get(id)
}

#[tauri::command]
pub fn history_toggle_favorite(
    app: AppHandle,
    state: State<'_, HistoryState>,
    id: i64,
) -> Result<HistoryRecord, String> {
    let updated = state.toggle_favorite(id)?;
    let _ = app.emit(HISTORY_CHANGED_EVENT, 1usize);
    Ok(updated)
}

#[tauri::command]
pub fn history_delete(
    app: AppHandle,
    state: State<'_, HistoryState>,
    ids: Vec<i64>,
) -> Result<usize, String> {
    let deleted = state.delete(&ids)?;
    if deleted > 0 {
        let _ = app.emit(HISTORY_CHANGED_EVENT, deleted);
    }
    Ok(deleted)
}

#[tauri::command]
pub fn history_clear(
    app: AppHandle,
    state: State<'_, HistoryState>,
    keep_favorites: bool,
) -> Result<usize, String> {
    let deleted = state.clear(keep_favorites)?;
    let _ = app.emit(HISTORY_CHANGED_EVENT, deleted);
    Ok(deleted)
}

#[tauri::command]
pub fn history_stats(state: State<'_, HistoryState>) -> Result<HistoryStats, String> {
    state.stats()
}

#[tauri::command]
pub fn history_get_settings(state: State<'_, HistoryState>) -> Result<HistoryConfig, String> {
    Ok(state.settings())
}

#[tauri::command]
pub fn history_set_settings(
    app: AppHandle,
    state: State<'_, HistoryState>,
    settings: HistoryConfig,
) -> Result<HistoryConfig, String> {
    let applied = state.apply_settings(settings);
    config::mutate_app_config(&app, |cfg| {
        cfg.history = applied.clone();
    })?;
    let _ = state.prune_now();
    Ok(applied)
}

#[tauri::command]
pub async fn history_export(
    app: AppHandle,
    state: State<'_, HistoryState>,
    format: String,
    filter: Option<HistoryListFilter>,
) -> Result<Option<usize>, String> {
    use tauri_plugin_dialog::DialogExt;

    let ext = match format.trim().to_ascii_lowercase().as_str() {
        "csv" => "csv",
        "json" => "json",
        other => return Err(format!("Unsupported export format: {other}")),
    };
    let label = ext.to_ascii_uppercase();

    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .set_file_name(format!("rift-query-history.{ext}"))
        .add_filter(label, &[ext])
        .save_file(move |path| {
            let _ = tx.send(path);
        });
    let picked = rx
        .await
        .map_err(|_| "export dialog closed without a selection".to_owned())?;
    let Some(picked) = picked else {
        return Ok(None);
    };

    let path = picked.into_path().map_err(|e| e.to_string())?;
    let count = state.export(ext, &filter.unwrap_or_default(), &path)?;
    Ok(Some(count))
}
