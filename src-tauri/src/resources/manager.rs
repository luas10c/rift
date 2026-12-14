use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::UNIX_EPOCH;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State};

use super::resolver::{items_dir, map_file, read_map, resources_root, status_file};

pub(crate) fn is_safe_icon_stem(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 80
        && s != "."
        && s != ".."
        && !s.contains("..")
        && s.chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | '.'))
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LocalizedDbcText {
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub en_us: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub pt_br: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub es_es: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub es_mx: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub ru_ru: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub fallback: String,
}

impl LocalizedDbcText {
    pub fn is_empty(&self) -> bool {
        self.en_us.is_empty()
            && self.pt_br.is_empty()
            && self.es_es.is_empty()
            && self.es_mx.is_empty()
            && self.ru_ru.is_empty()
            && self.fallback.is_empty()
    }

    pub fn pick_lang(&self, lang: &str) -> Option<&str> {
        let norm = lang.to_ascii_lowercase();
        let candidates: [&str; 6] = if norm.starts_with("pt") {
            [
                &self.pt_br,
                &self.en_us,
                &self.fallback,
                &self.es_es,
                &self.es_mx,
                &self.ru_ru,
            ]
        } else if norm.starts_with("es-mx") || norm.starts_with("es-ar") {
            [
                &self.es_mx,
                &self.es_es,
                &self.en_us,
                &self.fallback,
                &self.pt_br,
                &self.ru_ru,
            ]
        } else if norm.starts_with("es") {
            [
                &self.es_es,
                &self.es_mx,
                &self.en_us,
                &self.fallback,
                &self.pt_br,
                &self.ru_ru,
            ]
        } else if norm.starts_with("ru") {
            [
                &self.ru_ru,
                &self.en_us,
                &self.fallback,
                &self.es_es,
                &self.es_mx,
                &self.pt_br,
            ]
        } else {
            [
                &self.en_us,
                &self.fallback,
                &self.pt_br,
                &self.es_es,
                &self.es_mx,
                &self.ru_ru,
            ]
        };
        candidates.into_iter().find(|s| !s.trim().is_empty())
    }
}

fn is_zero_u32(v: &u32) -> bool {
    *v == 0
}

fn is_zero_u32_3(v: &[u32; 3]) -> bool {
    *v == [0, 0, 0]
}

fn is_zero_i32_3(v: &[i32; 3]) -> bool {
    *v == [0, 0, 0]
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SpellDbcRecord {
    #[serde(default, skip_serializing_if = "LocalizedDbcText::is_empty")]
    pub name: LocalizedDbcText,
    #[serde(default, skip_serializing_if = "LocalizedDbcText::is_empty")]
    pub rank: LocalizedDbcText,
    #[serde(default, skip_serializing_if = "LocalizedDbcText::is_empty")]
    pub description: LocalizedDbcText,
    #[serde(default, skip_serializing_if = "LocalizedDbcText::is_empty")]
    pub aura_description: LocalizedDbcText,
    #[serde(default, skip_serializing_if = "is_zero_u32")]
    pub spell_icon_id: u32,
    #[serde(default, skip_serializing_if = "is_zero_u32")]
    pub casting_time_index: u32,
    #[serde(default, skip_serializing_if = "is_zero_u32")]
    pub recovery_time: u32,
    #[serde(default, skip_serializing_if = "is_zero_u32")]
    pub duration_index: u32,
    #[serde(default, skip_serializing_if = "is_zero_u32")]
    pub power_type: u32,
    #[serde(default, skip_serializing_if = "is_zero_u32")]
    pub mana_cost: u32,
    #[serde(default, skip_serializing_if = "is_zero_u32")]
    pub mana_cost_percentage: u32,
    #[serde(default, skip_serializing_if = "is_zero_u32")]
    pub range_index: u32,
    #[serde(default, skip_serializing_if = "is_zero_u32")]
    pub school_mask: u32,
    #[serde(default, skip_serializing_if = "is_zero_u32")]
    pub proc_chance: u32,
    #[serde(default, skip_serializing_if = "is_zero_u32")]
    pub proc_charges: u32,
    #[serde(default, skip_serializing_if = "is_zero_i32_3")]
    pub effect_base_points: [i32; 3],
    #[serde(default, skip_serializing_if = "is_zero_u32_3")]
    pub effect_die_sides: [u32; 3],
    #[serde(default, skip_serializing_if = "is_zero_u32_3")]
    pub effect_radius_index: [u32; 3],
    #[serde(default, skip_serializing_if = "is_zero_u32_3")]
    pub effect_amplitude: [u32; 3],
    #[serde(default, skip_serializing_if = "is_zero_u32_3")]
    pub effect_chain_target: [u32; 3],
}

/// Tooltip DBC data as generated offline by the `extractor` project and
/// shipped as `dbc/<build>/tooltip.json`. The app only reads this bundle.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SharedDbcData {
    #[serde(default)]
    pub cast_times: HashMap<u32, i32>,
    #[serde(default)]
    pub ranges: HashMap<u32, (f32, f32)>,
    #[serde(default)]
    pub durations: HashMap<u32, i32>,
    #[serde(default)]
    pub radii: HashMap<u32, f32>,
    #[serde(default)]
    pub spell_icons: HashMap<u32, String>,
    /// MoP 5.4.8 (18414) only: maps `item_template.entry` (from `Item-sparse.db2`)
    /// to `ItemNameDescription.dbc` ID (e.g. Heroic Warforged, Warforged,
    /// Raid Finder, Flexible, Thunderforged).
    #[serde(default)]
    pub item_name_descriptions: HashMap<u32, u32>,
    /// MoP 5.4.8 (18414) only: maps `ItemNameDescription.dbc` ID to its RGB
    /// color integer (e.g. `0x00FF00` -> `#00FF00`).
    #[serde(default)]
    pub item_name_description_colors: HashMap<u32, u32>,
}

#[derive(Default)]
pub struct IconPackRuntimeState {
    pub(crate) shared_cache: Mutex<HashMap<String, Arc<SharedDbcData>>>,
    /// Loaded `.dat` containers keyed by file path. Populated lazily
    /// on the first record request per build/lang/file; records are
    /// decoded from byte slices on demand, never parsed eagerly.
    pub(crate) dat_cache: Mutex<HashMap<String, Arc<crate::resources::dat::DatContainer>>>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TooltipDbcStatus {
    pub build: String,
    pub imported: bool,
    pub spell_count: usize,
    pub enchantment_count: usize,
    pub item_set_count: usize,
    #[serde(default)]
    pub item_name_description_count: usize,
    pub duration_count: usize,
    pub radius_count: usize,
    pub spell_icon_count: usize,
    pub spell_cast_time_count: usize,
    pub spell_range_count: usize,
    #[serde(default)]
    pub detected_locales: Vec<String>,
    pub source_dir: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IconPackStatus {
    pub build: String,
    pub label: String,
    pub engine_hint: String,
    pub imported: bool,
    pub records: u64,
    pub with_icon: u64,
    pub distinct_icons: u64,
    pub downloaded: u64,
    #[serde(default)]
    pub extra_icons: u64,
    pub bytes: u64,
    #[serde(default)]
    pub dbc_bytes: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub updated_at: Option<u64>,
    pub state: String,
}

pub(crate) const KNOWN_BUILDS: &[(&str, &str, &str)] = &[
    ("5875", "Classic 1.12.1 (5875)", ""),
    ("8606", "TBC 2.4.3 (8606)", ""),
    ("12340", "WotLK 3.3.5a (12340)", ""),
    ("18414", "MoP 5.4.8 (18414)", ""),
];

pub(crate) fn is_valid_build_id(build: &str) -> bool {
    !build.is_empty() && build.len() <= 10 && build.bytes().all(|b| b.is_ascii_digit())
}

pub(crate) fn known_build(build: &str) -> Option<(&'static str, &'static str)> {
    if let Some((b, _, hint)) = KNOWN_BUILDS.iter().find(|(b, _, _)| *b == build) {
        return Some((*b, *hint));
    }
    if is_valid_build_id(build) {
        return Some(("", ""));
    }
    None
}

fn metadata_mtime_ms(meta: &fs::Metadata) -> Option<u64> {
    meta.modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
}

fn path_mtime_ms(path: &Path) -> Option<u64> {
    fs::metadata(path).ok().and_then(|m| metadata_mtime_ms(&m))
}

fn dir_size_and_mtime(dir: &Path) -> (u64, Option<u64>) {
    let mut total_bytes = 0u64;
    let mut latest_mtime = path_mtime_ms(dir);
    let Ok(entries) = fs::read_dir(dir) else {
        return (0, None);
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if let Ok(meta) = entry.metadata() {
            if let Some(ms) = metadata_mtime_ms(&meta) {
                latest_mtime = Some(latest_mtime.map_or(ms, |cur| cur.max(ms)));
            }
            if meta.is_file() {
                total_bytes += meta.len();
            } else if meta.is_dir() {
                let (sub_bytes, sub_mtime) = dir_size_and_mtime(&path);
                total_bytes += sub_bytes;
                if let Some(ms) = sub_mtime {
                    latest_mtime = Some(latest_mtime.map_or(ms, |cur| cur.max(ms)));
                }
            }
        }
    }
    (total_bytes, latest_mtime)
}

fn scan_dir(root: &Path, build: &str) -> (HashSet<String>, u64, Option<u64>) {
    let dir = items_dir(root, build);
    let mut stems = HashSet::new();
    let mut bytes = 0u64;
    let mut latest_mtime = path_mtime_ms(&dir);
    if let Ok(entries) = fs::read_dir(&dir) {
        for entry in entries.flatten() {
            if let Ok(meta) = entry.metadata() {
                let path = entry.path();
                let is_icon = path
                    .extension()
                    .and_then(|s| s.to_str())
                    .is_some_and(|ext| {
                        ext.eq_ignore_ascii_case("jpg") || ext.eq_ignore_ascii_case("png")
                    });
                if meta.is_file() && is_icon {
                    bytes += meta.len();
                    if meta.len() > 0 {
                        if let Some(stem) = path.file_stem().and_then(|s| s.to_str()) {
                            stems.insert(stem.to_owned());
                        }
                    }
                    if let Some(ms) = metadata_mtime_ms(&meta) {
                        latest_mtime = Some(latest_mtime.map_or(ms, |cur| cur.max(ms)));
                    }
                }
            }
        }
    }
    (stems, bytes, latest_mtime)
}

fn build_icon_pack_status(
    root: &Path,
    build: &str,
    label: &str,
    engine_hint: &str,
) -> IconPackStatus {
    let map = read_map(root, build);
    let (cached_stems, bytes, icons_mtime) = scan_dir(root, build);
    let (dbc_bytes, dbc_mtime) = dir_size_and_mtime(&root.join("dbc").join(build));
    let map_mtime = path_mtime_ms(&map_file(root, build));

    let (records, with_icon, distinct_icons, downloaded, extra_icons, imported) = match map {
        Some(map) => {
            let count = map.len() as u64;
            let expected: HashSet<&str> = map
                .values()
                .map(String::as_str)
                .filter(|s| is_safe_icon_stem(s))
                .collect();
            let distinct = expected.len() as u64;
            let matched = cached_stems
                .iter()
                .filter(|stem| expected.contains(stem.as_str()))
                .count() as u64;
            let extras = cached_stems.len() as u64 - matched;
            (count, count, distinct, matched, extras, true)
        }
        None => (0, 0, 0, 0, cached_stems.len() as u64, false),
    };

    let updated_at = [icons_mtime, dbc_mtime, map_mtime]
        .into_iter()
        .flatten()
        .max();

    let pack_state = if !imported {
        "missing"
    } else if downloaded >= distinct_icons.max(1) {
        "ready"
    } else {
        "imported"
    }
    .to_owned();

    IconPackStatus {
        build: build.to_owned(),
        label: label.to_owned(),
        engine_hint: engine_hint.to_owned(),
        imported,
        records,
        with_icon,
        distinct_icons,
        downloaded,
        extra_icons,
        bytes,
        dbc_bytes,
        updated_at,
        state: pack_state,
    }
}

#[tauri::command]
pub async fn list_icon_packs(
    app: AppHandle,
    _state: State<'_, IconPackRuntimeState>,
) -> Result<Vec<IconPackStatus>, String> {
    tokio::task::spawn_blocking(move || {
        let root = resources_root(&app)?;
        let mut out = Vec::with_capacity(KNOWN_BUILDS.len());
        for (build, label, engine_hint) in KNOWN_BUILDS {
            out.push(build_icon_pack_status(&root, build, label, engine_hint));
        }
        Ok(out)
    })
    .await
    .map_err(|e| e.to_string())?
}

pub(crate) fn tooltip_lang_tag(lang: &str) -> String {
    let cleaned: String = lang
        .chars()
        .filter(|c| c.is_ascii_alphabetic() || *c == '-')
        .collect();
    if cleaned.is_empty() {
        "en-US".to_string()
    } else {
        cleaned
    }
}

pub(crate) fn load_shared_dbc_data(
    root: &Path,
    state: &IconPackRuntimeState,
    build: &str,
) -> Result<Arc<SharedDbcData>, String> {
    if let Ok(guard) = state.shared_cache.lock() {
        if let Some(hit) = guard.get(build) {
            return Ok(Arc::clone(hit));
        }
    }
    let resolved_build = resolve_dbc_build(root, build);
    let path = root.join("dbc").join(&resolved_build).join("shared.json");
    let raw = match fs::read_to_string(&path) {
        Ok(raw) => raw,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound && resolved_build != "12340" => {
            let fallback = root.join("dbc").join("12340").join("shared.json");
            fs::read_to_string(&fallback)
                .map_err(|_| format!("shared.json not found for build {build}: {e}"))?
        }
        Err(e) => return Err(format!("shared.json not found for build {build}: {e}")),
    };
    let shared: SharedDbcData = serde_json::from_str(&raw)
        .map_err(|e| format!("invalid shared.json for build {build}: {e}"))?;
    let arc = Arc::new(shared);
    if let Ok(mut guard) = state.shared_cache.lock() {
        guard.insert(build.to_owned(), Arc::clone(&arc));
    }
    Ok(arc)
}

pub(crate) fn resolve_dbc_build(root: &Path, build: &str) -> String {
    let primary = root.join("dbc").join(build);
    if primary.is_dir() || build == "12340" {
        return build.to_string();
    }
    let fallback = root.join("dbc").join("12340");
    if fallback.is_dir() {
        "12340".to_string()
    } else {
        build.to_string()
    }
}

pub(crate) fn load_shared_dbc_data_exact(
    root: &Path,
    state: &IconPackRuntimeState,
    build: &str,
) -> Result<Option<Arc<SharedDbcData>>, String> {
    let exact_key = format!("exact:{build}");
    if let Ok(guard) = state.shared_cache.lock() {
        if let Some(hit) = guard.get(&exact_key) {
            return Ok(Some(Arc::clone(hit)));
        }
    }
    let path = root.join("dbc").join(build).join("shared.json");
    let raw = match fs::read_to_string(&path) {
        Ok(raw) => raw,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(format!("failed to read {}: {e}", path.display())),
    };
    let shared: SharedDbcData = serde_json::from_str(&raw)
        .map_err(|e| format!("invalid shared.json for build {build}: {e}"))?;
    let arc = Arc::new(shared);
    if let Ok(mut guard) = state.shared_cache.lock() {
        guard.insert(exact_key, Arc::clone(&arc));
    }
    Ok(Some(arc))
}

pub(crate) fn load_build_dat_container_exact(
    root: &Path,
    state: &IconPackRuntimeState,
    build: &str,
    file_name: &str,
    magic: &[u8; 4],
) -> Result<Option<Arc<crate::resources::dat::DatContainer>>, String> {
    let path = root.join("dbc").join(build).join(file_name);
    if !path.exists() {
        return Ok(None);
    }
    let key = path.to_string_lossy().into_owned();
    if let Ok(guard) = state.dat_cache.lock() {
        if let Some(hit) = guard.get(&key) {
            return Ok(Some(Arc::clone(hit)));
        }
    }
    let container = crate::resources::dat::DatContainer::load(&path, magic, build)
        .map_err(|e| format!("{}: {e}", path.display()))?;
    let arc = Arc::new(container);
    if let Ok(mut guard) = state.dat_cache.lock() {
        guard.insert(key, Arc::clone(&arc));
    }
    Ok(Some(arc))
}

pub(crate) fn load_dat_container_exact(
    root: &Path,
    state: &IconPackRuntimeState,
    build: &str,
    lang_tag: &str,
    file_name: &str,
    magic: &[u8; 4],
) -> Result<Option<Arc<crate::resources::dat::DatContainer>>, String> {
    let path = root.join("dbc").join(build).join(lang_tag).join(file_name);
    if !path.exists() {
        return Ok(None);
    }
    let key = path.to_string_lossy().into_owned();
    if let Ok(guard) = state.dat_cache.lock() {
        if let Some(hit) = guard.get(&key) {
            return Ok(Some(Arc::clone(hit)));
        }
    }
    let container = crate::resources::dat::DatContainer::load(&path, magic, build)
        .map_err(|e| format!("{}: {e}", path.display()))?;
    let arc = Arc::new(container);
    if let Ok(mut guard) = state.dat_cache.lock() {
        guard.insert(key, Arc::clone(&arc));
    }
    Ok(Some(arc))
}

pub(crate) fn load_dat_container(
    root: &Path,
    state: &IconPackRuntimeState,
    build: &str,
    lang_tag: &str,
    file_name: &str,
    magic: &[u8; 4],
) -> Result<Option<Arc<crate::resources::dat::DatContainer>>, String> {
    let resolved_build = resolve_dbc_build(root, build);
    let mut candidate_builds = vec![resolved_build];
    if candidate_builds[0] != "12340" {
        candidate_builds.push("12340".to_string());
    }
    let mut first_error: Option<String> = None;
    for candidate_build in &candidate_builds {
        let path = root
            .join("dbc")
            .join(candidate_build)
            .join(lang_tag)
            .join(file_name);
        if !path.exists() {
            continue;
        }
        let key = path.to_string_lossy().into_owned();
        if let Ok(guard) = state.dat_cache.lock() {
            if let Some(hit) = guard.get(&key) {
                return Ok(Some(Arc::clone(hit)));
            }
        }
        match crate::resources::dat::DatContainer::load(&path, magic, candidate_build) {
            Ok(container) => {
                let arc = Arc::new(container);
                if let Ok(mut guard) = state.dat_cache.lock() {
                    guard.insert(key, Arc::clone(&arc));
                }
                return Ok(Some(arc));
            }
            Err(e) => {
                if first_error.is_none() {
                    first_error = Some(format!("{}: {e}", path.display()));
                }
            }
        }
    }
    match first_error {
        Some(e) => Err(e),
        None => Ok(None),
    }
}

fn count_json_files(dir: &Path) -> usize {
    let Ok(entries) = fs::read_dir(dir) else {
        return 0;
    };
    entries
        .flatten()
        .filter(|entry| entry.path().extension().is_some_and(|ext| ext == "json"))
        .count()
}

fn app_tag_to_dbc_code(tag: &str) -> String {
    match tag {
        "pt-BR" => "ptBR".to_string(),
        "en-US" => "enUS".to_string(),
        "es-ES" => "esES".to_string(),
        "es-MX" | "es-AR" => "esMX".to_string(),
        "ru-RU" => "ruRU".to_string(),
        other => other.replace('-', ""),
    }
}

fn first_index_file(dir: &Path, lang: Option<&str>) -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Some(lang) = lang {
        candidates.push(dir.join(format!("index.{}.json", tooltip_lang_tag(lang))));
    }
    candidates.push(dir.join("index.en-US.json"));
    for candidate in &candidates {
        if candidate.exists() {
            return Some(candidate.clone());
        }
    }
    let mut extra: Vec<PathBuf> = fs::read_dir(dir)
        .ok()?
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| {
            path.file_name()
                .and_then(|n| n.to_str())
                .is_some_and(|n| n.starts_with("index.") && n.ends_with(".json"))
        })
        .collect();
    extra.sort();
    extra.into_iter().next()
}

fn detected_locales_from_index_files(dir: &Path) -> Vec<String> {
    let mut locales = Vec::new();
    if let Ok(entries) = fs::read_dir(dir) {
        let mut tags: Vec<String> = entries
            .flatten()
            .filter_map(|entry| {
                let name = entry.file_name().to_string_lossy().into_owned();
                name.strip_prefix("index.")?
                    .strip_suffix(".json")
                    .map(str::to_owned)
            })
            .collect();
        tags.sort();
        for tag in tags {
            let code = app_tag_to_dbc_code(&tag);
            if !locales.contains(&code) {
                locales.push(code);
            }
        }
    }
    locales
}

fn count_records_in_dir(root: &Path, build: &str, kind: &str, lang: Option<&str>) -> usize {
    let dat_magic = match kind {
        "spells" => Some(crate::resources::dat::SPELLS_MAGIC),
        "enchantments" => Some(crate::resources::dat::ENCHANTMENTS_MAGIC),
        "item-sets" => Some(crate::resources::dat::ITEM_SETS_MAGIC),
        "item-name-descriptions" => Some(crate::resources::dat::ITEM_NAME_DESCRIPTIONS_MAGIC),
        _ => None,
    };
    if let Some(magic) = dat_magic {
        let mut tags: Vec<String> = Vec::new();
        if let Some(lang) = lang {
            tags.push(tooltip_lang_tag(lang));
        }
        if !tags.iter().any(|tag| tag == "en-US") {
            tags.push("en-US".to_string());
        }
        for tag in &tags {
            let path = root
                .join("dbc")
                .join(build)
                .join(tag)
                .join(format!("{kind}.dat"));
            if let Some(count) = crate::resources::dat::record_count_header(&path, magic) {
                return count;
            }
        }
        if let Ok(entries) = fs::read_dir(root.join("dbc").join(build)) {
            let mut dirs: Vec<PathBuf> = entries
                .flatten()
                .map(|entry| entry.path())
                .filter(|path| path.is_dir())
                .collect();
            dirs.sort();
            for dir in dirs {
                let path = dir.join(format!("{kind}.dat"));
                if let Some(count) = crate::resources::dat::record_count_header(&path, magic) {
                    return count;
                }
            }
        }
    }
    let base = root.join("dbc").join(build).join(kind);
    if let Some(lang) = lang {
        let count = count_json_files(&base.join(tooltip_lang_tag(lang)));
        if count > 0 {
            return count;
        }
    }
    let en_count = count_json_files(&base.join("en-US"));
    if en_count > 0 {
        return en_count;
    }
    if let Ok(entries) = fs::read_dir(&base) {
        let mut dirs: Vec<PathBuf> = entries
            .flatten()
            .map(|entry| entry.path())
            .filter(|path| path.is_dir())
            .collect();
        dirs.sort();
        if let Some(first) = dirs.first() {
            return count_json_files(first);
        }
    }
    0
}

fn status_from_files(root: &Path, build: &str, lang: Option<&str>) -> TooltipDbcStatus {
    let dir = root.join("dbc").join(build);
    let dat_spell_count = count_records_in_dir(root, build, "spells", lang);
    let spell_count = if dat_spell_count > 0 {
        dat_spell_count
    } else {
        first_index_file(&dir, lang)
            .and_then(|path| fs::read_to_string(&path).ok())
            .and_then(|raw| serde_json::from_str::<serde_json::Value>(&raw).ok())
            .and_then(|value| value.as_object().map(|map| map.len()))
            .unwrap_or(0)
    };
    let shared = fs::read_to_string(dir.join("shared.json"))
        .ok()
        .and_then(|raw| serde_json::from_str::<SharedDbcData>(&raw).ok());
    let (duration_count, radius_count, spell_icon_count, spell_cast_time_count, spell_range_count) =
        match &shared {
            Some(s) => (
                s.durations.len(),
                s.radii.len(),
                s.spell_icons.len(),
                s.cast_times.len(),
                s.ranges.len(),
            ),
            None => (0, 0, 0, 0, 0),
        };
    TooltipDbcStatus {
        build: build.to_owned(),
        imported: spell_count > 0,
        spell_count,
        enchantment_count: count_records_in_dir(root, build, "enchantments", lang),
        item_set_count: count_records_in_dir(root, build, "item-sets", lang),
        item_name_description_count: count_records_in_dir(
            root,
            build,
            "item-name-descriptions",
            lang,
        ),
        duration_count,
        radius_count,
        spell_icon_count,
        spell_cast_time_count,
        spell_range_count,
        detected_locales: detected_locales_from_index_files(&dir),
        source_dir: None,
    }
}

#[tauri::command]
pub fn get_tooltip_dbc_status(
    app: AppHandle,
    _state: State<'_, IconPackRuntimeState>,
    build: String,
    lang: Option<String>,
) -> Result<TooltipDbcStatus, String> {
    let Some((_, _)) = known_build(&build) else {
        return Err(format!("unsupported build: {build}"));
    };
    let root = resources_root(&app)?;
    Ok(status_from_files(&root, &build, lang.as_deref()))
}

#[tauri::command]
pub async fn clear_icon_pack_cache(
    app: AppHandle,
    _state: State<'_, IconPackRuntimeState>,
    build: String,
) -> Result<(), String> {
    let Some((_, _)) = known_build(&build) else {
        return Err(format!("unsupported build: {build}"));
    };
    let root = resources_root(&app)?;
    let dir = items_dir(&root, &build);
    tokio::task::spawn_blocking(move || {
        let _ = fs::remove_dir_all(dir);
    })
    .await
    .map_err(|e| format!("Failed clearing icon cache: {e}"))?;
    Ok(())
}

#[tauri::command]
pub async fn delete_icon_pack(
    app: AppHandle,
    state: State<'_, IconPackRuntimeState>,
    build: String,
) -> Result<(), String> {
    let Some((_, _)) = known_build(&build) else {
        return Err(format!("unsupported build: {build}"));
    };
    let root = resources_root(&app)?;
    let items_path = items_dir(&root, &build);
    let dbc_path = root.join("dbc").join(&build);
    let prefix = dbc_path.to_string_lossy().into_owned();

    tokio::task::spawn_blocking(move || {
        let _ = fs::remove_dir_all(items_path);
        let _ = fs::remove_dir_all(dbc_path);
    })
    .await
    .map_err(|e| format!("Failed deleting icon pack: {e}"))?;

    if let Ok(mut guard) = state.shared_cache.lock() {
        guard.remove(&build);
        guard.remove(&format!("exact:{build}"));
    }
    if let Ok(mut guard) = state.dat_cache.lock() {
        guard.retain(|key, _| !key.starts_with(&prefix));
    }
    for path in [map_file(&root, &build), status_file(&root, &build)] {
        let _ = fs::remove_file(path);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use std::fs;
    use tempfile::TempDir;

    #[test]
    fn status_counts_generated_per_file_layout() {
        let tmp = TempDir::new().expect("tempdir");
        let root = tmp.path().join("ressources");
        let dbc_dir = root.join("dbc").join("12340");
        fs::create_dir_all(dbc_dir.join("enchantments").join("en-US")).expect("mkdir enchantments");
        fs::create_dir_all(dbc_dir.join("item-sets").join("en-US")).expect("mkdir item-sets");

        fs::write(
            dbc_dir.join("index.en-US.json"),
            r#"{"133":{"name":"Fireball"},"71905":{"name":"Soul Fragment","icon":"spell_fire_fireball02"}}"#,
        )
        .expect("write index");
        fs::write(
            dbc_dir.join("enchantments").join("en-US").join("250.json"),
            r#"{"id":250,"enUs":"+3 Stamina"}"#,
        )
        .expect("write enchantment");
        fs::write(
            dbc_dir.join("enchantments").join("en-US").join("251.json"),
            r#"{"id":251,"enUs":"+3 Strength"}"#,
        )
        .expect("write enchantment 2");
        fs::write(
            dbc_dir.join("item-sets").join("en-US").join("500.json"),
            r#"{"id":500,"enUs":"Some Set"}"#,
        )
        .expect("write item set");
        fs::write(
            dbc_dir.join("shared.json"),
            r#"{"castTimes":{"1":1500},"ranges":{"35":[0,35]},"durations":{"1":4000},"radii":{"18":10},"spellIcons":{"185":"spell_fire_fireball02"}}"#,
        )
        .expect("write shared");

        let status = super::status_from_files(&root, "12340", Some("en-US"));
        assert!(status.imported);
        assert_eq!(status.spell_count, 2);
        assert_eq!(status.enchantment_count, 2);
        assert_eq!(status.item_set_count, 1);
        assert_eq!(status.duration_count, 1);
        assert_eq!(status.radius_count, 1);
        assert_eq!(status.spell_icon_count, 1);
        assert_eq!(status.spell_cast_time_count, 1);
        assert_eq!(status.spell_range_count, 1);
        assert_eq!(status.detected_locales, vec!["enUS".to_string()]);

        let missing = super::status_from_files(&root, "18414", Some("en-US"));
        assert!(!missing.imported);
        assert_eq!(missing.spell_count, 0);
    }

    #[test]
    fn status_counts_dat_layout() {
        fn dat_header(magic: &[u8; 4], build: &str, lang: &str, count: u32) -> Vec<u8> {
            fn write_string(out: &mut Vec<u8>, value: &str) {
                out.push(value.len() as u8);
                out.extend_from_slice(value.as_bytes());
            }
            let mut out = Vec::new();
            out.extend_from_slice(magic);
            out.extend_from_slice(&1u16.to_le_bytes());
            write_string(&mut out, build);
            write_string(&mut out, lang);
            out.extend_from_slice(&count.to_le_bytes());
            out.extend_from_slice(&(out.len() as u32 + 4).to_le_bytes());
            out
        }

        let tmp = TempDir::new().expect("tempdir");
        let root = tmp.path().join("ressources");
        let dbc_dir = root.join("dbc").join("12340");
        let lang_dir = dbc_dir.join("en-US");
        fs::create_dir_all(&lang_dir).expect("mkdir lang dat dir");

        fs::write(
            dbc_dir.join("index.en-US.json"),
            r#"{"133":{"name":"Fireball"},"71905":{"name":"Soul Fragment","icon":"spell_fire_fireball02"}}"#,
        )
        .expect("write index");
        fs::write(
            lang_dir.join("enchantments.dat"),
            dat_header(
                crate::resources::dat::ENCHANTMENTS_MAGIC,
                "12340",
                "en-US",
                2,
            ),
        )
        .expect("write enchantments.dat");
        fs::write(
            lang_dir.join("item-sets.dat"),
            dat_header(crate::resources::dat::ITEM_SETS_MAGIC, "12340", "en-US", 1),
        )
        .expect("write item-sets.dat");
        fs::write(
            dbc_dir.join("shared.json"),
            r#"{"castTimes":{"1":1500},"ranges":{"35":[0,35]},"durations":{"1":4000},"radii":{"18":10},"spellIcons":{"185":"spell_fire_fireball02"}}"#,
        )
        .expect("write shared");

        let status = super::status_from_files(&root, "12340", Some("en-US"));
        assert!(status.imported);
        assert_eq!(status.spell_count, 2);
        assert_eq!(status.enchantment_count, 2);
        assert_eq!(status.item_set_count, 1);
    }

    #[test]
    fn icon_pack_status_separates_expected_and_extra_icons() {
        let tmp = TempDir::new().expect("tempdir");
        let root = tmp.path().join("ressources");
        let icons_dir = root.join("icons").join("12340");
        let dbc_dir = root.join("dbc").join("12340");
        fs::create_dir_all(&icons_dir).expect("mkdir icons");
        fs::create_dir_all(&dbc_dir).expect("mkdir dbc");

        fs::write(
            root.join("icons").join("12340.map.json"),
            r#"{"1":"inv_sword_01","2":"inv_sword_01","3":"inv_shield_01"}"#,
        )
        .expect("write map");
        // Matched icon in both jpg and png (must count once in downloaded)
        fs::write(icons_dir.join("inv_sword_01.jpg"), vec![1u8; 100]).expect("write jpg");
        fs::write(icons_dir.join("inv_sword_01.png"), vec![1u8; 200]).expect("write png");
        // Extra icon (e.g. spell icon not present in ItemDisplayInfo map)
        fs::write(icons_dir.join("spell_fire_fireball02.jpg"), vec![1u8; 50]).expect("write extra");
        fs::write(dbc_dir.join("shared.json"), r#"{"castTimes":{}}"#).expect("write shared");

        let status = super::build_icon_pack_status(&root, "12340", "WotLK 3.3.5a (12340)", "");
        assert!(status.imported);
        assert_eq!(status.distinct_icons, 2);
        assert_eq!(status.downloaded, 1);
        assert_eq!(status.extra_icons, 1);
        assert_eq!(status.bytes, 350);
        assert!(status.dbc_bytes > 0);
        assert!(status.updated_at.is_some());
        assert_eq!(status.state, "imported");
    }
}
