import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as CheckIcon } from '#/assets/check.svg'
import { ReactComponent as PlusIcon } from '#/assets/plus.svg'
import { ReactComponent as SparklesIcon } from '#/assets/sparkles.svg'
import { ReactComponent as TrashIcon } from '#/assets/trash.svg'
import {
  AI_PROVIDER_LABELS,
  deleteAiApiKey,
  detectAiClis,
  isCliProviderKind,
  resolveActiveAiProvider,
  saveAiProviders,
  setAiApiKey,
  testAiProvider,
  type AiTestResult,
  type DetectedCliTool
} from '#/bridge/ai'
import {
  patchAppConfig,
  useAppConfig,
  type AiProviderKind,
  type AiProviderProfile
} from '#/bridge/config'
import { Button } from '#/components/Button'
import * as Dialog from '#/components/Dialog'
import { RefreshButton } from '#/components/RefreshButton'
import { SelectField } from '#/components/SelectField'
import {
  SegmentedControl,
  SettingsNotice,
  SettingsRow,
  StatusPill
} from '#/components/SettingsPrimitives'
import { Spinner } from '#/components/Spinner'
import * as Switch from '#/components/Switch'
import { TextField } from '#/components/TextField'
import { toast } from '#/components/Toaster'

const PROVIDER_KIND_OPTIONS: ReadonlyArray<{ value: AiProviderKind, label: string }> = [
  { value: 'codex-cli', label: AI_PROVIDER_LABELS['codex-cli'] },
  { value: 'claude-cli', label: AI_PROVIDER_LABELS['claude-cli'] },
  { value: 'gemini-cli', label: AI_PROVIDER_LABELS['gemini-cli'] },
  { value: 'antigravity-cli', label: AI_PROVIDER_LABELS['antigravity-cli'] },
  { value: 'custom-cli', label: AI_PROVIDER_LABELS['custom-cli'] },
  { value: 'openai-api', label: AI_PROVIDER_LABELS['openai-api'] },
  { value: 'anthropic-api', label: AI_PROVIDER_LABELS['anthropic-api'] },
  { value: 'gemini-api', label: AI_PROVIDER_LABELS['gemini-api'] },
  { value: 'openai-compatible-api', label: AI_PROVIDER_LABELS['openai-compatible-api'] }
]

const TIMEOUT_OPTIONS = [60, 120, 240] as const

const DEFAULT_MODEL_PLACEHOLDER: Record<AiProviderKind, string> = {
  'codex-cli': 'o4-mini (optional)',
  'claude-cli': 'claude-sonnet-4-5 (optional)',
  'gemini-cli': 'gemini-2.5-pro (optional)',
  'antigravity-cli': 'default (optional)',
  'custom-cli': 'optional',
  'openai-api': 'gpt-4.1-mini',
  'anthropic-api': 'claude-sonnet-4-5',
  'gemini-api': 'gemini-2.5-flash',
  'openai-compatible-api': 'llama3.1 / deepseek-chat / ...'
}

const DEFAULT_BASE_URL_PLACEHOLDER: Partial<Record<AiProviderKind, string>> = {
  'openai-api': 'https://api.openai.com/v1',
  'anthropic-api': 'https://api.anthropic.com',
  'gemini-api': 'https://generativelanguage.googleapis.com/v1beta',
  'openai-compatible-api': 'http://localhost:11434/v1'
}

type ProviderFormState = {
  id: string
  name: string
  kind: AiProviderKind
  model: string
  binaryPath: string
  extraArgsText: string
  baseUrl: string
  apiKey: string
  hasApiKey: boolean
}

function emptyProviderForm(kind: AiProviderKind = 'codex-cli'): ProviderFormState {
  return {
    id: `ai-${Date.now().toString(36)}`,
    name: AI_PROVIDER_LABELS[kind],
    kind,
    model: '',
    binaryPath: '',
    extraArgsText: '',
    baseUrl: '',
    apiKey: '',
    hasApiKey: false
  }
}

function profileToForm(profile: AiProviderProfile): ProviderFormState {
  return {
    id: profile.id,
    name: profile.name,
    kind: profile.kind,
    model: profile.model ?? '',
    binaryPath: profile.binaryPath ?? '',
    extraArgsText: (profile.extraArgs ?? []).join(' '),
    baseUrl: profile.baseUrl ?? '',
    apiKey: '',
    hasApiKey: Boolean(profile.hasApiKey)
  }
}

export function AiSettings() {
  const { t } = useTranslation()
  const config = useAppConfig()
  const aiConfig = config.ai
  const enabled = aiConfig?.enabled ?? true
  const timeoutSeconds = aiConfig?.timeoutSeconds ?? 120
  const providers = aiConfig?.providers ?? []
  const activeProvider = resolveActiveAiProvider(aiConfig)

  const [detectedClis, setDetectedClis] = useState<DetectedCliTool[]>([])
  const [scanning, setScanning] = useState(false)
  const [testingId, setTestingId] = useState<string | null>(null)
  const [testResults, setTestResults] = useState<Record<string, AiTestResult>>({})

  const [editorOpen, setEditorOpen] = useState(false)
  const [editingExisting, setEditingExisting] = useState(false)
  const [form, setForm] = useState<ProviderFormState>(() => emptyProviderForm())
  const [saving, setSaving] = useState(false)

  const scanClis = useCallback(async () => {
    setScanning(true)
    try {
      const found = await detectAiClis()
      setDetectedClis(Array.isArray(found) ? found : [])
    } catch {
      setDetectedClis([])
    } finally {
      setScanning(false)
    }
  }, [])

  useEffect(() => {
    void scanClis()
  }, [scanClis])

  const handleToggleEnabled = async (next: boolean) => {
    await patchAppConfig([{ key: 'ai.enabled', value: next }])
  }

  const handleTimeoutChange = async (seconds: number) => {
    await patchAppConfig([{ key: 'ai.timeoutSeconds', value: seconds }])
  }

  const handleQuickAddCli = async (tool: DetectedCliTool) => {
    const existing = providers.find((p) => p.kind === tool.kind)
    if (existing) {
      await saveAiProviders(providers, existing.id)
      toast.success(t('settings.ai.activatedProvider', { name: existing.name }))
      return
    }
    const newProfile: AiProviderProfile = {
      id: `${tool.kind}-${Date.now().toString(36)}`,
      name: AI_PROVIDER_LABELS[tool.kind],
      kind: tool.kind,
      binaryPath: tool.resolvedPath ?? undefined,
      extraArgs: [],
      hasApiKey: false
    }
    const nextProviders = [...providers, newProfile]
    await saveAiProviders(nextProviders, activeProvider?.id ?? newProfile.id)
    toast.success(t('settings.ai.addedProvider', { name: newProfile.name }))
  }

  const handleSetActive = async (id: string) => {
    await saveAiProviders(providers, id)
  }

  const handleRemoveProvider = async (profile: AiProviderProfile) => {
    if (!isCliProviderKind(profile.kind) && profile.hasApiKey) {
      try {
        await deleteAiApiKey(profile.id)
      } catch {
        /* ignore keyring cleanup failures */
      }
    }
    const nextProviders = providers.filter((p) => p.id !== profile.id)
    const nextActive = activeProvider?.id === profile.id
      ? (nextProviders[0]?.id ?? null)
      : (activeProvider?.id ?? null)
    await saveAiProviders(nextProviders, nextActive)
    toast.success(t('settings.ai.removedProvider', { name: profile.name }))
  }

  const handleTestProvider = async (profile: AiProviderProfile) => {
    setTestingId(profile.id)
    try {
      const result = await testAiProvider(profile)
      setTestResults((prev) => ({ ...prev, [profile.id]: result }))
      if (result.ok) {
        toast.success(`${profile.name}: ${result.message}`)
      } else {
        toast.error(t('settings.ai.testFailedToast', { name: profile.name }))
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      setTestResults((prev) => ({
        ...prev,
        [profile.id]: { ok: false, message, durationMs: 0, resolvedModel: null }
      }))
      toast.error(t('settings.ai.testFailedToast', { name: profile.name }))
    } finally {
      setTestingId(null)
    }
  }

  const openAddDialog = () => {
    setEditingExisting(false)
    setForm(emptyProviderForm('codex-cli'))
    setEditorOpen(true)
  }

  const openEditDialog = (profile: AiProviderProfile) => {
    setEditingExisting(true)
    setForm(profileToForm(profile))
    setEditorOpen(true)
  }

  const handleSaveForm = async () => {
    const trimmedName = form.name.trim()
    if (!trimmedName) {
      toast.error(t('settings.ai.validation.nameRequired'))
      return
    }
    if (form.kind === 'custom-cli' && !form.binaryPath.trim()) {
      toast.error(t('settings.ai.validation.binaryRequired'))
      return
    }
    if (form.kind === 'openai-compatible-api' && !form.model.trim()) {
      toast.error(t('settings.ai.validation.modelRequired'))
      return
    }

    setSaving(true)
    try {
      const cli = isCliProviderKind(form.kind)
      let hasApiKey = form.hasApiKey
      if (!cli && form.apiKey.trim()) {
        await setAiApiKey(form.id, form.apiKey.trim())
        hasApiKey = true
      }

      const extraArgs = form.extraArgsText
        .trim()
        .split(/\s+/)
        .filter((part) => part.length > 0)

      const nextProfile: AiProviderProfile = {
        id: form.id,
        name: trimmedName,
        kind: form.kind,
        model: form.model.trim() || undefined,
        binaryPath: cli ? (form.binaryPath.trim() || undefined) : undefined,
        extraArgs: cli ? extraArgs : [],
        baseUrl: !cli ? (form.baseUrl.trim() || undefined) : undefined,
        hasApiKey: cli ? false : hasApiKey
      }

      const nextProviders = editingExisting
        ? providers.map((p) => (p.id === nextProfile.id ? nextProfile : p))
        : [...providers, nextProfile]

      const nextActive = activeProvider?.id ?? nextProfile.id
      await saveAiProviders(nextProviders, nextActive)
      setEditorOpen(false)
      toast.success(t('settings.ai.savedProvider', { name: nextProfile.name }))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }

  const isCliForm = isCliProviderKind(form.kind)

  return (
    <div className="divide-y divide-line">
      <SettingsRow
        title={t('settings.ai.enable.title')}
        description={t('settings.ai.enable.description')}
      >
        <Switch.Root
          checked={enabled}
          onCheckedChange={(checked) => void handleToggleEnabled(checked)}
          aria-label={t('settings.ai.enable.title')}
        >
          <Switch.Thumb />
        </Switch.Root>
      </SettingsRow>

      <SettingsRow
        title={t('settings.ai.timeout.title')}
        description={t('settings.ai.timeout.description')}
        disabled={!enabled}
      >
        <SegmentedControl
          value={TIMEOUT_OPTIONS.includes(timeoutSeconds as 60 | 120 | 240) ? timeoutSeconds : 120}
          options={TIMEOUT_OPTIONS.map((sec) => ({ value: sec, label: `${sec}s` }))}
          onValueChange={(value) => void handleTimeoutChange(value)}
          name="ai-timeout-seconds"
          legend={t('settings.ai.timeout.title')}
          disabled={!enabled}
        />
      </SettingsRow>

      <div className="flex flex-col gap-3 px-5 py-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-body font-medium text-(--color-workbench-foreground)">
              {t('settings.ai.detectedClis.title')}
            </p>
            <p className="mt-0.5 text-xs text-text-muted">
              {t('settings.ai.detectedClis.description')}
            </p>
          </div>
          <RefreshButton
            refreshing={scanning}
            onRefresh={scanClis}
            aria-label={t('common.refresh')}
            title={t('common.refresh')}
            className="h-8 border border-line bg-card px-2.5 text-xs font-medium text-fg-secondary hover:bg-surface-elevated hover:text-fg"
          >
            <span>{t('common.refresh')}</span>
          </RefreshButton>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {detectedClis.map((tool) => {
            const configured = providers.some((p) => p.kind === tool.kind)
            return (
              <div
                key={tool.kind}
                className="flex items-center justify-between gap-2 rounded-lg border border-line bg-(--input-background)/40 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-xs font-medium text-(--color-workbench-foreground)">
                      {AI_PROVIDER_LABELS[tool.kind]}
                    </span>
                    <StatusPill tone={tool.available ? 'success' : 'muted'}>
                      {tool.available ? t('settings.ai.detectedClis.found') : t('settings.ai.detectedClis.notFound')}
                    </StatusPill>
                  </div>
                  <p className="mt-0.5 truncate font-mono text-caption text-text-muted">
                    {tool.version ?? tool.resolvedPath ?? tool.binary}
                  </p>
                </div>
                {tool.available && (
                  <Button
                    type="button"
                    variant={configured ? 'ghost' : 'secondary'}
                    size="sm"
                    disabled={!enabled}
                    onClick={() => void handleQuickAddCli(tool)}
                  >
                    {configured ? t('settings.ai.detectedClis.configured') : t('common.add')}
                  </Button>
                )}
              </div>
            )
          })}
        </div>
      </div>

      <div className="flex flex-col gap-3 px-5 py-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-body font-medium text-(--color-workbench-foreground)">
              {t('settings.ai.providers.title')}
            </p>
            <p className="mt-0.5 text-xs text-text-muted">
              {t('settings.ai.providers.description')}
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={!enabled}
            onClick={openAddDialog}
          >
            <PlusIcon className="size-3.5" aria-hidden="true" />
            <span>{t('settings.ai.providers.add')}</span>
          </Button>
        </div>

        {providers.length === 0
          ? (
              <SettingsNotice tone="info">
                {t('settings.ai.providers.empty')}
              </SettingsNotice>
            )
          : (
              <div className="flex flex-col gap-2">
                {providers.map((profile) => {
                  const isActive = activeProvider?.id === profile.id
                  const testResult = testResults[profile.id]
                  const isTesting = testingId === profile.id
                  return (
                    <div
                      key={profile.id}
                      className="flex flex-col gap-2 rounded-lg border border-line bg-(--input-background)/40 p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <SparklesIcon className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
                          <span className="truncate text-body font-medium text-(--color-workbench-foreground)">
                            {profile.name}
                          </span>
                          <StatusPill tone="muted">
                            {AI_PROVIDER_LABELS[profile.kind]}
                          </StatusPill>
                          {testResult && !testResult.ok
                            ? (
                                <StatusPill tone="danger">
                                  {t('settings.ai.providers.testFailed')}
                                </StatusPill>
                              )
                            : isActive
                              ? (
                                  <StatusPill tone="accent" icon={<CheckIcon className="size-3" />}>
                                    {t('common.active')}
                                  </StatusPill>
                                )
                              : null}
                        </div>
                        <p className="mt-1 truncate font-mono text-caption text-text-muted">
                          {[
                            profile.model ? `model: ${profile.model}` : null,
                            profile.binaryPath ? `bin: ${profile.binaryPath}` : null,
                            profile.baseUrl ? `url: ${profile.baseUrl}` : null,
                            !isCliProviderKind(profile.kind)
                              ? (profile.hasApiKey ? t('settings.ai.providers.apiKeyStored') : t('settings.ai.providers.noApiKey'))
                              : null
                          ]
                            .filter(Boolean)
                            .join(' · ') || t('settings.ai.providers.defaultConfig')}
                        </p>
                        {testResult && (
                          <p className={`mt-1 text-xs ${testResult.ok ? 'text-success' : 'text-red-400'}`}>
                            {testResult.message}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {!isActive && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={!enabled}
                            onClick={() => void handleSetActive(profile.id)}
                          >
                            {t('settings.ai.providers.setActive')}
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={!enabled || isTesting}
                          onClick={() => void handleTestProvider(profile)}
                        >
                          {isTesting ? <Spinner className="size-3.5" /> : null}
                          <span>{isTesting ? t('common.testing') : t('common.test')}</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={!enabled}
                          onClick={() => openEditDialog(profile)}
                        >
                          {t('common.edit')}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={!enabled}
                          aria-label={t('settings.ai.providers.remove')}
                          onClick={() => void handleRemoveProvider(profile)}
                        >
                          <TrashIcon className="size-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
      </div>

      <Dialog.Root open={editorOpen} onOpenChange={setEditorOpen}>
        <Dialog.Content className="max-w-lg p-5">
          <div className="mb-3 flex flex-col gap-1">
            <Dialog.Title>
              {editingExisting ? t('settings.ai.dialog.editTitle') : t('settings.ai.dialog.addTitle')}
            </Dialog.Title>
            <Dialog.Description>
              {t('settings.ai.dialog.description')}
            </Dialog.Description>
          </div>

          <div className="flex flex-col gap-3 py-2">
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-text-muted">{t('settings.ai.dialog.kind')}</span>
              <SelectField
                value={form.kind}
                size="sm"
                matchTriggerWidth
                options={[...PROVIDER_KIND_OPTIONS]}
                aria-label={t('settings.ai.dialog.kind')}
                onValueChange={(val) => {
                  const kind = val as AiProviderKind
                  setForm((prev) => ({
                    ...prev,
                    kind,
                    name: editingExisting ? prev.name : AI_PROVIDER_LABELS[kind]
                  }))
                }}
              />
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-text-muted">{t('settings.ai.dialog.name')}</span>
              <TextField
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                placeholder={AI_PROVIDER_LABELS[form.kind]}
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-text-muted">{t('settings.ai.dialog.model')}</span>
              <TextField
                value={form.model}
                onChange={(e) => setForm((prev) => ({ ...prev, model: e.target.value }))}
                placeholder={DEFAULT_MODEL_PLACEHOLDER[form.kind]}
              />
            </label>

            {isCliForm
              ? (
                  <>
                    <label className="flex flex-col gap-1">
                      <span className="text-xs font-medium text-text-muted">
                        {t('settings.ai.dialog.binaryPath')}
                      </span>
                      <TextField
                        value={form.binaryPath}
                        onChange={(e) => setForm((prev) => ({ ...prev, binaryPath: e.target.value }))}
                        placeholder={form.kind === 'custom-cli' ? '/usr/local/bin/my-ai-cli' : t('settings.ai.dialog.autoDetectedPath')}
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-xs font-medium text-text-muted">
                        {t('settings.ai.dialog.extraArgs')}
                      </span>
                      <TextField
                        value={form.extraArgsText}
                        onChange={(e) => setForm((prev) => ({ ...prev, extraArgsText: e.target.value }))}
                        placeholder={form.kind === 'custom-cli' ? '--prompt {{prompt}}' : '--flag value'}
                      />
                    </label>
                  </>
                )
              : (
                  <>
                    <label className="flex flex-col gap-1">
                      <span className="text-xs font-medium text-text-muted">
                        {t('settings.ai.dialog.baseUrl')}
                      </span>
                      <TextField
                        value={form.baseUrl}
                        onChange={(e) => setForm((prev) => ({ ...prev, baseUrl: e.target.value }))}
                        placeholder={DEFAULT_BASE_URL_PLACEHOLDER[form.kind] ?? ''}
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-xs font-medium text-text-muted">
                        {t('settings.ai.dialog.apiKey')}
                      </span>
                      <TextField
                        type="password"
                        value={form.apiKey}
                        onChange={(e) => setForm((prev) => ({ ...prev, apiKey: e.target.value }))}
                        placeholder={form.hasApiKey ? t('settings.ai.dialog.apiKeyKeepPlaceholder') : 'sk-...'}
                      />
                    </label>
                  </>
                )}
          </div>

          <div className="mt-4 flex items-center justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setEditorOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="button" variant="primary" disabled={saving} onClick={() => void handleSaveForm()}>
              {saving ? <Spinner className="size-3.5" /> : null}
              <span>{t('common.save')}</span>
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Root>
    </div>
  )
}
