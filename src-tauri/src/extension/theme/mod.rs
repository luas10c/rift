pub mod resolution;

use std::collections::{HashMap, HashSet};
use std::fs;

use serde::{Deserialize, Serialize};

use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager, Runtime, State};

use crate::config::{self, AppConfigState, ConfigPatch};
use crate::error::ExtensionError;

use super::discovery::list_extensions_from_dir;
use super::manifest::{
    extensions_dir, resolve_extension_file_path, InstalledTheme, LoadedExtension,
};
use super::marketplace::{builtin_marketplace, builtin_theme_toml};
use super::runtime::{
    load_extensions_from_dir, load_extensions_from_listed, ExtensionRuntimeState,
};

use crate::config::AppConfig;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ThemeButtonColors {
    pub primary_background: String,
    pub primary_foreground: String,
    pub primary_hover_background: String,
    pub primary_active_background: String,
    pub primary_border_color: String,
    pub secondary_background: String,
    pub secondary_foreground: String,
    pub secondary_hover_background: String,
    pub secondary_active_background: String,
    pub secondary_border_color: String,
    pub outline_foreground: String,
    pub outline_hover_background: String,
    pub outline_active_background: String,
    pub outline_border_color: String,
    pub outline_hover_border_color: String,
    pub ghost_foreground: String,
    pub ghost_hover_background: String,
    pub ghost_active_background: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ThemeWorkbenchColors {
    pub background: String,
    pub foreground: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ThemeScrollbarColors {
    pub track: String,
    pub thumb: String,
    pub thumb_hover: String,
    pub thumb_active: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ThemeCheckboxColors {
    pub background: String,
    pub foreground: String,
    pub checked_background: String,
    pub checked_foreground: String,
    pub border: String,
    pub checked_border: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ThemeSwitchColors {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub background: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub foreground: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub border_color: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub thumb_background: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub active_background: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub active_foreground: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub active_border_color: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub active_thumb_background: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub focus_ring_color: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ThemeRadioColors {
    pub background: String,
    pub foreground: String,
    pub border_color: String,
    pub active_background: String,
    pub active_foreground: String,
    pub active_border_color: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ThemeInputColors {
    pub background: String,
    pub foreground: String,
    pub placeholder: String,
    pub border_color: String,
    pub focus_border_color: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub border_radius: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ThemeSelectionColors {
    pub background: String,
    pub foreground: String,
    pub border_color: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ThemeStatusBarColors {
    pub background: String,
    pub foreground: String,
    pub border_color: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ThemeCodeColors {
    pub background: String,
    pub foreground: String,
    pub comment: String,
    pub string: String,
    pub number: String,
    pub keyword: String,
    pub operator: String,
    pub punctuation: String,
    pub property: String,
    pub constant: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ThemeEditorColors {
    pub background: Option<String>,
    pub foreground: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ThemeToastVariantColors {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub background: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub foreground: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub border: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ThemeToasterColors {
    pub background: Option<String>,
    pub foreground: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub border: Option<String>,
    #[serde(rename = "default", default, skip_serializing_if = "Option::is_none")]
    pub default_variant: Option<ThemeToastVariantColors>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub success: Option<ThemeToastVariantColors>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<ThemeToastVariantColors>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub info: Option<ThemeToastVariantColors>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub warning: Option<ThemeToastVariantColors>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ThemeTokenColor {
    pub name: Option<String>,
    pub scope: TokenScope,
    pub settings: TokenSettings,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum TokenScope {
    Single(String),
    Multiple(Vec<String>),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TokenSettings {
    pub foreground: Option<String>,
    pub background: Option<String>,
    pub font_style: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ThemeColors {
    pub workbench: Option<ThemeWorkbenchColors>,
    pub button: Option<ThemeButtonColors>,
    pub checkbox: Option<ThemeCheckboxColors>,
    pub switch: Option<ThemeSwitchColors>,
    pub radio: Option<ThemeRadioColors>,
    pub input: Option<ThemeInputColors>,
    pub selection: Option<ThemeSelectionColors>,
    pub scrollbar: Option<ThemeScrollbarColors>,
    pub status_bar: Option<ThemeStatusBarColors>,
    pub code: Option<ThemeCodeColors>,
    pub editor: Option<ThemeEditorColors>,
    pub toaster: Option<ThemeToasterColors>,
    pub token_colors: Option<Vec<ThemeTokenColor>>,
    #[serde(default)]
    pub tokens: Option<HashMap<String, String>>,
    /// Fully derived CSS custom-property map (no `--` prefix), computed
    /// by `resolution::resolve_theme_tokens` during parsing.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resolved_tokens: Option<HashMap<String, String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub preview_palette: Option<resolution::ThemePreviewPalette>,
}

pub(crate) fn parse_theme_colors(content: &str) -> ThemeColors {
    let value = toml::from_str::<toml::Value>(content).ok();
    let workbench = value
        .as_ref()
        .and_then(|root| root.get("colors"))
        .and_then(toml::Value::as_table)
        .and_then(|colors| colors.get("workbench"))
        .and_then(extract_workbench_color);
    let button = value
        .as_ref()
        .and_then(|root| root.get("colors"))
        .and_then(toml::Value::as_table)
        .and_then(|colors| colors.get("button"))
        .and_then(extract_button_color);
    let scrollbar = value
        .as_ref()
        .and_then(|root| root.get("colors"))
        .and_then(toml::Value::as_table)
        .and_then(|colors| colors.get("scrollbar"))
        .and_then(extract_scrollbar_color);
    let checkbox = value
        .as_ref()
        .and_then(|root| root.get("colors"))
        .and_then(toml::Value::as_table)
        .and_then(|colors| colors.get("checkbox"))
        .and_then(extract_checkbox_color);
    let switch = value
        .as_ref()
        .and_then(|root| root.get("colors"))
        .and_then(toml::Value::as_table)
        .and_then(|colors| colors.get("switch"))
        .and_then(extract_switch_color);
    let radio = value
        .as_ref()
        .and_then(|root| root.get("colors"))
        .and_then(toml::Value::as_table)
        .and_then(|colors| colors.get("radio"))
        .and_then(extract_radio_color);
    let input = value
        .as_ref()
        .and_then(|root| root.get("colors"))
        .and_then(toml::Value::as_table)
        .and_then(|colors| colors.get("input"))
        .and_then(extract_input_color);
    let selection = value
        .as_ref()
        .and_then(|root| root.get("colors"))
        .and_then(toml::Value::as_table)
        .and_then(|colors| colors.get("selection"))
        .and_then(extract_selection_color);
    let status_bar = value
        .as_ref()
        .and_then(|root| root.get("colors"))
        .and_then(toml::Value::as_table)
        .and_then(|colors| colors.get("statusBar"))
        .and_then(extract_status_bar_color);
    let code = value
        .as_ref()
        .and_then(|root| root.get("colors"))
        .and_then(toml::Value::as_table)
        .and_then(|colors| colors.get("code"))
        .and_then(extract_code_color);
    let editor = value
        .as_ref()
        .and_then(|root| root.get("colors"))
        .and_then(toml::Value::as_table)
        .and_then(|colors| {
            if let Some(editor_val) = colors.get("editor") {
                if let Some(ec) = extract_editor_color(editor_val) {
                    return Some(ec);
                }
            }
            let bg = colors
                .get("editor.background")
                .and_then(toml::Value::as_str)
                .map(ToOwned::to_owned);
            let fg = colors
                .get("editor.foreground")
                .and_then(toml::Value::as_str)
                .map(ToOwned::to_owned);
            if bg.is_some() || fg.is_some() {
                Some(ThemeEditorColors {
                    background: bg,
                    foreground: fg,
                })
            } else {
                None
            }
        });
    let toaster = value
        .as_ref()
        .and_then(|root| root.get("colors"))
        .and_then(toml::Value::as_table)
        .and_then(|colors| {
            if let Some(toaster_val) = colors.get("toaster") {
                if let Some(tc) = extract_toaster_color(toaster_val) {
                    return Some(tc);
                }
            }
            let flat_str = |key: &str| {
                colors
                    .get(key)
                    .and_then(toml::Value::as_str)
                    .map(ToOwned::to_owned)
            };
            let flat_variant = |variant: &str| {
                let background = flat_str(&format!("toaster.{variant}.background"));
                let foreground = flat_str(&format!("toaster.{variant}.foreground"));
                let border = flat_str(&format!("toaster.{variant}.border"));
                if background.is_none() && foreground.is_none() && border.is_none() {
                    None
                } else {
                    Some(ThemeToastVariantColors {
                        background,
                        foreground,
                        border,
                    })
                }
            };
            let bg = flat_str("toaster.background");
            let fg = flat_str("toaster.foreground");
            let border = flat_str("toaster.border");
            let default_variant = flat_variant("default");
            let success = flat_variant("success");
            let error = flat_variant("error");
            let info = flat_variant("info");
            let warning = flat_variant("warning");
            if bg.is_some()
                || fg.is_some()
                || border.is_some()
                || default_variant.is_some()
                || success.is_some()
                || error.is_some()
                || info.is_some()
                || warning.is_some()
            {
                Some(ThemeToasterColors {
                    background: bg,
                    foreground: fg,
                    border,
                    default_variant,
                    success,
                    error,
                    info,
                    warning,
                })
            } else {
                None
            }
        });
    let token_colors = value
        .as_ref()
        .and_then(|root| root.get("colors"))
        .and_then(toml::Value::as_table)
        .and_then(|colors| colors.get("tokenColors"))
        .and_then(extract_token_colors);
    let tokens = value
        .as_ref()
        .and_then(|root| root.get("colors"))
        .and_then(toml::Value::as_table)
        .and_then(|colors| colors.get("tokens"))
        .and_then(extract_token_map);

    let mut colors = ThemeColors {
        workbench,
        button,
        checkbox,
        switch,
        radio,
        input,
        selection,
        scrollbar,
        status_bar,
        code,
        editor,
        toaster,
        token_colors,
        tokens,
        resolved_tokens: None,
        preview_palette: None,
    };
    colors.resolved_tokens = Some(resolution::resolve_theme_tokens(&colors));
    colors.preview_palette = Some(resolution::theme_preview_palette(&colors));
    colors
}

fn extract_workbench_color(value: &toml::Value) -> Option<ThemeWorkbenchColors> {
    let table = first_color_table(value)?;
    let background = table.get("background")?.as_str()?.to_owned();
    let foreground = table.get("foreground")?.as_str()?.to_owned();

    Some(ThemeWorkbenchColors {
        background,
        foreground,
    })
}

fn extract_button_color(value: &toml::Value) -> Option<ThemeButtonColors> {
    let table = first_color_table(value)?;

    let primary_background = table.get("primaryBackground")?.as_str()?.to_owned();
    let primary_foreground = table.get("primaryForeground")?.as_str()?.to_owned();
    let primary_hover_background = table.get("primaryHoverBackground")?.as_str()?.to_owned();
    let primary_active_background = table.get("primaryActiveBackground")?.as_str()?.to_owned();
    let primary_border_color = table.get("primaryBorderColor")?.as_str()?.to_owned();
    let secondary_background = table.get("secondaryBackground")?.as_str()?.to_owned();
    let secondary_foreground = table.get("secondaryForeground")?.as_str()?.to_owned();
    let secondary_hover_background = table.get("secondaryHoverBackground")?.as_str()?.to_owned();
    let secondary_active_background = table.get("secondaryActiveBackground")?.as_str()?.to_owned();
    let secondary_border_color = table.get("secondaryBorderColor")?.as_str()?.to_owned();
    let outline_foreground = table.get("outlineForeground")?.as_str()?.to_owned();
    let outline_hover_background = table.get("outlineHoverBackground")?.as_str()?.to_owned();
    let outline_active_background = table.get("outlineActiveBackground")?.as_str()?.to_owned();
    let outline_border_color = table.get("outlineBorderColor")?.as_str()?.to_owned();
    let outline_hover_border_color = table.get("outlineHoverBorderColor")?.as_str()?.to_owned();
    let ghost_foreground = table.get("ghostForeground")?.as_str()?.to_owned();
    let ghost_hover_background = table.get("ghostHoverBackground")?.as_str()?.to_owned();
    let ghost_active_background = table.get("ghostActiveBackground")?.as_str()?.to_owned();

    Some(ThemeButtonColors {
        primary_background,
        primary_foreground,
        primary_hover_background,
        primary_active_background,
        primary_border_color,
        secondary_background,
        secondary_foreground,
        secondary_hover_background,
        secondary_active_background,
        secondary_border_color,
        outline_foreground,
        outline_hover_background,
        outline_active_background,
        outline_border_color,
        outline_hover_border_color,
        ghost_foreground,
        ghost_hover_background,
        ghost_active_background,
    })
}

fn extract_scrollbar_color(value: &toml::Value) -> Option<ThemeScrollbarColors> {
    let table = first_color_table(value)?;
    let track = table.get("track")?.as_str()?.to_owned();
    let thumb = table.get("thumb")?.as_str()?.to_owned();
    let thumb_hover = table.get("thumbHover")?.as_str()?.to_owned();
    let thumb_active = table.get("thumbActive")?.as_str()?.to_owned();

    Some(ThemeScrollbarColors {
        track,
        thumb,
        thumb_hover,
        thumb_active,
    })
}

fn extract_checkbox_color(value: &toml::Value) -> Option<ThemeCheckboxColors> {
    let table = first_color_table(value)?;
    let background = table.get("background")?.as_str()?.to_owned();
    let foreground = table.get("foreground")?.as_str()?.to_owned();
    let checked_background = table.get("checkedBackground")?.as_str()?.to_owned();
    let checked_foreground = table.get("checkedForeground")?.as_str()?.to_owned();
    let border = table.get("border")?.as_str()?.to_owned();
    let checked_border = table.get("checkedBorder")?.as_str()?.to_owned();

    Some(ThemeCheckboxColors {
        background,
        foreground,
        checked_background,
        checked_foreground,
        border,
        checked_border,
    })
}

fn extract_switch_color(value: &toml::Value) -> Option<ThemeSwitchColors> {
    let table = first_color_table(value)?;
    let get = |key: &str| {
        table
            .get(key)
            .and_then(toml::Value::as_str)
            .map(str::to_owned)
    };
    let background = get("background");
    let foreground = get("foreground");
    let border_color = get("borderColor");
    let thumb_background = get("thumbBackground");
    let active_background = get("activeBackground");
    let active_foreground = get("activeForeground");
    let active_border_color = get("activeBorderColor");
    let active_thumb_background = get("activeThumbBackground");
    let focus_ring_color = get("focusRingColor");

    if background.is_none()
        && foreground.is_none()
        && border_color.is_none()
        && thumb_background.is_none()
        && active_background.is_none()
        && active_foreground.is_none()
        && active_border_color.is_none()
        && active_thumb_background.is_none()
        && focus_ring_color.is_none()
    {
        return None;
    }

    Some(ThemeSwitchColors {
        background,
        foreground,
        border_color,
        thumb_background,
        active_background,
        active_foreground,
        active_border_color,
        active_thumb_background,
        focus_ring_color,
    })
}

fn extract_radio_color(value: &toml::Value) -> Option<ThemeRadioColors> {
    let table = first_color_table(value)?;
    let background = table.get("background")?.as_str()?.to_owned();
    let foreground = table.get("foreground")?.as_str()?.to_owned();
    let border_color = table.get("borderColor")?.as_str()?.to_owned();
    let active_background = table.get("activeBackground")?.as_str()?.to_owned();
    let active_foreground = table.get("activeForeground")?.as_str()?.to_owned();
    let active_border_color = table.get("activeBorderColor")?.as_str()?.to_owned();

    Some(ThemeRadioColors {
        background,
        foreground,
        border_color,
        active_background,
        active_foreground,
        active_border_color,
    })
}

fn extract_input_color(value: &toml::Value) -> Option<ThemeInputColors> {
    let table = first_color_table(value)?;
    let background = table.get("background")?.as_str()?.to_owned();
    let foreground = table.get("foreground")?.as_str()?.to_owned();
    let placeholder = table.get("placeholder")?.as_str()?.to_owned();
    let border_color = table.get("borderColor")?.as_str()?.to_owned();
    let focus_border_color = table.get("focusBorderColor")?.as_str()?.to_owned();
    let border_radius = table
        .get("borderRadius")
        .or_else(|| table.get("border_radius"))
        .and_then(|v| v.as_str())
        .map(|s| s.to_owned());

    Some(ThemeInputColors {
        background,
        foreground,
        placeholder,
        border_color,
        focus_border_color,
        border_radius,
    })
}

fn extract_selection_color(value: &toml::Value) -> Option<ThemeSelectionColors> {
    let table = first_color_table(value)?;
    let background = table.get("background")?.as_str()?.to_owned();
    let foreground = table.get("foreground")?.as_str()?.to_owned();
    let border_color = table.get("borderColor")?.as_str()?.to_owned();

    Some(ThemeSelectionColors {
        background,
        foreground,
        border_color,
    })
}

fn extract_status_bar_color(value: &toml::Value) -> Option<ThemeStatusBarColors> {
    let table = first_color_table(value)?;
    let background = table.get("background")?.as_str()?.to_owned();
    let foreground = table.get("foreground")?.as_str()?.to_owned();
    let border_color = table.get("borderColor")?.as_str()?.to_owned();

    Some(ThemeStatusBarColors {
        background,
        foreground,
        border_color,
    })
}

fn extract_code_color(value: &toml::Value) -> Option<ThemeCodeColors> {
    let table = first_color_table(value)?;
    let background = table.get("background")?.as_str()?.to_owned();
    let foreground = table.get("foreground")?.as_str()?.to_owned();
    let comment = table.get("comment")?.as_str()?.to_owned();
    let string = table.get("string")?.as_str()?.to_owned();
    let number = table.get("number")?.as_str()?.to_owned();
    let keyword = table.get("keyword")?.as_str()?.to_owned();
    let operator = table.get("operator")?.as_str()?.to_owned();
    let punctuation = table.get("punctuation")?.as_str()?.to_owned();
    let property = table.get("property")?.as_str()?.to_owned();
    let constant = table.get("constant")?.as_str()?.to_owned();

    Some(ThemeCodeColors {
        background,
        foreground,
        comment,
        string,
        number,
        keyword,
        operator,
        punctuation,
        property,
        constant,
    })
}

fn extract_editor_color(value: &toml::Value) -> Option<ThemeEditorColors> {
    let table = first_color_table(value)?;
    let background = table
        .get("background")
        .and_then(toml::Value::as_str)
        .map(ToOwned::to_owned);
    let foreground = table
        .get("foreground")
        .and_then(toml::Value::as_str)
        .map(ToOwned::to_owned);

    if background.is_none() && foreground.is_none() {
        return None;
    }

    Some(ThemeEditorColors {
        background,
        foreground,
    })
}

fn extract_toast_variant(table: &toml::Table, key: &str) -> Option<ThemeToastVariantColors> {
    let variant_table = first_color_table(table.get(key)?)?;
    let background = variant_table
        .get("background")
        .and_then(toml::Value::as_str)
        .map(ToOwned::to_owned);
    let foreground = variant_table
        .get("foreground")
        .and_then(toml::Value::as_str)
        .map(ToOwned::to_owned);
    let border = variant_table
        .get("border")
        .and_then(toml::Value::as_str)
        .map(ToOwned::to_owned);

    if background.is_none() && foreground.is_none() && border.is_none() {
        return None;
    }

    Some(ThemeToastVariantColors {
        background,
        foreground,
        border,
    })
}

fn extract_toaster_color(value: &toml::Value) -> Option<ThemeToasterColors> {
    let table = first_color_table(value)?;
    let background = table
        .get("background")
        .and_then(toml::Value::as_str)
        .map(ToOwned::to_owned);
    let foreground = table
        .get("foreground")
        .and_then(toml::Value::as_str)
        .map(ToOwned::to_owned);
    let border = table
        .get("border")
        .and_then(toml::Value::as_str)
        .map(ToOwned::to_owned);
    let default_variant = extract_toast_variant(table, "default");
    let success = extract_toast_variant(table, "success");
    let error = extract_toast_variant(table, "error");
    let info = extract_toast_variant(table, "info");
    let warning = extract_toast_variant(table, "warning");

    if background.is_none()
        && foreground.is_none()
        && border.is_none()
        && default_variant.is_none()
        && success.is_none()
        && error.is_none()
        && info.is_none()
        && warning.is_none()
    {
        return None;
    }

    Some(ThemeToasterColors {
        background,
        foreground,
        border,
        default_variant,
        success,
        error,
        info,
        warning,
    })
}

fn extract_token_colors(value: &toml::Value) -> Option<Vec<ThemeTokenColor>> {
    let arr = value.as_array()?;
    let mut out = Vec::new();
    for item in arr {
        if let Ok(tc) = item.clone().try_into::<ThemeTokenColor>() {
            out.push(tc);
        } else if let Some(table) = item.as_table() {
            // fallback manual parse for robustness when try_into fails due to scope type
            let name = table
                .get("name")
                .and_then(|v| v.as_str())
                .map(|s| s.to_owned());
            let scope_val = table.get("scope")?;
            let scope = if let Some(s) = scope_val.as_str() {
                TokenScope::Single(s.to_owned())
            } else if let Some(a) = scope_val.as_array() {
                let scopes: Vec<String> = a
                    .iter()
                    .filter_map(|v| v.as_str().map(|s| s.to_owned()))
                    .collect();
                if scopes.is_empty() {
                    continue;
                }
                TokenScope::Multiple(scopes)
            } else {
                continue;
            };
            let settings_table = table.get("settings")?.as_table()?;
            let foreground = settings_table
                .get("foreground")
                .and_then(|v| v.as_str())
                .map(|s| s.to_owned());
            let background = settings_table
                .get("background")
                .and_then(|v| v.as_str())
                .map(|s| s.to_owned());
            let font_style = settings_table
                .get("fontStyle")
                .and_then(|v| v.as_str())
                .map(|s| s.to_owned())
                .or_else(|| {
                    settings_table
                        .get("font_style")
                        .and_then(|v| v.as_str())
                        .map(|s| s.to_owned())
                });
            out.push(ThemeTokenColor {
                name,
                scope,
                settings: TokenSettings {
                    foreground,
                    background,
                    font_style,
                },
            });
        }
    }
    if out.is_empty() {
        None
    } else {
        Some(out)
    }
}

fn extract_token_map(value: &toml::Value) -> Option<HashMap<String, String>> {
    let table = value.as_table()?;
    let mut tokens = HashMap::new();

    for (key, color_value) in table {
        let color = color_value.as_str()?.to_owned();
        tokens.insert(key.clone(), color);
    }

    if tokens.is_empty() {
        None
    } else {
        Some(tokens)
    }
}

fn first_color_table(value: &toml::Value) -> Option<&toml::Table> {
    if let Some(table) = value.as_table() {
        Some(table)
    } else {
        value
            .as_array()
            .and_then(|items| items.first())
            .and_then(toml::Value::as_table)
    }
}

#[tauri::command]
pub fn list_themes(app: AppHandle) -> Result<Vec<InstalledTheme>, String> {
    let config_path = config::config_path(&app).map_err(|error| error.to_string())?;
    let app_config = config::load_from_path(&config_path).map_err(|error| error.to_string())?;
    let extensions_dir = extensions_dir(&app).map_err(|error| error.to_string())?;

    list_themes_from_dir(&extensions_dir, &app_config.theme).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn load_theme_colors(app: AppHandle) -> Result<ThemeColors, String> {
    let config_path = config::config_path(&app).map_err(|error| error.to_string())?;
    let app_config = config::load_from_path(&config_path).map_err(|error| error.to_string())?;

    load_theme_colors_for_identifier_internal(&app, &app_config.theme)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn load_theme_colors_for_identifier(
    app: AppHandle,
    identifier: String,
) -> Result<ThemeColors, String> {
    load_theme_colors_for_identifier_internal(&app, &identifier).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn get_theme_content(app: AppHandle, identifier: String) -> Result<String, String> {
    get_theme_content_internal(&app, &identifier).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn select_theme(
    app: AppHandle,
    config: State<'_, AppConfigState>,
    runtime: State<'_, ExtensionRuntimeState>,
    identifier: String,
) -> Result<AppConfig, String> {
    let extensions_dir = extensions_dir(&app).map_err(|error| error.to_string())?;
    let resolved_theme_id = resolve_theme_identifier_from_dir(&extensions_dir, &identifier)
        .or_else(|dir_err| {
            if matches!(dir_err, ExtensionError::ThemeExtensionDisabled { .. }) {
                return Err(dir_err);
            }
            resolve_theme_identifier_from_state(&runtime, &identifier)
        })
        .map_err(|error| error.to_string())?;
    let config_path = config::config_path(&app).map_err(|error| error.to_string())?;
    let updated = config::patch_from_path(
        &config_path,
        &[ConfigPatch {
            key: "theme".into(),
            value: serde_json::Value::String(resolved_theme_id),
        }],
    )
    .map_err(|error| error.to_string())?;

    let mut state = config
        .0
        .lock()
        .map_err(|_| "config state lock poisoned".to_owned())?;
    *state = updated.clone();

    Ok(updated)
}

pub fn resolve_theme_identifier_from_state(
    runtime: &ExtensionRuntimeState,
    identifier: &str,
) -> Result<String, ExtensionError> {
    let state = runtime
        .loaded_extensions
        .lock()
        .map_err(|_| ExtensionError::ReadFile {
            path: PathBuf::from("extension runtime state"),
            source: std::io::Error::other("extension runtime state lock poisoned"),
        })?;

    let Some(extensions) = state.as_ref() else {
        return Err(ExtensionError::ThemeNotFound {
            theme: identifier.to_owned(),
        });
    };

    resolve_theme_identifier_from_loaded(extensions, identifier)
}

pub fn load_theme_colors_for_identifier_internal<R: Runtime, M: Manager<R>>(
    manager: &M,
    selected_identifier: &str,
) -> Result<ThemeColors, ExtensionError> {
    let target_dir = extensions_dir(manager)?;
    let installed = list_extensions_from_dir(&target_dir)?;
    let builtin = builtin_marketplace(&target_dir)?;

    for ext in builtin
        .iter()
        .map(|b| (&b.id, b.enabled, &b.themes))
        .chain(installed.iter().map(|i| (&i.id, i.enabled, &i.themes)))
    {
        if ext.2.iter().any(|t| t.identifier == selected_identifier) && !ext.1 {
            return Err(ExtensionError::ThemeExtensionDisabled {
                theme: selected_identifier.to_owned(),
                extension_id: ext.0.clone(),
            });
        }
    }

    let loaded = load_extensions_from_listed(installed, builtin)?;
    let content = find_theme_content_from_loaded(&loaded, selected_identifier)?;
    Ok(parse_theme_colors(&content))
}

/// Locates the raw TOML source of a theme across loaded extensions. Builtin
/// themes are compiled into the binary; installed theme extensions are single
/// `*.theme.toml` files (the extension path IS the theme file), while the
/// legacy directory layout resolves the theme path inside the extension dir.
fn find_theme_content_from_loaded(
    extensions: &[LoadedExtension],
    selected_identifier: &str,
) -> Result<String, ExtensionError> {
    for extension in extensions {
        for theme in &extension.themes {
            if theme.identifier != selected_identifier {
                continue;
            }

            if extension.builtin {
                let Some(content) = builtin_theme_toml(&theme.identifier)? else {
                    return Err(ExtensionError::ThemeNotFound {
                        theme: selected_identifier.to_owned(),
                    });
                };

                return Ok(content);
            }

            let Some(extension_path) = extension.path.as_deref() else {
                return Err(ExtensionError::ThemeNotFound {
                    theme: selected_identifier.to_owned(),
                });
            };

            let extension_path = Path::new(extension_path);
            let theme_path = if extension_path.is_file() {
                extension_path.to_path_buf()
            } else {
                resolve_extension_file_path(extension_path, &theme.path)?
            };

            return fs::read_to_string(&theme_path).map_err(|source| ExtensionError::ReadFile {
                path: theme_path.clone(),
                source,
            });
        }
    }

    Err(ExtensionError::ThemeNotFound {
        theme: selected_identifier.to_owned(),
    })
}

pub fn get_theme_content_internal<R: Runtime, M: Manager<R>>(
    manager: &M,
    selected_identifier: &str,
) -> Result<String, ExtensionError> {
    let target_dir = extensions_dir(manager)?;
    get_theme_content_from_dir(&target_dir, selected_identifier)
}

pub(crate) fn get_theme_content_from_dir(
    extensions_dir: &Path,
    selected_identifier: &str,
) -> Result<String, ExtensionError> {
    let installed = list_extensions_from_dir(extensions_dir)?;
    let builtin = builtin_marketplace(extensions_dir)?;

    for ext in builtin
        .iter()
        .map(|b| (&b.id, b.enabled, &b.themes))
        .chain(installed.iter().map(|i| (&i.id, i.enabled, &i.themes)))
    {
        if ext.2.iter().any(|t| t.identifier == selected_identifier) && !ext.1 {
            return Err(ExtensionError::ThemeExtensionDisabled {
                theme: selected_identifier.to_owned(),
                extension_id: ext.0.clone(),
            });
        }
    }

    let loaded = load_extensions_from_dir(extensions_dir)?;
    get_theme_content_from_loaded(&loaded, selected_identifier)
}

pub(crate) fn get_theme_content_from_loaded(
    extensions: &[LoadedExtension],
    selected_identifier: &str,
) -> Result<String, ExtensionError> {
    find_theme_content_from_loaded(extensions, selected_identifier)
}

pub(crate) fn list_themes_from_dir(
    extensions_dir: &Path,
    selected_theme: &str,
) -> Result<Vec<InstalledTheme>, ExtensionError> {
    let extensions = load_extensions_from_dir(extensions_dir)?;
    list_themes_from_loaded(&extensions, selected_theme)
}

fn list_themes_from_loaded(
    extensions: &[LoadedExtension],
    selected_theme: &str,
) -> Result<Vec<InstalledTheme>, ExtensionError> {
    let mut seen_identifiers = HashSet::new();
    let mut themes = Vec::new();

    for extension in extensions {
        for theme in &extension.themes {
            if !seen_identifiers.insert(theme.identifier.clone()) {
                return Err(ExtensionError::DuplicateThemeIdentifier {
                    identifier: theme.identifier.clone(),
                });
            }

            let selected = theme.identifier == selected_theme;
            themes.push(InstalledTheme {
                identifier: theme.identifier.clone(),
                label: theme.label.clone(),
                path: theme.path.clone(),
                selected,
                name: theme.name.clone(),
                description: theme.description.clone(),
                version: theme.version.clone(),
            });
        }
    }

    themes.sort_by(|left, right| {
        left.label
            .cmp(&right.label)
            .then(left.path.cmp(&right.path))
    });

    Ok(themes)
}

pub(crate) fn resolve_theme_identifier_from_dir(
    extensions_dir: &Path,
    identifier: &str,
) -> Result<String, ExtensionError> {
    let installed = list_extensions_from_dir(extensions_dir)?;
    let builtin = builtin_marketplace(extensions_dir)?;

    for ext in builtin
        .iter()
        .map(|b| (&b.id, b.enabled, &b.themes))
        .chain(installed.iter().map(|i| (&i.id, i.enabled, &i.themes)))
    {
        if ext.2.iter().any(|t| t.identifier == identifier) && !ext.1 {
            return Err(ExtensionError::ThemeExtensionDisabled {
                theme: identifier.to_owned(),
                extension_id: ext.0.clone(),
            });
        }
    }

    let extensions = load_extensions_from_dir(extensions_dir)?;
    resolve_theme_identifier_from_loaded(&extensions, identifier)
}

fn resolve_theme_identifier_from_loaded(
    extensions: &[LoadedExtension],
    identifier: &str,
) -> Result<String, ExtensionError> {
    let mut seen_identifiers = HashSet::new();

    for extension in extensions {
        for extension_theme in &extension.themes {
            if !seen_identifiers.insert(extension_theme.identifier.clone()) {
                return Err(ExtensionError::DuplicateThemeIdentifier {
                    identifier: extension_theme.identifier.clone(),
                });
            }

            if extension_theme.identifier == identifier {
                return Ok(extension_theme.identifier.clone());
            }
        }
    }

    Err(ExtensionError::ThemeNotFound {
        theme: identifier.to_owned(),
    })
}
