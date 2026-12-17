pub mod bnet;
pub mod commands;
pub mod maps;
pub mod settings;
pub mod stormmap_generator;
pub mod updater;

use crate::bnet::detect_heroes_path;
use crate::settings::{load_settings, save_settings, validate_and_sync_settings, AppSettings};
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Manager, RunEvent};

pub struct AppState {
    pub settings: Mutex<AppSettings>,
    pub temp_maps: Mutex<Vec<PathBuf>>,
}

impl AppState {
    pub fn new(initial: AppSettings) -> Self {
        Self {
            settings: Mutex::new(initial),
            temp_maps: Mutex::new(Vec::new()),
        }
    }

    pub fn refresh_and_persist(&self, app: &AppHandle) -> Result<AppSettings, String> {
        let mut settings = self.settings.lock().map_err(|e| e.to_string())?;
        validate_and_sync_settings(&mut settings);
        let snapshot = settings.clone();
        drop(settings);

        if let Ok(config_dir) = app.path().app_config_dir() {
            let _ = save_settings(&config_dir, &snapshot);
        }
        Ok(snapshot)
    }

    pub fn require_heroes_path(&self) -> Result<String, String> {
        let settings = self.settings.lock().map_err(|e| e.to_string())?;
        settings
            .heroes_path
            .clone()
            .ok_or_else(|| "Heroes of the Storm path is not configured.".to_string())
    }

    pub fn track_temp_map(&self, path: PathBuf) {
        if let Ok(mut list) = self.temp_maps.lock() {
            list.push(path);
        }
    }

    pub fn cleanup_temp_maps(&self) {
        if let Ok(mut list) = self.temp_maps.lock() {
            for path in list.drain(..) {
                let _ = std::fs::remove_file(path);
            }
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut updater_builder = tauri_plugin_updater::Builder::new();
    if let Some(pubkey) = updater::configured_pubkey() {
        updater_builder = updater_builder.pubkey(pubkey);
    }

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(updater_builder.build())
        .setup(|app| {
            let config_dir = app.path().app_config_dir()?;
            let mut initial = load_settings(&config_dir);
            validate_and_sync_settings(&mut initial);

            if initial.heroes_path.is_none() {
                let detected = tauri::async_runtime::block_on(detect_heroes_path());
                if let Some(path) = detected.path {
                    initial.heroes_path = Some(path);
                    initial.heroes_path_source = detected.source;
                    validate_and_sync_settings(&mut initial);
                }
            }

            let _ = save_settings(&config_dir, &initial);
            app.manage(AppState::new(initial));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_app_version,
            commands::get_map_slots,
            commands::get_settings,
            commands::update_settings,
            commands::redetect_heroes_path,
            commands::pick_heroes_folder,
            commands::pick_map_file,
            commands::get_trymode_release,
            commands::install_map_online,
            commands::install_map_local,
            commands::delete_map,
            commands::locate_installed_map,
            commands::launch_installed_map,
            commands::launch_online_map,
            commands::open_folder,
            commands::open_external_url,
            commands::open_storm_map_generator,
            commands::close_storm_map_generator,
            commands::check_app_update,
            commands::install_app_update,
            commands::close_app,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Try Mode 2.0 Installer");

    app.run(|app_handle, event| {
        if matches!(event, RunEvent::Exit) {
            if let Some(state) = app_handle.try_state::<AppState>() {
                state.cleanup_temp_maps();
            }
        }
    });
}
