use crate::atomic_fs::{copy_atomically, StagedFile};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;
use tokio::io::AsyncWriteExt;

pub const TRYMODE_RELEASES_API_URL: &str =
    "https://api.github.com/repos/jamiephan/HeroesOfTheStorm_TryMode2.0/releases/latest";

pub const MAX_MAP_DOWNLOAD_BYTES: u64 = 200 * 1024 * 1024;

const ALLOWED_MAP_DOWNLOAD_HOSTS: &[&str] = &[
    "github.com",
    "objects.githubusercontent.com",
    "release-assets.githubusercontent.com",
];

const ALLOWED_GITHUB_DOWNLOAD_PATH_PREFIX: &str =
    "/jamiephan/HeroesOfTheStorm_TryMode2.0/releases/download/";

const MAX_MAP_DOWNLOAD_REDIRECTS: usize = 5;

/// Directory under the Heroes installation that HeroesSwitcher resolves map arguments against.
const MAPS_ROOT_DIR: &str = "maps";

// ---------------------------------------------------------------------------------------------
// Map slots
// ---------------------------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MapSlotDescription {
    pub text: String,
    pub in_game_path: Option<Vec<String>>,
}

/// One of the in-game single-player map files a custom map overrides.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MapSlot {
    pub id: String,
    pub name: String,
    pub description: MapSlotDescription,
    /// Directory relative to `<heroes>/maps`, `/`-separated.
    #[serde(skip)]
    maps_subdir: &'static str,
    #[serde(skip)]
    file_name: &'static str,
}

fn slot(
    id: &str,
    name: &str,
    maps_subdir: &'static str,
    file_name: &'static str,
    text: &str,
    in_game_path: Option<&[&str]>,
) -> MapSlot {
    MapSlot {
        id: id.to_string(),
        name: name.to_string(),
        description: MapSlotDescription {
            text: text.to_string(),
            in_game_path: in_game_path.map(|p| p.iter().map(|s| s.to_string()).collect()),
        },
        maps_subdir,
        file_name,
    }
}

pub fn map_slots() -> Vec<MapSlot> {
    vec![
        slot(
            "trymode",
            "Try Mode",
            "heroes/singleplayermaps",
            "(10)trymemode.stormmap",
            "The map can be launched when entering Try Mode in Heroes of the Storm.",
            None,
        ),
        slot(
            "beginner",
            "Tutorial: Beginner",
            "heroes/singleplayermaps/startingexperience",
            "tutorial01.stormmap",
            "Beginner Tutorial.",
            Some(&["Settings", "Tutorials", "Tutorial"]),
        ),
        slot(
            "mapmechanic",
            "Tutorial: Map Mechanic",
            "heroes/singleplayermaps/startingexperience",
            "tutorialmapmechanics.stormmap",
            "Battleground Training.",
            Some(&["Settings", "Tutorials", "Battleground Training"]),
        ),
        slot(
            "veteran",
            "Tutorial: Veteran",
            "heroes/singleplayermaps/startingexperience",
            "tutorialveteran.stormmap",
            "Veteran Introduction.",
            Some(&["Settings", "Challenges", "Veteran Introduction"]),
        ),
    ]
}

/// A map slot resolved against a Heroes installation: where its file lives and how to act on
/// it. Every slot operation goes through here so the lookup, target path, and HeroesSwitcher
/// argument are derived in exactly one place.
#[derive(Debug, Clone)]
pub struct SlotLocation {
    pub slot: MapSlot,
    heroes_path: PathBuf,
    target: PathBuf,
}

impl SlotLocation {
    pub fn resolve(heroes_path: &Path, slot_id: &str) -> Result<Self, String> {
        map_slots()
            .into_iter()
            .find(|s| s.id == slot_id)
            .map(|slot| Self::for_slot(heroes_path, slot))
            .ok_or_else(|| format!("Unknown map slot: {slot_id}"))
    }

    fn for_slot(heroes_path: &Path, slot: MapSlot) -> Self {
        let mut target = heroes_path.join(MAPS_ROOT_DIR);
        for segment in slot.maps_subdir.split('/').filter(|s| !s.is_empty()) {
            target.push(segment);
        }
        target.push(slot.file_name);
        Self {
            slot,
            heroes_path: heroes_path.to_path_buf(),
            target,
        }
    }

    pub fn target(&self) -> &Path {
        &self.target
    }

    pub fn is_installed(&self) -> bool {
        self.target.is_file()
    }

    /// The installed map file, or an error naming where it was expected.
    pub fn installed_file(&self) -> Result<&Path, String> {
        if self.is_installed() {
            Ok(&self.target)
        } else {
            Err(format!(
                "Map file does not exist at {}",
                self.target.display()
            ))
        }
    }

    /// Argument HeroesSwitcher expects: the map path relative to `<heroes>/maps`.
    pub fn switcher_arg(&self) -> String {
        format!("{}/{}", self.slot.maps_subdir, self.slot.file_name)
    }

    pub fn install_from_file(&self, source_file: &Path) -> Result<String, String> {
        validate_custom_map_file(source_file)?;
        copy_atomically(source_file, &self.target)
            .map_err(|e| format!("Failed to install map file: {e}"))?;
        Ok(format!(
            "{} has been successfully installed to {}.",
            source_file.display(),
            self.slot.name
        ))
    }

    pub async fn install_online(&self, map: &OnlineMap) -> Result<String, String> {
        download_map_to_path(&map.download_url, &self.target).await?;
        Ok(format!(
            "{} has been successfully installed. Please launch {} in the game to use the map.",
            map.pretty_name, self.slot.name
        ))
    }

    pub fn delete(&self) -> Result<String, String> {
        std::fs::remove_file(&self.target)
            .map_err(|e| format!("Failed to delete {}: {e}", self.slot.name))?;
        Ok(format!(
            "{} has been successfully deleted. It will be restored to the original map.",
            self.slot.name
        ))
    }

    pub fn launch(&self) -> Result<String, String> {
        let switcher =
            resolve_heroes_switcher_for_os(&self.heroes_path, cfg!(target_os = "macos"))?;
        Command::new(&switcher)
            .arg(self.switcher_arg())
            .spawn()
            .map_err(|e| format!("Failed to launch Heroes of the Storm: {e}"))?;
        Ok(format!("{} has been launched.", self.slot.name))
    }
}

pub fn scan_installed_maps(heroes_path: &Path) -> Vec<String> {
    map_slots()
        .into_iter()
        .map(|slot| SlotLocation::for_slot(heroes_path, slot))
        .filter(SlotLocation::is_installed)
        .map(|loc| loc.slot.id)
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

// ---------------------------------------------------------------------------------------------
// Try Mode catalog
// ---------------------------------------------------------------------------------------------

#[derive(Debug, Deserialize)]
struct GithubReleaseAsset {
    name: String,
    browser_download_url: String,
}

#[derive(Debug, Deserialize)]
struct GithubRelease {
    name: Option<String>,
    tag_name: String,
    published_at: Option<String>,
    html_url: String,
    assets: Vec<GithubReleaseAsset>,
}

/// One downloadable map from the latest Try Mode 2.0 release.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct OnlineMap {
    pub asset_name: String,
    pub display_name: String,
    pub pretty_name: String,
    pub is_ai: bool,
    #[serde(skip)]
    download_url: String,
}

impl OnlineMap {
    fn from_asset(asset_name: String, download_url: String) -> Self {
        let display_name = map_display_name(&asset_name);
        let is_ai = is_ai_map_asset(&asset_name);
        let pretty_name = if is_ai {
            format!("{display_name} (AI)")
        } else {
            display_name.clone()
        };
        Self {
            asset_name,
            display_name,
            pretty_name,
            is_ai,
            download_url,
        }
    }
}

/// The latest Try Mode 2.0 release, reduced to what the installer shows and installs.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TryModeCatalog {
    pub release_title: String,
    pub release_url: String,
    pub published_at: Option<String>,
    pub maps: Vec<OnlineMap>,
}

impl TryModeCatalog {
    fn from_release(release: GithubRelease) -> Self {
        let release_title = release
            .name
            .filter(|n| !n.trim().is_empty())
            .unwrap_or(release.tag_name);
        Self {
            release_title,
            release_url: release.html_url,
            published_at: release.published_at,
            maps: release
                .assets
                .into_iter()
                .map(|a| OnlineMap::from_asset(a.name, a.browser_download_url))
                .collect(),
        }
    }

    pub fn find(&self, asset_name: &str) -> Result<&OnlineMap, String> {
        self.maps
            .iter()
            .find(|m| m.asset_name == asset_name)
            .ok_or_else(|| {
                format!("\"{asset_name}\" is not part of the latest Try Mode 2.0 release.")
            })
    }
}

fn is_ai_map_asset(asset_name: &str) -> bool {
    asset_name.to_ascii_lowercase().ends_with(".ai.stormmap")
}

/// `Blackheart.s.Bay.AI.stormmap` → `Blackheart's Bay`.
fn map_display_name(asset_name: &str) -> String {
    let base = strip_suffix_ignore_ascii_case(asset_name, ".stormmap");
    let mut words: Vec<String> = Vec::new();
    for (idx, segment) in base.split('.').enumerate() {
        match words.last_mut() {
            Some(prev) if idx > 0 && segment == "s" => prev.push_str("'s"),
            _ => words.push(segment.to_string()),
        }
    }
    if words.len() > 1 && words.last().is_some_and(|w| w.eq_ignore_ascii_case("AI")) {
        words.pop();
    }
    words.join(" ")
}

fn strip_suffix_ignore_ascii_case<'a>(value: &'a str, suffix: &str) -> &'a str {
    let split = value.len().saturating_sub(suffix.len());
    match (value.get(..split), value.get(split..)) {
        (Some(head), Some(tail)) if tail.eq_ignore_ascii_case(suffix) => head,
        _ => value,
    }
}

pub async fn fetch_trymode_catalog() -> Result<TryModeCatalog, String> {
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

    let release = response
        .json::<GithubRelease>()
        .await
        .map_err(|e| format!("Failed to parse Try Mode 2.0 release response: {e}"))?;
    Ok(TryModeCatalog::from_release(release))
}

// ---------------------------------------------------------------------------------------------
// Downloads
// ---------------------------------------------------------------------------------------------

/// Decides which URLs (including redirect hops) a map download may fetch.
type UrlPolicy = fn(&str) -> Result<reqwest::Url, String>;

pub fn validate_map_download_url(raw: &str) -> Result<reqwest::Url, String> {
    let url = reqwest::Url::parse(raw).map_err(|e| format!("Invalid map download URL: {e}"))?;

    if url.scheme() != "https" {
        return Err("Map download URL must use HTTPS.".to_string());
    }

    if !url.username().is_empty() || url.password().is_some() {
        return Err("Map download URL must not contain embedded credentials.".to_string());
    }

    let host = url
        .host_str()
        .ok_or_else(|| "Map download URL is missing a host.".to_string())?;

    if !ALLOWED_MAP_DOWNLOAD_HOSTS
        .iter()
        .any(|allowed| host.eq_ignore_ascii_case(allowed))
    {
        return Err(format!("Map download host '{host}' is not allowed."));
    }

    if host.eq_ignore_ascii_case("github.com")
        && !url.path().starts_with(ALLOWED_GITHUB_DOWNLOAD_PATH_PREFIX)
    {
        return Err(
            "Map download URL must point to an official Try Mode 2.0 release asset.".to_string(),
        );
    }

    Ok(url)
}

fn user_agent() -> String {
    format!(
        "HeroesOfTheStorm-TryMode2.0-Installer/{}",
        env!("CARGO_PKG_VERSION")
    )
}

fn http_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent(user_agent())
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {e}"))
}

fn download_http_client(policy: UrlPolicy) -> Result<reqwest::Client, String> {
    let redirect_policy = reqwest::redirect::Policy::custom(move |attempt| {
        if attempt.previous().len() >= MAX_MAP_DOWNLOAD_REDIRECTS {
            return attempt.error("Too many redirects while downloading map.");
        }

        match policy(attempt.url().as_str()) {
            Ok(_) => attempt.follow(),
            Err(err) => attempt.error(err),
        }
    });

    reqwest::Client::builder()
        .user_agent(user_agent())
        .connect_timeout(Duration::from_secs(15))
        .redirect(redirect_policy)
        .build()
        .map_err(|e| format!("Failed to create download HTTP client: {e}"))
}

pub async fn download_map_to_path(url: &str, target_path: &Path) -> Result<(), String> {
    download_with_policy(
        url,
        target_path,
        validate_map_download_url,
        MAX_MAP_DOWNLOAD_BYTES,
    )
    .await
}

async fn download_with_policy(
    url: &str,
    target_path: &Path,
    policy: UrlPolicy,
    max_bytes: u64,
) -> Result<(), String> {
    let too_large = || format!("Map download exceeds maximum allowed size of {max_bytes} bytes.");

    let validated_url = policy(url)?;
    let client = download_http_client(policy)?;
    let mut response = client
        .get(validated_url)
        .send()
        .await
        .map_err(|e| format!("Download request failed: {e}"))?;

    if !response.status().is_success() {
        return Err(format!(
            "Map download failed with HTTP {}.",
            response.status()
        ));
    }

    if response.content_length().is_some_and(|len| len > max_bytes) {
        return Err(too_large());
    }

    if let Some(parent) = target_path.parent().filter(|p| !p.as_os_str().is_empty()) {
        tokio::fs::create_dir_all(parent)
            .await
            .map_err(|e| format!("Failed to create target directory: {e}"))?;
    }

    let staged = StagedFile::beside(target_path);
    let mut file = tokio::fs::File::create(staged.path())
        .await
        .map_err(|e| format!("Failed to create temporary map file: {e}"))?;
    let mut total_bytes: u64 = 0;

    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|e| format!("Failed to read downloaded map bytes: {e}"))?
    {
        total_bytes = total_bytes.saturating_add(chunk.len() as u64);
        if total_bytes > max_bytes {
            return Err(too_large());
        }
        file.write_all(&chunk)
            .await
            .map_err(|e| format!("Failed to write map file: {e}"))?;
    }

    if total_bytes == 0 {
        return Err("Downloaded map file is empty.".to_string());
    }

    file.flush()
        .await
        .map_err(|e| format!("Failed to flush map file: {e}"))?;
    drop(file);

    staged
        .commit()
        .map_err(|e| format!("Failed to replace map file: {e}"))
}

// ---------------------------------------------------------------------------------------------
// Launching
// ---------------------------------------------------------------------------------------------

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

fn spawn_switcher_for_temp_map(switcher: &Path, temp_file: &Path) -> Result<(), String> {
    let arg_path = temp_file.to_string_lossy().replace('\\', "/");
    if let Err(e) = Command::new(switcher).arg(&arg_path).spawn() {
        let _ = std::fs::remove_file(temp_file);
        return Err(format!("Failed to launch Heroes of the Storm: {e}"));
    }
    Ok(())
}

/// Downloads an online map to a temp file and launches it. The caller owns the returned temp
/// file and must delete it on exit.
pub async fn run_online_map(
    heroes_path: &Path,
    map: &OnlineMap,
) -> Result<(String, PathBuf), String> {
    let switcher = resolve_heroes_switcher_for_os(heroes_path, cfg!(target_os = "macos"))?;

    let temp_file = std::env::temp_dir().join(format!(
        "trymode2_{}.stormmap",
        uuid::Uuid::new_v4().simple()
    ));
    download_map_to_path(&map.download_url, &temp_file).await?;
    spawn_switcher_for_temp_map(&switcher, &temp_file)?;

    Ok((format!("{} has been launched.", map.pretty_name), temp_file))
}

#[cfg(test)]
pub(crate) mod test_support {
    use std::path::Path;

    /// Creates the minimal folder layout `validate_heroes_path` accepts.
    pub fn create_valid_heroes_dir(root: &Path) {
        std::fs::create_dir_all(root.join("HeroesData")).unwrap();
        std::fs::create_dir_all(root.join("Versions")).unwrap();
        std::fs::create_dir_all(root.join("Support")).unwrap();
        std::fs::create_dir_all(root.join("Support64")).unwrap();
        std::fs::write(root.join(".build.info"), b"Branch!STRING:0\n").unwrap();
    }

    /// Writes a map file into the given slot and returns its path.
    pub fn install_fake_map(heroes: &Path, slot_id: &str) -> std::path::PathBuf {
        let target = super::SlotLocation::resolve(heroes, slot_id)
            .unwrap()
            .target()
            .to_path_buf();
        std::fs::create_dir_all(target.parent().unwrap()).unwrap();
        std::fs::write(&target, b"map-data").unwrap();
        target
    }
}

#[cfg(test)]
mod tests {
    use super::test_support::install_fake_map;
    use super::*;
    use std::fs;
    use tempfile::TempDir;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;

    fn tmp_files_in(dir: &Path) -> Vec<String> {
        fs::read_dir(dir)
            .unwrap()
            .filter_map(|e| e.ok())
            .map(|e| e.file_name().to_string_lossy().to_string())
            .filter(|n| n.ends_with(".tmp"))
            .collect()
    }

    #[test]
    fn exposes_all_four_canonical_map_slots() {
        let ids: Vec<String> = map_slots().into_iter().map(|s| s.id).collect();
        assert_eq!(ids, vec!["trymode", "beginner", "mapmechanic", "veteran"]);
    }

    #[test]
    fn map_slot_serializes_without_internal_path_fields() {
        let json = serde_json::to_value(&map_slots()[1]).unwrap();
        assert_eq!(json["id"], "beginner");
        assert_eq!(json["description"]["inGamePath"][1], "Tutorials");
        assert!(json.get("mapsSubdir").is_none());
        assert!(json.get("fileName").is_none());
    }

    #[test]
    fn resolve_rejects_unknown_slot() {
        let err = SlotLocation::resolve(Path::new("C:/Heroes"), "nonexistent").unwrap_err();
        assert!(err.contains("Unknown map slot"));
    }

    #[test]
    fn slot_location_target_and_switcher_arg_agree() {
        let heroes = Path::new("C:/Heroes");
        let trymode = SlotLocation::resolve(heroes, "trymode").unwrap();
        assert_eq!(
            trymode.target(),
            heroes
                .join("maps")
                .join("heroes")
                .join("singleplayermaps")
                .join("(10)trymemode.stormmap")
        );
        assert_eq!(
            trymode.switcher_arg(),
            "heroes/singleplayermaps/(10)trymemode.stormmap"
        );

        for slot in map_slots() {
            let loc = SlotLocation::resolve(heroes, &slot.id).unwrap();
            let relative = loc.target().strip_prefix(heroes.join("maps")).unwrap();
            let relative = relative.to_string_lossy().replace('\\', "/");
            assert_eq!(loc.switcher_arg(), relative, "slot {}", slot.id);
        }
    }

    #[test]
    fn resolves_and_scans_installed_maps() {
        let tmp = TempDir::new().unwrap();
        let heroes = tmp.path();
        assert!(scan_installed_maps(heroes).is_empty());

        install_fake_map(heroes, "trymode");
        install_fake_map(heroes, "veteran");

        assert_eq!(scan_installed_maps(heroes), vec!["trymode", "veteran"]);
    }

    #[test]
    fn installed_file_requires_existing_map() {
        let tmp = TempDir::new().unwrap();
        let loc = SlotLocation::resolve(tmp.path(), "trymode").unwrap();
        assert!(loc.installed_file().unwrap_err().contains("does not exist"));

        let path = install_fake_map(tmp.path(), "trymode");
        assert_eq!(loc.installed_file().unwrap(), path);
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
    fn installs_replaces_and_deletes_map_from_file() {
        let tmp = TempDir::new().unwrap();
        let heroes = tmp.path().join("Heroes");
        fs::create_dir_all(&heroes).unwrap();
        let loc = SlotLocation::resolve(&heroes, "beginner").unwrap();

        let first = tmp.path().join("first.stormmap");
        fs::write(&first, b"initial-map-payload").unwrap();
        let msg = loc.install_from_file(&first).unwrap();
        assert!(msg.contains("Tutorial: Beginner"));
        assert_eq!(scan_installed_maps(&heroes), vec!["beginner"]);

        let second = tmp.path().join("second.stormmap");
        fs::write(&second, b"updated-map-payload").unwrap();
        loc.install_from_file(&second).unwrap();
        assert_eq!(fs::read(loc.target()).unwrap(), b"updated-map-payload");
        assert!(tmp_files_in(loc.target().parent().unwrap()).is_empty());

        assert!(loc.delete().unwrap().contains("deleted"));
        assert!(scan_installed_maps(&heroes).is_empty());
        assert!(loc.delete().is_err());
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

    #[test]
    fn formats_online_map_names_including_ai_and_possessives() {
        let plain = OnlineMap::from_asset("Alterac.Pass.stormmap".into(), String::new());
        assert_eq!(plain.display_name, "Alterac Pass");
        assert_eq!(plain.pretty_name, "Alterac Pass");
        assert!(!plain.is_ai);

        let ai = OnlineMap::from_asset("Blackheart.s.Bay.AI.stormmap".into(), String::new());
        assert_eq!(ai.display_name, "Blackheart's Bay");
        assert_eq!(ai.pretty_name, "Blackheart's Bay (AI)");
        assert!(ai.is_ai);

        let upper = OnlineMap::from_asset("Towers.of.Doom.STORMMAP".into(), String::new());
        assert_eq!(upper.display_name, "Towers of Doom");
    }

    #[test]
    fn catalog_uses_tag_when_release_name_missing_and_hides_download_urls() {
        let catalog = TryModeCatalog::from_release(GithubRelease {
            name: Some("  ".into()),
            tag_name: "v2026".into(),
            published_at: Some("2026-12-15T00:00:00Z".into()),
            html_url: "https://github.com/x/releases/v2026".into(),
            assets: vec![GithubReleaseAsset {
                name: "Cursed.Hollow.AI.stormmap".into(),
                browser_download_url: "https://github.com/x/Cursed.Hollow.AI.stormmap".into(),
            }],
        });
        assert_eq!(catalog.release_title, "v2026");
        assert!(catalog.find("Cursed.Hollow.AI.stormmap").unwrap().is_ai);
        assert!(catalog.find("Missing.stormmap").is_err());

        let json = serde_json::to_value(&catalog).unwrap();
        assert_eq!(json["releaseTitle"], "v2026");
        assert_eq!(json["maps"][0]["prettyName"], "Cursed Hollow (AI)");
        assert!(json["maps"][0].get("downloadUrl").is_none());
    }

    #[test]
    fn validate_map_download_url_accepts_allowed_https_urls() {
        let valid_urls = [
            "https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0/releases/download/v1/Alterac.Pass.stormmap",
            "https://objects.githubusercontent.com/github-production-release-asset-123/file",
            "https://release-assets.githubusercontent.com/some/path",
        ];

        for url in valid_urls {
            assert!(
                validate_map_download_url(url).is_ok(),
                "expected URL to be accepted: {url}"
            );
        }
    }

    #[test]
    fn validate_map_download_url_rejects_disallowed_urls() {
        let invalid_urls = [
            "http://127.0.0.1:8080/map.stormmap",
            "file:///C:/Windows/win.ini",
            "https://evil.example.com/map.stormmap",
            "https://github.com/otheruser/otherrepo/releases/download/v1/x.stormmap",
            "https://user:pass@github.com/jamiephan/HeroesOfTheStorm_TryMode2.0/releases/download/v1/x.stormmap",
        ];

        for url in invalid_urls {
            assert!(
                validate_map_download_url(url).is_err(),
                "expected URL to be rejected: {url}"
            );
        }
    }

    fn allow_any(raw: &str) -> Result<reqwest::Url, String> {
        reqwest::Url::parse(raw).map_err(|e| e.to_string())
    }

    /// Serves one HTTP response with `body` and returns the URL to fetch it.
    async fn serve_once(body: &'static [u8]) -> String {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();
        tokio::spawn(async move {
            let (mut socket, _) = listener.accept().await.unwrap();
            let mut buf = [0u8; 2048];
            let _ = socket.read(&mut buf).await.unwrap();
            let head = format!(
                "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                body.len()
            );
            socket.write_all(head.as_bytes()).await.unwrap();
            socket.write_all(body).await.unwrap();
        });
        format!("http://127.0.0.1:{port}/map.stormmap")
    }

    #[tokio::test]
    async fn download_replaces_target_without_temp_residue() {
        let tmp = TempDir::new().unwrap();
        let target = tmp.path().join("maps").join("trymode.stormmap");
        fs::create_dir_all(target.parent().unwrap()).unwrap();
        fs::write(&target, b"old").unwrap();

        let url = serve_once(b"downloaded-map").await;
        download_with_policy(&url, &target, allow_any, 1024)
            .await
            .unwrap();

        assert_eq!(fs::read(&target).unwrap(), b"downloaded-map");
        assert!(tmp_files_in(target.parent().unwrap()).is_empty());
    }

    #[tokio::test]
    async fn download_rejects_empty_body_and_keeps_existing_target() {
        let tmp = TempDir::new().unwrap();
        let target = tmp.path().join("trymode.stormmap");
        fs::write(&target, b"old").unwrap();

        let url = serve_once(b"").await;
        let err = download_with_policy(&url, &target, allow_any, 1024)
            .await
            .unwrap_err();

        assert!(err.contains("empty"));
        assert_eq!(fs::read(&target).unwrap(), b"old");
        assert!(tmp_files_in(tmp.path()).is_empty());
    }

    #[tokio::test]
    async fn download_rejects_oversized_body_and_keeps_existing_target() {
        let tmp = TempDir::new().unwrap();
        let target = tmp.path().join("trymode.stormmap");
        fs::write(&target, b"old").unwrap();

        let url = serve_once(b"this body is longer than the cap").await;
        let err = download_with_policy(&url, &target, allow_any, 8)
            .await
            .unwrap_err();

        assert!(err.contains("exceeds maximum"));
        assert_eq!(fs::read(&target).unwrap(), b"old");
        assert!(tmp_files_in(tmp.path()).is_empty());
    }

    #[tokio::test]
    async fn production_policy_blocks_local_urls_before_connecting() {
        let tmp = TempDir::new().unwrap();
        let target = tmp.path().join("trymode.stormmap");
        let err = download_map_to_path("http://127.0.0.1:1/map.stormmap", &target)
            .await
            .unwrap_err();
        assert!(err.contains("HTTPS"));
        assert!(!target.exists());
    }

    #[test]
    fn cleans_up_temp_map_when_switcher_spawn_fails() {
        let tmp = TempDir::new().unwrap();
        let temp_map = tmp.path().join("trymode2_test.stormmap");
        fs::write(&temp_map, b"stormmap-temp-payload").unwrap();

        let missing_switcher = tmp.path().join("nonexistent-switcher.exe");

        assert!(spawn_switcher_for_temp_map(&missing_switcher, &temp_map).is_err());
        assert!(!temp_map.exists());
    }
}
