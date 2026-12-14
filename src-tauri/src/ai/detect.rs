use std::env;
use std::path::{Path, PathBuf};
use std::time::Duration;

use tokio::process::Command;

use crate::config::AiProviderKind;

use super::types::DetectedCliTool;

struct CliSpec {
    kind: AiProviderKind,
    binary: &'static str,
}

const KNOWN_CLIS: &[CliSpec] = &[
    CliSpec {
        kind: AiProviderKind::CodexCli,
        binary: "codex",
    },
    CliSpec {
        kind: AiProviderKind::ClaudeCli,
        binary: "claude",
    },
    CliSpec {
        kind: AiProviderKind::GeminiCli,
        binary: "gemini",
    },
    CliSpec {
        kind: AiProviderKind::AntigravityCli,
        binary: "agy",
    },
];

pub fn default_binary_for_kind(kind: &AiProviderKind) -> Option<&'static str> {
    match kind {
        AiProviderKind::CodexCli => Some("codex"),
        AiProviderKind::ClaudeCli => Some("claude"),
        AiProviderKind::GeminiCli => Some("gemini"),
        AiProviderKind::AntigravityCli => Some("agy"),
        _ => None,
    }
}

/// Resolve a binary name against `PATH` plus common user binary directories
/// (GUI desktop apps on Linux/macOS often don't inherit interactive shell PATH).
pub fn resolve_binary(binary: &str) -> Option<PathBuf> {
    let candidate = Path::new(binary);
    if candidate.is_absolute() || binary.contains(std::path::MAIN_SEPARATOR) {
        return is_executable_file(candidate).then(|| candidate.to_path_buf());
    }

    let mut search_dirs: Vec<PathBuf> = Vec::new();
    if let Some(path_var) = env::var_os("PATH") {
        search_dirs.extend(env::split_paths(&path_var));
    }

    if let Some(home) = env::var_os("HOME").or_else(|| env::var_os("USERPROFILE")) {
        let home_path = PathBuf::from(home);
        search_dirs.push(home_path.join(".local/bin"));
        search_dirs.push(home_path.join(".npm-global/bin"));
        search_dirs.push(home_path.join(".bun/bin"));
        search_dirs.push(home_path.join(".cargo/bin"));
        search_dirs.push(home_path.join("bin"));
    }

    #[cfg(unix)]
    {
        search_dirs.push(PathBuf::from("/usr/local/bin"));
        search_dirs.push(PathBuf::from("/opt/homebrew/bin"));
    }

    let names = candidate_names(binary);
    for dir in search_dirs {
        for name in &names {
            let full = dir.join(name);
            if is_executable_file(&full) {
                return Some(full);
            }
        }
    }
    None
}

fn candidate_names(binary: &str) -> Vec<String> {
    #[cfg(windows)]
    {
        if binary.contains('.') {
            vec![binary.to_string()]
        } else {
            vec![
                format!("{binary}.exe"),
                format!("{binary}.cmd"),
                format!("{binary}.bat"),
                binary.to_string(),
            ]
        }
    }
    #[cfg(not(windows))]
    {
        vec![binary.to_string()]
    }
}

fn is_executable_file(path: &Path) -> bool {
    let Ok(meta) = std::fs::metadata(path) else {
        return false;
    };
    if !meta.is_file() {
        return false;
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        meta.permissions().mode() & 0o111 != 0
    }
    #[cfg(not(unix))]
    {
        true
    }
}

async fn probe_version(path: &Path) -> Option<String> {
    let mut cmd = Command::new(path);
    cmd.arg("--version");
    #[cfg(windows)]
    {
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let output = tokio::time::timeout(Duration::from_secs(3), cmd.output())
        .await
        .ok()?
        .ok()?;
    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    let line = stdout
        .lines()
        .next()
        .filter(|s| !s.trim().is_empty())
        .or_else(|| stderr.lines().next().filter(|s| !s.trim().is_empty()))?;
    Some(line.trim().chars().take(120).collect())
}

pub async fn detect_installed_clis() -> Vec<DetectedCliTool> {
    let mut results = Vec::with_capacity(KNOWN_CLIS.len());
    for spec in KNOWN_CLIS {
        let resolved = resolve_binary(spec.binary);
        let version = match &resolved {
            Some(path) => probe_version(path).await,
            None => None,
        };
        results.push(DetectedCliTool {
            kind: spec.kind.clone(),
            binary: spec.binary.to_string(),
            resolved_path: resolved.as_ref().map(|p| p.display().to_string()),
            version,
            available: resolved.is_some(),
        });
    }
    results
}
