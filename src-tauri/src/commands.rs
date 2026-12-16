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
use std::path::Path;
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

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
    let selected_str = selected_path.to_string_lossy().to_string();

    {
        let mut settings = state.settings.lock().map_err(|e| e.to_string())?;
        if !settings.skip_heroes_path_check && !validate_heroes_path(&selected_path) {
            return Err(format!(
                "\"{selected_str}\" is not a valid Heroes of the Storm installation folder. Please select another folder. If you believe this is the correct folder, please set \"skipHeroesPathCheck\" to \"true\"."
            ));
        }
        settings.heroes_path = Some(selected_str);
        settings.heroes_path_source = None;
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
    let slot = find_map_slot(&slot_id).ok_or_else(|| format!("Unknown map slot: {slot_id}"))?;
    let target = resolve_map_target_path(Path::new(&heroes_path), &slot);
    if !target.is_file() {
        return Err(format!("Map file does not exist at {}", target.display()));
    }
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
    if path.trim().is_empty() {
        return Err("Invalid folder path.".to_string());
    }
    app.opener()
        .open_path(path, None::<&str>)
        .map_err(|e| format!("Failed to open folder: {e}"))
}

#[tauri::command]
pub fn open_external_url(app: AppHandle, url: String) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("Only HTTP(S) URLs can be opened externally.".to_string());
    }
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
