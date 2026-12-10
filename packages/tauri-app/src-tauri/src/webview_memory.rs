//! Best-effort macOS content process attribution for desktop diagnostics.
use std::collections::BTreeSet;
use std::sync::atomic::Ordering;
use std::time::Duration;

use objc2::runtime::{AnyObject, Bool};
use objc2::{msg_send, sel};
use serde_json::json;
use tauri::{AppHandle, Manager};

use crate::state::AppState;

pub fn start(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let mut interval = tokio::time::interval(Duration::from_secs(60));
        interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        loop {
            interval.tick().await;
            let state = app.state::<AppState>();
            if state.is_quitting.load(Ordering::SeqCst) {
                break;
            }
            let mut pending = Vec::new();
            for (_, window) in app.webview_windows() {
                let (tx, rx) = tokio::sync::oneshot::channel();
                if window.with_webview(move |webview| {
                    // The native pointer is valid only in this UI-thread callback.
                    let ptr = webview.inner().cast::<AnyObject>();
                    let result = if ptr.is_null() {
                        None
                    } else {
                        let view = unsafe { &*ptr };
                        let selector = sel!(_webProcessIdentifier);
                        let responds: Bool = unsafe { msg_send![view, respondsToSelector: selector] };
                        if responds.as_bool() {
                            let pid: i32 = unsafe { msg_send![view, _webProcessIdentifier] };
                            Some(pid)
                        } else {
                            None
                        }
                    };
                    let _ = tx.send(result);
                }).is_ok() {
                    pending.push(rx);
                }
            }
            let mut pids = BTreeSet::new();
            let mut supported = pending.is_empty();
            for rx in pending {
                if let Ok(Ok(Some(pid))) = tokio::time::timeout(Duration::from_secs(2), rx).await {
                    supported = true;
                    if pid > 1 {
                        pids.insert(pid);
                    }
                }
            }
            if state.is_quitting.load(Ordering::SeqCst) {
                break;
            }
            let payload = if supported { json!({"rendererPids": pids}) } else { json!({"rendererPids": null}) };
            if let Err(error) = state.supervisor.post_json("/memory/native-webviews", payload).await {
                eprintln!("WebView memory diagnostic unavailable: {error}");
            }
        }
    });
}
