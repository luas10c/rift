use std::{fs, path::Path};

use toml::{Table, Value};

use crate::error::ConfigError;

use super::{
    AiConfig, AiProviderKind, AiProviderProfile, AppConfig, AppearanceConfig, ConnectionsConfig,
    DiscordConfig, EditorConfig, ExplorerConfig, ExplorerRecentEntry, ExtensionsConfig,
    HistoryConfig, UpdateConfig,
};

impl AppConfig {
    pub(super) fn from_table(table: &Table) -> Self {
        let defaults = Self::default();

        Self {
            language: string_value(table, "language", &defaults.language),
            theme: string_value(table, "theme", &defaults.theme),
            editor: EditorConfig::from_table(table.get("editor").and_then(Value::as_table)),
            update: UpdateConfig::from_table(table.get("update").and_then(Value::as_table)),
            discord: DiscordConfig::from_table(table.get("discord").and_then(Value::as_table)),
            connections: ConnectionsConfig::from_table(
                table.get("connections").and_then(Value::as_table),
            ),
            appearance: AppearanceConfig::from_table(
                table.get("appearance").and_then(Value::as_table),
            ),
            history: HistoryConfig::from_table(table.get("history").and_then(Value::as_table)),
            extensions: ExtensionsConfig::from_table(
                table.get("extensions").and_then(Value::as_table),
            ),
            explorer: ExplorerConfig::from_table(table.get("explorer").and_then(Value::as_table)),
            ai: AiConfig::from_table(table.get("ai").and_then(Value::as_table)),
        }
    }
}

impl HistoryConfig {
    fn from_table(table: Option<&Table>) -> Self {
        let defaults = Self::default();

        match table {
            Some(table) => Self {
                enabled: bool_value(table, "enabled", defaults.enabled),
                max_records: bounded_u32_value(
                    table,
                    "maxRecords",
                    100,
                    1_000_000,
                    defaults.max_records,
                ),
                max_age_days: bounded_u32_value(
                    table,
                    "maxAgeDays",
                    1,
                    3_650,
                    defaults.max_age_days,
                ),
                mask_sensitive: bool_value(table, "maskSensitive", defaults.mask_sensitive),
                max_sql_bytes: bounded_u32_value(
                    table,
                    "maxSqlBytes",
                    1_024,
                    1_048_576,
                    defaults.max_sql_bytes,
                ),
                record_read_queries: bool_value(
                    table,
                    "recordReadQueries",
                    defaults.record_read_queries,
                ),
            },
            None => defaults,
        }
    }
}

fn bounded_u32_value(table: &Table, key: &str, min: u32, max: u32, default: u32) -> u32 {
    match table.get(key).and_then(Value::as_integer) {
        Some(value) if value >= i64::from(min) && value <= i64::from(max) => value as u32,
        _ => default,
    }
}

impl ExtensionsConfig {
    fn from_table(table: Option<&Table>) -> Self {
        let defaults = Self::default();

        match table {
            Some(table) => Self {
                view: enum_string_value(table, "view", &["list", "grid"], &defaults.view),
                sort: enum_string_value(
                    table,
                    "sort",
                    &["name", "publisher", "version"],
                    &defaults.sort,
                ),
                sort_dir: enum_string_value(table, "sortDir", &["asc", "desc"], &defaults.sort_dir),
                auto_update_all_disabled: bool_value(
                    table,
                    "autoUpdateAllDisabled",
                    defaults.auto_update_all_disabled,
                ),
            },
            None => defaults,
        }
    }
}

impl ExplorerConfig {
    fn from_table(table: Option<&Table>) -> Self {
        match table {
            Some(table) => Self {
                recents: explorer_recent_entries(table.get("recents")),
            },
            None => Self::default(),
        }
    }
}

impl AiConfig {
    fn from_table(table: Option<&Table>) -> Self {
        let defaults = Self::default();
        let Some(table) = table else {
            return defaults;
        };

        let timeout_seconds = match table.get("timeoutSeconds").and_then(Value::as_integer) {
            Some(v) if (10..=600).contains(&v) => v as u64,
            _ => defaults.timeout_seconds,
        };

        let active_provider_id = table
            .get("activeProviderId")
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToOwned::to_owned);

        let providers = table
            .get("providers")
            .and_then(Value::as_array)
            .map(|items| {
                items
                    .iter()
                    .filter_map(Value::as_table)
                    .filter_map(parse_ai_provider_profile)
                    .collect()
            })
            .unwrap_or_default();

        Self {
            enabled: bool_value(table, "enabled", defaults.enabled),
            active_provider_id,
            providers,
            timeout_seconds,
        }
    }
}

fn parse_ai_provider_profile(table: &Table) -> Option<AiProviderProfile> {
    let id = table
        .get("id")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())?
        .to_owned();
    let name = table
        .get("name")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(&id)
        .to_owned();
    let kind = table
        .get("kind")
        .and_then(Value::as_str)
        .and_then(AiProviderKind::from_str_opt)
        .unwrap_or_default();
    let model = table
        .get("model")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned);
    let binary_path = table
        .get("binaryPath")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned);
    let extra_args = table
        .get("extraArgs")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(Value::as_str)
                .map(ToOwned::to_owned)
                .collect()
        })
        .unwrap_or_default();
    let base_url = table
        .get("baseUrl")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned);
    let has_api_key = bool_value(table, "hasApiKey", false);

    Some(AiProviderProfile {
        id,
        name,
        kind,
        model,
        binary_path,
        extra_args,
        base_url,
        has_api_key,
    })
}

fn explorer_recent_entries(value: Option<&Value>) -> Vec<ExplorerRecentEntry> {
    let Some(entries) = value.and_then(Value::as_array) else {
        return Vec::new();
    };
    entries
        .iter()
        .filter_map(Value::as_table)
        .map(|entry| ExplorerRecentEntry {
            connection_name: string_value(entry, "connectionName", ""),
            entity_type: string_value(entry, "entityType", ""),
            entity_id: string_value(entry, "entityId", ""),
            title: string_value(entry, "title", ""),
            display_id: entry.get("displayId").and_then(Value::as_integer),
            quality: entry
                .get("quality")
                .and_then(Value::as_str)
                .map(str::to_owned),
            opened_at: entry
                .get("openedAt")
                .and_then(Value::as_integer)
                .unwrap_or(0),
        })
        .filter(|entry| !entry.connection_name.is_empty() && !entry.entity_id.is_empty())
        .collect()
}

impl AppearanceConfig {
    fn from_table(table: Option<&Table>) -> Self {
        let defaults = Self::default();

        match table {
            Some(table) => Self {
                ui_font_scale: font_scale_value(table, "uiFontScale", defaults.ui_font_scale),
                mono_font_scale: font_scale_value(table, "monoFontScale", defaults.mono_font_scale),
                scrollbar_display: enum_string_value(
                    table,
                    "scrollbarDisplay",
                    &["auto", "scroll", "always"],
                    &defaults.scrollbar_display,
                ),
                icon_source: enum_string_value(
                    table,
                    "iconSource",
                    &["wowhead", "warcraft_wiki"],
                    &defaults.icon_source,
                ),
            },
            None => defaults,
        }
    }
}

impl ConnectionsConfig {
    fn from_table(table: Option<&Table>) -> Self {
        let defaults = Self::default();

        match table {
            Some(table) => Self {
                auto_connect: bool_value(table, "autoConnect", defaults.auto_connect),
                auto_connect_name: string_value(
                    table,
                    "autoConnectName",
                    &defaults.auto_connect_name,
                ),
                last_connection_id: string_value(
                    table,
                    "lastConnectionId",
                    &defaults.last_connection_id,
                ),
                launcher_sort_key: enum_string_value(
                    table,
                    "launcherSortKey",
                    &["name", "host", "engine"],
                    &defaults.launcher_sort_key,
                ),
                launcher_filter_tab: enum_string_value(
                    table,
                    "launcherFilterTab",
                    &["all", "ssh", "ssl", "direct"],
                    &defaults.launcher_filter_tab,
                ),
            },
            None => defaults,
        }
    }
}

impl DiscordConfig {
    fn from_table(table: Option<&Table>) -> Self {
        let defaults = Self::default();

        match table {
            Some(table) => Self {
                enabled: bool_value(table, "enabled", defaults.enabled),
                reconnect_enabled: bool_value(
                    table,
                    "reconnectEnabled",
                    defaults.reconnect_enabled,
                ),
                retry_delays_ms: uint_array_value(
                    table,
                    "retryDelaysMs",
                    &defaults.retry_delays_ms,
                ),
                ping_interval_seconds: positive_integer_u64_value(
                    table,
                    "pingIntervalSeconds",
                    defaults.ping_interval_seconds,
                ),
                activity_detail: enum_string_value(
                    table,
                    "activityDetail",
                    &["basic", "detailed", "minimal"],
                    &defaults.activity_detail,
                ),
            },
            None => defaults,
        }
    }
}

impl EditorConfig {
    fn from_table(table: Option<&Table>) -> Self {
        let defaults = Self::default();

        match table {
            Some(table) => Self {
                cursor_smooth_caret_animation: editor_cursor_smooth_caret_animation_value(
                    table,
                    "cursorSmoothCaretAnimation",
                    &defaults.cursor_smooth_caret_animation,
                ),
                cursor_blinking: editor_cursor_blinking_value(
                    table,
                    "cursorBlinking",
                    &defaults.cursor_blinking,
                ),
                font_family: string_value(table, "fontFamily", &defaults.font_family),
                line_height: positive_numeric_value(table, "lineHeight", defaults.line_height),
                render_line_highlight: editor_render_line_highlight_value(
                    table,
                    "renderLineHighlight",
                    &defaults.render_line_highlight,
                ),
                smooth_scrolling: bool_value(table, "smoothScrolling", defaults.smooth_scrolling),
                tab_size: positive_integer_value(table, "tabSize", defaults.tab_size),
            },
            None => defaults,
        }
    }
}

impl UpdateConfig {
    fn from_table(table: Option<&Table>) -> Self {
        let defaults = Self::default();

        match table {
            Some(table) => Self {
                mode: update_mode_value(table, "mode", &defaults.mode),
                show_release_notes: bool_value(
                    table,
                    "showReleaseNotes",
                    defaults.show_release_notes,
                ),
                auto_download: bool_value(table, "autoDownload", defaults.auto_download),
                last_checked_at: optional_string_value(table, "lastCheckedAt"),
                postponed_version: optional_string_value(table, "postponedVersion"),
                postponed_at: optional_string_value(table, "postponedAt"),
            },
            None => defaults,
        }
    }
}

fn optional_string_value(table: &Table, key: &str) -> Option<String> {
    table
        .get(key)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned)
}

pub fn load_from_path(path: &Path) -> Result<AppConfig, ConfigError> {
    if !path.exists() {
        return Ok(AppConfig::default());
    }

    let content = fs::read_to_string(path).map_err(|source| ConfigError::ReadFile {
        path: path.to_path_buf(),
        source,
    })?;

    let value: Value = toml::from_str(&content).map_err(|source| ConfigError::ParseToml {
        path: path.to_path_buf(),
        source,
    })?;

    Ok(match value.as_table() {
        Some(table) => AppConfig::from_table(table),
        None => AppConfig::default(),
    })
}

/// Loads `config.toml` on startup, backing up a corrupt file and falling back
/// to defaults rather than aborting app launch.
pub fn load_or_recover_from_path(path: &Path) -> AppConfig {
    match load_from_path(path) {
        Ok(config) => config,
        Err(error) => {
            log::error!(
                "Failed to load config at {}: {error}; backing up and using defaults",
                path.display()
            );
            if path.exists() {
                let ts = std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .map(|d| d.as_secs())
                    .unwrap_or(0);
                let backup = path.with_file_name(format!(
                    "{}.corrupt.{ts}",
                    path.file_name()
                        .and_then(|n| n.to_str())
                        .unwrap_or("config.toml")
                ));
                if let Err(rename_err) = fs::rename(path, &backup) {
                    log::error!(
                        "Failed to back up corrupt config to {}: {rename_err}",
                        backup.display()
                    );
                }
            }
            AppConfig::default()
        }
    }
}

fn string_value(table: &Table, key: &str, default: &str) -> String {
    table
        .get(key)
        .and_then(Value::as_str)
        .unwrap_or(default)
        .to_owned()
}

fn bool_value(table: &Table, key: &str, default: bool) -> bool {
    table.get(key).and_then(Value::as_bool).unwrap_or(default)
}

fn font_scale_value(table: &Table, key: &str, default: f64) -> f64 {
    const ALLOWED: [f64; 4] = [0.9, 1.0, 1.1, 1.25];

    match table.get(key).and_then(numeric_value) {
        Some(value) if ALLOWED.iter().any(|allowed| (value - allowed).abs() < 1e-9) => value,
        _ => default,
    }
}

fn positive_integer_value(table: &Table, key: &str, default: i64) -> i64 {
    match table.get(key).and_then(Value::as_integer) {
        Some(value) if value > 0 => value,
        _ => default,
    }
}

fn positive_integer_u64_value(table: &Table, key: &str, default: u64) -> u64 {
    match table.get(key).and_then(Value::as_integer) {
        Some(value) if value > 0 => value as u64,
        _ => default,
    }
}

fn uint_array_value(table: &Table, key: &str, default: &[u64]) -> Vec<u64> {
    table
        .get(key)
        .and_then(Value::as_array)
        .map(|values| {
            values
                .iter()
                .filter_map(Value::as_integer)
                .filter(|value| *value > 0)
                .map(|value| value as u64)
                .collect::<Vec<_>>()
        })
        .filter(|values| !values.is_empty())
        .unwrap_or_else(|| default.to_vec())
}

fn positive_numeric_value(table: &Table, key: &str, default: f64) -> f64 {
    match table.get(key).and_then(numeric_value) {
        Some(value) if value > 0.0 => value,
        _ => default,
    }
}

fn editor_cursor_smooth_caret_animation_value(table: &Table, key: &str, default: &str) -> String {
    enum_string_value(table, key, &["on", "off", "explicit"], default)
}

fn editor_cursor_blinking_value(table: &Table, key: &str, default: &str) -> String {
    enum_string_value(
        table,
        key,
        &["blink", "smooth", "phase", "expand", "solid"],
        default,
    )
}

fn editor_render_line_highlight_value(table: &Table, key: &str, default: &str) -> String {
    enum_string_value(table, key, &["none", "gutter", "line", "all"], default)
}

fn enum_string_value(table: &Table, key: &str, allowed: &[&str], default: &str) -> String {
    match table.get(key).and_then(Value::as_str) {
        Some(value) if allowed.contains(&value) => value.to_owned(),
        _ => default.to_owned(),
    }
}

fn update_mode_value(table: &Table, key: &str, default: &str) -> String {
    match table.get(key).and_then(Value::as_str) {
        Some(value @ ("default" | "manual" | "none" | "start")) => value.to_owned(),
        _ => default.to_owned(),
    }
}

fn numeric_value(value: &Value) -> Option<f64> {
    value
        .as_float()
        .or_else(|| value.as_integer().map(|number| number as f64))
}
