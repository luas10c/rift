#[allow(clippy::module_inception)]
mod database;
pub mod state;
mod store;

use std::sync::Arc;

use crate::datetime::now_rfc3339;
use crate::error::DbError;
use crate::history::{HistoryState, QueryExecutionEvent};
use serde::Serialize;
use tauri::{AppHandle, Emitter, State};

pub use database::{
    is_connection_lost_error, ActiveConnectionMeta, ConnectionConfig, Database, MutationResult,
    PendingSshHostKey, PendingSshHostKeyEvent, QueryArgs, QueryResult, SshConfig, SslConfig,
};
#[cfg(test)]
pub use state::classify_connection_error;
pub use state::{
    classify_db_error, ActiveConnectionDescriptor, ConnectionCoordinator, ConnectionErrorDetails,
    ConnectionLifecycleStatus, ConnectionStateSnapshot, CONNECTION_STATE_EVENT,
    RECONNECT_BACKOFF_MS,
};
pub use store::{ensure_keyring_store, SaveConnectionPayload, SavedConnection};

const SSH_HOST_KEY_CONFIRMATION_REQUIRED_EVENT: &str = "ssh-host-key-confirmation-required";
const HEALTH_CHECK_INTERVAL_SECS: u64 = 5;
const HEALTH_PING_TIMEOUT_SECS: u64 = 10;

pub struct AppState {
    pub database: Arc<Database>,
    pub coordinator: Arc<ConnectionCoordinator>,
}

impl AppState {
    pub fn new() -> Self {
        let database = Arc::new(Database::new());
        let coordinator = Arc::new(ConnectionCoordinator::new(database.in_flight_counter()));
        Self {
            database,
            coordinator,
        }
    }

    pub fn new_for_app(app: &AppHandle) -> Self {
        let state = Self::new();
        let emitter_app = app.clone();
        state.coordinator.set_emitter(Arc::new(move |snapshot| {
            let _ = emitter_app.emit(CONNECTION_STATE_EVENT, snapshot);
        }));
        state
    }
}

impl Default for AppState {
    fn default() -> Self {
        Self::new()
    }
}

fn spawn_health_monitor(
    app: AppHandle,
    db: Arc<Database>,
    coordinator: Arc<ConnectionCoordinator>,
    attempt_id: u64,
) {
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(std::time::Duration::from_secs(HEALTH_CHECK_INTERVAL_SECS)).await;
            let snap = coordinator.snapshot();
            if snap.status != ConnectionLifecycleStatus::Connected || snap.attempt_id != attempt_id
            {
                break;
            }
            if coordinator.in_flight_count() > 0 {
                continue;
            }
            let ping_failure = match tokio::time::timeout(
                std::time::Duration::from_secs(HEALTH_PING_TIMEOUT_SECS),
                db.ping_live(),
            )
            .await
            {
                Ok(Ok(())) => None,
                Ok(Err(err)) => Some(classify_db_error(&err)),
                Err(_) => Some(ConnectionErrorDetails {
                    category: "timeout".to_string(),
                    message: "Health ping timed out".to_string(),
                }),
            };
            if let Some(failure) = ping_failure {
                log::warn!(
                    "Health ping failed, marking connection lost: {}",
                    failure.message
                );
                db.force_close().await;
                start_reconnect_loop(Some(app.clone()), db, coordinator, &failure);
                break;
            }
        }
    });
}

fn start_reconnect_loop(
    app: Option<AppHandle>,
    db: Arc<Database>,
    coordinator: Arc<ConnectionCoordinator>,
    error: &ConnectionErrorDetails,
) {
    let Some((generation, config, cancel_rx)) = coordinator.mark_connection_lost(error.clone())
    else {
        return;
    };

    run_reconnect_worker(app, db, coordinator, generation, config, cancel_rx, false);
}

fn run_reconnect_worker(
    app: Option<AppHandle>,
    db: Arc<Database>,
    coordinator: Arc<ConnectionCoordinator>,
    generation: u64,
    config: ConnectionConfig,
    mut cancel_rx: tokio::sync::watch::Receiver<bool>,
    immediate_first_attempt: bool,
) {
    tokio::spawn(async move {
        let mut last_error = String::new();
        for (idx, delay_ms) in RECONNECT_BACKOFF_MS.iter().enumerate() {
            let attempt_num = (idx + 1) as u32;
            if *cancel_rx.borrow() {
                return;
            }

            if idx > 0 || !immediate_first_attempt {
                coordinator.update_reconnecting(
                    generation,
                    attempt_num,
                    Some(*delay_ms),
                    if last_error.is_empty() {
                        None
                    } else {
                        Some(last_error.as_str())
                    },
                );

                tokio::select! {
                    _ = tokio::time::sleep(std::time::Duration::from_millis(*delay_ms)) => {}
                    _ = cancel_rx.changed() => {
                        if *cancel_rx.borrow() {
                            return;
                        }
                    }
                }
            }

            if *cancel_rx.borrow() {
                return;
            }

            coordinator.update_reconnecting(generation, attempt_num, None, None);

            match db.connect(config.clone()).await {
                Ok(()) => {
                    if let Some(desc) = coordinator.finish_reconnect_success(generation) {
                        db.set_active_connection_meta(Some(ActiveConnectionMeta {
                            connection_id: Some(desc.id.clone()),
                            connection_name: Some(desc.name.clone()),
                            host: Some(format!("{}:{}", desc.host, desc.port)),
                            database: desc.database.clone(),
                        }));
                        if let Some(ref handle) = app {
                            let snap = coordinator.snapshot();
                            spawn_health_monitor(
                                handle.clone(),
                                Arc::clone(&db),
                                Arc::clone(&coordinator),
                                snap.attempt_id,
                            );
                        }
                    } else {
                        db.force_close().await;
                    }
                    return;
                }
                Err(err) => {
                    last_error = err.to_string();
                }
            }
        }

        coordinator.finish_reconnect_exhausted(generation, &last_error);
    });
}

fn handle_db_error_lifecycle(app: &AppHandle, state: &AppState, err: &DbError) {
    if is_connection_lost_error(err) {
        let details = classify_db_error(err);
        let db = Arc::clone(&state.database);
        let coordinator = Arc::clone(&state.coordinator);
        let app_handle = app.clone();
        tauri::async_runtime::spawn(async move {
            db.force_close().await;
            start_reconnect_loop(Some(app_handle), db, coordinator, &details);
        });
    }
}

async fn perform_connect(
    app: &AppHandle,
    state: &AppState,
    descriptor: ActiveConnectionDescriptor,
    config: ConnectionConfig,
    persist_last_connection_id: Option<String>,
) -> Result<(), String> {
    let (attempt_id, mut cancel_rx) = state.coordinator.begin_connect()?;

    let connect_result = tokio::select! {
        res = connect_with_notifications(app, state, config.clone()) => res,
        _ = cancel_rx.changed() => {
            state.database.force_close().await;
            return Err("Connection cancelled".to_string());
        }
    };

    if *cancel_rx.borrow() {
        state.database.force_close().await;
        return Err("Connection cancelled".to_string());
    }

    match connect_result {
        Ok(()) => {
            state
                .database
                .set_active_connection_meta(Some(ActiveConnectionMeta {
                    connection_id: Some(descriptor.id.clone()),
                    connection_name: Some(descriptor.name.clone()),
                    host: Some(format!("{}:{}", descriptor.host, descriptor.port)),
                    database: descriptor.database.clone(),
                }));

            if state
                .coordinator
                .finish_connect_success(attempt_id, descriptor, config)
                .is_err()
            {
                state.database.force_close().await;
                return Err("Connection cancelled".to_string());
            }

            if let Some(last_id) = persist_last_connection_id {
                let _ = crate::config::mutate_app_config(app, |cfg| {
                    cfg.connections.last_connection_id = last_id;
                });
            }

            spawn_health_monitor(
                app.clone(),
                Arc::clone(&state.database),
                Arc::clone(&state.coordinator),
                attempt_id,
            );
            Ok(())
        }
        Err(err) => {
            state.database.force_close().await;
            let _ = state.coordinator.finish_connect_error(attempt_id, &err);
            Err(err)
        }
    }
}

#[tauri::command]
pub async fn connect(
    app: AppHandle,
    config: ConnectionConfig,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let host_label = format!("{}:{}", config.host, config.port);
    let descriptor = ActiveConnectionDescriptor {
        id: host_label.clone(),
        name: host_label,
        host: config.host.clone(),
        port: config.port,
        username: config.username.clone(),
        database: config.database.clone(),
        engine: None,
        color: None,
        ssh_enabled: config.ssh.is_some(),
        ssl_enabled: config.ssl.is_some(),
    };
    perform_connect(&app, &state, descriptor, config, None).await
}

#[tauri::command]
pub async fn disconnect(
    cancel_pending: Option<bool>,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state
        .coordinator
        .prepare_disconnect(cancel_pending.unwrap_or(false))?;
    state.database.force_close().await;
    state.coordinator.complete_disconnect();
    Ok(())
}

#[tauri::command]
pub fn connection_get_state(state: State<'_, AppState>) -> ConnectionStateSnapshot {
    state.coordinator.snapshot()
}

#[tauri::command]
pub async fn connection_cancel(
    state: State<'_, AppState>,
) -> Result<ConnectionStateSnapshot, String> {
    let snap = state.coordinator.cancel_connect();
    if snap.status == ConnectionLifecycleStatus::Disconnected {
        state.database.force_close().await;
    }
    Ok(snap)
}

#[tauri::command]
pub async fn connection_reconnect(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<ConnectionStateSnapshot, String> {
    let (generation, config, cancel_rx) = state.coordinator.begin_manual_reconnect()?;
    run_reconnect_worker(
        Some(app),
        Arc::clone(&state.database),
        Arc::clone(&state.coordinator),
        generation,
        config,
        cancel_rx,
        true,
    );
    Ok(state.coordinator.snapshot())
}

#[tauri::command]
pub fn connection_pending_queries(state: State<'_, AppState>) -> usize {
    state.coordinator.in_flight_count()
}

struct RecordDbArgs<'a> {
    history: Option<&'a HistoryState>,
    meta: Option<ActiveConnectionMeta>,
    sql: String,
    duration_ms: i64,
    rows: Option<i64>,
    error: Option<String>,
    source: Option<String>,
    internal: bool,
}

fn record_db_execution(args: RecordDbArgs<'_>) {
    let Some(hist) = args.history else {
        return;
    };
    let (connection_id, connection, host, database) = match args.meta {
        Some(m) => (m.connection_id, m.connection_name, m.host, m.database),
        None => (None, None, None, None),
    };
    hist.record_query(QueryExecutionEvent {
        executed_at: now_rfc3339(),
        connection_id,
        connection,
        host,
        database,
        sql: args.sql,
        duration_ms: args.duration_ms,
        rows: args.rows,
        status: if args.error.is_some() { "error" } else { "ok" },
        error: args.error,
        source: args.source,
        internal: args.internal,
    });
}

#[cfg(test)]
pub async fn execute_query_recorded(
    database: &Database,
    history: Option<&HistoryState>,
    args: QueryArgs,
) -> Result<QueryResult, String> {
    execute_query_recorded_with_err(database, history, args)
        .await
        .map_err(|e| e.to_string())
}

async fn execute_query_recorded_with_err(
    database: &Database,
    history: Option<&HistoryState>,
    args: QueryArgs,
) -> Result<QueryResult, DbError> {
    let raw_sql = args.query.clone();
    let source = args.source.clone();
    let internal = args.internal;
    let meta = database.active_connection_meta();
    let started = std::time::Instant::now();
    let result = database.execute_query(args).await;
    let duration_ms = started.elapsed().as_millis() as i64;

    match &result {
        Ok(res) => record_db_execution(RecordDbArgs {
            history,
            meta,
            sql: raw_sql,
            duration_ms,
            rows: Some(res.rows.len() as i64),
            error: None,
            source,
            internal,
        }),
        Err(err) => record_db_execution(RecordDbArgs {
            history,
            meta,
            sql: raw_sql,
            duration_ms,
            rows: None,
            error: Some(err.to_string()),
            source,
            internal,
        }),
    }

    result
}

#[cfg(test)]
pub async fn execute_mutation_recorded(
    database: &Database,
    history: Option<&HistoryState>,
    query: String,
    source: Option<String>,
    internal: bool,
) -> Result<MutationResult, String> {
    execute_mutation_recorded_with_err(database, history, query, source, internal)
        .await
        .map_err(|e| e.to_string())
}

async fn execute_mutation_recorded_with_err(
    database: &Database,
    history: Option<&HistoryState>,
    query: String,
    source: Option<String>,
    internal: bool,
) -> Result<MutationResult, DbError> {
    let meta = database.active_connection_meta();
    let started = std::time::Instant::now();
    let result = database.execute_mutation(&query).await;
    let duration_ms = started.elapsed().as_millis() as i64;

    match &result {
        Ok(res) => record_db_execution(RecordDbArgs {
            history,
            meta,
            sql: query,
            duration_ms,
            rows: Some(res.affected_rows as i64),
            error: None,
            source,
            internal,
        }),
        Err(err) => record_db_execution(RecordDbArgs {
            history,
            meta,
            sql: query,
            duration_ms,
            rows: None,
            error: Some(err.to_string()),
            source,
            internal,
        }),
    }

    result
}

#[cfg(test)]
pub async fn execute_transaction_recorded(
    database: &Database,
    history: Option<&HistoryState>,
    queries: Vec<String>,
    source: Option<String>,
    internal: bool,
) -> Result<MutationResult, String> {
    execute_transaction_recorded_with_err(database, history, queries, source, internal)
        .await
        .map_err(|e| e.to_string())
}

async fn execute_transaction_recorded_with_err(
    database: &Database,
    history: Option<&HistoryState>,
    queries: Vec<String>,
    source: Option<String>,
    internal: bool,
) -> Result<MutationResult, DbError> {
    let joined_sql = queries.join(";\n");
    let meta = database.active_connection_meta();
    let started = std::time::Instant::now();
    let result = database.execute_transaction(queries).await;
    let duration_ms = started.elapsed().as_millis() as i64;

    match &result {
        Ok(res) => record_db_execution(RecordDbArgs {
            history,
            meta,
            sql: joined_sql,
            duration_ms,
            rows: Some(res.affected_rows as i64),
            error: None,
            source,
            internal,
        }),
        Err(err) => record_db_execution(RecordDbArgs {
            history,
            meta,
            sql: joined_sql,
            duration_ms,
            rows: None,
            error: Some(err.to_string()),
            source,
            internal,
        }),
    }

    result
}

#[tauri::command]
pub async fn execute_query(
    app: AppHandle,
    args: QueryArgs,
    state: State<'_, AppState>,
    history: State<'_, HistoryState>,
) -> Result<QueryResult, String> {
    match execute_query_recorded_with_err(&state.database, Some(&history), args).await {
        Ok(res) => Ok(res),
        Err(err) => {
            handle_db_error_lifecycle(&app, &state, &err);
            Err(err.to_string())
        }
    }
}

#[tauri::command]
pub async fn execute_mutation(
    app: AppHandle,
    query: String,
    source: Option<String>,
    internal: Option<bool>,
    state: State<'_, AppState>,
    history: State<'_, HistoryState>,
) -> Result<MutationResult, String> {
    match execute_mutation_recorded_with_err(
        &state.database,
        Some(&history),
        query,
        source,
        internal.unwrap_or(false),
    )
    .await
    {
        Ok(res) => Ok(res),
        Err(err) => {
            handle_db_error_lifecycle(&app, &state, &err);
            Err(err.to_string())
        }
    }
}

#[tauri::command]
pub async fn execute_transaction(
    app: AppHandle,
    queries: Vec<String>,
    source: Option<String>,
    internal: Option<bool>,
    state: State<'_, AppState>,
    history: State<'_, HistoryState>,
) -> Result<MutationResult, String> {
    match execute_transaction_recorded_with_err(
        &state.database,
        Some(&history),
        queries,
        source,
        internal.unwrap_or(false),
    )
    .await
    {
        Ok(res) => Ok(res),
        Err(err) => {
            handle_db_error_lifecycle(&app, &state, &err);
            Err(err.to_string())
        }
    }
}

#[tauri::command]
pub async fn is_connected(state: State<'_, AppState>) -> Result<bool, String> {
    Ok(state.database.is_connected().await)
}

#[tauri::command]
pub async fn get_databases(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<String>, String> {
    match state.database.get_databases().await {
        Ok(res) => Ok(res),
        Err(err) => {
            handle_db_error_lifecycle(&app, &state, &err);
            Err(err.to_string())
        }
    }
}

#[tauri::command]
pub async fn get_tables(
    app: AppHandle,
    database: String,
    state: State<'_, AppState>,
) -> Result<Vec<String>, String> {
    match state.database.get_tables(&database).await {
        Ok(res) => Ok(res),
        Err(err) => {
            handle_db_error_lifecycle(&app, &state, &err);
            Err(err.to_string())
        }
    }
}

#[tauri::command]
pub async fn connect_saved(
    name: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let app_for_lookup = app.clone();
    let name_for_lookup = name.clone();
    let (saved, mysql_password, ssh_password) = tokio::task::spawn_blocking(move || {
        store::get_connection(&app_for_lookup, &name_for_lookup)
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())?;

    let ssh = saved.ssh.as_ref().map(|s| SshConfig {
        host: s.host.clone(),
        port: s.port,
        username: s.username.clone(),
        private_key_path: s.private_key_path.clone(),
        password: ssh_password,
    });

    let ssl = saved.ssl.as_ref().map(|s| SslConfig {
        ca_cert: s.ca_cert.clone(),
        client_cert: s.client_cert.clone(),
        client_key: s.client_key.clone(),
        accept_invalid_certs: s.accept_invalid_certs,
    });

    let descriptor = ActiveConnectionDescriptor {
        id: name.clone(),
        name: name.clone(),
        host: saved.host.clone(),
        port: saved.port,
        username: saved.username.clone(),
        database: saved.database.clone(),
        engine: Some(saved.engine.clone()),
        color: saved.color.clone(),
        ssh_enabled: saved.ssh.is_some(),
        ssl_enabled: saved.ssl.is_some(),
    };

    let config = ConnectionConfig {
        host: saved.host,
        port: saved.port,
        username: saved.username,
        password: mysql_password,
        database: saved.database,
        ssh,
        ssl,
    };

    perform_connect(&app, &state, descriptor, config, Some(name)).await
}

#[derive(Debug, Serialize)]
pub struct TestConnectionDetails {
    pub latency_ms: u64,
    pub server_version: String,
    pub detected_engine: Option<String>,
}

#[tauri::command]
pub async fn test_connection(config: ConnectionConfig) -> Result<(), String> {
    let test_db = Database::new();
    test_db.connect(config).await.map_err(|e| e.to_string())?;
    let _ = test_db.disconnect().await;
    Ok(())
}

#[tauri::command]
pub async fn test_connection_details(
    config: ConnectionConfig,
) -> Result<TestConnectionDetails, String> {
    let started = std::time::Instant::now();
    let test_db = Database::new();
    test_db.connect(config).await.map_err(|e| e.to_string())?;
    let latency_ms = started.elapsed().as_millis() as u64;
    let probe = test_db.probe_info().await;
    let _ = test_db.disconnect().await;

    let probe = probe.map_err(|e| e.to_string())?;
    Ok(TestConnectionDetails {
        latency_ms,
        server_version: probe.server_version,
        detected_engine: probe.detected_engine,
    })
}

#[tauri::command]
pub async fn test_saved_connection(name: String, app: AppHandle) -> Result<(), String> {
    let app_for_lookup = app.clone();
    let name_for_lookup = name.clone();
    let (saved, mysql_password, ssh_password) = tokio::task::spawn_blocking(move || {
        store::get_connection(&app_for_lookup, &name_for_lookup)
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())?;

    let ssh = saved.ssh.map(|s| SshConfig {
        host: s.host,
        port: s.port,
        username: s.username,
        private_key_path: s.private_key_path,
        password: ssh_password,
    });

    let ssl = saved.ssl.map(|s| SslConfig {
        ca_cert: s.ca_cert,
        client_cert: s.client_cert,
        client_key: s.client_key,
        accept_invalid_certs: s.accept_invalid_certs,
    });

    let config = ConnectionConfig {
        host: saved.host,
        port: saved.port,
        username: saved.username,
        password: mysql_password,
        database: saved.database,
        ssh,
        ssl,
    };

    let test_db = Database::new();
    test_db.connect(config).await.map_err(|e| e.to_string())?;
    let _ = test_db.disconnect().await;
    Ok(())
}

#[tauri::command]
pub fn get_pending_ssh_host_key_confirmation(
    state: State<'_, AppState>,
) -> Result<Option<PendingSshHostKey>, String> {
    Ok(state.database.take_pending_ssh_host_key())
}

#[tauri::command]
pub fn trust_pending_ssh_host_key(
    host: String,
    port: u16,
    fingerprint: String,
    state: State<'_, AppState>,
) -> Result<PendingSshHostKey, String> {
    state
        .database
        .trust_pending_ssh_host_key(&host, port, &fingerprint)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn clear_pending_ssh_host_key_confirmation(state: State<'_, AppState>) -> Result<(), String> {
    state.database.clear_pending_ssh_host_key();
    Ok(())
}

#[tauri::command]
pub async fn save_connection(payload: SaveConnectionPayload, app: AppHandle) -> Result<(), String> {
    tokio::task::spawn_blocking(move || store::save_connection(&app, payload))
        .await
        .map_err(|e| format!("Connection store task failed: {e}"))?
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn list_connections(app: AppHandle) -> Result<Vec<SavedConnection>, String> {
    tokio::task::spawn_blocking(move || store::list_connections(&app))
        .await
        .map_err(|e| format!("Connection store task failed: {e}"))?
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_connection(name: String, app: AppHandle) -> Result<(), String> {
    tokio::task::spawn_blocking(move || store::delete_connection(&app, &name))
        .await
        .map_err(|e| format!("Connection store task failed: {e}"))?
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_connections_export(app: AppHandle) -> Result<String, String> {
    store::connections_export(&app).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn parse_connections_import(
    contents: String,
) -> Result<store::ParsedConnectionsImport, String> {
    store::parse_connections_import(&contents).map_err(|e| e.to_string())
}

/// Upper bound for a connections import document; anything larger is not a
/// plausible export file and is rejected before reading it into memory.
const MAX_IMPORT_FILE_BYTES: u64 = 5 * 1024 * 1024;

/// Reads a connections import document from a path the user picks in a native
/// dialog opened here in Rust. The webview never supplies a filesystem path,
/// so it cannot read arbitrary files through this command.
#[tauri::command]
pub async fn pick_connections_import_via_dialog(app: AppHandle) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;

    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .add_filter("TOML", &["toml"])
        .pick_file(move |path| {
            let _ = tx.send(path);
        });
    let picked = rx
        .await
        .map_err(|_| "import dialog closed without a selection".to_owned())?;
    let Some(picked) = picked else {
        return Ok(None);
    };

    let path = picked.into_path().map_err(|e| e.to_string())?;
    let len = std::fs::metadata(&path).map_err(|e| e.to_string())?.len();
    if len > MAX_IMPORT_FILE_BYTES {
        return Err(format!(
            "import file exceeds the {} MiB limit",
            MAX_IMPORT_FILE_BYTES / (1024 * 1024)
        ));
    }
    Ok(Some(
        std::fs::read_to_string(&path).map_err(|e| e.to_string())?,
    ))
}

/// Writes the connections export to a path the user picks in a native save
/// dialog opened here in Rust. Returns `false` when the dialog is cancelled.
#[tauri::command]
pub async fn save_connections_export_via_dialog(app: AppHandle) -> Result<bool, String> {
    use tauri_plugin_dialog::DialogExt;

    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .set_file_name("connections.toml")
        .add_filter("TOML", &["toml"])
        .save_file(move |path| {
            let _ = tx.send(path);
        });
    let picked = rx
        .await
        .map_err(|_| "export dialog closed without a selection".to_owned())?;
    let Some(picked) = picked else {
        return Ok(false);
    };

    let path = picked.into_path().map_err(|e| e.to_string())?;
    let payload = store::connections_export(&app).map_err(|e| e.to_string())?;
    std::fs::write(&path, payload).map_err(|e| e.to_string())?;
    Ok(true)
}

async fn connect_with_notifications(
    app: &AppHandle,
    state: &AppState,
    config: ConnectionConfig,
) -> Result<(), String> {
    let result = state.database.connect(config).await;
    if let Err(ref error) = result {
        if let Some(pending) = state.database.take_pending_ssh_host_key() {
            let event = PendingSshHostKeyEvent {
                host: pending.host,
                port: pending.port,
                fingerprint: pending.fingerprint,
                known_hosts_path: pending.known_hosts_path,
                known_hosts_line: pending.known_hosts_line,
                reason: pending.reason,
            };
            let _ = app.emit(SSH_HOST_KEY_CONFIRMATION_REQUIRED_EVENT, event);
        }
        return Err(error.to_string());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::HistoryConfig;
    use crate::drafts::db::DraftSaveArgs;
    use crate::drafts::DraftsState;
    use crate::history::db::HistoryListFilter;
    use std::sync::{
        atomic::{AtomicUsize, Ordering},
        Mutex as StdMutex,
    };
    use tempfile::TempDir;

    fn sample_descriptor(id: &str) -> ActiveConnectionDescriptor {
        ActiveConnectionDescriptor {
            id: id.to_string(),
            name: id.to_string(),
            host: "127.0.0.1".to_string(),
            port: 3306,
            username: "acore".to_string(),
            database: Some("acore_world".to_string()),
            engine: Some("azerothcore-335a".to_string()),
            color: None,
            ssh_enabled: false,
            ssl_enabled: false,
        }
    }

    fn sample_config() -> ConnectionConfig {
        ConnectionConfig {
            host: "127.0.0.1".to_string(),
            port: 3306,
            username: "acore".to_string(),
            password: "secret".to_string(),
            database: Some("acore_world".to_string()),
            ssh: None,
            ssl: None,
        }
    }

    #[test]
    fn state_machine_transitions_concurrency_cancel_and_loss_preserve_consistency() {
        let in_flight = Arc::new(AtomicUsize::new(0));
        let emitted = Arc::new(StdMutex::new(Vec::<ConnectionLifecycleStatus>::new()));
        let emitted_clone = Arc::clone(&emitted);

        let coord = ConnectionCoordinator::new(Arc::clone(&in_flight));
        coord.set_emitter(Arc::new(move |snap| {
            emitted_clone.lock().unwrap().push(snap.status);
        }));

        assert_eq!(
            coord.snapshot().status,
            ConnectionLifecycleStatus::Disconnected
        );

        // Begin connect -> concurrent connect must be rejected
        let (attempt_1, _rx1) = coord.begin_connect().expect("first connect allowed");
        assert_eq!(
            coord.snapshot().status,
            ConnectionLifecycleStatus::Connecting
        );
        assert!(coord.begin_connect().is_err());

        // Cancel during connecting -> transitions back to Disconnected and invalidates attempt_1
        let cancelled = coord.cancel_connect();
        assert_eq!(cancelled.status, ConnectionLifecycleStatus::Disconnected);
        assert!(coord
            .finish_connect_success(attempt_1, sample_descriptor("LocalAC"), sample_config())
            .is_err());

        // Second connect fails with credentials error
        let (attempt_2, _rx2) = coord.begin_connect().expect("second connect allowed");
        let err_snap = coord
            .finish_connect_error(
                attempt_2,
                "Access denied for user 'acore'@'localhost' (using password: YES)",
            )
            .expect("error snapshot emitted");
        assert_eq!(err_snap.status, ConnectionLifecycleStatus::Error);
        assert_eq!(
            err_snap.last_error.as_ref().map(|e| e.category.as_str()),
            Some("credentials")
        );

        // Third connect succeeds
        let (attempt_3, _rx3) = coord.begin_connect().expect("third connect allowed");
        let ok_snap = coord
            .finish_connect_success(attempt_3, sample_descriptor("LocalAC"), sample_config())
            .expect("connect success");
        assert_eq!(ok_snap.status, ConnectionLifecycleStatus::Connected);
        assert_eq!(
            ok_snap.active_connection.as_ref().map(|c| c.id.as_str()),
            Some("LocalAC")
        );
        assert_eq!(ok_snap.connections.len(), 1);

        // Pending query blocks unconfirmed disconnect; confirmed disconnect succeeds
        in_flight.store(1, Ordering::SeqCst);
        let err = coord.prepare_disconnect(false).unwrap_err();
        assert_eq!(err, "PENDING_QUERIES:1");
        assert!(coord.prepare_disconnect(true).is_ok());
        in_flight.store(0, Ordering::SeqCst);
        let disc = coord.complete_disconnect();
        assert_eq!(disc.status, ConnectionLifecycleStatus::Disconnected);
        assert!(disc.active_connection.is_none());

        // Reconnect and verify connection loss -> reconnecting -> exhausted stays in Lost keeping active_connection
        let (attempt_4, _rx4) = coord.begin_connect().unwrap();
        coord
            .finish_connect_success(attempt_4, sample_descriptor("ProdAC"), sample_config())
            .unwrap();
        let (gen, _, _cancel_rx) = coord
            .mark_connection_lost(classify_connection_error("MySQL server has gone away"))
            .expect("should enter lost");
        assert_eq!(coord.snapshot().status, ConnectionLifecycleStatus::Lost);
        assert_eq!(
            coord
                .snapshot()
                .active_connection
                .as_ref()
                .map(|c| c.id.as_str()),
            Some("ProdAC")
        );
        assert!(coord.update_reconnecting(gen, 1, Some(2000), None));
        assert_eq!(
            coord.snapshot().status,
            ConnectionLifecycleStatus::Reconnecting
        );
        coord.finish_reconnect_exhausted(gen, "Connection refused");
        assert_eq!(coord.snapshot().status, ConnectionLifecycleStatus::Lost);
        assert_eq!(
            coord.snapshot().reconnect_attempt,
            RECONNECT_BACKOFF_MS.len() as u32
        );
        assert_eq!(
            coord
                .snapshot()
                .active_connection
                .as_ref()
                .map(|c| c.id.as_str()),
            Some("ProdAC")
        );

        let recorded_statuses = emitted.lock().unwrap();
        assert!(recorded_statuses.contains(&ConnectionLifecycleStatus::Connecting));
        assert!(recorded_statuses.contains(&ConnectionLifecycleStatus::Connected));
        assert!(recorded_statuses.contains(&ConnectionLifecycleStatus::Lost));
        assert!(recorded_statuses.contains(&ConnectionLifecycleStatus::Reconnecting));
        assert!(recorded_statuses.contains(&ConnectionLifecycleStatus::Error));
        assert!(recorded_statuses.contains(&ConnectionLifecycleStatus::Disconnected));
    }

    #[tokio::test]
    async fn disconnect_cancels_pending_queries_and_preserves_scoped_history_and_drafts() {
        let tmp = TempDir::new().expect("tempdir");
        let history = HistoryState::new_with_emitter(
            tmp.path().join("history.db"),
            HistoryConfig::default(),
            |_| {},
        );
        let drafts = DraftsState::new_at_path(tmp.path().join("drafts.db"));
        let state = AppState::new();

        state
            .database
            .set_active_connection_meta(Some(ActiveConnectionMeta {
                connection_id: Some("ConnA".into()),
                connection_name: Some("ConnA".into()),
                host: Some("10.0.0.5:3306".into()),
                database: Some("acore_world".into()),
            }));
        drafts
            .save(DraftSaveArgs {
                connection_id: "ConnA".into(),
                entity_type: "item".into(),
                entity_id: "19019".into(),
                title: "Item A".into(),
                source_tab: "Item Template".into(),
                schema_version: 1,
                base_hash: Some("hash-a".into()),
                payload: r#"{"changes":{"name":"Draft A"}}"#.into(),
                updated_at: None,
            })
            .expect("draft A");
        drafts
            .save(DraftSaveArgs {
                connection_id: "ConnB".into(),
                entity_type: "item".into(),
                entity_id: "19019".into(),
                title: "Item B".into(),
                source_tab: "Item Template".into(),
                schema_version: 1,
                base_hash: Some("hash-b".into()),
                payload: r#"{"changes":{"name":"Draft B"}}"#.into(),
                updated_at: None,
            })
            .expect("draft B");

        let _ = execute_query_recorded(
            &state.database,
            Some(&history),
            QueryArgs {
                query: "SELECT * FROM item_template LIMIT 1".into(),
                cursor: None,
                limit: 1,
                order_by: None,
                order_dir: None,
                values: vec![],
                source: Some("items".into()),
                internal: false,
            },
        )
        .await;

        state.database.force_close().await;
        assert!(state.database.active_connection_meta().is_none());
        assert!(!state.database.is_connected().await);

        history.flush_sync();
        let conn_a_history = history
            .list(&HistoryListFilter {
                connection_id: Some("ConnA".into()),
                ..Default::default()
            })
            .expect("history list");
        assert_eq!(conn_a_history.items.len(), 1);
        assert_eq!(
            conn_a_history.items[0].connection_id.as_deref(),
            Some("ConnA")
        );

        let conn_a_drafts = drafts.list(Some("ConnA")).expect("list ConnA");
        assert_eq!(conn_a_drafts.len(), 1);
        assert_eq!(conn_a_drafts[0].connection_id, "ConnA");
        let conn_b_drafts = drafts.list(Some("ConnB")).expect("list ConnB");
        assert_eq!(conn_b_drafts.len(), 1);
        assert_eq!(conn_b_drafts[0].connection_id, "ConnB");
    }

    #[tokio::test]
    async fn recorded_query_paths_capture_sources_errors_and_connection_snapshot() {
        let tmp = TempDir::new().expect("tempdir");
        let db_path = tmp.path().join("history.db");
        let history = HistoryState::new_with_emitter(db_path, HistoryConfig::default(), |_| {});
        let db = Database::new();
        db.set_active_connection_meta(Some(ActiveConnectionMeta {
            connection_id: Some("ac-prod".into()),
            connection_name: Some("AC Prod".into()),
            host: Some("10.0.0.5:3306".into()),
            database: Some("acore_world".into()),
        }));

        // All three execution paths record NotConnected errors cleanly with connection snapshot & source
        let q_err = execute_query_recorded(
            &db,
            Some(&history),
            QueryArgs {
                query: "SELECT * FROM item_template LIMIT 10".into(),
                cursor: None,
                limit: 10,
                order_by: None,
                order_dir: None,
                values: vec![],
                source: Some("items".into()),
                internal: false,
            },
        )
        .await;
        assert!(q_err.is_err());

        let m_err = execute_mutation_recorded(
            &db,
            Some(&history),
            "UPDATE item_template SET name = 'Test' WHERE entry = 1".into(),
            Some("editor".into()),
            false,
        )
        .await;
        assert!(m_err.is_err());

        let t_err = execute_transaction_recorded(
            &db,
            Some(&history),
            vec!["DELETE FROM creature WHERE guid = 5".into()],
            Some("creatures".into()),
            false,
        )
        .await;
        assert!(t_err.is_err());

        // Internal queries must be skipped
        let _ = execute_query_recorded(
            &db,
            Some(&history),
            QueryArgs {
                query: "SELECT 1".into(),
                cursor: None,
                limit: 1,
                order_by: None,
                order_dir: None,
                values: vec![],
                source: Some("health".into()),
                internal: true,
            },
        )
        .await;

        history.flush_sync();
        let listed = history.list(&HistoryListFilter::default()).expect("list");
        assert_eq!(listed.items.len(), 3);
        let sources: Vec<Option<&str>> = listed.items.iter().map(|r| r.source.as_deref()).collect();
        assert!(sources.contains(&Some("items")));
        assert!(sources.contains(&Some("editor")));
        assert!(sources.contains(&Some("creatures")));
        assert!(listed
            .items
            .iter()
            .all(|r| r.connection.as_deref() == Some("AC Prod")
                && r.host.as_deref() == Some("10.0.0.5:3306")
                && r.database.as_deref() == Some("acore_world")));
    }
}
