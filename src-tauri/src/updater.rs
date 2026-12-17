use semver::Version;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};
use tauri_plugin_updater::UpdaterExt;

pub const INSTALLER_RELEASE_API_URL: &str =
    "https://api.github.com/repos/jamiephan/HeroesOfTheStorm_TryMode2.0Installer/releases/latest";
pub const INSTALLER_RELEASE_PAGE_URL: &str =
    "https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0Installer/releases/latest";

/// Optional build-time signing public key injected by CI (`TAURI_UPDATER_PUBKEY`).
/// When present, Tauri's signed auto-updater downloads, verifies, installs, and relaunches.
/// When absent (e.g. local unsigned builds), update checks fall back to GitHub Releases API.
pub const UPDATER_PUBKEY: Option<&str> = option_env!("TAURI_UPDATER_PUBKEY");

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub can_auto_install: bool,
    pub release_notes: Option<String>,
    pub release_url: String,
    pub published_at: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProgressEvent {
    pub stage: String,
    pub downloaded: u64,
    pub total: Option<u64>,
}

#[derive(Debug, Deserialize)]
struct GitHubRelease {
    tag_name: String,
    body: Option<String>,
    html_url: Option<String>,
    published_at: Option<String>,
}

pub fn parse_semver(raw: &str) -> Result<Version, String> {
    let cleaned = raw.trim().trim_start_matches(['v', 'V']);
    Version::parse(cleaned).map_err(|e| format!("Invalid semantic version '{raw}': {e}"))
}

pub fn is_newer_version(current: &str, latest: &str) -> Result<bool, String> {
    let cur = parse_semver(current)?;
    let lat = parse_semver(latest)?;
    Ok(lat > cur)
}

pub fn configured_pubkey() -> Option<&'static str> {
    UPDATER_PUBKEY.map(str::trim).filter(|k| !k.is_empty())
}

pub async fn check_for_update(app: &AppHandle) -> Result<UpdateCheckResult, String> {
    let current_version = app.package_info().version.to_string();

    if let Some(pubkey) = configured_pubkey() {
        if let Ok(updater) = app.updater_builder().pubkey(pubkey).build() {
            if let Ok(maybe_update) = updater.check().await {
                if let Some(update) = maybe_update {
                    return Ok(UpdateCheckResult {
                        current_version,
                        latest_version: update.version,
                        update_available: true,
                        can_auto_install: true,
                        release_notes: update.body,
                        release_url: INSTALLER_RELEASE_PAGE_URL.to_string(),
                        published_at: update.date.map(|d| d.to_string()),
                    });
                }
                return Ok(UpdateCheckResult {
                    current_version: current_version.clone(),
                    latest_version: current_version,
                    update_available: false,
                    can_auto_install: true,
                    release_notes: None,
                    release_url: INSTALLER_RELEASE_PAGE_URL.to_string(),
                    published_at: None,
                });
            }
        }
    }

    check_via_github_releases(&current_version).await
}

pub async fn check_via_github_releases(current_version: &str) -> Result<UpdateCheckResult, String> {
    let client = reqwest::Client::builder()
        .user_agent(format!(
            "HeroesOfTheStorm-TryMode2.0-Installer/{current_version}"
        ))
        .build()
        .map_err(|e| format!("Failed to initialize HTTP client: {e}"))?;

    let response = client
        .get(INSTALLER_RELEASE_API_URL)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("Failed to reach GitHub Releases: {e}"))?;

    if !response.status().is_success() {
        return Err(format!(
            "GitHub Releases API returned HTTP {}.",
            response.status()
        ));
    }

    let release: GitHubRelease = response
        .json()
        .await
        .map_err(|e| format!("Failed to parse GitHub Release metadata: {e}"))?;

    let latest_clean = release
        .tag_name
        .trim()
        .trim_start_matches(['v', 'V'])
        .to_string();
    let update_available = is_newer_version(current_version, &latest_clean)?;

    Ok(UpdateCheckResult {
        current_version: current_version.to_string(),
        latest_version: latest_clean,
        update_available,
        can_auto_install: false,
        release_notes: release.body,
        release_url: release
            .html_url
            .unwrap_or_else(|| INSTALLER_RELEASE_PAGE_URL.to_string()),
        published_at: release.published_at,
    })
}

pub async fn download_and_install_update(app: &AppHandle) -> Result<(), String> {
    let pubkey = configured_pubkey().ok_or_else(|| {
        "In-app auto-installation requires a signed release build. Please download the update from GitHub Releases.".to_string()
    })?;

    let updater = app
        .updater_builder()
        .pubkey(pubkey)
        .build()
        .map_err(|e| format!("Failed to initialize updater: {e}"))?;

    let update = updater
        .check()
        .await
        .map_err(|e| format!("Failed to check for updates: {e}"))?
        .ok_or_else(|| "No update is currently available.".to_string())?;

    let app_progress = app.clone();
    let app_finish = app.clone();
    let mut downloaded: u64 = 0;

    update
        .download_and_install(
            move |chunk_len, content_length| {
                downloaded = downloaded.saturating_add(chunk_len as u64);
                let _ = app_progress.emit(
                    "updater-progress",
                    UpdateProgressEvent {
                        stage: "downloading".to_string(),
                        downloaded,
                        total: content_length,
                    },
                );
            },
            move || {
                let _ = app_finish.emit(
                    "updater-progress",
                    UpdateProgressEvent {
                        stage: "installing".to_string(),
                        downloaded: 0,
                        total: None,
                    },
                );
            },
        )
        .await
        .map_err(|e| format!("Failed to install update: {e}"))?;

    app.restart();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compares_semver_versions_correctly() {
        assert!(is_newer_version("1.4.0", "2.0.0").unwrap());
        assert!(is_newer_version("2.0.0", "v2.0.1").unwrap());
        assert!(is_newer_version("2.0.0-beta.1", "2.0.0").unwrap());
        assert!(!is_newer_version("2.0.0", "2.0.0").unwrap());
        assert!(!is_newer_version("2.1.0", "v2.0.9").unwrap());
        assert!(!is_newer_version("2.0.0", "1.4.0").unwrap());
    }

    #[test]
    fn rejects_invalid_semver_strings() {
        assert!(is_newer_version("2.0.0", "not-a-version").is_err());
        assert!(is_newer_version("bad", "2.0.0").is_err());
    }

    #[test]
    fn tauri_conf_updater_plugin_config_deserializes_cleanly() {
        let raw = include_str!("../tauri.conf.json");
        let root: serde_json::Value = serde_json::from_str(raw).expect("valid tauri.conf.json");
        let updater_section = root
            .pointer("/plugins/updater")
            .expect("plugins.updater section must exist")
            .clone();
        let cfg: tauri_plugin_updater::Config = serde_json::from_value(updater_section)
            .expect("plugins.updater must deserialize into tauri_plugin_updater::Config");

        assert_eq!(cfg.endpoints.len(), 1);
        assert_eq!(cfg.endpoints[0].scheme(), "https");
        assert!(cfg.endpoints[0].as_str().ends_with("/latest.json"));
        assert!(cfg.windows.is_some());
    }
}
