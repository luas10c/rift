pub mod ipc;

use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::State;

use crate::config::{self, AppConfigState, ConfigPatch};

use self::ipc::{DiscordActivity, DiscordIpcClient};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

pub const DISCORD_APP_ID: &str = "1544066619238645790";

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
pub struct DiscordPresenceSettings {
    pub enabled: bool,
    pub reconnect_enabled: bool,
    pub retry_delays_ms: Vec<u64>,
    pub ping_interval_seconds: u64,
    pub activity_detail: String,
}

impl From<crate::config::DiscordConfig> for DiscordPresenceSettings {
    fn from(config: crate::config::DiscordConfig) -> Self {
        Self {
            enabled: config.enabled,
            reconnect_enabled: config.reconnect_enabled,
            retry_delays_ms: config.retry_delays_ms,
            ping_interval_seconds: config.ping_interval_seconds,
            activity_detail: config.activity_detail,
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(default, rename_all = "camelCase")]
pub struct DiscordActivityContext {
    pub section: Option<String>,
    pub entity_type: Option<String>,
    pub entity_id: Option<String>,
    pub entity_name: Option<String>,
    pub is_new_entity: bool,
    pub engine_label: Option<String>,
    pub localized_state: Option<String>,
    pub localized_details: Option<String>,
    pub localized_large_text: Option<String>,
}

fn section_label(section: Option<&str>) -> &'static str {
    match section.map(str::trim) {
        Some("creatures") => "Editing Creatures",
        Some("items") => "Editing Items",
        Some("quests") => "Editing Quests",
        Some("gameobjects") => "Editing Game Objects",
        Some("smartai") => "Editing SmartAI",
        Some("gossip") => "Editing Gossip",
        Some("waypoints") => "Editing Waypoints",
        Some("conditions") => "Editing Conditions",
        Some("explorer") => "Browsing Explorer",
        Some("history") => "Viewing History",
        Some("extensions") => "Managing Extensions",
        Some("settings") => "Configuring Settings",
        _ => "Editing database and game data",
    }
}

fn entity_singular_label(entity_type: &str) -> &'static str {
    match entity_type.trim() {
        "creature" => "Creature",
        "item" => "Item",
        "quest" => "Quest",
        "gameobject" => "Game Object",
        "smartai" => "SmartAI",
        "gossip" => "Gossip",
        "waypoint" => "Waypoint",
        "condition" => "Condition",
        _ => "Entity",
    }
}

fn truncate_discord_field(value: &str, max_chars: usize) -> String {
    let trimmed = value.trim();
    if trimmed.chars().count() <= max_chars {
        return trimmed.to_owned();
    }
    let prefix: String = trimmed.chars().take(max_chars.saturating_sub(1)).collect();
    format!("{prefix}…")
}

fn resolve_activity_copy(
    db_connected: bool,
    activity_detail: &str,
    context: &DiscordActivityContext,
) -> (String, String, Option<String>, Option<String>) {
    let localized_details = context
        .localized_details
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty());
    let localized_state = context
        .localized_state
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty());

    if let (Some(details), Some(state)) = (localized_details, localized_state) {
        let (small_image, small_text) = if db_connected {
            (Some("database".to_owned()), Some(state.to_owned()))
        } else {
            (None, Some(state.to_owned()))
        };
        return (
            state.to_owned(),
            details.to_owned(),
            small_image,
            small_text,
        );
    }

    let detail_mode = match activity_detail.trim() {
        "detailed" => "detailed",
        "minimal" => "minimal",
        _ => "basic",
    };

    if !db_connected {
        let details = if detail_mode == "minimal" {
            "Using Rift".to_owned()
        } else {
            match context.section.as_deref().map(str::trim) {
                Some("settings") => "Configuring Settings".to_owned(),
                Some("extensions") => "Managing Extensions".to_owned(),
                _ => "No database connection".to_owned(),
            }
        };
        return ("Idle".to_owned(), details, None, Some("Idle".to_owned()));
    }

    let engine_label = context
        .engine_label
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty());
    let state = if detail_mode == "minimal" {
        "Database connected".to_owned()
    } else {
        engine_label.unwrap_or("Database connected").to_owned()
    };
    let small_text = Some(state.clone());

    let details = match detail_mode {
        "minimal" => "Using Rift".to_owned(),
        "detailed" => {
            if let Some(entity_type) = context
                .entity_type
                .as_deref()
                .map(str::trim)
                .filter(|value| !value.is_empty())
            {
                let singular = entity_singular_label(entity_type);
                let entity_id = context
                    .entity_id
                    .as_deref()
                    .map(str::trim)
                    .filter(|value| !value.is_empty());
                let entity_name = context
                    .entity_name
                    .as_deref()
                    .map(str::trim)
                    .filter(|value| !value.is_empty());

                if context.is_new_entity {
                    format!("Creating new {singular}")
                } else if let (Some(name), Some(id)) = (entity_name, entity_id) {
                    format!(
                        "Editing {singular}: {} (#{id})",
                        truncate_discord_field(name, 64)
                    )
                } else if let Some(id) = entity_id {
                    format!("Editing {singular} #{id}")
                } else {
                    section_label(context.section.as_deref()).to_owned()
                }
            } else {
                section_label(context.section.as_deref()).to_owned()
            }
        }
        _ => section_label(context.section.as_deref()).to_owned(),
    };

    (state, details, Some("database".to_owned()), small_text)
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscordPresenceStatus {
    pub enabled: bool,
    pub connected: bool,
    pub reconnect_enabled: bool,
    pub retry_delays_ms: Vec<u64>,
    pub ping_interval_seconds: u64,
    pub activity_detail: String,
    pub state: String,
    pub details: String,
    pub app: String,
    pub app_id: String,
    pub large_image: String,
    pub large_text: String,
    pub small_image: Option<String>,
    pub small_text: Option<String>,
}

pub struct DiscordPresenceRuntime;

impl DiscordPresenceRuntime {
    pub async fn settings(app: &AppHandle) -> Result<DiscordPresenceSettings, String> {
        let config_state = app.state::<crate::config::AppConfigState>();
        let config = config_state
            .0
            .lock()
            .map_err(|_| "config state lock poisoned".to_owned())?;

        let mut settings = DiscordPresenceSettings::from(config.discord.clone());

        if let Ok(dir) = crate::extension::extensions_dir(app) {
            if let Ok(registry) = crate::extension::registry::load_registry(&dir) {
                if !registry.enabled_for("rift.discord-presence") {
                    settings.enabled = false;
                }
            }
        }

        Ok(settings)
    }

    pub async fn status(app: &AppHandle) -> Result<DiscordPresenceStatus, String> {
        let theme_label = {
            let config_state = app.state::<crate::config::AppConfigState>();
            let config = config_state
                .0
                .lock()
                .map_err(|_| "config state lock poisoned".to_owned())?;

            let theme = config.theme.trim();
            if theme.is_empty() {
                "system".to_owned()
            } else {
                theme.to_owned()
            }
        };

        let settings = Self::settings(app).await?;
        let database_state = app.state::<crate::database::AppState>();
        let db_connected = database_state.database.is_connected().await;

        // Socket connect/handshake can block for a while when Discord is
        // closed; keep that work off the async runtime threads. The state is
        // re-fetched inside the blocking closure via the owned AppHandle.
        let rpc_connected = if settings.enabled {
            let app_for_rpc = app.clone();
            tokio::task::spawn_blocking(move || {
                app_for_rpc
                    .state::<crate::extension::DiscordPresenceRuntimeState>()
                    .ensure_connected()
            })
            .await
            .unwrap_or(false)
        } else {
            let app_for_rpc = app.clone();
            let _ = tokio::task::spawn_blocking(move || {
                app_for_rpc
                    .state::<crate::extension::DiscordPresenceRuntimeState>()
                    .disconnect()
            })
            .await;
            false
        };

        let context = app
            .state::<crate::extension::DiscordPresenceRuntimeState>()
            .current_context();

        let (state, details, small_image, small_text) = if !settings.enabled {
            (
                "disabled".to_owned(),
                "Discord presence is disabled in Rift settings".to_owned(),
                None,
                Some("Disabled".to_owned()),
            )
        } else if !rpc_connected {
            (
                "reconnecting".to_owned(),
                "Waiting for Discord connection".to_owned(),
                None,
                Some("Retrying".to_owned()),
            )
        } else {
            resolve_activity_copy(db_connected, &settings.activity_detail, &context)
        };

        let mut rpc_connected = rpc_connected;

        let large_text = context
            .localized_large_text
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(str::to_owned)
            .unwrap_or_else(|| format!("Theme: {theme_label}"));

        if rpc_connected {
            let app_for_rpc = app.clone();
            let activity_state = state.clone();
            let activity_details = details.clone();
            let activity_theme = large_text.clone();
            let activity_small_image = small_image.clone();
            let activity_small_text = small_text.clone();
            let updated = tokio::task::spawn_blocking(move || {
                app_for_rpc
                    .state::<crate::extension::DiscordPresenceRuntimeState>()
                    .update_activity(
                        &activity_state,
                        &activity_details,
                        &activity_theme,
                        activity_small_image.as_deref(),
                        activity_small_text.as_deref(),
                    )
            })
            .await
            .unwrap_or(false);
            if !updated {
                rpc_connected = false;
            }
        }

        Ok(DiscordPresenceStatus {
            enabled: settings.enabled,
            connected: rpc_connected,
            reconnect_enabled: settings.reconnect_enabled,
            retry_delays_ms: settings.retry_delays_ms,
            ping_interval_seconds: settings.ping_interval_seconds,
            activity_detail: settings.activity_detail,
            state,
            details,
            app: DISCORD_APP_ID.to_owned(),
            app_id: DISCORD_APP_ID.to_owned(),
            large_image: "rift".to_owned(),
            large_text,
            small_image,
            small_text,
        })
    }
}

fn current_unix_seconds() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

#[derive(Debug, Default)]
pub struct DiscordPresenceRuntimeState {
    pub client: Mutex<Option<DiscordIpcClient>>,
    pub context: Mutex<DiscordActivityContext>,
    pub started_at: Mutex<Option<u64>>,
}

impl DiscordPresenceRuntimeState {
    fn session_start_timestamp(&self) -> u64 {
        let mut guard = self
            .started_at
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        *guard.get_or_insert_with(current_unix_seconds)
    }

    fn clear_session_start_timestamp(&self) {
        let mut guard = self
            .started_at
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        *guard = None;
    }
    pub fn current_context(&self) -> DiscordActivityContext {
        self.context
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .clone()
    }

    pub fn set_context(&self, next: DiscordActivityContext) -> bool {
        let mut guard = self
            .context
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if *guard == next {
            return false;
        }
        *guard = next;
        true
    }

    pub fn disconnect(&self) {
        let mut client = self
            .client
            .lock()
            .unwrap_or_else(|error| error.into_inner());

        if let Some(mut current) = client.take() {
            let _ = current.clear_activity();
            current.close();
        }
        self.clear_session_start_timestamp();
    }

    pub fn ensure_connected(&self) -> bool {
        let mut client = self
            .client
            .lock()
            .unwrap_or_else(|error| error.into_inner());

        if client.is_some() {
            return true;
        }

        let mut next = DiscordIpcClient::new(DISCORD_APP_ID);
        if next.connect().is_ok() {
            *client = Some(next);
            let _ = self.session_start_timestamp();
            true
        } else {
            false
        }
    }

    pub fn update_activity(
        &self,
        state: &str,
        details: &str,
        large_text: &str,
        small_image: Option<&str>,
        small_text: Option<&str>,
    ) -> bool {
        let start_timestamp = self.session_start_timestamp();
        let mut client = self
            .client
            .lock()
            .unwrap_or_else(|error| error.into_inner());

        let Some(current) = client.as_mut() else {
            return false;
        };

        let activity = DiscordActivity {
            state: Some(state.to_string()),
            details: Some(details.to_string()),
            start_timestamp: Some(start_timestamp),
            large_image: Some("rift".to_string()),
            large_text: Some(large_text.to_string()),
            small_image: small_image.map(str::to_string),
            small_text: small_text.map(str::to_string),
        };

        if current.set_activity(activity).is_ok() {
            true
        } else {
            *client = None;
            false
        }
    }
}

#[tauri::command]
pub async fn get_discord_presence_status(app: AppHandle) -> Result<DiscordPresenceStatus, String> {
    DiscordPresenceRuntime::status(&app).await
}

#[tauri::command]
pub fn get_discord_presence_settings(app: AppHandle) -> Result<DiscordPresenceSettings, String> {
    let config_state = app.state::<AppConfigState>();
    let config = config_state
        .0
        .lock()
        .map_err(|_| "config state lock poisoned".to_owned())?;

    Ok(DiscordPresenceSettings::from(config.discord.clone()))
}

#[tauri::command]
pub fn set_discord_presence_settings(
    app: AppHandle,
    config: State<'_, AppConfigState>,
    settings: DiscordPresenceSettings,
) -> Result<DiscordPresenceSettings, String> {
    if !settings.enabled {
        let rpc_runtime = app.state::<DiscordPresenceRuntimeState>();
        rpc_runtime.disconnect();
    }

    let config_path = config::config_path(&app).map_err(|error| error.to_string())?;
    let patches = vec![
        ConfigPatch {
            key: "discord.enabled".to_owned(),
            value: serde_json::Value::Bool(settings.enabled),
        },
        ConfigPatch {
            key: "discord.reconnectEnabled".to_owned(),
            value: serde_json::Value::Bool(settings.reconnect_enabled),
        },
        ConfigPatch {
            key: "discord.retryDelaysMs".to_owned(),
            value: serde_json::Value::Array(
                settings
                    .retry_delays_ms
                    .iter()
                    .map(|value| serde_json::Value::Number(serde_json::Number::from(*value)))
                    .collect(),
            ),
        },
        ConfigPatch {
            key: "discord.pingIntervalSeconds".to_owned(),
            value: serde_json::Value::Number(serde_json::Number::from(
                settings.ping_interval_seconds,
            )),
        },
        ConfigPatch {
            key: "discord.activityDetail".to_owned(),
            value: serde_json::Value::String(if settings.activity_detail.trim().is_empty() {
                "basic".to_owned()
            } else {
                settings.activity_detail
            }),
        },
    ];

    let updated =
        config::patch_from_path(&config_path, &patches).map_err(|error| error.to_string())?;
    let mut state = config
        .0
        .lock()
        .map_err(|_| "config state lock poisoned".to_owned())?;
    *state = updated.clone();

    Ok(DiscordPresenceSettings::from(updated.discord))
}

#[tauri::command]
pub async fn set_discord_presence_activity(
    app: AppHandle,
    context: DiscordActivityContext,
) -> Result<(), String> {
    let runtime = app.state::<DiscordPresenceRuntimeState>();
    runtime.set_context(context);

    let settings = DiscordPresenceRuntime::settings(&app).await?;
    if !settings.enabled {
        return Ok(());
    }

    // Only push immediately when already connected to Discord IPC; connection
    // retries remain owned by the status polling loop.
    let is_ipc_connected = {
        let client = runtime
            .client
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        client.is_some()
    };
    if !is_ipc_connected {
        return Ok(());
    }

    let _ = DiscordPresenceRuntime::status(&app).await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn basic_mode_shows_section_and_engine_without_entity_details() {
        let ctx = DiscordActivityContext {
            section: Some("creatures".into()),
            entity_type: Some("creature".into()),
            entity_id: Some("448".into()),
            entity_name: Some("Hogger".into()),
            is_new_entity: false,
            engine_label: Some("AzerothCore".into()),
            ..Default::default()
        };

        let (state, details, small_image, small_text) = resolve_activity_copy(true, "basic", &ctx);
        assert_eq!(state, "AzerothCore");
        assert_eq!(details, "Editing Creatures");
        assert_eq!(small_image.as_deref(), Some("database"));
        assert_eq!(small_text.as_deref(), Some("AzerothCore"));
    }

    #[test]
    fn detailed_mode_shows_entity_name_and_id_or_new_entity() {
        let ctx = DiscordActivityContext {
            section: Some("creatures".into()),
            entity_type: Some("creature".into()),
            entity_id: Some("448".into()),
            entity_name: Some("Hogger".into()),
            is_new_entity: false,
            engine_label: Some("TrinityCore".into()),
            ..Default::default()
        };

        let (state, details, _, _) = resolve_activity_copy(true, "detailed", &ctx);
        assert_eq!(state, "TrinityCore");
        assert_eq!(details, "Editing Creature: Hogger (#448)");

        let new_ctx = DiscordActivityContext {
            is_new_entity: true,
            ..ctx
        };
        let (_, new_details, _, _) = resolve_activity_copy(true, "detailed", &new_ctx);
        assert_eq!(new_details, "Creating new Creature");
    }

    #[test]
    fn minimal_mode_hides_section_engine_and_entity() {
        let ctx = DiscordActivityContext {
            section: Some("items".into()),
            entity_type: Some("item".into()),
            entity_id: Some("19019".into()),
            entity_name: Some("Thunderfury".into()),
            is_new_entity: false,
            engine_label: Some("AzerothCore".into()),
            ..Default::default()
        };

        let (state, details, _, _) = resolve_activity_copy(true, "minimal", &ctx);
        assert_eq!(state, "Database connected");
        assert_eq!(details, "Using Rift");
    }

    #[test]
    fn disconnected_state_respects_minimal_and_section() {
        let ctx = DiscordActivityContext {
            section: Some("settings".into()),
            ..Default::default()
        };

        let (state, details, small_image, _) = resolve_activity_copy(false, "basic", &ctx);
        assert_eq!(state, "Idle");
        assert_eq!(details, "Configuring Settings");
        assert_eq!(small_image, None);

        let (_, minimal_details, _, _) = resolve_activity_copy(false, "minimal", &ctx);
        assert_eq!(minimal_details, "Using Rift");
    }

    #[test]
    fn prefers_localized_copy_from_frontend_when_provided() {
        let ctx = DiscordActivityContext {
            section: Some("creatures".into()),
            localized_state: Some("AzerothCore 3.3.5a".into()),
            localized_details: Some("Editando Criaturas".into()),
            localized_large_text: Some("Tema: dark".into()),
            ..Default::default()
        };

        let (state, details, small_image, small_text) = resolve_activity_copy(true, "basic", &ctx);
        assert_eq!(state, "AzerothCore 3.3.5a");
        assert_eq!(details, "Editando Criaturas");
        assert_eq!(small_image.as_deref(), Some("database"));
        assert_eq!(small_text.as_deref(), Some("AzerothCore 3.3.5a"));
    }

    #[test]
    fn session_start_timestamp_persists_until_disconnected() {
        let runtime = DiscordPresenceRuntimeState::default();
        let first = runtime.session_start_timestamp();
        assert!(first > 0);
        let second = runtime.session_start_timestamp();
        assert_eq!(first, second);

        runtime.disconnect();
        assert!(runtime.started_at.lock().unwrap().is_none());
    }
}
