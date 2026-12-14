use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager, Runtime, State};

use crate::error::ExtensionError;

use super::discord::DiscordPresenceRuntimeState;
use super::discovery::list_extensions_from_dir;
use super::manifest::{
    extensions_dir, identifier_from_extension_id, normalize_extension_capabilities,
    ExtensionSearchResult, InstalledExtension, LoadedExtension, SearchExtensionsFilter,
};
use super::marketplace::{builtin_extension_readme, builtin_marketplace, is_builtin_extension_id};
use super::registry::{
    remove_extension_state_in_dir, set_extension_auto_update_in_dir, set_extension_enabled_in_dir,
};
use super::runtime::{load_extensions_into_state, reset_runtime_state, ExtensionRuntimeState};

#[tauri::command]
pub fn list_extensions(app: AppHandle) -> Result<Vec<InstalledExtension>, String> {
    let runtime = app.state::<ExtensionRuntimeState>();
    list_extensions_internal(&app, &runtime).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn load_extensions(
    app: AppHandle,
    runtime: State<'_, ExtensionRuntimeState>,
) -> Result<Vec<LoadedExtension>, String> {
    load_extensions_into_state(&app, &runtime).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn reset_extensions_runtime(runtime: State<'_, ExtensionRuntimeState>) -> Result<(), String> {
    reset_runtime_state(&runtime).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn search_extensions(
    app: AppHandle,
    filter: Option<SearchExtensionsFilter>,
) -> Result<Vec<ExtensionSearchResult>, String> {
    search_extensions_internal(&app, filter.unwrap_or_default()).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn get_extension_readme(app: AppHandle, extension_id: String) -> Result<String, String> {
    get_extension_readme_internal(&app, &extension_id).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn get_extension_load_metrics(app: AppHandle) -> Result<HashMap<String, u128>, String> {
    let runtime = app.state::<ExtensionRuntimeState>();
    let guard = runtime
        .load_metrics
        .lock()
        .map_err(|_| "extension runtime state lock poisoned".to_string())?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn get_extension_changelog(
    app: AppHandle,
    extension_id: String,
) -> Result<Option<String>, String> {
    get_extension_changelog_internal(&app, &extension_id).map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn fetch_marketplace_index(
    url: Option<String>,
) -> Result<Vec<super::remote::MarketplaceListing>, String> {
    super::remote::fetch_marketplace_index_internal(url.as_deref())
        .await
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn install_marketplace_extension(
    app: AppHandle,
    listing: super::remote::MarketplaceListing,
) -> Result<Vec<InstalledExtension>, String> {
    super::remote::install_marketplace_extension_internal(&app, &listing)
        .await
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn uninstall_extension(
    app: AppHandle,
    extension_id: String,
) -> Result<Vec<InstalledExtension>, String> {
    uninstall_extension_internal(&app, &extension_id).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn set_extension_enabled(
    app: AppHandle,
    extension_id: String,
    enabled: bool,
) -> Result<Vec<InstalledExtension>, String> {
    if extension_id == "rift.discord-presence" && !enabled {
        let rpc_runtime = app.state::<DiscordPresenceRuntimeState>();
        rpc_runtime.disconnect();
    }

    set_extension_enabled_internal(&app, &extension_id, enabled).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn set_extension_auto_update(
    app: AppHandle,
    extension_id: String,
    auto_update: bool,
) -> Result<Vec<InstalledExtension>, String> {
    set_extension_auto_update_internal(&app, &extension_id, auto_update)
        .map_err(|error| error.to_string())
}

pub fn list_extensions_internal<R: Runtime, M: Manager<R>>(
    manager: &M,
    runtime: &ExtensionRuntimeState,
) -> Result<Vec<InstalledExtension>, ExtensionError> {
    let dir = extensions_dir(manager)?;
    let mut installed = list_extensions_from_dir(&dir)?;

    let loading = *runtime
        .loading
        .lock()
        .map_err(|_| ExtensionError::ReadFile {
            path: PathBuf::from("extension runtime state"),
            source: std::io::Error::other("extension runtime state lock poisoned"),
        })?;
    let loaded_ids: HashSet<String> = runtime
        .loaded_extensions
        .lock()
        .map_err(|_| ExtensionError::ReadFile {
            path: PathBuf::from("extension runtime state"),
            source: std::io::Error::other("extension runtime state lock poisoned"),
        })?
        .as_ref()
        .map(|extensions| extensions.iter().map(|item| item.id.clone()).collect())
        .unwrap_or_default();
    let metrics = runtime
        .load_metrics
        .lock()
        .map_err(|_| ExtensionError::ReadFile {
            path: PathBuf::from("extension runtime state"),
            source: std::io::Error::other("extension runtime state lock poisoned"),
        })?;

    for builtin in builtin_marketplace(&dir)? {
        if installed.iter().any(|item| item.id == builtin.id) {
            continue;
        }
        installed.push(InstalledExtension {
            id: builtin.id,
            publisher: builtin.publisher,
            verified: builtin.verified,
            name: builtin.name,
            version: builtin.version,
            description: builtin.description,
            kind: builtin.kind,
            entrypoint: builtin.entrypoint,
            capabilities: builtin.capabilities,
            enabled: builtin.enabled,
            auto_update: true,
            status: "not_loaded".into(),
            load_time_ms: None,
            path: String::new(),
            builtin: true,
            themes: builtin.themes,
        });
    }

    for extension in &mut installed {
        extension.load_time_ms = metrics.get(&extension.id).copied();
        extension.status = if loading && extension.enabled {
            "loading".to_owned()
        } else if loaded_ids.contains(&extension.id) {
            "loaded".to_owned()
        } else {
            "not_loaded".to_owned()
        };
    }

    Ok(installed)
}

pub fn set_extension_enabled_internal<R: Runtime, M: Manager<R>>(
    manager: &M,
    extension_id: &str,
    enabled: bool,
) -> Result<Vec<InstalledExtension>, ExtensionError> {
    let target_dir = extensions_dir(manager)?;
    set_extension_enabled_in_dir(&target_dir, extension_id, enabled)
}

pub fn set_extension_auto_update_internal<R: Runtime, M: Manager<R>>(
    manager: &M,
    extension_id: &str,
    auto_update: bool,
) -> Result<Vec<InstalledExtension>, ExtensionError> {
    let target_dir = extensions_dir(manager)?;
    set_extension_auto_update_in_dir(&target_dir, extension_id, auto_update)
}

pub fn uninstall_extension_internal<R: Runtime, M: Manager<R>>(
    manager: &M,
    extension_id: &str,
) -> Result<Vec<InstalledExtension>, ExtensionError> {
    let target_dir = extensions_dir(manager)?;
    uninstall_extension_in_dir(&target_dir, extension_id)
}

pub fn search_extensions_internal<R: Runtime, M: Manager<R>>(
    manager: &M,
    filter: SearchExtensionsFilter,
) -> Result<Vec<ExtensionSearchResult>, ExtensionError> {
    let target_dir = extensions_dir(manager)?;
    let mut results = search_extensions_in_dir(&target_dir, filter)?;
    let runtime = manager.state::<ExtensionRuntimeState>();
    if let Ok(metrics) = runtime.load_metrics.lock() {
        for result in &mut results {
            if result.installed {
                result.load_time_ms = metrics.get(&result.id).copied();
            }
        }
    }
    Ok(results)
}

pub fn get_extension_readme_internal<R: Runtime, M: Manager<R>>(
    manager: &M,
    extension_id: &str,
) -> Result<String, ExtensionError> {
    if let Some(content) = builtin_extension_readme(extension_id)? {
        return Ok(content);
    }

    let target_dir = extensions_dir(manager)?;
    let installed = list_extensions_from_dir(&target_dir)?;
    let extension = installed
        .iter()
        .find(|item| item.id == extension_id)
        .ok_or_else(|| ExtensionError::ExtensionNotInstalled {
            extension_id: extension_id.to_owned(),
        })?;

    let readme_path = PathBuf::from(&extension.path).join("README.md");
    if !readme_path.exists() {
        return Ok(String::new());
    }

    fs::read_to_string(&readme_path).map_err(|source| ExtensionError::ReadFile {
        path: readme_path,
        source,
    })
}

pub fn get_extension_changelog_internal<R: Runtime, M: Manager<R>>(
    manager: &M,
    extension_id: &str,
) -> Result<Option<String>, ExtensionError> {
    let target_dir = extensions_dir(manager)?;
    let installed = list_extensions_from_dir(&target_dir)?;
    let extension = installed
        .iter()
        .find(|item| item.id == extension_id)
        .ok_or_else(|| ExtensionError::ExtensionNotInstalled {
            extension_id: extension_id.to_owned(),
        })?;

    let changelog_path = PathBuf::from(&extension.path).join("CHANGELOG.md");
    if !changelog_path.exists() {
        return Ok(None);
    }

    fs::read_to_string(&changelog_path)
        .map(Some)
        .map_err(|source| ExtensionError::ReadFile {
            path: changelog_path,
            source,
        })
}

pub(crate) fn uninstall_extension_in_dir(
    extensions_dir: &Path,
    extension_id: &str,
) -> Result<Vec<InstalledExtension>, ExtensionError> {
    if is_builtin_extension_id(extension_id) {
        return Err(ExtensionError::BuiltinExtensionCannotBeUninstalled {
            extension_id: extension_id.to_owned(),
        });
    }

    let installed = list_extensions_from_dir(extensions_dir)?;

    let extension = installed
        .iter()
        .find(|item| item.id == extension_id)
        .ok_or_else(|| ExtensionError::ExtensionNotInstalled {
            extension_id: extension_id.to_owned(),
        })?;

    let extension_path = PathBuf::from(&extension.path);
    if extension_path.is_file() {
        // Single-file theme extensions: the extension is one `*.theme.toml`.
        fs::remove_file(&extension_path).map_err(|source| ExtensionError::RemoveExtensionFile {
            path: extension_path.clone(),
            source,
        })?;
    } else if extension_path.exists() {
        fs::remove_dir_all(&extension_path).map_err(|source| {
            ExtensionError::RemoveExtensionDir {
                path: extension_path,
                source,
            }
        })?;
    }

    remove_extension_state_in_dir(extensions_dir, extension_id)?;
    list_extensions_from_dir(extensions_dir)
}

pub(crate) fn search_extensions_in_dir(
    extensions_dir: &Path,
    filter: SearchExtensionsFilter,
) -> Result<Vec<ExtensionSearchResult>, ExtensionError> {
    let filter = normalize_search_filter(filter);
    let installed = list_extensions_from_dir(extensions_dir)?;
    let include_builtin_marketplace = filter.builtin == Some(true);
    let mut results = Vec::new();

    if include_builtin_marketplace {
        let marketplace = builtin_marketplace(extensions_dir)?;
        results.extend(marketplace.into_iter().map(|extension| {
            let kind = extension.kind.clone();
            let capabilities = normalize_extension_capabilities(&kind, &extension.capabilities);
            ExtensionSearchResult {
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
                builtin: extension.builtin,
                installed: extension.installed,
                enabled: Some(extension.enabled),
                path: None,
                load_time_ms: None,
                themes: extension.themes,
            }
        }));
    }

    for extension in installed {
        if results.iter().any(|item| item.id == extension.id) {
            continue;
        }

        let identifier = identifier_from_extension_id(&extension.id);
        let kind = extension.kind.clone();
        let capabilities = normalize_extension_capabilities(&kind, &extension.capabilities);

        results.push(ExtensionSearchResult {
            id: extension.id,
            identifier,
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
            enabled: Some(extension.enabled),
            path: Some(extension.path),
            load_time_ms: None,
            themes: extension.themes,
        });
    }

    let query = filter
        .query
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(|value| value.to_lowercase());

    results.retain(|extension| matches_extension(extension, &filter, query.as_deref()));
    results.sort_by(|left, right| left.name.cmp(&right.name).then(left.id.cmp(&right.id)));

    Ok(results)
}

fn matches_extension(
    extension: &ExtensionSearchResult,
    filter: &SearchExtensionsFilter,
    query: Option<&str>,
) -> bool {
    if let Some(query) = query {
        let description = extension
            .description
            .as_deref()
            .unwrap_or_default()
            .to_lowercase();
        let name = extension.name.to_lowercase();
        let id = extension.id.to_lowercase();
        let identifier = extension.identifier.to_lowercase();

        if !name.contains(query)
            && !id.contains(query)
            && !identifier.contains(query)
            && !description.contains(query)
        {
            return false;
        }
    }

    if let Some(installed) = filter.installed {
        if extension.installed != installed {
            return false;
        }
    }

    if let Some(enabled) = filter.enabled {
        if extension.enabled != Some(enabled) {
            return false;
        }
    }

    if let Some(builtin) = filter.builtin {
        if extension.builtin != builtin {
            return false;
        }
    }

    if let Some(kind) = filter.kind.as_deref() {
        if extension.kind != kind {
            return false;
        }
    }

    if let Some(capability) = filter.capability.as_deref() {
        if !extension
            .capabilities
            .iter()
            .any(|value| value == capability)
        {
            return false;
        }
    }

    if let Some(identifier) = filter.identifier.as_deref() {
        if extension.identifier != identifier {
            return false;
        }
    }

    if let Some(publisher) = filter.publisher.as_deref() {
        if extension.publisher != publisher {
            return false;
        }
    }

    true
}

fn normalize_search_filter(mut filter: SearchExtensionsFilter) -> SearchExtensionsFilter {
    let Some(query) = filter.query.take() else {
        return filter;
    };

    let mut text_terms = Vec::new();

    for term in query.split_whitespace() {
        if !apply_query_token(term, &mut filter) {
            text_terms.push(term);
        }
    }

    filter.query = if text_terms.is_empty() {
        None
    } else {
        Some(text_terms.join(" "))
    };

    filter
}

fn apply_query_token(term: &str, filter: &mut SearchExtensionsFilter) -> bool {
    match term {
        "@installed" => {
            filter.installed = Some(true);
            true
        }
        "@builtin" => {
            filter.builtin = Some(true);
            true
        }
        "@enabled" => {
            filter.enabled = Some(true);
            true
        }
        "@disabled" => {
            filter.enabled = Some(false);
            true
        }
        _ => {
            if let Some(value) = term.strip_prefix("@kind:") {
                if !value.is_empty() {
                    filter.kind = Some(value.to_owned());
                    return true;
                }
            }

            if let Some(value) = term.strip_prefix("@capability:") {
                if !value.is_empty() {
                    filter.capability = Some(value.to_owned());
                    return true;
                }
            }

            if let Some(value) = term.strip_prefix("@identifier:") {
                if !value.is_empty() {
                    filter.identifier = Some(value.to_owned());
                    return true;
                }
            }

            if let Some(value) = term.strip_prefix("@publisher:") {
                if !value.is_empty() {
                    filter.publisher = Some(value.to_owned());
                    return true;
                }
            }

            false
        }
    }
}

#[cfg(test)]
mod tests {
    use crate::error::ExtensionError;
    use crate::extension::{
        builtin_marketplace, get_theme_content_from_dir, list_extensions_from_dir,
        list_themes_from_dir, load_extensions_from_dir, parse_theme_colors,
        resolve_theme_identifier_from_dir, search_extensions_in_dir,
        set_extension_auto_update_in_dir, set_extension_enabled_in_dir, uninstall_extension_in_dir,
        DiscordPresenceRuntimeState, SearchExtensionsFilter,
    };
    use std::{
        fs,
        path::{Path, PathBuf},
        time::{SystemTime, UNIX_EPOCH},
    };

    #[test]
    fn parses_new_button_primary_keys() {
        let colors = parse_theme_colors(
            "[[colors.workbench]]\nbackground = \"#111\"\nforeground = \"#eee\"\n\n[[colors.button]]\nprimaryBackground = \"#0af\"\nprimaryForeground = \"#000\"\nprimaryHoverBackground = \"#19f\"\nprimaryActiveBackground = \"#08d\"\nprimaryBorderColor = \"#0000\"\nsecondaryBackground = \"#222\"\nsecondaryForeground = \"#fff\"\nsecondaryHoverBackground = \"#333\"\nsecondaryActiveBackground = \"#111\"\nsecondaryBorderColor = \"#444\"\noutlineForeground = \"#ddd\"\noutlineHoverBackground = \"#2a2a2a\"\noutlineActiveBackground = \"#1f1f1f\"\noutlineBorderColor = \"#555\"\noutlineHoverBorderColor = \"#666\"\nghostForeground = \"#ccc\"\nghostHoverBackground = \"#2b2b2b\"\nghostActiveBackground = \"#202020\"\n\n[[colors.checkbox]]\nbackground = \"#121212\"\nforeground = \"#f1f1f1\"\ncheckedBackground = \"#12ab89\"\ncheckedForeground = \"#090909\"\nborder = \"#3a3a3a\"\ncheckedBorder = \"#12ab89\"\n\n[[colors.switch]]\nbackground = \"#161616\"\nforeground = \"#f8f8f8\"\nborderColor = \"#404040\"\nthumbBackground = \"#b8b8b8\"\nactiveBackground = \"#12ab89\"\nactiveForeground = \"#090909\"\nactiveBorderColor = \"#12ab89\"\nactiveThumbBackground = \"#ffffff\"\n\n[[colors.radio]]\nbackground = \"#161616\"\nforeground = \"#f8f8f8\"\nborderColor = \"#404040\"\nactiveBackground = \"#12ab89\"\nactiveForeground = \"#090909\"\nactiveBorderColor = \"#12ab89\"\n\n[[colors.input]]\nbackground = \"#161616\"\nforeground = \"#f8f8f8\"\nplaceholder = \"#888\"\nborderColor = \"#404040\"\nfocusBorderColor = \"#12ab89\"\n\n[[colors.selection]]\nbackground = \"#12ab89\"\nforeground = \"#090909\"\nborderColor = \"#12ab89\"\n",
        );

        let button = colors.button.expect("button colors should parse");
        assert_eq!(button.primary_background, "#0af");
        assert_eq!(button.primary_foreground, "#000");
        assert_eq!(button.secondary_background, "#222");
        assert_eq!(button.outline_hover_border_color, "#666");
        assert_eq!(button.ghost_active_background, "#202020");

        let checkbox = colors.checkbox.expect("checkbox colors should parse");
        assert_eq!(checkbox.background, "#121212");
        assert_eq!(checkbox.checked_background, "#12ab89");
        assert_eq!(checkbox.checked_border, "#12ab89");

        let switch = colors.switch.expect("switch colors should parse");
        assert_eq!(switch.background.as_deref(), Some("#161616"));
        assert_eq!(switch.active_background.as_deref(), Some("#12ab89"));
        assert_eq!(switch.active_thumb_background.as_deref(), Some("#ffffff"));

        let radio = colors.radio.expect("radio colors should parse");
        assert_eq!(radio.background, "#161616");
        assert_eq!(radio.active_foreground, "#090909");
        assert_eq!(radio.active_border_color, "#12ab89");

        let input = colors.input.expect("input colors should parse");
        assert_eq!(input.background, "#161616");
        assert_eq!(input.placeholder, "#888");
        assert_eq!(input.focus_border_color, "#12ab89");

        let selection = colors.selection.expect("selection colors should parse");
        assert_eq!(selection.background, "#12ab89");
        assert_eq!(selection.foreground, "#090909");
        assert_eq!(selection.border_color, "#12ab89");
    }

    #[test]
    fn parses_editor_background_and_foreground() {
        let colors = parse_theme_colors(
            "[[colors.editor]]\nbackground = \"#202220\"\nforeground = \"#e4e4e7\"\n",
        );
        let editor = colors.editor.expect("editor colors should parse");
        assert_eq!(editor.background.as_deref(), Some("#202220"));
        assert_eq!(editor.foreground.as_deref(), Some("#e4e4e7"));

        let colors_dotted = parse_theme_colors(
            "[colors]\n\"editor.background\" = \"#202220\"\n\"editor.foreground\" = \"#e4e4e7\"\n",
        );
        let editor_dotted = colors_dotted
            .editor
            .expect("dotted editor colors should parse");
        assert_eq!(editor_dotted.background.as_deref(), Some("#202220"));
        assert_eq!(editor_dotted.foreground.as_deref(), Some("#e4e4e7"));
    }

    #[test]
    fn parses_toaster_variant_colors() {
        let colors = parse_theme_colors(
            "[[colors.toaster]]\nbackground = \"#282a29\"\nforeground = \"#F0F0F0\"\nborder = \"#2e302f\"\n\n[colors.toaster.error]\nbackground = \"#3a0d0d\"\nforeground = \"#fca5a5\"\nborder = \"#7f1d1d\"\n\n[colors.toaster.success]\nbackground = \"#052e16\"\n\n[colors.toaster.default]\nbackground = \"#101214\"\nforeground = \"#e4e4e7\"\n",
        );
        let toaster = colors.toaster.expect("toaster colors should parse");
        assert_eq!(toaster.background.as_deref(), Some("#282a29"));
        assert_eq!(toaster.border.as_deref(), Some("#2e302f"));

        let error = toaster.error.expect("error variant should parse");
        assert_eq!(error.background.as_deref(), Some("#3a0d0d"));
        assert_eq!(error.foreground.as_deref(), Some("#fca5a5"));
        assert_eq!(error.border.as_deref(), Some("#7f1d1d"));

        let success = toaster.success.expect("success variant should parse");
        assert_eq!(success.background.as_deref(), Some("#052e16"));
        assert_eq!(success.foreground, None);

        let default_variant = toaster
            .default_variant
            .expect("default variant should parse");
        assert_eq!(default_variant.background.as_deref(), Some("#101214"));

        assert!(toaster.info.is_none());
        assert!(toaster.warning.is_none());
    }

    fn unique_test_dir() -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("system time should be after unix epoch")
            .as_nanos();

        std::env::temp_dir().join(format!("rift-extensions-test-{nanos}"))
    }

    fn write_extension(dir: &Path, id: &str, theme_name: &str) {
        let extension_dir = dir.join(id);
        let publisher = id.split('.').next().unwrap_or(id);
        fs::create_dir_all(extension_dir.join("themes"))
            .expect("extension themes directory should be created");
        fs::write(
            extension_dir.join("extension.toml"),
            format!(
                "id = \"{id}\"\npublisher = \"{publisher}\"\nverified = false\nname = \"{id}\"\nversion = \"1.0.0\"\nkind = \"theme\"\n[[themes]]\nid = \"{id}.dark\"\nlabel = \"{theme_name}\"\npath = \"themes/dark.json\"\n"
            ),
        )
        .expect("extension manifest should be written");
        fs::write(extension_dir.join("themes/dark.json"), "{}")
            .expect("theme file should be written");
    }

    #[test]
    fn loads_installed_extensions_from_directory() {
        let dir = unique_test_dir();
        fs::create_dir_all(&dir).expect("extensions directory should be created");
        write_extension(&dir, "publisher.theme-one", "Theme One");

        let extensions =
            list_extensions_from_dir(&dir).expect("extensions should load from directory");

        assert_eq!(extensions.len(), 1);
        assert_eq!(extensions[0].id, "publisher.theme-one");
        assert_eq!(extensions[0].publisher, "publisher");
        assert!(!extensions[0].verified);
        assert!(extensions[0].enabled);
        assert_eq!(extensions[0].themes.len(), 1);

        fs::remove_dir_all(&dir).expect("extensions directory should be removed");
    }

    #[test]
    fn applies_enabled_state_from_registry_file() {
        let dir = unique_test_dir();
        fs::create_dir_all(&dir).expect("extensions directory should be created");
        write_extension(&dir, "publisher.theme-one", "Theme One");
        fs::write(
            dir.join("extensions.toml"),
            "[extensions.\"publisher.theme-one\"]\nenabled = false\n",
        )
        .expect("extensions registry should be written");

        let extensions =
            list_extensions_from_dir(&dir).expect("extensions should load from directory");

        assert_eq!(extensions[0].id, "publisher.theme-one");
        assert!(!extensions[0].enabled);

        fs::remove_dir_all(&dir).expect("extensions directory should be removed");
    }

    #[test]
    fn updates_extension_enabled_state() {
        let dir = unique_test_dir();
        fs::create_dir_all(&dir).expect("extensions directory should be created");
        write_extension(&dir, "publisher.theme-one", "Theme One");

        let extensions = set_extension_enabled_in_dir(&dir, "publisher.theme-one", false)
            .expect("enabled state should be updated");

        assert_eq!(extensions.len(), 1);
        assert!(!extensions[0].enabled);
        let registry = fs::read_to_string(dir.join("extensions.toml"))
            .expect("extensions registry should exist after update");
        assert!(registry.contains("enabled = false"));

        fs::remove_dir_all(&dir).expect("extensions directory should be removed");
    }

    #[test]
    fn updates_extension_auto_update_state_without_touching_enabled() {
        let dir = unique_test_dir();
        fs::create_dir_all(&dir).expect("extensions directory should be created");
        write_extension(&dir, "publisher.theme-one", "Theme One");

        set_extension_enabled_in_dir(&dir, "publisher.theme-one", false)
            .expect("enabled state should be updated");
        let extensions = set_extension_auto_update_in_dir(&dir, "publisher.theme-one", false)
            .expect("auto update state should be updated");

        assert_eq!(extensions.len(), 1);
        assert!(!extensions[0].enabled);
        assert!(!extensions[0].auto_update);
        let registry = fs::read_to_string(dir.join("extensions.toml"))
            .expect("extensions registry should exist after update");
        assert!(registry.contains("enabled = false"));
        assert!(registry.contains("auto_update = false"));

        let extensions = set_extension_enabled_in_dir(&dir, "publisher.theme-one", true)
            .expect("enabled state should be updated again");
        assert!(extensions[0].enabled);
        assert!(!extensions[0].auto_update);

        fs::remove_dir_all(&dir).expect("extensions directory should be removed");
    }

    #[test]
    fn loads_builtin_marketplace_entries() {
        let dir = unique_test_dir();
        fs::create_dir_all(&dir).expect("extensions directory should be created");

        let marketplace = builtin_marketplace(&dir).expect("builtin marketplace should load");

        assert!(!marketplace.is_empty());
        assert!(marketplace.iter().all(|item| item.builtin));
        assert!(marketplace.iter().all(|item| item.installed));
        assert!(marketplace.iter().all(|item| item.enabled));
        assert!(marketplace.iter().all(|item| item.publisher == "rift"));
        assert!(marketplace.iter().all(|item| item.verified));
        assert!(marketplace
            .iter()
            .any(|item| item.id == "rift.discord-presence"));
        assert!(marketplace
            .iter()
            .any(|item| item.id == "rift.discord-presence"
                && item.capabilities.contains(&"discordPresence".to_owned())));
        for engine_ext in [
            "rift.engine-azerothcore-335a",
            "rift.engine-trinitycore-335a",
            "rift.engine-skyfire-548",
        ] {
            assert!(
                marketplace
                    .iter()
                    .any(|item| item.id == engine_ext && item.kind == "engine"),
                "missing builtin engine extension {engine_ext}"
            );
            assert!(
                crate::extension::builtin_engine_spec_source(engine_ext)
                    .expect("engine spec lookup should succeed")
                    .is_some(),
                "missing engine spec source for {engine_ext}"
            );
        }

        fs::remove_dir_all(&dir).expect("extensions directory should be removed");
    }

    #[test]
    fn uninstalls_extension_and_cleans_registry() {
        let dir = unique_test_dir();
        fs::create_dir_all(&dir).expect("extensions directory should be created");
        write_extension(&dir, "publisher.theme-one", "Theme One");
        fs::write(
            dir.join("extensions.toml"),
            "[extensions.\"publisher.theme-one\"]\nenabled = false\n",
        )
        .expect("extensions registry should be written");

        let remaining = uninstall_extension_in_dir(&dir, "publisher.theme-one")
            .expect("extension should uninstall");

        assert!(remaining.is_empty());
        assert!(!dir.join("publisher.theme-one").exists());
        assert!(!dir.join("extensions.toml").exists());

        fs::remove_dir_all(&dir).expect("extensions directory should be removed");
    }

    #[test]
    fn returns_error_when_uninstalling_missing_extension() {
        let dir = unique_test_dir();
        fs::create_dir_all(&dir).expect("extensions directory should be created");

        let error = uninstall_extension_in_dir(&dir, "publisher.missing-extension")
            .expect_err("missing extension uninstall should fail");

        assert!(error.to_string().contains("is not installed"));

        fs::remove_dir_all(&dir).expect("extensions directory should be removed");
    }

    #[test]
    fn searches_extensions_by_name_and_filters() {
        let dir = unique_test_dir();
        fs::create_dir_all(&dir).expect("extensions directory should be created");
        write_extension(&dir, "publisher.theme-local", "Local Theme");
        fs::write(
            dir.join("extensions.toml"),
            "[extensions.\"publisher.theme-local\"]\nenabled = false\n",
        )
        .expect("extensions registry should be written");

        let local_results = search_extensions_in_dir(
            &dir,
            SearchExtensionsFilter {
                query: Some("local".into()),
                installed: Some(true),
                enabled: Some(false),
                builtin: Some(false),
                kind: Some("theme".into()),
                capability: None,
                identifier: None,
                publisher: None,
            },
        )
        .expect("extension search should succeed");

        assert_eq!(local_results.len(), 1);
        assert_eq!(local_results[0].id, "publisher.theme-local");
        assert_eq!(local_results[0].publisher, "publisher");
        assert!(!local_results[0].verified);

        let builtin_results = search_extensions_in_dir(
            &dir,
            SearchExtensionsFilter {
                query: Some("discord".into()),
                installed: Some(true),
                enabled: Some(true),
                builtin: Some(true),
                kind: Some("discordPresence".into()),
                capability: None,
                identifier: None,
                publisher: None,
            },
        )
        .expect("builtin extension search should succeed");

        assert_eq!(builtin_results.len(), 1);
        assert_eq!(builtin_results[0].id, "rift.discord-presence");
        assert_eq!(builtin_results[0].publisher, "rift");
        assert!(builtin_results[0].verified);

        fs::remove_dir_all(&dir).expect("extensions directory should be removed");
    }

    #[test]
    fn searches_extensions_with_query_tokens() {
        let dir = unique_test_dir();
        fs::create_dir_all(&dir).expect("extensions directory should be created");
        write_extension(&dir, "publisher.theme-local", "Local Theme");
        fs::write(
            dir.join("extensions.toml"),
            "[extensions.\"publisher.theme-local\"]\nenabled = false\n",
        )
        .expect("extensions registry should be written");

        let local_results = search_extensions_in_dir(
            &dir,
            SearchExtensionsFilter {
                query: Some("@installed @disabled @identifier:publisher local".into()),
                ..Default::default()
            },
        )
        .expect("query token search should succeed");

        assert_eq!(local_results.len(), 1);
        assert_eq!(local_results[0].id, "publisher.theme-local");
        assert_eq!(local_results[0].identifier, "publisher");
        assert_eq!(local_results[0].publisher, "publisher");

        let publisher_results = search_extensions_in_dir(
            &dir,
            SearchExtensionsFilter {
                query: Some("@installed @publisher:publisher local".into()),
                ..Default::default()
            },
        )
        .expect("publisher query token search should succeed");

        assert_eq!(publisher_results.len(), 1);
        assert_eq!(publisher_results[0].publisher, "publisher");

        let builtin_results = search_extensions_in_dir(
            &dir,
            SearchExtensionsFilter {
                query: Some(
                    "@builtin @enabled @kind:discordPresence @identifier:rift discord".into(),
                ),
                ..Default::default()
            },
        )
        .expect("builtin query token search should succeed");

        assert_eq!(builtin_results.len(), 1);
        assert_eq!(builtin_results[0].id, "rift.discord-presence");
        assert_eq!(builtin_results[0].identifier, "rift");
        assert_eq!(builtin_results[0].publisher, "rift");
        assert!(builtin_results[0].verified);

        let discord_results = search_extensions_in_dir(
            &dir,
            SearchExtensionsFilter {
                query: Some(
                    "@builtin @enabled @kind:discordPresence @capability:discordPresence".into(),
                ),
                ..Default::default()
            },
        )
        .expect("builtin Discord presence search should succeed");

        assert_eq!(discord_results.len(), 1);
        assert_eq!(discord_results[0].id, "rift.discord-presence");
        assert_eq!(discord_results[0].kind, "discordPresence");
        assert!(discord_results[0]
            .capabilities
            .contains(&"discordPresence".to_owned()));

        fs::remove_dir_all(&dir).expect("extensions directory should be removed");
    }

    #[test]
    fn refuses_to_uninstall_builtin_extension() {
        let dir = unique_test_dir();
        fs::create_dir_all(&dir).expect("extensions directory should be created");

        let error = uninstall_extension_in_dir(&dir, "rift.discord-presence")
            .expect_err("builtin extension uninstall should fail");

        assert!(error.to_string().contains("cannot be uninstalled"));

        fs::remove_dir_all(&dir).expect("extensions directory should be removed");
    }

    #[test]
    fn returns_only_installed_extensions_without_query() {
        let dir = unique_test_dir();
        fs::create_dir_all(&dir).expect("extensions directory should be created");
        write_extension(&dir, "publisher.theme-local", "Local Theme");

        let results = search_extensions_in_dir(&dir, SearchExtensionsFilter::default())
            .expect("default search should succeed");

        assert_eq!(results.len(), 1);
        assert!(results.iter().all(|item| item.installed));
        assert!(results.iter().all(|item| item.path.is_some()));
        assert!(!results
            .iter()
            .any(|item| item.id == "rift.discord-presence"));

        fs::remove_dir_all(&dir).expect("extensions directory should be removed");
    }

    #[test]
    fn returns_marketplace_and_installed_extensions_with_query() {
        let dir = unique_test_dir();
        fs::create_dir_all(&dir).expect("extensions directory should be created");

        let results = search_extensions_in_dir(
            &dir,
            SearchExtensionsFilter {
                query: Some("@builtin discord".into()),
                ..Default::default()
            },
        )
        .expect("search with query should succeed");

        assert!(results
            .iter()
            .any(|item| item.id == "rift.discord-presence" && item.installed));

        fs::remove_dir_all(&dir).expect("extensions directory should be removed");
    }

    #[test]
    fn does_not_include_builtin_extensions_without_builtin_filter() {
        let dir = unique_test_dir();
        fs::create_dir_all(&dir).expect("extensions directory should be created");

        let results = search_extensions_in_dir(
            &dir,
            SearchExtensionsFilter {
                query: Some("discord".into()),
                ..Default::default()
            },
        )
        .expect("search without builtin filter should succeed");

        assert!(!results
            .iter()
            .any(|item| item.id == "rift.discord-presence"));

        fs::remove_dir_all(&dir).expect("extensions directory should be removed");
    }

    #[test]
    fn lists_themes_and_marks_selected_theme() {
        let dir = unique_test_dir();
        fs::create_dir_all(&dir).expect("extensions directory should be created");
        write_extension(&dir, "publisher.theme-local", "Local Theme");
        write_extension(&dir, "publisher.theme-other", "Other Theme");

        let themes = list_themes_from_dir(&dir, "publisher.theme-local.dark")
            .expect("themes should load from runtime extensions");

        assert_eq!(themes.len(), 6);

        assert!(themes
            .iter()
            .any(|theme| theme.identifier == "light" && theme.label == "Light Theme"));
        assert!(themes
            .iter()
            .any(|theme| theme.label == "Local Theme" && theme.selected));
        assert!(themes
            .iter()
            .any(|theme| theme.label == "Other Theme" && !theme.selected));

        fs::remove_dir_all(&dir).expect("extensions directory should be removed");
    }

    #[test]
    fn resolves_theme_by_id_only() {
        let dir = unique_test_dir();
        fs::create_dir_all(&dir).expect("extensions directory should be created");
        write_extension(&dir, "publisher.theme-local", "Local Theme");

        let by_id = resolve_theme_identifier_from_dir(&dir, "publisher.theme-local.dark")
            .expect("theme id should resolve");
        let by_label = resolve_theme_identifier_from_dir(&dir, "Local Theme")
            .expect_err("theme label should not resolve");

        assert_eq!(by_id, "publisher.theme-local.dark");
        assert!(by_label.to_string().contains("was not found"));

        fs::remove_dir_all(&dir).expect("extensions directory should be removed");
    }

    #[test]
    fn loads_enabled_installed_extensions_and_builtin_extensions() {
        let dir = unique_test_dir();
        fs::create_dir_all(&dir).expect("extensions directory should be created");
        write_extension(&dir, "publisher.theme-local", "Local Theme");

        let loaded = load_extensions_from_dir(&dir)
            .expect("enabled installed and builtin extensions should load");

        assert!(loaded
            .iter()
            .any(|extension| extension.id == "publisher.theme-local" && extension.enabled));
        assert!(loaded
            .iter()
            .any(|extension| extension.id == "rift.discord-presence"
                && extension.builtin
                && extension.installed
                && extension.publisher == "rift"
                && extension.verified));

        fs::remove_dir_all(&dir).expect("extensions directory should be removed");
    }

    #[test]
    fn skips_disabled_extensions_when_loading_runtime_extensions() {
        let dir = unique_test_dir();
        fs::create_dir_all(&dir).expect("extensions directory should be created");
        write_extension(&dir, "publisher.theme-local", "Local Theme");
        set_extension_enabled_in_dir(&dir, "publisher.theme-local", false)
            .expect("local extension should be disabled");
        set_extension_enabled_in_dir(&dir, "rift.discord-presence", false)
            .expect("builtin extension should be disabled");

        let loaded = load_extensions_from_dir(&dir)
            .expect("disabled extensions should be skipped while loading");

        assert!(!loaded
            .iter()
            .any(|extension| extension.id == "publisher.theme-local"));
        assert!(!loaded
            .iter()
            .any(|extension| extension.id == "rift.discord-presence"));

        fs::remove_dir_all(&dir).expect("extensions directory should be removed");
    }

    #[test]
    fn returns_error_for_duplicate_theme_identifier() {
        let dir = unique_test_dir();
        fs::create_dir_all(&dir).expect("extensions directory should be created");

        let first = dir.join("publisher.theme-one");
        fs::create_dir_all(first.join("themes"))
            .expect("first extension directory should be created");
        fs::write(
            first.join("extension.toml"),
            "id = \"publisher.theme-one\"\npublisher = \"publisher\"\nverified = false\nname = \"Theme One\"\nversion = \"1.0.0\"\nkind = \"theme\"\n[[themes]]\nid = \"duplicate\"\nlabel = \"Duplicate One\"\npath = \"themes/one.json\"\n",
        )
        .expect("first extension manifest should be written");
        fs::write(first.join("themes/one.json"), "{}").expect("first theme file should be written");

        let second = dir.join("publisher.theme-two");
        fs::create_dir_all(second.join("themes"))
            .expect("second extension directory should be created");
        fs::write(
            second.join("extension.toml"),
            "id = \"publisher.theme-two\"\npublisher = \"publisher\"\nverified = false\nname = \"Theme Two\"\nversion = \"1.0.0\"\nkind = \"theme\"\n[[themes]]\nid = \"duplicate\"\nlabel = \"Duplicate Two\"\npath = \"themes/two.json\"\n",
        )
        .expect("second extension manifest should be written");
        fs::write(second.join("themes/two.json"), "{}")
            .expect("second theme file should be written");

        let error =
            list_themes_from_dir(&dir, "duplicate").expect_err("duplicate identifiers should fail");

        assert!(error.to_string().contains("is duplicated"));

        fs::remove_dir_all(&dir).expect("extensions directory should be removed");
    }

    #[test]
    fn rejects_theme_paths_outside_extension_directory() {
        let dir = unique_test_dir();
        fs::create_dir_all(&dir).expect("extensions directory should be created");
        let extension_dir = dir.join("publisher.unsafe-theme");
        fs::create_dir_all(extension_dir.join("themes"))
            .expect("extension directory should be created");
        fs::write(
            extension_dir.join("extension.toml"),
            "id = \"publisher.unsafe-theme\"\npublisher = \"publisher\"\nverified = false\nname = \"Unsafe Theme\"\nversion = \"1.0.0\"\nkind = \"theme\"\n[[themes]]\nid = \"unsafe\"\nlabel = \"Unsafe\"\npath = \"../outside.toml\"\n",
        )
        .expect("extension manifest should be written");

        let error =
            list_extensions_from_dir(&dir).expect_err("unsafe theme path should be rejected");

        assert!(error.to_string().contains("must stay inside"));

        fs::remove_dir_all(&dir).expect("extensions directory should be removed");
    }

    #[test]
    fn supports_vscode_contributes_themes_and_get_theme_content() {
        let dir = unique_test_dir();
        fs::create_dir_all(&dir).expect("extensions directory should be created");
        let extension_dir = dir.join("dracula.dracula-theme");
        fs::create_dir_all(extension_dir.join("themes"))
            .expect("extension directory should be created");

        fs::write(
            extension_dir.join("extension.toml"),
            r#"
name = "dracula-theme"
displayName = "Dracula Official"
publisher = "dracula"
version = "1.0.0"

[contributes]
[[contributes.themes]]
label = "Dracula"
uiTheme = "vs-dark"
path = "themes/dracula.toml"
"#,
        )
        .expect("extension manifest should be written");

        let theme_toml = r##"
[colors.workbench]
background = "#282a36"
foreground = "#f8f8f2"
"##;
        fs::write(extension_dir.join("themes/dracula.toml"), theme_toml)
            .expect("theme file should be written");

        let extensions = list_extensions_from_dir(&dir).expect("extensions should be discovered");
        assert_eq!(extensions.len(), 1);
        let ext = &extensions[0];
        assert_eq!(ext.id, "dracula.dracula-theme");
        assert_eq!(ext.publisher, "dracula");
        assert_eq!(ext.name, "dracula-theme");
        assert_eq!(ext.kind, "theme");
        assert_eq!(ext.themes.len(), 1);
        assert_eq!(ext.themes[0].identifier, "dracula");
        assert_eq!(ext.themes[0].label, "Dracula");

        let content =
            get_theme_content_from_dir(&dir, "dracula").expect("should retrieve raw theme content");
        assert!(content.contains("#282a36"));

        fs::remove_dir_all(&dir).expect("extensions directory should be removed");
    }

    #[test]
    fn rejects_theme_from_disabled_extension() {
        let dir = unique_test_dir();
        fs::create_dir_all(&dir).expect("extensions directory should be created");

        // Disable builtin midnight theme extension
        set_extension_enabled_in_dir(&dir, "rift.theme-midnight", false)
            .expect("extension should be disabled");

        let resolve_err = resolve_theme_identifier_from_dir(&dir, "midnight")
            .expect_err("should reject resolving theme from disabled extension");
        assert!(matches!(
            resolve_err,
            ExtensionError::ThemeExtensionDisabled { .. }
        ));

        let content_err = get_theme_content_from_dir(&dir, "midnight")
            .expect_err("should reject theme content from disabled extension");
        assert!(matches!(
            content_err,
            ExtensionError::ThemeExtensionDisabled { .. }
        ));

        fs::remove_dir_all(&dir).expect("extensions directory should be removed");
    }

    #[test]
    fn discord_presence_runtime_state_disconnect() {
        let state = DiscordPresenceRuntimeState::default();
        // Should safely disconnect when no client is present without panicking
        state.disconnect();
        let client = state.client.lock().unwrap();
        assert!(client.is_none());
    }
}
