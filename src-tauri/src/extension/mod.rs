pub(crate) mod discord;
mod discovery;
pub(crate) mod engine;
pub(crate) mod lifecycle;
mod manifest;
mod marketplace;
mod registry;
mod remote;
mod runtime;
pub(crate) mod theme;

pub use discord::DiscordPresenceRuntimeState;
pub use discovery::list_extensions_from_dir;
#[cfg(test)]
pub(crate) use lifecycle::{search_extensions_in_dir, uninstall_extension_in_dir};
pub use manifest::InstalledExtension;
#[cfg(test)]
pub use manifest::SearchExtensionsFilter;
pub(crate) use manifest::{extension_registry_path, extensions_dir};
pub use marketplace::builtin_engine_spec_source;
#[cfg(test)]
pub use marketplace::builtin_marketplace;
#[cfg(test)]
pub use registry::{set_extension_auto_update_in_dir, set_extension_enabled_in_dir};
#[cfg(test)]
pub(crate) use runtime::load_extensions_from_dir;
pub use runtime::ExtensionRuntimeState;
#[cfg(test)]
pub(crate) use theme::{
    get_theme_content_from_dir, list_themes_from_dir, parse_theme_colors,
    resolve_theme_identifier_from_dir,
};
