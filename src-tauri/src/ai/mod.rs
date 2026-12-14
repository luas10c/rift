mod cli_runner;
mod detect;
mod http_runner;
mod secrets;
pub mod types;

use std::collections::HashMap;
use std::sync::Mutex;
use std::time::Duration;

use tauri::{AppHandle, Emitter, State};
use tokio::sync::watch;

use crate::config::{AiProviderProfile, AppConfigState};

use self::types::{
    AiGenerateRequest, AiGenerateResponse, AiStreamEvent, AiTestResult, DetectedCliTool,
};

pub struct AiRuntimeState {
    inflight: Mutex<HashMap<String, watch::Sender<bool>>>,
    http_client: reqwest::Client,
}

impl Default for AiRuntimeState {
    fn default() -> Self {
        let http_client = reqwest::Client::builder()
            .pool_max_idle_per_host(4)
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());
        Self {
            inflight: Mutex::new(HashMap::new()),
            http_client,
        }
    }
}

impl AiRuntimeState {
    pub fn cancel_all(&self) {
        let mut map = self
            .inflight
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        for (_, tx) in map.drain() {
            let _ = tx.send(true);
        }
    }
    fn register(&self, request_id: &str) -> watch::Receiver<bool> {
        let (tx, rx) = watch::channel(false);
        let mut map = self
            .inflight
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        map.insert(request_id.to_string(), tx);
        rx
    }

    fn cancel(&self, request_id: &str) -> bool {
        let map = self
            .inflight
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if let Some(tx) = map.get(request_id) {
            let _ = tx.send(true);
            true
        } else {
            false
        }
    }

    fn finish(&self, request_id: &str) {
        let mut map = self
            .inflight
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        map.remove(request_id);
    }
}

fn emit_stream(app: &AppHandle, request_id: &str, kind: &str, text: impl Into<String>) {
    let _ = app.emit(
        "ai://stream",
        AiStreamEvent {
            request_id: request_id.to_string(),
            kind: kind.to_string(),
            text: text.into(),
        },
    );
}

fn resolve_timeout(config: &State<'_, AppConfigState>) -> Duration {
    let secs = config
        .0
        .lock()
        .map(|cfg| cfg.ai.timeout_seconds)
        .unwrap_or(120)
        .clamp(10, 600);
    Duration::from_secs(secs)
}

#[tauri::command]
pub async fn ai_detect_clis() -> Result<Vec<DetectedCliTool>, String> {
    Ok(detect::detect_installed_clis().await)
}

#[tauri::command]
pub async fn ai_set_api_key(provider_id: String, api_key: String) -> Result<(), String> {
    tokio::task::spawn_blocking(move || secrets::set_api_key(&provider_id, &api_key))
        .await
        .map_err(|e| format!("Keyring task failed: {e}"))?
}

#[tauri::command]
pub async fn ai_delete_api_key(provider_id: String) -> Result<(), String> {
    tokio::task::spawn_blocking(move || secrets::delete_api_key(&provider_id))
        .await
        .map_err(|e| format!("Keyring task failed: {e}"))?
}

#[tauri::command]
pub fn ai_cancel(state: State<'_, AiRuntimeState>, request_id: String) -> Result<bool, String> {
    Ok(state.cancel(&request_id))
}

#[tauri::command]
pub async fn ai_generate(
    app: AppHandle,
    state: State<'_, AiRuntimeState>,
    config: State<'_, AppConfigState>,
    request_id: String,
    profile: AiProviderProfile,
    request: AiGenerateRequest,
) -> Result<AiGenerateResponse, String> {
    let timeout = resolve_timeout(&config);
    let cancel_rx = state.register(&request_id);
    emit_stream(
        &app,
        &request_id,
        "status",
        format!("Running {}...", profile.name),
    );

    let result = if profile.kind.is_cli() {
        cli_runner::run_cli(&request_id, &profile, &request, timeout, cancel_rx).await
    } else {
        http_runner::run_http(
            &state.http_client,
            &request_id,
            &profile,
            &request,
            timeout,
            cancel_rx,
        )
        .await
    };

    state.finish(&request_id);

    match &result {
        Ok(_) => emit_stream(&app, &request_id, "done", "Completed"),
        Err(err) => emit_stream(&app, &request_id, "error", err.clone()),
    }

    result
}

#[tauri::command]
pub async fn ai_test_provider(
    state: State<'_, AiRuntimeState>,
    profile: AiProviderProfile,
) -> Result<AiTestResult, String> {
    let (_tx, cancel_rx) = watch::channel(false);
    let req = AiGenerateRequest {
        system_prompt: "Reply with exactly: OK".into(),
        user_prompt: "OK".into(),
        expect_json: false,
        temperature: Some(0.0),
        max_tokens: Some(16),
    };
    let timeout = Duration::from_secs(30);

    let res = if profile.kind.is_cli() {
        cli_runner::run_cli("test", &profile, &req, timeout, cancel_rx).await
    } else {
        http_runner::run_http(
            &state.http_client,
            "test",
            &profile,
            &req,
            timeout,
            cancel_rx,
        )
        .await
    };

    match res {
        Ok(resp) => Ok(AiTestResult {
            ok: true,
            message: format!("Connected ({} ms)", resp.duration_ms),
            duration_ms: resp.duration_ms,
            resolved_model: resp.model,
        }),
        Err(err) => Ok(AiTestResult {
            ok: false,
            message: err,
            duration_ms: 0,
            resolved_model: profile.model,
        }),
    }
}
