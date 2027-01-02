mod primitives;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            primitives::v1_updater_check,
            primitives::v1_shell_open_external,
            primitives::v1_haptic_impact,
            primitives::v1_keychain_get,
            primitives::v1_keychain_set,
            primitives::v1_keychain_delete,
            primitives::v1_biometric_auth,
            primitives::v1_notify_schedule,
            primitives::v1_notify_cancel,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Life OS Tauri application");
}
