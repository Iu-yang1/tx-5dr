use serde_json::{json, Value};
use tauri::{AppHandle, Manager};
use tauri_plugin_updater::UpdaterExt;

use crate::state::{AppState, DownloadedUpdate};

pub fn has_verification_key(app: &AppHandle) -> bool {
    app.config().plugins.0.get("updater")
        .and_then(|value| value.get("pubkey"))
        .and_then(Value::as_str)
        .is_some_and(|key| !key.trim().is_empty())
}

/// Downloads the selected update artifact while broadcasting progress through the supervisor.
pub async fn download_update(app: &AppHandle, request: Value) -> Result<Value, String> {
    let state = app.state::<AppState>();
    let _operation = state.update_operation.lock().await;
    if !has_verification_key(app) {
        return Err("missing_updater_public_key".into());
    }
    let payload = state
        .supervisor
        .post_json("/updater/resolve-install", request)
        .await?;

    let identity = payload
        .get("identity")
        .and_then(Value::as_str)
        .ok_or_else(|| "missing_update_identity".to_string())?
        .to_string();
    let url_str = payload
        .get("url")
        .and_then(Value::as_str)
        .ok_or_else(|| "missing_update_url".to_string())?;
    validate_download_url(url_str)?;
    payload
        .get("signature")
        .and_then(Value::as_str)
        .ok_or_else(|| "missing_updater_signature".to_string())?;

    let _ = state
        .supervisor
        .post_json(
            "/updater/runtime-state",
            json!({
                "phase": "downloading",
                "downloaded": false,
                "errorMessage": Value::Null,
                "downloadProgress": { "percent": 0, "transferred": 0, "total": 0, "bytesPerSecond": 0 }
            }),
        )
        .await;

    let maybe_update = pinned_update(app, &payload).await?;
    let Some(update) = maybe_update else {
        let status = state
            .supervisor
            .post_json(
                "/updater/runtime-state",
                json!({
                    "phase": "idle",
                    "downloaded": false,
                    "errorMessage": Value::Null
                }),
            )
            .await?;
        return Ok(status);
    };

    let sup_for_progress = state.supervisor.clone();
    let started_at = std::time::Instant::now();
    let mut transferred: u64 = 0;

    let bytes = update
        .download(
            move |chunk_len, content_len| {
                transferred += chunk_len as u64;
                let total = content_len.unwrap_or(0);
                let percent = if total > 0 {
                    ((transferred as f64 / total as f64) * 100.0).min(100.0)
                } else {
                    0.0
                };
                let elapsed = started_at.elapsed().as_secs_f64().max(0.001);
                let bps = (transferred as f64 / elapsed) as u64;
                let sup = sup_for_progress.clone();
                tauri::async_runtime::spawn(async move {
                    let _ = sup
                        .post_json(
                            "/updater/runtime-state",
                            json!({
                                "phase": "downloading",
                                "downloadProgress": {
                                    "percent": percent,
                                    "transferred": transferred,
                                    "total": total,
                                    "bytesPerSecond": bps,
                                }
                            }),
                        )
                        .await;
                });
            },
            || {},
        )
        .await
        .map_err(|e| {
            let err_msg = e.to_string();
            let sup = state.supervisor.clone();
            let msg_clone = err_msg.clone();
            tauri::async_runtime::spawn(async move {
                let _ = sup
                    .post_json(
                        "/updater/runtime-state",
                        json!({
                            "phase": "error",
                            "downloaded": false,
                            "errorMessage": msg_clone,
                        }),
                    )
                    .await;
            });
            err_msg
        })?;

    if let Ok(mut guard) = state.downloaded_update_bytes.lock() {
        *guard = Some(DownloadedUpdate {
            identity,
            payload,
            bytes: Some(bytes),
        });
    }

    state
        .supervisor
        .post_json(
            "/updater/runtime-state",
            json!({
                "phase": "downloaded",
                "downloaded": true,
                "errorMessage": Value::Null,
                "downloadProgress": { "percent": 100, "transferred": transferred, "total": transferred, "bytesPerSecond": 0 }
            }),
        )
        .await
}

/// Gracefully drains & stops the embedded server, creates a mandatory data backup,
/// then installs the verified downloaded update and restarts the application.
pub async fn install_and_restart(app: &AppHandle, request: Value) -> Result<Value, String> {
    let state = app.state::<AppState>();
    let _operation = state.update_operation.lock().await;
    if !has_verification_key(app) {
        return Err("missing_updater_public_key".into());
    }
    let cached = state
        .downloaded_update_bytes
        .lock()
        .ok()
        .and_then(|g| g.clone())
        .ok_or_else(|| "update_not_downloaded".to_string())?;

    let req_identity = request
        .get("identity")
        .and_then(Value::as_str)
        .ok_or_else(|| "missing_update_identity".to_string())?;
    if cached.identity != req_identity {
        return Err("update_identity_mismatch".to_string());
    }

    // Resolve and compare the downloaded artifact before draining the station.
    let payload = state.supervisor.post_json("/updater/resolve-install", request.clone()).await?;
    if payload != cached.payload {
        return Err("update_payload_changed".into());
    }
    let bytes = cached.bytes.ok_or_else(|| "update_bytes_missing".to_string())?;
    let _ = state.supervisor.post_json("/updater/runtime-state", json!({ "phase": "installing" })).await;
    let update = match preflight_install(app, &payload, &bytes).await {
        Ok(update) => update,
        Err(error) => {
            let _ = state.supervisor.post_json("/updater/runtime-state", json!({
                "phase": "error", "errorMessage": error
            })).await;
            return Err(error);
        }
    };
    let mut prepare_request = request;
    prepare_request["expectedPayload"] = payload;
    if let Err(error) = state.supervisor.post_json("/updater/prepare-install", prepare_request).await {
        let _ = state.supervisor.post_json("/updater/runtime-state", json!({
            "phase": "error", "errorMessage": error
        })).await;
        return Err(error);
    }

    // From this point the server has safely drained and the backup is complete.
    // If installation fails, restart the existing application to recover the
    // station; the pending marker reports the failed update on the next boot.
    state.is_quitting.store(true, std::sync::atomic::Ordering::SeqCst);
    crate::shortcuts::unregister_all(app);
    state.supervisor.shutdown().await;
    if let Err(error) = update.install(bytes) {
        eprintln!("Native update installation failed: {error}");
    }
    app.restart();
}

/// Builds the pinned `Update` for an install payload and verifies the cached
/// package bytes against it.
async fn preflight_install(
    app: &AppHandle,
    payload: &Value,
    bytes: &[u8],
) -> Result<tauri_plugin_updater::Update, String> {
    let update = pinned_update(app, payload)
        .await?
        .ok_or_else(|| "update_unavailable_on_install".to_string())?;
    update.verify(bytes).map_err(|e| e.to_string())?;
    Ok(update)
}

/// Resolves the user-selected asset through tauri-plugin-updater using a
/// one-shot loopback manifest, so Tauri's Minisign verifier and platform
/// installer handle exactly that URL and signature.
///
/// The artifact is signed for the bundle version, which has no SemVer build
/// metadata (see `bundle_version`); announcing the canonical `+g<commit>`
/// version would fail the plugin's signed-version check at download and again
/// at install.
async fn pinned_update(
    app: &AppHandle,
    payload: &Value,
) -> Result<Option<tauri_plugin_updater::Update>, String> {
    let version = payload
        .get("version")
        .and_then(Value::as_str)
        .unwrap_or("0.0.0");
    let url_str = payload
        .get("url")
        .and_then(Value::as_str)
        .ok_or_else(|| "missing_update_url".to_string())?;
    validate_download_url(url_str)?;
    let signature = payload
        .get("signature")
        .and_then(Value::as_str)
        .ok_or_else(|| "missing_updater_signature".to_string())?;

    let manifest_url = serve_ephemeral_manifest(pinned_manifest(
        version,
        url_str,
        signature,
        payload.get("notes").cloned().unwrap_or(Value::Null),
        payload.get("pubDate").cloned().unwrap_or(Value::Null),
    ))
    .await?;

    let mut builder = app.updater_builder().version_comparator(|_, _| true);
    if let Ok(parsed) = manifest_url.parse() {
        builder = builder.endpoints(vec![parsed]).map_err(|e| e.to_string())?;
    }
    let updater = builder.build().map_err(|e| e.to_string())?;
    updater.check().await.map_err(|e| e.to_string())
}

fn pinned_manifest(
    version: &str,
    url: &str,
    signature: &str,
    notes: Value,
    pub_date: Value,
) -> Value {
    let target = current_tauri_target();
    json!({
        "version": bundle_version(version),
        "notes": notes,
        "pub_date": pub_date,
        "platforms": {
            target: {
                "signature": signature,
                "url": url,
            }
        }
    })
}

fn current_tauri_target() -> &'static str {
    if cfg!(all(target_os = "macos", target_arch = "aarch64")) {
        "darwin-aarch64"
    } else if cfg!(all(target_os = "macos", target_arch = "x86_64")) {
        "darwin-x86_64"
    } else if cfg!(all(target_os = "windows", target_arch = "x86_64")) {
        "windows-x86_64"
    } else if cfg!(all(target_os = "windows", target_arch = "aarch64")) {
        "windows-aarch64"
    } else if cfg!(all(target_os = "linux", target_arch = "aarch64")) {
        "linux-aarch64"
    } else {
        "linux-x86_64"
    }
}

async fn serve_ephemeral_manifest(manifest: Value) -> Result<String, String> {
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;

    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .map_err(|e| format!("manifest_listener_error:{e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("manifest_addr_error:{e}"))?
        .port();
    let body = serde_json::to_string(&manifest).map_err(|e| e.to_string())?;

    tokio::spawn(async move {
        if let Ok(Ok((mut stream, _))) = tokio::time::timeout(std::time::Duration::from_secs(15), listener.accept()).await {
            let mut req_buf = [0u8; 1024];
            if tokio::time::timeout(std::time::Duration::from_secs(5), stream.read(&mut req_buf)).await.is_err() {
                return;
            }
            let response = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                body.len(),
                body
            );
            let _ = stream.write_all(response.as_bytes()).await;
            let _ = stream.shutdown().await;
        }
    });

    Ok(format!("http://127.0.0.1:{port}/latest.json"))
}

/// Strips SemVer build metadata (`+g<commit>`) from a canonical TX-5DR version.
///
/// Must match `normalizeBundleSemver` in `scripts/prepare-app-release.mjs`: the
/// bundle (and therefore the version recorded in the Minisign trusted comment)
/// is built without build metadata, and tauri-plugin-updater compares the
/// signed and announced versions with SemVer equality, which includes it.
fn bundle_version(version: &str) -> &str {
    version.split_once('+').map_or(version, |(base, _)| base)
}

fn validate_download_url(raw: &str) -> Result<(), String> {
    let parsed = url::Url::parse(raw).map_err(|_| "invalid_update_url".to_string())?;
    if parsed.scheme() == "https" {
        return Ok(());
    }
    let allow_loopback_http = std::env::var("TX5DR_UPDATER_ALLOW_LOOPBACK_HTTP")
        .map(|v| v == "1" || v.eq_ignore_ascii_case("true"))
        .unwrap_or(false);
    if allow_loopback_http
        && parsed.scheme() == "http"
        && matches!(parsed.host_str(), Some("127.0.0.1" | "localhost"))
    {
        return Ok(());
    }
    Err("insecure_update_url".to_string())
}

#[cfg(test)]
mod tests {
    use super::{bundle_version, pinned_manifest, validate_download_url};
    use serde_json::Value;

    #[test]
    fn pinned_manifest_uses_signed_bundle_version() {
        let manifest = pinned_manifest("1.0.11-nightly.202612101617+g8661272", "https://downloads.tx5dr.example/app.tar.gz", "sig", Value::Null, Value::Null);
        assert_eq!(manifest["version"], "1.0.11-nightly.202612101617");
        let platform = manifest["platforms"].as_object().unwrap().values().next().unwrap();
        assert_eq!(platform["signature"], "sig");
        assert_eq!(bundle_version("1.0.11"), "1.0.11");
    }

    #[test]
    fn allows_https_download_urls() {
        assert!(validate_download_url("https://downloads.tx5dr.example/app.tar.gz").is_ok());
    }

    #[test]
    fn rejects_non_https_download_urls_by_default() {
        assert!(validate_download_url("http://downloads.tx5dr.example/app.tar.gz").is_err());
        assert!(validate_download_url("file:///tmp/app.tar.gz").is_err());
    }
}
