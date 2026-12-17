use crate::bnet::{validate_heroes_path, DetectionSource};
use crate::maps::scan_installed_maps;
use serde::{Deserialize, Serialize};
use std::io::Write;
use std::path::{Path, PathBuf};

const SETTINGS_FILE_NAME: &str = "settings.json";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub app_name: String,
    pub heroes_path: Option<String>,
    pub heroes_path_source: Option<DetectionSource>,
    pub show_storm_map_generator: bool,
    pub show_more_settings: bool,
    pub skip_heroes_path_check: bool,
    pub show_storm_map_generator_description: bool,
    pub show_map_install_description: bool,
    pub show_confirm_deleted_map: bool,
    pub installed_maps: Vec<String>,
    pub active_storm_map_generator_windows: Vec<String>,
    pub platform: String,
    pub map_filter_text: String,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            app_name: "Try Mode 2.0 Installer".to_string(),
            heroes_path: None,
            heroes_path_source: None,
            show_storm_map_generator: true,
            show_more_settings: false,
            skip_heroes_path_check: false,
            show_storm_map_generator_description: true,
            show_map_install_description: true,
            show_confirm_deleted_map: true,
            installed_maps: Vec::new(),
            active_storm_map_generator_windows: Vec::new(),
            platform: current_platform().to_string(),
            map_filter_text: String::new(),
        }
    }
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SettingsPatch {
    pub show_storm_map_generator: Option<bool>,
    pub show_more_settings: Option<bool>,
    pub skip_heroes_path_check: Option<bool>,
    pub show_storm_map_generator_description: Option<bool>,
    pub show_map_install_description: Option<bool>,
    pub show_confirm_deleted_map: Option<bool>,
    pub map_filter_text: Option<String>,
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

pub fn settings_file_path(config_dir: &Path) -> PathBuf {
    config_dir.join(SETTINGS_FILE_NAME)
}

pub fn load_settings(config_dir: &Path) -> AppSettings {
    let file_path = settings_file_path(config_dir);
    let mut settings = std::fs::read_to_string(&file_path)
        .ok()
        .and_then(|raw| serde_json::from_str::<AppSettings>(&raw).ok())
        .unwrap_or_default();

    // Runtime-only fields are always refreshed on load
    settings.app_name = "Try Mode 2.0 Installer".to_string();
    settings.platform = current_platform().to_string();
    settings.active_storm_map_generator_windows.clear();
    settings
}

pub fn save_settings(config_dir: &Path, settings: &AppSettings) -> Result<(), String> {
    std::fs::create_dir_all(config_dir)
        .map_err(|e| format!("Failed to create config directory: {e}"))?;
    let json = serde_json::to_string_pretty(settings)
        .map_err(|e| format!("Failed to serialize settings: {e}"))?;

    let target_path = settings_file_path(config_dir);
    let temp_path = config_dir.join(format!(".settings.{}.tmp", uuid::Uuid::new_v4().simple()));

    let write_result = (|| -> Result<(), String> {
        let mut file = std::fs::File::create(&temp_path)
            .map_err(|e| format!("Failed to create temporary settings file: {e}"))?;
        file.write_all(json.as_bytes())
            .map_err(|e| format!("Failed to write temporary settings file: {e}"))?;
        file.sync_all()
            .map_err(|e| format!("Failed to sync temporary settings file: {e}"))?;
        drop(file);

        if let Err(first_err) = std::fs::rename(&temp_path, &target_path) {
            if cfg!(windows) && target_path.exists() {
                std::fs::remove_file(&target_path)
                    .map_err(|e| format!("Failed to replace existing settings file: {e}"))?;
                std::fs::rename(&temp_path, &target_path)
                    .map_err(|e| format!("Failed to rename temporary settings file: {e}"))?;
            } else {
                return Err(format!(
                    "Failed to rename temporary settings file: {first_err}"
                ));
            }
        }
        Ok(())
    })();

    if write_result.is_err() {
        let _ = std::fs::remove_file(&temp_path);
    }

    write_result
}

pub fn apply_patch(settings: &mut AppSettings, patch: SettingsPatch) {
    if let Some(v) = patch.show_storm_map_generator {
        settings.show_storm_map_generator = v;
    }
    if let Some(v) = patch.show_more_settings {
        settings.show_more_settings = v;
    }
    if let Some(v) = patch.skip_heroes_path_check {
        settings.skip_heroes_path_check = v;
    }
    if let Some(v) = patch.show_storm_map_generator_description {
        settings.show_storm_map_generator_description = v;
    }
    if let Some(v) = patch.show_map_install_description {
        settings.show_map_install_description = v;
    }
    if let Some(v) = patch.show_confirm_deleted_map {
        settings.show_confirm_deleted_map = v;
    }
    if let Some(v) = patch.map_filter_text {
        settings.map_filter_text = v;
    }
}

pub fn validate_and_sync_settings(settings: &mut AppSettings) {
    let valid_path = settings.heroes_path.as_ref().and_then(|raw| {
        let path = Path::new(raw);
        if !path.is_dir() {
            return None;
        }
        if !settings.skip_heroes_path_check && !validate_heroes_path(path) {
            return None;
        }
        Some(raw.clone())
    });

    settings.heroes_path = valid_path;
    if settings.heroes_path.is_none() {
        settings.heroes_path_source = None;
        settings.installed_maps.clear();
    } else if let Some(ref p) = settings.heroes_path {
        settings.installed_maps = scan_installed_maps(Path::new(p));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::TempDir;

    fn create_valid_heroes_dir(root: &Path) {
        fs::create_dir_all(root.join("HeroesData")).unwrap();
        fs::create_dir_all(root.join("Versions")).unwrap();
        fs::create_dir_all(root.join("Support64")).unwrap();
        fs::create_dir_all(root.join("Support")).unwrap();
        fs::write(root.join(".build.info"), b"build").unwrap();
    }

    #[test]
    fn defaults_show_storm_map_generator_and_description() {
        let settings = AppSettings::default();
        assert!(settings.show_storm_map_generator);
        assert!(settings.show_storm_map_generator_description);
    }

    #[test]
    fn persists_and_reloads_settings_round_trip() {
        let tmp = TempDir::new().unwrap();
        let settings = AppSettings {
            show_storm_map_generator: false,
            map_filter_text: "Alterac".to_string(),
            active_storm_map_generator_windows: vec!["trymode".to_string()],
            ..Default::default()
        };

        save_settings(tmp.path(), &settings).unwrap();
        let reloaded = load_settings(tmp.path());

        assert!(!reloaded.show_storm_map_generator);
        assert_eq!(reloaded.map_filter_text, "Alterac");
        // Runtime window list must reset on reload
        assert!(reloaded.active_storm_map_generator_windows.is_empty());
    }

    #[test]
    fn clears_invalid_heroes_path_unless_skip_check_enabled() {
        let tmp = TempDir::new().unwrap();
        let empty_dir = tmp.path().join("NotHeroes");
        fs::create_dir_all(&empty_dir).unwrap();

        let mut settings = AppSettings {
            heroes_path: Some(empty_dir.to_string_lossy().to_string()),
            ..Default::default()
        };
        validate_and_sync_settings(&mut settings);
        assert!(settings.heroes_path.is_none());

        settings.skip_heroes_path_check = true;
        settings.heroes_path = Some(empty_dir.to_string_lossy().to_string());
        validate_and_sync_settings(&mut settings);
        assert!(settings.heroes_path.is_some());
    }

    #[test]
    fn detects_installed_maps_during_validation() {
        let tmp = TempDir::new().unwrap();
        let heroes = tmp.path().join("Heroes");
        create_valid_heroes_dir(&heroes);

        let trymode_file = heroes
            .join("maps")
            .join("heroes")
            .join("singleplayermaps")
            .join("(10)trymemode.stormmap");
        fs::create_dir_all(trymode_file.parent().unwrap()).unwrap();
        fs::write(trymode_file, b"map").unwrap();

        let mut settings = AppSettings {
            heroes_path: Some(heroes.to_string_lossy().to_string()),
            ..Default::default()
        };
        validate_and_sync_settings(&mut settings);

        assert!(settings.heroes_path.is_some());
        assert_eq!(settings.installed_maps, vec!["trymode"]);
    }

    #[test]
    fn applies_partial_settings_patch_without_clobbering_other_fields() {
        let mut settings = AppSettings {
            show_storm_map_generator: true,
            map_filter_text: "Cursed".to_string(),
            ..Default::default()
        };

        apply_patch(
            &mut settings,
            SettingsPatch {
                show_more_settings: Some(true),
                show_confirm_deleted_map: Some(false),
                ..Default::default()
            },
        );

        assert!(settings.show_storm_map_generator);
        assert_eq!(settings.map_filter_text, "Cursed");
        assert!(settings.show_more_settings);
        assert!(!settings.show_confirm_deleted_map);
    }

    #[test]
    fn overwrites_existing_settings_atomically_without_leaving_temp_files() {
        let tmp = TempDir::new().unwrap();
        let initial = AppSettings {
            map_filter_text: "Initial".to_string(),
            show_more_settings: false,
            ..Default::default()
        };
        save_settings(tmp.path(), &initial).unwrap();

        let updated = AppSettings {
            map_filter_text: "Updated".to_string(),
            show_more_settings: true,
            ..Default::default()
        };
        save_settings(tmp.path(), &updated).unwrap();

        let reloaded = load_settings(tmp.path());
        assert_eq!(reloaded.map_filter_text, "Updated");
        assert!(reloaded.show_more_settings);

        let entries: Vec<String> = fs::read_dir(tmp.path())
            .unwrap()
            .map(|entry| entry.unwrap().file_name().to_string_lossy().to_string())
            .collect();
        assert_eq!(entries, vec![SETTINGS_FILE_NAME.to_string()]);
    }

    #[test]
    fn save_settings_returns_error_when_config_dir_is_a_regular_file() {
        let tmp = TempDir::new().unwrap();
        let file_as_dir = tmp.path().join("not-a-directory");
        fs::write(&file_as_dir, b"occupied").unwrap();

        let result = save_settings(&file_as_dir, &AppSettings::default());
        assert!(result.is_err());
    }
}
