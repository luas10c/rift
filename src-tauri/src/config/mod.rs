mod parser;
mod patch;

use std::{path::PathBuf, sync::Mutex};

use crate::error::ConfigError;
use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;
use tauri::{AppHandle, Manager, Runtime, State};

const APP_CONFIG_FILE: &str = "config.toml";

pub use parser::{load_from_path, load_or_recover_from_path};
pub use patch::{patch_from_path, write_to_path};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct AppConfig {
    pub language: String,
    pub theme: String,
    pub editor: EditorConfig,
    pub update: UpdateConfig,
    pub discord: DiscordConfig,
    pub connections: ConnectionsConfig,
    pub appearance: AppearanceConfig,
    pub history: HistoryConfig,
    pub extensions: ExtensionsConfig,
    pub explorer: ExplorerConfig,
    pub ai: AiConfig,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum AiProviderKind {
    #[default]
    CodexCli,
    ClaudeCli,
    GeminiCli,
    AntigravityCli,
    CustomCli,
    #[serde(rename = "openai-api")]
    OpenAiApi,
    AnthropicApi,
    GeminiApi,
    #[serde(rename = "openai-compatible-api")]
    OpenAiCompatibleApi,
}

impl AiProviderKind {
    pub fn from_str_opt(value: &str) -> Option<Self> {
        match value.trim().to_ascii_lowercase().as_str() {
            "codex-cli" => Some(Self::CodexCli),
            "claude-cli" => Some(Self::ClaudeCli),
            "gemini-cli" => Some(Self::GeminiCli),
            "antigravity-cli" => Some(Self::AntigravityCli),
            "custom-cli" => Some(Self::CustomCli),
            "open-ai-api" | "openai-api" => Some(Self::OpenAiApi),
            "anthropic-api" => Some(Self::AnthropicApi),
            "gemini-api" => Some(Self::GeminiApi),
            "open-ai-compatible-api" | "openai-compatible-api" => Some(Self::OpenAiCompatibleApi),
            _ => None,
        }
    }

    pub fn is_cli(&self) -> bool {
        matches!(
            self,
            Self::CodexCli
                | Self::ClaudeCli
                | Self::GeminiCli
                | Self::AntigravityCli
                | Self::CustomCli
        )
    }
}

#[derive(Debug, Default, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(default, rename_all = "camelCase")]
pub struct AiProviderProfile {
    pub id: String,
    pub name: String,
    pub kind: AiProviderKind,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub model: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub binary_path: Option<String>,
    #[serde(default)]
    pub extra_args: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub base_url: Option<String>,
    #[serde(default)]
    pub has_api_key: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(default, rename_all = "camelCase")]
pub struct AiConfig {
    pub enabled: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub active_provider_id: Option<String>,
    #[serde(default)]
    pub providers: Vec<AiProviderProfile>,
    pub timeout_seconds: u64,
}

impl Default for AiConfig {
    fn default() -> Self {
        Self {
            enabled: true,
            active_provider_id: None,
            providers: Vec::new(),
            timeout_seconds: 120,
        }
    }
}

#[derive(Debug, Default, Clone, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct ExplorerConfig {
    pub recents: Vec<ExplorerRecentEntry>,
}

#[derive(Debug, Default, Clone, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct ExplorerRecentEntry {
    pub connection_name: String,
    pub entity_type: String,
    pub entity_id: String,
    pub title: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub display_id: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub quality: Option<String>,
    pub opened_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct ExtensionsConfig {
    pub view: String,
    pub sort: String,
    pub sort_dir: String,
    pub auto_update_all_disabled: bool,
}

impl Default for ExtensionsConfig {
    fn default() -> Self {
        Self {
            view: "list".into(),
            sort: "name".into(),
            sort_dir: "asc".into(),
            auto_update_all_disabled: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct HistoryConfig {
    pub enabled: bool,
    pub max_records: u32,
    pub max_age_days: u32,
    pub mask_sensitive: bool,
    pub max_sql_bytes: u32,
    pub record_read_queries: bool,
}

impl Default for HistoryConfig {
    fn default() -> Self {
        Self {
            enabled: true,
            max_records: 10_000,
            max_age_days: 90,
            mask_sensitive: true,
            max_sql_bytes: 102_400,
            record_read_queries: false,
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
pub struct ConfigPatch {
    pub key: String,
    pub value: JsonValue,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct EditorConfig {
    pub cursor_smooth_caret_animation: String,
    pub cursor_blinking: String,
    pub font_family: String,
    pub line_height: f64,
    pub render_line_highlight: String,
    pub smooth_scrolling: bool,
    pub tab_size: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct UpdateConfig {
    pub mode: String,
    pub show_release_notes: bool,
    pub auto_download: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_checked_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub postponed_version: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub postponed_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct DiscordConfig {
    pub enabled: bool,
    pub reconnect_enabled: bool,
    pub retry_delays_ms: Vec<u64>,
    pub ping_interval_seconds: u64,
    pub activity_detail: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct ConnectionsConfig {
    pub auto_connect: bool,
    pub auto_connect_name: String,
    pub last_connection_id: String,
    pub launcher_sort_key: String,
    pub launcher_filter_tab: String,
}

impl Default for ConnectionsConfig {
    fn default() -> Self {
        Self {
            auto_connect: false,
            auto_connect_name: String::new(),
            last_connection_id: String::new(),
            launcher_sort_key: "name".into(),
            launcher_filter_tab: "all".into(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct AppearanceConfig {
    /// UI font scale as a fraction (0.9, 1.0, 1.1 or 1.25), applied as `zoom` on `html`.
    pub ui_font_scale: f64,
    /// Monospace font scale as a fraction (0.9, 1.0, 1.1 or 1.25), applied on code surfaces.
    pub mono_font_scale: f64,
    /// Scrollbar visibility mode: "auto" | "scroll" | "always".
    pub scrollbar_display: String,
    /// Global icon source id: "wowhead" | "warcraft_wiki".
    pub icon_source: String,
}

impl Default for AppearanceConfig {
    fn default() -> Self {
        Self {
            ui_font_scale: 1.0,
            mono_font_scale: 1.0,
            scrollbar_display: "auto".into(),
            icon_source: "wowhead".into(),
        }
    }
}

impl Default for DiscordConfig {
    fn default() -> Self {
        Self {
            enabled: true,
            reconnect_enabled: true,
            retry_delays_ms: vec![2000, 5000, 10000, 30000],
            ping_interval_seconds: 30,
            activity_detail: "basic".into(),
        }
    }
}

impl Default for EditorConfig {
    fn default() -> Self {
        Self {
            cursor_smooth_caret_animation: "on".into(),
            cursor_blinking: "smooth".into(),
            font_family:
                r#"ui-monospace, "SFMono-Regular", Consolas, "Liberation Mono", monospace"#.into(),
            line_height: 1.8,
            render_line_highlight: "gutter".into(),
            smooth_scrolling: true,
            tab_size: 2,
        }
    }
}

impl Default for UpdateConfig {
    fn default() -> Self {
        Self {
            mode: "default".into(),
            show_release_notes: true,
            auto_download: true,
            last_checked_at: None,
            postponed_version: None,
            postponed_at: None,
        }
    }
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            language: "en-US".into(),
            theme: "system".into(),
            editor: EditorConfig::default(),
            update: UpdateConfig::default(),
            discord: DiscordConfig::default(),
            connections: ConnectionsConfig::default(),
            appearance: AppearanceConfig::default(),
            history: HistoryConfig::default(),
            extensions: ExtensionsConfig::default(),
            explorer: ExplorerConfig::default(),
            ai: AiConfig::default(),
        }
    }
}

pub struct AppConfigState(pub Mutex<AppConfig>);

#[tauri::command]
pub fn load_config(
    _app: AppHandle,
    config: State<'_, AppConfigState>,
) -> Result<AppConfig, String> {
    // The state was already loaded from disk during setup (and kept in sync
    // by every patch command), so never re-read the file here.
    let state = config
        .0
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    Ok(state.clone())
}

#[tauri::command]
pub fn patch_config(
    app: AppHandle,
    config: State<'_, AppConfigState>,
    patches: Vec<ConfigPatch>,
) -> Result<AppConfig, String> {
    let config_path = config_path(&app).map_err(|error| error.to_string())?;
    let mut state = config
        .0
        .lock()
        .map_err(|_| "config state lock poisoned".to_owned())?;
    let updated = patch_from_path(&config_path, &patches).map_err(|error| error.to_string())?;
    *state = updated.clone();

    Ok(updated)
}

#[tauri::command]
pub fn set_config_value(
    app: AppHandle,
    config: State<'_, AppConfigState>,
    key: String,
    value: serde_json::Value,
) -> Result<AppConfig, String> {
    patch_config(app, config, vec![ConfigPatch { key, value }])
}

#[cfg(test)]
pub fn mutate_config_at_path<F>(
    path: &std::path::Path,
    mutator: F,
) -> Result<AppConfig, ConfigError>
where
    F: FnOnce(&mut AppConfig),
{
    let mut current = load_from_path(path).unwrap_or_default();
    mutator(&mut current);
    write_to_path(path, &current)?;
    Ok(current)
}

pub fn mutate_app_config<F>(app: &AppHandle, mutator: F) -> Result<AppConfig, String>
where
    F: FnOnce(&mut AppConfig),
{
    let config_path = config_path(app).map_err(|error| error.to_string())?;
    let state = app.state::<AppConfigState>();
    let mut guard = state
        .0
        .lock()
        .map_err(|_| "config state lock poisoned".to_owned())?;
    let mut next = guard.clone();
    mutator(&mut next);
    write_to_path(&config_path, &next).map_err(|error| error.to_string())?;
    *guard = next.clone();
    Ok(next)
}

pub fn config_path<R: Runtime, M: Manager<R>>(manager: &M) -> Result<PathBuf, ConfigError> {
    manager
        .path()
        .app_config_dir()
        .map(|dir| dir.join(APP_CONFIG_FILE))
        .map_err(|source| ConfigError::ResolveConfigDir { source })
}

#[cfg(test)]
mod tests {
    use super::{load_from_path, patch_from_path, AppConfig, ConfigPatch};
    use serde_json::json;
    #[cfg(unix)]
    use std::os::unix::fs::PermissionsExt;
    use std::{
        fs,
        path::PathBuf,
        time::{SystemTime, UNIX_EPOCH},
    };

    fn unique_test_dir() -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("system time should be after unix epoch")
            .as_nanos();

        std::env::temp_dir().join(format!("rift-config-test-{nanos}"))
    }

    #[test]
    fn returns_defaults_when_file_does_not_exist() {
        let path = unique_test_dir().join("config.toml");

        let config = load_from_path(&path).expect("missing config file should use defaults");

        assert_eq!(config.language, "en-US");
        assert_eq!(config.theme, "system");
        assert!(!config.connections.auto_connect);
        assert_eq!(config.appearance.ui_font_scale, 1.0);
        assert_eq!(config.appearance.mono_font_scale, 1.0);
        assert_eq!(config.appearance.scrollbar_display, "auto");
        assert_eq!(config.connections.auto_connect_name, "");
        assert_eq!(config.editor.cursor_smooth_caret_animation, "on");
        assert_eq!(config.editor.cursor_blinking, "smooth");
        assert_eq!(
            config.editor.font_family,
            AppConfig::default().editor.font_family
        );
        assert_eq!(config.editor.line_height, 1.8);
        assert_eq!(config.editor.render_line_highlight, "gutter");
        assert!(config.editor.smooth_scrolling);
        assert_eq!(config.editor.tab_size, 2);
        assert_eq!(config.update.mode, "default");
        assert!(config.update.show_release_notes);
        assert!(config.update.auto_download);
    }

    #[test]
    fn keeps_defaults_for_missing_keys() {
        let dir = unique_test_dir();
        let path = dir.join("config.toml");
        fs::create_dir_all(&dir).expect("test config directory should be created");
        fs::write(
            &path,
            "theme = \"dark\"\n[connections]\nautoConnect = true\nautoConnectName = \"AzerothCore Local\"\n[editor]\ncursorSmoothCaretAnimation = \"explicit\"\ncursorBlinking = \"phase\"\nlineHeight = 2.2\nrenderLineHighlight = \"line\"\nsmoothScrolling = false\ntabSize = 4\n[update]\nmode = \"manual\"\n",
        )
        .expect("test config file should be written");

        let config = load_from_path(&path).expect("partial config should deserialize");

        assert_eq!(config.language, AppConfig::default().language);
        assert_eq!(config.theme, "dark");
        assert!(config.connections.auto_connect);
        assert_eq!(config.connections.auto_connect_name, "AzerothCore Local");
        assert_eq!(config.editor.cursor_smooth_caret_animation, "explicit");
        assert_eq!(config.editor.cursor_blinking, "phase");
        assert_eq!(
            config.editor.font_family,
            AppConfig::default().editor.font_family
        );
        assert_eq!(config.editor.line_height, 2.2);
        assert_eq!(config.editor.render_line_highlight, "line");
        assert!(!config.editor.smooth_scrolling);
        assert_eq!(config.editor.tab_size, 4);
        assert_eq!(config.update.mode, "manual");
        assert!(config.update.show_release_notes);
        assert_eq!(config.appearance.ui_font_scale, 1.0);
        assert_eq!(config.appearance.mono_font_scale, 1.0);
        assert_eq!(config.appearance.scrollbar_display, "auto");

        fs::remove_dir_all(&dir).expect("test config directory should be removed");
    }

    #[test]
    fn keeps_defaults_for_invalid_values() {
        let dir = unique_test_dir();
        let path = dir.join("config.toml");
        fs::create_dir_all(&dir).expect("test config directory should be created");
        fs::write(
            &path,
            "language = 10\ntheme = \"dark\"\n[connections]\nautoConnect = \"yes\"\nautoConnectName = 99\n[editor]\ncursorSmoothCaretAnimation = \"fast\"\ncursorBlinking = 99\nfontFamily = 99\nlineHeight = 0\nrenderLineHighlight = \"column\"\nsmoothScrolling = \"yes\"\ntabSize = 0\n[update]\nmode = \"weekly\"\nshowReleaseNotes = \"yes\"\n[appearance]\nuiFontScale = \"huge\"\nmonoFontScale = 99\n",
        )
        .expect("test config file should be written");

        let config = load_from_path(&path).expect("invalid field values should use defaults");

        assert_eq!(config.language, "en-US");
        assert_eq!(config.theme, "dark");
        assert!(!config.connections.auto_connect);
        assert_eq!(config.connections.auto_connect_name, "");
        assert_eq!(config.editor.cursor_smooth_caret_animation, "on");
        assert_eq!(config.editor.cursor_blinking, "smooth");
        assert_eq!(
            config.editor.font_family,
            AppConfig::default().editor.font_family
        );
        assert_eq!(config.editor.line_height, 1.8);
        assert_eq!(config.editor.render_line_highlight, "gutter");
        assert!(config.editor.smooth_scrolling);
        assert_eq!(config.editor.tab_size, 2);
        assert_eq!(config.update.mode, "default");
        assert!(config.update.show_release_notes);
        assert!(config.update.auto_download);
        assert_eq!(config.appearance.ui_font_scale, 1.0);
        assert_eq!(config.appearance.mono_font_scale, 1.0);
        assert_eq!(config.appearance.scrollbar_display, "auto");

        fs::remove_dir_all(&dir).expect("test config directory should be removed");
    }

    #[test]
    fn patches_appearance_font_scale_keys() {
        let dir = unique_test_dir();
        let path = dir.join("config.toml");

        let config = patch_from_path(
            &path,
            &[
                ConfigPatch {
                    key: "appearance.uiFontScale".into(),
                    value: json!(1.25),
                },
                ConfigPatch {
                    key: "appearance.monoFontScale".into(),
                    value: json!(0.9),
                },
            ],
        )
        .expect("appearance patches should be written");

        assert_eq!(config.appearance.ui_font_scale, 1.25);
        assert_eq!(config.appearance.mono_font_scale, 0.9);

        let persisted = load_from_path(&path).expect("patched config should load");
        assert_eq!(persisted.appearance.ui_font_scale, 1.25);
        assert_eq!(persisted.appearance.mono_font_scale, 0.9);

        fs::remove_dir_all(&dir).expect("test config directory should be removed");
    }

    #[test]
    fn rejects_unknown_font_scale_values() {
        let dir = unique_test_dir();
        let path = dir.join("config.toml");
        fs::create_dir_all(&dir).expect("test config directory should be created");
        fs::write(
            &path,
            "[appearance]\nuiFontScale = 1.33\nmonoFontScale = 0.5\n",
        )
        .expect("test config file should be written");

        let config =
            load_from_path(&path).expect("unknown font scales should fall back to defaults");

        assert_eq!(config.appearance.ui_font_scale, 1.0);
        assert_eq!(config.appearance.mono_font_scale, 1.0);
        assert_eq!(config.appearance.scrollbar_display, "auto");

        fs::remove_dir_all(&dir).expect("test config directory should be removed");
    }

    #[test]
    fn accepts_integer_editor_line_height() {
        let dir = unique_test_dir();
        let path = dir.join("config.toml");
        fs::create_dir_all(&dir).expect("test config directory should be created");
        fs::write(&path, "[editor]\nlineHeight = 1\n").expect("test config file should be written");

        let config = load_from_path(&path).expect("integer line height should deserialize");

        assert_eq!(config.editor.line_height, 1.0);

        fs::remove_dir_all(&dir).expect("test config directory should be removed");
    }

    #[test]
    fn ignores_legacy_window_section_theme() {
        let dir = unique_test_dir();
        let path = dir.join("config.toml");
        fs::create_dir_all(&dir).expect("test config directory should be created");
        fs::write(&path, "[window]\ntheme = \"minimal\"\n")
            .expect("test config file should be written");

        let config = load_from_path(&path).expect("legacy window section should be ignored");

        assert_eq!(config.theme, AppConfig::default().theme);

        fs::remove_dir_all(&dir).expect("test config directory should be removed");
    }

    #[test]
    fn patches_single_config_key() {
        let dir = unique_test_dir();
        let path = dir.join("config.toml");

        let config = patch_from_path(
            &path,
            &[ConfigPatch {
                key: "theme".into(),
                value: json!("dark"),
            }],
        )
        .expect("single config patch should be written");

        assert_eq!(config.theme, "dark");
        assert_eq!(
            load_from_path(&path)
                .expect("patched config should load")
                .theme,
            "dark"
        );

        fs::remove_dir_all(&dir).expect("test config directory should be removed");
    }

    #[test]
    fn patches_multiple_config_keys() {
        let dir = unique_test_dir();
        let path = dir.join("config.toml");
        fs::create_dir_all(&dir).expect("test config directory should be created");
        fs::write(&path, "theme = \"system\"\n").expect("test config file should be written");

        let config = patch_from_path(
            &path,
            &[
                ConfigPatch {
                    key: "editor.tabSize".into(),
                    value: json!(4),
                },
                ConfigPatch {
                    key: "update.mode".into(),
                    value: json!("manual"),
                },
            ],
        )
        .expect("multiple config patches should be written");

        assert_eq!(config.editor.tab_size, 4);
        assert_eq!(config.update.mode, "manual");
        assert_eq!(config.theme, "system");

        let persisted = load_from_path(&path).expect("patched config should load");
        assert_eq!(persisted.editor.tab_size, 4);
        assert_eq!(persisted.update.mode, "manual");
        assert_eq!(persisted.theme, "system");

        fs::remove_dir_all(&dir).expect("test config directory should be removed");
    }

    #[test]
    #[cfg(unix)]
    fn patches_config_when_target_file_is_read_only() {
        let dir = unique_test_dir();
        let path = dir.join("config.toml");
        fs::create_dir_all(&dir).expect("test config directory should be created");
        fs::write(&path, "theme = \"minimal\"\n").expect("test config file should be written");

        let mut permissions = fs::metadata(&path)
            .expect("test config metadata should exist")
            .permissions();
        permissions.set_mode(0o444);
        fs::set_permissions(&path, permissions).expect("test config file should be set read-only");

        let updated = patch_from_path(
            &path,
            &[ConfigPatch {
                key: "theme".into(),
                value: json!("midnight"),
            }],
        )
        .expect("patching should replace read-only file atomically");

        assert_eq!(updated.theme, "midnight");
        let persisted = load_from_path(&path).expect("updated config should be readable");
        assert_eq!(persisted.theme, "midnight");

        fs::remove_dir_all(&dir).expect("test config directory should be removed");
    }

    #[test]
    fn patches_connections_auto_connect_keys() {
        let dir = unique_test_dir();
        let path = dir.join("config.toml");

        let config = patch_from_path(
            &path,
            &[
                ConfigPatch {
                    key: "connections.autoConnect".into(),
                    value: json!(true),
                },
                ConfigPatch {
                    key: "connections.autoConnectName".into(),
                    value: json!("AzerothCore Local"),
                },
                ConfigPatch {
                    key: "connections.lastConnectionId".into(),
                    value: json!("AzerothCore Local"),
                },
                ConfigPatch {
                    key: "connections.launcherSortKey".into(),
                    value: json!("host"),
                },
                ConfigPatch {
                    key: "connections.launcherFilterTab".into(),
                    value: json!("ssh"),
                },
            ],
        )
        .expect("connections patches should be written");

        assert!(config.connections.auto_connect);
        assert_eq!(config.connections.auto_connect_name, "AzerothCore Local");
        assert_eq!(config.connections.last_connection_id, "AzerothCore Local");
        assert_eq!(config.connections.launcher_sort_key, "host");
        assert_eq!(config.connections.launcher_filter_tab, "ssh");

        let persisted = load_from_path(&path).expect("patched config should load");
        assert!(persisted.connections.auto_connect);
        assert_eq!(persisted.connections.auto_connect_name, "AzerothCore Local");
        assert_eq!(
            persisted.connections.last_connection_id,
            "AzerothCore Local"
        );
        assert_eq!(persisted.connections.launcher_sort_key, "host");
        assert_eq!(persisted.connections.launcher_filter_tab, "ssh");

        fs::remove_dir_all(&dir).expect("test config directory should be removed");
    }

    #[test]
    fn patches_extensions_preferences_keys() {
        let dir = unique_test_dir();
        let path = dir.join("config.toml");

        let config = patch_from_path(
            &path,
            &[
                ConfigPatch {
                    key: "extensions.view".into(),
                    value: json!("grid"),
                },
                ConfigPatch {
                    key: "extensions.sort".into(),
                    value: json!("publisher"),
                },
                ConfigPatch {
                    key: "extensions.sortDir".into(),
                    value: json!("desc"),
                },
                ConfigPatch {
                    key: "extensions.autoUpdateAllDisabled".into(),
                    value: json!(true),
                },
            ],
        )
        .expect("extensions patches should be written");

        assert_eq!(config.extensions.view, "grid");
        assert_eq!(config.extensions.sort, "publisher");
        assert_eq!(config.extensions.sort_dir, "desc");
        assert!(config.extensions.auto_update_all_disabled);

        let persisted = load_from_path(&path).expect("patched config should load");
        assert_eq!(persisted.extensions.view, "grid");
        assert_eq!(persisted.extensions.sort, "publisher");
        assert_eq!(persisted.extensions.sort_dir, "desc");
        assert!(persisted.extensions.auto_update_all_disabled);

        fs::remove_dir_all(&dir).expect("test config directory should be removed");
    }

    #[test]
    fn patches_explorer_recents_key() {
        let dir = unique_test_dir();
        let path = dir.join("config.toml");

        let config = patch_from_path(
            &path,
            &[ConfigPatch {
                key: "explorer.recents".into(),
                value: json!([{
                    "connectionName": "AzerothCore Local",
                    "entityType": "item",
                    "entityId": "25",
                    "title": "Heavy Copperxe",
                    "displayId": 614,
                    "quality": "green",
                    "openedAt": 123,
                }]),
            }],
        )
        .expect("explorer patches should be written");

        assert_eq!(config.explorer.recents.len(), 1);
        assert_eq!(config.explorer.recents[0].entity_id, "25");
        assert_eq!(config.explorer.recents[0].display_id, Some(614));
        assert_eq!(config.explorer.recents[0].opened_at, 123);

        let persisted = load_from_path(&path).expect("patched config should load");
        assert_eq!(persisted.explorer.recents.len(), 1);

        fs::remove_dir_all(&dir).expect("test config directory should be removed");
    }

    #[test]
    fn returns_error_for_invalid_toml() {
        let dir = unique_test_dir();
        let path = dir.join("config.toml");
        fs::create_dir_all(&dir).expect("test config directory should be created");
        fs::write(&path, "theme = [\n").expect("invalid config file should be written");

        let error = load_from_path(&path).expect_err("invalid TOML should fail");

        assert!(error.to_string().contains("invalid TOML"));

        fs::remove_dir_all(&dir).expect("test config directory should be removed");
    }

    #[test]
    fn defaults_auto_download_true_when_missing_or_corrupted_in_update_section() {
        let dir = unique_test_dir();
        let path = dir.join("config.toml");
        fs::create_dir_all(&dir).expect("test config directory should be created");
        fs::write(&path, "[update]\nautoDownload = \"not-a-bool\"\n")
            .expect("test config file should be written");

        let config = load_from_path(&path).expect("partial invalid update fields use defaults");
        assert!(config.update.auto_download);

        let mutated = super::mutate_config_at_path(&path, |cfg| {
            cfg.update.auto_download = false;
        })
        .expect("atomic config mutation succeeds");
        assert!(!mutated.update.auto_download);

        let reloaded = load_from_path(&path).expect("reloaded config");
        assert!(!reloaded.update.auto_download);

        fs::remove_dir_all(&dir).expect("test config directory should be removed");
    }

    #[test]
    fn load_or_recover_backs_up_corrupt_config_and_returns_defaults() {
        let dir = unique_test_dir();
        let path = dir.join("config.toml");
        fs::create_dir_all(&dir).expect("test config directory should be created");
        fs::write(&path, "theme = [\n").expect("invalid config file should be written");

        let recovered = super::load_or_recover_from_path(&path);
        assert_eq!(recovered.language, AppConfig::default().language);
        assert!(
            !path.exists(),
            "corrupt config.toml should have been moved aside"
        );

        let backups: Vec<_> = fs::read_dir(&dir)
            .expect("read dir")
            .filter_map(|e| e.ok())
            .filter(|e| {
                e.file_name()
                    .to_string_lossy()
                    .starts_with("config.toml.corrupt.")
            })
            .collect();
        assert_eq!(backups.len(), 1);

        fs::remove_dir_all(&dir).expect("test config directory should be removed");
    }
}
