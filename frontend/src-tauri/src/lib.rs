use tauri_plugin_shell::ShellExt; // Import Shell
use tauri_plugin_shell::process::CommandEvent;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_shell::init()) // Init Shell Plugin
    .setup(|app| {
        // --- START SIDECAR LOGIC ---
        let sidecar_command = app.shell().sidecar("server").unwrap();
        let (mut _rx, _child) = sidecar_command.spawn().expect("Failed to spawn sidecar");
        
        // Optional: Listen to Python's print() output for debugging
        tauri::async_runtime::spawn(async move {
            while let Some(event) = _rx.recv().await {
                if let CommandEvent::Stdout(line) = event {
                    println!("Python: {}", String::from_utf8(line).unwrap());
                }
            }
        });
        // --- END SIDECAR LOGIC ---
        
        Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}