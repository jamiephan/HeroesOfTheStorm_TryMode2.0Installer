use crate::maps::{find_map_slot, resolve_map_target_path};
use crate::settings::AppSettings;
use crate::AppState;
use serde::Serialize;
use std::path::Path;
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

    let window = WebviewWindowBuilder::new(app, &label, WebviewUrl::External(parsed_url))
        .title(format!(
            "Try Mode 2.0 Installer - Storm Map Generator for {}",
            slot.name
        ))
        .inner_size(900.0, 650.0)
        .min_inner_size(640.0, 480.0)
        .background_color(Color(26, 9, 51, 255))
        .decorations(true)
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
                    *destination = target_for_download.clone();
                }
                DownloadEvent::Finished { path, success, .. } => {
                    let app_handle = app_for_download.clone();
                    let win_label = label_for_download.clone();
                    let slot_display = slot_name.clone();
                    let expected_target = target_for_download.clone();
                    let downloaded_path = path;

                    // Dispatch off WebView2's COM callback thread to prevent close deadlocks.
                    tauri::async_runtime::spawn(async move {
                        let install_ok = if success {
                            if let Some(actual_path) = downloaded_path {
                                if actual_path != expected_target && actual_path.is_file() {
                                    if let Some(parent) = expected_target.parent() {
                                        let _ = std::fs::create_dir_all(parent);
                                    }
                                    let copied =
                                        std::fs::copy(&actual_path, &expected_target).is_ok();
                                    if copied {
                                        let _ = std::fs::remove_file(&actual_path);
                                    }
                                    copied
                                } else {
                                    expected_target.is_file()
                                }
                            } else {
                                expected_target.is_file()
                            }
                        } else {
                            false
                        };

                        let payload = if install_ok {
                            MapInstallFinishedPayload {
                                success: true,
                                message: format!(
                                    "The generated map has been successfully installed. Please launch {slot_display} in the game to use the map."
                                ),
                            }
                        } else {
                            MapInstallFinishedPayload {
                                success: false,
                                message: "The download was interrupted.".to_string(),
                            }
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
}
