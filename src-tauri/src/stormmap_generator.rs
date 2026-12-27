use crate::atomic_fs::{move_atomically, StagedFile};
use crate::language::Language;
use crate::maps::SlotLocation;
use crate::settings::AppSettings;
use crate::AppState;
use rust_i18n::t;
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

fn generator_url(map_name: &str, language: Language) -> String {
    format!(
        "https://{GENERATOR_HOST}/?type=INSTALLER&mapName={}&locale={}",
        encode_query_value(map_name),
        language.code()
    )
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

/// Tracks the single in-flight download of one generator window, independent of Tauri.
///
/// The webview asks where to save (`on_requested`), later reports completion
/// (`on_finished`), and the window may close at any point (`on_closed`). The staging file is
/// held as a [`StagedFile`], so replacing or dropping it always deletes the leftover.
#[derive(Debug)]
pub(crate) struct GeneratorDownloadSession {
    target: PathBuf,
    pending: Option<StagedFile>,
}

impl GeneratorDownloadSession {
    pub(crate) fn new(target: PathBuf) -> Self {
        Self {
            target,
            pending: None,
        }
    }

    /// Returns the staging path the webview should download to. A previous unfinished
    /// staging file is discarded.
    pub(crate) fn on_requested(&mut self) -> PathBuf {
        if let Some(parent) = self.target.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        let staged = StagedFile::beside(&self.target);
        let path = staged.path().to_path_buf();
        self.pending = Some(staged);
        path
    }

    /// Hands the finished download over for installation. Cheap; the file work happens in
    /// [`FinishedDownload::install`] so it can run off the webview callback thread.
    pub(crate) fn on_finished(
        &mut self,
        success: bool,
        reported: Option<PathBuf>,
    ) -> FinishedDownload {
        FinishedDownload {
            success,
            reported,
            staged: self.pending.take(),
            target: self.target.clone(),
        }
    }

    pub(crate) fn on_closed(&mut self) {
        self.pending = None;
    }
}

#[derive(Debug)]
pub(crate) struct FinishedDownload {
    success: bool,
    reported: Option<PathBuf>,
    staged: Option<StagedFile>,
    target: PathBuf,
}

impl FinishedDownload {
    /// Installs the downloaded map over the slot target. The existing target is untouched on
    /// any failure, and no staging or reported download file is left behind.
    pub(crate) fn install(self) -> Result<(), String> {
        let Self {
            success,
            reported,
            staged,
            target,
        } = self;
        let staged_path = staged.as_ref().map(|s| s.path().to_path_buf());
        // A download the webview put somewhere other than our staging file.
        let foreign = reported.filter(|p| *p != target && Some(p) != staged_path.as_ref());
        let discard_foreign = |p: &Option<PathBuf>| {
            if let Some(p) = p {
                let _ = std::fs::remove_file(p);
            }
        };

        if !success {
            discard_foreign(&foreign);
            return Err(t!("error.download_interrupted").into_owned());
        }

        let non_empty = |p: &Path| std::fs::metadata(p).is_ok_and(|m| m.is_file() && m.len() > 0);

        if let Some(source) = foreign.as_deref().filter(|p| p.is_file()) {
            let result = if non_empty(source) {
                move_atomically(source, &target)
                    .map_err(|e| t!("error.install_generated", error = e).into_owned())
            } else {
                Err(t!("error.generated_empty").into_owned())
            };
            discard_foreign(&foreign);
            return result;
        }

        match staged {
            Some(staged) if non_empty(staged.path()) => staged
                .commit()
                .map_err(|e| t!("error.install_generated", error = e).into_owned()),
            _ => Err(t!("error.generated_empty").into_owned()),
        }
    }
}

fn update_generator_open(
    app: &AppHandle,
    slot_id: &str,
    open: bool,
) -> Result<AppSettings, String> {
    app.state::<AppState>()
        .settings
        .update(|d| {
            d.set_generator_open(slot_id, open);
            Ok(())
        })
        .map(|((), snapshot)| snapshot)
}

fn install_finished_payload(
    result: Result<(), String>,
    slot_name: &str,
) -> MapInstallFinishedPayload {
    match result {
        Ok(()) => MapInstallFinishedPayload {
            success: true,
            message: t!("map.generated_installed", slot = slot_name).into_owned(),
        },
        Err(message) => MapInstallFinishedPayload {
            success: false,
            message,
        },
    }
}

pub fn open_generator_window(app: &AppHandle, slot_id: &str) -> Result<AppSettings, String> {
    let state = app.state::<AppState>();
    let location = SlotLocation::resolve(&state.settings.heroes_path()?, slot_id)?;
    let slot = location.slot.clone();
    let label = window_label_for_slot(&slot.id);

    if let Some(existing) = app.get_webview_window(&label) {
        let _ = existing.unminimize();
        let _ = existing.show();
        let _ = existing.set_focus();
        return update_generator_open(app, &slot.id, true);
    }

    let language = state.settings.snapshot()?.preferences.language;
    let parsed_url: tauri::Url = generator_url(&slot.name, language)
        .parse()
        .map_err(|e| t!("error.generator_url", error = e).into_owned())?;

    let session = Arc::new(Mutex::new(GeneratorDownloadSession::new(
        location.target().to_path_buf(),
    )));
    let session_for_download = Arc::clone(&session);
    let session_for_close = Arc::clone(&session);
    let app_for_nav = app.clone();
    let app_for_new_win = app.clone();
    let app_for_download = app.clone();
    let app_for_close = app.clone();
    let label_for_nav = label.clone();
    let label_for_download = label.clone();
    let slot_name = slot.name.clone();
    let slot_id_close = slot.id.clone();

    let window = WebviewWindowBuilder::new(app, &label, WebviewUrl::External(parsed_url))
        .title(t!("generator.window_title", slot = slot.name))
        // Same fixed size as the main window in `tauri.conf.json`; shrinks to fit small screens.
        .inner_size(768.0, 960.0)
        .min_inner_size(768.0, 576.0)
        .prevent_overflow()
        .maximizable(false)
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
            let Ok(mut session) = session_for_download.lock() else {
                return false;
            };
            match event {
                DownloadEvent::Requested { destination, .. } => {
                    *destination = session.on_requested();
                }
                DownloadEvent::Finished { path, success, .. } => {
                    let finished = session.on_finished(success, path);
                    let app_handle = app_for_download.clone();
                    let win_label = label_for_download.clone();
                    let slot_display = slot_name.clone();

                    // Dispatch off WebView2's COM callback thread to prevent close deadlocks.
                    tauri::async_runtime::spawn(async move {
                        let result = finished.install();
                        let install_ok = result.is_ok();
                        let _ = app_handle.emit(
                            "stormmap-install-finished",
                            install_finished_payload(result, &slot_display),
                        );
                        let _ = app_handle.state::<AppState>().settings.refresh();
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
        .map_err(|e| t!("error.open_generator", error = e).into_owned())?;

    window.on_window_event(move |event| {
        if matches!(
            event,
            WindowEvent::CloseRequested { .. } | WindowEvent::Destroyed
        ) {
            // Idempotent: the store only emits when the window list actually changes.
            let _ = update_generator_open(&app_for_close, &slot_id_close, false);
            if matches!(event, WindowEvent::Destroyed) {
                if let Ok(mut session) = session_for_close.lock() {
                    session.on_closed();
                }
                if let Some(main_win) = app_for_close.get_webview_window("main") {
                    let _ = main_win.set_focus();
                }
            }
        }
    });

    let _ = window.show();
    let _ = window.set_focus();
    update_generator_open(app, &slot.id, true)
}

pub fn close_generator_window(app: &AppHandle, slot_id: &str) -> Result<AppSettings, String> {
    let label = window_label_for_slot(slot_id);
    if let Some(win) = app.get_webview_window(&label) {
        let _ = win.close();
    }
    update_generator_open(app, slot_id, false)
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
    fn generator_url_carries_map_name_and_locale() {
        assert_eq!(
            generator_url("Try Mode", Language::Ko),
            "https://stormmap.jamiephan.net/?type=INSTALLER&mapName=Try%20Mode&locale=kokr"
        );

        let url: tauri::Url = generator_url("教學：新手", Language::ZhTw).parse().unwrap();
        let query: Vec<_> = url.query_pairs().into_owned().collect();
        assert!(query.contains(&("mapName".into(), "教學：新手".into())));
        assert!(query.contains(&("locale".into(), "zhtw".into())));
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

    use std::fs;
    use tempfile::TempDir;

    fn leftovers(dir: &Path) -> Vec<String> {
        let mut names: Vec<String> = fs::read_dir(dir)
            .unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().to_string())
            .collect();
        names.sort();
        names
    }

    fn session_with_existing_target(tmp: &TempDir) -> (GeneratorDownloadSession, PathBuf) {
        let target = tmp.path().join("maps").join("trymode.stormmap");
        fs::create_dir_all(target.parent().unwrap()).unwrap();
        fs::write(&target, b"old-map-data").unwrap();
        (GeneratorDownloadSession::new(target.clone()), target)
    }

    #[test]
    fn installs_staged_download_over_existing_target() {
        let tmp = TempDir::new().unwrap();
        let (mut session, target) = session_with_existing_target(&tmp);

        let staging = session.on_requested();
        fs::write(&staging, b"new-map-data").unwrap();
        session.on_finished(true, Some(staging)).install().unwrap();

        assert_eq!(fs::read(&target).unwrap(), b"new-map-data");
        assert_eq!(
            leftovers(target.parent().unwrap()),
            vec!["trymode.stormmap"]
        );
    }

    #[test]
    fn installs_download_reported_at_a_different_path_and_cleans_both() {
        let tmp = TempDir::new().unwrap();
        let (mut session, target) = session_with_existing_target(&tmp);
        let reported = tmp.path().join("webview-download.stormmap");

        let staging = session.on_requested();
        fs::write(&staging, b"leftover-staged").unwrap();
        fs::write(&reported, b"reported-map-data").unwrap();
        session
            .on_finished(true, Some(reported.clone()))
            .install()
            .unwrap();

        assert_eq!(fs::read(&target).unwrap(), b"reported-map-data");
        assert!(!reported.exists());
        assert_eq!(
            leftovers(target.parent().unwrap()),
            vec!["trymode.stormmap"]
        );
    }

    #[test]
    fn second_request_discards_first_staging_file() {
        let tmp = TempDir::new().unwrap();
        let (mut session, target) = session_with_existing_target(&tmp);

        let first = session.on_requested();
        fs::write(&first, b"abandoned").unwrap();
        let second = session.on_requested();
        assert_ne!(first, second);
        assert!(!first.exists());

        fs::write(&second, b"second-map").unwrap();
        session.on_finished(true, Some(second)).install().unwrap();
        assert_eq!(fs::read(&target).unwrap(), b"second-map");
        assert_eq!(
            leftovers(target.parent().unwrap()),
            vec!["trymode.stormmap"]
        );
    }

    #[test]
    fn finished_without_request_fails_and_keeps_target() {
        let tmp = TempDir::new().unwrap();
        let (mut session, target) = session_with_existing_target(&tmp);

        let err = session.on_finished(true, None).install().unwrap_err();

        assert!(err.contains("missing or empty"));
        assert_eq!(fs::read(&target).unwrap(), b"old-map-data");
    }

    #[test]
    fn empty_download_fails_cleans_staging_and_keeps_target() {
        let tmp = TempDir::new().unwrap();
        let (mut session, target) = session_with_existing_target(&tmp);

        let staging = session.on_requested();
        fs::write(&staging, b"").unwrap();
        let err = session
            .on_finished(true, Some(staging))
            .install()
            .unwrap_err();

        assert!(err.contains("missing or empty"));
        assert_eq!(fs::read(&target).unwrap(), b"old-map-data");
        assert_eq!(
            leftovers(target.parent().unwrap()),
            vec!["trymode.stormmap"]
        );
    }

    #[test]
    fn interrupted_download_fails_cleans_staging_and_keeps_target() {
        let tmp = TempDir::new().unwrap();
        let (mut session, target) = session_with_existing_target(&tmp);

        let staging = session.on_requested();
        fs::write(&staging, b"partial-download").unwrap();
        let err = session
            .on_finished(false, Some(staging))
            .install()
            .unwrap_err();

        assert!(err.contains("interrupted"));
        assert_eq!(fs::read(&target).unwrap(), b"old-map-data");
        assert_eq!(
            leftovers(target.parent().unwrap()),
            vec!["trymode.stormmap"]
        );
    }

    #[test]
    fn closing_mid_download_removes_staging_file() {
        let tmp = TempDir::new().unwrap();
        let (mut session, target) = session_with_existing_target(&tmp);

        let staging = session.on_requested();
        fs::write(&staging, b"partial").unwrap();
        session.on_closed();

        assert!(!staging.exists());
        assert_eq!(fs::read(&target).unwrap(), b"old-map-data");
    }

    #[test]
    fn install_finished_payload_names_the_slot() {
        let ok = install_finished_payload(Ok(()), "Try Mode");
        assert!(ok.success);
        assert!(ok.message.contains("launch Try Mode"));

        let err = install_finished_payload(Err("boom".into()), "Try Mode");
        assert!(!err.success);
        assert_eq!(err.message, "boom");
    }
}
