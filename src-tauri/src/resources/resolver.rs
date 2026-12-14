use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager};

use super::manager::{is_safe_icon_stem, known_build};

/// Resolves `<config_dir>/<identifier>/ressources`.
pub(crate) fn resources_root(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .app_config_dir()
        .map_err(|e| e.to_string())?
        .join("ressources"))
}

/// Resolves `<config_dir>/<identifier>/ressources/icons/<build>`.
pub(crate) fn items_dir(root: &Path, build: &str) -> PathBuf {
    root.join("icons").join(build)
}

pub(crate) fn map_file(root: &Path, build: &str) -> PathBuf {
    root.join("icons").join(format!("{build}.map.json"))
}

pub(crate) fn status_file(root: &Path, build: &str) -> PathBuf {
    root.join("icons").join(format!("{build}.status.json"))
}

pub(crate) fn resolve_cached_icon_path(dir: &Path, icon: &str) -> Option<PathBuf> {
    for ext in ["jpg", "png"] {
        let path = dir.join(format!("{icon}.{ext}"));
        if path.is_file() && path.metadata().map(|m| m.len() > 0).unwrap_or(false) {
            return Some(path);
        }
    }
    None
}

pub(crate) fn read_map(root: &Path, build: &str) -> Option<HashMap<u32, String>> {
    let path = map_file(root, build);
    let raw = fs::read_to_string(&path).ok()?;
    serde_json::from_str(&raw).ok()
}

#[tauri::command]
pub async fn get_icon_paths(
    app: AppHandle,
    build: String,
    display_ids: Vec<u32>,
) -> Result<HashMap<String, String>, String> {
    let Some((_, _)) = known_build(&build) else {
        return Err(format!("unsupported build: {build}"));
    };
    // Disk reads (map JSON + per-icon stat calls) run off the async runtime.
    tokio::task::spawn_blocking(move || {
        let root = resources_root(&app)?;
        let map = read_map(&root, &build);
        let dir = items_dir(&root, &build);
        let mut out = HashMap::new();
        for display_id in display_ids {
            if let Some(ref map) = map {
                if let Some(icon) = map.get(&display_id).filter(|s| is_safe_icon_stem(s)) {
                    if let Some(path) = resolve_cached_icon_path(&dir, icon) {
                        out.insert(display_id.to_string(), path.to_string_lossy().into_owned());
                    }
                }
            }
        }
        Ok(out)
    })
    .await
    .map_err(|e| e.to_string())?
}
