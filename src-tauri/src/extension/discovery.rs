use std::{
    collections::HashSet,
    fs,
    path::{Component, Path},
};

use serde::Deserialize;

use crate::error::ExtensionError;

use super::manifest::{
    extension_manifest_path, installed_extension_from_manifest, ExtensionManifest, ExtensionTheme,
};
use super::registry;

/// Suffix used by single-file theme extensions. A theme extension is exactly
/// one TOML file named `*.theme.toml` that carries its own metadata plus the
/// `[colors.*]` sections consumed by `parse_theme_colors`.
pub(crate) const THEME_FILE_SUFFIX: &str = ".theme.toml";

/// Default entrypoint file for functionality extensions.
const DEFAULT_ENTRYPOINT: &str = "extension.js";

pub fn list_extensions_from_dir(
    extensions_dir: &Path,
) -> Result<Vec<super::InstalledExtension>, ExtensionError> {
    if !extensions_dir.exists() {
        return Ok(Vec::new());
    }

    let registry = registry::load_registry(extensions_dir)?;
    let mut extensions = Vec::new();
    let mut seen_ids = HashSet::new();

    for entry in fs::read_dir(extensions_dir).map_err(|source| ExtensionError::ReadDir {
        path: extensions_dir.to_path_buf(),
        source,
    })? {
        let entry = entry.map_err(|source| ExtensionError::ReadDirEntry {
            path: extensions_dir.to_path_buf(),
            source,
        })?;
        let path = entry.path();

        let manifest = if path.is_dir() {
            load_manifest(&path)?
        } else if is_theme_file(&path) {
            let content = fs::read_to_string(&path).map_err(|source| ExtensionError::ReadFile {
                path: path.clone(),
                source,
            })?;
            parse_theme_extension_toml(&content, &path)?
        } else {
            // Anything else (registry file, stray files) is not an extension.
            continue;
        };

        if !seen_ids.insert(manifest.id.clone()) {
            return Err(ExtensionError::InvalidExtensionManifest {
                path: path.to_path_buf(),
                message: format!("extension id `{}` is duplicated", manifest.id),
            });
        }

        let enabled = registry.enabled_for(&manifest.id);
        let auto_update = registry.auto_update_for(&manifest.id);
        extensions.push(installed_extension_from_manifest(
            manifest,
            &path,
            enabled,
            auto_update,
        ));
    }

    extensions.sort_by(|left, right| left.id.cmp(&right.id));

    Ok(extensions)
}

pub(crate) fn is_theme_file(path: &Path) -> bool {
    path.file_name()
        .and_then(|name| name.to_str())
        .is_some_and(|name| {
            name.len() > THEME_FILE_SUFFIX.len() && name.ends_with(THEME_FILE_SUFFIX)
        })
}

/// Filename stem for a theme file with the `.theme.toml` suffix removed.
/// `midnight.theme.toml` -> `midnight`.
fn theme_file_stem(path: &Path) -> Option<String> {
    let file_name = path.file_name()?.to_str()?;
    let stem = file_name.strip_suffix(THEME_FILE_SUFFIX)?;
    Some(stem.trim_end_matches(".theme").to_owned())
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct ThemeExtensionFile {
    id: String,
    publisher: String,
    verified: bool,
    name: String,
    #[serde(alias = "displayName")]
    display_name: Option<String>,
    version: String,
    description: Option<String>,
    identifier: Option<String>,
    label: Option<String>,
}

/// Parses a single-file theme extension (`*.theme.toml`) into a manifest whose
/// `themes` vec holds exactly one entry: the theme declared by this file.
pub(crate) fn parse_theme_extension_toml(
    content: &str,
    path: &Path,
) -> Result<ExtensionManifest, ExtensionError> {
    let file: ThemeExtensionFile =
        toml::from_str(content).map_err(|source| ExtensionError::ParseToml {
            path: path.to_path_buf(),
            source,
        })?;

    if file.id.trim().is_empty() {
        return Err(ExtensionError::InvalidExtensionManifest {
            path: path.to_path_buf(),
            message: "`id` is required in theme files".into(),
        });
    }

    let publisher = if file.publisher.trim().is_empty() {
        file.id
            .split_once('.')
            .map(|(publisher, _)| publisher.trim().to_owned())
            .unwrap_or_else(|| file.id.trim().to_owned())
    } else {
        file.publisher.trim().to_owned()
    };

    let identifier = file
        .identifier
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToOwned::to_owned)
        .or_else(|| theme_file_stem(path))
        .unwrap_or_else(|| file.id.trim().to_owned());

    let display_name = file
        .display_name
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToOwned::to_owned);
    let name = display_name
        .or_else(|| {
            Some(file.name.trim())
                .filter(|value| !value.is_empty())
                .map(ToOwned::to_owned)
        })
        .unwrap_or_else(|| identifier.clone());

    let label = file
        .label
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToOwned::to_owned)
        .unwrap_or_else(|| name.clone());

    let version = if file.version.trim().is_empty() {
        "1.0.0".to_owned()
    } else {
        file.version.trim().to_owned()
    };

    let theme = ExtensionTheme {
        identifier,
        label,
        name: Some(name.clone()),
        path: path.display().to_string(),
        description: file.description.clone(),
        version: Some(version.clone()),
        ui_theme: None,
    };

    Ok(ExtensionManifest {
        id: file.id.trim().to_owned(),
        publisher,
        verified: file.verified,
        name,
        display_name: file.display_name,
        version,
        description: file.description,
        kind: "theme".into(),
        capabilities: vec!["theme".to_owned()],
        themes: vec![theme],
        contributes: None,
        entrypoint: None,
    })
}

pub fn normalize_manifest(
    manifest: &mut ExtensionManifest,
    manifest_path: &Path,
) -> Result<(), ExtensionError> {
    if manifest.id.trim().is_empty()
        && !manifest.publisher.trim().is_empty()
        && !manifest.name.trim().is_empty()
    {
        manifest.id = format!("{}.{}", manifest.publisher.trim(), manifest.name.trim());
    } else if !manifest.id.trim().is_empty() {
        if manifest.name.trim().is_empty() {
            if let Some(display_name) = manifest
                .display_name
                .as_deref()
                .filter(|name| !name.trim().is_empty())
            {
                manifest.name = display_name.trim().to_string();
            } else if let Some((pub_part, name_part)) = manifest.id.split_once('.') {
                if manifest.publisher.trim().is_empty() {
                    manifest.publisher = pub_part.trim().to_string();
                }
                manifest.name = name_part.trim().to_string();
            } else {
                manifest.name = manifest.id.trim().to_string();
            }
        }
        if manifest.publisher.trim().is_empty() {
            if let Some((pub_part, _)) = manifest.id.split_once('.') {
                manifest.publisher = pub_part.trim().to_string();
            }
        }
    }

    if let Some(ref contributes) = manifest.contributes {
        if manifest.themes.is_empty() && !contributes.themes.is_empty() {
            manifest.themes = contributes.themes.clone();
        }
    }

    let extension_dir = manifest_path.parent().unwrap_or_else(|| Path::new("."));

    for theme in &mut manifest.themes {
        if theme.label.trim().is_empty() {
            if let Some(name) = theme.name.as_deref().filter(|n| !n.trim().is_empty()) {
                theme.label = name.trim().to_string();
            }
        }

        let full_theme_path = extension_dir.join(&theme.path);
        if theme.identifier.trim().is_empty() || theme.label.trim().is_empty() {
            if let Ok(theme_content) = fs::read_to_string(&full_theme_path) {
                if let Ok(toml_val) = toml::from_str::<toml::Value>(&theme_content) {
                    if theme.identifier.trim().is_empty() {
                        if let Some(id_val) = toml_val.get("id").and_then(toml::Value::as_str) {
                            theme.identifier = id_val.trim().to_string();
                        }
                    }
                    if theme.label.trim().is_empty() {
                        if let Some(label_val) = toml_val
                            .get("label")
                            .or_else(|| toml_val.get("name"))
                            .and_then(toml::Value::as_str)
                        {
                            theme.label = label_val.trim().to_string();
                        }
                    }
                }
            }
        }

        if theme.identifier.trim().is_empty() {
            if !theme.label.trim().is_empty() {
                theme.identifier = theme.label.trim().to_lowercase().replace(' ', "-");
            } else if let Some(stem) = Path::new(&theme.path).file_stem().and_then(|s| s.to_str()) {
                theme.identifier = stem.to_lowercase();
            } else {
                theme.identifier = manifest.name.trim().to_lowercase().replace(' ', "-");
            }
        }

        if theme.label.trim().is_empty() {
            theme.label = theme.identifier.clone();
        }

        if theme.name.is_none() {
            theme.name = Some(theme.label.clone());
        }

        if theme.description.is_none() {
            theme.description = manifest.description.clone();
        }

        if theme.version.is_none() {
            theme.version = Some(manifest.version.clone());
        }
    }

    if manifest.kind.trim().is_empty() {
        manifest.kind = if !manifest.themes.is_empty() {
            "theme".into()
        } else {
            "functionality".into()
        };
    }

    // Functionality extensions default to the conventional entrypoint.
    if manifest.kind != "theme"
        && manifest.kind != "engine"
        && manifest
            .entrypoint
            .as_deref()
            .is_none_or(|value| value.trim().is_empty())
    {
        manifest.entrypoint = Some(DEFAULT_ENTRYPOINT.to_owned());
    }

    if let Some(entrypoint) = &manifest.entrypoint {
        let entrypoint_path = Path::new(entrypoint.trim());
        let unsafe_path = entrypoint_path.is_absolute()
            || entrypoint_path
                .components()
                .any(|component| matches!(component, Component::ParentDir | Component::Prefix(_)));

        if unsafe_path {
            return Err(ExtensionError::InvalidExtensionManifest {
                path: manifest_path.to_path_buf(),
                message: format!(
                    "entrypoint `{entrypoint}` must stay inside the extension directory"
                ),
            });
        }
    }

    if manifest.id.trim().is_empty()
        || manifest.name.trim().is_empty()
        || manifest.version.trim().is_empty()
    {
        return Err(ExtensionError::InvalidExtensionManifest {
            path: manifest_path.to_path_buf(),
            message: "`id` (or `publisher` + `name`), `name` and `version` are required".into(),
        });
    }

    for theme in &manifest.themes {
        let theme_path = Path::new(&theme.path);
        let unsafe_path = theme_path.is_absolute()
            || theme_path
                .components()
                .any(|component| matches!(component, Component::ParentDir | Component::Prefix(_)));

        if unsafe_path {
            return Err(ExtensionError::InvalidExtensionManifest {
                path: manifest_path.to_path_buf(),
                message: format!(
                    "theme path `{}` must stay inside the extension directory",
                    theme.path
                ),
            });
        }
    }

    Ok(())
}

fn load_manifest(extension_dir: &Path) -> Result<ExtensionManifest, ExtensionError> {
    let manifest_path = extension_manifest_path(extension_dir);
    let content =
        fs::read_to_string(&manifest_path).map_err(|source| ExtensionError::ReadFile {
            path: manifest_path.clone(),
            source,
        })?;
    let mut manifest: ExtensionManifest =
        toml::from_str(&content).map_err(|source| ExtensionError::ParseToml {
            path: manifest_path.clone(),
            source,
        })?;

    normalize_manifest(&mut manifest, &manifest_path)?;

    Ok(manifest)
}
