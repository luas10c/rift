use std::{
    collections::BTreeMap,
    fs,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value as JsonValue};
use tauri::{AppHandle, Manager};

const KEYBINDINGS_FILE: &str = "keybindings.toml";

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
struct KeybindingsFile {
    #[serde(default)]
    keybindings: Vec<KeybindingEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct KeybindingEntry {
    command: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    platform: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    key: Option<BindingValue>,
    #[serde(default, skip_serializing_if = "is_false")]
    unbound: bool,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    alternates: Vec<BTreeMap<String, BindingValue>>,
}

fn is_false(value: &bool) -> bool {
    !*value
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
enum BindingValue {
    Chord(String),
    Sequence(Vec<String>),
    Platform(BTreeMap<String, BindingValue>),
}

fn keybindings_path(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_config_dir()
        .map(|dir| dir.join(KEYBINDINGS_FILE))
        .map_err(|source| source.to_string())
}

#[tauri::command]
pub fn load_keybindings(app: AppHandle) -> Result<JsonValue, String> {
    load_from_path(&keybindings_path(&app)?)
}

#[tauri::command]
pub fn save_keybindings(app: AppHandle, bindings: JsonValue) -> Result<(), String> {
    write_to_path(&keybindings_path(&app)?, &bindings)
}

pub fn load_from_path(path: &Path) -> Result<JsonValue, String> {
    if !path.exists() {
        return Ok(json!({}));
    }
    let raw = fs::read_to_string(path).map_err(|source| source.to_string())?;
    if raw.trim().is_empty() {
        return Ok(json!({}));
    }
    let file: KeybindingsFile = toml::from_str(&raw).map_err(|source| source.to_string())?;
    Ok(file_to_json(&file))
}

pub fn write_to_path(path: &Path, bindings: &JsonValue) -> Result<(), String> {
    let file = json_to_file(bindings)?;
    let content = toml::to_string_pretty(&file).map_err(|source| source.to_string())?;

    if let Some(parent) = path.parent().filter(|p| !p.as_os_str().is_empty()) {
        fs::create_dir_all(parent).map_err(|source| source.to_string())?;
    }

    atomic_write(path, &content)
}

fn atomic_write(path: &Path, content: &str) -> Result<(), String> {
    let Some(parent) = path.parent().filter(|p| !p.as_os_str().is_empty()) else {
        return fs::write(path, content).map_err(|source| source.to_string());
    };

    let stem = path
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or(KEYBINDINGS_FILE);
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or(0);
    let temp_path = parent.join(format!(".{stem}.{nanos}.tmp"));

    fs::write(&temp_path, content).map_err(|source| source.to_string())?;
    match fs::rename(&temp_path, path) {
        Ok(()) => Ok(()),
        Err(source) => {
            let _ = fs::remove_file(&temp_path);
            Err(source.to_string())
        }
    }
}

#[derive(Default)]
struct CommandAccumulator {
    plain: Option<JsonValue>,
    platforms: Map<String, JsonValue>,
    alternates: Vec<JsonValue>,
}

fn file_to_json(file: &KeybindingsFile) -> JsonValue {
    let mut by_command: Vec<(String, CommandAccumulator)> = Vec::new();

    for entry in &file.keybindings {
        let index = match by_command
            .iter()
            .position(|(command, _)| command == &entry.command)
        {
            Some(index) => index,
            None => {
                by_command.push((
                    entry.command.clone(),
                    CommandAccumulator {
                        plain: None,
                        platforms: Map::new(),
                        alternates: Vec::new(),
                    },
                ));
                by_command.len() - 1
            }
        };
        let acc = &mut by_command[index].1;

        if let Some(platform) = &entry.platform {
            if entry.unbound {
                acc.platforms.insert(platform.clone(), JsonValue::Null);
            } else if let Some(key) = &entry.key {
                acc.platforms
                    .insert(platform.clone(), binding_value_to_json(key));
            }
        } else if entry.unbound {
            acc.plain = Some(JsonValue::Null);
        } else if let Some(key) = &entry.key {
            acc.plain = Some(binding_value_to_json(key));
        }

        if !entry.alternates.is_empty() {
            acc.alternates = entry
                .alternates
                .iter()
                .map(|alternate| {
                    let mut object = Map::new();
                    for (platform, value) in alternate {
                        object.insert(platform.clone(), binding_value_to_json(value));
                    }
                    JsonValue::Object(object)
                })
                .collect();
        }
    }

    let mut result = Map::new();
    for (command, acc) in by_command {
        let value = if acc.platforms.is_empty() && acc.alternates.is_empty() {
            acc.plain.unwrap_or(JsonValue::Null)
        } else {
            let mut object = Map::new();
            if let Some(plain) = acc.plain {
                object.insert("default".to_string(), plain);
            }
            object.extend(acc.platforms);
            if !acc.alternates.is_empty() {
                object.insert("alternates".to_string(), JsonValue::Array(acc.alternates));
            }
            JsonValue::Object(object)
        };
        result.insert(command, value);
    }

    JsonValue::Object(result)
}

fn json_to_file(bindings: &JsonValue) -> Result<KeybindingsFile, String> {
    let object = bindings
        .as_object()
        .ok_or_else(|| "keybindings must be an object keyed by command id".to_string())?;

    let mut entries: Vec<KeybindingEntry> = Vec::new();
    for (command, value) in object {
        match value {
            JsonValue::Null => entries.push(KeybindingEntry {
                command: command.clone(),
                platform: None,
                key: None,
                unbound: true,
                alternates: Vec::new(),
            }),
            JsonValue::String(_) | JsonValue::Array(_) => entries.push(KeybindingEntry {
                command: command.clone(),
                platform: None,
                key: Some(binding_value_from_json(value)?),
                unbound: false,
                alternates: Vec::new(),
            }),
            JsonValue::Object(platforms) => {
                let mut alternates = parse_alternates(platforms.get("alternates"))?;
                let mut emitted = false;
                for (platform, platform_value) in platforms {
                    if platform == "alternates" {
                        continue;
                    }
                    let entry_alternates = if emitted {
                        Vec::new()
                    } else {
                        emitted = true;
                        std::mem::take(&mut alternates)
                    };
                    if platform == "default" {
                        if platform_value.is_null() {
                            entries.push(KeybindingEntry {
                                command: command.clone(),
                                platform: None,
                                key: None,
                                unbound: true,
                                alternates: entry_alternates,
                            });
                        } else {
                            entries.push(KeybindingEntry {
                                command: command.clone(),
                                platform: None,
                                key: Some(binding_value_from_json(platform_value)?),
                                unbound: false,
                                alternates: entry_alternates,
                            });
                        }
                    } else if platform_value.is_null() {
                        entries.push(KeybindingEntry {
                            command: command.clone(),
                            platform: Some(platform.clone()),
                            key: None,
                            unbound: true,
                            alternates: entry_alternates,
                        });
                    } else {
                        entries.push(KeybindingEntry {
                            command: command.clone(),
                            platform: Some(platform.clone()),
                            key: Some(binding_value_from_json(platform_value)?),
                            unbound: false,
                            alternates: entry_alternates,
                        });
                    }
                }
                if !emitted {
                    entries.push(KeybindingEntry {
                        command: command.clone(),
                        platform: None,
                        key: None,
                        unbound: false,
                        alternates,
                    });
                }
            }
            _ => {
                return Err(format!(
                    "invalid keybinding value for command '{command}': expected string, array, object or null"
                ));
            }
        }
    }

    Ok(KeybindingsFile {
        keybindings: entries,
    })
}

fn parse_alternates(
    value: Option<&JsonValue>,
) -> Result<Vec<BTreeMap<String, BindingValue>>, String> {
    let Some(JsonValue::Array(items)) = value else {
        return Ok(Vec::new());
    };

    let mut alternates = Vec::new();
    for item in items {
        let Some(platforms) = item.as_object() else {
            return Err("keybinding alternates must be an array of platform objects".to_string());
        };
        let mut alternate = BTreeMap::new();
        for (platform, platform_value) in platforms {
            if platform_value.is_null() {
                continue;
            }
            alternate.insert(platform.clone(), binding_value_from_json(platform_value)?);
        }
        alternates.push(alternate);
    }
    Ok(alternates)
}

fn binding_value_from_json(value: &JsonValue) -> Result<BindingValue, String> {
    match value {
        JsonValue::String(chord) => Ok(BindingValue::Chord(chord.clone())),
        JsonValue::Array(items) => {
            let mut sequence = Vec::new();
            for item in items {
                let JsonValue::String(chord) = item else {
                    return Err("keybinding sequence entries must be chord strings".to_string());
                };
                sequence.push(chord.clone());
            }
            Ok(BindingValue::Sequence(sequence))
        }
        JsonValue::Object(platforms) => {
            let mut map = BTreeMap::new();
            for (platform, platform_value) in platforms {
                if platform_value.is_null() {
                    continue;
                }
                map.insert(platform.clone(), binding_value_from_json(platform_value)?);
            }
            Ok(BindingValue::Platform(map))
        }
        _ => Err(
            "keybinding value must be a string, array of strings, or platform object".to_string(),
        ),
    }
}

fn binding_value_to_json(value: &BindingValue) -> JsonValue {
    match value {
        BindingValue::Chord(chord) => JsonValue::String(chord.clone()),
        BindingValue::Sequence(sequence) => {
            JsonValue::Array(sequence.iter().cloned().map(JsonValue::String).collect())
        }
        BindingValue::Platform(platforms) => {
            let mut object = Map::new();
            for (platform, platform_value) in platforms {
                object.insert(platform.clone(), binding_value_to_json(platform_value));
            }
            JsonValue::Object(object)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use tempfile::TempDir;

    #[test]
    fn roundtrips_bindings_through_toml_file() {
        let dir = TempDir::new().unwrap();
        let path = dir.path().join(KEYBINDINGS_FILE);
        let bindings = json!({
            "appQuit": "Mod+Shift+Q",
            "navKeyboardShortcuts": ["Mod+K", "Mod+S"],
            "appReload": null,
        });

        write_to_path(&path, &bindings).unwrap();
        let raw = fs::read_to_string(&path).unwrap();
        assert!(raw.contains("command = \"appQuit\""));
        assert!(raw.contains("unbound = true"));

        let loaded = load_from_path(&path).unwrap();
        assert_eq!(loaded, bindings);
    }

    #[test]
    fn roundtrips_platform_bindings_with_alternates() {
        let dir = TempDir::new().unwrap();
        let path = dir.path().join(KEYBINDINGS_FILE);
        let bindings = json!({
            "appQuit": {
                "default": "Mod+Q",
                "mac": "Mod+Shift+Q",
                "alternates": [{ "default": "Mod+Alt+Q" }],
            },
        });

        write_to_path(&path, &bindings).unwrap();
        let loaded = load_from_path(&path).unwrap();
        assert_eq!(loaded, bindings);
    }

    #[test]
    fn loads_empty_object_when_file_is_missing() {
        let dir = TempDir::new().unwrap();
        let path = dir.path().join(KEYBINDINGS_FILE);
        assert_eq!(load_from_path(&path).unwrap(), json!({}));
    }

    #[test]
    fn rejects_malformed_toml_and_non_object_bindings() {
        let dir = TempDir::new().unwrap();
        let path = dir.path().join(KEYBINDINGS_FILE);
        fs::write(&path, "[[keybindings]\ncommand = ").unwrap();
        assert!(load_from_path(&path).is_err());
        assert!(write_to_path(&path, &json!(["Mod+Q"])).is_err());
    }

    #[test]
    fn last_duplicate_command_wins_when_loading() {
        let dir = TempDir::new().unwrap();
        let path = dir.path().join(KEYBINDINGS_FILE);
        fs::write(
            &path,
            "[[keybindings]]\ncommand = \"appQuit\"\nkey = \"Mod+Q\"\n\n[[keybindings]]\ncommand = \"appQuit\"\nkey = \"Mod+Shift+Q\"\n",
        )
        .unwrap();

        let loaded = load_from_path(&path).unwrap();
        assert_eq!(loaded, json!({ "appQuit": "Mod+Shift+Q" }));
    }
}
