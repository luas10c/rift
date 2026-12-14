use std::path::Path;

use serde::Serialize;

use crate::error::ExtensionError;

use super::discovery::{normalize_manifest, parse_theme_extension_toml};
use super::manifest::{normalize_extension_capabilities, ExtensionManifest, ExtensionTheme};
use super::registry;

/// Builtin extensions are compiled into the binary with `include_str!` so they
/// ship with every build (dev and release) without runtime file discovery.
const BUILTIN_THEME_DARK: &str = include_str!("builtin/themes/dark.theme.toml");
const BUILTIN_THEME_EMERALD: &str = include_str!("builtin/themes/emerald.theme.toml");
const BUILTIN_THEME_MIDNIGHT: &str = include_str!("builtin/themes/midnight.theme.toml");
const BUILTIN_THEME_LIGHT: &str = include_str!("builtin/themes/light.theme.toml");
const BUILTIN_DISCORD_MANIFEST: &str =
    include_str!("builtin/keira.discord-presence/extension.toml");
const BUILTIN_DISCORD_README: &str = include_str!("builtin/keira.discord-presence/README.md");

const BUILTIN_ENGINE_AC_MANIFEST: &str =
    include_str!("builtin/engine-azerothcore-335a/extension.toml");
const BUILTIN_ENGINE_AC_SPEC: &str = include_str!("builtin/engine-azerothcore-335a/engine.json");
const BUILTIN_ENGINE_AC_README: &str = include_str!("builtin/engine-azerothcore-335a/README.md");

const BUILTIN_ENGINE_TC_MANIFEST: &str =
    include_str!("builtin/engine-trinitycore-335a/extension.toml");
const BUILTIN_ENGINE_TC_SPEC: &str = include_str!("builtin/engine-trinitycore-335a/engine.json");
const BUILTIN_ENGINE_TC_README: &str = include_str!("builtin/engine-trinitycore-335a/README.md");

const BUILTIN_ENGINE_SF_MANIFEST: &str = include_str!("builtin/engine-skyfire-548/extension.toml");
const BUILTIN_ENGINE_SF_SPEC: &str = include_str!("builtin/engine-skyfire-548/engine.json");
const BUILTIN_ENGINE_SF_README: &str = include_str!("builtin/engine-skyfire-548/README.md");

const BUILTIN_ENGINE_CMG_WOTLK_MANIFEST: &str =
    include_str!("builtin/engine-cmangos-wotlk/extension.toml");
const BUILTIN_ENGINE_CMG_WOTLK_SPEC: &str =
    include_str!("builtin/engine-cmangos-wotlk/engine.json");
const BUILTIN_ENGINE_CMG_WOTLK_README: &str =
    include_str!("builtin/engine-cmangos-wotlk/README.md");

const BUILTIN_ENGINE_CMG_TBC_MANIFEST: &str =
    include_str!("builtin/engine-cmangos-tbc/extension.toml");
const BUILTIN_ENGINE_CMG_TBC_SPEC: &str = include_str!("builtin/engine-cmangos-tbc/engine.json");
const BUILTIN_ENGINE_CMG_TBC_README: &str = include_str!("builtin/engine-cmangos-tbc/README.md");

const BUILTIN_ENGINE_CMG_CLASSIC_MANIFEST: &str =
    include_str!("builtin/engine-cmangos-classic/extension.toml");
const BUILTIN_ENGINE_CMG_CLASSIC_SPEC: &str =
    include_str!("builtin/engine-cmangos-classic/engine.json");
const BUILTIN_ENGINE_CMG_CLASSIC_README: &str =
    include_str!("builtin/engine-cmangos-classic/README.md");

#[derive(Debug, Clone)]
struct BuiltinExtension {
    manifest: ExtensionManifest,
    theme_toml: Option<&'static str>,
    engine_spec_json: Option<&'static str>,
    readme: Option<&'static str>,
}

pub fn builtin_theme_toml(theme_identifier: &str) -> Result<Option<String>, ExtensionError> {
    for builtin in builtin_extensions()? {
        if builtin.theme_toml.is_none() {
            continue;
        }

        if builtin
            .manifest
            .themes
            .iter()
            .any(|theme| theme.identifier == theme_identifier)
        {
            return Ok(builtin.theme_toml.map(|content| (*content).to_owned()));
        }
    }

    Ok(None)
}

pub fn builtin_engine_spec_source(extension_id: &str) -> Result<Option<String>, ExtensionError> {
    for builtin in builtin_extensions()? {
        if builtin.manifest.id == extension_id {
            return Ok(builtin.engine_spec_json.map(|spec| (*spec).to_owned()));
        }
    }

    Ok(None)
}

pub fn builtin_marketplace(
    extensions_dir: &Path,
) -> Result<Vec<MarketplaceExtension>, ExtensionError> {
    let registry = registry::load_registry(extensions_dir)?;

    Ok(builtin_extensions()?
        .into_iter()
        .map(|builtin| {
            let manifest = builtin.manifest;

            MarketplaceExtension {
                id: manifest.id.clone(),
                identifier: manifest
                    .id
                    .split_once('.')
                    .map(|(identifier, _)| identifier)
                    .unwrap_or(&manifest.id)
                    .to_owned(),
                publisher: manifest.publisher.clone(),
                verified: manifest.verified,
                name: manifest.name.clone(),
                version: manifest.version.clone(),
                description: manifest.description.clone(),
                kind: manifest.kind.clone(),
                entrypoint: manifest.entrypoint.clone(),
                capabilities: normalize_extension_capabilities(
                    &manifest.kind,
                    &manifest.capabilities,
                ),
                themes: manifest.themes.clone(),
                builtin: true,
                installed: true,
                enabled: registry.enabled_for(&manifest.id),
            }
        })
        .collect())
}

pub fn is_builtin_extension_id(extension_id: &str) -> bool {
    builtin_extensions()
        .map(|extensions| {
            extensions
                .into_iter()
                .any(|builtin| builtin.manifest.id == extension_id)
        })
        .unwrap_or(false)
}

pub fn builtin_extension_readme(extension_id: &str) -> Result<Option<String>, ExtensionError> {
    for builtin in builtin_extensions()? {
        if builtin.manifest.id != extension_id {
            continue;
        }

        if let Some(readme) = builtin.readme {
            return Ok(Some((*readme).to_owned()));
        }

        // Theme extensions have no README file: generate a short summary from
        // the metadata embedded in the theme TOML itself.
        let manifest = &builtin.manifest;
        let theme = manifest.themes.first();
        let mut lines = Vec::new();
        lines.push(format!("# {}", manifest.name));
        lines.push(String::new());
        if let Some(description) = &manifest.description {
            lines.push(description.clone());
            lines.push(String::new());
        }
        if let Some(theme) = theme {
            lines.push("## Uso".to_owned());
            lines.push(String::new());
            lines.push(format!("- Identificador do tema: `{}`", theme.identifier));
            lines.push(format!("- Versão: {}", manifest.version));
            lines.push(format!("- Publisher: {}", manifest.publisher));
            lines.push(String::new());
            lines.push(
                "Aplique o tema pela tela **Extensões** ou pelo seletor de temas.".to_owned(),
            );
        }

        return Ok(Some(lines.join("\n")));
    }

    Ok(None)
}

fn build_builtin_extensions() -> Result<Vec<BuiltinExtension>, ExtensionError> {
    let mut extensions = Vec::new();

    for (virtual_path, content) in [
        ("builtin/themes/dark.theme.toml", BUILTIN_THEME_DARK),
        ("builtin/themes/emerald.theme.toml", BUILTIN_THEME_EMERALD),
        ("builtin/themes/midnight.theme.toml", BUILTIN_THEME_MIDNIGHT),
        ("builtin/themes/light.theme.toml", BUILTIN_THEME_LIGHT),
    ] {
        let manifest = parse_theme_extension_toml(content, Path::new(virtual_path))?;
        extensions.push(BuiltinExtension {
            manifest,
            theme_toml: Some(content),
            engine_spec_json: None,
            readme: None,
        });
    }

    let manifest_path = Path::new("builtin/keira.discord-presence/extension.toml");
    let mut manifest: ExtensionManifest =
        toml::from_str(BUILTIN_DISCORD_MANIFEST).map_err(|source| ExtensionError::ParseToml {
            path: manifest_path.to_path_buf(),
            source,
        })?;
    normalize_manifest(&mut manifest, manifest_path)?;

    extensions.push(BuiltinExtension {
        manifest,
        theme_toml: None,
        engine_spec_json: None,
        readme: Some(BUILTIN_DISCORD_README),
    });

    for (virtual_path, manifest_toml, spec_json, readme_md) in [
        (
            "builtin/engine-azerothcore-335a/extension.toml",
            BUILTIN_ENGINE_AC_MANIFEST,
            BUILTIN_ENGINE_AC_SPEC,
            BUILTIN_ENGINE_AC_README,
        ),
        (
            "builtin/engine-trinitycore-335a/extension.toml",
            BUILTIN_ENGINE_TC_MANIFEST,
            BUILTIN_ENGINE_TC_SPEC,
            BUILTIN_ENGINE_TC_README,
        ),
        (
            "builtin/engine-skyfire-548/extension.toml",
            BUILTIN_ENGINE_SF_MANIFEST,
            BUILTIN_ENGINE_SF_SPEC,
            BUILTIN_ENGINE_SF_README,
        ),
        (
            "builtin/engine-cmangos-wotlk/extension.toml",
            BUILTIN_ENGINE_CMG_WOTLK_MANIFEST,
            BUILTIN_ENGINE_CMG_WOTLK_SPEC,
            BUILTIN_ENGINE_CMG_WOTLK_README,
        ),
        (
            "builtin/engine-cmangos-tbc/extension.toml",
            BUILTIN_ENGINE_CMG_TBC_MANIFEST,
            BUILTIN_ENGINE_CMG_TBC_SPEC,
            BUILTIN_ENGINE_CMG_TBC_README,
        ),
        (
            "builtin/engine-cmangos-classic/extension.toml",
            BUILTIN_ENGINE_CMG_CLASSIC_MANIFEST,
            BUILTIN_ENGINE_CMG_CLASSIC_SPEC,
            BUILTIN_ENGINE_CMG_CLASSIC_README,
        ),
    ] {
        let engine_manifest_path = Path::new(virtual_path);
        let mut engine_manifest: ExtensionManifest =
            toml::from_str(manifest_toml).map_err(|source| ExtensionError::ParseToml {
                path: engine_manifest_path.to_path_buf(),
                source,
            })?;
        normalize_manifest(&mut engine_manifest, engine_manifest_path)?;
        extensions.push(BuiltinExtension {
            manifest: engine_manifest,
            theme_toml: None,
            engine_spec_json: Some(spec_json),
            readme: Some(readme_md),
        });
    }

    extensions.sort_by(|left, right| left.manifest.id.cmp(&right.manifest.id));
    Ok(extensions)
}

/// The built-in manifests are compile-time constants, so parse them once and
/// clone the cached result instead of re-parsing 7 TOML documents per call.
fn builtin_extensions() -> Result<Vec<BuiltinExtension>, ExtensionError> {
    use std::sync::OnceLock;

    static CACHE: OnceLock<Result<Vec<BuiltinExtension>, String>> = OnceLock::new();
    match CACHE.get_or_init(|| build_builtin_extensions().map_err(|e| e.to_string())) {
        Ok(extensions) => Ok(extensions.clone()),
        Err(message) => Err(ExtensionError::DownloadFailed {
            message: format!("built-in extensions are invalid: {message}"),
        }),
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct MarketplaceExtension {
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
    pub themes: Vec<ExtensionTheme>,
    pub builtin: bool,
    pub installed: bool,
    pub enabled: bool,
}
