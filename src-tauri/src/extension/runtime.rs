use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Instant;

use tauri::{Manager, Runtime};

use crate::error::ExtensionError;

use super::discovery::list_extensions_from_dir;
use super::manifest::{
    extensions_dir, identifier_from_extension_id, normalize_extension_capabilities,
    InstalledExtension, LoadedExtension,
};
use super::marketplace::{builtin_marketplace, MarketplaceExtension};

#[derive(Debug, Default)]
pub struct ExtensionRuntimeState {
    pub loaded_extensions: Mutex<Option<Vec<LoadedExtension>>>,
    pub loading: Mutex<bool>,
    pub load_metrics: Mutex<HashMap<String, u128>>,
}

pub fn reset_runtime_state(runtime: &ExtensionRuntimeState) -> Result<(), ExtensionError> {
    let mut state = runtime
        .loaded_extensions
        .lock()
        .map_err(|_| ExtensionError::ReadFile {
            path: PathBuf::from("extension runtime state"),
            source: std::io::Error::other("extension runtime state lock poisoned"),
        })?;
    *state = None;
    let mut loading = runtime
        .loading
        .lock()
        .map_err(|_| ExtensionError::ReadFile {
            path: PathBuf::from("extension runtime state"),
            source: std::io::Error::other("extension runtime state lock poisoned"),
        })?;
    *loading = false;
    let mut metrics = runtime
        .load_metrics
        .lock()
        .map_err(|_| ExtensionError::ReadFile {
            path: PathBuf::from("extension runtime state"),
            source: std::io::Error::other("extension runtime state lock poisoned"),
        })?;
    metrics.clear();
    Ok(())
}

pub fn load_extensions_into_state<R: Runtime, M: Manager<R>>(
    manager: &M,
    runtime: &ExtensionRuntimeState,
) -> Result<Vec<LoadedExtension>, ExtensionError> {
    {
        let mut loading = runtime
            .loading
            .lock()
            .map_err(|_| ExtensionError::ReadFile {
                path: PathBuf::from("extension runtime state"),
                source: std::io::Error::other("extension runtime state lock poisoned"),
            })?;
        *loading = true;
    }

    let (loaded, metrics) = load_extensions_with_metrics(manager);

    let loaded = match loaded {
        Ok(loaded) => loaded,
        Err(error) => {
            let mut loading = runtime
                .loading
                .lock()
                .map_err(|_| ExtensionError::ReadFile {
                    path: PathBuf::from("extension runtime state"),
                    source: std::io::Error::other("extension runtime state lock poisoned"),
                })?;
            *loading = false;
            return Err(error);
        }
    };
    let mut state = runtime
        .loaded_extensions
        .lock()
        .map_err(|_| ExtensionError::ReadFile {
            path: PathBuf::from("extension runtime state"),
            source: std::io::Error::other("extension runtime state lock poisoned"),
        })?;
    *state = Some(loaded.clone());
    let mut stored_metrics = runtime
        .load_metrics
        .lock()
        .map_err(|_| ExtensionError::ReadFile {
            path: PathBuf::from("extension runtime state"),
            source: std::io::Error::other("extension runtime state lock poisoned"),
        })?;
    *stored_metrics = metrics;
    let mut loading = runtime
        .loading
        .lock()
        .map_err(|_| ExtensionError::ReadFile {
            path: PathBuf::from("extension runtime state"),
            source: std::io::Error::other("extension runtime state lock poisoned"),
        })?;
    *loading = false;
    Ok(loaded)
}

fn load_extensions_with_metrics<R: Runtime, M: Manager<R>>(
    manager: &M,
) -> (
    Result<Vec<LoadedExtension>, ExtensionError>,
    HashMap<String, u128>,
) {
    let target_dir = match extensions_dir(manager) {
        Ok(dir) => dir,
        Err(error) => return (Err(error), HashMap::new()),
    };

    let installed = match list_extensions_from_dir(&target_dir) {
        Ok(items) => items,
        Err(error) => return (Err(error), HashMap::new()),
    };
    let builtin = match builtin_marketplace(&target_dir) {
        Ok(items) => items,
        Err(error) => return (Err(error), HashMap::new()),
    };

    let mut loaded = Vec::new();
    let mut metrics = HashMap::new();

    for extension in builtin {
        if !extension.enabled {
            continue;
        }
        let started = Instant::now();
        let kind = extension.kind.clone();
        let capabilities = normalize_extension_capabilities(&kind, &extension.capabilities);
        loaded.push(LoadedExtension {
            id: extension.id.clone(),
            identifier: extension.identifier,
            publisher: extension.publisher,
            verified: extension.verified,
            name: extension.name,
            version: extension.version,
            description: extension.description,
            kind,
            entrypoint: extension.entrypoint,
            capabilities,
            builtin: true,
            installed: true,
            enabled: extension.enabled,
            path: None,
            themes: extension.themes,
        });
        metrics.insert(extension.id, started.elapsed().as_millis());
    }

    for extension in installed {
        if !extension.enabled || loaded.iter().any(|item| item.id == extension.id) {
            continue;
        }
        let started = Instant::now();
        let kind = extension.kind.clone();
        let capabilities = normalize_extension_capabilities(&kind, &extension.capabilities);
        loaded.push(LoadedExtension {
            id: extension.id.clone(),
            identifier: identifier_from_extension_id(&extension.id),
            publisher: extension.publisher,
            verified: extension.verified,
            name: extension.name,
            version: extension.version,
            description: extension.description,
            kind,
            entrypoint: extension.entrypoint,
            capabilities,
            builtin: false,
            installed: true,
            enabled: true,
            path: Some(extension.path),
            themes: extension.themes,
        });
        metrics.insert(extension.id, started.elapsed().as_millis());
    }

    loaded.sort_by(|left, right| left.name.cmp(&right.name).then(left.id.cmp(&right.id)));
    (Ok(loaded), metrics)
}

pub(crate) fn load_extensions_from_dir(
    extensions_dir: &Path,
) -> Result<Vec<LoadedExtension>, ExtensionError> {
    let installed = list_extensions_from_dir(extensions_dir)?;
    let builtin = builtin_marketplace(extensions_dir)?;
    load_extensions_from_listed(installed, builtin)
}

pub(crate) fn load_extensions_from_listed(
    installed: Vec<InstalledExtension>,
    builtin: Vec<MarketplaceExtension>,
) -> Result<Vec<LoadedExtension>, ExtensionError> {
    let mut loaded = Vec::new();

    for extension in builtin {
        if !extension.enabled {
            continue;
        }

        let kind = extension.kind.clone();
        let capabilities = normalize_extension_capabilities(&kind, &extension.capabilities);
        loaded.push(LoadedExtension {
            id: extension.id,
            identifier: extension.identifier,
            publisher: extension.publisher,
            verified: extension.verified,
            name: extension.name,
            version: extension.version,
            description: extension.description,
            kind,
            entrypoint: extension.entrypoint,
            capabilities,
            builtin: true,
            installed: true,
            enabled: extension.enabled,
            path: None,
            themes: extension.themes,
        });
    }

    for extension in installed {
        if !extension.enabled || loaded.iter().any(|item| item.id == extension.id) {
            continue;
        }

        let kind = extension.kind.clone();
        let capabilities = normalize_extension_capabilities(&kind, &extension.capabilities);
        loaded.push(LoadedExtension {
            id: extension.id.clone(),
            identifier: identifier_from_extension_id(&extension.id),
            publisher: extension.publisher,
            verified: extension.verified,
            name: extension.name,
            version: extension.version,
            description: extension.description,
            kind,
            entrypoint: extension.entrypoint,
            capabilities,
            builtin: false,
            installed: true,
            enabled: true,
            path: Some(extension.path),
            themes: extension.themes,
        });
    }

    loaded.sort_by(|left, right| left.name.cmp(&right.name).then(left.id.cmp(&right.id)));

    Ok(loaded)
}
