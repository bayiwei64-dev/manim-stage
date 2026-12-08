mod backend;

use backend::{BackendInfo, BackendState};
use std::sync::Arc;
use tauri::{Manager, RunEvent, WindowEvent};

#[tauri::command]
fn get_backend_info(state: tauri::State<'_, Arc<BackendState>>) -> BackendInfo {
    state.info()
}

#[tauri::command]
fn restart_backend(state: tauri::State<'_, Arc<BackendState>>) -> BackendInfo {
    state.restart()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let backend_state = BackendState::new();
    let setup_state = Arc::clone(&backend_state);
    let event_state = Arc::clone(&backend_state);
    let window_state = Arc::clone(&backend_state);

    let app = tauri::Builder::default()
        .manage(backend_state)
        .invoke_handler(tauri::generate_handler![get_backend_info, restart_backend])
        .setup(move |app| {
            let resource_dir = app.path().resource_dir().ok();
            setup_state.start(resource_dir);
            Ok(())
        })
        // Hook shutdown on both WindowEvent::Destroyed and RunEvent::Exit/ExitRequested:
        // shutdown() is idempotent and ensures the Python sidecar is reaped promptly
        // whether the user closes the main window or terminates via Cmd+Q / OS tray menu.
        .on_window_event(move |_window, event| {
            if matches!(event, WindowEvent::Destroyed) {
                window_state.shutdown();
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building ManimStage desktop application");

    app.run(move |_app_handle, event| {
        if matches!(event, RunEvent::Exit | RunEvent::ExitRequested { .. }) {
            event_state.shutdown();
        }
    });
}
