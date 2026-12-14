use std::time::{Duration, Instant};

use serde_json::{json, Value};
use tokio::sync::watch;

use crate::config::{AiProviderKind, AiProviderProfile};

use super::secrets;
use super::types::{AiGenerateRequest, AiGenerateResponse};

pub async fn run_http(
    client: &reqwest::Client,
    request_id: &str,
    profile: &AiProviderProfile,
    request: &AiGenerateRequest,
    timeout: Duration,
    mut cancel_rx: watch::Receiver<bool>,
) -> Result<AiGenerateResponse, String> {
    let provider_id = profile.id.clone();
    let api_key = tokio::task::spawn_blocking(move || secrets::get_api_key(&provider_id))
        .await
        .map_err(|e| format!("Keyring task failed: {e}"))??;

    let started = Instant::now();
    let fut = tokio::time::timeout(
        timeout,
        dispatch_http(client, profile, api_key.as_deref(), request),
    );

    let (text, raw, model) = tokio::select! {
        res = fut => match res {
            Ok(inner) => inner?,
            Err(_) => return Err(format!("AI request timed out after {}s", timeout.as_secs())),
        },
        _ = wait_for_cancel(&mut cancel_rx) => {
            return Err("AI request cancelled".into());
        }
    };

    Ok(AiGenerateResponse {
        request_id: request_id.to_string(),
        text,
        raw_output: Some(raw),
        model,
        duration_ms: started.elapsed().as_millis() as u64,
    })
}

async fn dispatch_http(
    client: &reqwest::Client,
    profile: &AiProviderProfile,
    api_key: Option<&str>,
    request: &AiGenerateRequest,
) -> Result<(String, String, Option<String>), String> {
    match profile.kind {
        AiProviderKind::OpenAiApi => {
            let key = api_key.filter(|k| !k.trim().is_empty()).ok_or_else(|| {
                "OpenAI API key is not configured. Add it in Settings -> AI.".to_string()
            })?;
            let base = profile
                .base_url
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("https://api.openai.com/v1");
            let model = profile
                .model
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("gpt-4.1-mini");
            call_openai_compatible(client, base, Some(key), model, request).await
        }
        AiProviderKind::OpenAiCompatibleApi => {
            let base = profile
                .base_url
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("http://localhost:11434/v1");
            let model = profile
                .model
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .ok_or_else(|| {
                    "Model name is required for OpenAI-compatible providers.".to_string()
                })?;
            call_openai_compatible(client, base, api_key, model, request).await
        }
        AiProviderKind::AnthropicApi => {
            let key = api_key.filter(|k| !k.trim().is_empty()).ok_or_else(|| {
                "Anthropic API key is not configured. Add it in Settings -> AI.".to_string()
            })?;
            let base = profile
                .base_url
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("https://api.anthropic.com");
            let model = profile
                .model
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("claude-sonnet-4-5");
            call_anthropic(client, base, key, model, request).await
        }
        AiProviderKind::GeminiApi => {
            let key = api_key.filter(|k| !k.trim().is_empty()).ok_or_else(|| {
                "Gemini API key is not configured. Add it in Settings -> AI.".to_string()
            })?;
            let base = profile
                .base_url
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("https://generativelanguage.googleapis.com/v1beta");
            let model = profile
                .model
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("gemini-2.5-flash");
            call_gemini(client, base, key, model, request).await
        }
        _ => Err("Provider kind is not an HTTP API provider".into()),
    }
}

async fn call_openai_compatible(
    client: &reqwest::Client,
    base_url: &str,
    api_key: Option<&str>,
    model: &str,
    request: &AiGenerateRequest,
) -> Result<(String, String, Option<String>), String> {
    let endpoint = format!("{}/chat/completions", base_url.trim_end_matches('/'));
    let mut messages = Vec::new();
    if !request.system_prompt.trim().is_empty() {
        messages.push(json!({ "role": "system", "content": request.system_prompt }));
    }
    messages.push(json!({ "role": "user", "content": request.user_prompt }));

    let mut body = json!({
        "model": model,
        "messages": messages,
    });
    if let Some(temp) = request.temperature {
        body["temperature"] = json!(temp);
    }
    if let Some(max_tokens) = request.max_tokens {
        body["max_tokens"] = json!(max_tokens);
    }
    if request.expect_json {
        body["response_format"] = json!({ "type": "json_object" });
    }

    let mut req = client.post(&endpoint).json(&body);
    if let Some(key) = api_key.filter(|k| !k.trim().is_empty()) {
        req = req.bearer_auth(key);
    }

    let resp = req
        .send()
        .await
        .map_err(|e| format!("HTTP request to {endpoint} failed: {e}"))?;
    let status = resp.status();
    let raw = resp
        .text()
        .await
        .map_err(|e| format!("Failed reading HTTP response body: {e}"))?;

    if !status.is_success() {
        return Err(format!(
            "Provider returned HTTP {}: {}",
            status.as_u16(),
            extract_error_message(&raw)
        ));
    }

    let json: Value = serde_json::from_str(&raw)
        .map_err(|e| format!("Invalid JSON response from provider: {e}"))?;
    let text = json
        .pointer("/choices/0/message/content")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "Provider response did not contain choices[0].message.content".to_string())?
        .to_string();
    let resolved_model = json
        .get("model")
        .and_then(Value::as_str)
        .map(ToOwned::to_owned)
        .or_else(|| Some(model.to_string()));

    Ok((text, raw, resolved_model))
}

async fn call_anthropic(
    client: &reqwest::Client,
    base_url: &str,
    api_key: &str,
    model: &str,
    request: &AiGenerateRequest,
) -> Result<(String, String, Option<String>), String> {
    let endpoint = format!("{}/v1/messages", base_url.trim_end_matches('/'));
    let mut body = json!({
        "model": model,
        "max_tokens": request.max_tokens.unwrap_or(4096),
        "messages": [
            { "role": "user", "content": request.user_prompt }
        ]
    });
    if !request.system_prompt.trim().is_empty() {
        body["system"] = json!(request.system_prompt);
    }
    if let Some(temp) = request.temperature {
        body["temperature"] = json!(temp);
    }

    let resp = client
        .post(&endpoint)
        .header("x-api-key", api_key)
        .header("anthropic-version", "2023-06-01")
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("HTTP request to {endpoint} failed: {e}"))?;

    let status = resp.status();
    let raw = resp
        .text()
        .await
        .map_err(|e| format!("Failed reading Anthropic response body: {e}"))?;

    if !status.is_success() {
        return Err(format!(
            "Anthropic returned HTTP {}: {}",
            status.as_u16(),
            extract_error_message(&raw)
        ));
    }

    let json: Value = serde_json::from_str(&raw)
        .map_err(|e| format!("Invalid JSON response from Anthropic: {e}"))?;
    let text = json
        .get("content")
        .and_then(Value::as_array)
        .map(|blocks| {
            blocks
                .iter()
                .filter_map(|b| b.get("text").and_then(Value::as_str))
                .collect::<Vec<_>>()
                .join("\n")
        })
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "Anthropic response did not contain text content".to_string())?;
    let resolved_model = json
        .get("model")
        .and_then(Value::as_str)
        .map(ToOwned::to_owned)
        .or_else(|| Some(model.to_string()));

    Ok((text, raw, resolved_model))
}

async fn call_gemini(
    client: &reqwest::Client,
    base_url: &str,
    api_key: &str,
    model: &str,
    request: &AiGenerateRequest,
) -> Result<(String, String, Option<String>), String> {
    let endpoint = format!(
        "{}/models/{}:generateContent",
        base_url.trim_end_matches('/'),
        model
    );
    let mut gen_config = json!({});
    if let Some(temp) = request.temperature {
        gen_config["temperature"] = json!(temp);
    }
    if let Some(max_tokens) = request.max_tokens {
        gen_config["maxOutputTokens"] = json!(max_tokens);
    }
    if request.expect_json {
        gen_config["responseMimeType"] = json!("application/json");
    }

    let mut body = json!({
        "contents": [
            {
                "role": "user",
                "parts": [{ "text": request.user_prompt }]
            }
        ],
        "generationConfig": gen_config
    });
    if !request.system_prompt.trim().is_empty() {
        body["systemInstruction"] = json!({
            "parts": [{ "text": request.system_prompt }]
        });
    }

    let resp = client
        .post(&endpoint)
        .header("x-goog-api-key", api_key)
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("HTTP request to Gemini API failed: {e}"))?;

    let status = resp.status();
    let raw = resp
        .text()
        .await
        .map_err(|e| format!("Failed reading Gemini response body: {e}"))?;

    if !status.is_success() {
        return Err(format!(
            "Gemini API returned HTTP {}: {}",
            status.as_u16(),
            extract_error_message(&raw)
        ));
    }

    let json: Value = serde_json::from_str(&raw)
        .map_err(|e| format!("Invalid JSON response from Gemini: {e}"))?;
    let text = json
        .pointer("/candidates/0/content/parts")
        .and_then(Value::as_array)
        .map(|parts| {
            parts
                .iter()
                .filter_map(|p| p.get("text").and_then(Value::as_str))
                .collect::<Vec<_>>()
                .join("\n")
        })
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "Gemini response did not contain candidate text".to_string())?;

    Ok((text, raw, Some(model.to_string())))
}

fn extract_error_message(raw: &str) -> String {
    if let Ok(json) = serde_json::from_str::<Value>(raw) {
        if let Some(msg) = json
            .pointer("/error/message")
            .and_then(Value::as_str)
            .or_else(|| json.get("message").and_then(Value::as_str))
        {
            return msg.chars().take(300).collect();
        }
    }
    raw.trim().chars().take(300).collect()
}

async fn wait_for_cancel(rx: &mut watch::Receiver<bool>) {
    if *rx.borrow() {
        return;
    }
    while rx.changed().await.is_ok() {
        if *rx.borrow() {
            return;
        }
    }
    std::future::pending::<()>().await;
}
