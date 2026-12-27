//! Display language of the app.
//!
//! Text is translated where it is produced: the UI has its own catalog in `src/i18n`, and
//! everything the backend shows (map slots, messages, errors, native dialogs) uses `t!` with
//! the catalogs in `src-tauri/locales`. Low-level causes embedded in errors stay as reported.

use serde::{Deserialize, Serialize};

/// The languages of Heroes of the Storm.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(from = "String", into = "String")]
pub enum Language {
    De,
    En,
    EsEs,
    EsMx,
    Fr,
    It,
    Ko,
    Pl,
    PtBr,
    Ru,
    ZhCn,
    ZhTw,
}

impl Language {
    /// Best match for a game locale code such as `kokr` or a standard tag such as `es-AR` or
    /// `zh-Hant-HK` (also found in settings saved by older versions); English when unsupported.
    pub fn from_locale(tag: &str) -> Self {
        let tag = tag.replace('_', "-").to_ascii_lowercase();
        let mut parts = tag.split('-');
        let language = parts.next().unwrap_or_default();
        let subtags: Vec<&str> = parts.collect();
        let has = |subtag: &str| subtags.contains(&subtag);
        match language {
            "de" | "dede" => Self::De,
            "eses" => Self::EsEs,
            "esmx" => Self::EsMx,
            // Spanish outside Spain is the Latin American variant.
            "es" if subtags.is_empty() || has("es") => Self::EsEs,
            "es" => Self::EsMx,
            "fr" | "frfr" => Self::Fr,
            "it" | "itit" => Self::It,
            "ko" | "kokr" => Self::Ko,
            "pl" | "plpl" => Self::Pl,
            "pt" | "ptbr" => Self::PtBr,
            "ru" | "ruru" => Self::Ru,
            "zhcn" => Self::ZhCn,
            "zhtw" => Self::ZhTw,
            // The script decides; without one, the region implies it.
            "zh" if has("hans") => Self::ZhCn,
            "zh" if ["hant", "tw", "hk", "mo"].into_iter().any(has) => Self::ZhTw,
            "zh" => Self::ZhCn,
            _ => Self::En,
        }
    }

    /// Language of the operating system, used until the user picks one.
    pub fn system() -> Self {
        sys_locale::get_locale().map_or(Self::En, |tag| Self::from_locale(&tag))
    }

    /// Locale code used by the game, the catalogs, and the settings file.
    pub fn code(self) -> &'static str {
        match self {
            Self::De => "dede",
            Self::En => "enus",
            Self::EsEs => "eses",
            Self::EsMx => "esmx",
            Self::Fr => "frfr",
            Self::It => "itit",
            Self::Ko => "kokr",
            Self::Pl => "plpl",
            Self::PtBr => "ptbr",
            Self::Ru => "ruru",
            Self::ZhCn => "zhcn",
            Self::ZhTw => "zhtw",
        }
    }

    /// Makes this the language of all backend text from now on.
    pub fn activate(self) {
        rust_i18n::set_locale(self.code());
    }
}

/// Unknown values fall back to English, so they never invalidate the whole settings file.
impl From<String> for Language {
    fn from(tag: String) -> Self {
        Self::from_locale(&tag)
    }
}

impl From<Language> for String {
    fn from(language: Language) -> Self {
        language.code().to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;
    use std::collections::BTreeMap;

    #[test]
    fn matches_regional_locales_and_falls_back_to_english() {
        for (tag, expected) in [
            ("de-AT", Language::De),
            ("es", Language::EsEs),
            ("es-ES", Language::EsEs),
            ("es-MX", Language::EsMx),
            ("ES_ar", Language::EsMx),
            ("es-419", Language::EsMx),
            ("pt-PT", Language::PtBr),
            ("zh", Language::ZhCn),
            ("zh-CN", Language::ZhCn),
            ("zh-Hans-HK", Language::ZhCn),
            ("zh-Hant-HK", Language::ZhTw),
            ("zh-TW", Language::ZhTw),
            ("en-US", Language::En),
            ("ja-JP", Language::En),
            ("est", Language::En),
            ("", Language::En),
        ] {
            assert_eq!(Language::from_locale(tag), expected, "{tag}");
        }
    }

    #[test]
    fn every_catalog_belongs_to_a_language_and_survives_serialization() {
        let locales = rust_i18n::available_locales!();
        assert_eq!(locales.len(), 12);
        for code in locales {
            let language: Language = serde_json::from_value(code.to_string().into()).unwrap();
            assert_eq!(serde_json::to_value(language).unwrap(), *code);
        }
    }

    /// Maps every flattened key to its sorted placeholders.
    fn placeholders(raw: &str) -> BTreeMap<String, Vec<String>> {
        fn walk(prefix: &str, value: &Value, out: &mut BTreeMap<String, Vec<String>>) {
            match value {
                Value::Object(map) => {
                    for (key, child) in map {
                        walk(&format!("{prefix}.{key}"), child, out);
                    }
                }
                other => {
                    let text = other.as_str().expect("translations are strings");
                    let mut names: Vec<String> = text
                        .split("%{")
                        .skip(1)
                        .map(|rest| rest.split('}').next().unwrap().to_string())
                        .collect();
                    names.sort();
                    out.insert(prefix.to_string(), names);
                }
            }
        }
        let mut out = BTreeMap::new();
        walk("", &serde_json::from_str(raw).unwrap(), &mut out);
        out
    }

    #[test]
    fn catalogs_have_the_same_keys_and_placeholders() {
        let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/locales");
        let read = |path| placeholders(&std::fs::read_to_string(path).unwrap());
        let english = read(format!("{dir}/enus.json").into());
        for entry in std::fs::read_dir(dir).unwrap() {
            let path: std::path::PathBuf = entry.unwrap().path();
            assert_eq!(read(path.clone()), english, "{}", path.display());
        }
    }

    #[test]
    fn translates_with_arguments() {
        assert_eq!(
            rust_i18n::t!("map.deleted", locale = "eses", slot = "X"),
            "X se ha eliminado correctamente. Se restaurará el mapa original."
        );
    }
}
