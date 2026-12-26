//! Settings store: the single owner of application settings.
//!
//! Settings come in three kinds, kept apart so only the first ever reaches disk:
//! - **Preferences**: user choices, persisted to `settings.json`.
//! - **Installed maps**: derived from the Heroes folder, rescanned on every change.
//! - **Runtime state**: open Storm Map Generator windows, app name, platform; never persisted.
//!
//! Every change goes through [`SettingsStore::update`], which holds the lock for the whole
//! operation, validates, persists preferences only when they changed, bumps the snapshot
//! revision, and notifies the [`SettingsListener`] exactly once per effective change.

use crate::atomic_fs::write_atomically;
use crate::bnet::{validate_heroes_path, DetectionSource};
use crate::language::Language;
use crate::maps::scan_installed_maps;
use rust_i18n::t;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

const SETTINGS_FILE_NAME: &str = "settings.json";
const APP_NAME: &str = "Try Mode 2.0 Installer";

/// User choices persisted across launches.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct Preferences {
    pub heroes_path: Option<String>,
    pub heroes_path_source: Option<DetectionSource>,
    pub show_storm_map_generator: bool,
    pub skip_heroes_path_check: bool,
    pub show_confirm_deleted_map: bool,
    pub map_filter_text: String,
    pub language: Language,
}

impl Default for Preferences {
    fn default() -> Self {
        Self {
            heroes_path: None,
            heroes_path_source: None,
            show_storm_map_generator: true,
            skip_heroes_path_check: false,
            show_confirm_deleted_map: true,
            map_filter_text: String::new(),
            language: Language::system(),
        }
    }
}

/// Snapshot of all settings sent to the frontend. `revision` increases with every change so
/// the frontend can drop snapshots that arrive out of order.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    #[serde(flatten)]
    pub preferences: Preferences,
    pub installed_maps: Vec<String>,
    pub active_storm_map_generator_windows: Vec<String>,
    pub app_name: String,
    pub platform: String,
    pub revision: u64,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SettingsPatch {
    pub show_storm_map_generator: Option<bool>,
    pub skip_heroes_path_check: Option<bool>,
    pub show_confirm_deleted_map: Option<bool>,
    pub map_filter_text: Option<String>,
    pub language: Option<Language>,
}

impl SettingsPatch {
    pub fn apply_to(self, prefs: &mut Preferences) {
        let set = |slot: &mut bool, value: Option<bool>| {
            if let Some(v) = value {
                *slot = v;
            }
        };
        set(
            &mut prefs.show_storm_map_generator,
            self.show_storm_map_generator,
        );
        set(
            &mut prefs.skip_heroes_path_check,
            self.skip_heroes_path_check,
        );
        set(
            &mut prefs.show_confirm_deleted_map,
            self.show_confirm_deleted_map,
        );
        if let Some(v) = self.map_filter_text {
            prefs.map_filter_text = v;
        }
        if let Some(v) = self.language {
            prefs.language = v;
        }
    }
}

/// The mutable part of settings handed to [`SettingsStore::update`] closures.
#[derive(Debug, Clone)]
pub struct SettingsDraft {
    pub preferences: Preferences,
    pub generator_windows: Vec<String>,
}

impl SettingsDraft {
    /// Sets the Heroes path chosen by the user, rejecting folders that don't look like a
    /// Heroes installation unless folder validation is skipped.
    pub fn select_heroes_folder(&mut self, selected: &Path) -> Result<(), String> {
        let selected_str = selected.to_string_lossy().to_string();
        if !self.preferences.skip_heroes_path_check && !validate_heroes_path(selected) {
            return Err(t!("error.invalid_heroes_folder", path = selected_str).into_owned());
        }
        self.preferences.heroes_path = Some(selected_str);
        self.preferences.heroes_path_source = None;
        Ok(())
    }

    pub fn set_detected_heroes_path(&mut self, path: String, source: Option<DetectionSource>) {
        self.preferences.heroes_path = Some(path);
        self.preferences.heroes_path_source = source;
    }

    pub fn set_generator_open(&mut self, slot_id: &str, open: bool) {
        self.generator_windows.retain(|id| id != slot_id);
        if open {
            self.generator_windows.push(slot_id.to_string());
        }
    }
}

/// Receives every settings snapshot that differs from the previous one.
pub trait SettingsListener: Send + Sync {
    fn settings_changed(&self, snapshot: &AppSettings);
}

struct StoreState {
    preferences: Preferences,
    installed_maps: Vec<String>,
    generator_windows: Vec<String>,
    revision: u64,
}

impl StoreState {
    fn snapshot(&self) -> AppSettings {
        AppSettings {
            preferences: self.preferences.clone(),
            installed_maps: self.installed_maps.clone(),
            active_storm_map_generator_windows: self.generator_windows.clone(),
            app_name: APP_NAME.to_string(),
            platform: current_platform().to_string(),
            revision: self.revision,
        }
    }
}

pub struct SettingsStore {
    state: Mutex<StoreState>,
    config_dir: PathBuf,
    listener: Box<dyn SettingsListener>,
}

impl SettingsStore {
    /// Loads preferences from `config_dir`, validates them against disk, and writes the
    /// normalized file back. A failed write is reported but does not prevent startup.
    pub fn open(config_dir: PathBuf, listener: impl SettingsListener + 'static) -> Self {
        let mut preferences = load_preferences(&config_dir);
        let installed_maps = sanitize(&mut preferences);
        if let Err(err) = save_preferences(&config_dir, &preferences) {
            eprintln!("Warning: failed to persist initial settings: {err}");
        }
        Self {
            state: Mutex::new(StoreState {
                preferences,
                installed_maps,
                generator_windows: Vec::new(),
                revision: 1,
            }),
            config_dir,
            listener: Box::new(listener),
        }
    }

    pub fn snapshot(&self) -> Result<AppSettings, String> {
        Ok(self.lock()?.snapshot())
    }

    /// Re-validates the Heroes path and rescans installed maps, e.g. after a map file changed.
    pub fn refresh(&self) -> Result<AppSettings, String> {
        self.update(|_| Ok(())).map(|((), snapshot)| snapshot)
    }

    /// Applies `change` atomically. If `change` or persisting fails, nothing is committed and
    /// no snapshot is emitted.
    pub fn update<R>(
        &self,
        change: impl FnOnce(&mut SettingsDraft) -> Result<R, String>,
    ) -> Result<(R, AppSettings), String> {
        let mut state = self.lock()?;
        let mut draft = SettingsDraft {
            preferences: state.preferences.clone(),
            generator_windows: state.generator_windows.clone(),
        };
        let output = change(&mut draft)?;
        let installed_maps = sanitize(&mut draft.preferences);

        let preferences_changed = draft.preferences != state.preferences;
        if preferences_changed {
            save_preferences(&self.config_dir, &draft.preferences)?;
        }
        let changed = preferences_changed
            || installed_maps != state.installed_maps
            || draft.generator_windows != state.generator_windows;

        if changed {
            state.preferences = draft.preferences;
            state.installed_maps = installed_maps;
            state.generator_windows = draft.generator_windows;
            state.revision += 1;
        }
        let snapshot = state.snapshot();
        if changed {
            // Emitted under the lock so listeners observe revisions in order.
            self.listener.settings_changed(&snapshot);
        }
        Ok((output, snapshot))
    }

    pub fn heroes_path(&self) -> Result<PathBuf, String> {
        self.lock()?
            .preferences
            .heroes_path
            .as_ref()
            .map(PathBuf::from)
            .ok_or_else(|| t!("error.heroes_path_missing").into_owned())
    }

    fn lock(&self) -> Result<std::sync::MutexGuard<'_, StoreState>, String> {
        self.state.lock().map_err(|e| e.to_string())
    }
}

pub fn current_platform() -> &'static str {
    if cfg!(windows) {
        "windows"
    } else if cfg!(target_os = "macos") {
        "macos"
    } else {
        "linux"
    }
}

fn settings_file_path(config_dir: &Path) -> PathBuf {
    config_dir.join(SETTINGS_FILE_NAME)
}

/// Older versions persisted the whole snapshot; unknown fields are ignored and missing ones
/// take their defaults.
fn load_preferences(config_dir: &Path) -> Preferences {
    std::fs::read_to_string(settings_file_path(config_dir))
        .ok()
        .and_then(|raw| serde_json::from_str::<Preferences>(&raw).ok())
        .unwrap_or_default()
}

fn save_preferences(config_dir: &Path, prefs: &Preferences) -> Result<(), String> {
    let json = serde_json::to_string_pretty(prefs)
        .map_err(|e| t!("error.save_settings", error = e).into_owned())?;
    write_atomically(&settings_file_path(config_dir), json.as_bytes())
        .map_err(|e| t!("error.save_settings", error = e).into_owned())
}

/// Clears a Heroes path that no longer points at a usable folder and returns the installed
/// maps found under the remaining path.
fn sanitize(prefs: &mut Preferences) -> Vec<String> {
    let usable = prefs.heroes_path.as_deref().is_some_and(|raw| {
        let path = Path::new(raw);
        path.is_dir() && (prefs.skip_heroes_path_check || validate_heroes_path(path))
    });
    if !usable {
        prefs.heroes_path = None;
        prefs.heroes_path_source = None;
        return Vec::new();
    }
    prefs
        .heroes_path
        .as_deref()
        .map(|p| scan_installed_maps(Path::new(p)))
        .unwrap_or_default()
}

#[cfg(test)]
pub(crate) mod test_support {
    use super::*;
    use std::sync::Arc;

    /// Listener that records every snapshot it receives.
    #[derive(Clone, Default)]
    pub struct RecordingListener(pub Arc<Mutex<Vec<AppSettings>>>);

    impl RecordingListener {
        pub fn events(&self) -> Vec<AppSettings> {
            self.0.lock().unwrap().clone()
        }
    }

    impl SettingsListener for RecordingListener {
        fn settings_changed(&self, snapshot: &AppSettings) {
            self.0.lock().unwrap().push(snapshot.clone());
        }
    }

    pub fn write_settings_file(config_dir: &Path, json: &str) {
        std::fs::create_dir_all(config_dir).unwrap();
        std::fs::write(config_dir.join(SETTINGS_FILE_NAME), json).unwrap();
    }

    pub fn read_settings_file(config_dir: &Path) -> serde_json::Value {
        serde_json::from_str(&std::fs::read_to_string(config_dir.join(SETTINGS_FILE_NAME)).unwrap())
            .unwrap()
    }
}

#[cfg(test)]
mod tests {
    use super::test_support::*;
    use super::*;
    use crate::maps::test_support::{create_valid_heroes_dir, install_fake_map};
    use std::fs;
    use tempfile::TempDir;

    struct Fixture {
        tmp: TempDir,
        listener: RecordingListener,
    }

    impl Fixture {
        fn new() -> Self {
            Self {
                tmp: TempDir::new().unwrap(),
                listener: RecordingListener::default(),
            }
        }

        fn config_dir(&self) -> PathBuf {
            self.tmp.path().join("config")
        }

        fn heroes_dir(&self) -> PathBuf {
            let dir = self.tmp.path().join("Heroes of the Storm");
            create_valid_heroes_dir(&dir);
            dir
        }

        fn open(&self) -> SettingsStore {
            SettingsStore::open(self.config_dir(), self.listener.clone())
        }
    }

    fn path_string(p: &Path) -> String {
        p.to_string_lossy().to_string()
    }

    #[test]
    fn defaults_show_storm_map_generator_and_description() {
        let prefs = Preferences::default();
        assert!(prefs.show_storm_map_generator);
    }

    #[test]
    fn open_loads_legacy_snapshot_file_and_ignores_runtime_fields() {
        let fx = Fixture::new();
        let heroes = fx.heroes_dir();
        install_fake_map(&heroes, "trymode");
        write_settings_file(
            &fx.config_dir(),
            &serde_json::json!({
                "appName": "Old Name",
                "heroesPath": path_string(&heroes),
                "showStormMapGenerator": false,
                "installedMaps": ["veteran"],
                "activeStormMapGeneratorWindows": ["trymode"],
                "platform": "linux",
                "mapFilterText": "Alterac"
            })
            .to_string(),
        );

        let snapshot = fx.open().snapshot().unwrap();

        assert!(!snapshot.preferences.show_storm_map_generator);
        assert_eq!(snapshot.preferences.map_filter_text, "Alterac");
        assert!(
            snapshot.preferences.show_confirm_deleted_map,
            "missing field defaults"
        );
        assert_eq!(snapshot.installed_maps, vec!["trymode"]);
        assert!(snapshot.active_storm_map_generator_windows.is_empty());
        assert_eq!(snapshot.app_name, APP_NAME);
        assert_eq!(snapshot.platform, current_platform());

        let persisted = read_settings_file(&fx.config_dir());
        assert!(persisted.get("installedMaps").is_none());
        assert!(persisted.get("activeStormMapGeneratorWindows").is_none());
        assert!(persisted.get("appName").is_none());
    }

    #[test]
    fn language_is_persisted_and_unknown_values_keep_other_settings() {
        let fx = Fixture::new();
        write_settings_file(
            &fx.config_dir(),
            r#"{ "language": "xx", "mapFilterText": "Alterac" }"#,
        );
        let store = fx.open();
        let before = store.snapshot().unwrap().preferences;
        assert_eq!(before.language, Language::En);
        assert_eq!(before.map_filter_text, "Alterac");

        let patch: SettingsPatch = serde_json::from_str(r#"{ "language": "es-ES" }"#).unwrap();
        store
            .update(|d| {
                patch.apply_to(&mut d.preferences);
                Ok(())
            })
            .unwrap();

        assert_eq!(read_settings_file(&fx.config_dir())["language"], "es-ES");
        assert_eq!(
            fx.open().snapshot().unwrap().preferences.language,
            Language::EsEs
        );
    }

    #[test]
    fn open_clears_invalid_heroes_path_unless_skip_check_enabled() {
        let fx = Fixture::new();
        let not_heroes = fx.tmp.path().join("NotHeroes");
        fs::create_dir_all(&not_heroes).unwrap();

        write_settings_file(
            &fx.config_dir(),
            &serde_json::json!({ "heroesPath": path_string(&not_heroes), "heroesPathSource": "agentApi" })
                .to_string(),
        );
        let snapshot = fx.open().snapshot().unwrap();
        assert!(snapshot.preferences.heroes_path.is_none());
        assert!(snapshot.preferences.heroes_path_source.is_none());

        write_settings_file(
            &fx.config_dir(),
            &serde_json::json!({ "heroesPath": path_string(&not_heroes), "skipHeroesPathCheck": true })
                .to_string(),
        );
        assert!(fx
            .open()
            .snapshot()
            .unwrap()
            .preferences
            .heroes_path
            .is_some());
    }

    #[test]
    fn update_persists_preferences_and_emits_once_per_change() {
        let fx = Fixture::new();
        let store = fx.open();
        let initial = store.snapshot().unwrap().revision;

        let ((), snapshot) = store
            .update(|d| {
                SettingsPatch {
                    show_confirm_deleted_map: Some(false),
                    map_filter_text: Some("Try".into()),
                    ..Default::default()
                }
                .apply_to(&mut d.preferences);
                Ok(())
            })
            .unwrap();

        assert!(!snapshot.preferences.show_confirm_deleted_map);
        assert_eq!(snapshot.revision, initial + 1);
        assert_eq!(fx.listener.events(), vec![snapshot]);
        assert_eq!(read_settings_file(&fx.config_dir())["mapFilterText"], "Try");
    }

    #[test]
    fn update_that_changes_nothing_emits_nothing() {
        let fx = Fixture::new();
        let store = fx.open();
        let before = store.snapshot().unwrap();

        let snapshot = store.refresh().unwrap();
        store
            .update(|d| {
                d.set_generator_open("trymode", false);
                Ok(())
            })
            .unwrap();

        assert_eq!(snapshot, before);
        assert!(fx.listener.events().is_empty());
    }

    #[test]
    fn generator_windows_are_emitted_but_never_persisted() {
        let fx = Fixture::new();
        let store = fx.open();
        let file_before = read_settings_file(&fx.config_dir());

        let ((), opened) = store
            .update(|d| {
                d.set_generator_open("trymode", true);
                d.set_generator_open("trymode", true);
                Ok(())
            })
            .unwrap();
        assert_eq!(opened.active_storm_map_generator_windows, vec!["trymode"]);

        let ((), closed) = store
            .update(|d| {
                d.set_generator_open("trymode", false);
                Ok(())
            })
            .unwrap();
        assert!(closed.active_storm_map_generator_windows.is_empty());

        // Closing again (CloseRequested then Destroyed) is a no-op.
        store
            .update(|d| {
                d.set_generator_open("trymode", false);
                Ok(())
            })
            .unwrap();

        assert_eq!(fx.listener.events(), vec![opened, closed]);
        assert_eq!(read_settings_file(&fx.config_dir()), file_before);
    }

    #[test]
    fn refresh_picks_up_maps_installed_on_disk() {
        let fx = Fixture::new();
        let heroes = fx.heroes_dir();
        let store = fx.open();
        store.update(|d| d.select_heroes_folder(&heroes)).unwrap();
        assert!(store.snapshot().unwrap().installed_maps.is_empty());

        install_fake_map(&heroes, "veteran");
        let snapshot = store.refresh().unwrap();

        assert_eq!(snapshot.installed_maps, vec!["veteran"]);
        assert_eq!(fx.listener.events().last(), Some(&snapshot));
    }

    #[test]
    fn failed_change_commits_nothing_and_emits_nothing() {
        let fx = Fixture::new();
        let store = fx.open();
        let before = store.snapshot().unwrap();
        let not_heroes = fx.tmp.path().join("NotHeroes");
        fs::create_dir_all(&not_heroes).unwrap();

        let err = store
            .update(|d| {
                d.preferences.show_confirm_deleted_map = false;
                d.select_heroes_folder(&not_heroes)
            })
            .unwrap_err();

        assert!(err.contains("not a valid Heroes of the Storm installation folder"));
        assert_eq!(store.snapshot().unwrap(), before);
        assert!(fx.listener.events().is_empty());
    }

    #[test]
    fn failed_save_commits_nothing_and_emits_nothing() {
        let tmp = TempDir::new().unwrap();
        let blocker = tmp.path().join("not-a-directory");
        fs::write(&blocker, b"occupied").unwrap();
        let listener = RecordingListener::default();
        let store = SettingsStore::open(blocker, listener.clone());
        let before = store.snapshot().unwrap();

        let result = store.update(|d| {
            d.preferences.show_confirm_deleted_map = false;
            Ok(())
        });

        assert!(result.is_err());
        assert_eq!(store.snapshot().unwrap(), before);
        assert!(listener.events().is_empty());
    }

    #[test]
    fn select_heroes_folder_respects_skip_check_and_clears_source() {
        let fx = Fixture::new();
        let store = fx.open();
        let not_heroes = fx.tmp.path().join("NotHeroes");
        fs::create_dir_all(&not_heroes).unwrap();

        store
            .update(|d| {
                d.preferences.skip_heroes_path_check = true;
                d.set_detected_heroes_path(
                    path_string(&not_heroes),
                    Some(DetectionSource::AgentApi),
                );
                Ok(())
            })
            .unwrap();
        let ((), snapshot) = store
            .update(|d| d.select_heroes_folder(&not_heroes))
            .unwrap();

        assert_eq!(
            snapshot.preferences.heroes_path.as_deref(),
            Some(path_string(&not_heroes).as_str())
        );
        assert!(snapshot.preferences.heroes_path_source.is_none());
    }

    #[test]
    fn heroes_path_errors_until_configured() {
        let fx = Fixture::new();
        let heroes = fx.heroes_dir();
        let store = fx.open();
        assert!(store.heroes_path().is_err());

        store
            .update(|d| {
                d.set_detected_heroes_path(path_string(&heroes), Some(DetectionSource::ProductDb));
                Ok(())
            })
            .unwrap();
        assert_eq!(store.heroes_path().unwrap(), heroes);
    }

    #[test]
    fn snapshot_serializes_flat_camel_case() {
        let fx = Fixture::new();
        let json = serde_json::to_value(fx.open().snapshot().unwrap()).unwrap();
        for key in [
            "heroesPath",
            "showConfirmDeletedMap",
            "installedMaps",
            "activeStormMapGeneratorWindows",
            "appName",
            "platform",
            "revision",
        ] {
            assert!(json.get(key).is_some(), "missing {key}");
        }
        assert!(json.get("preferences").is_none());
    }
}
