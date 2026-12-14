//! Validation for `engine.json` payloads — the declarative spec shipped by
//! engine extensions (`[[contributes.engines]] spec = "engine.json"`).
//!
//! This is the authoritative validator: `list_engine_specs` only serves
//! specs that pass `EngineSpec::parse`, and the frontend registry trusts
//! the payload. Unknown fields are rejected; regex fields (only used
//! for `formDropPatterns` / objective text) must compile.

// The structs below exist to validate the payload shape; most fields
// are consumed by the frontend, not read here.
#![allow(dead_code)]

use std::collections::HashMap;

use regex::Regex;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct EngineScriptName {
    pub mode: String,
    #[serde(default)]
    pub join: Option<String>,
    pub expression: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ItemTemplateProfile {
    #[serde(rename = "verifiedColumn", default)]
    pub verified_column: Option<String>,
    #[serde(rename = "scriptName")]
    pub script_name: EngineScriptName,
    #[serde(rename = "scriptOnly")]
    pub script_only: String,
    #[serde(rename = "selectColumns")]
    pub select_columns: Vec<String>,
    #[serde(rename = "writeExcludedKeys")]
    pub write_excluded_keys: Vec<String>,
    #[serde(rename = "formDropKeys")]
    pub form_drop_keys: Vec<String>,
    #[serde(rename = "formDropPatterns", default)]
    pub form_drop_patterns: Vec<String>,
    #[serde(rename = "formAliases", default)]
    pub form_aliases: HashMap<String, String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct QuestListing {
    pub id: String,
    #[serde(rename = "logTitle")]
    pub log_title: String,
    #[serde(rename = "questLevel")]
    pub quest_level: String,
    #[serde(rename = "minLevel")]
    pub min_level: String,
    #[serde(rename = "questType")]
    pub quest_type: String,
    #[serde(rename = "sortId")]
    pub sort_id: String,
    #[serde(rename = "rewardMoney")]
    pub reward_money: String,
    #[serde(rename = "nextQuest")]
    pub next_quest: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct QuestTemplateProfile {
    #[serde(rename = "verifiedColumn", default)]
    pub verified_column: Option<String>,
    pub listing: QuestListing,
    #[serde(rename = "formAliases", default)]
    pub form_aliases: HashMap<String, String>,
    #[serde(rename = "formDropKeys")]
    pub form_drop_keys: Vec<String>,
    #[serde(rename = "formObjectiveTextPattern", default)]
    pub form_objective_text_pattern: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreatureTemplateProfile {
    #[serde(rename = "verifiedColumn", default)]
    pub verified_column: Option<String>,
    pub faction: String,
    #[serde(rename = "rankColumn", default)]
    pub rank_column: Option<String>,
    #[serde(rename = "scriptName")]
    pub script_name: EngineScriptName,
    #[serde(rename = "scriptOnly")]
    pub script_only: String,
    #[serde(rename = "aiOnly")]
    pub ai_only: String,
    #[serde(rename = "selectColumns")]
    pub select_columns: Vec<String>,
    #[serde(rename = "formAliases", default)]
    pub form_aliases: HashMap<String, String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct GameObjectListing {
    pub entry: String,
    pub name: String,
    pub r#type: String,
    #[serde(rename = "displayId")]
    pub display_id: String,
    pub size: String,
    #[serde(rename = "aiName")]
    pub ai_name: String,
    #[serde(rename = "scriptName")]
    pub script_name: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct GameObjectTemplateProfile {
    #[serde(rename = "verifiedColumn", default)]
    pub verified_column: Option<String>,
    pub listing: GameObjectListing,
    #[serde(rename = "scriptName")]
    pub script_name: EngineScriptName,
    #[serde(rename = "scriptOnly")]
    pub script_only: String,
    #[serde(rename = "formAliases", default)]
    pub form_aliases: HashMap<String, String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct EngineTables {
    pub item_template: ItemTemplateProfile,
    pub quest_template: QuestTemplateProfile,
    pub creature_template: CreatureTemplateProfile,
    pub gameobject_template: GameObjectTemplateProfile,
    #[serde(flatten)]
    pub extra_tables: HashMap<String, serde_json::Value>,
}

pub const ENGINE_SPEC_VERSION: u32 = 1;

#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct EngineSpec {
    #[serde(rename = "specVersion")]
    pub spec_version: u32,
    pub id: String,
    pub label: String,
    #[serde(rename = "shortLabel")]
    pub short_label: String,
    pub description: String,
    pub build: String,
    #[serde(default)]
    pub default: bool,
    #[serde(rename = "hasPreQuest", default)]
    pub has_pre_quest: bool,
    pub tables: EngineTables,
    #[serde(default)]
    pub features: Option<serde_json::Value>,
    #[serde(default)]
    pub definitions: Option<serde_json::Value>,
    #[serde(default)]
    pub translations: Option<serde_json::Value>,
}

const BASE_DEFINITIONS_JSON: &str = include_str!("../builtin/base-definitions.json");

impl EngineSpec {
    /// Parse and validate an `engine.json` document.
    pub fn parse(raw: &str) -> Result<Self, String> {
        let spec: EngineSpec =
            serde_json::from_str(raw).map_err(|source| format!("invalid JSON: {source}"))?;
        spec.validate()?;
        Ok(spec)
    }

    /// Definitions resolved against the shared WotLK baseline catalog:
    /// per-section (`enums`/`hierarchicalEnums`/`bitmasks`) keys from
    /// this spec override the base catalog key by key.
    pub fn resolved_definitions(&self) -> serde_json::Value {
        let mut merged: serde_json::Value = serde_json::from_str(BASE_DEFINITIONS_JSON)
            .expect("builtin base definitions must parse");
        if let Some(override_) = &self.definitions {
            if let (Some(base_obj), Some(over_obj)) =
                (merged.as_object_mut(), override_.as_object())
            {
                for section in ["enums", "hierarchicalEnums", "bitmasks"] {
                    match (base_obj.get_mut(section), over_obj.get(section)) {
                        (
                            Some(serde_json::Value::Object(base_section)),
                            Some(serde_json::Value::Object(over_section)),
                        ) => {
                            for (key, value) in over_section {
                                base_section.insert(key.clone(), value.clone());
                            }
                        }
                        (_, Some(over_section)) => {
                            base_obj.insert(section.to_string(), over_section.clone());
                        }
                        _ => {}
                    }
                }
            }
        }
        merged
    }

    fn validate(&self) -> Result<(), String> {
        if self.spec_version != ENGINE_SPEC_VERSION {
            return Err(format!("specVersion must be {ENGINE_SPEC_VERSION}"));
        }
        let required_nonempty: &[(&str, &str)] = &[
            ("id", &self.id),
            ("label", &self.label),
            ("shortLabel", &self.short_label),
            ("description", &self.description),
            ("build", &self.build),
        ];
        for (field, value) in required_nonempty {
            if value.trim().is_empty() {
                return Err(format!("{field} must not be empty"));
            }
        }

        validate_script_name("item_template", &self.tables.item_template.script_name)?;
        if self.tables.item_template.select_columns.is_empty() {
            return Err("tables.item_template.selectColumns must not be empty".to_string());
        }
        for pattern in &self.tables.item_template.form_drop_patterns {
            Regex::new(pattern).map_err(|source| {
                format!(
                    "tables.item_template.formDropPatterns: invalid regex '{pattern}': {source}"
                )
            })?;
        }

        if self.tables.quest_template.listing.id.trim().is_empty() {
            return Err("tables.quest_template.listing.id must not be empty".to_string());
        }
        if let Some(ref pattern) = self.tables.quest_template.form_objective_text_pattern {
            Regex::new(pattern)
                .map_err(|source| format!("tables.quest_template.formObjectiveTextPattern: invalid regex '{pattern}': {source}"))?;
        }

        match self.tables.creature_template.faction.as_str() {
            "single" | "dual" => {}
            other => {
                return Err(format!(
                    "tables.creature_template.faction: expected 'single' or 'dual', got '{other}'"
                ));
            }
        }
        if self.tables.creature_template.script_name.mode != "column" {
            return Err("tables.creature_template.scriptName.mode: expected 'column'".to_string());
        }
        if self
            .tables
            .creature_template
            .script_name
            .expression
            .trim()
            .is_empty()
            || self.tables.creature_template.script_only.trim().is_empty()
            || self.tables.creature_template.ai_only.trim().is_empty()
        {
            return Err("tables.creature_template: scriptName.expression/scriptOnly/aiOnly must not be empty".to_string());
        }

        for (field, value) in [
            (
                "item_template.verifiedColumn",
                &self.tables.item_template.verified_column,
            ),
            (
                "quest_template.verifiedColumn",
                &self.tables.quest_template.verified_column,
            ),
            (
                "creature_template.verifiedColumn",
                &self.tables.creature_template.verified_column,
            ),
            (
                "gameobject_template.verifiedColumn",
                &self.tables.gameobject_template.verified_column,
            ),
        ] {
            if let Some(col) = value {
                if col.trim().is_empty() {
                    return Err(format!("tables.{field} must not be empty"));
                }
            }
        }
        if self
            .tables
            .gameobject_template
            .script_only
            .trim()
            .is_empty()
        {
            return Err("tables.gameobject_template.scriptOnly must not be empty".to_string());
        }
        Ok(())
    }
}

fn validate_script_name(table: &str, script_name: &EngineScriptName) -> Result<(), String> {
    match script_name.mode.as_str() {
        "column" => {
            if script_name.expression.trim().is_empty() {
                return Err(format!(
                    "tables.{table}.scriptName.expression must not be empty"
                ));
            }
        }
        "join" => {
            match script_name.join.as_deref() {
                Some(join) if !join.trim().is_empty() => {}
                _ => {
                    return Err(format!(
                        "tables.{table}.scriptName.join is required when mode is 'join'"
                    ));
                }
            }
            if script_name.expression.trim().is_empty() {
                return Err(format!(
                    "tables.{table}.scriptName.expression must not be empty"
                ));
            }
        }
        other => {
            return Err(format!(
                "tables.{table}.scriptName.mode: expected 'column' or 'join', got '{other}'"
            ));
        }
    }
    Ok(())
}

/// The engines contributed by a loaded extension (ids only).
#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct EngineContribution {
    pub id: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> EngineSpec {
        let raw = std::fs::read_to_string(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/src/extension/builtin/engine-azerothcore-335a/engine.json"
        ))
        .expect("read builtin engine spec");
        EngineSpec::parse(&raw).expect("builtin engine spec parses")
    }

    #[test]
    fn builtin_engine_spec_parses() {
        let spec = sample();
        assert_eq!(spec.spec_version, ENGINE_SPEC_VERSION);
        assert_eq!(spec.id, "azerothcore-335a");
        assert_eq!(spec.build, "12340");
        assert_eq!(spec.tables.creature_template.faction, "single");
    }

    #[test]
    fn all_builtin_engine_specs_parse() {
        for id in [
            "azerothcore-335a",
            "trinitycore-335a",
            "skyfire-548",
            "cmangos-wotlk",
            "cmangos-tbc",
            "cmangos-classic",
        ] {
            let path = format!(
                "{}/src/extension/builtin/engine-{id}/engine.json",
                env!("CARGO_MANIFEST_DIR")
            );
            let raw = std::fs::read_to_string(&path).expect("read builtin engine spec");
            let spec = EngineSpec::parse(&raw).unwrap_or_else(|e| panic!("{id}: {e}"));
            assert_eq!(spec.id, id);
        }
    }

    #[test]
    fn resolved_definitions_merge_base_with_spec_overrides() {
        let mut raw = read_builtin_json();
        raw["definitions"] = serde_json::json!({
            "enums": { "creatureRank": [{ "value": 9, "label": "Overridden" }] }
        });
        let text = serde_json::to_string(&raw).unwrap();
        let spec = EngineSpec::parse(&text).expect("spec parses");

        let resolved = spec.resolved_definitions();
        let enums = resolved["enums"].as_object().expect("enums object");
        // Override wins for its key...
        assert_eq!(enums["creatureRank"][0]["label"], "Overridden");
        // ...while base-only keys are retained.
        assert_eq!(enums["damageSchool"][2]["label"], "Fire");
        assert!(resolved["bitmasks"]
            .as_object()
            .expect("bitmasks")
            .contains_key("itemFlags"));
    }

    #[test]
    fn rejects_bad_spec_version() {
        let raw = r#"{"specVersion": 2, "id": "x", "label": "x", "shortLabel": "x", "description": "x", "build": "1", "tables": {}}"#;
        assert!(EngineSpec::parse(raw).is_err());
    }

    #[test]
    fn rejects_invalid_regex() {
        let mut raw = read_builtin_json();
        raw["tables"]["item_template"]["formDropPatterns"] = serde_json::json!(["^unclosed("]);
        let text = serde_json::to_string(&raw).unwrap();
        assert!(EngineSpec::parse(&text).is_err());
    }

    fn read_builtin_json() -> serde_json::Value {
        let raw = std::fs::read_to_string(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/src/extension/builtin/engine-azerothcore-335a/engine.json"
        ))
        .expect("read builtin engine spec");
        serde_json::from_str(&raw).expect("valid json")
    }
}
