use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use tauri::{Manager, Runtime};

use crate::error::ExtensionError;

const EXTENSIONS_DIR: &str = "extensions";
const EXTENSIONS_FILE: &str = "extensions.toml";
const EXTENSION_MANIFEST_FILE: &str = "extension.toml";

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct SearchExtensionsFilter {
    pub query: Option<String>,
    pub installed: Option<bool>,
    pub enabled: Option<bool>,
    pub builtin: Option<bool>,
    pub kind: Option<String>,
    pub capability: Option<String>,
    pub identifier: Option<String>,
    pub publisher: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtensionTheme {
    #[serde(default, alias = "id")]
    pub identifier: String,
    #[serde(default)]
    pub label: String,
    #[serde(default)]
    pub name: Option<String>,
    pub path: String,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub version: Option<String>,
    #[serde(default, alias = "uiTheme")]
    pub ui_theme: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct ExtensionEngineContribution {
    #[serde(default)]
    pub spec: String,
    #[serde(default)]
    #[allow(dead_code)]
    pub engine: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct ExtensionContributes {
    #[serde(default)]
    pub themes: Vec<ExtensionTheme>,
    #[serde(default)]
    pub engines: Vec<ExtensionEngineContribution>,
}

#[derive(Debug, Clone, Serialize)]
pub struct InstalledTheme {
    pub identifier: String,
    pub label: String,
    pub path: String,
    pub selected: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub version: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(transparent)]
#[allow(dead_code)]
pub struct ExtensionCapabilities(pub Vec<String>);

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InstalledExtension {
    pub id: String,
    pub publisher: String,
    pub verified: bool,
    pub name: String,
    pub version: String,
    pub description: Option<String>,
    pub kind: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub entrypoint: Option<String>,
    pub capabilities: Vec<String>,
    pub enabled: bool,
    pub auto_update: bool,
    pub status: String,
    #[serde(rename = "loadTimeMs")]
    pub load_time_ms: Option<u128>,
    pub path: String,
    #[serde(default)]
    pub builtin: bool,
    pub themes: Vec<ExtensionTheme>,
}

#[derive(Debug, Clone, Serialize)]
pub struct LoadedExtension {
    pub id: String,
    pub identifier: String,
    pub publisher: String,
    pub verified: bool,
    pub name: String,
    pub version: String,
    pub description: Option<String>,
    pub kind: String,
    pub entrypoint: Option<String>,
    pub capabilities: Vec<String>,
    pub builtin: bool,
    pub installed: bool,
    pub enabled: bool,
    pub path: Option<String>,
    pub themes: Vec<ExtensionTheme>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ExtensionSearchResult {
    pub id: String,
    pub identifier: String,
    pub publisher: String,
    pub verified: bool,
    pub name: String,
    pub version: String,
    pub description: Option<String>,
    pub kind: String,
    pub entrypoint: Option<String>,
    pub capabilities: Vec<String>,
    pub builtin: bool,
    pub installed: bool,
    pub enabled: Option<bool>,
    pub path: Option<String>,
    #[serde(rename = "loadTimeMs")]
    pub load_time_ms: Option<u128>,
    pub themes: Vec<ExtensionTheme>,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default)]
pub struct ExtensionManifest {
    pub id: String,
    pub publisher: String,
    pub verified: bool,
    pub name: String,
    #[serde(alias = "displayName")]
    pub display_name: Option<String>,
    pub version: String,
    pub description: Option<String>,
    pub kind: String,
    #[serde(default)]
    pub entrypoint: Option<String>,
    #[serde(default)]
    pub capabilities: Vec<String>,
    #[serde(default)]
    pub themes: Vec<ExtensionTheme>,
    pub contributes: Option<ExtensionContributes>,
}

pub(crate) fn normalize_extension_capabilities(kind: &str, capabilities: &[String]) -> Vec<String> {
    let mut normalized = capabilities.to_vec();

    if kind == "theme" && !normalized.iter().any(|capability| capability == "theme") {
        normalized.insert(0, "theme".to_owned());
    }

    if normalized.is_empty() {
        normalized.push(kind.to_owned());
    }

    normalized
}

pub fn extensions_dir<R: Runtime, M: Manager<R>>(manager: &M) -> Result<PathBuf, ExtensionError> {
    let extensions_dir = manager
        .path()
        .app_data_dir()
        .map(|dir| dir.join(EXTENSIONS_DIR))
        .map_err(|source| ExtensionError::ResolveExtensionsDir { source })?;

    fs::create_dir_all(&extensions_dir).map_err(|source| ExtensionError::CreateDir {
        path: extensions_dir.clone(),
        source,
    })?;

    Ok(extensions_dir)
}

pub fn extension_registry_path(extensions_dir: &Path) -> PathBuf {
    extensions_dir.join(EXTENSIONS_FILE)
}

pub fn extension_manifest_path(extension_dir: &Path) -> PathBuf {
    extension_dir.join(EXTENSION_MANIFEST_FILE)
}

pub(crate) fn resolve_extension_file_path(
    extension_path: &Path,
    relative_path: &str,
) -> Result<PathBuf, ExtensionError> {
    let base = extension_path
        .canonicalize()
        .map_err(|source| ExtensionError::ReadFile {
            path: extension_path.to_path_buf(),
            source,
        })?;
    let candidate = base.join(relative_path);
    let resolved = candidate
        .canonicalize()
        .map_err(|source| ExtensionError::ReadFile {
            path: candidate.clone(),
            source,
        })?;

    if !resolved.starts_with(&base) {
        return Err(ExtensionError::InvalidExtensionManifest {
            path: candidate,
            message: "theme path resolves outside the extension directory".into(),
        });
    }

    Ok(resolved)
}

pub(crate) fn installed_extension_from_manifest(
    manifest: ExtensionManifest,
    path: &Path,
    enabled: bool,
    auto_update: bool,
) -> InstalledExtension {
    let capabilities = normalize_extension_capabilities(&manifest.kind, &manifest.capabilities);

    InstalledExtension {
        id: manifest.id,
        publisher: manifest.publisher,
        verified: manifest.verified,
        name: manifest.name,
        version: manifest.version,
        description: manifest.description,
        kind: manifest.kind,
        entrypoint: manifest.entrypoint,
        capabilities,
        enabled,
        auto_update,
        status: "not_loaded".into(),
        load_time_ms: None,
        path: path.display().to_string(),
        builtin: false,
        themes: manifest.themes,
    }
}

pub(crate) fn identifier_from_extension_id(extension_id: &str) -> String {
    extension_id
        .split_once('.')
        .map(|(identifier, _)| identifier)
        .unwrap_or(extension_id)
        .to_owned()
}
