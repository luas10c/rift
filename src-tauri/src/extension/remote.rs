//! Remote marketplace: fetch a community extension catalog and install
//! extensions from it.
//!
//! Index format (JSON):
//!
//! ```json
//! {
//!   "name": "keira-extensions",
//!   "extensions": [
//!     {
//!       "id": "someone.cool-theme",
//!       "name": "Cool Theme",
//!       "publisher": "someone",
//!       "version": "1.0.0",
//!       "description": "...",
//!       "kind": "theme",
//!       "identifier": "cool",
//!       "verified": false,
//!       "download": "https://example.com/cool-theme.theme.toml",
//!       "sha256": "..."
//!     }
//!   ]
//! }
//! ```
//!
//! Theme extensions are single `*.theme.toml` files; functionality extensions
//! are zip archives containing `extension.toml` + `extension.js` (+ optional
//! `README.md` and assets).

use std::io::{Cursor, Read};
use std::path::{Component, Path, PathBuf};

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::error::ExtensionError;

use super::{extensions_dir, list_extensions_from_dir, InstalledExtension};

pub const DEFAULT_MARKETPLACE_INDEX_URL: &str =
    "https://raw.githubusercontent.com/luas10c/keira-extensions/main/index.json";

const MAX_DOWNLOAD_BYTES: usize = 8 * 1024 * 1024;
const MAX_ZIP_ENTRIES: usize = 256;
const MAX_ZIP_ENTRY_BYTES: u64 = 8 * 1024 * 1024;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct MarketplaceListing {
    pub id: String,
    pub name: String,
    pub publisher: String,
    pub version: String,
    pub description: Option<String>,
    pub kind: String,
    pub identifier: Option<String>,
    pub verified: bool,
    pub download: String,
    pub sha256: Option<String>,
    pub entrypoint: Option<String>,
}

impl Default for MarketplaceListing {
    fn default() -> Self {
        Self {
            id: String::new(),
            name: String::new(),
            publisher: String::new(),
            version: String::new(),
            description: None,
            kind: "theme".to_owned(),
            identifier: None,
            verified: false,
            download: String::new(),
            sha256: None,
            entrypoint: None,
        }
    }
}

#[derive(Debug, Deserialize)]
struct MarketplaceIndex {
    #[serde(default)]
    #[allow(dead_code)]
    name: Option<String>,
    #[serde(default)]
    extensions: Vec<MarketplaceListing>,
}

pub async fn fetch_marketplace_index_internal(
    url: Option<&str>,
) -> Result<Vec<MarketplaceListing>, ExtensionError> {
    let url = url
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or(DEFAULT_MARKETPLACE_INDEX_URL);

    let bytes = download_bytes(url).await?;
    let index: MarketplaceIndex =
        serde_json::from_slice(&bytes).map_err(|error| ExtensionError::DownloadFailed {
            message: format!("invalid marketplace index at {url}: {error}"),
        })?;

    Ok(index
        .extensions
        .into_iter()
        .filter(|listing| !listing.id.trim().is_empty())
        .collect())
}

async fn download_bytes(url: &str) -> Result<Vec<u8>, ExtensionError> {
    if !url.starts_with("https://") {
        return Err(ExtensionError::DownloadFailed {
            message: format!("{url}: only HTTPS URLs are allowed"),
        });
    }
    let client = reqwest::Client::builder()
        .connect_timeout(std::time::Duration::from_secs(10))
        .timeout(std::time::Duration::from_secs(60))
        .build()
        .map_err(|error| ExtensionError::DownloadFailed {
            message: format!("{url}: {error}"),
        })?;

    let mut response =
        client
            .get(url)
            .send()
            .await
            .map_err(|error| ExtensionError::DownloadFailed {
                message: format!("{url}: {error}"),
            })?;

    if !response.status().is_success() {
        return Err(ExtensionError::DownloadFailed {
            message: format!("{url}: HTTP {}", response.status()),
        });
    }

    // Stream the body and enforce the cap as bytes arrive, so a hostile or
    // broken server cannot make us buffer an unbounded payload first.
    let mut bytes = Vec::new();
    while let Some(chunk) =
        response
            .chunk()
            .await
            .map_err(|error| ExtensionError::DownloadFailed {
                message: format!("{url}: {error}"),
            })?
    {
        if bytes.len() + chunk.len() > MAX_DOWNLOAD_BYTES {
            return Err(ExtensionError::DownloadFailed {
                message: format!(
                    "{url}: download exceeds the {} MiB limit",
                    MAX_DOWNLOAD_BYTES / (1024 * 1024)
                ),
            });
        }
        bytes.extend_from_slice(&chunk);
    }

    Ok(bytes)
}

fn verify_sha256(bytes: &[u8], expected: Option<&str>, url: &str) -> Result<(), ExtensionError> {
    let Some(expected) = expected.map(str::trim).filter(|v| !v.is_empty()) else {
        return Ok(());
    };

    let digest = Sha256::digest(bytes);
    let actual: String = digest.iter().map(|byte| format!("{byte:02x}")).collect();

    if !actual.eq_ignore_ascii_case(expected) {
        return Err(ExtensionError::ChecksumMismatch {
            url: url.to_owned(),
        });
    }

    Ok(())
}

/// Market listings ids become file names: only `[A-Za-z0-9._-]` segments are
/// allowed so a malicious index cannot escape the extensions directory.
fn is_safe_id(id: &str) -> bool {
    !id.is_empty()
        && !id.starts_with('.')
        && !id.ends_with('.')
        && id.chars().all(|character| {
            character.is_ascii_alphanumeric() || matches!(character, '.' | '-' | '_')
        })
}

/// Rejects absolute paths and traversal components inside zip archives.
fn sanitize_zip_path(name: &str) -> Option<PathBuf> {
    let path = Path::new(name);
    if path.is_absolute() {
        return None;
    }

    let mut sanitized = PathBuf::new();
    for component in path.components() {
        match component {
            Component::Normal(part) => sanitized.push(part),
            Component::CurDir => {}
            _ => return None,
        }
    }

    if sanitized.as_os_str().is_empty() {
        return None;
    }

    Some(sanitized)
}

pub async fn install_marketplace_extension_internal<R: tauri::Runtime, M: tauri::Manager<R>>(
    manager: &M,
    listing: &MarketplaceListing,
) -> Result<Vec<InstalledExtension>, ExtensionError> {
    if !is_safe_id(listing.id.trim()) {
        return Err(ExtensionError::InvalidExtensionManifest {
            path: PathBuf::from(listing.id.trim()),
            message: "marketplace listing id must match [A-Za-z0-9._-]+".into(),
        });
    }

    let target_dir = extensions_dir(manager)?;
    let bytes = download_bytes(listing.download.trim()).await?;
    verify_sha256(&bytes, listing.sha256.as_deref(), listing.download.trim())?;

    if listing.kind.trim() == "theme" {
        let content = String::from_utf8(bytes).map_err(|error| ExtensionError::DownloadFailed {
            message: format!("theme is not valid UTF-8: {error}"),
        })?;

        let target = target_dir.join(format!("{}.theme.toml", listing.id));
        std::fs::write(&target, content).map_err(|source| ExtensionError::WriteFile {
            path: target,
            source,
        })?;
    } else {
        install_zip_extension(&target_dir, listing.id.trim(), &bytes)?;
    }

    list_extensions_from_dir(&target_dir)
}

const MAX_ZIP_TOTAL_BYTES: u64 = 100 * 1024 * 1024;

fn install_zip_extension(
    extensions_dir: &Path,
    id: &str,
    bytes: &[u8],
) -> Result<(), ExtensionError> {
    let mut archive = zip::ZipArchive::new(Cursor::new(bytes)).map_err(|error| {
        ExtensionError::DownloadFailed {
            message: format!("invalid extension archive: {error}"),
        }
    })?;

    if archive.len() > MAX_ZIP_ENTRIES {
        return Err(ExtensionError::DownloadFailed {
            message: format!(
                "extension archive has too many entries ({} > {MAX_ZIP_ENTRIES})",
                archive.len()
            ),
        });
    }

    let staging = extensions_dir.join(format!(".staging-{id}"));
    if staging.exists() {
        let _ = std::fs::remove_dir_all(&staging);
    }
    std::fs::create_dir_all(&staging).map_err(|source| ExtensionError::CreateDir {
        path: staging.clone(),
        source,
    })?;

    let mut total_written: u64 = 0;
    let extract_result: Result<(), ExtensionError> = (|| {
        for index in 0..archive.len() {
            let entry =
                archive
                    .by_index(index)
                    .map_err(|error| ExtensionError::DownloadFailed {
                        message: format!("invalid archive entry: {error}"),
                    })?;

            let entry_name = entry
                .name()
                .map_err(|error| ExtensionError::DownloadFailed {
                    message: format!("invalid archive entry: {error}"),
                })?
                .into_owned();

            let Some(relative) = sanitize_zip_path(&entry_name) else {
                return Err(ExtensionError::DownloadFailed {
                    message: format!(
                        "archive entry `{entry_name}` escapes the extension directory"
                    ),
                });
            };

            if entry.is_dir() {
                let dir = staging.join(relative);
                std::fs::create_dir_all(&dir)
                    .map_err(|source| ExtensionError::CreateDir { path: dir, source })?;
                continue;
            }

            if entry.size() > MAX_ZIP_ENTRY_BYTES {
                return Err(ExtensionError::DownloadFailed {
                    message: format!("archive entry `{entry_name}` exceeds the size limit"),
                });
            }

            let out_path = staging.join(relative);
            if let Some(parent) = out_path.parent() {
                std::fs::create_dir_all(parent).map_err(|source| ExtensionError::CreateDir {
                    path: parent.to_path_buf(),
                    source,
                })?;
            }

            let mut out_file =
                std::fs::File::create(&out_path).map_err(|source| ExtensionError::WriteFile {
                    path: out_path.clone(),
                    source,
                })?;
            // Bound the copy by bytes actually read, not just the header size:
            // a crafted archive can lie in `entry.size()` and expand far beyond it.
            let written = std::io::copy(&mut entry.take(MAX_ZIP_ENTRY_BYTES + 1), &mut out_file)
                .map_err(|source| ExtensionError::WriteFile {
                    path: out_path.clone(),
                    source,
                })?;
            if written > MAX_ZIP_ENTRY_BYTES {
                return Err(ExtensionError::DownloadFailed {
                    message: format!("archive entry `{entry_name}` exceeds the size limit"),
                });
            }
            total_written = total_written.saturating_add(written);
            if total_written > MAX_ZIP_TOTAL_BYTES {
                return Err(ExtensionError::DownloadFailed {
                    message: format!(
                        "extension archive exceeds total uncompressed limit ({} MiB)",
                        MAX_ZIP_TOTAL_BYTES / (1024 * 1024)
                    ),
                });
            }
        }
        Ok(())
    })();

    if let Err(err) = extract_result {
        let _ = std::fs::remove_dir_all(&staging);
        return Err(err);
    }

    let target = extensions_dir.join(id);
    if target.exists() {
        let _ = std::fs::remove_dir_all(&target);
    }
    std::fs::rename(&staging, &target).map_err(|source| {
        let _ = std::fs::remove_dir_all(&staging);
        ExtensionError::WriteFile {
            path: target,
            source,
        }
    })?;

    Ok(())
}
