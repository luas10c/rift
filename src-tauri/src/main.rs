// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod ai;
mod config;
mod database;
mod datetime;
mod drafts;
mod error;
mod extension;
mod history;
mod keybindings;
mod resources;

use config::AppConfigState;
use extension::{DiscordPresenceRuntimeState, ExtensionRuntimeState};
use tauri::Manager;
use tauri_plugin_log::{Target, TargetKind};

fn main() {
    let ctx = tauri::generate_context!();
    let identifier = ctx.config().identifier.clone();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            tauri_plugin_log::Builder::new()
                .targets([
                    Target::new(TargetKind::Stdout),
                    Target::new(TargetKind::LogDir {
                        file_name: Some(identifier),
                    }),
                ])
                .format(|out, message, record| {
                    out.finish(format_args!("[{}] {}", record.level(), message))
                })
                .level(log::LevelFilter::Info)
                .build(),
        )
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            let app_config_dir = app.path().app_config_dir()?;
            let app_data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&app_config_dir)?;
            std::fs::create_dir_all(&app_data_dir)?;

            let config_path = config::config_path(app)?;
            let app_config = config::load_or_recover_from_path(&config_path);
            migrate_sqlite_databases(&app_data_dir, &app_config_dir);
            let history_state =
                history::HistoryState::new_for_app(app.handle(), &app_config_dir, &app_config);
            let drafts_state = drafts::DraftsState::new_for_app(app.handle(), &app_config_dir);

            app.manage(AppConfigState(std::sync::Mutex::new(app_config)));
            app.manage(history_state);
            app.manage(drafts_state);
            app.manage(database::AppState::new_for_app(app.handle()));
            app.manage(ExtensionRuntimeState::default());
            app.manage(DiscordPresenceRuntimeState::default());
            app.manage(resources::IconPackRuntimeState::default());
            app.manage(ai::AiRuntimeState::default());

            database::ensure_keyring_store();

            #[cfg(desktop)]
            if let Err(error) = app
                .handle()
                .plugin(tauri_plugin_updater::Builder::new().build())
            {
                log::error!("Failed to initialize updater plugin: {error}");
            }

            Ok(())
        })
        .on_page_load(|webview, payload| {
            // Show the hidden window as soon as the page starts loading so the
            // splash skeleton in index.html paints immediately, instead of
            // waiting for the JS bundle (slow in dev) or showing a transparent
            // window before the webview's first frame (may never map on Wayland).
            if webview.label() == "main"
                && matches!(payload.event(), tauri::webview::PageLoadEvent::Started)
            {
                let _ = webview.window().show();
            }
        })
        .invoke_handler(tauri::generate_handler![
            config::load_config,
            config::patch_config,
            config::set_config_value,
            keybindings::load_keybindings,
            keybindings::save_keybindings,
            database::connect,
            database::disconnect,
            database::connection_get_state,
            database::connection_cancel,
            database::connection_reconnect,
            database::connection_pending_queries,
            database::execute_query,
            database::execute_mutation,
            database::execute_transaction,
            database::is_connected,
            database::get_databases,
            database::get_tables,
            database::connect_saved,
            database::get_pending_ssh_host_key_confirmation,
            database::trust_pending_ssh_host_key,
            database::clear_pending_ssh_host_key_confirmation,
            database::save_connection,
            database::list_connections,
            database::delete_connection,
            database::test_connection,
            database::test_saved_connection,
            database::test_connection_details,
            database::get_connections_export,
            database::parse_connections_import,
            database::pick_connections_import_via_dialog,
            database::save_connections_export_via_dialog,
            resources::manager::list_icon_packs,
            resources::manager::get_tooltip_dbc_status,
            resources::tooltip::get_spell_index,
            resources::tooltip::get_shared_dbc_data,
            resources::tooltip::get_spell_record,
            resources::tooltip::get_enchantment_record,
            resources::tooltip::get_item_set_record,
            resources::tooltip::get_item_name_description,
            resources::tooltip::get_item_set_pieces,
            resources::tooltip::list_extended_costs,
            resources::manager::clear_icon_pack_cache,
            resources::manager::delete_icon_pack,
            resources::resolver::get_icon_paths,
            history::history_list,
            history::history_get,
            history::history_toggle_favorite,
            history::history_delete,
            history::history_clear,
            history::history_stats,
            history::history_get_settings,
            history::history_set_settings,
            history::history_export,
            drafts::draft_save,
            drafts::draft_get,
            drafts::draft_list,
            drafts::draft_delete,
            drafts::draft_delete_all,
            drafts::draft_flush,
            drafts::draft_get_warning,
            extension::discord::get_discord_presence_status,
            extension::discord::get_discord_presence_settings,
            extension::discord::set_discord_presence_settings,
            extension::discord::set_discord_presence_activity,
            extension::lifecycle::list_extensions,
            extension::lifecycle::load_extensions,
            extension::lifecycle::reset_extensions_runtime,
            extension::theme::list_themes,
            extension::theme::load_theme_colors,
            extension::theme::load_theme_colors_for_identifier,
            extension::lifecycle::search_extensions,
            extension::lifecycle::uninstall_extension,
            extension::lifecycle::set_extension_enabled,
            extension::lifecycle::set_extension_auto_update,
            extension::theme::select_theme,
            extension::theme::get_theme_content,
            extension::lifecycle::get_extension_readme,
            extension::lifecycle::get_extension_load_metrics,
            extension::lifecycle::get_extension_changelog,
            extension::engine::get_engine_spec_source,
            extension::engine::get_engine_locales,
            extension::engine::list_engine_specs,
            extension::lifecycle::fetch_marketplace_index,
            extension::lifecycle::install_marketplace_extension,
            ai::ai_detect_clis,
            ai::ai_set_api_key,
            ai::ai_delete_api_key,
            ai::ai_generate,
            ai::ai_cancel,
            ai::ai_test_provider,
            show_main_window
        ])
        .build(ctx)
        .expect("error while building tauri application")
        .run(|app_handle, event| {
            if let tauri::RunEvent::Exit = event {
                app_handle.state::<ai::AiRuntimeState>().cancel_all();
                let _ = app_handle.state::<drafts::DraftsState>().flush();
                let db_state = app_handle.state::<database::AppState>();
                let _ = db_state.coordinator.prepare_disconnect(true);
                // Bound shutdown so an unresponsive SSH tunnel cannot hang exit.
                tauri::async_runtime::block_on(async {
                    let _ = tokio::time::timeout(
                        std::time::Duration::from_secs(2),
                        db_state.database.force_close(),
                    )
                    .await;
                });
            }
        });
}

#[tauri::command]
fn show_main_window(window: tauri::Window) -> Result<(), String> {
    window.show().map_err(|e| e.to_string())
}

fn migrate_sqlite_databases(app_data_dir: &std::path::Path, app_config_dir: &std::path::Path) {
    for name in ["history.db", "drafts.db"] {
        migrate_sqlite_file(app_data_dir, app_config_dir, name);
    }
}

fn migrate_sqlite_file(
    app_data_dir: &std::path::Path,
    app_config_dir: &std::path::Path,
    name: &str,
) {
    let source = app_data_dir.join(name);
    let target = app_config_dir.join(name);
    if target.exists() || !source.exists() {
        return;
    }
    if std::fs::create_dir_all(app_config_dir).is_err() {
        return;
    }

    let sidecars = [
        std::path::PathBuf::from(name),
        std::path::PathBuf::from(format!("{name}-wal")),
        std::path::PathBuf::from(format!("{name}-shm")),
    ];
    let mut moved_files: Vec<std::path::PathBuf> = Vec::new();
    for sidecar in &sidecars {
        let from = app_data_dir.join(sidecar);
        if !from.exists() {
            continue;
        }
        let to = app_config_dir.join(sidecar);
        if std::fs::rename(&from, &to).is_ok() {
            moved_files.push(from);
            continue;
        }
        match std::fs::copy(&from, &to) {
            Ok(_) => moved_files.push(from),
            Err(_) => {
                for moved in &moved_files {
                    if let Some(file_name) = moved.file_name() {
                        let copied = app_config_dir.join(file_name);
                        let _ = std::fs::remove_file(copied);
                    }
                }
                return;
            }
        }
    }
    for moved in moved_files {
        let _ = std::fs::remove_file(moved);
    }
}

#[cfg(test)]
mod migration_tests {
    use super::migrate_sqlite_file;
    use std::fs;
    use std::path::PathBuf;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn unique_temp_dir(label: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("system time should be after unix epoch")
            .as_nanos();
        std::env::temp_dir().join(format!("rift-{label}-test-{nanos}"))
    }

    #[test]
    fn moves_sqlite_file_with_sidecars_when_target_is_missing() {
        let from_dir = unique_temp_dir("migrate-from");
        let to_dir = unique_temp_dir("migrate-to");
        fs::create_dir_all(&from_dir).unwrap();
        fs::write(from_dir.join("history.db"), "db").unwrap();
        fs::write(from_dir.join("history.db-wal"), "wal").unwrap();

        migrate_sqlite_file(&from_dir, &to_dir, "history.db");

        assert_eq!(fs::read_to_string(to_dir.join("history.db")).unwrap(), "db");
        assert_eq!(
            fs::read_to_string(to_dir.join("history.db-wal")).unwrap(),
            "wal"
        );
        assert!(!from_dir.join("history.db").exists());

        fs::remove_dir_all(&from_dir).unwrap();
        fs::remove_dir_all(&to_dir).unwrap();
    }

    #[test]
    fn does_not_overwrite_existing_target() {
        let from_dir = unique_temp_dir("migrate-from");
        let to_dir = unique_temp_dir("migrate-to");
        fs::create_dir_all(&from_dir).unwrap();
        fs::create_dir_all(&to_dir).unwrap();
        fs::write(from_dir.join("drafts.db"), "old").unwrap();
        fs::write(to_dir.join("drafts.db"), "new").unwrap();

        migrate_sqlite_file(&from_dir, &to_dir, "drafts.db");

        assert_eq!(fs::read_to_string(to_dir.join("drafts.db")).unwrap(), "new");
        assert_eq!(
            fs::read_to_string(from_dir.join("drafts.db")).unwrap(),
            "old"
        );

        fs::remove_dir_all(&from_dir).unwrap();
        fs::remove_dir_all(&to_dir).unwrap();
    }
}
