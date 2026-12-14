use log::{error, info, warn};
use mysql::prelude::*;
use mysql::*;
use mysql::{ClientIdentity, OptsBuilder, PoolConstraints, SslOpts};
use russh::keys::ssh_key::HashAlg;
use russh::keys::PublicKeyOrCertificate;
use std::time::Duration;
use tokio::sync::Mutex;

use std::sync::{
    atomic::{AtomicUsize, Ordering},
    Arc, Mutex as StdMutex,
};
use std::{
    fs,
    path::{Path, PathBuf},
};
use tokio::net::TcpListener;
use tokio::sync::watch;

use crate::error::{format_io_error, format_mysql_error, format_russh_error, DbError, SshError};
use serde::{Deserialize, Serialize};

pub type DbResult<T> = Result<T, DbError>;

/// SSH tunnel configuration.
/// The password (if used) is never serialized to disk — it comes from the keychain at runtime.
#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct SshConfig {
    pub host: String,
    pub port: u16,
    pub username: String,
    /// Path to the private key (e.g., "~/.ssh/id_rsa").
    /// Support ~ — expanded internally without external dependency.
    pub private_key_path: Option<String>,
    /// SSH password — not serialized; comes from the keychain at runtime.
    #[serde(skip_serializing)]
    pub password: Option<String>,
}

/// SSL/TLS configuration for MySQL connections.
/// Cert paths are optional — omitting them uses the system CA store.
#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct SslConfig {
    /// Path to CA certificate file (PEM). None = trust system CAs.
    pub ca_cert: Option<String>,
    /// Path to client certificate file (PEM). Required for mutual TLS.
    pub client_cert: Option<String>,
    /// Path to client private key file (PEM). Required for mutual TLS.
    pub client_key: Option<String>,
    /// If true, skip server certificate verification (insecure — dev only).
    pub accept_invalid_certs: bool,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct ConnectionConfig {
    pub host: String,
    pub port: u16,
    pub username: String,
    pub password: String,
    pub database: Option<String>,
    /// Optional SSH tunnel. If present, opens the tunnel before connecting to MySQL.
    pub ssh: Option<SshConfig>,
    /// Optional SSL/TLS configuration. None = plain TCP (no SSL).
    pub ssl: Option<SslConfig>,
}

#[derive(Debug, Deserialize, Serialize, Clone, Copy)]
#[serde(rename_all = "UPPERCASE")]
pub enum OrderDir {
    Asc,
    Desc,
}

#[derive(Debug, Deserialize, Serialize)]
pub struct QueryArgs {
    pub query: String,
    #[serde(default)]
    pub cursor: Option<String>,
    #[serde(default = "default_query_limit")]
    pub limit: u64,
    #[serde(default)]
    pub order_by: Option<String>,
    #[serde(default)]
    pub order_dir: Option<OrderDir>,
    #[serde(default)]
    pub values: Vec<serde_json::Value>,
    #[serde(default)]
    pub source: Option<String>,
    #[serde(default)]
    pub internal: bool,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActiveConnectionMeta {
    pub connection_id: Option<String>,
    pub connection_name: Option<String>,
    pub host: Option<String>,
    pub database: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct QueryResult {
    pub columns: Vec<String>,
    pub rows: Vec<Vec<Option<String>>>,
    pub cursor: Option<String>,
    #[serde(rename = "nextCursor")]
    pub next_cursor: Option<String>,
    pub limit: u64,
    #[serde(rename = "hasNext")]
    pub has_next: bool,
    #[serde(rename = "hasPrev")]
    pub has_prev: bool,
}

#[derive(Debug, Serialize)]
pub struct MutationResult {
    pub affected_rows: u64,
    pub last_insert_id: u64,
}

#[derive(Debug, Serialize)]
pub struct ProbeInfo {
    pub server_version: String,
    pub detected_engine: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PendingSshHostKey {
    pub host: String,
    pub port: u16,
    pub fingerprint: String,
    pub known_hosts_path: String,
    pub known_hosts_line: Option<usize>,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PendingSshHostKeyEvent {
    pub host: String,
    pub port: u16,
    pub fingerprint: String,
    pub known_hosts_path: String,
    pub known_hosts_line: Option<usize>,
    pub reason: String,
}

#[derive(Debug, Clone)]
struct PendingSshHostKeyApproval {
    pending: PendingSshHostKey,
    public_key: russh::keys::ssh_key::PublicKey,
}

impl OrderDir {
    pub fn as_sql(&self) -> &'static str {
        match self {
            OrderDir::Asc => "ASC",
            OrderDir::Desc => "DESC",
        }
    }
}

const MAX_PAGE_SIZE: u64 = 1_000;

fn default_query_limit() -> u64 {
    10
}

struct SshTunnel {
    session: Arc<tokio::sync::Mutex<russh::client::Handle<SshClientHandler>>>,
    accept_task: tokio::task::JoinHandle<()>,
    local_port: u16,
}

impl Drop for SshTunnel {
    fn drop(&mut self) {
        self.accept_task.abort();
    }
}

impl SshTunnel {
    async fn close(self) {
        self.accept_task.abort();
        let guard = self.session.lock().await;
        let _ = guard
            .disconnect(russh::Disconnect::ByApplication, "Disconnected", "en")
            .await;
    }
}

struct InFlightGuard {
    counter: Arc<AtomicUsize>,
}

impl InFlightGuard {
    fn acquire(counter: &Arc<AtomicUsize>) -> Self {
        counter.fetch_add(1, Ordering::SeqCst);
        Self {
            counter: Arc::clone(counter),
        }
    }
}

impl Drop for InFlightGuard {
    fn drop(&mut self) {
        self.counter.fetch_sub(1, Ordering::SeqCst);
    }
}

pub fn is_connection_lost_error(err: &DbError) -> bool {
    match err {
        DbError::SshTunnel(_) => true,
        DbError::NotConnected => false,
        DbError::MySql(mysql_err) => {
            if matches!(
                mysql_err,
                mysql::Error::DriverError(mysql::DriverError::MixedParams)
            ) {
                return false;
            }
            if mysql_err.is_connectivity_error() {
                return true;
            }
            match mysql_err {
                mysql::Error::MySqlError(server_err) => {
                    matches!(server_err.code, 1927 | 2002 | 2003 | 2006 | 2013 | 2055)
                }
                _ => {
                    let lower = format_mysql_error(mysql_err).to_lowercase();
                    lower.contains("broken pipe")
                        || lower.contains("connection reset")
                        || lower.contains("connection refused")
                        || lower.contains("could not connect")
                        || lower.contains("server disconnected")
                        || lower.contains("server has gone away")
                        || lower.contains("lost connection")
                        || lower.contains("timed out")
                        || lower.contains("eof")
                }
            }
        }
        _ => false,
    }
}

pub struct Database {
    pool: Mutex<Option<Pool>>,
    ssh_tunnel: Mutex<Option<SshTunnel>>,
    pending_ssh_host_key: Arc<StdMutex<Option<PendingSshHostKeyApproval>>>,
    active_meta: Arc<StdMutex<Option<ActiveConnectionMeta>>>,
    in_flight_queries: Arc<AtomicUsize>,
    query_cancel_tx: watch::Sender<u64>,
}

impl Database {
    pub fn new() -> Self {
        let (query_cancel_tx, _) = watch::channel(0_u64);
        Self {
            pool: Mutex::new(None),
            ssh_tunnel: Mutex::new(None),
            pending_ssh_host_key: Arc::new(StdMutex::new(None)),
            active_meta: Arc::new(StdMutex::new(None)),
            in_flight_queries: Arc::new(AtomicUsize::new(0)),
            query_cancel_tx,
        }
    }

    pub fn in_flight_counter(&self) -> Arc<AtomicUsize> {
        Arc::clone(&self.in_flight_queries)
    }

    pub fn cancel_pending_queries(&self) {
        let next = self.query_cancel_tx.borrow().wrapping_add(1);
        let _ = self.query_cancel_tx.send(next);
    }

    async fn current_pool(&self) -> DbResult<Pool> {
        let guard = self.pool.lock().await;
        guard.as_ref().cloned().ok_or(DbError::NotConnected)
    }

    async fn run_cancellable<F, T>(&self, work: F) -> DbResult<T>
    where
        F: FnOnce(Pool) -> DbResult<T> + Send + 'static,
        T: Send + 'static,
    {
        let pool = self.current_pool().await?;
        let mut cancel_rx = self.query_cancel_tx.subscribe();
        let initial_gen = *cancel_rx.borrow_and_update();
        let _guard = InFlightGuard::acquire(&self.in_flight_queries);

        let mut handle = tokio::task::spawn_blocking(move || work(pool));

        tokio::select! {
            res = &mut handle => {
                match res {
                    Ok(inner) => inner,
                    Err(join_err) => Err(DbError::InvalidIdentifier(format!("Task join error: {join_err}"))),
                }
            }
            changed = cancel_rx.changed() => {
                if changed.is_ok() && *cancel_rx.borrow() != initial_gen {
                    handle.abort();
                }
                Err(DbError::Cancelled)
            }
        }
    }

    pub fn active_connection_meta(&self) -> Option<ActiveConnectionMeta> {
        self.active_meta.lock().ok().and_then(|g| g.clone())
    }

    pub fn set_active_connection_meta(&self, meta: Option<ActiveConnectionMeta>) {
        if let Ok(mut guard) = self.active_meta.lock() {
            *guard = meta;
        }
    }

    pub fn take_pending_ssh_host_key(&self) -> Option<PendingSshHostKey> {
        self.pending_ssh_host_key
            .lock()
            .ok()
            .and_then(|guard| guard.as_ref().map(|pending| pending.pending.clone()))
    }

    pub fn trust_pending_ssh_host_key(
        &self,
        host: &str,
        port: u16,
        fingerprint: &str,
    ) -> DbResult<PendingSshHostKey> {
        let pending = self
            .pending_ssh_host_key
            .lock()
            .map_err(|_| {
                DbError::SshTunnel(SshError::Io("pending SSH host key lock poisoned".into()))
            })?
            .clone();

        let Some(pending) = pending else {
            return Err(DbError::SshTunnel(SshError::Io(
                "No pending SSH host key confirmation request".into(),
            )));
        };

        if pending.pending.host != host || pending.pending.port != port {
            return Err(DbError::SshTunnel(SshError::Io(format!(
                "Pending SSH host key does not match {}:{}",
                host, port
            ))));
        }

        if pending.pending.fingerprint != fingerprint {
            return Err(DbError::SshTunnel(SshError::Io(
                "Pending SSH host key fingerprint does not match confirmation payload".into(),
            )));
        }

        if let Some(line) = pending.pending.known_hosts_line {
            remove_known_hosts_line(Path::new(&pending.pending.known_hosts_path), line)?;
        }

        russh::keys::known_hosts::learn_known_hosts_path(
            &pending.pending.host,
            pending.pending.port,
            &pending.public_key,
            Path::new(&pending.pending.known_hosts_path),
        )
        .map_err(|error| {
            DbError::SshTunnel(SshError::Io(format!(
                "Failed to persist SSH host key to {}: {}",
                pending.pending.known_hosts_path, error
            )))
        })?;

        self.clear_pending_ssh_host_key();
        Ok(pending.pending)
    }

    pub fn clear_pending_ssh_host_key(&self) {
        if let Ok(mut guard) = self.pending_ssh_host_key.lock() {
            *guard = None;
        }
    }

    pub async fn connect(&self, config: ConnectionConfig) -> DbResult<()> {
        self.clear_pending_ssh_host_key();

        let mut pool_guard = self.pool.lock().await;

        if let Some(existing_pool) = pool_guard.take() {
            drop(existing_pool);
        }

        let mut tunnel_guard = self.ssh_tunnel.lock().await;
        if let Some(existing_tunnel) = tunnel_guard.take() {
            existing_tunnel.close().await;
        }

        let (mysql_host, mysql_port) = if let Some(ref ssh_cfg) = config.ssh {
            let tunnel = tokio::time::timeout(
                Duration::from_secs(30),
                open_ssh_tunnel(
                    ssh_cfg,
                    &config.host,
                    config.port,
                    Arc::clone(&self.pending_ssh_host_key),
                ),
            )
            .await
            .map_err(|_| {
                DbError::SshTunnel(SshError::HostUnreachable {
                    host: ssh_cfg.host.clone(),
                    port: ssh_cfg.port,
                    reason: "SSH tunnel handshake timed out after 30s".to_string(),
                })
            })??;

            let lp = tunnel.local_port;
            *tunnel_guard = Some(tunnel);

            ("127.0.0.1".to_string(), lp)
        } else {
            (config.host.clone(), config.port)
        };

        let pool_opts = match PoolConstraints::new(1, 4) {
            Some(constraints) => PoolOpts::default().with_constraints(constraints),
            None => {
                warn!("Invalid pool constraints (1, 4); falling back to defaults");
                PoolOpts::default()
            }
        };

        if let Some(tunnel) = tunnel_guard.as_ref() {
            let lp = tunnel.local_port;
            info!(
                "Connecting to MySQL via SSH tunnel: 127.0.0.1:{} (remote: {}:{})",
                lp, config.host, config.port
            );
        } else {
            info!("Connecting to MySQL: {}:{}", config.host, config.port);
        }

        let mut opts = OptsBuilder::new()
            .ip_or_hostname(Some(mysql_host))
            .tcp_port(mysql_port)
            .user(Some(&config.username))
            .pass(Some(&config.password))
            .db_name(config.database.as_deref().filter(|s| !s.is_empty()))
            .tcp_connect_timeout(Some(Duration::from_secs(10)))
            .pool_opts(pool_opts);

        if let Some(ref ssl) = config.ssl {
            let mut ssl_opts = SslOpts::default();

            if let Some(ref ca_path) = ssl.ca_cert {
                ssl_opts = ssl_opts.with_root_cert_path(Some(std::path::PathBuf::from(ca_path)));
            }

            if let (Some(ref cert), Some(ref key)) = (&ssl.client_cert, &ssl.client_key) {
                let identity = ClientIdentity::new(
                    std::path::PathBuf::from(cert),
                    std::path::PathBuf::from(key),
                );

                ssl_opts = ssl_opts.with_client_identity(Some(identity));
            }

            if ssl.accept_invalid_certs {
                warn!("SSL: accept_invalid_certs=true — server certificate will NOT be verified");
                ssl_opts = ssl_opts
                    .with_danger_accept_invalid_certs(true)
                    .with_danger_skip_domain_validation(true);
            }

            info!(
                "SSL enabled for {}:{} (verify={})",
                config.host, config.port, !ssl.accept_invalid_certs
            );

            opts = opts.ssl_opts(Some(ssl_opts));
        }

        // Tunnel rollback on any MySQL failure to maintain consistent state.
        let pool_result = tokio::task::spawn_blocking(move || -> Result<Pool, mysql::Error> {
            let pool = Pool::new(opts)?;
            let mut conn = pool.get_conn()?;
            conn.query_drop("SELECT 1")?;
            Ok(pool)
        })
        .await
        .map_err(|e| DbError::InvalidIdentifier(format!("Connection task failed: {e}")))?;

        let pool = match pool_result {
            Ok(pool) => pool,
            Err(e) => {
                error!(
                    "MySQL connection failed ({}:{}) — {}: rolling back SSH tunnel",
                    config.host,
                    config.port,
                    format_mysql_error(&e)
                );
                if let Some(tunnel) = tunnel_guard.take() {
                    tunnel.close().await;
                }
                return Err(DbError::MySql(e));
            }
        };

        let host_label = format!("{}:{}", config.host, config.port);
        *pool_guard = Some(pool);
        self.set_active_connection_meta(Some(ActiveConnectionMeta {
            connection_id: Some(host_label.clone()),
            connection_name: Some(host_label.clone()),
            host: Some(host_label),
            database: config.database.clone(),
        }));
        info!(
            "Connected to MySQL {}:{} (user: {})",
            config.host, config.port, config.username
        );
        Ok(())
    }

    pub async fn disconnect(&self) -> DbResult<()> {
        self.cancel_pending_queries();

        let mut pool_guard = self.pool.lock().await;
        let had_pool = pool_guard.take().is_some();
        self.set_active_connection_meta(None);

        let mut tunnel_guard = self.ssh_tunnel.lock().await;
        let maybe_tunnel = tunnel_guard.take();
        if let Some(tunnel) = maybe_tunnel {
            tunnel.close().await;
            info!("SSH tunnel closed");
        }

        if !had_pool {
            return Err(DbError::NotConnected);
        }

        info!("Disconnected from database");
        Ok(())
    }

    pub async fn force_close(&self) {
        self.cancel_pending_queries();
        let mut pool_guard = self.pool.lock().await;
        *pool_guard = None;
        self.set_active_connection_meta(None);
        let mut tunnel_guard = self.ssh_tunnel.lock().await;
        if let Some(tunnel) = tunnel_guard.take() {
            tunnel.close().await;
            info!("SSH tunnel closed");
        }
    }

    pub async fn is_connected(&self) -> bool {
        self.pool.lock().await.is_some()
    }

    pub async fn ping_live(&self) -> DbResult<()> {
        let pool = self.current_pool().await?;
        tokio::task::spawn_blocking(move || {
            let mut conn = pool.get_conn()?;
            conn.query_drop("SELECT 1")?;
            Ok(())
        })
        .await
        .map_err(|e| DbError::InvalidIdentifier(format!("Ping join error: {e}")))?
    }

    pub async fn execute_mutation(&self, query: &str) -> DbResult<MutationResult> {
        let query = query.to_string();
        let res = self
            .run_cancellable(move |pool| {
                let mut conn = get_live_conn_from_pool(&pool)?;
                conn.query_drop(&query).map_err(|e| {
                    error!("Mutation failed: {} | query_bytes={}", e, query.len());
                    DbError::MySql(e)
                })?;
                info!("Mutation executed (query_bytes={})", query.len());
                Ok(MutationResult {
                    affected_rows: conn.affected_rows(),
                    last_insert_id: conn.last_insert_id(),
                })
            })
            .await?;
        Ok(res)
    }

    pub async fn execute_transaction(&self, queries: Vec<String>) -> DbResult<MutationResult> {
        let res = self
            .run_cancellable(move |pool| {
                let mut conn = get_live_conn_from_pool(&pool)?;
                let mut tx = conn.start_transaction(TxOpts::default())?;

                let mut affected_rows = 0_u64;
                for query in &queries {
                    if let Err(error) = tx.query_drop(query) {
                        error!(
                            "Transaction statement failed: {} | query_bytes={}",
                            error,
                            query.len()
                        );
                        let _ = tx.rollback();
                        return Err(DbError::from(error));
                    }
                    affected_rows = affected_rows.saturating_add(tx.affected_rows());
                }

                let last_insert_id = tx.last_insert_id().unwrap_or(0);
                tx.commit()?;
                info!(
                    "Transaction committed ({} statements, {} rows affected)",
                    queries.len(),
                    affected_rows
                );

                Ok(MutationResult {
                    affected_rows,
                    last_insert_id,
                })
            })
            .await?;
        Ok(res)
    }

    pub async fn probe_info(&self) -> DbResult<ProbeInfo> {
        self.run_cancellable(move |pool| {
            let mut conn = get_live_conn_from_pool(&pool)?;
            let server_version: String = conn
                .query_first::<String, _>("SELECT VERSION()")?
                .unwrap_or_default();

            let has_faction_a: Option<u64> = conn.query_first(
                "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'creature_template' AND column_name = 'faction_A'",
            )?;
            let has_cmangos_creature_type: Option<u64> = conn.query_first(
                "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'creature_template' AND column_name = 'CreatureType'",
            )?;
            let has_creature_id1: Option<u64> = conn.query_first(
                "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'creature' AND column_name = 'id1'",
            )?;
            let has_item_template: Option<u64> = conn.query_first(
                "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'item_template'",
            )?;

            let detected_engine = if has_faction_a.unwrap_or(0) > 0 {
                Some("skyfire-548".to_string())
            } else if has_cmangos_creature_type.unwrap_or(0) > 0 {
                Some("cmangos-wotlk".to_string())
            } else if has_creature_id1.unwrap_or(0) > 0 {
                Some("azerothcore-335a".to_string())
            } else if has_item_template.unwrap_or(0) > 0 {
                Some("trinitycore-335a".to_string())
            } else {
                None
            };

            Ok(ProbeInfo {
                server_version,
                detected_engine,
            })
        })
        .await
    }

    pub async fn execute_query(&self, args: QueryArgs) -> DbResult<QueryResult> {
        let requested_limit = if args.limit == 0 {
            default_query_limit()
        } else {
            args.limit
        };
        let limit = requested_limit.clamp(1, MAX_PAGE_SIZE);

        let base_query = args.query.trim().trim_end_matches(';');
        let order_by = match args.order_by.as_deref() {
            Some(name) if !name.trim().is_empty() => Some(sanitize_identifier(name.trim())?),
            _ => None,
        };
        let direction = args.order_dir.unwrap_or(OrderDir::Asc);
        let comparator = match direction {
            OrderDir::Asc => ">",
            OrderDir::Desc => "<",
        };
        let cursor_clause = match (args.cursor.as_deref(), &order_by) {
            (Some(cursor), Some(order_by)) => {
                format!(
                    " WHERE `{}` {} '{}'",
                    order_by,
                    comparator,
                    escape_sql_literal(cursor)
                )
            }
            _ => String::new(),
        };

        let first_keyword = base_query
            .split_whitespace()
            .next()
            .unwrap_or("")
            .to_ascii_uppercase();
        let is_non_wrappable = matches!(
            first_keyword.as_str(),
            "SHOW" | "DESCRIBE" | "DESC" | "EXPLAIN" | "HELP"
        );

        let paged_sql = if is_non_wrappable {
            base_query.to_string()
        } else {
            match &order_by {
                Some(order_by) => format!(
                    "SELECT * FROM ({}) AS _keira_cursor{} ORDER BY `{}` {} LIMIT {}",
                    base_query,
                    cursor_clause,
                    order_by,
                    direction.as_sql(),
                    limit + 1
                ),
                None => format!(
                    "SELECT * FROM ({}) AS _keira_cursor{} LIMIT {}",
                    base_query,
                    cursor_clause,
                    limit + 1
                ),
            }
        };
        info!("Query executed (query_bytes={})", paged_sql.len());

        let raw_query_len = args.query.len();
        let values = args.values.clone();
        let cursor_out = args.cursor.clone();

        self.run_cancellable(move |pool| {
            let params =
                mysql::Params::Positional(values.iter().map(json_to_mysql_value).collect());
            let mut conn = get_live_conn_from_pool(&pool)?;

            let start = std::time::Instant::now();
            let (columns, mut rows) =
                fetch_rows(&mut conn, &paged_sql, &params, limit as usize + 1)?;
            let elapsed = start.elapsed().as_millis();
            if elapsed > 500 {
                warn!("Slow query ({}ms, query_bytes={})", elapsed, raw_query_len);
            }

            let has_next = rows.len() > limit as usize;
            if has_next {
                rows.pop();
            }

            let order_column_index = order_by
                .as_ref()
                .and_then(|order_by| columns.iter().position(|column| column == order_by));
            let next_cursor = if has_next {
                order_column_index.and_then(|index| {
                    rows.last()
                        .and_then(|row| row.get(index))
                        .and_then(|value| value.clone())
                })
            } else {
                None
            };

            Ok(QueryResult {
                columns,
                rows,
                cursor: cursor_out,
                next_cursor,
                limit,
                has_next,
                has_prev: false,
            })
        })
        .await
    }

    // ─── Metadata ────────────────────────────────────────────────────────

    pub async fn get_databases(&self) -> DbResult<Vec<String>> {
        self.run_cancellable(|pool| {
            let mut conn = get_live_conn_from_pool(&pool)?;
            let dbs: Vec<String> = conn.query("SHOW DATABASES")?;
            Ok(dbs)
        })
        .await
    }

    pub async fn get_tables(&self, database: &str) -> DbResult<Vec<String>> {
        let database = sanitize_identifier(database)?;
        self.run_cancellable(move |pool| {
            let mut conn = get_live_conn_from_pool(&pool)?;
            let tables: Vec<String> = conn.query(format!("SHOW TABLES FROM `{}`", database))?;
            Ok(tables)
        })
        .await
    }
}

fn get_live_conn_from_pool(pool: &Pool) -> DbResult<PooledConn> {
    let mut conn = pool.get_conn()?;
    if conn.query_drop("SELECT 1").is_err() {
        warn!("Dead connection detected, reconnecting...");
        conn = pool.get_conn()?;
    }
    Ok(conn)
}

// ─── SSH Tunnel ───────────────────────────────────────────────────────────────

/// Expand `~` and `~/path` to the user's home directory.
/// Use HOME (Unix) or USERPROFILE (Windows) — no external dependencies.
/// Paths that do not begin with `~` are returned untouched.
fn expand_tilde(path: &str) -> String {
    let home = std::env::var_os("HOME").or_else(|| std::env::var_os("USERPROFILE"));

    let Some(home) = home else {
        return path.to_owned();
    };

    if path == "~" {
        return home.to_string_lossy().into_owned();
    }

    if let Some(rest) = path.strip_prefix("~/") {
        return std::path::Path::new(&home)
            .join(rest)
            .to_string_lossy()
            .into_owned();
    }

    path.to_owned()
}

/// russh client handler — accepts all host keys (first-connect trust model).
struct SshClientHandler {
    host: String,
    port: u16,
    known_hosts_path: PathBuf,
    pending_host_key: Arc<StdMutex<Option<PendingSshHostKeyApproval>>>,
}

impl russh::client::Handler for SshClientHandler {
    type Error = DbError;

    async fn check_server_key(
        &mut self,
        server_public_key: &PublicKeyOrCertificate,
    ) -> Result<bool, Self::Error> {
        validate_server_key_against_known_hosts_path(
            &self.host,
            self.port,
            server_public_key,
            &self.known_hosts_path,
            &self.pending_host_key,
        )?;

        Ok(true)
    }
}

/// Opens a local → remote SSH tunnel using russh (pure Rust, no ssh binary required).
/// Returns (Handle, local_port). Handle must stay alive for the tunnel to remain open.
///
/// Spawns a Tokio task that accepts TCP connections on the local port and
/// forwards each one through a russh direct-tcpip channel to the remote host.
async fn open_ssh_tunnel(
    ssh_cfg: &SshConfig,
    remote_host: &str,
    remote_port: u16,
    pending_host_key: Arc<StdMutex<Option<PendingSshHostKeyApproval>>>,
) -> DbResult<SshTunnel> {
    // ── Validate key file ────────────────────────────────────────────────
    if let Some(ref key_path) = ssh_cfg.private_key_path {
        let expanded = expand_tilde(key_path);
        if !std::path::Path::new(&expanded).exists() {
            return Err(SshError::KeyFileNotFound { path: expanded }.into());
        }
    }

    let known_hosts_path = default_known_hosts_path()?;

    // ── Connect + SSH handshake ──────────────────────────────────────────
    info!(
        "SSH connecting: {}@{}:{}",
        ssh_cfg.username, ssh_cfg.host, ssh_cfg.port
    );

    let config = Arc::new(russh::client::Config::default());

    let mut session = russh::client::connect(
        config,
        (ssh_cfg.host.as_str(), ssh_cfg.port),
        SshClientHandler {
            host: ssh_cfg.host.clone(),
            port: ssh_cfg.port,
            known_hosts_path: known_hosts_path.clone(),
            pending_host_key,
        },
    )
    .await
    .map_err(|e| match e {
        DbError::SshTunnel(SshError::HostKeyMismatch { .. }) => e,
        other => {
            let msg = other.to_string().to_lowercase();
            if msg.contains("connection refused")
                || msg.contains("timed out")
                || msg.contains("no route")
                || msg.contains("network unreachable")
            {
                DbError::SshTunnel(SshError::HostUnreachable {
                    host: ssh_cfg.host.clone(),
                    port: ssh_cfg.port,
                    reason: other.to_string(),
                })
            } else {
                other
            }
        }
    })?;

    // ── Authenticate ─────────────────────────────────────────────────────
    if let Some(ref key_path) = ssh_cfg.private_key_path {
        let expanded = expand_tilde(key_path);
        let key =
            russh::keys::load_secret_key(&expanded, ssh_cfg.password.as_deref()).map_err(|e| {
                error!("SSH Failed to load key '{}': {}", expanded, e);
                DbError::SshTunnel(SshError::KeyFileNotFound {
                    path: expanded.clone(),
                })
            })?;

        info!(
            "SSH Key loaded: {} algorithm={:?}",
            expanded,
            key.algorithm()
        );

        // RSA keys require an explicit hash algorithm — modern OpenSSH servers
        // reject RSA without SHA2. Use SHA2-256 for RSA, None for Ed25519/ECDSA.
        let hash_alg = match key.algorithm() {
            russh::keys::Algorithm::Rsa { .. } => Some(russh::keys::HashAlg::Sha256),
            _ => None,
        };
        let key_with_hash = russh::keys::key::PrivateKeyWithHashAlg::new(Arc::new(key), hash_alg);

        let auth_result = session
            .authenticate_publickey(&ssh_cfg.username, key_with_hash)
            .await
            .map_err(|e| {
                error!("SSH authenticate_publickey error: {}", e);
                DbError::SshTunnel(SshError::AuthFailed {
                    user: ssh_cfg.username.clone(),
                    host: ssh_cfg.host.clone(),
                    port: ssh_cfg.port,
                })
            })?;

        info!("SSH publickey auth result: {:?}", auth_result);

        if !auth_result.success() {
            return Err(DbError::SshTunnel(SshError::AuthFailed {
                user: ssh_cfg.username.clone(),
                host: ssh_cfg.host.clone(),
                port: ssh_cfg.port,
            }));
        }
    } else if let Some(ref password) = ssh_cfg.password {
        let auth_result: russh::client::AuthResult = session
            .authenticate_password(&ssh_cfg.username, password)
            .await
            .map_err(|_| {
                DbError::SshTunnel(SshError::AuthFailed {
                    user: ssh_cfg.username.clone(),
                    host: ssh_cfg.host.clone(),
                    port: ssh_cfg.port,
                })
            })?;

        if !auth_result.success() {
            return Err(DbError::SshTunnel(SshError::AuthFailed {
                user: ssh_cfg.username.clone(),
                host: ssh_cfg.host.clone(),
                port: ssh_cfg.port,
            }));
        }
    } else {
        return Err(DbError::SshTunnel(SshError::Io(
            "No authentication method — supply private_key_path or password".into(),
        )));
    }

    info!(
        "SSH authenticated: {}@{}:{}",
        ssh_cfg.username, ssh_cfg.host, ssh_cfg.port
    );

    // ── Bind local port ──────────────────────────────────────────────────
    let listener = TcpListener::bind("127.0.0.1:0").await.map_err(|e| {
        DbError::SshTunnel(SshError::Io(format!(
            "Failed to bind local port: {}",
            format_io_error(&e)
        )))
    })?;
    let local_port = listener
        .local_addr()
        .map_err(|e| DbError::SshTunnel(SshError::Io(format_io_error(&e))))?
        .port();

    {
        let verify_channel = session
            .channel_open_direct_tcpip(remote_host, remote_port as u32, "127.0.0.1", 0)
            .await
            .map_err(|e| {
                DbError::SshTunnel(SshError::PortForwardFailed {
                    local_port,
                    remote_host: remote_host.to_owned(),
                    remote_port,
                    reason: format_russh_error(&e),
                })
            })?;

        let _ = verify_channel.close().await;
    }

    // ── Spawn forwarding task ────────────────────────────────────────────
    // Arc<Mutex> lets the spawned task share the session handle safely.
    let session_arc = Arc::new(tokio::sync::Mutex::new(session));
    let session_task = Arc::clone(&session_arc);
    let rhost = remote_host.to_string();

    let accept_task = tokio::spawn(async move {
        info!(
            "SSH Forwarding task started — listening on 127.0.0.1:{}",
            local_port
        );
        loop {
            match listener.accept().await {
                Ok((mut local_stream, peer)) => {
                    info!("SSH Accepted connection from {}", peer);
                    let sess = Arc::clone(&session_task);
                    let rh = rhost.clone();
                    tokio::spawn(async move {
                        info!("SSH Opening direct-tcpip channel to {}:{}", rh, remote_port);
                        let ch = {
                            let guard = sess.lock().await;
                            guard
                                .channel_open_direct_tcpip(&rh, remote_port as u32, "127.0.0.1", 0)
                                .await
                        };
                        match ch {
                            Ok(channel) => {
                                info!("SSH Channel opened, proxying data");
                                let mut remote_stream = channel.into_stream();
                                match tokio::io::copy_bidirectional(
                                    &mut local_stream,
                                    &mut remote_stream,
                                )
                                .await
                                {
                                    Ok((tx, rx)) => {
                                        info!("SSH Connection closed (tx={} rx={})", tx, rx)
                                    }
                                    Err(e) => info!("SSH Connection closed: {}", e),
                                }
                            }
                            Err(e) => {
                                let forward_error = SshError::PortForwardFailed {
                                    local_port,
                                    remote_host: rh.clone(),
                                    remote_port,
                                    reason: e.to_string(),
                                };
                                error!("{}", forward_error);
                                let _ = tokio::io::AsyncWriteExt::shutdown(&mut local_stream).await;
                            }
                        }
                    });
                }
                Err(e) => {
                    info!("SSH Tunnel listener closed: {}", e);
                    break;
                }
            }
        }
    });

    info!(
        "SSH tunnel active: 127.0.0.1:{} -> {}:{}",
        local_port, remote_host, remote_port
    );

    // Yield to let the forwarding task start before MySQL pool tries to connect.
    // Without this the pool connects before the task is scheduled and the
    // connection attempt to 127.0.0.1:PORT is refused.
    tokio::task::yield_now().await;

    Ok(SshTunnel {
        session: session_arc,
        accept_task,
        local_port,
    })
}

fn default_known_hosts_path() -> DbResult<PathBuf> {
    std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .map(PathBuf::from)
        .map(|home| home.join(".ssh").join("known_hosts"))
        .ok_or_else(|| {
            DbError::SshTunnel(SshError::Io(
                "Could not determine home directory for SSH known_hosts".into(),
            ))
        })
}

fn remove_known_hosts_line(path: &Path, line_to_remove: usize) -> DbResult<()> {
    if line_to_remove == 0 || !path.exists() {
        return Ok(());
    }

    let content = fs::read_to_string(path).map_err(|error| {
        DbError::SshTunnel(SshError::Io(format!(
            "Failed to read SSH known_hosts at {}: {}",
            path.display(),
            format_io_error(&error)
        )))
    })?;

    let mut rewritten = String::new();
    for (index, line) in content.lines().enumerate() {
        if index + 1 != line_to_remove {
            rewritten.push_str(line);
            rewritten.push('\n');
        }
    }

    fs::write(path, rewritten).map_err(|error| {
        DbError::SshTunnel(SshError::Io(format!(
            "Failed to update SSH known_hosts at {}: {}",
            path.display(),
            format_io_error(&error)
        )))
    })
}

fn validate_server_key_against_known_hosts_path(
    host: &str,
    port: u16,
    server_public_key: &PublicKeyOrCertificate,
    known_hosts_path: &Path,
    pending_host_key: &Arc<StdMutex<Option<PendingSshHostKeyApproval>>>,
) -> DbResult<()> {
    let fingerprint = server_public_key
        .public_key()
        .fingerprint(HashAlg::Sha256)
        .to_string();
    let known_hosts_path_string = known_hosts_path.display().to_string();

    match russh::keys::check_known_hosts_path(
        host,
        port,
        &server_public_key.public_key(),
        known_hosts_path,
    ) {
        Ok(true) => {
            if let Ok(mut guard) = pending_host_key.lock() {
                *guard = None;
            }
            info!(
                "SSH host key verified for {}:{} ({}) via {}",
                host,
                port,
                fingerprint,
                known_hosts_path.display()
            );
            Ok(())
        }
        Ok(false) => {
            let pending = PendingSshHostKey {
                host: host.to_owned(),
                port,
                fingerprint,
                known_hosts_path: known_hosts_path_string,
                known_hosts_line: None,
                reason: "server key is not present in known_hosts".into(),
            };
            store_pending_host_key(pending_host_key, &pending, server_public_key)?;
            Err(DbError::SshTunnel(SshError::HostKeyMismatch {
                host: pending.host,
                port: pending.port,
                fingerprint: pending.fingerprint,
                known_hosts_path: pending.known_hosts_path,
                reason: pending.reason,
            }))
        }
        Err(russh::keys::Error::KeyChanged { line }) => {
            let pending = PendingSshHostKey {
                host: host.to_owned(),
                port,
                fingerprint,
                known_hosts_path: known_hosts_path_string,
                known_hosts_line: Some(line),
                reason: format!(
                    "known_hosts entry on line {} does not match the presented key",
                    line
                ),
            };
            store_pending_host_key(pending_host_key, &pending, server_public_key)?;
            Err(DbError::SshTunnel(SshError::HostKeyMismatch {
                host: pending.host,
                port: pending.port,
                fingerprint: pending.fingerprint,
                known_hosts_path: pending.known_hosts_path,
                reason: pending.reason,
            }))
        }
        Err(error) => Err(DbError::SshTunnel(SshError::Io(format!(
            "Failed to validate SSH host key using {}: {}",
            known_hosts_path.display(),
            error
        )))),
    }
}

fn store_pending_host_key(
    pending_host_key: &Arc<StdMutex<Option<PendingSshHostKeyApproval>>>,
    pending: &PendingSshHostKey,
    server_public_key: &PublicKeyOrCertificate,
) -> DbResult<()> {
    let mut guard = pending_host_key.lock().map_err(|_| {
        DbError::SshTunnel(SshError::Io("pending SSH host key lock poisoned".into()))
    })?;
    *guard = Some(PendingSshHostKeyApproval {
        pending: pending.clone(),
        public_key: server_public_key.public_key(),
    });
    Ok(())
}

// ─── Utilitários ─────────────────────────────────────────────────────────────

type RawQueryRows = (Vec<String>, Vec<Vec<Option<String>>>);

fn fetch_rows(
    conn: &mut PooledConn,
    query: &str,
    params: &mysql::Params,
    capacity: usize,
) -> DbResult<RawQueryRows> {
    let result = conn.exec_iter(query, params.clone())?;

    let cols: Vec<Column> = result.columns().as_ref().to_vec();
    let columns: Vec<String> = cols.iter().map(|c| c.name_str().to_string()).collect();
    let col_count = columns.len();

    let mut rows: Vec<Vec<Option<String>>> = Vec::with_capacity(capacity);

    for row_result in result {
        let row: Row = row_result?;
        let mut values: Vec<Option<String>> = Vec::with_capacity(col_count);

        for (i, col_name) in columns.iter().enumerate().take(col_count) {
            let val = match row.get_opt::<Value, usize>(i) {
                Some(Ok(Value::NULL)) | None => None,
                Some(Ok(v)) => Some(value_to_string(v)),
                Some(Err(e)) => {
                    return Err(DbError::ValueConversion {
                        column: col_name.clone(),
                        details: e.to_string(),
                    })
                }
            };
            values.push(val);
        }
        rows.push(values);
    }

    Ok((columns, rows))
}

fn json_to_mysql_value(value: &serde_json::Value) -> mysql::Value {
    match value {
        serde_json::Value::Null => mysql::Value::NULL,
        serde_json::Value::Bool(b) => mysql::Value::Int(i64::from(*b)),
        serde_json::Value::Number(n) => {
            if let Some(i) = n.as_i64() {
                mysql::Value::Int(i)
            } else if let Some(u) = n.as_u64() {
                mysql::Value::UInt(u)
            } else {
                mysql::Value::Double(n.as_f64().unwrap_or(0.0))
            }
        }
        serde_json::Value::String(s) => mysql::Value::Bytes(s.clone().into_bytes()),
        other => mysql::Value::Bytes(other.to_string().into_bytes()),
    }
}

fn sanitize_identifier(name: &str) -> DbResult<String> {
    if !name.is_empty() && name.chars().all(|c| c.is_alphanumeric() || c == '_') {
        Ok(name.to_string())
    } else {
        Err(DbError::InvalidIdentifier(name.to_string()))
    }
}

fn escape_sql_literal(value: &str) -> String {
    // MySQL treats backslash as an escape character inside string literals, so
    // a trailing `\` could escape the closing quote. Escape backslashes first,
    // then quotes and control characters (same scheme as the frontend helper).
    value
        .replace('\\', "\\\\")
        .replace('\0', "\\0")
        .replace('\n', "\\n")
        .replace('\r', "\\r")
        .replace('\u{1a}', "\\Z")
        .replace('\'', "''")
}

fn value_to_string(v: Value) -> String {
    match v {
        Value::Bytes(b) => String::from_utf8(b)
            .unwrap_or_else(|e| String::from_utf8_lossy(e.as_bytes()).into_owned()),
        Value::Int(i) => i.to_string(),
        Value::UInt(u) => u.to_string(),
        Value::Float(f) => f.to_string(),
        Value::Double(d) => d.to_string(),
        Value::Date(y, m, d, h, min, s, ms) => {
            format!(
                "{:04}-{:02}-{:02} {:02}:{:02}:{:02}.{:06}",
                y, m, d, h, min, s, ms
            )
        }
        Value::Time(neg, days, h, min, s, ms) => {
            let sign = if neg { "-" } else { "" };
            format!(
                "{}{}:{:02}:{:02}.{:06}",
                sign,
                days * 24 + h as u32,
                min,
                s,
                ms
            )
        }
        Value::NULL => String::from("NULL"),
    }
}

#[cfg(test)]
mod tests {
    use super::{
        escape_sql_literal, is_connection_lost_error, json_to_mysql_value, sanitize_identifier,
        validate_server_key_against_known_hosts_path, PendingSshHostKeyApproval,
    };
    use crate::error::{DbError, SshError};
    use russh::keys::{parse_public_key_base64, PublicKeyOrCertificate};
    use std::{
        fs,
        path::PathBuf,
        sync::{Arc, Mutex as StdMutex},
        time::{SystemTime, UNIX_EPOCH},
    };

    fn unique_test_dir() -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("system time should be after unix epoch")
            .as_nanos();

        std::env::temp_dir().join(format!("rift-known-hosts-test-{nanos}"))
    }

    fn pending_store() -> Arc<StdMutex<Option<PendingSshHostKeyApproval>>> {
        Arc::new(StdMutex::new(None))
    }

    #[test]
    fn connection_lost_classification_covers_connectivity_errors() {
        use std::io::{Error as IoError, ErrorKind};

        assert!(!is_connection_lost_error(&DbError::NotConnected));
        assert!(is_connection_lost_error(&DbError::MySql(
            mysql::Error::IoError(IoError::new(ErrorKind::ConnectionRefused, "refused"))
        )));
        assert!(!is_connection_lost_error(&DbError::MySql(
            mysql::Error::DriverError(mysql::error::DriverError::MixedParams)
        )));
        assert!(!is_connection_lost_error(&DbError::Cancelled));
    }

    #[test]
    fn accepts_safe_sql_identifiers() {
        assert_eq!(sanitize_identifier("db_01").unwrap(), "db_01");
        assert_eq!(sanitize_identifier("users").unwrap(), "users");
    }

    #[test]
    fn rejects_unsafe_sql_identifiers() {
        assert!(sanitize_identifier("db-name").is_err());
        assert!(sanitize_identifier("db name").is_err());
        assert!(sanitize_identifier("").is_err());
        assert!(sanitize_identifier("db`; DROP TABLE users; --").is_err());
    }

    #[test]
    fn escapes_sql_literals_with_standard_quote_escaping() {
        assert_eq!(escape_sql_literal("O'Reilly"), "O''Reilly");
        assert_eq!(escape_sql_literal("back\\slash"), "back\\\\slash");
        assert_eq!(escape_sql_literal("trailing\\"), "trailing\\\\");
        assert_eq!(
            escape_sql_literal("a\nb\rc\u{0}d\u{1a}e"),
            "a\\nb\\rc\\0d\\Ze"
        );
    }

    #[test]
    fn accepts_known_host_key_from_known_hosts_file() {
        let dir = unique_test_dir();
        fs::create_dir_all(&dir).expect("test directory should be created");
        let path = dir.join("known_hosts");
        fs::write(
            &path,
            "[localhost]:13265 ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIJdD7y3aLq454yWBdwLWbieU1ebz9/cu7/QEXn9OIeZJ\n",
        )
        .expect("known_hosts should be written");
        let key = parse_public_key_base64(
            "AAAAC3NzaC1lZDI1NTE5AAAAIJdD7y3aLq454yWBdwLWbieU1ebz9/cu7/QEXn9OIeZJ",
        )
        .expect("public key should parse");
        let pending = pending_store();

        validate_server_key_against_known_hosts_path(
            "localhost",
            13265,
            &PublicKeyOrCertificate::PublicKey {
                key,
                hash_alg: None,
            },
            &path,
            &pending,
        )
        .expect("known host key should be accepted");

        fs::remove_dir_all(&dir).expect("test directory should be removed");
    }

    #[test]
    fn rejects_unknown_host_key_when_not_in_known_hosts_file() {
        let dir = unique_test_dir();
        fs::create_dir_all(&dir).expect("test directory should be created");
        let path = dir.join("known_hosts");
        fs::write(&path, "").expect("known_hosts should be written");
        let key = parse_public_key_base64(
            "AAAAC3NzaC1lZDI1NTE5AAAAIJdD7y3aLq454yWBdwLWbieU1ebz9/cu7/QEXn9OIeZJ",
        )
        .expect("public key should parse");
        let pending = pending_store();

        let error = validate_server_key_against_known_hosts_path(
            "localhost",
            13265,
            &PublicKeyOrCertificate::PublicKey {
                key,
                hash_alg: None,
            },
            &path,
            &pending,
        )
        .expect_err("unknown host key should be rejected");

        match error {
            DbError::SshTunnel(SshError::HostKeyMismatch { fingerprint, .. }) => {
                assert!(fingerprint.starts_with("SHA256:"));
            }
            other => panic!("unexpected error: {other}"),
        }
        assert!(pending
            .lock()
            .unwrap()
            .as_ref()
            .unwrap()
            .pending
            .known_hosts_line
            .is_none());

        fs::remove_dir_all(&dir).expect("test directory should be removed");
    }

    #[test]
    fn rejects_changed_host_key_when_known_hosts_entry_differs() {
        let dir = unique_test_dir();
        fs::create_dir_all(&dir).expect("test directory should be created");
        let path = dir.join("known_hosts");
        fs::write(
            &path,
            "[localhost]:13265 ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIA6rWI3G1sz07DnfFlrouTcysQlj2P+jpNSOEWD9OJ3X\n",
        )
        .expect("known_hosts should be written");
        let presented_key = parse_public_key_base64(
            "AAAAC3NzaC1lZDI1NTE5AAAAIJdD7y3aLq454yWBdwLWbieU1ebz9/cu7/QEXn9OIeZJ",
        )
        .expect("public key should parse");
        let pending = pending_store();

        let error = validate_server_key_against_known_hosts_path(
            "localhost",
            13265,
            &PublicKeyOrCertificate::PublicKey {
                key: presented_key,
                hash_alg: None,
            },
            &path,
            &pending,
        )
        .expect_err("changed host key should be rejected");

        match error {
            DbError::SshTunnel(SshError::HostKeyMismatch { reason, .. }) => {
                assert!(reason.contains("line"));
            }
            other => panic!("unexpected error: {other}"),
        }
        assert_eq!(
            pending
                .lock()
                .unwrap()
                .as_ref()
                .unwrap()
                .pending
                .known_hosts_line,
            Some(1)
        );

        fs::remove_dir_all(&dir).expect("test directory should be removed");
    }

    #[test]
    fn json_to_mysql_value_maps_types() {
        assert!(matches!(
            json_to_mysql_value(&serde_json::Value::Null),
            mysql::Value::NULL
        ));
        assert!(matches!(
            json_to_mysql_value(&serde_json::json!(true)),
            mysql::Value::Int(1)
        ));
        assert!(matches!(
            json_to_mysql_value(&serde_json::json!(false)),
            mysql::Value::Int(0)
        ));
        assert!(matches!(
            json_to_mysql_value(&serde_json::json!(42)),
            mysql::Value::Int(42)
        ));
        assert!(matches!(
            json_to_mysql_value(&serde_json::json!(-3)),
            mysql::Value::Int(-3)
        ));
        assert!(matches!(
            json_to_mysql_value(&serde_json::json!(1.5)),
            mysql::Value::Double(1.5)
        ));
        match json_to_mysql_value(&serde_json::json!("sword")) {
            mysql::Value::Bytes(b) => assert_eq!(String::from_utf8(b).unwrap(), "sword"),
            other => panic!("expected Bytes, got {other:?}"),
        }
    }

    #[test]
    fn json_to_mysql_value_escapes_strings_as_bytes() {
        match json_to_mysql_value(&serde_json::json!("a'b; DROP TABLE x")) {
            mysql::Value::Bytes(b) => {
                assert_eq!(String::from_utf8(b).unwrap(), "a'b; DROP TABLE x")
            }
            other => panic!("expected Bytes, got {other:?}"),
        }
    }

    #[test]
    fn sanitize_identifier_rejects_injection() {
        assert!(sanitize_identifier("entry").is_ok());
        assert!(sanitize_identifier("id").is_ok());
        assert!(sanitize_identifier("1; DROP TABLE x").is_err());
        assert!(sanitize_identifier("").is_err());
        assert!(sanitize_identifier("a b").is_err());
        assert!(sanitize_identifier("`id`").is_err());
    }
}
