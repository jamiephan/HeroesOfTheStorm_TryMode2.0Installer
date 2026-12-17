use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;

pub const AGENT_DEFAULT_PORT: u16 = 1120;
pub const AGENT_USER_AGENT: &str = "phoenix-agent/1.0";
const AGENT_HTTP_TIMEOUT: Duration = Duration::from_millis(1500);

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum DetectionSource {
    AgentApi,
    ProductDb,
    WindowsRegistry,
    BattleNetConfig,
    DefaultPath,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DetectionResult {
    pub path: Option<String>,
    pub source: Option<DetectionSource>,
    pub details: String,
}

#[derive(Debug, Deserialize)]
struct AgentInfoResponse {
    authorization: Option<String>,
}

#[derive(Debug, Deserialize)]
struct AgentGameInfo {
    install_dir: Option<String>,
    installed: Option<bool>,
    product_family: Option<String>,
}

#[derive(Debug, Deserialize)]
struct AgentGameListEntry {
    link: Option<String>,
}

/// Multi-tier Heroes of the Storm installation detector.
///
/// Order of strategies:
/// 1. Battle.net Agent HTTP REST API (<https://wowdev.wiki/Agent>)
/// 2. Battle.net Agent `product.db` protobuf database
/// 3. OS-native installation metadata (Windows Uninstall Registry, `Battle.net.config`)
/// 4. Well-known default installation directories
pub async fn detect_heroes_path() -> DetectionResult {
    let mut diagnostics = Vec::new();

    // Strategy 1: Battle.net Agent HTTP API
    for port in discover_agent_ports() {
        match detect_via_agent_api("127.0.0.1", port).await {
            Ok(Some(path)) => {
                if validate_heroes_path(Path::new(&path)) {
                    return DetectionResult {
                        path: Some(normalize_display_path(&path)),
                        source: Some(DetectionSource::AgentApi),
                        details: format!("Detected via Battle.net Agent API on 127.0.0.1:{port}"),
                    };
                }
                diagnostics.push(format!(
                    "Agent API (port {port}) returned '{path}', which failed directory validation"
                ));
            }
            Ok(None) => diagnostics.push(format!(
                "Agent API (port {port}) did not report Heroes of the Storm"
            )),
            Err(err) => diagnostics.push(format!("Agent API (port {port}): {err}")),
        }
    }

    // Strategy 2: Battle.net Agent product.db protobuf
    if let Some(path) = detect_via_product_db() {
        if validate_heroes_path(Path::new(&path)) {
            return DetectionResult {
                path: Some(normalize_display_path(&path)),
                source: Some(DetectionSource::ProductDb),
                details: "Detected via Battle.net Agent product.db".to_string(),
            };
        }
        diagnostics.push(format!(
            "product.db reported '{path}', which failed directory validation"
        ));
    }

    // Strategy 3a: Windows Uninstall Registry
    #[cfg(windows)]
    if let Some(path) = detect_via_windows_registry() {
        if validate_heroes_path(Path::new(&path)) {
            return DetectionResult {
                path: Some(normalize_display_path(&path)),
                source: Some(DetectionSource::WindowsRegistry),
                details: "Detected via Windows Uninstall Registry".to_string(),
            };
        }
        diagnostics.push(format!(
            "Windows Registry reported '{path}', which failed directory validation"
        ));
    }

    // Strategy 3b: Battle.net.config DefaultInstallPath
    if let Some(path) = detect_via_bnet_config() {
        if validate_heroes_path(&path) {
            let path_str = path.to_string_lossy().to_string();
            return DetectionResult {
                path: Some(normalize_display_path(&path_str)),
                source: Some(DetectionSource::BattleNetConfig),
                details: "Detected via Battle.net.config".to_string(),
            };
        }
    }

    // Strategy 4: Default installation directories
    for candidate in default_install_candidates() {
        if validate_heroes_path(&candidate) {
            let path_str = candidate.to_string_lossy().to_string();
            return DetectionResult {
                path: Some(normalize_display_path(&path_str)),
                source: Some(DetectionSource::DefaultPath),
                details: "Detected in default Heroes of the Storm directory".to_string(),
            };
        }
    }

    DetectionResult {
        path: None,
        source: None,
        details: if diagnostics.is_empty() {
            "Heroes of the Storm installation not found automatically.".to_string()
        } else {
            diagnostics.join("; ")
        },
    }
}

pub fn discover_agent_ports() -> Vec<u16> {
    let mut ports = Vec::new();

    #[cfg(windows)]
    {
        for name in [
            "Global\\Battle.netHelperSvcPortObject",
            "Battle.netHelperSvcPortObject",
        ] {
            if let Some(port) = read_port_from_named_mapping(name) {
                if port > 0 && !ports.contains(&port) {
                    ports.push(port);
                }
            }
        }
    }

    if !ports.contains(&AGENT_DEFAULT_PORT) {
        ports.push(AGENT_DEFAULT_PORT);
    }

    ports
}

#[cfg(windows)]
fn read_port_from_named_mapping(name: &str) -> Option<u16> {
    use windows_sys::Win32::Foundation::CloseHandle;
    use windows_sys::Win32::System::Memory::{
        MapViewOfFile, OpenFileMappingW, UnmapViewOfFile, FILE_MAP_READ,
    };

    let wide_name: Vec<u16> = name.encode_utf16().chain(std::iter::once(0)).collect();
    // SAFETY: Win32 FFI calls with validated null-terminated UTF-16 name and bounded 64-byte read.
    unsafe {
        let handle = OpenFileMappingW(FILE_MAP_READ, 0, wide_name.as_ptr());
        if handle.is_null() {
            return None;
        }
        let view = MapViewOfFile(handle, FILE_MAP_READ, 0, 0, 64);
        if view.Value.is_null() {
            CloseHandle(handle);
            return None;
        }
        let bytes = std::slice::from_raw_parts(view.Value as *const u8, 64);
        let parsed = parse_port_mapping_bytes(bytes);
        UnmapViewOfFile(view);
        CloseHandle(handle);
        parsed
    }
}

pub fn parse_port_mapping_bytes(bytes: &[u8]) -> Option<u16> {
    if bytes.is_empty() {
        return None;
    }

    // Check ASCII decimal representation first (e.g., "1120\0")
    let ascii_prefix: Vec<u8> = bytes.iter().copied().take_while(|&b| b != 0).collect();
    if !ascii_prefix.is_empty() && ascii_prefix.iter().all(|b| b.is_ascii_digit()) {
        if let Ok(s) = std::str::from_utf8(&ascii_prefix) {
            if let Ok(port) = s.parse::<u16>() {
                if port > 0 {
                    return Some(port);
                }
            }
        }
    }

    // Otherwise interpret as little-endian u32 or u16 port number
    if bytes.len() >= 4 {
        let val = u32::from_le_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]);
        if (1..=65535).contains(&val) {
            return Some(val as u16);
        }
    }
    if bytes.len() >= 2 {
        let val = u16::from_le_bytes([bytes[0], bytes[1]]);
        if val > 0 {
            return Some(val);
        }
    }
    None
}

/// Queries Battle.net Agent HTTP REST API using exact title-case HTTP/1.1 headers
/// (`Authorization` and `User-Agent: phoenix-agent/1.0`) as required by Agent's parser.
pub async fn detect_via_agent_api(host: &str, port: u16) -> Result<Option<String>, String> {
    let (status, body) =
        http_get_exact_headers(host, port, "/agent", &[("User-Agent", AGENT_USER_AGENT)]).await?;

    if status == 401 || status == 403 {
        return Err(format!("Agent denied access with HTTP {status}"));
    }
    if status != 200 {
        return Err(format!("Unexpected /agent HTTP status {status}"));
    }

    let agent_info: AgentInfoResponse =
        serde_json::from_str(&body).map_err(|e| format!("Invalid /agent JSON: {e}"))?;
    let auth_token = agent_info
        .authorization
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "Missing authorization token in /agent response".to_string())?;

    let auth_headers = [
        ("Authorization", auth_token.as_str()),
        ("User-Agent", AGENT_USER_AGENT),
    ];

    // Try canonical /game/heroes endpoint first
    if let Ok((200, game_body)) =
        http_get_exact_headers(host, port, "/game/heroes", &auth_headers).await
    {
        if let Some(dir) = extract_install_dir_from_game_json(&game_body) {
            return Ok(Some(dir));
        }
    }

    // Fallback: enumerate /game and check known heroes entries or product_family == "hero"
    let (list_status, list_body) =
        http_get_exact_headers(host, port, "/game", &auth_headers).await?;
    if list_status != 200 {
        return Ok(None);
    }

    let map: std::collections::HashMap<String, AgentGameListEntry> =
        serde_json::from_str(&list_body).map_err(|e| format!("Invalid /game JSON: {e}"))?;

    for (key, entry) in map {
        let lower_key = key.to_ascii_lowercase();
        let link = entry.link.unwrap_or_else(|| format!("/game/{key}"));
        let likely_heroes =
            lower_key == "heroes" || lower_key == "hero" || lower_key.starts_with("heroes_");

        if !likely_heroes {
            continue;
        }

        if let Ok((200, game_body)) = http_get_exact_headers(host, port, &link, &auth_headers).await
        {
            if let Some(dir) = extract_install_dir_from_game_json(&game_body) {
                return Ok(Some(dir));
            }
        }
    }

    Ok(None)
}

pub fn extract_install_dir_from_game_json(body: &str) -> Option<String> {
    let info: AgentGameInfo = serde_json::from_str(body).ok()?;
    if info.installed == Some(false) {
        return None;
    }
    if let Some(ref family) = info.product_family {
        let fam = family.to_ascii_lowercase();
        if !fam.is_empty() && fam != "hero" && fam != "herot" {
            return None;
        }
    }
    info.install_dir.filter(|s| !s.trim().is_empty())
}

async fn http_get_exact_headers(
    host: &str,
    port: u16,
    path: &str,
    headers: &[(&str, &str)],
) -> Result<(u16, String), String> {
    let addr = format!("{host}:{port}");
    let mut stream = tokio::time::timeout(AGENT_HTTP_TIMEOUT, TcpStream::connect(&addr))
        .await
        .map_err(|_| "Connection timed out".to_string())?
        .map_err(|e| format!("Connection failed: {e}"))?;

    let mut request =
        format!("GET {path} HTTP/1.1\r\nHost: {host}:{port}\r\nConnection: close\r\n");
    for (name, value) in headers {
        request.push_str(&format!("{name}: {value}\r\n"));
    }
    request.push_str("\r\n");

    tokio::time::timeout(AGENT_HTTP_TIMEOUT, stream.write_all(request.as_bytes()))
        .await
        .map_err(|_| "Write timed out".to_string())?
        .map_err(|e| format!("Write failed: {e}"))?;

    let mut response_bytes = Vec::new();
    tokio::time::timeout(AGENT_HTTP_TIMEOUT, stream.read_to_end(&mut response_bytes))
        .await
        .map_err(|_| "Read timed out".to_string())?
        .map_err(|e| format!("Read failed: {e}"))?;

    parse_http_response(&response_bytes)
}

fn parse_http_response(raw: &[u8]) -> Result<(u16, String), String> {
    let header_end = raw
        .windows(4)
        .position(|w| w == b"\r\n\r\n")
        .ok_or_else(|| "Malformed HTTP response".to_string())?;

    let header_text = std::str::from_utf8(&raw[..header_end])
        .map_err(|_| "Invalid UTF-8 in HTTP headers".to_string())?;
    let mut lines = header_text.lines();
    let status_line = lines
        .next()
        .ok_or_else(|| "Missing HTTP status line".to_string())?;
    let status_code = status_line
        .split_whitespace()
        .nth(1)
        .and_then(|s| s.parse::<u16>().ok())
        .ok_or_else(|| format!("Invalid HTTP status line: {status_line}"))?;

    let is_chunked = lines.any(|line| {
        let lower = line.to_ascii_lowercase();
        lower.starts_with("transfer-encoding:") && lower.contains("chunked")
    });

    let body_raw = &raw[header_end + 4..];
    let body_bytes = if is_chunked {
        decode_chunked_body(body_raw)?
    } else {
        body_raw.to_vec()
    };

    let body = String::from_utf8_lossy(&body_bytes).to_string();
    Ok((status_code, body))
}

fn decode_chunked_body(mut input: &[u8]) -> Result<Vec<u8>, String> {
    let mut out = Vec::new();
    loop {
        let line_end = input
            .windows(2)
            .position(|w| w == b"\r\n")
            .ok_or_else(|| "Malformed chunked encoding".to_string())?;
        let size_str = std::str::from_utf8(&input[..line_end])
            .map_err(|_| "Invalid chunk size".to_string())?
            .split(';')
            .next()
            .unwrap_or("")
            .trim();
        let size = usize::from_str_radix(size_str, 16)
            .map_err(|_| format!("Invalid hex chunk size: {size_str}"))?;
        input = &input[line_end + 2..];
        if size == 0 {
            break;
        }
        if input.len() < size + 2 {
            return Err("Truncated chunk body".to_string());
        }
        out.extend_from_slice(&input[..size]);
        input = &input[size + 2..];
    }
    Ok(out)
}

fn detect_via_product_db() -> Option<String> {
    let db_path = product_db_path()?;
    let bytes = std::fs::read(db_path).ok()?;
    parse_heroes_path_from_product_db(&bytes)
}

fn product_db_path() -> Option<PathBuf> {
    #[cfg(windows)]
    {
        let program_data =
            std::env::var("PROGRAMDATA").unwrap_or_else(|_| "C:\\ProgramData".to_string());
        Some(PathBuf::from(program_data).join("Battle.net\\Agent\\product.db"))
    }
    #[cfg(target_os = "macos")]
    {
        Some(PathBuf::from("/Users/Shared/Battle.net/Agent/product.db"))
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    {
        None
    }
}

/// Pure-Rust protobuf wire decoder for Blizzard Agent's `product.db`.
///
/// Schema subset:
/// - `Database`: field 1 (repeated, length-delimited) = `ProductInstall`
/// - `ProductInstall`: field 1 (string) = `uid`, field 2 (string) = `product_code`,
///   field 3 (length-delimited) = `UserSettings`
/// - `UserSettings`: field 1 (string) = `install_path`
pub fn parse_heroes_path_from_product_db(bytes: &[u8]) -> Option<String> {
    let mut cursor = 0usize;
    while cursor < bytes.len() {
        let (field_num, wire_type) = read_tag(bytes, &mut cursor)?;
        if field_num == 1 && wire_type == 2 {
            let msg = read_length_delimited(bytes, &mut cursor)?;
            if let Some(path) = parse_product_install_message(msg) {
                return Some(path);
            }
        } else {
            skip_field(bytes, &mut cursor, wire_type)?;
        }
    }
    None
}

fn parse_product_install_message(bytes: &[u8]) -> Option<String> {
    let mut cursor = 0usize;
    let mut uid: Option<String> = None;
    let mut product_code: Option<String> = None;
    let mut install_path: Option<String> = None;

    while cursor < bytes.len() {
        let (field_num, wire_type) = read_tag(bytes, &mut cursor)?;
        match (field_num, wire_type) {
            (1, 2) => {
                let raw = read_length_delimited(bytes, &mut cursor)?;
                uid = std::str::from_utf8(raw).ok().map(|s| s.to_string());
            }
            (2, 2) => {
                let raw = read_length_delimited(bytes, &mut cursor)?;
                product_code = std::str::from_utf8(raw).ok().map(|s| s.to_string());
            }
            (3, 2) => {
                let settings_raw = read_length_delimited(bytes, &mut cursor)?;
                install_path = parse_user_settings_install_path(settings_raw);
            }
            _ => skip_field(bytes, &mut cursor, wire_type)?,
        }
    }

    let is_heroes = uid
        .as_deref()
        .is_some_and(|u| u.eq_ignore_ascii_case("heroes"))
        || product_code
            .as_deref()
            .is_some_and(|p| p.eq_ignore_ascii_case("hero"));

    if is_heroes {
        install_path.filter(|p| !p.trim().is_empty())
    } else {
        None
    }
}

fn parse_user_settings_install_path(bytes: &[u8]) -> Option<String> {
    let mut cursor = 0usize;
    while cursor < bytes.len() {
        let (field_num, wire_type) = read_tag(bytes, &mut cursor)?;
        if field_num == 1 && wire_type == 2 {
            let raw = read_length_delimited(bytes, &mut cursor)?;
            return std::str::from_utf8(raw).ok().map(|s| s.to_string());
        }
        skip_field(bytes, &mut cursor, wire_type)?;
    }
    None
}

fn read_varint(bytes: &[u8], cursor: &mut usize) -> Option<u64> {
    let mut result = 0u64;
    let mut shift = 0u32;
    while *cursor < bytes.len() && shift < 64 {
        let byte = bytes[*cursor];
        *cursor += 1;
        result |= ((byte & 0x7f) as u64) << shift;
        if (byte & 0x80) == 0 {
            return Some(result);
        }
        shift += 7;
    }
    None
}

fn read_tag(bytes: &[u8], cursor: &mut usize) -> Option<(u32, u8)> {
    let key = read_varint(bytes, cursor)?;
    let field_num = (key >> 3) as u32;
    let wire_type = (key & 0x07) as u8;
    if field_num == 0 {
        return None;
    }
    Some((field_num, wire_type))
}

fn read_length_delimited<'a>(bytes: &'a [u8], cursor: &mut usize) -> Option<&'a [u8]> {
    let len = read_varint(bytes, cursor)? as usize;
    let end = cursor.checked_add(len)?;
    if end > bytes.len() {
        return None;
    }
    let slice = &bytes[*cursor..end];
    *cursor = end;
    Some(slice)
}

fn skip_field(bytes: &[u8], cursor: &mut usize, wire_type: u8) -> Option<()> {
    match wire_type {
        0 => {
            read_varint(bytes, cursor)?;
            Some(())
        }
        1 => {
            let end = cursor.checked_add(8)?;
            if end > bytes.len() {
                return None;
            }
            *cursor = end;
            Some(())
        }
        2 => {
            read_length_delimited(bytes, cursor)?;
            Some(())
        }
        5 => {
            let end = cursor.checked_add(4)?;
            if end > bytes.len() {
                return None;
            }
            *cursor = end;
            Some(())
        }
        _ => None,
    }
}

#[cfg(windows)]
fn detect_via_windows_registry() -> Option<String> {
    use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
    use winreg::RegKey;

    let subkeys = [
        (
            HKEY_LOCAL_MACHINE,
            "SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Heroes of the Storm",
        ),
        (
            HKEY_LOCAL_MACHINE,
            "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Heroes of the Storm",
        ),
        (
            HKEY_CURRENT_USER,
            "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Heroes of the Storm",
        ),
    ];

    for (hive, subkey) in subkeys {
        if let Ok(key) = RegKey::predef(hive).open_subkey(subkey) {
            if let Ok(install_location) = key.get_value::<String, _>("InstallLocation") {
                let trimmed = install_location.trim();
                if !trimmed.is_empty() {
                    return Some(trimmed.to_string());
                }
            }
        }
    }
    None
}

fn detect_via_bnet_config() -> Option<PathBuf> {
    let config_path = bnet_config_path()?;
    let contents = std::fs::read_to_string(config_path).ok()?;
    let candidates = parse_heroes_candidates_from_bnet_config(&contents);
    candidates.into_iter().find(|p| validate_heroes_path(p))
}

fn bnet_config_path() -> Option<PathBuf> {
    #[cfg(windows)]
    {
        dirs::config_dir().map(|d| d.join("Battle.net").join("Battle.net.config"))
    }
    #[cfg(target_os = "macos")]
    {
        dirs::config_dir().map(|d| d.join("Battle.net").join("Battle.net.config"))
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    {
        None
    }
}

pub fn parse_heroes_candidates_from_bnet_config(json_str: &str) -> Vec<PathBuf> {
    let Ok(val) = serde_json::from_str::<serde_json::Value>(json_str) else {
        return Vec::new();
    };
    let Some(default_install) = val
        .pointer("/Client/Install/DefaultInstallPath")
        .and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())
    else {
        return Vec::new();
    };

    let base = PathBuf::from(default_install);
    vec![base.join("Heroes of the Storm"), base]
}

fn default_install_candidates() -> Vec<PathBuf> {
    #[cfg(windows)]
    {
        vec![
            PathBuf::from("C:\\Program Files (x86)\\Heroes of the Storm"),
            PathBuf::from("C:\\Program Files\\Heroes of the Storm"),
        ]
    }
    #[cfg(target_os = "macos")]
    {
        vec![PathBuf::from("/Applications/Heroes of the Storm")]
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    {
        Vec::new()
    }
}

pub fn validate_heroes_path(heroes_path: &Path) -> bool {
    validate_heroes_path_for_os(heroes_path, cfg!(target_os = "macos"))
}

pub fn validate_heroes_path_for_os(heroes_path: &Path, is_macos: bool) -> bool {
    if !heroes_path.is_dir() {
        return false;
    }

    let has_core_dirs =
        heroes_path.join("HeroesData").is_dir() && heroes_path.join("Versions").is_dir();
    if !has_core_dirs {
        return false;
    }

    let has_metadata_file = heroes_path.join(".build.info").is_file()
        || heroes_path.join(".product.db").is_file()
        || heroes_path.join("Launcher.db").is_file();
    if !has_metadata_file {
        return false;
    }

    if is_macos {
        heroes_path.join("Support").is_dir() || heroes_path.join("Heroes of the Storm.app").is_dir()
    } else {
        heroes_path.join("Support64").is_dir() || heroes_path.join("Support").is_dir()
    }
}

fn normalize_display_path(path: &str) -> String {
    #[cfg(windows)]
    {
        path.replace('/', "\\")
    }
    #[cfg(not(windows))]
    {
        path.to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::TempDir;
    use tokio::net::TcpListener;

    fn encode_varint(mut v: u64, out: &mut Vec<u8>) {
        loop {
            let mut byte = (v & 0x7f) as u8;
            v >>= 7;
            if v != 0 {
                byte |= 0x80;
            }
            out.push(byte);
            if v == 0 {
                break;
            }
        }
    }

    fn encode_len_field(field_num: u32, payload: &[u8], out: &mut Vec<u8>) {
        encode_varint(((field_num as u64) << 3) | 2, out);
        encode_varint(payload.len() as u64, out);
        out.extend_from_slice(payload);
    }

    fn build_product_db_fixture(entries: &[(&str, &str, &str)]) -> Vec<u8> {
        let mut db = Vec::new();
        for (uid, code, install_path) in entries {
            let mut settings = Vec::new();
            encode_len_field(1, install_path.as_bytes(), &mut settings);

            let mut install = Vec::new();
            encode_len_field(1, uid.as_bytes(), &mut install);
            encode_len_field(2, code.as_bytes(), &mut install);
            encode_len_field(3, &settings, &mut install);

            encode_len_field(1, &install, &mut db);
        }
        db
    }

    #[test]
    fn parses_heroes_from_product_db_protobuf() {
        let fixture = build_product_db_fixture(&[
            ("battle.net", "bna", "C:/Program Files (x86)/Battle.net"),
            ("heroes", "hero", "D:/Games/Heroes of the Storm"),
            ("wow_enus", "wow", "D:/Games/World of Warcraft"),
        ]);
        let found = parse_heroes_path_from_product_db(&fixture);
        assert_eq!(found.as_deref(), Some("D:/Games/Heroes of the Storm"));
    }

    #[test]
    fn parses_heroes_by_product_code_when_uid_differs() {
        let fixture = build_product_db_fixture(&[(
            "heroes_custom",
            "hero",
            "/Applications/Heroes of the Storm",
        )]);
        let found = parse_heroes_path_from_product_db(&fixture);
        assert_eq!(found.as_deref(), Some("/Applications/Heroes of the Storm"));
    }

    #[test]
    fn handles_missing_or_corrupt_product_db_gracefully() {
        assert_eq!(parse_heroes_path_from_product_db(&[]), None);
        assert_eq!(parse_heroes_path_from_product_db(&[0xff, 0xff, 0xff]), None);

        let no_heroes = build_product_db_fixture(&[("wow_enus", "wow", "C:/WoW")]);
        assert_eq!(parse_heroes_path_from_product_db(&no_heroes), None);
    }

    #[test]
    fn parses_bnet_config_default_install_path() {
        let json = r#"{
            "Client": {
                "Install": {
                    "DefaultInstallPath": "D:/Games"
                }
            }
        }"#;
        let candidates = parse_heroes_candidates_from_bnet_config(json);
        assert_eq!(
            candidates,
            vec![
                PathBuf::from("D:/Games").join("Heroes of the Storm"),
                PathBuf::from("D:/Games")
            ]
        );
    }

    #[test]
    fn handles_invalid_bnet_config_json() {
        assert!(parse_heroes_candidates_from_bnet_config("not json").is_empty());
        assert!(parse_heroes_candidates_from_bnet_config("{}").is_empty());
    }

    #[test]
    fn parses_port_mapping_ascii_and_binary() {
        let mut ascii = [0u8; 16];
        ascii[..4].copy_from_slice(b"1120");
        assert_eq!(parse_port_mapping_bytes(&ascii), Some(1120));

        let mut le32 = [0u8; 16];
        le32[..4].copy_from_slice(&57811u32.to_le_bytes());
        assert_eq!(parse_port_mapping_bytes(&le32), Some(57811));

        assert_eq!(parse_port_mapping_bytes(&[0u8; 8]), None);
    }

    #[test]
    fn validates_windows_and_macos_heroes_directories() {
        let tmp = TempDir::new().unwrap();
        let root = tmp.path();
        assert!(!validate_heroes_path_for_os(root, false));

        fs::create_dir(root.join("HeroesData")).unwrap();
        fs::create_dir(root.join("Versions")).unwrap();
        fs::create_dir(root.join("Support64")).unwrap();
        fs::write(root.join(".build.info"), b"ok").unwrap();

        assert!(validate_heroes_path_for_os(root, false));
        assert!(!validate_heroes_path_for_os(root, true));

        fs::create_dir(root.join("Support")).unwrap();
        assert!(validate_heroes_path_for_os(root, true));
    }

    #[test]
    fn extracts_install_dir_from_agent_game_json() {
        let ok_json = r#"{
            "install_dir": "C:/Program Files (x86)/Heroes of the Storm",
            "installed": true,
            "product_family": "hero"
        }"#;
        assert_eq!(
            extract_install_dir_from_game_json(ok_json).as_deref(),
            Some("C:/Program Files (x86)/Heroes of the Storm")
        );

        let not_installed = r#"{
            "install_dir": "C:/Program Files (x86)/Heroes of the Storm",
            "installed": false,
            "product_family": "hero"
        }"#;
        assert_eq!(extract_install_dir_from_game_json(not_installed), None);

        let wrong_family = r#"{
            "install_dir": "C:/Program Files (x86)/World of Warcraft",
            "installed": true,
            "product_family": "wow"
        }"#;
        assert_eq!(extract_install_dir_from_game_json(wrong_family), None);
    }

    #[tokio::test]
    async fn agent_api_sends_exact_title_case_headers_and_reads_install_dir() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();

        let server = tokio::spawn(async move {
            for _ in 0..2 {
                let (mut socket, _) = listener.accept().await.unwrap();
                let mut buf = [0u8; 2048];
                let n = socket.read(&mut buf).await.unwrap();
                let req = String::from_utf8_lossy(&buf[..n]);

                if req.starts_with("GET /agent ") {
                    assert!(req.contains("User-Agent: phoenix-agent/1.0\r\n"));
                    let body = r#"{"authorization":"secret-token-123"}"#;
                    let resp = format!(
                        "HTTP/1.1 200 OK\r\nContent-Length: {}\r\n\r\n{}",
                        body.len(),
                        body
                    );
                    socket.write_all(resp.as_bytes()).await.unwrap();
                } else if req.starts_with("GET /game/heroes ") {
                    assert!(req.contains("Authorization: secret-token-123\r\n"));
                    assert!(req.contains("User-Agent: phoenix-agent/1.0\r\n"));
                    let body = r#"{"install_dir":"C:/Games/Heroes of the Storm","installed":true,"product_family":"hero"}"#;
                    let resp = format!(
                        "HTTP/1.1 200 OK\r\nContent-Length: {}\r\n\r\n{}",
                        body.len(),
                        body
                    );
                    socket.write_all(resp.as_bytes()).await.unwrap();
                }
            }
        });

        let result = detect_via_agent_api("127.0.0.1", port).await.unwrap();
        assert_eq!(result.as_deref(), Some("C:/Games/Heroes of the Storm"));
        server.await.unwrap();
    }

    #[tokio::test]
    async fn agent_api_handles_401_unauthorized_cleanly() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();

        let server = tokio::spawn(async move {
            let (mut socket, _) = listener.accept().await.unwrap();
            let mut buf = [0u8; 1024];
            let _ = socket.read(&mut buf).await;
            let resp = "HTTP/1.1 401 Unauthorized\r\nContent-Length: 0\r\n\r\n";
            socket.write_all(resp.as_bytes()).await.unwrap();
        });

        let err = detect_via_agent_api("127.0.0.1", port).await.unwrap_err();
        assert!(err.contains("401"));
        server.await.unwrap();
    }

    #[tokio::test]
    async fn agent_api_falls_back_to_game_list_and_decodes_chunked_response() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();

        let server = tokio::spawn(async move {
            for _ in 0..3 {
                let (mut socket, _) = listener.accept().await.unwrap();
                let mut buf = [0u8; 2048];
                let n = socket.read(&mut buf).await.unwrap();
                let req = String::from_utf8_lossy(&buf[..n]);

                if req.starts_with("GET /agent ") {
                    let body = r#"{"authorization":"tok"}"#;
                    let resp = format!(
                        "HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n{:x}\r\n{}\r\n0\r\n\r\n",
                        body.len(),
                        body
                    );
                    socket.write_all(resp.as_bytes()).await.unwrap();
                } else if req.starts_with("GET /game/heroes ") {
                    let resp = "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n";
                    socket.write_all(resp.as_bytes()).await.unwrap();
                } else if req.starts_with("GET /game ") {
                    let body = r#"{"heroes_ptr":{"link":"/game/heroes_ptr"}}"#;
                    let resp = format!(
                        "HTTP/1.1 200 OK\r\nContent-Length: {}\r\n\r\n{}",
                        body.len(),
                        body
                    );
                    socket.write_all(resp.as_bytes()).await.unwrap();
                }
            }
            // Fourth request for /game/heroes_ptr
            let (mut socket, _) = listener.accept().await.unwrap();
            let mut buf = [0u8; 2048];
            let _ = socket.read(&mut buf).await.unwrap();
            let body = r#"{"install_dir":"E:/HotS_PTR","installed":true,"product_family":"herot"}"#;
            let resp = format!(
                "HTTP/1.1 200 OK\r\nContent-Length: {}\r\n\r\n{}",
                body.len(),
                body
            );
            socket.write_all(resp.as_bytes()).await.unwrap();
        });

        let result = detect_via_agent_api("127.0.0.1", port).await.unwrap();
        assert_eq!(result.as_deref(), Some("E:/HotS_PTR"));
        server.await.unwrap();
    }

    #[tokio::test]
    #[ignore = "Live check against local Battle.net and Heroes of the Storm installation"]
    async fn live_local_bnet_detection() {
        let result = detect_heroes_path().await;
        println!("Live detection result: {result:?}");
        assert!(
            result.path.is_some(),
            "Expected local Heroes of the Storm installation to be detected: {}",
            result.details
        );
    }
}
