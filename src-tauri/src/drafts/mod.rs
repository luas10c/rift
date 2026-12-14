pub mod db;

use crate::drafts::db::{DraftKeyArgs, DraftListArgs, DraftRecord, DraftSaveArgs, DraftsDatabase};
use log::warn;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, State};

pub const DRAFTS_WARNING_EVENT: &str = "drafts://warning";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum InitState {
    Pending,
    Ready,
    Failed,
}

pub struct DraftsState {
    db_path: PathBuf,
    db: Mutex<Option<DraftsDatabase>>,
    init_warning: Mutex<Option<String>>,
    init_state: Mutex<InitState>,
    app: Option<AppHandle>,
}

impl DraftsState {
    pub fn new_for_app(app: &AppHandle, config_dir: &Path) -> Self {
        // Lazy: the SQLite file is opened on first use, not during setup, so
        // cold start never waits on disk I/O or schema migration.
        Self {
            db_path: config_dir.join("drafts.db"),
            db: Mutex::new(None),
            init_warning: Mutex::new(None),
            init_state: Mutex::new(InitState::Pending),
            app: Some(app.clone()),
        }
    }

    #[allow(dead_code)] // used by tests; production goes through `new_for_app`
    pub fn new_at_path(db_path: PathBuf) -> Self {
        Self {
            db_path,
            db: Mutex::new(None),
            init_warning: Mutex::new(None),
            init_state: Mutex::new(InitState::Pending),
            app: None,
        }
    }

    /// Opens the database on first call. Returns `true` when storage is ready.
    fn ensure_initialized(&self) -> bool {
        let mut init = match self.init_state.lock() {
            Ok(inner) => inner,
            Err(poisoned) => poisoned.into_inner(),
        };
        match *init {
            InitState::Ready => true,
            InitState::Failed => false,
            InitState::Pending => match DraftsDatabase::open_resilient(&self.db_path) {
                Ok(db) => {
                    let warning = db.corruption_warning.clone();
                    if let Ok(mut guard) = self.db.lock() {
                        *guard = Some(db);
                    }
                    if let Ok(mut guard) = self.init_warning.lock() {
                        *guard = warning.clone();
                    }
                    *init = InitState::Ready;
                    if let (Some(warning), Some(app)) = (warning, &self.app) {
                        let _ = app.emit(DRAFTS_WARNING_EVENT, warning);
                    }
                    true
                }
                Err(err) => {
                    warn!("Drafts persistence disabled due to SQLite error: {err}");
                    if let Ok(mut guard) = self.init_warning.lock() {
                        *guard = Some(err);
                    }
                    *init = InitState::Failed;
                    false
                }
            },
        }
    }

    pub fn startup_warning(&self) -> Option<String> {
        self.init_warning.lock().ok().and_then(|g| g.clone())
    }

    pub fn save(&self, args: DraftSaveArgs) -> Result<DraftRecord, String> {
        self.ensure_initialized();
        let mut guard = self
            .db
            .lock()
            .map_err(|_| "Drafts lock poisoned".to_string())?;
        let Some(ref mut db) = *guard else {
            return Err(self
                .startup_warning()
                .unwrap_or_else(|| "Drafts storage unavailable".to_string()));
        };
        db.upsert(&args)
    }

    pub fn get(
        &self,
        connection_id: &str,
        entity_type: &str,
        entity_id: &str,
    ) -> Result<Option<DraftRecord>, String> {
        self.ensure_initialized();
        let guard = self
            .db
            .lock()
            .map_err(|_| "Drafts lock poisoned".to_string())?;
        let Some(ref db) = *guard else {
            return Ok(None);
        };
        db.get(connection_id, entity_type, entity_id)
    }

    pub fn list(&self, connection_id: Option<&str>) -> Result<Vec<DraftRecord>, String> {
        self.ensure_initialized();
        let guard = self
            .db
            .lock()
            .map_err(|_| "Drafts lock poisoned".to_string())?;
        let Some(ref db) = *guard else {
            return Ok(Vec::new());
        };
        db.list(connection_id)
    }

    pub fn delete(
        &self,
        connection_id: &str,
        entity_type: &str,
        entity_id: &str,
    ) -> Result<bool, String> {
        self.ensure_initialized();
        let mut guard = self
            .db
            .lock()
            .map_err(|_| "Drafts lock poisoned".to_string())?;
        let Some(ref mut db) = *guard else {
            return Ok(false);
        };
        db.delete(connection_id, entity_type, entity_id)
    }

    pub fn delete_all(&self, connection_id: Option<&str>) -> Result<usize, String> {
        self.ensure_initialized();
        let mut guard = self
            .db
            .lock()
            .map_err(|_| "Drafts lock poisoned".to_string())?;
        let Some(ref mut db) = *guard else {
            return Ok(0);
        };
        db.delete_all(connection_id)
    }

    pub fn flush(&self) -> Result<(), String> {
        self.ensure_initialized();
        let guard = self
            .db
            .lock()
            .map_err(|_| "Drafts lock poisoned".to_string())?;
        let Some(ref db) = *guard else {
            return Ok(());
        };
        db.flush()
    }
}

#[tauri::command]
pub fn draft_save(
    args: DraftSaveArgs,
    state: State<'_, DraftsState>,
) -> Result<DraftRecord, String> {
    state.save(args)
}

#[tauri::command]
pub fn draft_get(
    args: DraftKeyArgs,
    state: State<'_, DraftsState>,
) -> Result<Option<DraftRecord>, String> {
    state.get(&args.connection_id, &args.entity_type, &args.entity_id)
}

#[tauri::command]
pub fn draft_list(
    args: Option<DraftListArgs>,
    state: State<'_, DraftsState>,
) -> Result<Vec<DraftRecord>, String> {
    let conn_id = args.and_then(|a| a.connection_id);
    state.list(conn_id.as_deref())
}

#[tauri::command]
pub fn draft_delete(args: DraftKeyArgs, state: State<'_, DraftsState>) -> Result<bool, String> {
    state.delete(&args.connection_id, &args.entity_type, &args.entity_id)
}

#[tauri::command]
pub fn draft_delete_all(
    args: Option<DraftListArgs>,
    state: State<'_, DraftsState>,
) -> Result<usize, String> {
    let conn_id = args.and_then(|a| a.connection_id);
    state.delete_all(conn_id.as_deref())
}

#[tauri::command]
pub fn draft_flush(state: State<'_, DraftsState>) -> Result<(), String> {
    state.flush()
}

#[tauri::command]
pub fn draft_get_warning(state: State<'_, DraftsState>) -> Option<String> {
    state.startup_warning()
}
