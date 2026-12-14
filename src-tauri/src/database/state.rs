use std::sync::{
    atomic::{AtomicUsize, Ordering},
    Arc, Mutex,
};

use crate::datetime::now_rfc3339;
use crate::error::DbError;
use serde::{Deserialize, Serialize};
use tokio::sync::watch;

use super::database::ConnectionConfig;

pub const CONNECTION_STATE_EVENT: &str = "connection://state";
pub const RECONNECT_BACKOFF_MS: &[u64] = &[2_000, 5_000, 10_000, 20_000];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ConnectionLifecycleStatus {
    Disconnected,
    Connecting,
    Connected,
    Reconnecting,
    Lost,
    Error,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActiveConnectionDescriptor {
    pub id: String,
    pub name: String,
    pub host: String,
    pub port: u16,
    pub username: String,
    pub database: Option<String>,
    pub engine: Option<String>,
    pub color: Option<String>,
    pub ssh_enabled: bool,
    pub ssl_enabled: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionErrorDetails {
    pub category: String,
    pub message: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionStateSnapshot {
    pub status: ConnectionLifecycleStatus,
    pub active_connection: Option<ActiveConnectionDescriptor>,
    /// Multi-connection-ready slot holding active descriptor(s) without enabling simultaneous UI yet.
    pub connections: Vec<ActiveConnectionDescriptor>,
    pub attempt_id: u64,
    pub last_error: Option<ConnectionErrorDetails>,
    pub in_flight_queries: usize,
    pub reconnect_attempt: u32,
    pub max_reconnect_attempts: u32,
    pub next_retry_ms: Option<u64>,
    pub updated_at: String,
}

impl Default for ConnectionStateSnapshot {
    fn default() -> Self {
        Self {
            status: ConnectionLifecycleStatus::Disconnected,
            active_connection: None,
            connections: Vec::new(),
            attempt_id: 0,
            last_error: None,
            in_flight_queries: 0,
            reconnect_attempt: 0,
            max_reconnect_attempts: RECONNECT_BACKOFF_MS.len() as u32,
            next_retry_ms: None,
            updated_at: now_rfc3339(),
        }
    }
}

pub fn classify_connection_error(message: &str) -> ConnectionErrorDetails {
    let lower = message.to_lowercase();
    let category = if lower.contains("cancel") {
        "cancelled"
    } else if lower.contains("timeout") || lower.contains("timed out") {
        "timeout"
    } else if lower.contains("access denied")
        || lower.contains("authentication")
        || lower.contains("password")
        || lower.contains("using password")
    {
        "credentials"
    } else if lower.contains("ssh")
        || lower.contains("known_hosts")
        || lower.contains("host key")
        || lower.contains("private key")
        || lower.contains("port forward")
    {
        "ssh"
    } else if lower.contains("ssl")
        || lower.contains("tls")
        || lower.contains("certificate")
        || lower.contains("handshake")
    {
        "ssl"
    } else if lower.contains("connection refused")
        || lower.contains("could not connect")
        || lower.contains("server disconnected")
        || lower.contains("unreachable")
        || lower.contains("broken pipe")
        || lower.contains("connection reset")
        || lower.contains("server has gone away")
        || lower.contains("lost connection")
        || lower.contains("dns")
        || lower.contains("name resolution")
    {
        "network"
    } else {
        "unknown"
    };

    ConnectionErrorDetails {
        category: category.to_string(),
        message: message.to_string(),
    }
}

pub fn classify_db_error(err: &DbError) -> ConnectionErrorDetails {
    let category = match err {
        DbError::SshTunnel(_) => "ssh",
        DbError::NotConnected => "network",
        DbError::Cancelled => "cancelled",
        DbError::MySql(mysql_err) => {
            if let mysql::Error::IoError(io_err) = mysql_err {
                if matches!(
                    io_err.kind(),
                    std::io::ErrorKind::TimedOut | std::io::ErrorKind::WouldBlock
                ) {
                    "timeout"
                } else {
                    "network"
                }
            } else if mysql_err.is_connectivity_error() {
                "network"
            } else if let mysql::Error::MySqlError(server_err) = mysql_err {
                match server_err.code {
                    1045 => "credentials",
                    1927 | 2002 | 2003 | 2006 | 2013 | 2055 => "network",
                    _ => return classify_connection_error(&err.to_string()),
                }
            } else {
                return classify_connection_error(&err.to_string());
            }
        }
        _ => return classify_connection_error(&err.to_string()),
    };

    ConnectionErrorDetails {
        category: category.to_string(),
        message: err.to_string(),
    }
}

type StateEmitter = Arc<dyn Fn(ConnectionStateSnapshot) + Send + Sync>;

struct Inner {
    snapshot: ConnectionStateSnapshot,
    attempt_seq: u64,
    reconnect_generation: u64,
    connect_cancel_tx: Option<watch::Sender<bool>>,
    reconnect_cancel_tx: Option<watch::Sender<bool>>,
    last_descriptor: Option<ActiveConnectionDescriptor>,
    last_config: Option<ConnectionConfig>,
}

pub struct ConnectionCoordinator {
    inner: Mutex<Inner>,
    in_flight_queries: Arc<AtomicUsize>,
    emitter: Mutex<Option<StateEmitter>>,
}

impl ConnectionCoordinator {
    pub fn new(in_flight_queries: Arc<AtomicUsize>) -> Self {
        Self {
            inner: Mutex::new(Inner {
                snapshot: ConnectionStateSnapshot::default(),
                attempt_seq: 0,
                reconnect_generation: 0,
                connect_cancel_tx: None,
                reconnect_cancel_tx: None,
                last_descriptor: None,
                last_config: None,
            }),
            in_flight_queries,
            emitter: Mutex::new(None),
        }
    }

    pub fn set_emitter(&self, emitter: StateEmitter) {
        if let Ok(mut guard) = self.emitter.lock() {
            *guard = Some(emitter);
        }
    }

    fn emit(&self, snapshot: &ConnectionStateSnapshot) {
        if let Ok(guard) = self.emitter.lock() {
            if let Some(ref emitter) = *guard {
                emitter(snapshot.clone());
            }
        }
    }

    pub fn in_flight_count(&self) -> usize {
        self.in_flight_queries.load(Ordering::SeqCst)
    }

    pub fn snapshot(&self) -> ConnectionStateSnapshot {
        let in_flight = self.in_flight_count();
        let Ok(mut guard) = self.inner.lock() else {
            return ConnectionStateSnapshot::default();
        };
        guard.snapshot.in_flight_queries = in_flight;
        guard.snapshot.clone()
    }

    pub fn begin_connect(&self) -> Result<(u64, watch::Receiver<bool>), String> {
        let snapshot = {
            let mut guard = self
                .inner
                .lock()
                .map_err(|_| "connection state lock poisoned".to_string())?;

            if guard.snapshot.status == ConnectionLifecycleStatus::Connecting {
                return Err("Connection attempt already in progress".to_string());
            }

            if let Some(tx) = guard.reconnect_cancel_tx.take() {
                let _ = tx.send(true);
            }
            guard.reconnect_generation = guard.reconnect_generation.wrapping_add(1);
            guard.attempt_seq = guard.attempt_seq.wrapping_add(1);
            let attempt_id = guard.attempt_seq;

            let (cancel_tx, cancel_rx) = watch::channel(false);
            guard.connect_cancel_tx = Some(cancel_tx);

            guard.snapshot = ConnectionStateSnapshot {
                status: ConnectionLifecycleStatus::Connecting,
                active_connection: None,
                connections: Vec::new(),
                attempt_id,
                last_error: None,
                in_flight_queries: self.in_flight_count(),
                reconnect_attempt: 0,
                max_reconnect_attempts: RECONNECT_BACKOFF_MS.len() as u32,
                next_retry_ms: None,
                updated_at: now_rfc3339(),
            };

            (attempt_id, cancel_rx, guard.snapshot.clone())
        };

        self.emit(&snapshot.2);
        Ok((snapshot.0, snapshot.1))
    }

    pub fn finish_connect_success(
        &self,
        attempt_id: u64,
        descriptor: ActiveConnectionDescriptor,
        config: ConnectionConfig,
    ) -> Result<ConnectionStateSnapshot, String> {
        let snapshot = {
            let mut guard = self
                .inner
                .lock()
                .map_err(|_| "connection state lock poisoned".to_string())?;

            if guard.snapshot.status != ConnectionLifecycleStatus::Connecting
                || guard.snapshot.attempt_id != attempt_id
            {
                return Err("Connection attempt was cancelled".to_string());
            }

            guard.connect_cancel_tx = None;
            guard.last_descriptor = Some(descriptor.clone());
            guard.last_config = Some(config);
            guard.snapshot = ConnectionStateSnapshot {
                status: ConnectionLifecycleStatus::Connected,
                active_connection: Some(descriptor.clone()),
                connections: vec![descriptor],
                attempt_id,
                last_error: None,
                in_flight_queries: self.in_flight_count(),
                reconnect_attempt: 0,
                max_reconnect_attempts: RECONNECT_BACKOFF_MS.len() as u32,
                next_retry_ms: None,
                updated_at: now_rfc3339(),
            };
            guard.snapshot.clone()
        };

        self.emit(&snapshot);
        Ok(snapshot)
    }

    pub fn finish_connect_error(
        &self,
        attempt_id: u64,
        raw_error: &str,
    ) -> Option<ConnectionStateSnapshot> {
        let snapshot = {
            let mut guard = self.inner.lock().ok()?;
            if guard.snapshot.status != ConnectionLifecycleStatus::Connecting
                || guard.snapshot.attempt_id != attempt_id
            {
                return None;
            }
            guard.connect_cancel_tx = None;
            guard.last_descriptor = None;
            guard.last_config = None;
            guard.snapshot = ConnectionStateSnapshot {
                status: ConnectionLifecycleStatus::Error,
                active_connection: None,
                connections: Vec::new(),
                attempt_id,
                last_error: Some(classify_connection_error(raw_error)),
                in_flight_queries: self.in_flight_count(),
                reconnect_attempt: 0,
                max_reconnect_attempts: RECONNECT_BACKOFF_MS.len() as u32,
                next_retry_ms: None,
                updated_at: now_rfc3339(),
            };
            guard.snapshot.clone()
        };

        self.emit(&snapshot);
        Some(snapshot)
    }

    pub fn cancel_connect(&self) -> ConnectionStateSnapshot {
        let (maybe_emit, snapshot) = {
            let Ok(mut guard) = self.inner.lock() else {
                return ConnectionStateSnapshot::default();
            };

            let mut changed = false;
            if let Some(tx) = guard.connect_cancel_tx.take() {
                let _ = tx.send(true);
                changed = true;
            }
            if let Some(tx) = guard.reconnect_cancel_tx.take() {
                let _ = tx.send(true);
            }
            guard.reconnect_generation = guard.reconnect_generation.wrapping_add(1);

            if guard.snapshot.status == ConnectionLifecycleStatus::Connecting {
                guard.snapshot = ConnectionStateSnapshot {
                    status: ConnectionLifecycleStatus::Disconnected,
                    active_connection: None,
                    connections: Vec::new(),
                    attempt_id: guard.attempt_seq,
                    last_error: None,
                    in_flight_queries: self.in_flight_count(),
                    reconnect_attempt: 0,
                    max_reconnect_attempts: RECONNECT_BACKOFF_MS.len() as u32,
                    next_retry_ms: None,
                    updated_at: now_rfc3339(),
                };
                changed = true;
            } else if guard.snapshot.status == ConnectionLifecycleStatus::Reconnecting {
                guard.snapshot.status = ConnectionLifecycleStatus::Lost;
                guard.snapshot.next_retry_ms = None;
                guard.snapshot.updated_at = now_rfc3339();
                changed = true;
            }

            guard.snapshot.in_flight_queries = self.in_flight_count();
            (changed, guard.snapshot.clone())
        };

        if maybe_emit {
            self.emit(&snapshot);
        }
        snapshot
    }

    pub fn prepare_disconnect(&self, cancel_pending: bool) -> Result<(), String> {
        let in_flight = self.in_flight_count();
        if in_flight > 0 && !cancel_pending {
            return Err(format!("PENDING_QUERIES:{in_flight}"));
        }

        let mut guard = self
            .inner
            .lock()
            .map_err(|_| "connection state lock poisoned".to_string())?;
        if let Some(tx) = guard.connect_cancel_tx.take() {
            let _ = tx.send(true);
        }
        if let Some(tx) = guard.reconnect_cancel_tx.take() {
            let _ = tx.send(true);
        }
        guard.reconnect_generation = guard.reconnect_generation.wrapping_add(1);
        Ok(())
    }

    pub fn complete_disconnect(&self) -> ConnectionStateSnapshot {
        let snapshot = {
            let Ok(mut guard) = self.inner.lock() else {
                return ConnectionStateSnapshot::default();
            };

            guard.last_descriptor = None;
            guard.last_config = None;
            guard.snapshot = ConnectionStateSnapshot {
                status: ConnectionLifecycleStatus::Disconnected,
                active_connection: None,
                connections: Vec::new(),
                attempt_id: guard.attempt_seq,
                last_error: None,
                in_flight_queries: self.in_flight_count(),
                reconnect_attempt: 0,
                max_reconnect_attempts: RECONNECT_BACKOFF_MS.len() as u32,
                next_retry_ms: None,
                updated_at: now_rfc3339(),
            };
            guard.snapshot.clone()
        };

        self.emit(&snapshot);
        snapshot
    }

    /// Marks an active connection as lost and prepares a cancellable bounded backoff reconnect cycle.
    pub fn mark_connection_lost(
        &self,
        error: ConnectionErrorDetails,
    ) -> Option<(u64, ConnectionConfig, watch::Receiver<bool>)> {
        let result = {
            let mut guard = self.inner.lock().ok()?;
            if guard.snapshot.status != ConnectionLifecycleStatus::Connected {
                return None;
            }
            let cfg = guard.last_config.clone()?;

            if let Some(tx) = guard.reconnect_cancel_tx.take() {
                let _ = tx.send(true);
            }
            guard.reconnect_generation = guard.reconnect_generation.wrapping_add(1);
            let generation = guard.reconnect_generation;
            let (cancel_tx, cancel_rx) = watch::channel(false);
            guard.reconnect_cancel_tx = Some(cancel_tx);

            guard.snapshot.status = ConnectionLifecycleStatus::Lost;
            guard.snapshot.last_error = Some(error);
            guard.snapshot.reconnect_attempt = 0;
            guard.snapshot.max_reconnect_attempts = RECONNECT_BACKOFF_MS.len() as u32;
            guard.snapshot.next_retry_ms = RECONNECT_BACKOFF_MS.first().copied();
            guard.snapshot.in_flight_queries = self.in_flight_count();
            guard.snapshot.updated_at = now_rfc3339();

            (generation, cfg, cancel_rx, guard.snapshot.clone())
        };

        self.emit(&result.3);
        Some((result.0, result.1, result.2))
    }

    pub fn begin_manual_reconnect(
        &self,
    ) -> Result<(u64, ConnectionConfig, watch::Receiver<bool>), String> {
        let result = {
            let mut guard = self
                .inner
                .lock()
                .map_err(|_| "connection state lock poisoned".to_string())?;

            if !matches!(
                guard.snapshot.status,
                ConnectionLifecycleStatus::Lost | ConnectionLifecycleStatus::Reconnecting
            ) {
                return Err("No lost connection to reconnect".to_string());
            }

            let cfg = guard
                .last_config
                .clone()
                .ok_or_else(|| "Missing connection configuration for reconnect".to_string())?;

            if let Some(tx) = guard.reconnect_cancel_tx.take() {
                let _ = tx.send(true);
            }
            guard.reconnect_generation = guard.reconnect_generation.wrapping_add(1);
            let generation = guard.reconnect_generation;
            let (cancel_tx, cancel_rx) = watch::channel(false);
            guard.reconnect_cancel_tx = Some(cancel_tx);

            guard.snapshot.status = ConnectionLifecycleStatus::Reconnecting;
            guard.snapshot.reconnect_attempt = 1;
            guard.snapshot.next_retry_ms = None;
            guard.snapshot.in_flight_queries = self.in_flight_count();
            guard.snapshot.updated_at = now_rfc3339();

            (generation, cfg, cancel_rx, guard.snapshot.clone())
        };

        self.emit(&result.3);
        Ok((result.0, result.1, result.2))
    }

    pub fn update_reconnecting(
        &self,
        generation: u64,
        attempt: u32,
        next_retry_ms: Option<u64>,
        last_error_msg: Option<&str>,
    ) -> bool {
        let maybe_snapshot = {
            let Ok(mut guard) = self.inner.lock() else {
                return false;
            };
            if guard.reconnect_generation != generation
                || !matches!(
                    guard.snapshot.status,
                    ConnectionLifecycleStatus::Lost | ConnectionLifecycleStatus::Reconnecting
                )
            {
                return false;
            }
            guard.snapshot.status = ConnectionLifecycleStatus::Reconnecting;
            guard.snapshot.reconnect_attempt = attempt;
            guard.snapshot.next_retry_ms = next_retry_ms;
            if let Some(msg) = last_error_msg {
                guard.snapshot.last_error = Some(classify_connection_error(msg));
            }
            guard.snapshot.in_flight_queries = self.in_flight_count();
            guard.snapshot.updated_at = now_rfc3339();
            guard.snapshot.clone()
        };

        self.emit(&maybe_snapshot);
        true
    }

    pub fn finish_reconnect_success(&self, generation: u64) -> Option<ActiveConnectionDescriptor> {
        let (descriptor, snapshot) = {
            let mut guard = self.inner.lock().ok()?;
            if guard.reconnect_generation != generation
                || !matches!(
                    guard.snapshot.status,
                    ConnectionLifecycleStatus::Lost | ConnectionLifecycleStatus::Reconnecting
                )
            {
                return None;
            }

            let descriptor = guard.last_descriptor.clone()?;
            guard.reconnect_cancel_tx = None;
            guard.snapshot.status = ConnectionLifecycleStatus::Connected;
            guard.snapshot.active_connection = Some(descriptor.clone());
            guard.snapshot.connections = vec![descriptor.clone()];
            guard.snapshot.last_error = None;
            guard.snapshot.reconnect_attempt = 0;
            guard.snapshot.next_retry_ms = None;
            guard.snapshot.in_flight_queries = self.in_flight_count();
            guard.snapshot.updated_at = now_rfc3339();
            (descriptor, guard.snapshot.clone())
        };

        self.emit(&snapshot);
        Some(descriptor)
    }

    pub fn finish_reconnect_exhausted(&self, generation: u64, err_msg: &str) {
        let maybe_snapshot = {
            let Ok(mut guard) = self.inner.lock() else {
                return;
            };
            if guard.reconnect_generation != generation
                || !matches!(
                    guard.snapshot.status,
                    ConnectionLifecycleStatus::Lost | ConnectionLifecycleStatus::Reconnecting
                )
            {
                return;
            }
            guard.reconnect_cancel_tx = None;
            guard.snapshot.status = ConnectionLifecycleStatus::Lost;
            guard.snapshot.reconnect_attempt = RECONNECT_BACKOFF_MS.len() as u32;
            guard.snapshot.next_retry_ms = None;
            guard.snapshot.last_error = Some(classify_connection_error(err_msg));
            guard.snapshot.in_flight_queries = self.in_flight_count();
            guard.snapshot.updated_at = now_rfc3339();
            guard.snapshot.clone()
        };

        self.emit(&maybe_snapshot);
    }
}
