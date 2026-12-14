use std::io::{self, Read, Write};

const OP_HANDSHAKE: u32 = 0;
const OP_FRAME: u32 = 1;

#[cfg(unix)]
type Transport = std::os::unix::net::UnixStream;

#[cfg(windows)]
type Transport = NamedPipe;

#[cfg(windows)]
#[derive(Debug)]
struct NamedPipe {
    handle: std::fs::File,
}

#[cfg(windows)]
impl Read for NamedPipe {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        self.handle.read(buf)
    }
}

#[cfg(windows)]
impl Write for NamedPipe {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        self.handle.write(buf)
    }
    fn flush(&mut self) -> io::Result<()> {
        self.handle.flush()
    }
}

#[derive(Debug, Clone, Default)]
pub struct DiscordActivity {
    pub state: Option<String>,
    pub details: Option<String>,
    pub start_timestamp: Option<u64>,
    pub large_image: Option<String>,
    pub large_text: Option<String>,
    pub small_image: Option<String>,
    pub small_text: Option<String>,
}

#[derive(Debug)]
pub struct DiscordIpcClient {
    app_id: String,
    transport: Option<Transport>,
}

impl DiscordIpcClient {
    pub fn new(app_id: &str) -> Self {
        Self {
            app_id: app_id.to_owned(),
            transport: None,
        }
    }

    pub fn connect(&mut self) -> io::Result<()> {
        let mut stream = open_transport()?;
        apply_transport_timeouts(&stream);
        let handshake = serde_json::json!({
            "v": 1,
            "client_id": self.app_id,
        });
        write_packet(&mut stream, OP_HANDSHAKE, &handshake.to_string())?;
        let _ = read_packet(&mut stream)?;
        self.transport = Some(stream);
        Ok(())
    }

    pub fn set_activity(&mut self, activity: DiscordActivity) -> io::Result<()> {
        let Some(stream) = self.transport.as_mut() else {
            return Err(io::Error::new(
                io::ErrorKind::NotConnected,
                "Discord IPC client is not connected",
            ));
        };

        let mut assets = serde_json::Map::new();
        if let Some(large_image) = activity.large_image {
            assets.insert("large_image".into(), serde_json::Value::String(large_image));
        }
        if let Some(large_text) = activity.large_text {
            assets.insert("large_text".into(), serde_json::Value::String(large_text));
        }
        if let Some(small_image) = activity.small_image {
            assets.insert("small_image".into(), serde_json::Value::String(small_image));
        }
        if let Some(small_text) = activity.small_text {
            assets.insert("small_text".into(), serde_json::Value::String(small_text));
        }

        let mut act = serde_json::Map::new();
        if let Some(state) = activity.state {
            act.insert("state".into(), serde_json::Value::String(state));
        }
        if let Some(details) = activity.details {
            act.insert("details".into(), serde_json::Value::String(details));
        }
        if let Some(start) = activity.start_timestamp {
            act.insert("timestamps".into(), serde_json::json!({ "start": start }));
        }
        if !assets.is_empty() {
            act.insert("assets".into(), serde_json::Value::Object(assets));
        }

        let payload = serde_json::json!({
            "cmd": "SET_ACTIVITY",
            "args": {
                "pid": std::process::id(),
                "activity": serde_json::Value::Object(act),
            },
            "nonce": format!("{}", std::process::id()),
        });

        write_packet(stream, OP_FRAME, &payload.to_string())?;
        let _ = read_packet(stream)?;
        Ok(())
    }

    pub fn clear_activity(&mut self) -> io::Result<()> {
        let Some(stream) = self.transport.as_mut() else {
            return Ok(());
        };
        let payload = serde_json::json!({
            "cmd": "SET_ACTIVITY",
            "args": {
                "pid": std::process::id(),
                "activity": serde_json::Value::Null,
            },
            "nonce": format!("{}", std::process::id()),
        });
        write_packet(stream, OP_FRAME, &payload.to_string())?;
        let _ = read_packet(stream)?;
        Ok(())
    }

    pub fn close(&mut self) {
        self.transport = None;
    }
}

#[cfg(unix)]
fn open_transport() -> io::Result<Transport> {
    let dirs = [
        std::env::var_os("XDG_RUNTIME_DIR"),
        std::env::var_os("TMPDIR"),
        std::env::var_os("TMP"),
        std::env::var_os("TEMP"),
        Some("/tmp".into()),
    ];

    for dir in dirs.into_iter().flatten() {
        let base = std::path::PathBuf::from(dir);
        for candidate in [
            base.clone(),
            base.join("app/com.discordapp.Discord"),
            base.join("snap.discord"),
        ] {
            for idx in 0..10 {
                let path = candidate.join(format!("discord-ipc-{idx}"));
                if let Ok(stream) = std::os::unix::net::UnixStream::connect(&path) {
                    return Ok(stream);
                }
            }
        }
    }

    Err(io::Error::new(
        io::ErrorKind::NotFound,
        "No Discord IPC socket found",
    ))
}

#[cfg(windows)]
fn open_transport() -> io::Result<Transport> {
    for idx in 0..10 {
        let pipe = format!(r"\\.\pipe\discord-ipc-{idx}");
        if let Ok(handle) = std::fs::OpenOptions::new()
            .read(true)
            .write(true)
            .open(&pipe)
        {
            return Ok(NamedPipe { handle });
        }
    }
    Err(io::Error::new(
        io::ErrorKind::NotFound,
        "No Discord IPC named pipe found",
    ))
}

/// Bounds handshake/frame I/O so a dead or silent Discord socket cannot block
/// the caller indefinitely (Windows named pipes have no equivalent API here).
#[cfg(unix)]
fn apply_transport_timeouts(stream: &Transport) {
    let timeout = Some(std::time::Duration::from_secs(2));
    let _ = stream.set_read_timeout(timeout);
    let _ = stream.set_write_timeout(timeout);
}

#[cfg(windows)]
fn apply_transport_timeouts(_stream: &Transport) {}

fn write_packet(stream: &mut Transport, opcode: u32, payload: &str) -> io::Result<()> {
    let bytes = payload.as_bytes();
    let len = u32::try_from(bytes.len()).map_err(|_| {
        io::Error::new(io::ErrorKind::InvalidInput, "Discord IPC payload too large")
    })?;
    stream.write_all(&opcode.to_le_bytes())?;
    stream.write_all(&len.to_le_bytes())?;
    stream.write_all(bytes)?;
    stream.flush()
}

fn read_packet(stream: &mut Transport) -> io::Result<String> {
    let mut header = [0_u8; 8];
    stream.read_exact(&mut header)?;
    let len = u32::from_le_bytes([header[4], header[5], header[6], header[7]]) as usize;
    // Never trust the announced frame size with an unbounded allocation.
    const MAX_PACKET_BYTES: usize = 1024 * 1024;
    if len > MAX_PACKET_BYTES {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "Discord IPC packet exceeds size limit",
        ));
    }
    let mut buf = vec![0_u8; len];
    stream.read_exact(&mut buf)?;
    Ok(String::from_utf8_lossy(&buf).into_owned())
}
