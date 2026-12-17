use crate::maps::{find_map_slot, resolve_map_target_path};
use crate::settings::AppSettings;
use crate::AppState;
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use tauri::webview::{DownloadEvent, NewWindowResponse};
use tauri::window::Color;
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_opener::OpenerExt;

const GENERATOR_HOST: &str = "stormmap.jamiephan.net";
const CLOSE_SENTINEL_PATH: &str = "/__trymode_installer_close__";

/// Overrides `window.close()` inside the external Storm Map Generator page so clicking its
/// built-in Close button signals Tauri via `on_navigation` instead of letting WebView2 destroy
/// only the child container HWND.
const GENERATOR_INIT_SCRIPT: &str = r#"
(() => {
  window.close = () => {
    window.location.href = 'https://stormmap.jamiephan.net/__trymode_installer_close__';
  };
})();
"#;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MapInstallFinishedPayload {
    pub success: bool,
    pub message: String,
}

fn window_label_for_slot(slot_id: &str) -> String {
    format!("stormmap-generator-{slot_id}")
}

fn encode_query_value(value: &str) -> String {
    let mut encoded = String::with_capacity(value.len());
    for byte in value.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                encoded.push(byte as char);
            }
            b' ' => encoded.push_str("%20"),
            other => encoded.push_str(&format!("%{other:02X}")),
        }
    }
    encoded
}

fn is_close_sentinel_url(url: &tauri::Url) -> bool {
    url.host_str()
        .is_some_and(|h| h.eq_ignore_ascii_case(GENERATOR_HOST))
        && url.path() == CLOSE_SENTINEL_PATH
}

fn is_allowed_generator_navigation(url: &tauri::Url) -> bool {
    match url.scheme() {
        "about" | "data" => true,
        "blob" => url
            .as_str()
            .to_ascii_lowercase()
            .starts_with("blob:https://stormmap.jamiephan.net/"),
        "https" | "http" => url
            .host_str()
            .is_some_and(|h| h.eq_ignore_ascii_case(GENERATOR_HOST)),
        _ => false,
    }
}

fn build_staging_download_path(target_path: &Path) -> PathBuf {
    let parent = target_path
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .map(Path::to_path_buf)
        .unwrap_or_else(std::env::temp_dir);
    parent.join(format!(".generator-{}.tmp", uuid::Uuid::new_v4().simple()))
}

fn cleanup_download_artifacts(
    reported_path: Option<&Path>,
    staged_path: &Path,
    target_path: &Path,
) {
    if staged_path != target_path {
        let _ = std::fs::remove_file(staged_path);
    }
    if let Some(reported) = reported_path {
        if reported != target_path && reported != staged_path {
            let _ = std::fs::remove_file(reported);
        }
    }
}

fn rename_replacing_target(source: &Path, target: &Path) -> Result<(), std::io::Error> {
    match std::fs::rename(source, target) {
        Ok(()) => Ok(()),
        Err(first_err) => {
            if target.exists() {
                let _ = std::fs::remove_file(target);
                std::fs::rename(source, target).or(Err(first_err))
            } else {
                Err(first_err)
            }
        }
    }
}

fn promote_file(source: &Path, target: &Path) -> Result<(), String> {
    if std::fs::rename(source, target).is_ok() {
        return Ok(());
    }

    if source.parent() == target.parent() {
        rename_replacing_target(source, target)
            .map_err(|e| format!("Failed to install generated map: {e}"))?;
        return Ok(());
    }

    let sibling_tmp = build_staging_download_path(target);
    if let Err(e) = std::fs::copy(source, &sibling_tmp) {
        let _ = std::fs::remove_file(&sibling_tmp);
        return Err(format!("Failed to stage generated map: {e}"));
    }

    if let Err(e) = rename_replacing_target(&sibling_tmp, target) {
        let _ = std::fs::remove_file(&sibling_tmp);
        return Err(format!("Failed to install generated map: {e}"));
    }

    let _ = std::fs::remove_file(source);
    Ok(())
}

fn finalize_generator_download(
    success: bool,
    reported_path: Option<&Path>,
    staged_path: &Path,
    target_path: &Path,
) -> Result<(), String> {
    if !success {
        cleanup_download_artifacts(reported_path, staged_path, target_path);
        return Err("The download was interrupted.".to_string());
    }

    let candidate = reported_path
        .filter(|p| *p != target_path && p.is_file())
        .or_else(|| (staged_path != target_path && staged_path.is_file()).then_some(staged_path));

    let Some(source_path) = candidate else {
        cleanup_download_artifacts(reported_path, staged_path, target_path);
        return Err("The generated map file is missing or empty.".to_string());
    };

    let valid_file = std::fs::metadata(source_path)
        .map(|meta| meta.is_file() && meta.len() > 0)
        .unwrap_or(false);
    if !valid_file {
        cleanup_download_artifacts(reported_path, staged_path, target_path);
        return Err("The generated map file is missing or empty.".to_string());
    }

    if let Some(parent) = target_path.parent().filter(|p| !p.as_os_str().is_empty()) {
        if let Err(e) = std::fs::create_dir_all(parent) {
            cleanup_download_artifacts(reported_path, staged_path, target_path);
            return Err(format!("Failed to prepare map directory: {e}"));
        }
    }

    let promote_result = promote_file(source_path, target_path);
    cleanup_download_artifacts(reported_path, staged_path, target_path);
    promote_result
}

fn mark_generator_open(app: &AppHandle, slot_id: &str) -> Result<AppSettings, String> {
    let state = app.state::<AppState>();
    {
        let mut settings = state.settings.lock().map_err(|e| e.to_string())?;
        if !settings
            .active_storm_map_generator_windows
            .iter()
            .any(|id| id == slot_id)
        {
            settings
                .active_storm_map_generator_windows
                .push(slot_id.to_string());
        }
    }
    let updated = state.refresh_and_persist(app)?;
    let _ = app.emit("settings-updated", updated.clone());
    Ok(updated)
}

fn mark_generator_closed(app: &AppHandle, slot_id: &str) -> Result<AppSettings, String> {
    let state = app.state::<AppState>();
    {
        let mut settings = state.settings.lock().map_err(|e| e.to_string())?;
        settings
            .active_storm_map_generator_windows
            .retain(|id| id != slot_id);
    }
    let updated = state.refresh_and_persist(app)?;
    let _ = app.emit("settings-updated", updated.clone());
    Ok(updated)
}

pub fn open_generator_window(app: &AppHandle, slot_id: &str) -> Result<AppSettings, String> {
    let slot = find_map_slot(slot_id).ok_or_else(|| format!("Unknown map slot: {slot_id}"))?;
    let label = window_label_for_slot(&slot.id);

    if let Some(existing) = app.get_webview_window(&label) {
        let _ = existing.unminimize();
        let _ = existing.show();
        let _ = existing.set_focus();
        return mark_generator_open(app, &slot.id);
    }

    let state = app.state::<AppState>();
    let heroes_path = {
        let settings = state.settings.lock().map_err(|e| e.to_string())?;
        settings
            .heroes_path
            .clone()
            .ok_or_else(|| "Heroes of the Storm path is not configured.".to_string())?
    };

    let target_path = resolve_map_target_path(Path::new(&heroes_path), &slot);
    let url_str = format!(
        "https://{GENERATOR_HOST}/?type=INSTALLER&mapName={}",
        encode_query_value(&slot.name)
    );
    let parsed_url: tauri::Url = url_str
        .parse()
        .map_err(|e| format!("Invalid Storm Map Generator URL: {e}"))?;

    let app_for_nav = app.clone();
    let label_for_nav = label.clone();
    let app_for_download = app.clone();
    let app_for_new_win = app.clone();
    let app_for_close = app.clone();
    let slot_name = slot.name.clone();
    let slot_id_close = slot.id.clone();
    let label_for_download = label.clone();
    let target_for_download = target_path.clone();
    let pending_staging_path: Arc<Mutex<Option<PathBuf>>> = Arc::new(Mutex::new(None));
    let pending_staging_for_download = Arc::clone(&pending_staging_path);
    let pending_staging_for_close = Arc::clone(&pending_staging_path);

    let window = WebviewWindowBuilder::new(app, &label, WebviewUrl::External(parsed_url))
        .title(format!(
            "Try Mode 2.0 Installer - Storm Map Generator for {}",
            slot.name
        ))
        .inner_size(900.0, 650.0)
        .min_inner_size(640.0, 480.0)
        .background_color(Color(26, 9, 51, 255))
        .decorations(false)
        .resizable(true)
        .center()
        .initialization_script(GENERATOR_INIT_SCRIPT)
        .on_navigation(move |url| {
            if is_close_sentinel_url(url) {
                let app_handle = app_for_nav.clone();
                let win_label = label_for_nav.clone();
                tauri::async_runtime::spawn(async move {
                    if let Some(win) = app_handle.get_webview_window(&win_label) {
                        let _ = win.close();
                    }
                });
                return false;
            }
            is_allowed_generator_navigation(url)
        })
        .on_new_window(move |url, _features| {
            let _ = app_for_new_win
                .opener()
                .open_url(url.as_str(), None::<&str>);
            NewWindowResponse::Deny
        })
        .on_download(move |_webview, event| {
            match event {
                DownloadEvent::Requested { destination, .. } => {
                    if let Some(parent) = target_for_download.parent() {
                        let _ = std::fs::create_dir_all(parent);
                    }
                    let staging = build_staging_download_path(&target_for_download);
                    if let Ok(mut pending) = pending_staging_for_download.lock() {
                        if let Some(previous) = pending.replace(staging.clone()) {
                            let _ = std::fs::remove_file(previous);
                        }
                    }
                    *destination = staging;
                }
                DownloadEvent::Finished { path, success, .. } => {
                    let app_handle = app_for_download.clone();
                    let win_label = label_for_download.clone();
                    let slot_display = slot_name.clone();
                    let expected_target = target_for_download.clone();
                    let downloaded_path = path;
                    let staged_path = pending_staging_for_download
                        .lock()
                        .ok()
                        .and_then(|mut pending| pending.take())
                        .unwrap_or_else(|| build_staging_download_path(&expected_target));

                    // Dispatch off WebView2's COM callback thread to prevent close deadlocks.
                    tauri::async_runtime::spawn(async move {
                        let result = finalize_generator_download(
                            success,
                            downloaded_path.as_deref(),
                            &staged_path,
                            &expected_target,
                        );
                        let install_ok = result.is_ok();
                        let payload = match result {
                            Ok(()) => MapInstallFinishedPayload {
                                success: true,
                                message: format!(
                                    "The generated map has been successfully installed. Please launch {slot_display} in the game to use the map."
                                ),
                            },
                            Err(message) => MapInstallFinishedPayload {
                                success: false,
                                message,
                            },
                        };

                        let _ = app_handle.emit("stormmap-install-finished", payload);
                        if let Ok(updated) = app_handle
                            .state::<AppState>()
                            .refresh_and_persist(&app_handle)
                        {
                            let _ = app_handle.emit("settings-updated", updated);
                        }
                        if install_ok {
                            if let Some(gen_win) = app_handle.get_webview_window(&win_label) {
                                let _ = gen_win.close();
                            }
                        }
                    });
                }
                _ => {}
            }
            true
        })
        .build()
        .map_err(|e| format!("Failed to open Storm Map Generator window: {e}"))?;

    window.on_window_event(move |event| {
        if matches!(
            event,
            WindowEvent::CloseRequested { .. } | WindowEvent::Destroyed
        ) {
            let _ = mark_generator_closed(&app_for_close, &slot_id_close);
            if matches!(event, WindowEvent::Destroyed) {
                if let Ok(mut pending) = pending_staging_for_close.lock() {
                    if let Some(leftover) = pending.take() {
                        let _ = std::fs::remove_file(leftover);
                    }
                }
                if let Some(main_win) = app_for_close.get_webview_window("main") {
                    let _ = main_win.set_focus();
                }
            }
        }
    });

    let _ = window.show();
    let _ = window.set_focus();
    mark_generator_open(app, &slot.id)
}

pub fn close_generator_window(app: &AppHandle, slot_id: &str) -> Result<AppSettings, String> {
    let label = window_label_for_slot(slot_id);
    if let Some(win) = app.get_webview_window(&label) {
        let _ = win.close();
    }
    mark_generator_closed(app, slot_id)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encodes_query_values_safely() {
        assert_eq!(encode_query_value("Try Mode"), "Try%20Mode");
        assert_eq!(
            encode_query_value("Tutorial: Map Mechanic"),
            "Tutorial%3A%20Map%20Mechanic"
        );
        assert_eq!(encode_query_value("alpha_1-2.3~"), "alpha_1-2.3~");
    }

    #[test]
    fn builds_stable_window_label() {
        assert_eq!(
            window_label_for_slot("trymode"),
            "stormmap-generator-trymode"
        );
    }

    #[test]
    fn allows_generator_host_blob_downloads_and_about_blank_only() {
        let ok_urls = [
            "https://stormmap.jamiephan.net/?type=INSTALLER&mapName=Try%20Mode",
            "blob:https://stormmap.jamiephan.net/12345678-1234-1234-1234-123456789abc",
            "about:blank",
            "data:application/octet-stream;base64,AAAA",
        ];
        for raw in ok_urls {
            let parsed: tauri::Url = raw.parse().unwrap();
            assert!(
                is_allowed_generator_navigation(&parsed),
                "expected allowed URL: {raw}"
            );
        }

        let blocked_urls = [
            "https://example.com/",
            "blob:https://evil.example.com/1234",
            "file:///C:/Windows/System32/cmd.exe",
        ];
        for raw in blocked_urls {
            let parsed: tauri::Url = raw.parse().unwrap();
            assert!(
                !is_allowed_generator_navigation(&parsed),
                "expected blocked URL: {raw}"
            );
        }
    }

    #[test]
    fn detects_close_sentinel_url() {
        let sentinel: tauri::Url = "https://stormmap.jamiephan.net/__trymode_installer_close__"
            .parse()
            .unwrap();
        assert!(is_close_sentinel_url(&sentinel));

        let normal: tauri::Url = "https://stormmap.jamiephan.net/?type=INSTALLER"
            .parse()
            .unwrap();
        assert!(!is_close_sentinel_url(&normal));
    }

    #[test]
    fn finalize_promotes_staged_file_and_replaces_existing_target() {
        let dir = tempfile::TempDir::new().unwrap();
        let target = dir.path().join("trymode.stormmap");
        let staged = build_staging_download_path(&target);

        std::fs::write(&target, b"old-map-data").unwrap();
        std::fs::write(&staged, b"new-map-data").unwrap();

        let result = finalize_generator_download(true, None, &staged, &target);
        assert!(result.is_ok(), "expected Ok, got: {result:?}");
        assert_eq!(std::fs::read(&target).unwrap(), b"new-map-data");
        assert!(!staged.exists(), "staged file should be removed");
    }

    #[test]
    fn finalize_promotes_alternate_reported_path_and_cleans_up() {
        let dir = tempfile::TempDir::new().unwrap();
        let target_dir = dir.path().join("maps");
        let target = target_dir.join("trymode.stormmap");
        let staged = build_staging_download_path(&target);
        let reported = dir.path().join("webview-download.stormmap");

        std::fs::create_dir_all(&target_dir).unwrap();
        std::fs::write(&target, b"old-map-data").unwrap();
        std::fs::write(&staged, b"leftover-staged").unwrap();
        std::fs::write(&reported, b"reported-map-data").unwrap();

        let result = finalize_generator_download(true, Some(&reported), &staged, &target);
        assert!(result.is_ok(), "expected Ok, got: {result:?}");
        assert_eq!(std::fs::read(&target).unwrap(), b"reported-map-data");
        assert!(!reported.exists(), "reported file should be removed");
        assert!(!staged.exists(), "staged file should be cleaned up");
    }

    #[test]
    fn finalize_fails_when_staged_missing_and_preserves_existing_target() {
        let dir = tempfile::TempDir::new().unwrap();
        let target = dir.path().join("trymode.stormmap");
        let staged = build_staging_download_path(&target);

        std::fs::write(&target, b"existing-map-data").unwrap();

        let result = finalize_generator_download(true, None, &staged, &target);
        assert!(result.is_err(), "expected Err when staged file is missing");
        assert_eq!(std::fs::read(&target).unwrap(), b"existing-map-data");
    }

    #[test]
    fn finalize_fails_on_empty_staged_file_and_preserves_existing_target() {
        let dir = tempfile::TempDir::new().unwrap();
        let target = dir.path().join("trymode.stormmap");
        let staged = build_staging_download_path(&target);

        std::fs::write(&target, b"existing-map-data").unwrap();
        std::fs::write(&staged, b"").unwrap();

        let result = finalize_generator_download(true, Some(&staged), &staged, &target);
        assert!(result.is_err(), "expected Err for 0-byte download");
        assert!(!staged.exists(), "0-byte staging file should be deleted");
        assert_eq!(std::fs::read(&target).unwrap(), b"existing-map-data");
    }

    #[test]
    fn finalize_fails_when_download_unsuccessful_and_preserves_existing_target() {
        let dir = tempfile::TempDir::new().unwrap();
        let target = dir.path().join("trymode.stormmap");
        let staged = build_staging_download_path(&target);

        std::fs::write(&target, b"existing-map-data").unwrap();
        std::fs::write(&staged, b"partial-download").unwrap();

        let result = finalize_generator_download(false, Some(&staged), &staged, &target);
        assert!(result.is_err(), "expected Err when success is false");
        assert!(!staged.exists(), "staged file should be deleted on failure");
        assert_eq!(std::fs::read(&target).unwrap(), b"existing-map-data");
    }
}
