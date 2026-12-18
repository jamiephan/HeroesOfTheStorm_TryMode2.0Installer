pub mod bnet;
pub mod commands;
pub mod maps;
pub mod settings;
pub mod stormmap_generator;
pub mod updater;

use crate::bnet::detect_heroes_path;
use crate::settings::{load_settings, save_settings, validate_and_sync_settings, AppSettings};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, RunEvent};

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

    pub fn refresh_and_persist_to_dir(&self, config_dir: &Path) -> Result<AppSettings, String> {
        let mut settings = self.settings.lock().map_err(|e| e.to_string())?;
        validate_and_sync_settings(&mut settings);
        save_settings(config_dir, &settings)?;
        Ok(settings.clone())
    }

    pub fn refresh_and_persist(&self, app: &AppHandle) -> Result<AppSettings, String> {
        let config_dir = app
            .path()
            .app_config_dir()
            .map_err(|e| format!("Failed to resolve application config directory: {e}"))?;
        self.refresh_and_persist_to_dir(&config_dir)
    }

    pub fn apply_detected_path_if_unset(
        &self,
        config_dir: &Path,
        path: String,
        source: Option<crate::bnet::DetectionSource>,
    ) -> Result<Option<AppSettings>, String> {
        let mut settings = self.settings.lock().map_err(|e| e.to_string())?;
        if settings.heroes_path.is_some() {
            return Ok(None);
        }
        settings.heroes_path = Some(path);
        settings.heroes_path_source = source;
        validate_and_sync_settings(&mut settings);
        if settings.heroes_path.is_none() {
            return Ok(None);
        }
        save_settings(config_dir, &settings)?;
        Ok(Some(settings.clone()))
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

            let should_detect = initial.heroes_path.is_none();

            if let Err(err) = save_settings(&config_dir, &initial) {
                eprintln!("Warning: failed to persist initial settings: {err}");
            }
            app.manage(AppState::new(initial));

            if should_detect {
                let app_handle = app.handle().clone();
                tauri::async_runtime::spawn(async move {
                    let detected = detect_heroes_path().await;
                    if let Some(path) = detected.path {
                        if let Ok(config_dir) = app_handle.path().app_config_dir() {
                            if let Some(state) = app_handle.try_state::<AppState>() {
                                if let Ok(Some(updated)) = state.apply_detected_path_if_unset(
                                    &config_dir,
                                    path,
                                    detected.source,
                                ) {
                                    let _ = app_handle.emit("settings-updated", updated);
                                }
                            }
                        }
                    }
                });
            }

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
            commands::open_devtools,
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

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::TempDir;

    #[test]
    fn refresh_and_persist_to_dir_persists_validated_state() {
        let tmp = TempDir::new().unwrap();
        let config_dir = tmp.path().join("config");
        let invalid_heroes_dir = tmp.path().join("NotHeroes");
        fs::create_dir_all(&invalid_heroes_dir).unwrap();

        let state = AppState::new(AppSettings {
            heroes_path: Some(invalid_heroes_dir.to_string_lossy().to_string()),
            map_filter_text: "Cursed".to_string(),
            show_more_settings: true,
            ..Default::default()
        });

        let snapshot = state.refresh_and_persist_to_dir(&config_dir).unwrap();
        assert!(snapshot.heroes_path.is_none());
        assert_eq!(snapshot.map_filter_text, "Cursed");
        assert!(snapshot.show_more_settings);

        let reloaded = load_settings(&config_dir);
        assert!(reloaded.heroes_path.is_none());
        assert_eq!(reloaded.map_filter_text, "Cursed");
        assert!(reloaded.show_more_settings);
    }

    #[test]
    fn refresh_and_persist_to_dir_returns_error_when_config_dir_is_a_regular_file() {
        let tmp = TempDir::new().unwrap();
        let file_as_dir = tmp.path().join("not-a-directory");
        fs::write(&file_as_dir, b"occupied").unwrap();

        let state = AppState::new(AppSettings::default());
        let result = state.refresh_and_persist_to_dir(&file_as_dir);
        assert!(result.is_err());
    }

    #[test]
    fn require_heroes_path_returns_err_when_unconfigured_and_ok_when_set() {
        let state = AppState::new(AppSettings::default());
        assert!(state.require_heroes_path().is_err());

        {
            let mut settings = state.settings.lock().unwrap();
            settings.heroes_path = Some("C:\\Program Files\\Heroes of the Storm".to_string());
        }

        assert_eq!(
            state.require_heroes_path().unwrap(),
            "C:\\Program Files\\Heroes of the Storm"
        );
    }

    #[test]
    fn track_and_cleanup_temp_maps_removes_files_and_clears_list() {
        let tmp = TempDir::new().unwrap();
        let temp_a = tmp.path().join("temp_a.stormmap");
        let temp_b = tmp.path().join("temp_b.stormmap");
        let missing = tmp.path().join("already_deleted.stormmap");

        fs::write(&temp_a, b"map-a").unwrap();
        fs::write(&temp_b, b"map-b").unwrap();

        let state = AppState::new(AppSettings::default());
        state.track_temp_map(temp_a.clone());
        state.track_temp_map(temp_b.clone());
        state.track_temp_map(missing.clone());

        assert_eq!(state.temp_maps.lock().unwrap().len(), 3);

        state.cleanup_temp_maps();

        assert!(!temp_a.exists());
        assert!(!temp_b.exists());
        assert!(state.temp_maps.lock().unwrap().is_empty());
    }

    #[test]
    fn apply_patch_and_refresh_and_persist_to_dir_persists_and_scans_installed_maps() {
        let tmp = TempDir::new().unwrap();
        let config_dir = tmp.path().join("config");
        let heroes_dir = tmp.path().join("Heroes of the Storm");

        fs::create_dir_all(heroes_dir.join("HeroesData")).unwrap();
        fs::create_dir_all(heroes_dir.join("Versions")).unwrap();
        fs::create_dir_all(heroes_dir.join("Support")).unwrap();
        fs::write(heroes_dir.join(".build.info"), b"Branch!STRING:0\n").unwrap();

        let trymode_slot = crate::maps::find_map_slot("trymode").unwrap();
        let trymode_path = crate::maps::resolve_map_target_path(&heroes_dir, &trymode_slot);
        fs::create_dir_all(trymode_path.parent().unwrap()).unwrap();
        fs::write(&trymode_path, b"trymode-map").unwrap();

        let state = AppState::new(AppSettings {
            heroes_path: Some(heroes_dir.to_string_lossy().to_string()),
            ..Default::default()
        });

        {
            let mut settings = state.settings.lock().unwrap();
            crate::settings::apply_patch(
                &mut settings,
                crate::settings::SettingsPatch {
                    show_more_settings: Some(true),
                    map_filter_text: Some("Try".to_string()),
                    show_confirm_deleted_map: Some(false),
                    ..Default::default()
                },
            );
        }

        let updated = state.refresh_and_persist_to_dir(&config_dir).unwrap();
        assert!(updated.show_more_settings);
        assert_eq!(updated.map_filter_text, "Try");
        assert!(!updated.show_confirm_deleted_map);
        assert_eq!(updated.installed_maps, vec!["trymode".to_string()]);

        let reloaded = load_settings(&config_dir);
        assert!(reloaded.show_more_settings);
        assert_eq!(reloaded.map_filter_text, "Try");
        assert!(!reloaded.show_confirm_deleted_map);
        assert_eq!(reloaded.installed_maps, vec!["trymode".to_string()]);
    }

    #[test]
    fn apply_detected_path_if_unset_sets_and_persists_valid_detected_path() {
        let tmp = TempDir::new().unwrap();
        let config_dir = tmp.path().join("config");
        let heroes_dir = tmp.path().join("Heroes of the Storm");

        fs::create_dir_all(heroes_dir.join("HeroesData")).unwrap();
        fs::create_dir_all(heroes_dir.join("Versions")).unwrap();
        fs::create_dir_all(heroes_dir.join("Support")).unwrap();
        fs::write(heroes_dir.join(".build.info"), b"Branch!STRING:0\n").unwrap();

        let heroes_path = heroes_dir.to_string_lossy().to_string();
        let state = AppState::new(AppSettings::default());

        let updated = state
            .apply_detected_path_if_unset(
                &config_dir,
                heroes_path.clone(),
                Some(crate::bnet::DetectionSource::AgentApi),
            )
            .unwrap()
            .expect("expected detected path to be applied");

        assert_eq!(updated.heroes_path.as_deref(), Some(heroes_path.as_str()));
        assert_eq!(
            updated.heroes_path_source,
            Some(crate::bnet::DetectionSource::AgentApi)
        );

        let reloaded = load_settings(&config_dir);
        assert_eq!(reloaded.heroes_path.as_deref(), Some(heroes_path.as_str()));
        assert_eq!(
            reloaded.heroes_path_source,
            Some(crate::bnet::DetectionSource::AgentApi)
        );
    }

    #[test]
    fn apply_detected_path_if_unset_does_not_overwrite_existing_heroes_path() {
        let tmp = TempDir::new().unwrap();
        let config_dir = tmp.path().join("config");
        let user_heroes_dir = tmp.path().join("User Heroes");
        let detected_heroes_dir = tmp.path().join("Detected Heroes");

        for dir in [&user_heroes_dir, &detected_heroes_dir] {
            fs::create_dir_all(dir.join("HeroesData")).unwrap();
            fs::create_dir_all(dir.join("Versions")).unwrap();
            fs::create_dir_all(dir.join("Support")).unwrap();
            fs::write(dir.join(".build.info"), b"Branch!STRING:0\n").unwrap();
        }

        let user_path = user_heroes_dir.to_string_lossy().to_string();
        let detected_path = detected_heroes_dir.to_string_lossy().to_string();

        let state = AppState::new(AppSettings {
            heroes_path: Some(user_path.clone()),
            heroes_path_source: None,
            ..Default::default()
        });

        let result = state
            .apply_detected_path_if_unset(
                &config_dir,
                detected_path,
                Some(crate::bnet::DetectionSource::DefaultPath),
            )
            .unwrap();

        assert!(result.is_none());

        let settings = state.settings.lock().unwrap();
        assert_eq!(settings.heroes_path.as_deref(), Some(user_path.as_str()));
        assert!(settings.heroes_path_source.is_none());
    }
}
