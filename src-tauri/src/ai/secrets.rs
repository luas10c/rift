use keyring::Entry;

const KEYRING_SERVICE: &str = "rift";

fn secret_account(provider_id: &str) -> String {
    format!("ai:provider:{provider_id}")
}

pub fn set_api_key(provider_id: &str, api_key: &str) -> Result<(), String> {
    let trimmed = api_key.trim();
    if trimmed.is_empty() {
        return delete_api_key(provider_id);
    }
    let entry = Entry::new(KEYRING_SERVICE, &secret_account(provider_id))
        .map_err(|e| format!("Failed to access system keyring: {e}"))?;
    entry
        .set_password(trimmed)
        .map_err(|e| format!("Failed to save API key in keyring: {e}"))
}

pub fn get_api_key(provider_id: &str) -> Result<Option<String>, String> {
    let entry = Entry::new(KEYRING_SERVICE, &secret_account(provider_id))
        .map_err(|e| format!("Failed to access system keyring: {e}"))?;
    match entry.get_password() {
        Ok(secret) => Ok(Some(secret)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(err) => Err(format!("Failed to read API key from keyring: {err}")),
    }
}

pub fn delete_api_key(provider_id: &str) -> Result<(), String> {
    let entry = Entry::new(KEYRING_SERVICE, &secret_account(provider_id))
        .map_err(|e| format!("Failed to access system keyring: {e}"))?;
    match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(err) => Err(format!("Failed to delete API key from keyring: {err}")),
    }
}
