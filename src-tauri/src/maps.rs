use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::process::Command;

pub const TRYMODE_RELEASES_API_URL: &str =
    "https://api.github.com/repos/jamiephan/HeroesOfTheStorm_TryMode2.0/releases/latest";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MapSlotDescription {
    pub text: String,
    pub in_game_path: Option<Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MapSlot {
    pub id: String,
    pub name: String,
    pub relative_dir: String,
    pub file_name: String,
    pub description: MapSlotDescription,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TryModeReleaseAsset {
    pub name: String,
    pub browser_download_url: String,
    pub size: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TryModeRelease {
    pub name: Option<String>,
    pub tag_name: String,
    pub published_at: Option<String>,
    pub html_url: String,
    pub assets: Vec<TryModeReleaseAsset>,
}

pub fn map_slots() -> Vec<MapSlot> {
    vec![
        MapSlot {
            id: "trymode".to_string(),
            name: "Try Mode".to_string(),
            relative_dir: "maps/heroes/singleplayermaps".to_string(),
            file_name: "(10)trymemode.stormmap".to_string(),
            description: MapSlotDescription {
                text: "The map can be launched when entering Try Mode in Heroes of the Storm."
                    .to_string(),
                in_game_path: None,
            },
        },
        MapSlot {
            id: "beginner".to_string(),
            name: "Tutorial: Beginner".to_string(),
            relative_dir: "maps/heroes/singleplayermaps/startingexperience".to_string(),
            file_name: "tutorial01.stormmap".to_string(),
            description: MapSlotDescription {
                text: "Beginner Tutorial.".to_string(),
                in_game_path: Some(vec![
                    "Settings".to_string(),
                    "Tutorials".to_string(),
                    "Tutorial".to_string(),
                ]),
            },
        },
        MapSlot {
            id: "mapmechanic".to_string(),
            name: "Tutorial: Map Mechanic".to_string(),
            relative_dir: "maps/heroes/singleplayermaps/startingexperience".to_string(),
            file_name: "tutorialmapmechanics.stormmap".to_string(),
            description: MapSlotDescription {
                text: "Battleground Training.".to_string(),
                in_game_path: Some(vec![
                    "Settings".to_string(),
                    "Tutorials".to_string(),
                    "Battleground Training".to_string(),
                ]),
            },
        },
        MapSlot {
            id: "veteran".to_string(),
            name: "Tutorial: Veteran".to_string(),
            relative_dir: "maps/heroes/singleplayermaps/startingexperience".to_string(),
            file_name: "tutorialveteran.stormmap".to_string(),
            description: MapSlotDescription {
                text: "Veteran Introduction.".to_string(),
                in_game_path: Some(vec![
                    "Settings".to_string(),
                    "Challenges".to_string(),
                    "Veteran Introduction".to_string(),
                ]),
            },
        },
    ]
}

pub fn find_map_slot(slot_id: &str) -> Option<MapSlot> {
    map_slots().into_iter().find(|s| s.id == slot_id)
}

pub fn resolve_map_target_path(heroes_path: &Path, slot: &MapSlot) -> PathBuf {
    let mut path = heroes_path.to_path_buf();
    for segment in slot.relative_dir.split('/').filter(|s| !s.is_empty()) {
        path.push(segment);
    }
    path.push(&slot.file_name);
    path
}

pub fn scan_installed_maps(heroes_path: &Path) -> Vec<String> {
    map_slots()
        .into_iter()
        .filter(|slot| resolve_map_target_path(heroes_path, slot).is_file())
        .map(|slot| slot.id)
        .collect()
}

pub fn validate_custom_map_file(file_path: &Path) -> Result<(), String> {
    let meta = std::fs::metadata(file_path)
        .map_err(|_| "The selected file does not exist or cannot be read.".to_string())?;
    if !meta.is_file() || meta.len() == 0 {
        return Err(
            "The file you selected is invalid or empty. Please check if your file is corrupted."
                .to_string(),
        );
    }

    let valid_ext = file_path
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|ext| {
            ext.eq_ignore_ascii_case("stormmap") || ext.eq_ignore_ascii_case("sc2map")
        });

    if !valid_ext {
        return Err(
            "The file you selected is invalid. It must be a .stormmap or .sc2map file.".to_string(),
        );
    }

    Ok(())
}

pub fn install_map_from_file(
    heroes_path: &Path,
    slot_id: &str,
    source_file: &Path,
) -> Result<String, String> {
    let slot = find_map_slot(slot_id).ok_or_else(|| format!("Unknown map slot: {slot_id}"))?;
    validate_custom_map_file(source_file)?;

    let target = resolve_map_target_path(heroes_path, &slot);
    if let Some(parent) = target.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create target map directory: {e}"))?;
    }

    std::fs::copy(source_file, &target).map_err(|e| format!("Failed to install map file: {e}"))?;

    Ok(format!(
        "{} has been successfully installed to {}.",
        source_file.display(),
        slot.name
    ))
}

pub fn delete_installed_map(heroes_path: &Path, slot_id: &str) -> Result<String, String> {
    let slot = find_map_slot(slot_id).ok_or_else(|| format!("Unknown map slot: {slot_id}"))?;
    let target = resolve_map_target_path(heroes_path, &slot);

    std::fs::remove_file(&target).map_err(|e| format!("Failed to delete {}: {e}", slot.name))?;

    Ok(format!(
        "{} has been successfully deleted. It will be restored to the original map.",
        slot.name
    ))
}

fn http_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent(format!(
            "HeroesOfTheStorm-TryMode2.0-Installer/{}",
            env!("CARGO_PKG_VERSION")
        ))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {e}"))
}

pub async fn fetch_trymode_release() -> Result<TryModeRelease, String> {
    let client = http_client()?;
    let response = client
        .get(TRYMODE_RELEASES_API_URL)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("Failed to fetch Try Mode 2.0 release list: {e}"))?;

    if !response.status().is_success() {
        return Err(format!(
            "GitHub API returned HTTP {} while fetching Try Mode 2.0 releases.",
            response.status()
        ));
    }

    response
        .json::<TryModeRelease>()
        .await
        .map_err(|e| format!("Failed to parse Try Mode 2.0 release response: {e}"))
}

pub async fn download_map_to_path(url: &str, target_path: &Path) -> Result<(), String> {
    let client = http_client()?;
    let response = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("Download request failed: {e}"))?;

    if !response.status().is_success() {
        return Err(format!(
            "Map download failed with HTTP {}.",
            response.status()
        ));
    }

    let bytes = response
        .bytes()
        .await
        .map_err(|e| format!("Failed to read downloaded map bytes: {e}"))?;

    if let Some(parent) = target_path.parent() {
        tokio::fs::create_dir_all(parent)
            .await
            .map_err(|e| format!("Failed to create target directory: {e}"))?;
    }

    tokio::fs::write(target_path, &bytes)
        .await
        .map_err(|e| format!("Failed to write map file: {e}"))?;

    Ok(())
}

pub async fn install_online_map(
    heroes_path: &Path,
    slot_id: &str,
    download_url: &str,
    pretty_name: &str,
) -> Result<String, String> {
    let slot = find_map_slot(slot_id).ok_or_else(|| format!("Unknown map slot: {slot_id}"))?;
    let target = resolve_map_target_path(heroes_path, &slot);

    download_map_to_path(download_url, &target).await?;

    Ok(format!(
        "{pretty_name} has been successfully installed. Please launch {} in the game to use the map.",
        slot.name
    ))
}

pub fn resolve_heroes_switcher_for_os(
    heroes_path: &Path,
    is_macos: bool,
) -> Result<PathBuf, String> {
    let (label, switcher) = if is_macos {
        (
            "HeroesSwitcher",
            heroes_path
                .join("Support")
                .join("HeroesSwitcher.app")
                .join("Contents")
                .join("MacOS")
                .join("HeroesSwitcher"),
        )
    } else {
        (
            "HeroesSwitcher_x64.exe",
            heroes_path.join("Support64").join("HeroesSwitcher_x64.exe"),
        )
    };

    if !switcher.is_file() {
        return Err(format!("{label} was not found at {}.", switcher.display()));
    }

    Ok(switcher)
}

pub fn run_installed_map(heroes_path: &Path, slot_id: &str) -> Result<String, String> {
    let slot = find_map_slot(slot_id).ok_or_else(|| format!("Unknown map slot: {slot_id}"))?;
    let switcher = resolve_heroes_switcher_for_os(heroes_path, cfg!(target_os = "macos"))?;

    let relative_from_maps = slot
        .relative_dir
        .trim_start_matches("maps/")
        .trim_start_matches('/');
    let map_arg = format!("{relative_from_maps}/{}", slot.file_name);

    Command::new(&switcher)
        .arg(&map_arg)
        .spawn()
        .map_err(|e| format!("Failed to launch Heroes of the Storm: {e}"))?;

    Ok(format!("{} has been launched.", slot.name))
}

pub async fn run_online_map(
    heroes_path: &Path,
    download_url: &str,
    pretty_name: &str,
) -> Result<(String, PathBuf), String> {
    let switcher = resolve_heroes_switcher_for_os(heroes_path, cfg!(target_os = "macos"))?;

    let temp_file = std::env::temp_dir().join(format!(
        "trymode2_{}.stormmap",
        uuid::Uuid::new_v4().simple()
    ));
    download_map_to_path(download_url, &temp_file).await?;

    let arg_path = temp_file.to_string_lossy().replace('\\', "/");
    Command::new(&switcher)
        .arg(&arg_path)
        .spawn()
        .map_err(|e| format!("Failed to launch Heroes of the Storm: {e}"))?;

    Ok((format!("{pretty_name} has been launched."), temp_file))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::TempDir;

    #[test]
    fn exposes_all_four_canonical_map_slots() {
        let slots = map_slots();
        let ids: Vec<&str> = slots.iter().map(|s| s.id.as_str()).collect();
        assert_eq!(ids, vec!["trymode", "beginner", "mapmechanic", "veteran"]);
        assert!(find_map_slot("trymode").is_some());
        assert!(find_map_slot("nonexistent").is_none());
    }

    #[test]
    fn resolves_and_scans_installed_maps() {
        let tmp = TempDir::new().unwrap();
        let heroes = tmp.path();

        assert!(scan_installed_maps(heroes).is_empty());

        let trymode = find_map_slot("trymode").unwrap();
        let trymode_path = resolve_map_target_path(heroes, &trymode);
        fs::create_dir_all(trymode_path.parent().unwrap()).unwrap();
        fs::write(&trymode_path, b"map-data").unwrap();

        let veteran = find_map_slot("veteran").unwrap();
        let veteran_path = resolve_map_target_path(heroes, &veteran);
        fs::create_dir_all(veteran_path.parent().unwrap()).unwrap();
        fs::write(&veteran_path, b"map-data").unwrap();

        assert_eq!(scan_installed_maps(heroes), vec!["trymode", "veteran"]);
    }

    #[test]
    fn validates_custom_map_files() {
        let tmp = TempDir::new().unwrap();

        let valid_storm = tmp.path().join("custom.stormmap");
        fs::write(&valid_storm, b"content").unwrap();
        assert!(validate_custom_map_file(&valid_storm).is_ok());

        let valid_sc2 = tmp.path().join("custom.SC2Map");
        fs::write(&valid_sc2, b"content").unwrap();
        assert!(validate_custom_map_file(&valid_sc2).is_ok());

        let empty_file = tmp.path().join("empty.stormmap");
        fs::write(&empty_file, b"").unwrap();
        assert!(validate_custom_map_file(&empty_file).is_err());

        let wrong_ext = tmp.path().join("readme.txt");
        fs::write(&wrong_ext, b"hello").unwrap();
        assert!(validate_custom_map_file(&wrong_ext).is_err());

        let missing = tmp.path().join("missing.stormmap");
        assert!(validate_custom_map_file(&missing).is_err());
    }

    #[test]
    fn installs_and_deletes_map_from_file() {
        let tmp = TempDir::new().unwrap();
        let heroes = tmp.path().join("Heroes");
        fs::create_dir_all(&heroes).unwrap();

        let src = tmp.path().join("my_custom.stormmap");
        fs::write(&src, b"stormmap-binary-payload").unwrap();

        let install_msg = install_map_from_file(&heroes, "beginner", &src).unwrap();
        assert!(install_msg.contains("Tutorial: Beginner"));
        assert_eq!(scan_installed_maps(&heroes), vec!["beginner"]);

        let slot = find_map_slot("beginner").unwrap();
        let installed_bytes = fs::read(resolve_map_target_path(&heroes, &slot)).unwrap();
        assert_eq!(installed_bytes, b"stormmap-binary-payload");

        let delete_msg = delete_installed_map(&heroes, "beginner").unwrap();
        assert!(delete_msg.contains("deleted"));
        assert!(scan_installed_maps(&heroes).is_empty());

        assert!(delete_installed_map(&heroes, "beginner").is_err());
    }

    #[test]
    fn resolves_heroes_switcher_for_windows_and_macos() {
        let tmp = TempDir::new().unwrap();
        let heroes = tmp.path();

        assert!(resolve_heroes_switcher_for_os(heroes, false).is_err());
        assert!(resolve_heroes_switcher_for_os(heroes, true).is_err());

        let win_switcher = heroes.join("Support64").join("HeroesSwitcher_x64.exe");
        fs::create_dir_all(win_switcher.parent().unwrap()).unwrap();
        fs::write(&win_switcher, b"exe").unwrap();
        assert_eq!(
            resolve_heroes_switcher_for_os(heroes, false).unwrap(),
            win_switcher
        );

        let mac_switcher = heroes
            .join("Support")
            .join("HeroesSwitcher.app")
            .join("Contents")
            .join("MacOS")
            .join("HeroesSwitcher");
        fs::create_dir_all(mac_switcher.parent().unwrap()).unwrap();
        fs::write(&mac_switcher, b"macho").unwrap();
        assert_eq!(
            resolve_heroes_switcher_for_os(heroes, true).unwrap(),
            mac_switcher
        );
    }
}
