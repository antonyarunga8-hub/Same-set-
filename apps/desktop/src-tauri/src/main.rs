#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
//! A window around the same web app. The page gets no access to the computer: no commands and no capabilities are registered.
use tauri::{webview::NewWindowResponse, Url, WebviewUrl, WebviewWindowBuilder};

fn ours(url: &Url) -> bool {
    match url.scheme() {
        "tauri" | "about" => true,
        _ => matches!(url.host_str(), Some("tauri.localhost")) || (cfg!(debug_assertions) && url.host_str() == Some("localhost")),
    }
}

/// Official ticket pages and artist links open in the person's own browser, over HTTPS only.
fn open_outside(url: &Url) {
    if url.scheme() == "https" {
        let _ = tauri_plugin_opener::open_url(url.as_str(), None::<&str>);
    }
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Same Set")
                .inner_size(1280.0, 840.0)
                .min_inner_size(380.0, 600.0)
                .on_navigation(|url| {
                    if !ours(url) {
                        open_outside(url);
                    }
                    ours(url)
                })
                .on_new_window(|url, _| {
                    open_outside(&url);
                    NewWindowResponse::Deny
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Same Set could not start");
}
