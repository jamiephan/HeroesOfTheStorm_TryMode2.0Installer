use crate::bnet::{detect_heroes_path, DetectionResult};
use crate::maps::{
    map_slots, run_online_map, validate_custom_map_file, MapSlot, SlotLocation, TryModeCatalog,
};
use crate::settings::{AppSettings, SettingsPatch};
use crate::stormmap_generator::{close_generator_window, open_generator_window};
use crate::updater::{check_for_update, download_and_install_update, UpdateCheckResult};
use crate::AppState;
use serde::Serialize;
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

fn validate_external_url(url: &str) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("Only HTTP(S) URLs can be opened externally.".to_string());
    }
    Ok(())
}

fn validate_folder_path_input(path: &str) -> Result<(), String> {
    if path.trim().is_empty() {
        return Err("Invalid folder path.".to_string());
    }
    Ok(())
}

fn slot_location(state: &AppState, slot_id: &str) -> Result<SlotLocation, String> {
    SlotLocation::resolve(&state.settings.heroes_path()?, slot_id)
}

/// Result of a command that changed map files. `settings` is the post-change snapshot; the
/// same snapshot is also broadcast as `settings-updated`, and the frontend keeps whichever
/// has the higher revision.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActionResult {
    pub settings: AppSettings,
    pub message: String,
}

impl ActionResult {
    fn after_refresh(state: &AppState, message: String) -> Result<Self, String> {
        Ok(Self {
            settings: state.settings.refresh()?,
            message,
        })
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DetectResultResponse {
    pub settings: AppSettings,
    pub detection: DetectionResult,
}

#[tauri::command]
pub fn get_app_version(app: AppHandle) -> String {
    app.package_info().version.to_string()
}

#[tauri::command]
pub fn get_map_slots() -> Vec<MapSlot> {
    map_slots()
}

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> Result<AppSettings, String> {
    state.settings.refresh()
}

#[tauri::command]
pub fn update_settings(
    state: State<'_, AppState>,
    patch: SettingsPatch,
) -> Result<AppSettings, String> {
    state
        .settings
        .update(|d| {
            patch.apply_to(&mut d.preferences);
            Ok(())
        })
        .map(|((), snapshot)| snapshot)
}

#[tauri::command]
pub async fn redetect_heroes_path(
    state: State<'_, AppState>,
) -> Result<DetectResultResponse, String> {
    let detection = detect_heroes_path().await;
    let ((), settings) = state.settings.update(|d| {
        if let Some(found) = &detection.path {
            d.set_detected_heroes_path(found.clone(), detection.source.clone());
        }
        Ok(())
    })?;
    Ok(DetectResultResponse {
        settings,
        detection,
    })
}

/// Native folder picker executed entirely in Rust using `tauri-plugin-dialog`.
#[tauri::command]
pub async fn pick_heroes_folder(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<AppSettings>, String> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .set_title("Please select the Heroes of the Storm Installation Folder")
        .pick_folder(move |folder| {
            let _ = tx.send(folder);
        });

    let selected = rx
        .await
        .map_err(|_| "Folder selection dialog was interrupted.".to_string())?;

    let Some(file_path) = selected else {
        return Ok(None);
    };

    let selected_path = file_path
        .into_path()
        .map_err(|e| format!("Selected path is not a valid filesystem path: {e}"))?;

    let ((), settings) = state
        .settings
        .update(|d| d.select_heroes_folder(&selected_path))?;
    Ok(Some(settings))
}

/// Native file picker in Rust for selecting a custom `.stormmap` / `.sc2map` file.
#[tauri::command]
pub async fn pick_map_file(app: AppHandle) -> Result<Option<String>, String> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .set_title("Select a Heroes of the Storm custom map file")
        .add_filter("Storm Map Files", &["stormmap", "sc2map"])
        .pick_file(move |file| {
            let _ = tx.send(file);
        });

    let selected = rx
        .await
        .map_err(|_| "File selection dialog was interrupted.".to_string())?;

    match selected {
        Some(fp) => {
            let path = fp
                .into_path()
                .map_err(|e| format!("Invalid file path selected: {e}"))?;
            Ok(Some(path.to_string_lossy().to_string()))
        }
        None => Ok(None),
    }
}

/// Checks a dropped or picked map file before asking the user to confirm an override.
#[tauri::command]
pub fn validate_map_file(file_path: String) -> Result<(), String> {
    validate_custom_map_file(file_path.as_ref())
}

#[tauri::command]
pub async fn get_trymode_catalog(state: State<'_, AppState>) -> Result<TryModeCatalog, String> {
    state.load_catalog().await
}

#[tauri::command]
pub async fn install_map_online(
    state: State<'_, AppState>,
    slot_id: String,
    asset_name: String,
) -> Result<ActionResult, String> {
    let location = slot_location(&state, &slot_id)?;
    let map = state.online_map(&asset_name).await?;
    let message = location.install_online(&map).await?;
    ActionResult::after_refresh(&state, message)
}

#[tauri::command]
pub fn install_map_local(
    state: State<'_, AppState>,
    slot_id: String,
    file_path: String,
) -> Result<ActionResult, String> {
    let message = slot_location(&state, &slot_id)?.install_from_file(file_path.as_ref())?;
    ActionResult::after_refresh(&state, message)
}

#[tauri::command]
pub fn delete_map(state: State<'_, AppState>, slot_id: String) -> Result<ActionResult, String> {
    let message = slot_location(&state, &slot_id)?.delete()?;
    ActionResult::after_refresh(&state, message)
}

#[tauri::command]
pub fn locate_installed_map(
    app: AppHandle,
    state: State<'_, AppState>,
    slot_id: String,
) -> Result<(), String> {
    let location = slot_location(&state, &slot_id)?;
    app.opener()
        .reveal_item_in_dir(location.installed_file()?)
        .map_err(|e| format!("Failed to locate file in file explorer: {e}"))
}

#[tauri::command]
pub fn launch_installed_map(state: State<'_, AppState>, slot_id: String) -> Result<String, String> {
    slot_location(&state, &slot_id)?.launch()
}

#[tauri::command]
pub async fn launch_online_map(
    state: State<'_, AppState>,
    asset_name: String,
) -> Result<String, String> {
    let heroes_path = state.settings.heroes_path()?;
    let map = state.online_map(&asset_name).await?;
    let (message, temp_file) = run_online_map(&heroes_path, &map).await?;
    state.track_temp_map(temp_file);
    Ok(message)
}

#[tauri::command]
pub fn open_folder(app: AppHandle, path: String) -> Result<(), String> {
    validate_folder_path_input(&path)?;
    app.opener()
        .open_path(path, None::<&str>)
        .map_err(|e| format!("Failed to open folder: {e}"))
}

#[tauri::command]
pub fn open_external_url(app: AppHandle, url: String) -> Result<(), String> {
    validate_external_url(&url)?;
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|e| format!("Failed to open URL: {e}"))
}

#[tauri::command]
pub async fn open_storm_map_generator(
    app: AppHandle,
    slot_id: String,
) -> Result<AppSettings, String> {
    tauri::async_runtime::spawn_blocking(move || open_generator_window(&app, &slot_id))
        .await
        .map_err(|e| format!("Failed to open Storm Map Generator window: {e}"))?
}

#[tauri::command]
pub async fn close_storm_map_generator(
    app: AppHandle,
    slot_id: String,
) -> Result<AppSettings, String> {
    tauri::async_runtime::spawn_blocking(move || close_generator_window(&app, &slot_id))
        .await
        .map_err(|e| format!("Failed to close Storm Map Generator window: {e}"))?
}

#[tauri::command]
pub async fn check_app_update(app: AppHandle) -> Result<UpdateCheckResult, String> {
    check_for_update(&app).await
}

#[tauri::command]
pub async fn install_app_update(app: AppHandle) -> Result<(), String> {
    download_and_install_update(&app).await
}

#[tauri::command]
pub fn close_app(app: AppHandle, state: State<'_, AppState>) {
    state.cleanup_temp_maps();
    app.exit(0);
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::bnet::DetectionSource;
    use crate::settings::test_support::RecordingListener;
    use crate::settings::SettingsStore;
    use tempfile::TempDir;

    #[test]
    fn validate_external_url_allows_only_http_and_https() {
        assert!(validate_external_url("https://github.com/jamiephan").is_ok());
        assert!(validate_external_url("http://localhost:8080").is_ok());

        for invalid in [
            "javascript:alert(1)",
            "file:///C:/Windows/System32",
            "mailto:user@example.com",
            "",
            "   ",
            "ftp://example.com/map.stormmap",
        ] {
            assert!(
                validate_external_url(invalid).is_err(),
                "expected error for URL: {invalid}"
            );
        }
    }

    #[test]
    fn validate_folder_path_input_rejects_empty_and_whitespace() {
        assert!(validate_folder_path_input("C:\\Program Files\\Heroes of the Storm").is_ok());
        assert!(validate_folder_path_input("/Applications/Heroes of the Storm").is_ok());
        assert!(validate_folder_path_input("").is_err());
        assert!(validate_folder_path_input("   \t\n  ").is_err());
    }

    #[test]
    fn slot_location_requires_configured_heroes_path() {
        let tmp = TempDir::new().unwrap();
        let state = AppState::new(SettingsStore::open(
            tmp.path().join("config"),
            RecordingListener::default(),
        ));
        let err = slot_location(&state, "trymode").unwrap_err();
        assert!(err.contains("not configured"));
    }

    #[test]
    fn action_result_and_detect_result_response_serialize_camel_case() {
        let tmp = TempDir::new().unwrap();
        let snapshot = SettingsStore::open(tmp.path().to_path_buf(), RecordingListener::default())
            .snapshot()
            .unwrap();

        let action = ActionResult {
            settings: snapshot.clone(),
            message: "Installed successfully".to_string(),
        };
        let action_json = serde_json::to_value(&action).unwrap();
        assert_eq!(
            action_json.get("message").and_then(|v| v.as_str()),
            Some("Installed successfully")
        );
        assert!(action_json["settings"].get("heroesPath").is_some());
        assert!(action_json["settings"].get("installedMaps").is_some());
        assert!(action_json["settings"].get("revision").is_some());

        let detect = DetectResultResponse {
            settings: snapshot,
            detection: DetectionResult {
                path: Some("C:\\Heroes".to_string()),
                source: Some(DetectionSource::DefaultPath),
                details: "Found".to_string(),
            },
        };
        let detect_json = serde_json::to_value(&detect).unwrap();
        assert!(detect_json.get("settings").is_some());
        assert_eq!(
            detect_json["detection"]
                .get("source")
                .and_then(|v| v.as_str()),
            Some("defaultPath")
        );
    }

    #[test]
    fn get_map_slots_returns_all_four_slots() {
        let ids: Vec<String> = get_map_slots().into_iter().map(|s| s.id).collect();
        assert_eq!(ids, vec!["trymode", "beginner", "mapmechanic", "veteran"]);
    }
}
