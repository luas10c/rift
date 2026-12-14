//! Theme token resolution: derives the full CSS custom-property map
//! (and the preview palette) from a parsed `ThemeColors`.
//!
//! There is intentionally no bundled fallback palette here: builtin
//! themes are complete and always loaded before the app opens, and
//! any key a (possibly partial, installed) theme leaves undefined is
//! simply absent from the map, so the defaults declared in the
//! frontend's `theme.css` `:root` layer apply instead.

use std::collections::HashMap;

use serde::Serialize;

use super::{ThemeColors, ThemeToastVariantColors};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ThemePreviewPalette {
    pub background: String,
    pub surface: String,
    pub input_background: String,
    pub border: String,
    pub foreground: String,
    pub muted: String,
    pub accent: String,
    pub accent_foreground: String,
    pub selection_background: String,
    pub status_bar_background: String,
    pub status_bar_border: String,
}

fn tok<'a>(colors: &'a ThemeColors, key: &str) -> Option<&'a str> {
    colors
        .tokens
        .as_ref()
        .and_then(|tokens| tokens.get(key))
        .map(String::as_str)
}

fn sem<'a>(map: &'a HashMap<String, String>, key: &str) -> Option<&'a str> {
    map.get(key).map(String::as_str)
}

fn put(map: &mut HashMap<String, String>, key: &str, value: Option<String>) {
    if let Some(value) = value {
        map.insert(key.to_string(), value);
    }
}

fn variant_tokens(name: &str, variant: Option<&ThemeToastVariantColors>) -> Vec<(String, String)> {
    let mut out = Vec::new();
    if let Some(variant) = variant {
        if let Some(v) = &variant.background {
            out.push((format!("toaster-{name}-background"), v.clone()));
        }
        if let Some(v) = &variant.foreground {
            out.push((format!("toaster-{name}-foreground"), v.clone()));
        }
        if let Some(v) = &variant.border {
            out.push((format!("toaster-{name}-border"), v.clone()));
        }
    }
    out
}

fn build_semantic_theme_tokens(colors: &ThemeColors) -> HashMap<String, String> {
    let workbench = colors.workbench.as_ref();
    let button = colors.button.as_ref();
    let checkbox = colors.checkbox.as_ref();
    let switch = colors.switch.as_ref();
    let radio = colors.radio.as_ref();
    let input = colors.input.as_ref();
    let selection = colors.selection.as_ref();
    let scrollbar = colors.scrollbar.as_ref();
    let status_bar = colors.status_bar.as_ref();
    let code = colors.code.as_ref();
    let editor = colors.editor.as_ref();
    let toaster = colors.toaster.as_ref();

    let bg = workbench
        .map(|w| w.background.clone())
        .or_else(|| tok(colors, "color-background").map(str::to_owned));
    let fg = workbench
        .map(|w| w.foreground.clone())
        .or_else(|| tok(colors, "color-workbench-foreground").map(str::to_owned))
        .or_else(|| tok(colors, "color-text-prominent").map(str::to_owned));
    let muted = tok(colors, "color-text-muted").map(str::to_owned);
    let primary = button
        .map(|b| b.primary_hover_background.clone())
        .or_else(|| tok(colors, "color-primary").map(str::to_owned));
    let primary_dark = button
        .map(|b| b.secondary_background.clone())
        .or_else(|| tok(colors, "color-primary-dark").map(str::to_owned));
    let text_secondary = input
        .map(|i| i.placeholder.clone())
        .or_else(|| tok(colors, "color-text-secondary").map(str::to_owned));
    let primary_alt = button
        .map(|b| b.primary_active_background.clone())
        .or_else(|| tok(colors, "color-primary-alt").map(str::to_owned));
    let accent = button
        .map(|b| b.primary_background.clone())
        .or_else(|| tok(colors, "color-accent").map(str::to_owned));

    let mut out: HashMap<String, String> = HashMap::new();
    let mut ins = |key: &str, value: Option<String>| put(&mut out, key, value);

    ins("color-background", bg.clone());
    ins("color-workbench-background", bg.clone());
    ins("color-workbench-foreground", fg.clone());
    ins("color-text-prominent", fg.clone());
    ins("color-primary", primary);
    ins("color-primary-dark", primary_dark.clone());
    ins("color-text-secondary", text_secondary);
    ins("color-primary-alt", primary_alt);
    ins("color-text-muted", muted);
    ins("color-accent", accent.clone());

    ins(
        "color-button-primary-background",
        button.map(|b| b.primary_background.clone()),
    );
    ins(
        "color-button-primary-foreground",
        button.map(|b| b.primary_foreground.clone()),
    );
    ins(
        "color-button-primary-hover-background",
        button.map(|b| b.primary_hover_background.clone()),
    );
    ins(
        "color-button-primary-active-background",
        button.map(|b| b.primary_active_background.clone()),
    );
    ins(
        "color-button-primary-border-color",
        button.map(|b| b.primary_border_color.clone()),
    );
    ins(
        "color-button-secondary-background",
        button.map(|b| b.secondary_background.clone()),
    );
    ins(
        "color-button-secondary-foreground",
        button.map(|b| b.secondary_foreground.clone()),
    );
    ins(
        "color-button-secondary-hover-background",
        button.map(|b| b.secondary_hover_background.clone()),
    );
    ins(
        "color-button-secondary-active-background",
        button.map(|b| b.secondary_active_background.clone()),
    );
    ins(
        "color-button-secondary-border-color",
        button.map(|b| b.secondary_border_color.clone()),
    );
    ins(
        "color-button-outline-foreground",
        button.map(|b| b.outline_foreground.clone()),
    );
    ins(
        "color-button-outline-hover-background",
        button.map(|b| b.outline_hover_background.clone()),
    );
    ins(
        "color-button-outline-active-background",
        button.map(|b| b.outline_active_background.clone()),
    );
    ins(
        "color-button-outline-border-color",
        button.map(|b| b.outline_border_color.clone()),
    );
    ins(
        "color-button-outline-hover-border-color",
        button.map(|b| b.outline_hover_border_color.clone()),
    );
    ins(
        "color-button-ghost-foreground",
        button.map(|b| b.ghost_foreground.clone()),
    );
    ins(
        "color-button-ghost-hover-background",
        button.map(|b| b.ghost_hover_background.clone()),
    );
    ins(
        "color-button-ghost-active-background",
        button.map(|b| b.ghost_active_background.clone()),
    );

    ins(
        "color-checkbox-background",
        checkbox.map(|c| c.background.clone()),
    );
    ins(
        "color-checkbox-foreground",
        checkbox.map(|c| c.foreground.clone()),
    );
    ins(
        "color-checkbox-checked-background",
        checkbox.map(|c| c.checked_background.clone()),
    );
    ins(
        "color-checkbox-checked-foreground",
        checkbox.map(|c| c.checked_foreground.clone()),
    );
    ins("color-checkbox-border", checkbox.map(|c| c.border.clone()));
    ins(
        "color-checkbox-checked-border",
        checkbox.map(|c| c.checked_border.clone()),
    );

    ins(
        "color-switch-background",
        switch.and_then(|s| s.background.clone()),
    );
    ins(
        "color-switch-foreground",
        switch.and_then(|s| s.foreground.clone()),
    );
    ins(
        "color-switch-border-color",
        switch.and_then(|s| s.border_color.clone()),
    );
    ins(
        "color-switch-thumb-background",
        switch.and_then(|s| s.thumb_background.clone()),
    );
    ins(
        "color-switch-active-background",
        switch.and_then(|s| s.active_background.clone()),
    );
    ins(
        "color-switch-active-foreground",
        switch.and_then(|s| s.active_foreground.clone()),
    );
    ins(
        "color-switch-active-border-color",
        switch.and_then(|s| s.active_border_color.clone()),
    );
    ins(
        "color-switch-active-thumb-background",
        switch.and_then(|s| s.active_thumb_background.clone()),
    );

    ins(
        "color-radio-background",
        radio.map(|r| r.background.clone()),
    );
    ins(
        "color-radio-foreground",
        radio.map(|r| r.foreground.clone()),
    );
    ins(
        "color-radio-border-color",
        radio.map(|r| r.border_color.clone()),
    );
    ins(
        "color-radio-active-background",
        radio.map(|r| r.active_background.clone()),
    );
    ins(
        "color-radio-active-foreground",
        radio.map(|r| r.active_foreground.clone()),
    );
    ins(
        "color-radio-active-border-color",
        radio.map(|r| r.active_border_color.clone()),
    );

    ins(
        "color-input-background",
        input.map(|i| i.background.clone()),
    );
    ins(
        "color-input-foreground",
        input.map(|i| i.foreground.clone()),
    );
    ins(
        "color-input-placeholder",
        input.map(|i| i.placeholder.clone()),
    );
    ins(
        "color-input-border-color",
        input.map(|i| i.border_color.clone()),
    );
    ins(
        "color-input-focus-border-color",
        input.map(|i| i.focus_border_color.clone()),
    );
    ins(
        "color-input-border-radius",
        input.and_then(|i| i.border_radius.clone()),
    );
    ins(
        "field-border-radius",
        input.and_then(|i| i.border_radius.clone()),
    );
    ins(
        "input-border-radius",
        input.and_then(|i| i.border_radius.clone()),
    );

    ins(
        "color-selection-background",
        selection.map(|s| s.background.clone()),
    );
    ins(
        "color-selection-foreground",
        selection.map(|s| s.foreground.clone()),
    );
    ins(
        "color-selection-border-color",
        selection.map(|s| s.border_color.clone()),
    );

    ins("color-scrollbar-track", scrollbar.map(|s| s.track.clone()));
    ins("color-scrollbar-thumb", scrollbar.map(|s| s.thumb.clone()));
    ins(
        "color-scrollbar-thumb-hover",
        scrollbar.map(|s| s.thumb_hover.clone()),
    );

    ins(
        "color-statusbar-background",
        status_bar.map(|s| s.background.clone()),
    );
    ins(
        "color-statusbar-foreground",
        status_bar.map(|s| s.foreground.clone()),
    );
    ins(
        "color-statusbar-border-color",
        status_bar.map(|s| s.border_color.clone()),
    );

    ins("color-code-background", code.map(|c| c.background.clone()));
    ins("color-code-foreground", code.map(|c| c.foreground.clone()));
    ins("color-code-comment", code.map(|c| c.comment.clone()));
    ins("color-code-string", code.map(|c| c.string.clone()));
    ins("color-code-number", code.map(|c| c.number.clone()));
    ins("color-code-keyword", code.map(|c| c.keyword.clone()));
    ins("color-code-operator", code.map(|c| c.operator.clone()));
    ins(
        "color-code-punctuation",
        code.map(|c| c.punctuation.clone()),
    );
    ins("color-code-property", code.map(|c| c.property.clone()));
    ins("color-code-constant", code.map(|c| c.constant.clone()));
    ins(
        "color-code-function",
        tok(colors, "color-code-function").map(str::to_owned),
    );
    ins(
        "color-code-modifier",
        tok(colors, "color-code-modifier").map(str::to_owned),
    );
    ins(
        "color-code-tag",
        tok(colors, "color-code-tag").map(str::to_owned),
    );

    ins(
        "editor-background",
        editor.and_then(|e| e.background.clone()),
    );
    ins(
        "editor-foreground",
        editor.and_then(|e| e.foreground.clone()),
    );

    let secondary_border = button.map(|b| b.secondary_border_color.clone());
    ins(
        "toaster-background",
        toaster
            .and_then(|t| t.background.clone())
            .or_else(|| primary_dark.clone()),
    );
    ins(
        "toaster-foreground",
        toaster
            .and_then(|t| t.foreground.clone())
            .or_else(|| fg.clone()),
    );
    ins(
        "toaster-border",
        toaster
            .and_then(|t| t.border.clone())
            .or_else(|| secondary_border.clone()),
    );
    ins(
        "toaster-default-background",
        toaster
            .and_then(|t| t.default_variant.as_ref())
            .and_then(|v| v.background.clone())
            .or_else(|| toaster.and_then(|t| t.background.clone()))
            .or_else(|| primary_dark.clone()),
    );
    ins(
        "toaster-default-foreground",
        toaster
            .and_then(|t| t.default_variant.as_ref())
            .and_then(|v| v.foreground.clone())
            .or_else(|| toaster.and_then(|t| t.foreground.clone()))
            .or_else(|| fg.clone()),
    );
    ins(
        "toaster-default-border",
        toaster
            .and_then(|t| t.default_variant.as_ref())
            .and_then(|v| v.border.clone())
            .or_else(|| toaster.and_then(|t| t.border.clone()))
            .or(secondary_border),
    );

    if let Some(toaster) = toaster {
        for (key, value) in variant_tokens("success", toaster.success.as_ref()) {
            ins(&key, Some(value));
        }
        for (key, value) in variant_tokens("error", toaster.error.as_ref()) {
            ins(&key, Some(value));
        }
        for (key, value) in variant_tokens("info", toaster.info.as_ref()) {
            ins(&key, Some(value));
        }
        for (key, value) in variant_tokens("warning", toaster.warning.as_ref()) {
            ins(&key, Some(value));
        }
    }

    out
}

fn mix(fg: &Option<String>, pct: u8, other: &str) -> Option<String> {
    fg.as_ref()
        .map(|fg| format!("color-mix(in srgb, {fg} {pct}%, {other})"))
}

/// Resolves the full CSS custom-property map for a theme: semantic
/// tokens derived from the theme's sections, explicit theme tokens
/// winning over them, then the secondary derived variables
/// (buttons/switch/scrollbar/code/toaster) overwriting in order.
/// Keys the theme does not define are absent from the map, so the
/// frontend's stylesheet defaults apply to them.
pub fn resolve_theme_tokens(colors: &ThemeColors) -> HashMap<String, String> {
    let mut semantic_tokens = build_semantic_theme_tokens(colors);
    if let Some(tokens) = &colors.tokens {
        for (key, value) in tokens {
            semantic_tokens.insert(key.clone(), value.clone());
        }
    }

    let mut resolved = semantic_tokens.clone();

    let workbench = colors.workbench.as_ref();
    let button = colors.button.as_ref();
    let checkbox = colors.checkbox.as_ref();
    let switch = colors.switch.as_ref();
    let radio = colors.radio.as_ref();
    let input = colors.input.as_ref();
    let selection = colors.selection.as_ref();
    let scrollbar = colors.scrollbar.as_ref();
    let status_bar = colors.status_bar.as_ref();
    let code = colors.code.as_ref();
    let editor = colors.editor.as_ref();
    let toaster = colors.toaster.as_ref();

    let bg = workbench
        .map(|w| w.background.clone())
        .or_else(|| sem(&semantic_tokens, "color-background").map(str::to_owned));
    let fg = workbench
        .map(|w| w.foreground.clone())
        .or_else(|| sem(&semantic_tokens, "color-workbench-foreground").map(str::to_owned));
    let muted = sem(&semantic_tokens, "color-text-muted").map(str::to_owned);
    let accent = sem(&semantic_tokens, "color-accent")
        .map(str::to_owned)
        .or_else(|| button.map(|b| b.primary_background.clone()));
    let primary = sem(&semantic_tokens, "color-primary")
        .map(str::to_owned)
        .or_else(|| button.map(|b| b.primary_hover_background.clone()));
    let primary_dark = button
        .map(|b| b.secondary_background.clone())
        .or_else(|| sem(&semantic_tokens, "color-primary-dark").map(str::to_owned));
    let text_secondary = input
        .map(|i| i.placeholder.clone())
        .or_else(|| sem(&semantic_tokens, "color-text-secondary").map(str::to_owned));
    let primary_alt = button
        .map(|b| b.primary_active_background.clone())
        .or_else(|| sem(&semantic_tokens, "color-primary-alt").map(str::to_owned));

    put(&mut resolved, "color-background", bg.clone());
    put(&mut resolved, "workbench-background", bg.clone());
    put(&mut resolved, "color-workbench-background", bg.clone());
    put(&mut resolved, "workbench-foreground", fg.clone());
    put(&mut resolved, "color-workbench-foreground", fg.clone());
    put(&mut resolved, "color-text-prominent", fg.clone());
    put(&mut resolved, "color-primary", primary.clone());
    put(&mut resolved, "color-primary-dark", primary_dark.clone());
    put(
        &mut resolved,
        "color-text-secondary",
        text_secondary.clone(),
    );
    put(&mut resolved, "color-primary-alt", primary_alt.clone());
    put(&mut resolved, "color-text-muted", muted.clone());
    put(&mut resolved, "color-accent", accent.clone());

    put(
        &mut resolved,
        "button-primary-bg",
        button
            .map(|b| b.primary_background.clone())
            .or_else(|| accent.clone()),
    );
    put(
        &mut resolved,
        "button-primary-fg",
        button
            .map(|b| b.primary_foreground.clone())
            .or_else(|| bg.clone()),
    );
    put(
        &mut resolved,
        "button-primary-background",
        button
            .map(|b| b.primary_background.clone())
            .or_else(|| accent.clone()),
    );
    put(
        &mut resolved,
        "button-primary-foreground",
        button
            .map(|b| b.primary_foreground.clone())
            .or_else(|| bg.clone()),
    );
    put(
        &mut resolved,
        "button-primary-hover-background",
        button
            .map(|b| b.primary_hover_background.clone())
            .or_else(|| primary.clone()),
    );
    put(
        &mut resolved,
        "button-primary-active-background",
        button
            .map(|b| b.primary_active_background.clone())
            .or_else(|| primary_alt.clone()),
    );
    put(
        &mut resolved,
        "button-primary-border-color",
        button.map(|b| b.primary_border_color.clone()),
    );

    put(
        &mut resolved,
        "button-secondary-background",
        button
            .map(|b| b.secondary_background.clone())
            .or_else(|| tok(colors, "color-button-secondary-background").map(str::to_owned))
            .or_else(|| primary_dark.clone()),
    );
    put(
        &mut resolved,
        "button-secondary-foreground",
        button
            .map(|b| b.secondary_foreground.clone())
            .or_else(|| tok(colors, "color-button-secondary-foreground").map(str::to_owned))
            .or_else(|| fg.clone()),
    );
    put(
        &mut resolved,
        "button-secondary-hover-background",
        button
            .map(|b| b.secondary_hover_background.clone())
            .or_else(|| tok(colors, "color-button-secondary-hover-background").map(str::to_owned))
            .or_else(|| mix(&fg, 8, primary_dark.as_deref().unwrap_or_default())),
    );
    put(
        &mut resolved,
        "button-secondary-active-background",
        button
            .map(|b| b.secondary_active_background.clone())
            .or_else(|| tok(colors, "color-button-secondary-active-background").map(str::to_owned))
            .or_else(|| mix(&fg, 14, primary_dark.as_deref().unwrap_or_default())),
    );
    put(
        &mut resolved,
        "button-secondary-border-color",
        button
            .map(|b| b.secondary_border_color.clone())
            .or_else(|| tok(colors, "color-button-secondary-border-color").map(str::to_owned))
            .or_else(|| primary_dark.clone()),
    );

    put(
        &mut resolved,
        "outline-foreground",
        button
            .map(|b| b.outline_foreground.clone())
            .or_else(|| tok(colors, "color-button-outline-foreground").map(str::to_owned))
            .or_else(|| muted.clone()),
    );
    put(
        &mut resolved,
        "outline-hover-background",
        button
            .map(|b| b.outline_hover_background.clone())
            .or_else(|| tok(colors, "color-button-outline-hover-background").map(str::to_owned))
            .or_else(|| mix(&fg, 6, "transparent")),
    );
    put(
        &mut resolved,
        "outline-active-background",
        button
            .map(|b| b.outline_active_background.clone())
            .or_else(|| tok(colors, "color-button-outline-active-background").map(str::to_owned))
            .or_else(|| mix(&fg, 10, "transparent")),
    );
    put(
        &mut resolved,
        "outline-border-color",
        button
            .map(|b| b.outline_border_color.clone())
            .or_else(|| tok(colors, "color-button-outline-border-color").map(str::to_owned))
            .or_else(|| primary_dark.clone()),
    );
    put(
        &mut resolved,
        "outline-hover-border-color",
        button
            .map(|b| b.outline_hover_border_color.clone())
            .or_else(|| tok(colors, "color-button-outline-hover-border-color").map(str::to_owned))
            .or_else(|| accent.clone()),
    );

    put(
        &mut resolved,
        "ghost-foreground",
        button
            .map(|b| b.ghost_foreground.clone())
            .or_else(|| tok(colors, "color-button-ghost-foreground").map(str::to_owned))
            .or_else(|| muted.clone()),
    );
    put(
        &mut resolved,
        "ghost-hover-background",
        button
            .map(|b| b.ghost_hover_background.clone())
            .or_else(|| tok(colors, "color-button-ghost-hover-background").map(str::to_owned))
            .or_else(|| mix(&fg, 6, "transparent")),
    );
    put(
        &mut resolved,
        "ghost-active-background",
        button
            .map(|b| b.ghost_active_background.clone())
            .or_else(|| tok(colors, "color-button-ghost-active-background").map(str::to_owned))
            .or_else(|| mix(&fg, 10, "transparent")),
    );
    put(
        &mut resolved,
        "button-ghost-hover-background",
        button
            .map(|b| b.ghost_hover_background.clone())
            .or_else(|| tok(colors, "color-button-ghost-hover-background").map(str::to_owned))
            .or_else(|| mix(&fg, 6, "transparent")),
    );
    put(
        &mut resolved,
        "button-ghost-active-background",
        button
            .map(|b| b.ghost_active_background.clone())
            .or_else(|| tok(colors, "color-button-ghost-active-background").map(str::to_owned))
            .or_else(|| mix(&fg, 10, "transparent")),
    );

    put(
        &mut resolved,
        "checkbox-background",
        checkbox
            .map(|c| c.background.clone())
            .or_else(|| bg.clone()),
    );
    put(
        &mut resolved,
        "checkbox-foreground",
        checkbox
            .map(|c| c.foreground.clone())
            .or_else(|| fg.clone()),
    );
    put(
        &mut resolved,
        "checkbox-checked-background",
        checkbox
            .map(|c| c.checked_background.clone())
            .or_else(|| accent.clone()),
    );
    put(
        &mut resolved,
        "checkbox-checked-foreground",
        checkbox
            .map(|c| c.checked_foreground.clone())
            .or_else(|| bg.clone()),
    );
    put(
        &mut resolved,
        "checkbox-border",
        checkbox
            .map(|c| c.border.clone())
            .or_else(|| primary_dark.clone()),
    );
    put(
        &mut resolved,
        "checkbox-checked-border",
        checkbox
            .map(|c| c.checked_border.clone())
            .or_else(|| accent.clone()),
    );

    let switch_background = switch
        .and_then(|s| s.background.clone())
        .or_else(|| tok(colors, "switch-background").map(str::to_owned))
        .or_else(|| tok(colors, "color-switch-background").map(str::to_owned))
        .or_else(|| primary_dark.clone());
    let switch_foreground = switch
        .and_then(|s| s.foreground.clone())
        .or_else(|| tok(colors, "switch-foreground").map(str::to_owned))
        .or_else(|| tok(colors, "color-switch-foreground").map(str::to_owned))
        .or_else(|| fg.clone());
    let switch_border_color = switch
        .and_then(|s| s.border_color.clone())
        .or_else(|| tok(colors, "switch-border-color").map(str::to_owned))
        .or_else(|| tok(colors, "color-switch-border-color").map(str::to_owned))
        .or_else(|| primary_dark.clone());
    let switch_thumb_background = switch
        .and_then(|s| s.thumb_background.clone())
        .or_else(|| tok(colors, "switch-thumb-background").map(str::to_owned))
        .or_else(|| tok(colors, "color-switch-thumb-background").map(str::to_owned))
        .or_else(|| muted.clone());
    let switch_active_background = switch
        .and_then(|s| s.active_background.clone())
        .or_else(|| tok(colors, "switch-active-background").map(str::to_owned))
        .or_else(|| tok(colors, "color-switch-active-background").map(str::to_owned))
        .or_else(|| accent.clone());
    let switch_active_foreground = switch
        .and_then(|s| s.active_foreground.clone())
        .or_else(|| tok(colors, "switch-active-foreground").map(str::to_owned))
        .or_else(|| tok(colors, "color-switch-active-foreground").map(str::to_owned))
        .or_else(|| bg.clone());
    let switch_active_border_color = switch
        .and_then(|s| s.active_border_color.clone())
        .or_else(|| tok(colors, "switch-active-border-color").map(str::to_owned))
        .or_else(|| tok(colors, "color-switch-active-border-color").map(str::to_owned))
        .or_else(|| accent.clone());
    let switch_active_thumb_background = switch
        .and_then(|s| s.active_thumb_background.clone())
        .or_else(|| tok(colors, "switch-active-thumb-background").map(str::to_owned))
        .or_else(|| tok(colors, "color-switch-active-thumb-background").map(str::to_owned))
        .or_else(|| bg.clone());
    let switch_focus_ring_color = switch
        .and_then(|s| s.focus_ring_color.clone())
        .or_else(|| tok(colors, "switch-focus-ring-color").map(str::to_owned))
        .or_else(|| tok(colors, "color-switch-focus-ring-color").map(str::to_owned));

    put(
        &mut resolved,
        "switch-background",
        switch_background.clone(),
    );
    put(
        &mut resolved,
        "switch-foreground",
        switch_foreground.clone(),
    );
    put(
        &mut resolved,
        "switch-border-color",
        switch_border_color.clone(),
    );
    put(
        &mut resolved,
        "switch-thumb-background",
        switch_thumb_background.clone(),
    );
    put(
        &mut resolved,
        "switch-active-background",
        switch_active_background.clone(),
    );
    put(
        &mut resolved,
        "switch-active-foreground",
        switch_active_foreground.clone(),
    );
    put(
        &mut resolved,
        "switch-active-border-color",
        switch_active_border_color.clone(),
    );
    put(
        &mut resolved,
        "switch-active-thumb-background",
        switch_active_thumb_background.clone(),
    );
    put(&mut resolved, "color-switch-background", switch_background);
    put(&mut resolved, "color-switch-foreground", switch_foreground);
    put(
        &mut resolved,
        "color-switch-border-color",
        switch_border_color,
    );
    put(
        &mut resolved,
        "color-switch-thumb-background",
        switch_thumb_background,
    );
    put(
        &mut resolved,
        "color-switch-active-background",
        switch_active_background,
    );
    put(
        &mut resolved,
        "color-switch-active-foreground",
        switch_active_foreground,
    );
    put(
        &mut resolved,
        "color-switch-active-border-color",
        switch_active_border_color,
    );
    put(
        &mut resolved,
        "color-switch-active-thumb-background",
        switch_active_thumb_background,
    );
    put(
        &mut resolved,
        "switch-focus-ring-color",
        switch_focus_ring_color,
    );

    put(
        &mut resolved,
        "radio-background",
        radio.map(|r| r.background.clone()).or_else(|| bg.clone()),
    );
    put(
        &mut resolved,
        "radio-foreground",
        radio.map(|r| r.foreground.clone()).or_else(|| fg.clone()),
    );
    put(
        &mut resolved,
        "radio-border-color",
        radio
            .map(|r| r.border_color.clone())
            .or_else(|| primary_dark.clone()),
    );
    put(
        &mut resolved,
        "radio-active-background",
        radio
            .map(|r| r.active_background.clone())
            .or_else(|| accent.clone()),
    );
    put(
        &mut resolved,
        "radio-active-foreground",
        radio
            .map(|r| r.active_foreground.clone())
            .or_else(|| bg.clone()),
    );
    put(
        &mut resolved,
        "radio-active-border-color",
        radio
            .map(|r| r.active_border_color.clone())
            .or_else(|| accent.clone()),
    );

    put(
        &mut resolved,
        "input-background",
        input.map(|i| i.background.clone()).or_else(|| bg.clone()),
    );
    put(
        &mut resolved,
        "input-foreground",
        input.map(|i| i.foreground.clone()).or_else(|| fg.clone()),
    );
    put(
        &mut resolved,
        "input-placeholder",
        input
            .map(|i| i.placeholder.clone())
            .or_else(|| text_secondary.clone()),
    );
    put(
        &mut resolved,
        "input-border-color",
        input
            .map(|i| i.border_color.clone())
            .or_else(|| primary_dark.clone()),
    );
    put(
        &mut resolved,
        "input-focus-border-color",
        input
            .map(|i| i.focus_border_color.clone())
            .or_else(|| accent.clone()),
    );
    put(
        &mut resolved,
        "focus-ring-color",
        input
            .map(|i| i.focus_border_color.clone())
            .or_else(|| accent.clone()),
    );
    let field_border_radius = input
        .and_then(|i| i.border_radius.clone())
        .or_else(|| tok(colors, "field-border-radius").map(str::to_owned))
        .or_else(|| tok(colors, "input-border-radius").map(str::to_owned))
        .or_else(|| tok(colors, "border-radius").map(str::to_owned))
        .or_else(|| tok(colors, "color-input-border-radius").map(str::to_owned))
        .or_else(|| sem(&semantic_tokens, "field-border-radius").map(str::to_owned))
        .or_else(|| sem(&semantic_tokens, "input-border-radius").map(str::to_owned));
    put(
        &mut resolved,
        "field-border-radius",
        field_border_radius.clone(),
    );
    put(
        &mut resolved,
        "input-border-radius",
        field_border_radius.clone(),
    );
    put(
        &mut resolved,
        "color-input-border-radius",
        field_border_radius,
    );

    put(
        &mut resolved,
        "selection-background",
        selection
            .map(|s| s.background.clone())
            .or_else(|| primary_alt.as_ref().map(|alt| format!("{alt}44"))),
    );
    put(
        &mut resolved,
        "selection-foreground",
        selection
            .map(|s| s.foreground.clone())
            .or_else(|| fg.clone()),
    );
    put(
        &mut resolved,
        "selection-border-color",
        selection
            .map(|s| s.border_color.clone())
            .or_else(|| accent.clone()),
    );

    let scrollbar_track = scrollbar
        .map(|s| s.track.clone())
        .or_else(|| tok(colors, "color-scrollbar-track").map(str::to_owned))
        .or_else(|| mix(&fg, 5, "transparent"));
    let scrollbar_handle = scrollbar
        .map(|s| s.thumb.clone())
        .or_else(|| tok(colors, "color-scrollbar-thumb").map(str::to_owned))
        .or_else(|| match (&fg, &bg) {
            (Some(fg), Some(bg)) => Some(format!("color-mix(in srgb, {fg} 26%, {bg})")),
            _ => None,
        });
    let scrollbar_handle_hover = scrollbar
        .map(|s| s.thumb_hover.clone())
        .or_else(|| tok(colors, "color-scrollbar-thumb-hover").map(str::to_owned))
        .or_else(|| match (&fg, &bg) {
            (Some(fg), Some(bg)) => Some(format!("color-mix(in srgb, {fg} 40%, {bg})")),
            _ => None,
        });
    let scrollbar_handle_active = match (&fg, &bg) {
        (Some(fg), Some(bg)) => Some(format!("color-mix(in srgb, {fg} 56%, {bg})")),
        _ => None,
    };
    put(&mut resolved, "scrollbar-track", scrollbar_track.clone());
    put(&mut resolved, "scrollbar-handle", scrollbar_handle.clone());
    put(
        &mut resolved,
        "scrollbar-handle-hover",
        scrollbar_handle_hover.clone(),
    );
    put(
        &mut resolved,
        "scrollbar-handle-active",
        scrollbar_handle_active.clone(),
    );
    put(&mut resolved, "color-scrollbar-track", scrollbar_track);
    put(&mut resolved, "color-scrollbar-thumb", scrollbar_handle);
    put(
        &mut resolved,
        "color-scrollbar-thumb-hover",
        scrollbar_handle_hover,
    );
    put(
        &mut resolved,
        "color-scrollbar-thumb-active",
        scrollbar_handle_active,
    );

    put(
        &mut resolved,
        "statusbar-background",
        status_bar
            .map(|s| s.background.clone())
            .or_else(|| bg.clone()),
    );
    put(
        &mut resolved,
        "statusbar-foreground",
        status_bar
            .map(|s| s.foreground.clone())
            .or_else(|| muted.clone()),
    );
    put(
        &mut resolved,
        "statusbar-border-color",
        status_bar
            .map(|s| s.border_color.clone())
            .or_else(|| primary_dark.clone()),
    );

    let code_bg = code
        .map(|c| c.background.clone())
        .or_else(|| sem(&semantic_tokens, "color-code-background").map(str::to_owned))
        .or_else(|| bg.clone());
    let code_fg = code
        .map(|c| c.foreground.clone())
        .or_else(|| sem(&semantic_tokens, "color-code-foreground").map(str::to_owned))
        .or_else(|| fg.clone());
    let code_comment = code
        .map(|c| c.comment.clone())
        .or_else(|| sem(&semantic_tokens, "color-code-comment").map(str::to_owned))
        .or_else(|| text_secondary.clone());
    let code_string = code
        .map(|c| c.string.clone())
        .or_else(|| sem(&semantic_tokens, "color-code-string").map(str::to_owned))
        .or_else(|| primary.clone());
    let code_number = code
        .map(|c| c.number.clone())
        .or_else(|| sem(&semantic_tokens, "color-code-number").map(str::to_owned))
        .or_else(|| accent.clone());
    let code_keyword = code
        .map(|c| c.keyword.clone())
        .or_else(|| sem(&semantic_tokens, "color-code-keyword").map(str::to_owned))
        .or_else(|| accent.clone());
    let code_operator = code
        .map(|c| c.operator.clone())
        .or_else(|| sem(&semantic_tokens, "color-code-operator").map(str::to_owned))
        .or_else(|| muted.clone());
    let code_punctuation = code
        .map(|c| c.punctuation.clone())
        .or_else(|| sem(&semantic_tokens, "color-code-punctuation").map(str::to_owned))
        .or_else(|| text_secondary.clone());
    let code_property = code
        .map(|c| c.property.clone())
        .or_else(|| sem(&semantic_tokens, "color-code-property").map(str::to_owned))
        .or_else(|| fg.clone());
    let code_constant = code
        .map(|c| c.constant.clone())
        .or_else(|| sem(&semantic_tokens, "color-code-constant").map(str::to_owned))
        .or_else(|| primary_alt.clone());
    let code_function = sem(&semantic_tokens, "color-code-function")
        .map(str::to_owned)
        .or_else(|| primary.clone());
    let code_modifier = sem(&semantic_tokens, "color-code-modifier")
        .map(str::to_owned)
        .or_else(|| primary_alt.clone());
    let code_tag = sem(&semantic_tokens, "color-code-tag")
        .map(str::to_owned)
        .or_else(|| code_property.clone());

    for (key, value) in [
        ("code-background", &code_bg),
        ("code-foreground", &code_fg),
        ("code-comment", &code_comment),
        ("code-string", &code_string),
        ("code-number", &code_number),
        ("code-keyword", &code_keyword),
        ("code-operator", &code_operator),
        ("code-punctuation", &code_punctuation),
        ("code-property", &code_property),
        ("code-constant", &code_constant),
        ("code-function", &code_function),
        ("code-modifier", &code_modifier),
        ("code-tag", &code_tag),
    ] {
        put(&mut resolved, key, value.clone());
        put(&mut resolved, &format!("color-{key}"), value.clone());
    }

    put(
        &mut resolved,
        "editor-background",
        editor
            .and_then(|e| e.background.clone())
            .or_else(|| sem(&semantic_tokens, "editor-background").map(str::to_owned))
            .or_else(|| bg.clone()),
    );
    put(
        &mut resolved,
        "editor-foreground",
        editor
            .and_then(|e| e.foreground.clone())
            .or_else(|| sem(&semantic_tokens, "editor-foreground").map(str::to_owned))
            .or_else(|| fg.clone()),
    );

    let secondary_border = button.map(|b| b.secondary_border_color.clone());
    put(
        &mut resolved,
        "toaster-background",
        toaster
            .and_then(|t| t.background.clone())
            .or_else(|| sem(&semantic_tokens, "toaster-background").map(str::to_owned))
            .or_else(|| bg.clone()),
    );
    put(
        &mut resolved,
        "toaster-foreground",
        toaster
            .and_then(|t| t.foreground.clone())
            .or_else(|| sem(&semantic_tokens, "toaster-foreground").map(str::to_owned))
            .or_else(|| fg.clone()),
    );
    put(
        &mut resolved,
        "toaster-border",
        toaster
            .and_then(|t| t.border.clone())
            .or_else(|| sem(&semantic_tokens, "toaster-border").map(str::to_owned))
            .or_else(|| secondary_border.clone())
            .or_else(|| primary_dark.clone()),
    );
    put(
        &mut resolved,
        "toaster-default-background",
        toaster
            .and_then(|t| t.default_variant.as_ref())
            .and_then(|v| v.background.clone())
            .or_else(|| toaster.and_then(|t| t.background.clone()))
            .or_else(|| sem(&semantic_tokens, "toaster-default-background").map(str::to_owned))
            .or_else(|| primary_dark.clone()),
    );
    put(
        &mut resolved,
        "toaster-default-foreground",
        toaster
            .and_then(|t| t.default_variant.as_ref())
            .and_then(|v| v.foreground.clone())
            .or_else(|| toaster.and_then(|t| t.foreground.clone()))
            .or_else(|| sem(&semantic_tokens, "toaster-default-foreground").map(str::to_owned))
            .or_else(|| fg.clone()),
    );
    put(
        &mut resolved,
        "toaster-default-border",
        toaster
            .and_then(|t| t.default_variant.as_ref())
            .and_then(|v| v.border.clone())
            .or_else(|| toaster.and_then(|t| t.border.clone()))
            .or_else(|| sem(&semantic_tokens, "toaster-default-border").map(str::to_owned))
            .or(secondary_border)
            .or_else(|| primary_dark.clone()),
    );

    if let Some(toaster) = toaster {
        let variants: [(&str, Option<&ThemeToastVariantColors>); 4] = [
            ("success", toaster.success.as_ref()),
            ("error", toaster.error.as_ref()),
            ("info", toaster.info.as_ref()),
            ("warning", toaster.warning.as_ref()),
        ];
        for (name, variant) in variants {
            for field in ["background", "foreground", "border"] {
                let token_name = format!("toaster-{name}-{field}");
                let value = variant
                    .and_then(|v| match field {
                        "background" => v.background.clone(),
                        "foreground" => v.foreground.clone(),
                        _ => v.border.clone(),
                    })
                    .or_else(|| sem(&semantic_tokens, &token_name).map(str::to_owned));
                if let Some(value) = value {
                    resolved.insert(token_name, value);
                } else {
                    resolved.remove(&token_name);
                }
            }
        }
    }

    put(&mut resolved, "workbench-background", bg);
    put(&mut resolved, "workbench-foreground", fg);

    resolved
}

/// Resolves the normalized palette used by theme preview cards.
pub fn theme_preview_palette(colors: &ThemeColors) -> ThemePreviewPalette {
    let fallback = ThemePreviewPalette {
        background: "#1a1a1a".to_string(),
        surface: "#242424".to_string(),
        input_background: "#202020".to_string(),
        border: "#343434".to_string(),
        foreground: "#fbfbfb".to_string(),
        muted: "#9ca3af".to_string(),
        accent: "#20e28e".to_string(),
        accent_foreground: "#1a1a1a".to_string(),
        selection_background: "rgba(32, 226, 142, 0.16)".to_string(),
        status_bar_background: "#161616".to_string(),
        status_bar_border: "#2c2c2c".to_string(),
    };

    let tokens = colors.tokens.as_ref();
    let tok = |key: &str| tokens.and_then(|t| t.get(key)).cloned();
    let background = colors
        .workbench
        .as_ref()
        .map(|w| w.background.clone())
        .or_else(|| tok("color-background"))
        .unwrap_or_else(|| fallback.background.clone());
    let foreground = colors
        .workbench
        .as_ref()
        .map(|w| w.foreground.clone())
        .or_else(|| tok("color-workbench-foreground"))
        .unwrap_or_else(|| fallback.foreground.clone());
    let surface = tok("color-card")
        .or_else(|| {
            colors
                .button
                .as_ref()
                .map(|b| b.secondary_background.clone())
        })
        .or_else(|| tok("color-primary-dark"))
        .unwrap_or_else(|| fallback.surface.clone());
    let input_background = colors
        .input
        .as_ref()
        .map(|i| i.background.clone())
        .or_else(|| tok("color-input-background"))
        .unwrap_or_else(|| surface.clone());
    let border = colors
        .input
        .as_ref()
        .map(|i| i.border_color.clone())
        .or_else(|| tok("color-input-border-color"))
        .or_else(|| {
            colors
                .button
                .as_ref()
                .map(|b| b.secondary_border_color.clone())
        })
        .unwrap_or_else(|| fallback.border.clone());
    let muted = colors
        .input
        .as_ref()
        .map(|i| i.placeholder.clone())
        .or_else(|| tok("color-text-secondary"))
        .or_else(|| tok("color-text-muted"))
        .unwrap_or_else(|| fallback.muted.clone());
    let accent = tok("color-accent")
        .or_else(|| colors.button.as_ref().map(|b| b.primary_background.clone()))
        .or_else(|| tok("color-primary"))
        .unwrap_or_else(|| fallback.accent.clone());
    let accent_foreground = colors
        .button
        .as_ref()
        .map(|b| b.primary_foreground.clone())
        .or_else(|| tok("color-button-primary-foreground"))
        .unwrap_or_else(|| background.clone());
    let selection_background = colors
        .selection
        .as_ref()
        .map(|s| s.background.clone())
        .or_else(|| tok("color-selection-background"))
        .unwrap_or_else(|| fallback.selection_background.clone());
    let status_bar_background = colors
        .status_bar
        .as_ref()
        .map(|s| s.background.clone())
        .or_else(|| tok("color-statusbar-background"))
        .unwrap_or_else(|| background.clone());
    let status_bar_border = colors
        .status_bar
        .as_ref()
        .map(|s| s.border_color.clone())
        .or_else(|| tok("color-statusbar-border-color"))
        .unwrap_or_else(|| border.clone());

    ThemePreviewPalette {
        background,
        surface,
        input_background,
        border,
        foreground,
        muted,
        accent,
        accent_foreground,
        selection_background,
        status_bar_background,
        status_bar_border,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::extension::theme::ThemeButtonColors;

    fn base_colors() -> ThemeColors {
        ThemeColors {
            workbench: Some(crate::extension::theme::ThemeWorkbenchColors {
                background: "#101418".to_string(),
                foreground: "#e8ecf1".to_string(),
            }),
            button: Some(ThemeButtonColors {
                primary_background: "#164DEB".to_string(),
                primary_foreground: "#FFFFFF".to_string(),
                primary_hover_background: "#245CF5".to_string(),
                primary_active_background: "#103DC5".to_string(),
                primary_border_color: "#00000000".to_string(),
                secondary_background: "#1c2128".to_string(),
                secondary_foreground: "#e8ecf1".to_string(),
                secondary_hover_background: "#232830".to_string(),
                secondary_active_background: "#1a1f26".to_string(),
                secondary_border_color: "#333a45".to_string(),
                outline_foreground: "#c9c9ce".to_string(),
                outline_hover_background: "#1c2128".to_string(),
                outline_active_background: "#232830".to_string(),
                outline_border_color: "#333a45".to_string(),
                outline_hover_border_color: "#164DEB".to_string(),
                ghost_foreground: "#9c9ca3".to_string(),
                ghost_hover_background: "#1c2128".to_string(),
                ghost_active_background: "#232830".to_string(),
            }),
            checkbox: None,
            switch: None,
            radio: None,
            input: None,
            selection: None,
            scrollbar: None,
            status_bar: None,
            code: None,
            editor: None,
            toaster: None,
            token_colors: None,
            tokens: None,
            resolved_tokens: None,
            preview_palette: None,
        }
    }

    #[test]
    fn derives_toaster_tokens_from_surfaces() {
        let resolved = resolve_theme_tokens(&base_colors());
        assert_eq!(
            resolved.get("toaster-background").map(String::as_str),
            Some("#1c2128")
        );
        assert_eq!(
            resolved.get("toaster-foreground").map(String::as_str),
            Some("#e8ecf1")
        );
        assert_eq!(
            resolved.get("toaster-border").map(String::as_str),
            Some("#333a45")
        );
        assert_eq!(
            resolved
                .get("toaster-default-background")
                .map(String::as_str),
            Some("#1c2128")
        );
        assert_eq!(
            resolved.get("color-background").map(String::as_str),
            Some("#101418")
        );
    }

    #[test]
    fn switch_focus_ring_only_when_configured() {
        let mut colors = base_colors();
        colors.switch = Some(crate::extension::theme::ThemeSwitchColors {
            background: None,
            foreground: None,
            border_color: None,
            thumb_background: None,
            active_background: None,
            active_foreground: None,
            active_border_color: None,
            active_thumb_background: None,
            focus_ring_color: None,
        });
        let resolved = resolve_theme_tokens(&colors);
        assert!(!resolved.contains_key("switch-focus-ring-color"));

        colors.switch = Some(crate::extension::theme::ThemeSwitchColors {
            background: None,
            foreground: None,
            border_color: None,
            thumb_background: None,
            active_background: None,
            active_foreground: None,
            active_border_color: None,
            active_thumb_background: None,
            focus_ring_color: Some("#c8f52a".to_string()),
        });
        let resolved = resolve_theme_tokens(&colors);
        assert_eq!(
            resolved.get("switch-focus-ring-color").map(String::as_str),
            Some("#c8f52a")
        );
    }

    #[test]
    fn toaster_variants_come_from_sections_and_tokens() {
        let mut colors = base_colors();
        colors.toaster = Some(crate::extension::theme::ThemeToasterColors {
            background: Some("#282a29".to_string()),
            foreground: None,
            border: None,
            default_variant: None,
            success: None,
            error: Some(crate::extension::theme::ThemeToastVariantColors {
                background: Some("#3a0d0d".to_string()),
                foreground: Some("#fca5a5".to_string()),
                border: Some("#7f1d1d".to_string()),
            }),
            info: None,
            warning: None,
        });
        let resolved = resolve_theme_tokens(&colors);
        assert_eq!(
            resolved.get("toaster-error-background").map(String::as_str),
            Some("#3a0d0d")
        );
        assert_eq!(
            resolved.get("toaster-error-foreground").map(String::as_str),
            Some("#fca5a5")
        );
        assert!(!resolved.contains_key("toaster-success-background"));
    }

    #[test]
    fn preview_palette_derives_from_sections() {
        let palette = theme_preview_palette(&base_colors());
        assert_eq!(palette.background, "#101418");
        assert_eq!(palette.foreground, "#e8ecf1");
        assert_eq!(palette.surface, "#1c2128");
        assert_eq!(palette.accent, "#164DEB");
    }

    #[test]
    fn partial_theme_omits_undefined_tokens() {
        let mut colors = base_colors();
        colors.workbench = None;
        colors.button = None;
        let resolved = resolve_theme_tokens(&colors);
        assert!(!resolved.contains_key("color-background"));
        assert!(!resolved.contains_key("color-card"));
        assert!(!resolved.contains_key("toaster-background"));
    }
}
