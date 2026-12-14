use std::process::Stdio;
use std::time::{Duration, Instant};

use tokio::io::AsyncWriteExt;
use tokio::process::Command;
use tokio::sync::watch;

use crate::config::{AiProviderKind, AiProviderProfile};

use super::detect::{default_binary_for_kind, resolve_binary};
use super::types::{AiGenerateRequest, AiGenerateResponse};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CliInvocation {
    pub binary: String,
    pub args: Vec<String>,
    pub stdin_payload: Option<String>,
}

fn combine_prompts(system_prompt: &str, user_prompt: &str) -> String {
    let sys = system_prompt.trim();
    let usr = user_prompt.trim();
    if sys.is_empty() {
        usr.to_string()
    } else {
        format!("{sys}\n\n---\n\n{usr}")
    }
}

pub fn build_cli_invocation(
    profile: &AiProviderProfile,
    request: &AiGenerateRequest,
) -> Result<CliInvocation, String> {
    let raw_binary = profile
        .binary_path
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .or_else(|| default_binary_for_kind(&profile.kind))
        .ok_or_else(|| "Custom CLI provider requires a binary path".to_string())?;

    let model = profile
        .model
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());

    let combined = combine_prompts(&request.system_prompt, &request.user_prompt);
    let mut args: Vec<String> = Vec::new();
    let mut stdin_payload: Option<String> = Some(combined.clone());

    match profile.kind {
        AiProviderKind::CodexCli => {
            args.push("exec".into());
            if let Some(m) = model {
                args.push("--model".into());
                args.push(m.into());
            }
            args.extend(profile.extra_args.iter().cloned());
            args.push("-".into());
        }
        AiProviderKind::ClaudeCli => {
            args.push("-p".into());
            args.push("--output-format".into());
            args.push("text".into());
            args.push("--no-session-persistence".into());
            if let Some(m) = model {
                args.push("--model".into());
                args.push(m.into());
            }
            let sys = request.system_prompt.trim();
            if !sys.is_empty() {
                args.push("--system-prompt".into());
                args.push(sys.into());
                stdin_payload = Some(request.user_prompt.trim().to_string());
            }
            args.extend(profile.extra_args.iter().cloned());
        }
        AiProviderKind::GeminiCli => {
            if let Some(m) = model {
                args.push("--model".into());
                args.push(m.into());
            }
            args.push("-p".into());
            args.push(String::new());
            args.extend(profile.extra_args.iter().cloned());
        }
        AiProviderKind::AntigravityCli => {
            args.push("--output-format".into());
            args.push("text".into());
            args.push("--disable-slash-commands".into());
            if let Some(m) = model {
                args.push("--model".into());
                args.push(m.into());
            }
            args.extend(profile.extra_args.iter().cloned());
            args.push(format!("--print={combined}"));
            stdin_payload = None;
        }
        AiProviderKind::CustomCli => {
            let mut substituted = false;
            for arg in &profile.extra_args {
                if arg.contains("{{prompt}}") {
                    args.push(arg.replace("{{prompt}}", &combined));
                    substituted = true;
                } else {
                    args.push(arg.clone());
                }
            }
            if substituted {
                stdin_payload = None;
            }
        }
        _ => {
            return Err("Provider kind is not a CLI provider".into());
        }
    }

    Ok(CliInvocation {
        binary: raw_binary.to_string(),
        args,
        stdin_payload,
    })
}

pub async fn run_cli(
    request_id: &str,
    profile: &AiProviderProfile,
    request: &AiGenerateRequest,
    timeout: Duration,
    mut cancel_rx: watch::Receiver<bool>,
) -> Result<AiGenerateResponse, String> {
    let invocation = build_cli_invocation(profile, request)?;
    let resolved = resolve_binary(&invocation.binary).ok_or_else(|| {
        format!(
            "CLI binary '{}' was not found in PATH. Install it or set a custom binary path in Settings -> AI.",
            invocation.binary
        )
    })?;

    let started = Instant::now();
    let mut cmd = Command::new(&resolved);
    cmd.args(&invocation.args)
        .stdin(if invocation.stdin_payload.is_some() {
            Stdio::piped()
        } else {
            Stdio::null()
        })
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);

    #[cfg(windows)]
    {
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Failed to start CLI '{}': {e}", resolved.display()))?;

    if let Some(payload) = invocation.stdin_payload {
        if let Some(mut stdin) = child.stdin.take() {
            stdin
                .write_all(payload.as_bytes())
                .await
                .map_err(|e| format!("Failed to send prompt to CLI stdin: {e}"))?;
            let _ = stdin.shutdown().await;
        }
    }

    let output_future = child.wait_with_output();
    let output = tokio::select! {
        res = tokio::time::timeout(timeout, output_future) => {
            match res {
                Ok(Ok(out)) => out,
                Ok(Err(e)) => return Err(format!("CLI process error: {e}")),
                Err(_) => return Err(format!("AI request timed out after {}s", timeout.as_secs())),
            }
        }
        _ = wait_for_cancel(&mut cancel_rx) => {
            return Err("AI request cancelled".into());
        }
    };

    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();

    if !output.status.success() {
        let detail = if !stderr.is_empty() {
            stderr
        } else if !stdout.is_empty() {
            stdout
        } else {
            format!("exit code {:?}", output.status.code())
        };
        return Err(format!("CLI '{}' failed: {detail}", invocation.binary));
    }

    if stdout.is_empty() {
        return Err(format!(
            "CLI '{}' returned an empty response{}",
            invocation.binary,
            if stderr.is_empty() {
                String::new()
            } else {
                format!(" (stderr: {stderr})")
            }
        ));
    }

    Ok(AiGenerateResponse {
        request_id: request_id.to_string(),
        text: stdout.clone(),
        raw_output: Some(stdout),
        model: profile.model.clone(),
        duration_ms: started.elapsed().as_millis() as u64,
    })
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

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_request() -> AiGenerateRequest {
        AiGenerateRequest {
            system_prompt: "You are a WoW DB expert.".into(),
            user_prompt: "Make this sword epic.".into(),
            expect_json: true,
            temperature: Some(0.2),
            max_tokens: Some(2048),
        }
    }

    #[test]
    fn builds_codex_cli_invocation() {
        let profile = AiProviderProfile {
            id: "codex".into(),
            name: "Codex".into(),
            kind: AiProviderKind::CodexCli,
            model: Some("o4-mini".into()),
            ..Default::default()
        };
        let inv = build_cli_invocation(&profile, &sample_request()).unwrap();
        assert_eq!(inv.binary, "codex");
        assert_eq!(inv.args, vec!["exec", "--model", "o4-mini", "-"]);
        assert!(inv.stdin_payload.unwrap().contains("Make this sword epic."));
    }

    #[test]
    fn builds_claude_cli_invocation_with_system_prompt() {
        let profile = AiProviderProfile {
            id: "claude".into(),
            name: "Claude".into(),
            kind: AiProviderKind::ClaudeCli,
            model: Some("claude-sonnet-4-5".into()),
            ..Default::default()
        };
        let inv = build_cli_invocation(&profile, &sample_request()).unwrap();
        assert_eq!(inv.binary, "claude");
        assert!(inv.args.contains(&"--system-prompt".to_string()));
        assert!(inv.args.contains(&"claude-sonnet-4-5".to_string()));
        assert_eq!(inv.stdin_payload.as_deref(), Some("Make this sword epic."));
    }

    #[test]
    fn builds_antigravity_cli_invocation_safely() {
        let profile = AiProviderProfile {
            id: "agy".into(),
            name: "Antigravity".into(),
            kind: AiProviderKind::AntigravityCli,
            model: Some("gemini-pro".into()),
            extra_args: vec!["--effort".into(), "low".into()],
            ..Default::default()
        };
        let req = AiGenerateRequest {
            system_prompt: String::new(),
            user_prompt: r#"-start with dash, spaces and "quotes" & 'single'"#.into(),
            expect_json: false,
            temperature: None,
            max_tokens: None,
        };
        let inv = build_cli_invocation(&profile, &req).unwrap();
        assert_eq!(inv.binary, "agy");
        assert!(inv.stdin_payload.is_none());
        // All flags precede --print=<prompt>, and --print is never bare before another flag
        assert_eq!(
            inv.args[..inv.args.len() - 1],
            vec![
                "--output-format",
                "text",
                "--disable-slash-commands",
                "--model",
                "gemini-pro",
                "--effort",
                "low"
            ]
        );
        let last = inv.args.last().unwrap();
        assert!(last.starts_with("--print="));
        assert_eq!(
            last,
            r#"--print=-start with dash, spaces and "quotes" & 'single'"#
        );
        assert!(!inv.args.iter().any(|a| a == "--print"));
    }

    #[test]
    fn builds_custom_cli_with_prompt_placeholder() {
        let profile = AiProviderProfile {
            id: "custom".into(),
            name: "My CLI".into(),
            kind: AiProviderKind::CustomCli,
            binary_path: Some("/usr/local/bin/my-llm".into()),
            extra_args: vec!["--ask".into(), "{{prompt}}".into()],
            ..Default::default()
        };
        let inv = build_cli_invocation(&profile, &sample_request()).unwrap();
        assert_eq!(inv.binary, "/usr/local/bin/my-llm");
        assert_eq!(inv.args[0], "--ask");
        assert!(inv.args[1].contains("Make this sword epic."));
        assert!(inv.stdin_payload.is_none());
    }
}
