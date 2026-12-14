use keyring::Entry;
use log::{error, info, warn};
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};
use thiserror::Error;

/// Writes bytes atomically to `path` via a temporary file in the same directory.
fn atomic_write_bytes(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let parent = path
        .parent()
        .ok_or_else(|| format!("Invalid destination path {}", path.display()))?;
    fs::create_dir_all(parent)
        .map_err(|e| format!("Failed creating parent dir {}: {e}", parent.display()))?;

    let stem = path.file_name().and_then(|n| n.to_str()).unwrap_or("file");
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let tmp_path = parent.join(format!(".{stem}.{nanos}.tmp"));

    let write_res = (|| -> std::io::Result<()> {
        let mut f = fs::File::create(&tmp_path)?;
        f.write_all(bytes)?;
        f.sync_all()?;
        Ok(())
    })();

    if let Err(err) = write_res {
        let _ = fs::remove_file(&tmp_path);
        return Err(format!(
            "Failed writing temp file {}: {err}",
            tmp_path.display()
        ));
    }

    if let Err(err) = fs::rename(&tmp_path, path) {
        let _ = fs::remove_file(&tmp_path);
        return Err(format!(
            "Failed moving {} into {}: {err}",
            tmp_path.display(),
            path.display()
        ));
    }

    Ok(())
}

#[derive(Debug, Error)]
pub enum StoreError {
    #[error("Keychain error: {0}")]
    Keyring(String),

    #[error("Store error: {0}")]
    Store(String),

    #[error("Connection '{0}' not found")]
    ConnectionNotFound(String),
}

pub type StoreResult<T> = Result<T, StoreError>;

const CONNECTIONS_FILE: &str = "connections.toml";
const KEYRING_SERVICE: &str = "rift";

#[derive(Debug, Deserialize, Serialize, Default)]
struct ConnectionsFile {
    #[serde(default)]
    connections: Vec<SavedConnection>,
}

fn default_engine() -> String {
    "azerothcore-335a".into()
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct SavedSshConfig {
    pub host: String,
    pub port: u16,
    pub username: String,

    pub private_key_path: Option<String>,

    pub has_password: bool,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct SavedSslConfig {
    pub ca_cert: Option<String>,
    pub client_cert: Option<String>,
    pub client_key: Option<String>,
    pub accept_invalid_certs: bool,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct SavedConnection {
    pub name: String,
    pub host: String,
    pub port: u16,
    pub username: String,
    pub database: Option<String>,
    #[serde(default)]
    pub color: Option<String>,
    #[serde(default = "default_engine")]
    pub engine: String,
    pub ssh: Option<SavedSshConfig>,
    pub ssl: Option<SavedSslConfig>,
}

#[derive(Debug, Deserialize)]
pub struct SaveSslPayload {
    pub ca_cert: Option<String>,
    pub client_cert: Option<String>,
    pub client_key: Option<String>,
    pub accept_invalid_certs: bool,
}

#[derive(Debug, Deserialize)]
pub struct SaveSshPayload {
    pub host: String,
    pub port: u16,
    pub username: String,
    pub private_key_path: Option<String>,

    pub password: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct SaveConnectionPayload {
    pub name: String,
    pub host: String,
    pub port: u16,
    pub username: String,
    pub password: String,
    pub database: Option<String>,
    #[serde(default)]
    pub color: Option<String>,
    #[serde(default = "default_engine")]
    pub engine: String,
    pub ssh: Option<SaveSshPayload>,
    pub ssl: Option<SaveSslPayload>,
}

fn keyring_mysql_key(name: &str) -> String {
    format!("{}__mysql", name)
}
fn keyring_ssh_key(name: &str) -> String {
    format!("{}__ssh", name)
}

pub fn save_connection(app: &AppHandle, payload: SaveConnectionPayload) -> StoreResult<()> {
    if payload.name.trim().is_empty() {
        return Err(StoreError::Store("Connection name cannot be empty".into()));
    }

    let existing_connections = load_connections_from_store(app)?;
    let is_existing = existing_connections.iter().any(|c| c.name == payload.name);

    if !payload.password.is_empty() || !is_existing {
        keyring_entry(&keyring_mysql_key(&payload.name))?
            .set_password(&payload.password)
            .map_err(|e| {
                error!(
                    "Failed to save MySQL password to keychain for '{}': {}",
                    payload.name, e
                );
                StoreError::Keyring(e.to_string())
            })?;
    }

    let saved_ssh = if let Some(ssh) = payload.ssh {
        let has_password = match ssh.password.as_deref() {
            Some(pwd) if !pwd.is_empty() => {
                keyring_entry(&keyring_ssh_key(&payload.name))?
                    .set_password(pwd)
                    .map_err(|e| {
                        error!(
                            "Failed to save SSH password to keychain for '{}': {}",
                            payload.name, e
                        );
                        StoreError::Keyring(e.to_string())
                    })?;
                true
            }
            _ => {
                let prev_had_pwd = existing_connections
                    .iter()
                    .find(|c| c.name == payload.name)
                    .and_then(|c| c.ssh.as_ref())
                    .map(|s| s.has_password)
                    .unwrap_or(false);

                if !prev_had_pwd {
                    delete_keychain_entry(&keyring_ssh_key(&payload.name), &payload.name, "SSH");
                }
                prev_had_pwd
            }
        };
        Some(SavedSshConfig {
            host: ssh.host,
            port: ssh.port,
            username: ssh.username,
            private_key_path: ssh.private_key_path,
            has_password,
        })
    } else {
        delete_keychain_entry(&keyring_ssh_key(&payload.name), &payload.name, "SSH");
        None
    };

    let saved_ssl = payload.ssl.map(|s| SavedSslConfig {
        ca_cert: s.ca_cert,
        client_cert: s.client_cert,
        client_key: s.client_key,
        accept_invalid_certs: s.accept_invalid_certs,
    });

    let conn = SavedConnection {
        name: payload.name.clone(),
        host: payload.host,
        port: payload.port,
        username: payload.username,
        database: payload.database,
        color: payload.color,
        engine: payload.engine,
        ssh: saved_ssh,
        ssl: saved_ssl,
    };

    let mut connections = existing_connections;

    if let Some(existing) = connections.iter_mut().find(|c| c.name == conn.name) {
        *existing = conn;
    } else {
        connections.push(conn);
    }

    persist_connections(app, &connections)?;
    info!("Connection '{}' saved", payload.name);
    Ok(())
}

pub fn list_connections(app: &AppHandle) -> StoreResult<Vec<SavedConnection>> {
    load_connections_from_store(app)
}

pub fn delete_connection(app: &AppHandle, name: &str) -> StoreResult<()> {
    delete_keychain_entry(&keyring_mysql_key(name), name, "MySQL");
    delete_keychain_entry(&keyring_ssh_key(name), name, "SSH");

    let mut connections = load_connections_from_store(app)?;
    let before = connections.len();
    connections.retain(|c| c.name != name);

    if connections.len() == before {
        return Err(StoreError::ConnectionNotFound(name.to_string()));
    }

    persist_connections(app, &connections)?;
    info!("Connection '{}' deleted", name);
    Ok(())
}

pub fn get_connection(
    app: &AppHandle,
    name: &str,
) -> StoreResult<(SavedConnection, String, Option<String>)> {
    let connections = load_connections_from_store(app)?;
    let conn = connections
        .into_iter()
        .find(|c| c.name == name)
        .ok_or_else(|| StoreError::ConnectionNotFound(name.to_string()))?;

    let mysql_password = get_mysql_password(name)?;

    let ssh_password = if conn.ssh.as_ref().map(|s| s.has_password).unwrap_or(false) {
        get_ssh_password(name)?
    } else {
        None
    };

    Ok((conn, mysql_password, ssh_password))
}

fn get_mysql_password(name: &str) -> StoreResult<String> {
    keyring_entry(&keyring_mysql_key(name))?
        .get_password()
        .map_err(|e| {
            error!(
                "Failed to get MySQL password from keychain for '{}': {}",
                name, e
            );
            StoreError::Keyring(e.to_string())
        })
}

fn get_ssh_password(name: &str) -> StoreResult<Option<String>> {
    match keyring_entry(&keyring_ssh_key(name))?.get_password() {
        Ok(pwd) => Ok(Some(pwd)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => {
            error!(
                "Failed to get SSH password from keychain for '{}': {}",
                name, e
            );
            Err(StoreError::Keyring(e.to_string()))
        }
    }
}

fn keyring_entry(key: &str) -> StoreResult<Entry> {
    Entry::new(KEYRING_SERVICE, key).map_err(|e| StoreError::Keyring(e.to_string()))
}

fn delete_keychain_entry(key: &str, connection_name: &str, kind: &str) {
    match keyring_entry(key) {
        Ok(entry) => match entry.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => {}
            Err(e) => {
                warn!(
                    "Failed to remove {} password from keychain for '{}': {}",
                    kind, connection_name, e
                );
            }
        },
        Err(e) => {
            warn!(
                "Failed to access {} keychain entry for '{}': {}",
                kind, connection_name, e
            );
        }
    }
}

fn connections_toml_path(app: &AppHandle) -> StoreResult<PathBuf> {
    app.path()
        .app_config_dir()
        .map(|dir| dir.join(CONNECTIONS_FILE))
        .map_err(|e| StoreError::Store(e.to_string()))
}

fn load_connections_from_path(path: &Path) -> StoreResult<Vec<SavedConnection>> {
    if !path.exists() {
        return Ok(Vec::new());
    }
    let raw = fs::read_to_string(path).map_err(|e| StoreError::Store(e.to_string()))?;
    if raw.trim().is_empty() {
        return Ok(Vec::new());
    }
    let parsed: ConnectionsFile =
        toml::from_str(&raw).map_err(|e| StoreError::Store(e.to_string()))?;
    Ok(parsed.connections)
}

fn persist_connections_to_path(path: &Path, connections: &[SavedConnection]) -> StoreResult<()> {
    let payload = ConnectionsFile {
        connections: connections.to_vec(),
    };
    let serialized =
        toml::to_string_pretty(&payload).map_err(|e| StoreError::Store(e.to_string()))?;
    atomic_write_bytes(path, serialized.as_bytes()).map_err(StoreError::Store)
}

fn load_connections_from_store(app: &AppHandle) -> StoreResult<Vec<SavedConnection>> {
    let path = connections_toml_path(app)?;
    load_connections_from_path(&path)
}

fn persist_connections(app: &AppHandle, connections: &[SavedConnection]) -> StoreResult<()> {
    let path = connections_toml_path(app)?;
    persist_connections_to_path(&path, connections)
}

#[derive(Debug, Serialize)]
struct ConnectionsExportFile {
    app: String,
    version: u32,
    connections: Vec<SavedConnection>,
}

#[derive(Debug, Serialize)]
pub struct ParsedConnectionsImport {
    pub connections: Vec<SavedConnection>,
    pub invalid: usize,
}

fn render_connections_export(connections: &[SavedConnection]) -> StoreResult<String> {
    let payload = ConnectionsExportFile {
        app: "rift".to_string(),
        version: 1,
        connections: connections.to_vec(),
    };
    toml::to_string_pretty(&payload).map_err(|e| StoreError::Store(e.to_string()))
}

pub fn connections_export(app: &AppHandle) -> StoreResult<String> {
    let connections = load_connections_from_store(app)?;
    render_connections_export(&connections)
}

pub fn parse_connections_import(raw: &str) -> StoreResult<ParsedConnectionsImport> {
    let parsed: toml::Value = toml::from_str(raw).map_err(|e| StoreError::Store(e.to_string()))?;
    let entries = parsed
        .get("connections")
        .and_then(|value| value.as_array())
        .ok_or_else(|| {
            StoreError::Store(
                "Invalid connections file: missing [[connections]] entries".to_string(),
            )
        })?;

    let mut connections = Vec::new();
    let mut invalid = 0;
    for entry in entries {
        match entry.clone().try_into::<SavedConnection>() {
            Ok(conn)
                if !conn.name.trim().is_empty()
                    && !conn.host.trim().is_empty()
                    && !conn.username.trim().is_empty()
                    && conn.port != 0 =>
            {
                connections.push(conn);
            }
            _ => invalid += 1,
        }
    }

    Ok(ParsedConnectionsImport {
        connections,
        invalid,
    })
}

pub fn ensure_keyring_store() {
    info!("Keychain credential store ready");
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    fn sample_connection(name: &str) -> SavedConnection {
        SavedConnection {
            name: name.to_string(),
            host: "127.0.0.1".to_string(),
            port: 3306,
            username: "acore".to_string(),
            database: Some("acore_world".to_string()),
            color: Some("#3b82f6".to_string()),
            engine: "azerothcore-335a".to_string(),
            ssh: Some(SavedSshConfig {
                host: "ssh.example.com".to_string(),
                port: 22,
                username: "deploy".to_string(),
                private_key_path: Some("/home/user/.ssh/id_ed25519".to_string()),
                has_password: true,
            }),
            ssl: Some(SavedSslConfig {
                ca_cert: Some("/etc/ssl/ca.pem".to_string()),
                client_cert: None,
                client_key: None,
                accept_invalid_certs: false,
            }),
        }
    }

    #[test]
    fn loads_empty_when_connections_toml_is_missing() {
        let dir = TempDir::new().unwrap();
        let path = dir.path().join(CONNECTIONS_FILE);
        let loaded = load_connections_from_path(&path).unwrap();
        assert!(loaded.is_empty());
    }

    #[test]
    fn roundtrips_connections_in_toml() {
        let dir = TempDir::new().unwrap();
        let path = dir.path().join(CONNECTIONS_FILE);
        let minimal = SavedConnection {
            name: "Minimal".to_string(),
            host: "localhost".to_string(),
            port: 3306,
            username: "root".to_string(),
            database: None,
            color: None,
            engine: "trinitycore-335a".to_string(),
            ssh: None,
            ssl: None,
        };
        let full = sample_connection("Full");

        persist_connections_to_path(&path, &[minimal, full]).unwrap();
        let raw = fs::read_to_string(&path).unwrap();
        assert!(raw.contains("[[connections]]"));

        let loaded = load_connections_from_path(&path).unwrap();
        assert_eq!(loaded.len(), 2);
        assert_eq!(loaded[0].name, "Minimal");
        assert!(loaded[0].ssh.is_none());
        assert_eq!(loaded[1].name, "Full");
        assert_eq!(loaded[1].ssh.as_ref().unwrap().port, 22);
        assert_eq!(
            loaded[1].ssl.as_ref().unwrap().ca_cert.as_deref(),
            Some("/etc/ssl/ca.pem")
        );
    }

    #[test]
    fn exports_toml_with_app_metadata_and_roundtrips_through_import_parser() {
        let exported = render_connections_export(&[sample_connection("Full")]).unwrap();
        assert!(exported.contains("app = \"rift\""));
        assert!(exported.contains("version = 1"));
        assert!(exported.contains("[[connections]]"));

        let parsed = parse_connections_import(&exported).unwrap();
        assert_eq!(parsed.invalid, 0);
        assert_eq!(parsed.connections.len(), 1);
        assert_eq!(parsed.connections[0].name, "Full");
        assert_eq!(parsed.connections[0].ssh.as_ref().unwrap().port, 22);
    }

    #[test]
    fn import_parser_counts_invalid_entries_and_keeps_valid_ones() {
        let raw = r#"
[[connections]]
name = "Valid"
host = "127.0.0.1"
port = 3306
username = "root"

[[connections]]
name = "Broken"
port = 3306
"#;

        let parsed = parse_connections_import(raw).unwrap();
        assert_eq!(parsed.connections.len(), 1);
        assert_eq!(parsed.connections[0].name, "Valid");
        assert_eq!(parsed.invalid, 1);
    }

    #[test]
    fn import_parser_rejects_files_without_connections_entries() {
        assert!(parse_connections_import("app = \"rift\"\n").is_err());
        assert!(parse_connections_import("not = [valid").is_err());
    }
}
