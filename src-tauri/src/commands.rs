use crate::bnet::{detect_heroes_path, validate_heroes_path, DetectionResult};
use crate::maps::{
    delete_installed_map, fetch_trymode_release, find_map_slot, install_map_from_file,
    install_online_map, map_slots, resolve_map_target_path, run_installed_map, run_online_map,
    MapSlot, TryModeRelease,
};
use crate::settings::{apply_patch, AppSettings, SettingsPatch};
use crate::stormmap_generator::{close_generator_window, open_generator_window};
use crate::updater::{check_for_update, download_and_install_update, UpdateCheckResult};
use crate::AppState;
use serde::Serialize;
use std::path::{Path, PathBuf};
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

fn apply_selected_heroes_folder(
    settings: &mut AppSettings,
    selected_path: &Path,
) -> Result<(), String> {
    let selected_str = selected_path.to_string_lossy().to_string();
    if !settings.skip_heroes_path_check && !validate_heroes_path(selected_path) {
        return Err(format!(
            "\"{selected_str}\" is not a valid Heroes of the Storm installation folder. Please select another folder. If you believe this is the correct folder, please set \"skipHeroesPathCheck\" to \"true\"."
        ));
    }
    settings.heroes_path = Some(selected_str);
    settings.heroes_path_source = None;
    Ok(())
}

fn resolve_existing_installed_map(heroes_path: &Path, slot_id: &str) -> Result<PathBuf, String> {
    let slot = find_map_slot(slot_id).ok_or_else(|| format!("Unknown map slot: {slot_id}"))?;
    let target = resolve_map_target_path(heroes_path, &slot);
    if !target.is_file() {
        return Err(format!("Map file does not exist at {}", target.display()));
    }
    Ok(target)
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActionResult {
    pub settings: AppSettings,
    pub message: String,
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
pub fn get_settings(app: AppHandle, state: State<'_, AppState>) -> Result<AppSettings, String> {
    state.refresh_and_persist(&app)
}

#[tauri::command]
pub fn update_settings(
    app: AppHandle,
    state: State<'_, AppState>,
    patch: SettingsPatch,
) -> Result<AppSettings, String> {
    {
        let mut settings = state.settings.lock().map_err(|e| e.to_string())?;
        apply_patch(&mut settings, patch);
    }
    state.refresh_and_persist(&app)
}

#[tauri::command]
pub async fn redetect_heroes_path(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<DetectResultResponse, String> {
    let detection = detect_heroes_path().await;
    if let Some(ref found_path) = detection.path {
        let mut settings = state.settings.lock().map_err(|e| e.to_string())?;
        settings.heroes_path = Some(found_path.clone());
        settings.heroes_path_source = detection.source.clone();
    }
    let updated = state.refresh_and_persist(&app)?;
    Ok(DetectResultResponse {
        settings: updated,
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

    {
        let mut settings = state.settings.lock().map_err(|e| e.to_string())?;
        apply_selected_heroes_folder(&mut settings, &selected_path)?;
    }

    let updated = state.refresh_and_persist(&app)?;
    Ok(Some(updated))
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

#[tauri::command]
pub async fn get_trymode_release() -> Result<TryModeRelease, String> {
    fetch_trymode_release().await
}

#[tauri::command]
pub async fn install_map_online(
    app: AppHandle,
    state: State<'_, AppState>,
    slot_id: String,
    download_url: String,
    pretty_name: String,
) -> Result<ActionResult, String> {
    let heroes_path = state.require_heroes_path()?;
    let message = install_online_map(
        Path::new(&heroes_path),
        &slot_id,
        &download_url,
        &pretty_name,
    )
    .await?;
    let settings = state.refresh_and_persist(&app)?;
    Ok(ActionResult { settings, message })
}

#[tauri::command]
pub fn install_map_local(
    app: AppHandle,
    state: State<'_, AppState>,
    slot_id: String,
    file_path: String,
) -> Result<ActionResult, String> {
    let heroes_path = state.require_heroes_path()?;
    let message = install_map_from_file(Path::new(&heroes_path), &slot_id, Path::new(&file_path))?;
    let settings = state.refresh_and_persist(&app)?;
    Ok(ActionResult { settings, message })
}

#[tauri::command]
pub fn delete_map(
    app: AppHandle,
    state: State<'_, AppState>,
    slot_id: String,
) -> Result<ActionResult, String> {
    let heroes_path = state.require_heroes_path()?;
    let message = delete_installed_map(Path::new(&heroes_path), &slot_id)?;
    let settings = state.refresh_and_persist(&app)?;
    Ok(ActionResult { settings, message })
}

#[tauri::command]
pub fn locate_installed_map(
    app: AppHandle,
    state: State<'_, AppState>,
    slot_id: String,
) -> Result<(), String> {
    let heroes_path = state.require_heroes_path()?;
    let target = resolve_existing_installed_map(Path::new(&heroes_path), &slot_id)?;
    app.opener()
        .reveal_item_in_dir(&target)
        .map_err(|e| format!("Failed to locate file in file explorer: {e}"))
}

#[tauri::command]
pub fn launch_installed_map(state: State<'_, AppState>, slot_id: String) -> Result<String, String> {
    let heroes_path = state.require_heroes_path()?;
    run_installed_map(Path::new(&heroes_path), &slot_id)
}

#[tauri::command]
pub async fn launch_online_map(
    state: State<'_, AppState>,
    download_url: String,
    pretty_name: String,
) -> Result<String, String> {
    let heroes_path = state.require_heroes_path()?;
    let (message, temp_file) =
        run_online_map(Path::new(&heroes_path), &download_url, &pretty_name).await?;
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
pub fn open_devtools(window: tauri::WebviewWindow) -> Result<(), String> {
    window.open_devtools();
    Ok(())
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
    use std::fs;
    use tempfile::TempDir;

    fn create_valid_heroes_dir(root: &Path) {
        fs::create_dir_all(root.join("HeroesData")).unwrap();
        fs::create_dir_all(root.join("Versions")).unwrap();
        fs::create_dir_all(root.join("Support")).unwrap();
        fs::write(root.join(".build.info"), b"Branch!STRING:0\n").unwrap();
    }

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
    fn apply_selected_heroes_folder_respects_skip_check_and_clears_source() {
        let tmp = TempDir::new().unwrap();
        let invalid_dir = tmp.path().join("InvalidDir");
        fs::create_dir_all(&invalid_dir).unwrap();

        let mut settings = AppSettings {
            heroes_path_source: Some(DetectionSource::AgentApi),
            skip_heroes_path_check: false,
            ..Default::default()
        };

        // Invalid dir rejected when skip_heroes_path_check is false
        assert!(apply_selected_heroes_folder(&mut settings, &invalid_dir).is_err());
        assert!(settings.heroes_path.is_none());
        assert_eq!(settings.heroes_path_source, Some(DetectionSource::AgentApi));

        // Invalid dir accepted when skip_heroes_path_check is true
        settings.skip_heroes_path_check = true;
        apply_selected_heroes_folder(&mut settings, &invalid_dir).unwrap();
        assert_eq!(
            settings.heroes_path.as_deref(),
            Some(invalid_dir.to_string_lossy().as_ref())
        );
        assert!(settings.heroes_path_source.is_none());

        // Valid Heroes dir accepted when skip_heroes_path_check is false and clears source
        let valid_dir = tmp.path().join("Heroes of the Storm");
        create_valid_heroes_dir(&valid_dir);
        settings.skip_heroes_path_check = false;
        settings.heroes_path_source = Some(DetectionSource::WindowsRegistry);

        apply_selected_heroes_folder(&mut settings, &valid_dir).unwrap();
        assert_eq!(
            settings.heroes_path.as_deref(),
            Some(valid_dir.to_string_lossy().as_ref())
        );
        assert!(settings.heroes_path_source.is_none());
    }

    #[test]
    fn resolve_existing_installed_map_validates_slot_and_file_existence() {
        let tmp = TempDir::new().unwrap();
        let heroes_dir = tmp.path().join("Heroes");
        fs::create_dir_all(&heroes_dir).unwrap();

        // Unknown slot
        let err = resolve_existing_installed_map(&heroes_dir, "nonexistent").unwrap_err();
        assert!(err.contains("Unknown map slot"));

        // Known slot, missing file
        let err = resolve_existing_installed_map(&heroes_dir, "trymode").unwrap_err();
        assert!(err.contains("does not exist"));

        // Known slot, existing file
        let slot = find_map_slot("trymode").unwrap();
        let expected_path = resolve_map_target_path(&heroes_dir, &slot);
        fs::create_dir_all(expected_path.parent().unwrap()).unwrap();
        fs::write(&expected_path, b"map-data").unwrap();

        let resolved = resolve_existing_installed_map(&heroes_dir, "trymode").unwrap();
        assert_eq!(resolved, expected_path);
    }

    #[test]
    fn action_result_and_detect_result_response_serialize_camel_case() {
        let action = ActionResult {
            settings: AppSettings::default(),
            message: "Installed successfully".to_string(),
        };
        let action_json = serde_json::to_value(&action).unwrap();
        assert!(action_json.get("settings").is_some());
        assert_eq!(
            action_json.get("message").and_then(|v| v.as_str()),
            Some("Installed successfully")
        );
        assert!(action_json["settings"].get("heroesPath").is_some());
        assert!(action_json["settings"].get("installedMaps").is_some());

        let detect = DetectResultResponse {
            settings: AppSettings::default(),
            detection: DetectionResult {
                path: Some("C:\\Heroes".to_string()),
                source: Some(DetectionSource::DefaultPath),
                details: "Found".to_string(),
            },
        };
        let detect_json = serde_json::to_value(&detect).unwrap();
        assert!(detect_json.get("settings").is_some());
        assert!(detect_json.get("detection").is_some());
        assert_eq!(
            detect_json["detection"]
                .get("source")
                .and_then(|v| v.as_str()),
            Some("defaultPath")
        );
    }

    #[test]
    fn get_map_slots_returns_all_four_slots() {
        let slots = get_map_slots();
        assert_eq!(slots.len(), 4);
        let ids: Vec<&str> = slots.iter().map(|s| s.id.as_str()).collect();
        assert_eq!(ids, vec!["trymode", "beginner", "mapmechanic", "veteran"]);
    }
}
