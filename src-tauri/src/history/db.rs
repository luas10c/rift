use crate::datetime::{compact_utc_timestamp, format_rfc3339};
use crate::history::masking::extract_sql_context;
use log::warn;
use rusqlite::types::Value as SqlValue;
use rusqlite::{params_from_iter, Connection, OpenFlags};
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use time::{Duration, OffsetDateTime};

pub const CURRENT_SCHEMA_VERSION: i32 = 2;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewHistoryEntry {
    pub executed_at: String,
    pub connection_id: Option<String>,
    pub connection: Option<String>,
    pub host: Option<String>,
    pub database: Option<String>,
    pub sql: String,
    pub sql_truncated: bool,
    pub duration_ms: Option<i64>,
    pub rows: Option<i64>,
    pub status: String,
    pub error: Option<String>,
    pub source: Option<String>,
    pub target_table: Option<String>,
    pub where_signature: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct HistoryRecord {
    pub id: i64,
    pub executed_at: String,
    pub connection_id: Option<String>,
    pub connection: Option<String>,
    pub host: Option<String>,
    pub database: Option<String>,
    pub sql: String,
    pub sql_truncated: bool,
    pub duration_ms: Option<i64>,
    pub rows: Option<i64>,
    pub status: String,
    pub error: Option<String>,
    pub source: Option<String>,
    pub target_table: Option<String>,
    pub where_signature: Option<String>,
    pub favorite: bool,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryListFilter {
    pub query: Option<String>,
    pub connection_id: Option<String>,
    pub status: Option<String>,
    pub from: Option<String>,
    pub to: Option<String>,
    pub favorite_only: Option<bool>,
    pub source: Option<String>,
    pub where_signature: Option<String>,
    pub writes_only: Option<bool>,
    pub cursor: Option<String>,
    pub limit: Option<u32>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryListPage {
    pub items: Vec<HistoryRecord>,
    pub next_cursor: Option<String>,
    pub has_more: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryStats {
    pub total_count: i64,
    pub favorite_count: i64,
    pub file_size_bytes: u64,
    pub oldest_executed_at: Option<String>,
    pub db_path: String,
    pub fts5_enabled: bool,
    pub corruption_warning: Option<String>,
}

pub struct HistoryDatabase {
    pub conn: Connection,
    pub fts5_enabled: bool,
    pub corruption_warning: Option<String>,
}

fn backup_corrupt_db(db_path: &Path) -> Result<PathBuf, String> {
    let ts = compact_utc_timestamp();
    let file_name = db_path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("history.db");
    let backup_path = db_path.with_file_name(format!("{file_name}.corrupt-{ts}"));
    if db_path.exists() {
        fs::rename(db_path, &backup_path).map_err(|e| {
            format!(
                "Failed renaming corrupt history db {} to {}: {e}",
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

fn migrate_schema(conn: &Connection) -> Result<bool, rusqlite::Error> {
    let current_version: i32 = conn.query_row("PRAGMA user_version;", [], |row| row.get(0))?;
    let mut fts5_enabled = true;

    if current_version < 1 {
        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS query_history (
               id             INTEGER PRIMARY KEY,
               executed_at    TEXT NOT NULL,
               connection_id  TEXT,
               connection     TEXT,
               host           TEXT,
               database       TEXT,
               sql            TEXT NOT NULL,
               sql_truncated  INTEGER NOT NULL DEFAULT 0,
               duration_ms    INTEGER,
               rows           INTEGER,
               status         TEXT NOT NULL CHECK (status IN ('ok', 'error')),
               error          TEXT,
               source         TEXT,
               favorite       INTEGER NOT NULL DEFAULT 0
             );
             CREATE INDEX IF NOT EXISTS idx_qh_time ON query_history(executed_at DESC, id DESC);
             CREATE INDEX IF NOT EXISTS idx_qh_conn ON query_history(connection_id, executed_at DESC, id DESC);
             CREATE INDEX IF NOT EXISTS idx_qh_fav  ON query_history(favorite, executed_at DESC, id DESC);",
        )?;

        let fts_res = conn.execute_batch(
            "CREATE VIRTUAL TABLE IF NOT EXISTS query_history_fts USING fts5(
               sql,
               error,
               content='query_history',
               content_rowid='id',
               tokenize='unicode61'
             );
             CREATE TRIGGER IF NOT EXISTS query_history_ai AFTER INSERT ON query_history BEGIN
               INSERT INTO query_history_fts(rowid, sql, error)
               VALUES (new.id, new.sql, coalesce(new.error, ''));
             END;
             CREATE TRIGGER IF NOT EXISTS query_history_ad AFTER DELETE ON query_history BEGIN
               INSERT INTO query_history_fts(query_history_fts, rowid, sql, error)
               VALUES ('delete', old.id, old.sql, coalesce(old.error, ''));
             END;
             CREATE TRIGGER IF NOT EXISTS query_history_au AFTER UPDATE OF sql, error ON query_history BEGIN
               INSERT INTO query_history_fts(query_history_fts, rowid, sql, error)
               VALUES ('delete', old.id, old.sql, coalesce(old.error, ''));
               INSERT INTO query_history_fts(rowid, sql, error)
               VALUES (new.id, new.sql, coalesce(new.error, ''));
             END;",
        );
        if let Err(err) = fts_res {
            warn!("FTS5 unavailable in SQLite build ({err}); falling back to LIKE search");
            fts5_enabled = false;
        }

        conn.execute_batch("PRAGMA user_version = 1;")?;
    } else {
        fts5_enabled = conn
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'query_history_fts')",
                [],
                |row| row.get::<_, i64>(0),
            )
            .map(|v| v == 1)
            .unwrap_or(false);
    }

    if current_version < 2 {
        let mut has_target_table = false;
        let mut has_where_sig = false;
        {
            let mut stmt = conn.prepare("PRAGMA table_info(query_history);")?;
            let mut rows = stmt.query([])?;
            while let Some(row) = rows.next()? {
                let col_name: String = row.get(1)?;
                if col_name == "target_table" {
                    has_target_table = true;
                } else if col_name == "where_signature" {
                    has_where_sig = true;
                }
            }
        }
        if !has_target_table {
            conn.execute_batch("ALTER TABLE query_history ADD COLUMN target_table TEXT;")?;
        }
        if !has_where_sig {
            conn.execute_batch("ALTER TABLE query_history ADD COLUMN where_signature TEXT;")?;
        }
        conn.execute_batch(
            "CREATE INDEX IF NOT EXISTS idx_qh_where ON query_history(where_signature, executed_at DESC, id DESC);",
        )?;

        let mut to_backfill: Vec<(i64, String)> = Vec::new();
        {
            let mut stmt = conn.prepare(
                "SELECT id, sql FROM query_history WHERE target_table IS NULL AND where_signature IS NULL",
            )?;
            let mut rows = stmt.query([])?;
            while let Some(row) = rows.next()? {
                to_backfill.push((row.get(0)?, row.get(1)?));
            }
        }
        if !to_backfill.is_empty() {
            let mut upd = conn.prepare_cached(
                "UPDATE query_history SET target_table = ?1, where_signature = ?2 WHERE id = ?3",
            )?;
            for (id, sql) in to_backfill {
                let (table, where_sig) = extract_sql_context(&sql);
                upd.execute(rusqlite::params![table, where_sig, id])?;
            }
        }

        conn.execute_batch(&format!("PRAGMA user_version = {CURRENT_SCHEMA_VERSION};"))?;
    }

    Ok(fts5_enabled)
}

fn open_and_migrate(db_path: &Path) -> Result<(Connection, bool), rusqlite::Error> {
    if let Some(parent) = db_path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let flags = OpenFlags::SQLITE_OPEN_READ_WRITE
        | OpenFlags::SQLITE_OPEN_CREATE
        | OpenFlags::SQLITE_OPEN_NO_MUTEX;
    let conn = Connection::open_with_flags(db_path, flags)?;
    configure_connection(&conn)?;
    let fts5_enabled = migrate_schema(&conn)?;
    Ok((conn, fts5_enabled))
}

impl HistoryDatabase {
    pub fn open_resilient(db_path: &Path) -> Result<Self, String> {
        match open_and_migrate(db_path) {
            Ok((conn, fts5_enabled)) => Ok(Self {
                conn,
                fts5_enabled,
                corruption_warning: None,
            }),
            Err(err) => {
                warn!("History DB error at {}: {err}", db_path.display());
                let backup = backup_corrupt_db(db_path)?;
                let warning = format!(
                    "Corrupted history database moved to {} and recreated cleanly ({err})",
                    backup.display()
                );
                warn!("{warning}");
                let (conn, fts5_enabled) = open_and_migrate(db_path)
                    .map_err(|e| format!("Failed creating fresh history.db: {e}"))?;
                Ok(Self {
                    conn,
                    fts5_enabled,
                    corruption_warning: Some(warning),
                })
            }
        }
    }

    pub fn open_read_only_handle(db_path: &Path, fts5_enabled: bool) -> Result<Self, String> {
        let flags = OpenFlags::SQLITE_OPEN_READ_WRITE
            | OpenFlags::SQLITE_OPEN_CREATE
            | OpenFlags::SQLITE_OPEN_NO_MUTEX;
        let conn = Connection::open_with_flags(db_path, flags)
            .map_err(|e| format!("Failed opening history connection: {e}"))?;
        conn.execute_batch("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;")
            .map_err(|e| format!("Failed configuring history connection: {e}"))?;
        Ok(Self {
            conn,
            fts5_enabled,
            corruption_warning: None,
        })
    }

    pub fn insert_batch(&mut self, batch: &[NewHistoryEntry]) -> Result<Vec<i64>, rusqlite::Error> {
        if batch.is_empty() {
            return Ok(Vec::new());
        }
        let tx = self.conn.transaction()?;
        let mut ids = Vec::with_capacity(batch.len());
        {
            let mut stmt = tx.prepare_cached(
                "INSERT INTO query_history (
                   executed_at, connection_id, connection, host, database,
                   sql, sql_truncated, duration_ms, rows, status, error, source,
                   target_table, where_signature, favorite
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, 0)",
            )?;
            for item in batch {
                let (extracted_table, extracted_where) =
                    if item.target_table.is_none() && item.where_signature.is_none() {
                        extract_sql_context(&item.sql)
                    } else {
                        (None, None)
                    };
                let target_table = item.target_table.as_deref().or(extracted_table.as_deref());
                let where_sig = item
                    .where_signature
                    .as_deref()
                    .or(extracted_where.as_deref());

                stmt.execute(rusqlite::params![
                    item.executed_at,
                    item.connection_id,
                    item.connection,
                    item.host,
                    item.database,
                    item.sql,
                    i64::from(item.sql_truncated),
                    item.duration_ms,
                    item.rows,
                    item.status,
                    item.error,
                    item.source,
                    target_table,
                    where_sig,
                ])?;
                ids.push(tx.last_insert_rowid());
            }
        }
        tx.commit()?;
        Ok(ids)
    }

    pub fn prune_retention(
        &mut self,
        max_records: u32,
        max_age_days: u32,
        now: OffsetDateTime,
    ) -> Result<usize, rusqlite::Error> {
        let cutoff = format_rfc3339(now - Duration::days(i64::from(max_age_days)));
        let tx = self.conn.transaction()?;
        let deleted_age = tx.execute(
            "DELETE FROM query_history WHERE favorite = 0 AND executed_at < ?1",
            [&cutoff],
        )?;
        let deleted_count = tx.execute(
            "DELETE FROM query_history
             WHERE favorite = 0
               AND id IN (
                 SELECT id FROM query_history
                 WHERE favorite = 0
                 ORDER BY executed_at DESC, id DESC
                 LIMIT -1 OFFSET ?1
               )",
            [i64::from(max_records)],
        )?;
        tx.commit()?;

        let total_deleted = deleted_age + deleted_count;
        if total_deleted > 0 {
            let _ = self.conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
        }
        if total_deleted >= 500 {
            let _ = self.conn.execute_batch("VACUUM;");
        }
        Ok(total_deleted)
    }

    pub fn list(&self, filter: &HistoryListFilter) -> Result<HistoryListPage, String> {
        let limit = filter.limit.unwrap_or(50).clamp(1, 200);
        let mut where_parts: Vec<String> = Vec::new();
        let mut params: Vec<SqlValue> = Vec::new();

        let push_param = |params: &mut Vec<SqlValue>, val: SqlValue| -> usize {
            params.push(val);
            params.len()
        };

        if let Some(ref conn_id) = filter.connection_id {
            let trimmed = conn_id.trim();
            if !trimmed.is_empty() {
                let idx = push_param(&mut params, SqlValue::Text(trimmed.to_string()));
                where_parts.push(format!("h.connection_id = ?{idx}"));
            }
        }

        if let Some(ref status) = filter.status {
            let trimmed = status.trim().to_ascii_lowercase();
            if trimmed == "ok" || trimmed == "error" {
                let idx = push_param(&mut params, SqlValue::Text(trimmed));
                where_parts.push(format!("h.status = ?{idx}"));
            } else if !trimmed.is_empty() {
                return Err("Invalid status filter (expected 'ok' or 'error')".to_string());
            }
        }

        if let Some(ref source) = filter.source {
            let trimmed = source.trim();
            if !trimmed.is_empty() {
                let idx = push_param(&mut params, SqlValue::Text(trimmed.to_string()));
                where_parts.push(format!("h.source = ?{idx}"));
            }
        }

        if filter.favorite_only.unwrap_or(false) {
            where_parts.push("h.favorite = 1".to_string());
        }

        if let Some(ref where_sig) = filter.where_signature {
            let trimmed = where_sig.trim();
            if !trimmed.is_empty() {
                let idx = push_param(&mut params, SqlValue::Text(trimmed.to_string()));
                where_parts.push(format!("h.where_signature = ?{idx}"));
            }
        }

        if filter.writes_only.unwrap_or(false) {
            where_parts.push(
                "NOT (
                   UPPER(LTRIM(h.sql, char(9, 10, 13, 32))) LIKE 'SELECT %'
                   OR UPPER(LTRIM(h.sql, char(9, 10, 13, 32))) LIKE 'SHOW %'
                   OR UPPER(LTRIM(h.sql, char(9, 10, 13, 32))) LIKE 'DESCRIBE %'
                   OR UPPER(LTRIM(h.sql, char(9, 10, 13, 32))) LIKE 'DESC %'
                   OR UPPER(LTRIM(h.sql, char(9, 10, 13, 32))) LIKE 'EXPLAIN %'
                 )"
                .to_string(),
            );
        }

        if let Some(ref from_ts) = filter.from {
            let trimmed = from_ts.trim();
            if !trimmed.is_empty() {
                let idx = push_param(&mut params, SqlValue::Text(trimmed.to_string()));
                where_parts.push(format!("h.executed_at >= ?{idx}"));
            }
        }

        if let Some(ref to_ts) = filter.to {
            let trimmed = to_ts.trim();
            if !trimmed.is_empty() {
                let idx = push_param(&mut params, SqlValue::Text(trimmed.to_string()));
                where_parts.push(format!("h.executed_at <= ?{idx}"));
            }
        }

        if let Some(ref raw_query) = filter.query {
            let trimmed = raw_query.trim();
            if !trimmed.is_empty() {
                if self.fts5_enabled {
                    let fts_expr = build_fts5_prefix_query(trimmed);
                    if !fts_expr.is_empty() {
                        let idx = push_param(&mut params, SqlValue::Text(fts_expr));
                        where_parts.push(format!(
                            "h.id IN (SELECT rowid FROM query_history_fts WHERE query_history_fts MATCH ?{idx})"
                        ));
                    }
                } else {
                    let escaped = escape_like(trimmed);
                    let pattern = format!("%{escaped}%");
                    let idx = push_param(&mut params, SqlValue::Text(pattern));
                    where_parts.push(format!(
                        "(h.sql LIKE ?{idx} ESCAPE '\\' OR coalesce(h.error, '') LIKE ?{idx} ESCAPE '\\')"
                    ));
                }
            }
        }

        if let Some(ref cursor_str) = filter.cursor {
            let trimmed = cursor_str.trim();
            if !trimmed.is_empty() {
                let (cursor_ts, cursor_id) = parse_cursor(trimmed)?;
                let idx_ts = push_param(&mut params, SqlValue::Text(cursor_ts));
                let idx_id = push_param(&mut params, SqlValue::Integer(cursor_id));
                where_parts.push(format!(
                    "(h.executed_at < ?{idx_ts} OR (h.executed_at = ?{idx_ts} AND h.id < ?{idx_id}))"
                ));
            }
        }

        let where_sql = if where_parts.is_empty() {
            String::new()
        } else {
            format!("WHERE {}", where_parts.join(" AND "))
        };

        let fetch_limit = i64::from(limit) + 1;
        let limit_idx = push_param(&mut params, SqlValue::Integer(fetch_limit));

        let sql = format!(
            "SELECT h.id, h.executed_at, h.connection_id, h.connection, h.host, h.database,
                    h.sql, h.sql_truncated, h.duration_ms, h.rows, h.status, h.error, h.source,
                    h.target_table, h.where_signature, h.favorite
             FROM query_history h
             {where_sql}
             ORDER BY h.executed_at DESC, h.id DESC
             LIMIT ?{limit_idx}"
        );

        let mut stmt = self
            .conn
            .prepare(&sql)
            .map_err(|e| format!("Failed preparing history query: {e}"))?;
        let rows = stmt
            .query_map(params_from_iter(params.iter()), row_to_history_record)
            .map_err(|e| format!("Failed executing history query: {e}"))?;

        let mut items = Vec::with_capacity(limit as usize + 1);
        for row in rows {
            items.push(row.map_err(|e| format!("Failed reading history row: {e}"))?);
        }

        let has_more = items.len() > limit as usize;
        if has_more {
            items.pop();
        }
        let next_cursor = if has_more {
            items
                .last()
                .map(|last| format!("{}|{}", last.executed_at, last.id))
        } else {
            None
        };

        Ok(HistoryListPage {
            items,
            next_cursor,
            has_more,
        })
    }

    pub fn get_by_id(&self, id: i64) -> Result<Option<HistoryRecord>, String> {
        let mut stmt = self
            .conn
            .prepare(
                "SELECT id, executed_at, connection_id, connection, host, database,
                        sql, sql_truncated, duration_ms, rows, status, error, source,
                        target_table, where_signature, favorite
                 FROM query_history WHERE id = ?1",
            )
            .map_err(|e| format!("Failed preparing history_get: {e}"))?;
        match stmt.query_row([id], row_to_history_record) {
            Ok(rec) => Ok(Some(rec)),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(format!("Failed reading history entry {id}: {e}")),
        }
    }

    pub fn toggle_favorite(&self, id: i64) -> Result<HistoryRecord, String> {
        let changed = self
            .conn
            .execute(
                "UPDATE query_history SET favorite = CASE WHEN favorite = 0 THEN 1 ELSE 0 END WHERE id = ?1",
                [id],
            )
            .map_err(|e| format!("Failed toggling favorite on #{id}: {e}"))?;
        if changed == 0 {
            return Err(format!("History entry #{id} not found"));
        }
        self.get_by_id(id)?
            .ok_or_else(|| format!("History entry #{id} not found"))
    }

    pub fn delete_ids(&mut self, ids: &[i64]) -> Result<usize, String> {
        if ids.is_empty() {
            return Ok(0);
        }
        let tx = self
            .conn
            .transaction()
            .map_err(|e| format!("Failed starting delete tx: {e}"))?;
        let mut deleted = 0usize;
        {
            let mut stmt = tx
                .prepare_cached("DELETE FROM query_history WHERE id = ?1")
                .map_err(|e| format!("Failed preparing delete statement: {e}"))?;
            for id in ids {
                deleted += stmt
                    .execute([*id])
                    .map_err(|e| format!("Failed deleting history entry #{id}: {e}"))?;
            }
        }
        tx.commit()
            .map_err(|e| format!("Failed committing delete tx: {e}"))?;
        Ok(deleted)
    }

    pub fn clear(&mut self, keep_favorites: bool) -> Result<usize, String> {
        let deleted = if keep_favorites {
            self.conn
                .execute("DELETE FROM query_history WHERE favorite = 0", [])
        } else {
            self.conn.execute("DELETE FROM query_history", [])
        }
        .map_err(|e| format!("Failed clearing history: {e}"))?;

        let _ = self.conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
        Ok(deleted)
    }

    pub fn stats(&self, db_path: &Path) -> Result<HistoryStats, String> {
        let (total_count, favorite_count, oldest_executed_at): (i64, i64, Option<String>) = self
            .conn
            .query_row(
                "SELECT COUNT(*), COALESCE(SUM(favorite), 0), MIN(executed_at) FROM query_history",
                [],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .map_err(|e| format!("Failed reading history stats: {e}"))?;

        let mut file_size_bytes = fs::metadata(db_path).map(|m| m.len()).unwrap_or(0);
        let wal_path = PathBuf::from(format!("{}-wal", db_path.display()));
        file_size_bytes =
            file_size_bytes.saturating_add(fs::metadata(wal_path).map(|m| m.len()).unwrap_or(0));

        Ok(HistoryStats {
            total_count,
            favorite_count,
            file_size_bytes,
            oldest_executed_at,
            db_path: db_path.to_string_lossy().to_string(),
            fts5_enabled: self.fts5_enabled,
            corruption_warning: self.corruption_warning.clone(),
        })
    }

    pub fn export_to_file(
        &self,
        filter: &HistoryListFilter,
        format: &str,
        dest_path: &Path,
    ) -> Result<usize, String> {
        let fmt_lower = format.trim().to_ascii_lowercase();
        if fmt_lower != "csv" && fmt_lower != "json" {
            return Err("Export format must be 'csv' or 'json'".to_string());
        }

        let mut all_items = Vec::new();
        let mut page_filter = filter.clone();
        page_filter.limit = Some(200);

        loop {
            let page = self.list(&page_filter)?;
            all_items.extend(page.items);
            if !page.has_more {
                break;
            }
            page_filter.cursor = page.next_cursor;
        }

        let count = all_items.len();
        let mut file = fs::File::create(dest_path)
            .map_err(|e| format!("Failed creating export file {}: {e}", dest_path.display()))?;

        if fmt_lower == "json" {
            let body = serde_json::to_string_pretty(&all_items)
                .map_err(|e| format!("Failed serializing JSON export: {e}"))?;
            file.write_all(body.as_bytes())
                .map_err(|e| format!("Failed writing export file: {e}"))?;
        } else {
            writeln!(
                file,
                "id,executed_at,connection_id,connection,host,database,status,duration_ms,rows,source,favorite,sql_truncated,sql,error"
            )
            .map_err(|e| format!("Failed writing CSV header: {e}"))?;
            for item in &all_items {
                let row = [
                    item.id.to_string(),
                    csv_cell(&item.executed_at),
                    csv_cell(item.connection_id.as_deref().unwrap_or("")),
                    csv_cell(item.connection.as_deref().unwrap_or("")),
                    csv_cell(item.host.as_deref().unwrap_or("")),
                    csv_cell(item.database.as_deref().unwrap_or("")),
                    csv_cell(&item.status),
                    item.duration_ms.map(|v| v.to_string()).unwrap_or_default(),
                    item.rows.map(|v| v.to_string()).unwrap_or_default(),
                    csv_cell(item.source.as_deref().unwrap_or("")),
                    if item.favorite { "1" } else { "0" }.to_string(),
                    if item.sql_truncated { "1" } else { "0" }.to_string(),
                    csv_cell(&item.sql),
                    csv_cell(item.error.as_deref().unwrap_or("")),
                ]
                .join(",");
                writeln!(file, "{row}").map_err(|e| format!("Failed writing CSV row: {e}"))?;
            }
        }

        file.flush()
            .map_err(|e| format!("Failed flushing export file: {e}"))?;
        Ok(count)
    }
}

fn row_to_history_record(row: &rusqlite::Row<'_>) -> rusqlite::Result<HistoryRecord> {
    Ok(HistoryRecord {
        id: row.get(0)?,
        executed_at: row.get(1)?,
        connection_id: row.get(2)?,
        connection: row.get(3)?,
        host: row.get(4)?,
        database: row.get(5)?,
        sql: row.get(6)?,
        sql_truncated: row.get::<_, i64>(7)? != 0,
        duration_ms: row.get(8)?,
        rows: row.get(9)?,
        status: row.get(10)?,
        error: row.get(11)?,
        source: row.get(12)?,
        target_table: row.get(13)?,
        where_signature: row.get(14)?,
        favorite: row.get::<_, i64>(15)? != 0,
    })
}

fn parse_cursor(raw: &str) -> Result<(String, i64), String> {
    let Some((ts, id_str)) = raw.rsplit_once('|') else {
        return Err("Invalid history pagination cursor".to_string());
    };
    let id = id_str
        .parse::<i64>()
        .map_err(|_| "Invalid history cursor id".to_string())?;
    Ok((ts.to_string(), id))
}

fn build_fts5_prefix_query(raw: &str) -> String {
    raw.split_whitespace()
        .filter(|tok| !tok.is_empty())
        .map(|tok| format!("\"{}\"*", tok.replace('"', "\"\"")))
        .collect::<Vec<_>>()
        .join(" ")
}

fn escape_like(raw: &str) -> String {
    raw.replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_")
}

fn csv_cell(raw: &str) -> String {
    let needs_quotes = raw.contains([',', '"', '\n', '\r']);
    if !needs_quotes {
        return raw.to_string();
    }
    format!("\"{}\"", raw.replace('"', "\"\""))
}
