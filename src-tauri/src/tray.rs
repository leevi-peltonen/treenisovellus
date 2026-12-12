//! Ilmaisinalue ja muistutukset (#51): sovellus voi jäädä taustalle muistuttamaan treenistä.
//!
//! - Ikoni ilmaisinalueella: klikkaus avaa ikkunan, valikossa Avaa ja Lopeta.
//! - `--minimized` (autostart käynnistää näin): ikkuna piilotetaan heti.
//! - Kun muistutukset ovat päällä, frontend kytkee `hide_on_close`-tilan, jolloin ikkunan
//!   sulkeminen vain piilottaa sen. Sovellus sulkeutuu valikon Lopeta-kohdasta.

use std::sync::atomic::{AtomicBool, Ordering};

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, Runtime, State, Window, WindowEvent};

pub const MINIMIZED_ARG: &str = "--minimized";

#[derive(Default)]
pub struct HideOnClose(AtomicBool);

#[tauri::command]
pub fn set_hide_on_close(state: State<'_, HideOnClose>, enabled: bool) {
    state.0.store(enabled, Ordering::Relaxed);
}

fn show_main<R: Runtime>(app: &AppHandle<R>) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// Luo ilmaisinalueen ikonin ja piilottaa ikkunan, jos sovellus käynnistettiin pienennettynä.
pub fn setup<R: Runtime>(app: &tauri::App<R>) -> tauri::Result<()> {
    app.manage(HideOnClose::default());
    let open = MenuItem::with_id(app, "open", "Avaa Treenisovellus", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Lopeta", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &quit])?;
    let mut tray = TrayIconBuilder::with_id("main")
        .tooltip("Treenisovellus")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, e| match e.id.as_ref() {
            "open" => show_main(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, e| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                show_main(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;

    if std::env::args().any(|a| a == MINIMIZED_ARG) {
        if let Some(w) = app.get_webview_window("main") {
            let _ = w.hide();
        }
    }
    Ok(())
}

/// Ikkunan sulkeminen piilottaa sen, kun muistutukset ovat päällä.
pub fn on_window_event<R: Runtime>(window: &Window<R>, event: &WindowEvent) {
    if let WindowEvent::CloseRequested { api, .. } = event {
        if window.state::<HideOnClose>().0.load(Ordering::Relaxed) {
            api.prevent_close();
            let _ = window.hide();
        }
    }
}
