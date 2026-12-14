use std::io;
use std::path::PathBuf;

use serde::Serialize;
use thiserror::Error;

pub fn format_io_error_kind(kind: io::ErrorKind) -> &'static str {
    match kind {
        io::ErrorKind::NotFound => "Entity not found",
        io::ErrorKind::PermissionDenied => "Permission denied",
        io::ErrorKind::ConnectionRefused => "Connection refused",
        io::ErrorKind::ConnectionReset => "Connection reset by peer",
        io::ErrorKind::HostUnreachable => "Host unreachable",
        io::ErrorKind::NetworkUnreachable => "Network unreachable",
        io::ErrorKind::ConnectionAborted => "Connection aborted",
        io::ErrorKind::NotConnected => "Not connected",
        io::ErrorKind::AddrInUse => "Address already in use",
        io::ErrorKind::AddrNotAvailable => "Address not available",
        io::ErrorKind::NetworkDown => "Network is down",
        io::ErrorKind::BrokenPipe => "Broken pipe",
        io::ErrorKind::AlreadyExists => "Already exists",
        io::ErrorKind::WouldBlock => "Operation would block",
        io::ErrorKind::NotADirectory => "Not a directory",
        io::ErrorKind::IsADirectory => "Is a directory",
        io::ErrorKind::DirectoryNotEmpty => "Directory not empty",
        io::ErrorKind::ReadOnlyFilesystem => "Read-only filesystem",
        io::ErrorKind::StaleNetworkFileHandle => "Stale network file handle",
        io::ErrorKind::InvalidInput => "Invalid input",
        io::ErrorKind::InvalidData => "Invalid data",
        io::ErrorKind::TimedOut => "Operation timed out",
        io::ErrorKind::WriteZero => "Write zero",
        io::ErrorKind::StorageFull => "No space left on device",
        io::ErrorKind::NotSeekable => "Not seekable",
        io::ErrorKind::FileTooLarge => "File too large",
        io::ErrorKind::ResourceBusy => "Resource busy",
        io::ErrorKind::ExecutableFileBusy => "Executable file busy",
        io::ErrorKind::Deadlock => "Resource deadlock avoided",
        io::ErrorKind::TooManyLinks => "Too many links",
        io::ErrorKind::ArgumentListTooLong => "Argument list too long",
        io::ErrorKind::Interrupted => "Operation interrupted",
        io::ErrorKind::Unsupported => "Unsupported operation",
        io::ErrorKind::UnexpectedEof => "Unexpected end of file",
        io::ErrorKind::OutOfMemory => "Out of memory",
        _ => "I/O error",
    }
}

pub fn format_io_error(err: &io::Error) -> String {
    if let Some(code) = err.raw_os_error() {
        return format!("{} (os error {code})", format_io_error_kind(err.kind()));
    }
    if err.get_ref().is_some() {
        return err.to_string();
    }
    format_io_error_kind(err.kind()).to_string()
}

pub fn format_mysql_error(err: &mysql::Error) -> String {
    match err {
        mysql::Error::IoError(io_err) => format!("IoError {{ {} }}", format_io_error(io_err)),
        mysql::Error::DriverError(mysql::error::DriverError::CouldNotConnect(Some((
            addr,
            _desc,
            kind,
        )))) => {
            format!(
                "DriverError {{ Could not connect to address `{addr}': {} }}",
                format_io_error_kind(*kind)
            )
        }
        other => other.to_string(),
    }
}

pub fn format_russh_error(err: &russh::Error) -> String {
    match err {
        russh::Error::IO(io_err) => format_io_error(io_err),
        other => other.to_string(),
    }
}

#[derive(Debug, Error, Serialize)]
#[serde(tag = "kind", content = "detail")]
pub enum SshError {
    #[error("SSH authentication failed for user '{user}' at {host}:{port}")]
    AuthFailed {
        user: String,
        host: String,
        port: u16,
    },
    #[error("SSH host unreachable: {host}:{port} — {reason}")]
    HostUnreachable {
        host: String,
        port: u16,
        reason: String,
    },
    #[error("SSH host key mismatch for {host}:{port} ({fingerprint}) using {known_hosts_path}: {reason}")]
    HostKeyMismatch {
        host: String,
        port: u16,
        fingerprint: String,
        known_hosts_path: String,
        reason: String,
    },
    #[error("SSH private key not found: {path}")]
    KeyFileNotFound { path: String },
    #[error("SSH port forward refused: {local_port} -> {remote_host}:{remote_port} ({reason})")]
    PortForwardFailed {
        local_port: u16,
        remote_host: String,
        remote_port: u16,
        reason: String,
    },
    #[error("SSH error: {0}")]
    Io(String),
}

#[derive(Debug, Error)]
pub enum DbError {
    #[error("Not connected to any database")]
    NotConnected,
    #[error("Query cancelled")]
    Cancelled,
    #[error("MySQL error: {}", format_mysql_error(.0))]
    MySql(#[from] mysql::Error),
    #[error("Invalid value in column '{column}': {details}")]
    ValueConversion { column: String, details: String },
    #[error("Invalid identifier '{0}': only alphanumeric and underscore allowed")]
    InvalidIdentifier(String),
    #[error("SSH tunnel error: {0}")]
    SshTunnel(#[from] SshError),
}

impl From<russh::Error> for DbError {
    fn from(source: russh::Error) -> Self {
        Self::SshTunnel(SshError::Io(format_russh_error(&source)))
    }
}

#[derive(Debug, Error)]
pub enum ConfigError {
    #[error("could not determine the app config directory: {source}")]
    ResolveConfigDir {
        #[source]
        source: tauri::Error,
    },
    #[error("could not read config file at {path}: {}", format_io_error(.source))]
    ReadFile {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },
    #[error("invalid TOML in config file at {path}: {source}")]
    ParseToml {
        path: PathBuf,
        #[source]
        source: toml::de::Error,
    },
    #[error("invalid patch value for key `{key}`")]
    InvalidPatchValue { key: String },
    #[error("could not create config directory at {path}: {}", format_io_error(.source))]
    CreateConfigDir {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },
    #[error("could not serialize config to TOML: {source}")]
    SerializeToml {
        #[source]
        source: toml::ser::Error,
    },
    #[error("could not write config file at {path}: {}", format_io_error(.source))]
    WriteFile {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },
}

#[derive(Debug, Error)]
pub enum ExtensionError {
    #[error("could not determine the app extensions directory: {source}")]
    ResolveExtensionsDir {
        #[source]
        source: tauri::Error,
    },
    #[error("could not read directory at {path}: {}", format_io_error(.source))]
    ReadDir {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },
    #[error("could not read directory entry in {path}: {}", format_io_error(.source))]
    ReadDirEntry {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },
    #[error("invalid extension manifest at {path}: {message}")]
    InvalidExtensionManifest { path: PathBuf, message: String },
    #[error("could not remove extension directory at {path}: {}", format_io_error(.source))]
    RemoveExtensionDir {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },
    #[error("could not create directory at {path}: {}", format_io_error(.source))]
    CreateDir {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },
    #[error("could not read file at {path}: {}", format_io_error(.source))]
    ReadFile {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },
    #[error("invalid TOML in file at {path}: {source}")]
    ParseToml {
        path: PathBuf,
        #[source]
        source: toml::de::Error,
    },
    #[error("could not serialize TOML: {source}")]
    SerializeToml {
        #[source]
        source: toml::ser::Error,
    },
    #[error("could not write file at {path}: {}", format_io_error(.source))]
    WriteFile {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },
    #[error("builtin extension `{extension_id}` cannot be uninstalled")]
    BuiltinExtensionCannotBeUninstalled { extension_id: String },
    #[error("could not remove extension file at {path}: {}", format_io_error(.source))]
    RemoveExtensionFile {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },
    #[error("marketplace download failed: {message}")]
    DownloadFailed { message: String },
    #[error("marketplace download checksum mismatch for {url}")]
    ChecksumMismatch { url: String },
    #[error("extension `{extension_id}` is not installed")]
    ExtensionNotInstalled { extension_id: String },
    #[error("theme identifier `{identifier}` is duplicated")]
    DuplicateThemeIdentifier { identifier: String },
    #[error("theme `{theme}` was not found")]
    ThemeNotFound { theme: String },
    #[error("cannot apply theme `{theme}` because extension `{extension_id}` is disabled")]
    ThemeExtensionDisabled { theme: String, extension_id: String },
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_mysql_could_not_connect_in_english_ignoring_localized_desc() {
        let err = DbError::MySql(mysql::Error::DriverError(
            mysql::error::DriverError::CouldNotConnect(Some((
                "127.0.0.1:3306".to_string(),
                "Conexão recusada (os error 111)".to_string(),
                io::ErrorKind::ConnectionRefused,
            ))),
        ));

        assert_eq!(
            err.to_string(),
            "MySQL error: DriverError { Could not connect to address `127.0.0.1:3306': Connection refused }"
        );
    }

    #[test]
    fn formats_mysql_io_error_preserving_custom_message_and_translating_os_error() {
        let custom = DbError::MySql(mysql::Error::server_disconnected());
        assert_eq!(
            custom.to_string(),
            "MySQL error: IoError { server disconnected }"
        );

        let from_kind = DbError::MySql(mysql::Error::IoError(io::Error::from(
            io::ErrorKind::TimedOut,
        )));
        assert_eq!(
            from_kind.to_string(),
            "MySQL error: IoError { Operation timed out }"
        );
    }

    #[test]
    fn formats_os_error_in_english() {
        #[cfg(target_os = "linux")]
        let err = io::Error::from_raw_os_error(111); // ECONNREFUSED
        #[cfg(not(target_os = "linux"))]
        let err = io::Error::from(io::ErrorKind::ConnectionRefused);

        let formatted = format_io_error(&err);
        assert!(
            formatted.starts_with("Connection refused"),
            "expected English message, got: {formatted}"
        );
    }

    #[test]
    fn formats_russh_io_error_in_english() {
        let db_err = DbError::from(russh::Error::IO(io::Error::from(
            io::ErrorKind::ConnectionRefused,
        )));
        assert_eq!(
            db_err.to_string(),
            "SSH tunnel error: SSH error: Connection refused"
        );
    }
}
