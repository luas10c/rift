use crate::datetime::{compact_utc_timestamp, now_rfc3339};
use log::warn;
use rusqlite::{params, Connection, OpenFlags};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

pub const CURRENT_DRAFTS_SCHEMA_VERSION: i32 = 1;
pub const DEFAULT_PAYLOAD_SCHEMA_VERSION: i32 = 1;

fn default_schema_version() -> i32 {
    DEFAULT_PAYLOAD_SCHEMA_VERSION
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DraftRecord {
    pub connection_id: String,
    pub entity_type: String,
    pub entity_id: String,
    pub title: String,
    pub source_tab: String,
    pub schema_version: i32,
    pub base_hash: Option<String>,
    pub payload: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DraftSaveArgs {
    pub connection_id: String,
    pub entity_type: String,
    pub entity_id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub source_tab: String,
    #[serde(default = "default_schema_version")]
    pub schema_version: i32,
    pub base_hash: Option<String>,
    pub payload: String,
    pub updated_at: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DraftKeyArgs {
    pub connection_id: String,
    pub entity_type: String,
    pub entity_id: String,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DraftListArgs {
    pub connection_id: Option<String>,
}

pub struct DraftsDatabase {
    pub conn: Connection,
    pub corruption_warning: Option<String>,
}

fn backup_corrupt_drafts_db(db_path: &Path) -> Result<PathBuf, String> {
    let ts = compact_utc_timestamp();
    let file_name = db_path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("drafts.db");
    let backup_path = db_path.with_file_name(format!("{file_name}.corrupt-{ts}"));
    if db_path.exists() {
        fs::rename(db_path, &backup_path).map_err(|e| {
            format!(
                "Failed renaming corrupt drafts db {} to {}: {e}",
                db_path.display(),
                backup_path.display()
            )
        })?;
    }
    for suffix in ["-wal", "-shm"] {
        let sidecar = PathBuf::from(format!("{}{}", db_path.display(), suffix));
        if sidecar.exists() {
            let _ = fs::remove_file(sidecar);
        }
    }
    Ok(backup_path)
}

fn configure_connection(conn: &Connection) -> Result<(), rusqlite::Error> {
    conn.execute_batch(
        "PRAGMA journal_mode = WAL;
         PRAGMA synchronous = FULL;
         PRAGMA foreign_keys = ON;
         PRAGMA busy_timeout = 5000;",
    )?;
    let check: String = conn.query_row("PRAGMA quick_check(1);", [], |row| row.get(0))?;
    if !check.eq_ignore_ascii_case("ok") {
        return Err(rusqlite::Error::SqliteFailure(
            rusqlite::ffi::Error::new(rusqlite::ffi::SQLITE_CORRUPT),
            Some(format!("quick_check failed: {check}")),
        ));
    }
    Ok(())
}

fn migrate_schema(conn: &Connection) -> Result<(), rusqlite::Error> {
    let current_version: i32 = conn.query_row("PRAGMA user_version;", [], |row| row.get(0))?;
    if current_version < 1 {
        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS drafts (
               connection_id  TEXT NOT NULL,
               entity_type    TEXT NOT NULL,
               entity_id      TEXT NOT NULL,
               title          TEXT NOT NULL DEFAULT '',
               source_tab     TEXT NOT NULL DEFAULT '',
               schema_version INTEGER NOT NULL DEFAULT 1,
               base_hash      TEXT,
               payload        TEXT NOT NULL,
               updated_at     TEXT NOT NULL,
               PRIMARY KEY (connection_id, entity_type, entity_id)
             );
             CREATE INDEX IF NOT EXISTS idx_drafts_conn_time
               ON drafts(connection_id, updated_at DESC);",
        )?;
        conn.execute_batch(&format!(
            "PRAGMA user_version = {CURRENT_DRAFTS_SCHEMA_VERSION};"
        ))?;
    }
    Ok(())
}

fn open_and_migrate(db_path: &Path) -> Result<Connection, rusqlite::Error> {
    if let Some(parent) = db_path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let flags = OpenFlags::SQLITE_OPEN_READ_WRITE
        | OpenFlags::SQLITE_OPEN_CREATE
        | OpenFlags::SQLITE_OPEN_NO_MUTEX;
    let conn = Connection::open_with_flags(db_path, flags)?;
    configure_connection(&conn)?;
    migrate_schema(&conn)?;
    Ok(conn)
}

fn row_to_draft_record(row: &rusqlite::Row<'_>) -> rusqlite::Result<DraftRecord> {
    Ok(DraftRecord {
        connection_id: row.get(0)?,
        entity_type: row.get(1)?,
        entity_id: row.get(2)?,
        title: row.get(3)?,
        source_tab: row.get(4)?,
        schema_version: row.get(5)?,
        base_hash: row.get(6)?,
        payload: row.get(7)?,
        updated_at: row.get(8)?,
    })
}

impl DraftsDatabase {
    pub fn open_resilient(db_path: &Path) -> Result<Self, String> {
        match open_and_migrate(db_path) {
            Ok(conn) => Ok(Self {
                conn,
                corruption_warning: None,
            }),
            Err(err) => {
                warn!("Drafts DB error at {}: {err}", db_path.display());
                let backup = backup_corrupt_drafts_db(db_path)?;
                let warning = format!(
                    "Corrupted drafts database moved to {} and recreated cleanly ({err})",
                    backup.display()
                );
                warn!("{warning}");
                let conn = open_and_migrate(db_path)
                    .map_err(|e| format!("Failed creating fresh drafts.db: {e}"))?;
                Ok(Self {
                    conn,
                    corruption_warning: Some(warning),
                })
            }
        }
    }

    pub fn upsert(&mut self, args: &DraftSaveArgs) -> Result<DraftRecord, String> {
        let updated_at = args
            .updated_at
            .clone()
            .filter(|v| !v.trim().is_empty())
            .unwrap_or_else(now_rfc3339);
        let tx = self
            .conn
            .transaction()
            .map_err(|e| format!("Failed starting draft upsert transaction: {e}"))?;
        tx.execute(
            "INSERT INTO drafts (
               connection_id, entity_type, entity_id, title, source_tab,
               schema_version, base_hash, payload, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
             ON CONFLICT(connection_id, entity_type, entity_id) DO UPDATE SET
               title = excluded.title,
               source_tab = excluded.source_tab,
               schema_version = excluded.schema_version,
               base_hash = excluded.base_hash,
               payload = excluded.payload,
               updated_at = excluded.updated_at",
            params![
                args.connection_id,
                args.entity_type,
                args.entity_id,
                args.title,
                args.source_tab,
                args.schema_version,
                args.base_hash,
                args.payload,
                updated_at,
            ],
        )
        .map_err(|e| format!("Failed writing draft to drafts.db: {e}"))?;
        tx.commit()
            .map_err(|e| format!("Failed committing draft upsert transaction: {e}"))?;

        Ok(DraftRecord {
            connection_id: args.connection_id.clone(),
            entity_type: args.entity_type.clone(),
            entity_id: args.entity_id.clone(),
            title: args.title.clone(),
            source_tab: args.source_tab.clone(),
            schema_version: args.schema_version,
            base_hash: args.base_hash.clone(),
            payload: args.payload.clone(),
            updated_at,
        })
    }

    pub fn get(
        &self,
        connection_id: &str,
        entity_type: &str,
        entity_id: &str,
    ) -> Result<Option<DraftRecord>, String> {
        let mut stmt = self
            .conn
            .prepare(
                "SELECT connection_id, entity_type, entity_id, title, source_tab,
                        schema_version, base_hash, payload, updated_at
                 FROM drafts
                 WHERE connection_id = ?1 AND entity_type = ?2 AND entity_id = ?3",
            )
            .map_err(|e| format!("Failed preparing draft lookup: {e}"))?;
        match stmt.query_row(
            params![connection_id, entity_type, entity_id],
            row_to_draft_record,
        ) {
            Ok(rec) => Ok(Some(rec)),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(format!("Failed reading draft: {e}")),
        }
    }

    pub fn list(&self, connection_id: Option<&str>) -> Result<Vec<DraftRecord>, String> {
        let mut records = Vec::new();
        if let Some(conn_filter) = connection_id.map(str::trim).filter(|s| !s.is_empty()) {
            let mut stmt = self
                .conn
                .prepare(
                    "SELECT connection_id, entity_type, entity_id, title, source_tab,
                            schema_version, base_hash, payload, updated_at
                     FROM drafts
                     WHERE connection_id = ?1
                     ORDER BY updated_at DESC",
                )
                .map_err(|e| format!("Failed preparing draft list query: {e}"))?;
            let rows = stmt
                .query_map([conn_filter], row_to_draft_record)
                .map_err(|e| format!("Failed listing drafts: {e}"))?;
            for row in rows {
                records.push(row.map_err(|e| format!("Failed reading draft row: {e}"))?);
            }
        } else {
            let mut stmt = self
                .conn
                .prepare(
                    "SELECT connection_id, entity_type, entity_id, title, source_tab,
                            schema_version, base_hash, payload, updated_at
                     FROM drafts
                     ORDER BY updated_at DESC",
                )
                .map_err(|e| format!("Failed preparing draft list query: {e}"))?;
            let rows = stmt
                .query_map([], row_to_draft_record)
                .map_err(|e| format!("Failed listing drafts: {e}"))?;
            for row in rows {
                records.push(row.map_err(|e| format!("Failed reading draft row: {e}"))?);
            }
        }
        Ok(records)
    }

    pub fn delete(
        &mut self,
        connection_id: &str,
        entity_type: &str,
        entity_id: &str,
    ) -> Result<bool, String> {
        let tx = self
            .conn
            .transaction()
            .map_err(|e| format!("Failed starting draft delete tx: {e}"))?;
        let deleted = tx
            .execute(
                "DELETE FROM drafts WHERE connection_id = ?1 AND entity_type = ?2 AND entity_id = ?3",
                params![connection_id, entity_type, entity_id],
            )
            .map_err(|e| format!("Failed deleting draft: {e}"))?;
        tx.commit()
            .map_err(|e| format!("Failed committing draft delete tx: {e}"))?;
        Ok(deleted > 0)
    }

    pub fn delete_all(&mut self, connection_id: Option<&str>) -> Result<usize, String> {
        let tx = self
            .conn
            .transaction()
            .map_err(|e| format!("Failed starting delete_all tx: {e}"))?;
        let deleted =
            if let Some(conn_filter) = connection_id.map(str::trim).filter(|s| !s.is_empty()) {
                tx.execute("DELETE FROM drafts WHERE connection_id = ?1", [conn_filter])
            } else {
                tx.execute("DELETE FROM drafts", [])
            }
            .map_err(|e| format!("Failed deleting drafts: {e}"))?;
        tx.commit()
            .map_err(|e| format!("Failed committing delete_all tx: {e}"))?;
        Ok(deleted)
    }

    pub fn flush(&self) -> Result<(), String> {
        self.conn
            .execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")
            .map_err(|e| format!("Failed checkpointing drafts.db: {e}"))
    }
}
