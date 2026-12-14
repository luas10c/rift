pub mod spec;

use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::Path;

use serde::Serialize;
use tauri::{AppHandle, Manager, Runtime};

use crate::error::ExtensionError;

use super::discovery::list_extensions_from_dir;
use super::manifest::{
    extension_manifest_path, extensions_dir, resolve_extension_file_path, ExtensionManifest,
};
use super::marketplace::{builtin_engine_spec_source, builtin_marketplace};

#[tauri::command]
pub fn get_engine_spec_source(app: AppHandle, extension_id: String) -> Result<String, String> {
    get_engine_spec_source_internal(&app, &extension_id).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn get_engine_locales(
    app: AppHandle,
    extension_id: String,
) -> Result<HashMap<String, serde_json::Value>, String> {
    get_engine_locales_internal(&app, &extension_id).map_err(|error| error.to_string())
}

/// One engine spec as served to the frontend registry: the backend is
/// the single source of truth for builtin and installed engine
/// extensions (declarative `engine.json` + optional `locales/` dir).
/// `error` is set instead of `spec` when the extension's spec cannot
/// be read or parsed, so the frontend can surface the failure per
/// extension without losing the remaining engines.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineSpecEntry {
    pub extension_id: String,
    pub builtin: bool,
    pub spec: Option<serde_json::Value>,
    /// Definitions resolved against the shared base catalog (spec
    /// overrides merged per section key). Absent when `error` is set.
    pub definitions: Option<serde_json::Value>,
    pub locales: Option<serde_json::Value>,
    pub error: Option<String>,
}

#[tauri::command]
pub fn list_engine_specs(app: AppHandle) -> Result<Vec<EngineSpecEntry>, String> {
    list_engine_specs_internal(&app).map_err(|error| error.to_string())
}

pub fn get_engine_spec_source_internal<R: Runtime, M: Manager<R>>(
    manager: &M,
    extension_id: &str,
) -> Result<String, ExtensionError> {
    if let Some(source) = builtin_engine_spec_source(extension_id)? {
        return Ok(source);
    }

    let target_dir = extensions_dir(manager)?;
    engine_spec_source_from_installed(&target_dir, extension_id)
}

/// Lists every enabled engine extension (builtins first, then
/// installed) with its parsed spec and locales, for the frontend
/// engine registry. Disabled engines are omitted entirely; a broken
/// spec yields an `error` entry instead of failing the whole list.
pub fn list_engine_specs_internal<R: Runtime, M: Manager<R>>(
    manager: &M,
) -> Result<Vec<EngineSpecEntry>, ExtensionError> {
    let target_dir = extensions_dir(manager)?;
    let mut entries = Vec::new();
    let mut builtin_ids = HashSet::new();

    // The backend is the authoritative spec validator: only payloads
    // that pass `EngineSpec::parse` are served, with definitions
    // already resolved against the shared base catalog.
    let validate_payload = |source: &str| -> (
        Option<serde_json::Value>,
        Option<serde_json::Value>,
        Option<String>,
    ) {
        match spec::EngineSpec::parse(source) {
            Ok(parsed) => (
                serde_json::from_str(source).ok(),
                Some(parsed.resolved_definitions()),
                None,
            ),
            Err(error) => (None, None, Some(error)),
        }
    };

    for builtin in builtin_marketplace(&target_dir)? {
        if builtin.kind != "engine" || !builtin.enabled {
            continue;
        }
        builtin_ids.insert(builtin.id.clone());
        let (spec, definitions, error) = match builtin_engine_spec_source(&builtin.id)? {
            Some(source) => validate_payload(&source),
            None => (
                None,
                None,
                Some("extension does not contribute any engine".to_string()),
            ),
        };
        entries.push(EngineSpecEntry {
            extension_id: builtin.id,
            builtin: true,
            spec,
            definitions,
            locales: None,
            error,
        });
    }

    for installed in list_extensions_from_dir(&target_dir)? {
        if installed.kind != "engine" || !installed.enabled || builtin_ids.contains(&installed.id) {
            continue;
        }
        let (spec, definitions, error) =
            match engine_spec_source_from_installed(&target_dir, &installed.id) {
                Ok(source) => validate_payload(&source),
                Err(error) => (None, None, Some(error.to_string())),
            };
        let locales = if spec.is_some() {
            engine_locales_from_installed(&target_dir, &installed.id)
                .ok()
                .filter(|bundles| !bundles.is_empty())
                .map(|bundles| serde_json::to_value(bundles).unwrap_or(serde_json::Value::Null))
                .filter(|value| !value.is_null())
        } else {
            None
        };
        entries.push(EngineSpecEntry {
            extension_id: installed.id,
            builtin: false,
            spec,
            definitions,
            locales,
            error,
        });
    }

    Ok(entries)
}

pub fn get_engine_locales_internal<R: Runtime, M: Manager<R>>(
    manager: &M,
    extension_id: &str,
) -> Result<HashMap<String, serde_json::Value>, ExtensionError> {
    let target_dir = extensions_dir(manager)?;
    engine_locales_from_installed(&target_dir, extension_id)
}

pub(crate) fn engine_locales_from_installed(
    target_dir: &Path,
    extension_id: &str,
) -> Result<HashMap<String, serde_json::Value>, ExtensionError> {
    let installed = list_extensions_from_dir(target_dir)?;
    let Some(extension) = installed.iter().find(|item| item.id == extension_id) else {
        return Ok(HashMap::new());
    };

    let locales_dir = Path::new(&extension.path).join("locales");
    if !locales_dir.is_dir() {
        return Ok(HashMap::new());
    }

    let entries = fs::read_dir(&locales_dir).map_err(|source| ExtensionError::ReadDir {
        path: locales_dir.clone(),
        source,
    })?;

    let mut bundles = HashMap::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let is_json = path
            .extension()
            .and_then(|ext| ext.to_str())
            .is_some_and(|ext| ext.eq_ignore_ascii_case("json"));
        if !is_json {
            continue;
        }
        let Some(lang) = path.file_stem().and_then(|stem| stem.to_str()) else {
            continue;
        };
        if let Ok(raw) = fs::read_to_string(&path) {
            if let Ok(serde_json::Value::Object(map)) =
                serde_json::from_str::<serde_json::Value>(&raw)
            {
                bundles.insert(lang.to_owned(), serde_json::Value::Object(map));
            }
        }
    }

    Ok(bundles)
}

pub(crate) fn engine_spec_source_from_installed(
    target_dir: &Path,
    extension_id: &str,
) -> Result<String, ExtensionError> {
    let installed = list_extensions_from_dir(target_dir)?;
    let extension = installed
        .iter()
        .find(|item| item.id == extension_id)
        .ok_or_else(|| ExtensionError::ExtensionNotInstalled {
            extension_id: extension_id.to_owned(),
        })?;

    let extension_dir = Path::new(&extension.path);
    let manifest_path = extension_manifest_path(extension_dir);
    let manifest_content =
        fs::read_to_string(&manifest_path).map_err(|source| ExtensionError::ReadFile {
            path: manifest_path.clone(),
            source,
        })?;
    let manifest: ExtensionManifest =
        toml::from_str(&manifest_content).map_err(|source| ExtensionError::ParseToml {
            path: manifest_path.clone(),
            source,
        })?;

    let spec_rel = manifest
        .contributes
        .as_ref()
        .and_then(|c| c.engines.first())
        .map(|entry| entry.spec.trim())
        .filter(|spec| !spec.is_empty())
        .or_else(|| (manifest.kind == "engine").then_some("engine.json"))
        .ok_or_else(|| ExtensionError::InvalidExtensionManifest {
            path: manifest_path,
            message: format!("extension `{extension_id}` does not contribute an engine spec"),
        })?;

    let spec_path = resolve_extension_file_path(extension_dir, spec_rel)?;
    fs::read_to_string(&spec_path).map_err(|source| ExtensionError::ReadFile {
        path: spec_path,
        source,
    })
}
