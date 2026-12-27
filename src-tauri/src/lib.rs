pub mod atomic_fs;
pub mod bnet;
pub mod commands;
pub mod language;
pub mod maps;
pub mod settings;
pub mod stormmap_generator;
pub mod updater;

rust_i18n::i18n!("locales", fallback = "enus");

use crate::bnet::{detect_heroes_path, DetectionSource};
use crate::maps::{fetch_trymode_catalog, OnlineMap, TryModeCatalog};
use crate::settings::{AppSettings, SettingsListener, SettingsStore};
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, RunEvent};

/// Applies the chosen language and delivers settings snapshots to the frontend as
/// `settings-updated` events.
struct TauriSettingsEvents(AppHandle);

impl SettingsListener for TauriSettingsEvents {
    fn settings_changed(&self, snapshot: &AppSettings) {
        // Before emitting, so text the frontend requests in response is already translated.
        snapshot.preferences.language.activate();
        let _ = self.0.emit("settings-updated", snapshot);
    }
}

pub struct AppState {
    pub settings: SettingsStore,
    temp_maps: Mutex<Vec<PathBuf>>,
    catalog: Mutex<Option<TryModeCatalog>>,
}

impl AppState {
    pub fn new(settings: SettingsStore) -> Self {
        Self {
            settings,
            temp_maps: Mutex::new(Vec::new()),
            catalog: Mutex::new(None),
        }
    }

    /// Applies an auto-detected Heroes path unless the user configured one in the meantime.
    pub fn apply_detected_path_if_unset(
        &self,
        path: String,
        source: Option<DetectionSource>,
    ) -> Result<AppSettings, String> {
        self.settings
            .update(|d| {
                if d.preferences.heroes_path.is_none() {
                    d.set_detected_heroes_path(path, source);
                }
                Ok(())
            })
            .map(|((), snapshot)| snapshot)
    }

    /// Fetches the latest Try Mode catalog and remembers it for later installs.
    pub async fn load_catalog(&self) -> Result<TryModeCatalog, String> {
        let catalog = fetch_trymode_catalog().await?;
        if let Ok(mut cached) = self.catalog.lock() {
            *cached = Some(catalog.clone());
        }
        Ok(catalog)
    }

    /// Looks up an online map by asset name in the last catalog shown to the user, fetching
    /// it once if none is cached. Only maps from the official release can be downloaded.
    pub async fn online_map(&self, asset_name: &str) -> Result<OnlineMap, String> {
        let cached = self.catalog.lock().ok().and_then(|c| c.clone());
        let catalog = match cached {
            Some(catalog) => catalog,
            None => self.load_catalog().await?,
        };
        catalog.find(asset_name).cloned()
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
        // Must be registered first: a second launch exits silently and focuses the existing window.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(updater_builder.build())
        .setup(|app| {
            let config_dir = app.path().app_config_dir()?;
            let settings =
                SettingsStore::open(config_dir, TauriSettingsEvents(app.handle().clone()));
            settings.snapshot()?.preferences.language.activate();
            let should_detect = settings.heroes_path().is_err();
            app.manage(AppState::new(settings));

            if should_detect {
                let app_handle = app.handle().clone();
                tauri::async_runtime::spawn(async move {
                    let detected = detect_heroes_path().await;
                    if let (Some(path), Some(state)) =
                        (detected.path, app_handle.try_state::<AppState>())
                    {
                        let _ = state.apply_detected_path_if_unset(path, detected.source);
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
            commands::validate_map_file,
            commands::get_trymode_catalog,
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::maps::test_support::create_valid_heroes_dir;
    use crate::settings::test_support::RecordingListener;
    use std::fs;
    use tempfile::TempDir;

    fn state_in(tmp: &TempDir) -> (AppState, RecordingListener) {
        let listener = RecordingListener::default();
        let store = SettingsStore::open(tmp.path().join("config"), listener.clone());
        (AppState::new(store), listener)
    }

    #[test]
    fn track_and_cleanup_temp_maps_removes_files_and_clears_list() {
        let tmp = TempDir::new().unwrap();
        let temp_a = tmp.path().join("temp_a.stormmap");
        let temp_b = tmp.path().join("temp_b.stormmap");
        let missing = tmp.path().join("already_deleted.stormmap");
        fs::write(&temp_a, b"map-a").unwrap();
        fs::write(&temp_b, b"map-b").unwrap();

        let (state, _) = state_in(&tmp);
        state.track_temp_map(temp_a.clone());
        state.track_temp_map(temp_b.clone());
        state.track_temp_map(missing);
        assert_eq!(state.temp_maps.lock().unwrap().len(), 3);

        state.cleanup_temp_maps();

        assert!(!temp_a.exists());
        assert!(!temp_b.exists());
        assert!(state.temp_maps.lock().unwrap().is_empty());
    }

    #[test]
    fn apply_detected_path_if_unset_sets_valid_path_and_emits() {
        let tmp = TempDir::new().unwrap();
        let heroes = tmp.path().join("Heroes of the Storm");
        create_valid_heroes_dir(&heroes);
        let heroes_path = heroes.to_string_lossy().to_string();
        let (state, listener) = state_in(&tmp);

        let updated = state
            .apply_detected_path_if_unset(heroes_path.clone(), Some(DetectionSource::AgentApi))
            .unwrap();

        assert_eq!(
            updated.preferences.heroes_path.as_deref(),
            Some(heroes_path.as_str())
        );
        assert_eq!(
            updated.preferences.heroes_path_source,
            Some(DetectionSource::AgentApi)
        );
        assert_eq!(listener.events(), vec![updated]);
    }

    #[test]
    fn apply_detected_path_if_unset_does_not_overwrite_existing_path() {
        let tmp = TempDir::new().unwrap();
        let user_dir = tmp.path().join("User Heroes");
        let detected_dir = tmp.path().join("Detected Heroes");
        create_valid_heroes_dir(&user_dir);
        create_valid_heroes_dir(&detected_dir);
        let (state, listener) = state_in(&tmp);
        state
            .settings
            .update(|d| d.select_heroes_folder(&user_dir))
            .unwrap();
        let events_before = listener.events().len();

        let snapshot = state
            .apply_detected_path_if_unset(
                detected_dir.to_string_lossy().to_string(),
                Some(DetectionSource::DefaultPath),
            )
            .unwrap();

        assert_eq!(state.settings.heroes_path().unwrap(), user_dir);
        assert!(snapshot.preferences.heroes_path_source.is_none());
        assert_eq!(listener.events().len(), events_before);
    }

    #[test]
    fn apply_detected_path_if_unset_ignores_invalid_detected_path() {
        let tmp = TempDir::new().unwrap();
        let bogus = tmp.path().join("NotHeroes");
        fs::create_dir_all(&bogus).unwrap();
        let (state, listener) = state_in(&tmp);

        let snapshot = state
            .apply_detected_path_if_unset(bogus.to_string_lossy().to_string(), None)
            .unwrap();

        assert!(snapshot.preferences.heroes_path.is_none());
        assert!(listener.events().is_empty());
    }
}
