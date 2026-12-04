#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Deserialize;
use tauri_plugin_opener::OpenerExt;
use std::{sync::Mutex, thread, time::Duration};
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Manager, WebviewWindow,
};

#[derive(Deserialize)]
struct HitArea {
    left: f64,
    top: f64,
    right: f64,
    bottom: f64,
}

#[derive(Default)]
struct HitAreas(Mutex<Vec<HitArea>>);

#[tauri::command]
fn set_hit_areas(areas: Vec<HitArea>, state: tauri::State<'_, HitAreas>) -> Result<(), String> {
    if areas.len() > 8 {
        return Err("Too many hit areas".into());
    }
    *state.0.lock().map_err(|_| "Hit area state unavailable")? = areas;
    Ok(())
}

#[tauri::command]
fn companion_updates_configured(app: tauri::AppHandle) -> bool {
    app.config()
        .plugins.0.get("updater")
        .is_some_and(|config| {
            config.get("pubkey").and_then(|key| key.as_str()).is_some_and(|key| !key.trim().is_empty())
                && config.get("endpoints").and_then(|urls| urls.as_array()).is_some_and(|urls| !urls.is_empty())
        })
}

#[tauri::command]
fn open_companion_releases(app: tauri::AppHandle) -> Result<(), String> {
    app.opener()
        .open_url("https://github.com/vivibbits/lifequest-companion/releases/latest", None::<&str>)
        .map_err(|error| error.to_string())
}

fn show_overlay(window: &WebviewWindow) -> tauri::Result<()> {
    if let Some(monitor) = window.primary_monitor()? {
        let area = monitor.work_area();
        window.set_position(area.position)?;
        window.set_size(area.size)?;
    }
    window.show()
}

fn track_cursor(window: WebviewWindow) {
    thread::spawn(move || {
        let mut previous = None;
        loop {
            thread::sleep(Duration::from_millis(30));
            if !window.is_visible().unwrap_or(false) {
                continue;
            }
            let (Ok(cursor), Ok(position), Ok(scale)) = (
                window.cursor_position(),
                window.inner_position(),
                window.scale_factor(),
            ) else {
                continue;
            };
            let x = (cursor.x - f64::from(position.x)) / scale;
            let y = (cursor.y - f64::from(position.y)) / scale;
            let state = window.state::<HitAreas>();
            let inside = state
                .0
                .lock()
                .map(|areas| {
                    areas.iter().any(|area| {
                        x >= area.left && x <= area.right && y >= area.top && y <= area.bottom
                    })
                })
                .unwrap_or(false);
            if previous != Some(inside) && window.set_ignore_cursor_events(!inside).is_ok() {
                previous = Some(inside);
            }
        }
    });
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("companion") {
                let _ = show_overlay(&window);
            }
        }))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_opener::init())
        .manage(HitAreas::default())
        .invoke_handler(tauri::generate_handler![
            set_hit_areas,
            companion_updates_configured,
            open_companion_releases
        ])
        .setup(|app| {
            let window = app
                .get_webview_window("companion")
                .expect("companion window");
            window.set_ignore_cursor_events(true)?;
            let show = MenuItem::with_id(app, "show", "Show Companion", true, None::<&str>)?;
            let hide = MenuItem::with_id(app, "hide", "Hide Companion", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &hide, &quit])?;
            TrayIconBuilder::new()
                .icon(app.default_window_icon().expect("companion icon").clone())
                .tooltip("LifeQuest Companion")
                .menu(&menu)
                .on_menu_event(|app, event| {
                    if event.id().as_ref() == "quit" {
                        app.exit(0);
                    } else if let Some(window) = app.get_webview_window("companion") {
                        if event.id().as_ref() == "show" {
                            let _ = show_overlay(&window);
                        } else if event.id().as_ref() == "hide" {
                            let _ = window.hide();
                        }
                    }
                })
                .build(app)?;
            show_overlay(&window)?;
            track_cursor(window);
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("could not start LifeQuest Companion");
}
