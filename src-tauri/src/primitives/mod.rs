//! Versioned v1 generic OS primitive commands for Life OS.
//! Keep this surface razor-thin and domain-agnostic so rapid JS iterations
//! stay compatible with older installed "forever shell" binaries.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri_plugin_opener::OpenerExt;

#[cfg(windows)]
const KEYCHAIN_SERVICE: &str = "com.linkon.lifeos";

#[derive(Debug, Serialize, Deserialize)]
pub struct UpdateStatus {
    pub available: bool,
    pub version: Option<String>,
    pub url: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ActionResult {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
}

/// Check for a signed desktop update via GitHub Releases (wired in Phase 1).
#[tauri::command]
pub fn v1_updater_check() -> UpdateStatus {
    UpdateStatus {
        available: false,
        version: None,
        url: None,
    }
}

/// Open an http/https URL in the user's default system browser.
#[tauri::command]
pub fn v1_shell_open_external(app: tauri::AppHandle, url: String) -> bool {
    let trimmed = url.trim();
    if !(trimmed.starts_with("https://") || trimmed.starts_with("http://")) {
        return false;
    }
    app.opener().open_url(trimmed, None::<&str>).is_ok()
}

/// Trigger a subtle haptic tick on mobile hosts (Phase 2: Android).
#[tauri::command]
pub fn v1_haptic_impact(_style: String) -> bool {
    false
}

/// Read a secret from Windows Credential Manager (stub on non-Windows until Phase 2).
#[tauri::command]
pub fn v1_keychain_get(key: String) -> Option<String> {
    let trimmed = key.trim();
    if trimmed.is_empty() {
        return None;
    }
    #[cfg(windows)]
    {
        let entry = keyring::Entry::new(KEYCHAIN_SERVICE, trimmed).ok()?;
        entry.get_password().ok()
    }
    #[cfg(not(windows))]
    {
        let _ = trimmed;
        None
    }
}

/// Write a secret to Windows Credential Manager (stub on non-Windows until Phase 2).
#[tauri::command]
pub fn v1_keychain_set(key: String, value: String) -> bool {
    let trimmed = key.trim();
    if trimmed.is_empty() {
        return false;
    }
    #[cfg(windows)]
    {
        match keyring::Entry::new(KEYCHAIN_SERVICE, trimmed) {
            Ok(entry) => entry.set_password(&value).is_ok(),
            Err(_) => false,
        }
    }
    #[cfg(not(windows))]
    {
        let _ = (trimmed, value);
        false
    }
}

/// Delete a secret from Windows Credential Manager (stub on non-Windows until Phase 2).
#[tauri::command]
pub fn v1_keychain_delete(key: String) -> bool {
    let trimmed = key.trim();
    if trimmed.is_empty() {
        return false;
    }
    #[cfg(windows)]
    {
        match keyring::Entry::new(KEYCHAIN_SERVICE, trimmed) {
            Ok(entry) => matches!(
                entry.delete_credential(),
                Ok(()) | Err(keyring::Error::NoEntry)
            ),
            Err(_) => false,
        }
    }
    #[cfg(not(windows))]
    {
        let _ = trimmed;
        false
    }
}

/// Prompt for OS biometric unlock (Phase 1: Windows Hello; Phase 2: Android Biometric).
#[tauri::command]
pub fn v1_biometric_auth(_reason: String) -> ActionResult {
    ActionResult {
        ok: false,
        id: None,
        reason: Some("not-configured".to_string()),
    }
}

/// Schedule a local OS notification honoring quietHours and rollover (Phase 1).
#[tauri::command]
pub fn v1_notify_schedule(_payload: Value) -> ActionResult {
    ActionResult {
        ok: false,
        id: None,
        reason: Some("not-configured".to_string()),
    }
}

/// Cancel a previously scheduled local OS notification.
#[tauri::command]
pub fn v1_notify_cancel(_id: String) -> bool {
    false
}
