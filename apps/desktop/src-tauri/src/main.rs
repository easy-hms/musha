#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod host;

use host::{Host, HostResult, Snapshot};
use serde::Serialize;
use std::sync::{Arc, Mutex, TryLockError};
use std::time::Duration;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Manager, RunEvent, WindowEvent};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_updater::{Update, UpdaterExt};

type Service = Arc<Mutex<Host>>;

async fn with_host<T: Send + 'static>(
    app: &AppHandle,
    action: impl FnOnce(&mut Host) -> HostResult<T> + Send + 'static,
) -> HostResult<T> {
    let service = app.state::<Service>().inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let mut host = service
            .lock()
            .map_err(|_| "The launcher needs to be restarted.")?;
        action(&mut host)
    })
    .await
    .map_err(|_| "The launcher operation could not finish.")?
}

#[tauri::command]
async fn status(app: AppHandle) -> HostResult<Option<Snapshot>> {
    match app.state::<Service>().try_lock() {
        Ok(mut host) => Ok(Some(host.snapshot())),
        Err(TryLockError::WouldBlock) => Ok(None),
        Err(_) => Err("The launcher needs to be restarted.".into()),
    }
}

#[tauri::command]
async fn start(app: AppHandle) -> HostResult<()> {
    with_host(&app, Host::start).await
}

#[tauri::command]
async fn stop(app: AppHandle) -> HostResult<()> {
    with_host(&app, Host::stop).await
}

#[tauri::command]
async fn restart(app: AppHandle) -> HostResult<()> {
    with_host(&app, |host| {
        host.stop()?;
        host.start()
    })
    .await
}

#[tauri::command]
async fn quit(app: AppHandle) -> HostResult<()> {
    with_host(&app, Host::stop).await?;
    app.exit(0);
    Ok(())
}

#[tauri::command]
async fn open_clinic(app: AppHandle) -> HostResult<()> {
    let url = with_host(&app, Host::browser_url).await?;
    tauri_plugin_opener::open_url(url, None::<&str>)
        .map_err(|_| "Could not open the system browser.".into())
}

#[tauri::command]
async fn copy_staff_link(app: AppHandle) -> HostResult<()> {
    let url = with_host(&app, |host| {
        host.staff_url()
            .map(str::to_owned)
            .ok_or_else(|| "No LAN HTTPS address is configured.".into())
    })
    .await?;
    app.clipboard()
        .write_text(url)
        .map_err(|_| "Could not copy the staff link.".into())
}

#[tauri::command]
async fn test_staff_link(app: AppHandle) -> HostResult<()> {
    with_host(&app, Host::test_staff_link).await
}

#[tauri::command]
async fn configure_lan(app: AppHandle, address: String) -> HostResult<String> {
    with_host(&app, move |host| {
        host.configure_lan(&address, host::STAFF_HTTPS_PORT)
    })
    .await
}

#[tauri::command]
async fn reveal_certificate(app: AppHandle) -> HostResult<()> {
    let path = with_host(&app, |host| {
        host.certificate_path().ok_or_else(|| {
            "The clinic certificate is created when staff HTTPS first starts.".into()
        })
    })
    .await?;
    tauri_plugin_opener::reveal_item_in_dir(path)
        .map_err(|_| "Could not show the clinic certificate.".into())
}

#[tauri::command]
async fn backup(app: AppHandle) -> HostResult<String> {
    with_host(&app, |host| host.backup("manual")).await
}

#[tauri::command]
async fn diagnostics(app: AppHandle) -> HostResult<String> {
    with_host(&app, Host::diagnostics).await
}

#[derive(Serialize)]
struct Release {
    version: String,
    notes: Option<String>,
}

fn updates_enabled(app: &AppHandle) -> bool {
    app.config()
        .plugins
        .0
        .get("updater")
        .and_then(|settings| settings.get("endpoints"))
        .and_then(serde_json::Value::as_array)
        .is_some_and(|endpoints| !endpoints.is_empty())
}

async fn available_update(app: &AppHandle) -> HostResult<Option<Update>> {
    if !updates_enabled(app) {
        return Err("This pilot build has no signed update channel.".into());
    }
    app.updater_builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|_| "The update channel is not configured correctly.")?
        .check()
        .await
        .map_err(|_| {
            "Could not check the signed update channel. Verify the connection and try again.".into()
        })
}

#[tauri::command]
async fn check_update(app: AppHandle) -> HostResult<Option<Release>> {
    Ok(available_update(&app).await?.map(|update| Release {
        version: update.version,
        notes: update.body,
    }))
}

#[tauri::command]
async fn install_update(app: AppHandle, version: String) -> HostResult<()> {
    let update = available_update(&app)
        .await?
        .filter(|release| release.version == version)
        .ok_or("The selected release changed. Check for updates again before installing.")?;
    let bytes = update.download(|_, _| {}, || {}).await
        .map_err(|_| "The update could not be downloaded or its signature could not be verified. The clinic was not stopped.")?;
    with_host(&app, move |host| {
        let was_running = host.snapshot().running;
        host.stop()?;
        if let Err(error) = host.backup("before-update") {
            if was_running {
                let _ = host.start();
            }
            return Err(error);
        }
        update.install(bytes).map_err(|_| host.install_failed())
    })
    .await?;
    app.restart();
}

fn show_console(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn main() {
    let application = tauri::Builder::default()
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let data = app.path().data_dir()?.join("Easy HMS Local Console");
            let payload = app.path().resource_dir()?.join("clinic");
            let handle = app.handle().clone();
            app.manage(Arc::new(Mutex::new(Host::new(
                data,
                payload,
                app.package_info().version.clone(),
                updates_enabled(&handle),
            ))));
            let show = MenuItem::with_id(app, "show", "Show clinic console", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show])?;
            let mut tray = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("Easy HMS Local clinic host")
                .on_menu_event(|app, event| {
                    if event.id().as_ref() == "show" {
                        show_console(app);
                    }
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            if tray.build(app).is_ok() {
                app.manage(TrayAvailable);
            }
            tauri::async_runtime::spawn(async move {
                let _ = start(handle).await;
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                if window.try_state::<TrayAvailable>().is_some() {
                    let _ = window.hide();
                } else {
                    let _ = window.minimize();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            status,
            start,
            stop,
            restart,
            quit,
            open_clinic,
            copy_staff_link,
            test_staff_link,
            configure_lan,
            reveal_certificate,
            backup,
            diagnostics,
            check_update,
            install_update
        ])
        .build(tauri::generate_context!())
        .expect("could not open the Easy HMS Local console");
    application.run(|app, event| match event {
        RunEvent::ExitRequested {
            code: None, api, ..
        } => {
            api.prevent_exit();
            show_console(app);
        }
        #[cfg(target_os = "macos")]
        RunEvent::Reopen { .. } => show_console(app),
        _ => {}
    });
}

struct TrayAvailable;
