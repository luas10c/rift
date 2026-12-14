import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'

import {
  patchAppConfig,
  type AiConfig,
  type AiProviderKind,
  type AiProviderProfile
} from '#/bridge/config'

export type DetectedCliTool = {
  kind: AiProviderKind
  binary: string
  resolvedPath: string | null
  version: string | null
  available: boolean
}

export type AiGenerateRequest = {
  systemPrompt: string
  userPrompt: string
  expectJson?: boolean
  temperature?: number
  maxTokens?: number
}

export type AiGenerateResponse = {
  requestId: string
  text: string
  rawOutput: string | null
  model: string | null
  durationMs: number
}

export type AiTestResult = {
  ok: boolean
  message: string
  durationMs: number
  resolvedModel: string | null
}

export type AiStreamEvent = {
  requestId: string
  kind: 'status' | 'chunk' | 'done' | 'error'
  text: string
}

export const AI_PROVIDER_LABELS: Record<AiProviderKind, string> = {
  'codex-cli': 'OpenAI Codex CLI',
  'claude-cli': 'Claude Code CLI',
  'gemini-cli': 'Gemini CLI',
  'antigravity-cli': 'Antigravity CLI (agy)',
  'custom-cli': 'Custom CLI',
  'openai-api': 'OpenAI API',
  'anthropic-api': 'Anthropic API',
  'gemini-api': 'Google Gemini API',
  'openai-compatible-api': 'OpenAI-Compatible (Ollama / OpenRouter)'
}

export function isCliProviderKind(kind: AiProviderKind): boolean {
  return (
    kind === 'codex-cli'
    || kind === 'claude-cli'
    || kind === 'gemini-cli'
    || kind === 'antigravity-cli'
    || kind === 'custom-cli'
  )
}

export function sanitizeProviderProfileForToml(profile: AiProviderProfile): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: profile.id.trim(),
    name: profile.name.trim(),
    kind: profile.kind,
    extraArgs: (profile.extraArgs ?? []).filter((a) => a.length > 0),
    hasApiKey: Boolean(profile.hasApiKey)
  }
  if (profile.model?.trim()) out.model = profile.model.trim()
  if (profile.binaryPath?.trim()) out.binaryPath = profile.binaryPath.trim()
  if (profile.baseUrl?.trim()) out.baseUrl = profile.baseUrl.trim()
  return out
}

export async function saveAiProviders(
  providers: AiProviderProfile[],
  activeProviderId?: string | null
): Promise<void> {
  const patches: Array<{ key: string, value: unknown }> = [
    {
      key: 'ai.providers',
      value: providers.map(sanitizeProviderProfileForToml)
    }
  ]
  if (activeProviderId !== undefined) {
    patches.push({
      key: 'ai.activeProviderId',
      value: activeProviderId ?? ''
    })
  }
  await patchAppConfig(patches)
}

export function isAiChatAvailable(ai?: AiConfig): boolean {
  return (ai?.enabled ?? true) && (ai?.providers?.length ?? 0) > 0
}

export function resolveActiveAiProvider(ai?: AiConfig): AiProviderProfile | null {
  const providers = ai?.providers ?? []
  if (providers.length === 0) return null
  if (ai?.activeProviderId) {
    const found = providers.find((p) => p.id === ai.activeProviderId)
    if (found) return found
  }
  return providers[0] ?? null
}

export async function detectAiClis(): Promise<DetectedCliTool[]> {
  return invoke<DetectedCliTool[]>('ai_detect_clis')
}

export async function setAiApiKey(providerId: string, apiKey: string): Promise<void> {
  await invoke('ai_set_api_key', { providerId, apiKey })
}

export async function deleteAiApiKey(providerId: string): Promise<void> {
  await invoke('ai_delete_api_key', { providerId })
}

export async function testAiProvider(profile: AiProviderProfile): Promise<AiTestResult> {
  return invoke<AiTestResult>('ai_test_provider', { profile })
}

export async function generateWithAi(
  requestId: string,
  profile: AiProviderProfile,
  request: AiGenerateRequest
): Promise<AiGenerateResponse> {
  return invoke<AiGenerateResponse>('ai_generate', {
    requestId,
    profile,
    request
  })
}

export async function cancelAiRequest(requestId: string): Promise<boolean> {
  return invoke<boolean>('ai_cancel', { requestId })
}

export async function subscribeAiStream(
  handler: (event: AiStreamEvent) => void
): Promise<UnlistenFn> {
  return listen<AiStreamEvent>('ai://stream', (event) => {
    handler(event.payload)
  })
}
