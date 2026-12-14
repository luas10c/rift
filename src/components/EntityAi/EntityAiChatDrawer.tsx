import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { ReactComponent as ArrowUpIcon } from '#/assets/arrow-up.svg'
import { ReactComponent as CheckIcon } from '#/assets/check.svg'
import { ReactComponent as CloseIcon } from '#/assets/x.svg'
import { ReactComponent as SparklesIcon } from '#/assets/sparkles.svg'
import { ReactComponent as TrashIcon } from '#/assets/trash.svg'
import {
  buildEntityChatPrompts,
  isSqlRelationalEntity,
  loadRelationalContextSnapshot,
  parseAndSanitizeEntityReply,
  searchEntityRecordsForAi,
  type AiChatMessage,
  type AiEntityType,
  type AiSearchHit
} from '#/ai/entity-ai-adapter'
import {
  AI_PROVIDER_LABELS,
  cancelAiRequest,
  generateWithAi,
  resolveActiveAiProvider,
  subscribeAiStream
} from '#/bridge/ai'
import { useAppConfig } from '#/bridge/config'
import { Button } from '#/components/Button'
import * as Checkbox from '#/components/Checkbox'
import { CopyButton } from '#/components/CopyButton'
import { Drawer } from '#/components/Drawer'
import { ItemIcon } from '#/components/ItemIcon'
import { ItemTooltip } from '#/components/ItemTooltip'
import { Scrollable } from '#/components/Scrollable'
import { SelectField } from '#/components/SelectField'
import { SettingsNotice, StatusPill } from '#/components/SettingsPrimitives'
import { Spinner } from '#/components/Spinner'
import { toast } from '#/components/Toaster'
import { iconBuildForEngine, type EngineId } from '#/engines'
import { executeSqlWithFeedback } from '#/utils/execute-sql'
import { qualityColorFromValue } from '#/utils/item-quality'
import { parseWowColorName } from '#/utils/wow-color'

export type EntityAiChatDrawerProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  entityType: AiEntityType
  hasRecord: boolean
  entityTitle?: string
  entityId?: string
  engine: EngineId
  currentForm?: Record<string, string>
  contextNote?: string
  onApplyPatch?: (patch: Record<string, string>) => void
  onSelectRecord?: (id: number) => Promise<void> | void
  onSelectHit?: (hit: AiSearchHit) => Promise<void> | void
  onSqlExecuted?: () => Promise<void> | void
  renderPreview?: (beforeForm: Record<string, string>, afterForm: Record<string, string>) => ReactNode
}

const EMPTY_RECORD: Record<string, string> = {}

export function EntityAiChatDrawer({
  open,
  onOpenChange,
  entityType,
  hasRecord,
  entityTitle,
  entityId,
  engine,
  currentForm = EMPTY_RECORD,
  contextNote,
  onApplyPatch,
  onSelectRecord,
  onSelectHit,
  onSqlExecuted,
  renderPreview
}: EntityAiChatDrawerProps) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const config = useAppConfig()
  const aiConfig = config.ai
  const providers = useMemo(() => aiConfig?.providers ?? [], [aiConfig?.providers])
  const defaultProvider = resolveActiveAiProvider(aiConfig)

  const [selectedProviderId, setSelectedProviderId] = useState<string>('')
  const [messages, setMessages] = useState<AiChatMessage[]>([])
  const [selectedByMessage, setSelectedByMessage] = useState<Record<string, Set<string>>>({})
  const [input, setInput] = useState('')
  const [generating, setGenerating] = useState(false)
  const [executingSqlMsgId, setExecutingSqlMsgId] = useState<string | null>(null)
  const [statusText, setStatusText] = useState<string | null>(null)
  const requestIdRef = useRef<string | null>(null)
  const bottomRef = useRef<HTMLDivElement | null>(null)

  const handleOpenSearchHit = async (hit: AiSearchHit | number) => {
    try {
      if (typeof hit === 'number') {
        await onSelectRecord?.(hit)
      } else if (onSelectHit) {
        await onSelectHit(hit)
      } else {
        await onSelectRecord?.(hit.id)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    }
  }

  const handleExecuteMessageSql = async (message: AiChatMessage) => {
    if (!message.sql || message.sql.length === 0) return
    setExecutingSqlMsgId(message.id)
    try {
      const ok = await executeSqlWithFeedback(
        message.sql,
        `AI SQL (${entityType})`,
        `ai-chat-${entityType}`
      )
      if (ok) {
        setMessages((prev) => prev.map((m) => (m.id === message.id ? { ...m, sqlExecuted: true } : m)))
        await onSqlExecuted?.()
      }
    } finally {
      setExecutingSqlMsgId(null)
    }
  }

  useEffect(() => {
    let disposed = false
    let unlisten: (() => void) | undefined
    void subscribeAiStream((event) => {
      if (disposed || event.requestId !== requestIdRef.current) return
      if (event.kind === 'status') {
        setStatusText(event.text)
      }
    }).then((fn) => {
      if (disposed) {
        fn()
      } else {
        unlisten = fn
      }
    })
    return () => {
      disposed = true
      unlisten?.()
    }
  }, [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, generating])

  const activeProvider = useMemo(
    () => (selectedProviderId ? providers.find((p) => p.id === selectedProviderId) : undefined) ?? defaultProvider,
    [providers, selectedProviderId, defaultProvider]
  )

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim()
    if (!text || generating) return
    if (!activeProvider) {
      toast.error(t('aiChat.noProvider'))
      return
    }

    const userMsg: AiChatMessage = {
      id: `u-${Date.now().toString(36)}`,
      role: 'user',
      content: text
    }

    const nextHistory = [...messages, userMsg]
    setMessages(nextHistory)
    if (!overrideText) setInput('')

    const reqId = `chat-${entityType}-${Date.now().toString(36)}`
    requestIdRef.current = reqId
    setGenerating(true)
    setStatusText(t('aiChat.thinking'))

    try {
      const snapshot = hasRecord && isSqlRelationalEntity(entityType)
        ? await loadRelationalContextSnapshot({
            entityType,
            engine,
            entityId,
            contextNote
          })
        : null
      const enrichedContextNote = [contextNote, snapshot].filter(Boolean).join('\n\n') || undefined

      const prompts = buildEntityChatPrompts({
        entityType,
        engine,
        hasRecord,
        currentForm,
        contextNote: enrichedContextNote,
        history: messages.filter((m) => !m.error).map((m) => ({ role: m.role, content: m.content })),
        userMessage: text,
        language: i18n.language
      })

      const response = await generateWithAi(reqId, activeProvider, {
        systemPrompt: prompts.systemPrompt,
        userPrompt: prompts.userPrompt,
        expectJson: true,
        temperature: 0.25,
        maxTokens: 2048
      })

      const parsed = parseAndSanitizeEntityReply({
        rawText: response.text,
        entityType,
        engine,
        currentForm
      })

      let searchHits: AiSearchHit[] | undefined
      let loadedId: number | undefined

      if (parsed.action?.type === 'load') {
        loadedId = parsed.action.id
        await handleOpenSearchHit(parsed.action.id)
      } else if (parsed.action?.type === 'search') {
        setStatusText(t('aiChat.searchingDb'))
        searchHits = await searchEntityRecordsForAi(entityType, engine, {
          query: parsed.action.query,
          filters: parsed.action.filters
        })
        if (searchHits.length === 1) {
          loadedId = searchHits[0].id
          await handleOpenSearchHit(searchHits[0])
        }
      }

      const assistantId = `a-${Date.now().toString(36)}`
      const assistantMsg: AiChatMessage = {
        id: assistantId,
        role: 'assistant',
        content: parsed.reply,
        patch: parsed.patch,
        diff: hasRecord ? parsed.diff : [],
        sql: parsed.sql,
        warnings: parsed.warnings,
        searchHits,
        loadedId,
        model: response.model ?? activeProvider.name,
        durationMs: response.durationMs
      }

      setMessages((prev) => [...prev, assistantMsg])
      if (hasRecord && parsed.diff.length > 0) {
        setSelectedByMessage((prev) => ({
          ...prev,
          [assistantId]: new Set(parsed.diff.map((d) => d.key))
        }))
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now().toString(36)}`,
          role: 'assistant',
          content: msg,
          error: true
        }
      ])
    } finally {
      setGenerating(false)
      setStatusText(null)
      requestIdRef.current = null
    }
  }

  const handleCancel = async () => {
    const reqId = requestIdRef.current
    if (reqId) {
      await cancelAiRequest(reqId).catch(() => {})
    }
  }

  const toggleField = (messageId: string, key: string) => {
    setSelectedByMessage((prev) => {
      const nextSet = new Set(prev[messageId] ?? [])
      if (nextSet.has(key)) nextSet.delete(key)
      else nextSet.add(key)
      return { ...prev, [messageId]: nextSet }
    })
  }

  const handleApplyMessagePatch = (message: AiChatMessage) => {
    if (!message.diff || message.diff.length === 0) return
    const selected = selectedByMessage[message.id] ?? new Set<string>()
    const patch: Record<string, string> = {}
    for (const row of message.diff) {
      if (selected.has(row.key)) {
        patch[row.key] = row.after
      }
    }
    const count = Object.keys(patch).length
    if (count === 0) return
    onApplyPatch?.(patch)
    setMessages((prev) => prev.map((m) => (m.id === message.id ? { ...m, applied: true } : m)))
    toast.success(t('aiChat.appliedChanges', { count }))
  }

  const handleClearChat = () => {
    setMessages([])
    setSelectedByMessage({})
  }

  const suggestions = [
    t(`aiChat.suggestions.${entityType}.0`),
    t(`aiChat.suggestions.${entityType}.1`),
    t(`aiChat.suggestions.${entityType}.2`)
  ].filter(Boolean)

  return (
    <Drawer.Root
      direction="right"
      open={open}
      onOpenChange={onOpenChange}
      handleOnly
      defaultWidth={672}
      minWidth={360}
      storageKey="rift:ai-chat-drawer-width"
    >
      <Drawer.Portal>
        <Drawer.Overlay />
        <Drawer.Content>
          <Drawer.Handle aria-label={t('aiChat.title')} />

          <Drawer.Header className="border-primary-dark/30">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-(--input-border-color) bg-(--input-background) text-accent">
                <SparklesIcon className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <Drawer.Title className="text-[15px] text-(--color-workbench-foreground)">
                  {t('aiChat.title')}
                </Drawer.Title>
                <Drawer.Description className="truncate text-[12.5px]">
                  {hasRecord && entityTitle
                    ? `${t(`aiChat.entityLabels.${entityType}`)} · ${entityId ? `#${entityId} ` : ''}${entityTitle}`
                    : `${t(`aiChat.entityLabels.${entityType}`)} · ${t('aiChat.noRecordSelected')}`}
                </Drawer.Description>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearChat}
                  aria-label={t('aiChat.clearChat')}
                  title={t('aiChat.clearChat')}
                  className="flex size-8 items-center justify-center rounded-md border border-transparent text-text-muted transition-colors hover:border-(--input-border-color) hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground)"
                >
                  <TrashIcon className="size-3.5" aria-hidden="true" />
                </button>
              )}
              <Drawer.Close asChild>
                <button
                  type="button"
                  aria-label={t('common.close')}
                  className="flex size-8 items-center justify-center rounded-md border border-transparent text-text-muted transition-colors hover:border-(--input-border-color) hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground) focus-visible:ring-2 focus-visible:ring-(--focus-ring-color) focus-visible:outline-none"
                >
                  <CloseIcon className="size-4" aria-hidden="true" />
                </button>
              </Drawer.Close>
            </div>
          </Drawer.Header>

          <Drawer.Body asChild className="overflow-visible">
            <Scrollable aria-label={t('aiChat.title')}>
              <div className="flex flex-col gap-4 pb-2">
                {messages.length === 0
                  ? (
                      <div className="flex flex-col items-center gap-4 py-8 text-center">
                        <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-card text-accent">
                          <SparklesIcon className="size-5" aria-hidden="true" />
                        </span>
                        <div className="max-w-md space-y-1">
                          <p className="text-body font-medium text-(--color-workbench-foreground)">
                            {t('aiChat.emptyTitle')}
                          </p>
                          <p className="text-xs leading-relaxed text-text-muted">
                            {t('aiChat.emptyDescription')}
                          </p>
                        </div>
                        <div className="flex max-w-lg flex-wrap justify-center gap-2 pt-1">
                          {suggestions.map((suggestion) => (
                            <button
                              key={suggestion}
                              type="button"
                              disabled={!activeProvider || generating}
                              onClick={() => void handleSend(suggestion)}
                              className="cursor-pointer rounded-lg border border-line bg-card px-3 py-1.5 text-left text-xs text-fg-secondary transition-colors hover:border-accent/50 hover:text-(--color-workbench-foreground) disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {suggestion}
                            </button>
                          ))}
                        </div>
                      </div>
                    )
                  : messages.map((msg) => {
                      if (msg.role === 'user') {
                        return (
                          <div key={msg.id} className="flex justify-end">
                            <div className="max-w-[85%] rounded-2xl rounded-br-sm border border-accent/30 bg-accent/12 px-3.5 py-2.5 text-body whitespace-pre-wrap text-(--color-workbench-foreground)">
                              {msg.content}
                            </div>
                          </div>
                        )
                      }

                      const selectedSet = selectedByMessage[msg.id] ?? new Set<string>()
                      const selectedPatch: Record<string, string> = {}
                      for (const row of msg.diff ?? []) {
                        if (selectedSet.has(row.key)) selectedPatch[row.key] = row.after
                      }
                      const selectedCount = Object.keys(selectedPatch).length
                      const afterForm = { ...currentForm, ...selectedPatch }

                      return (
                        <div key={msg.id} className="flex flex-col gap-2.5">
                          <div
                            className={`rounded-2xl rounded-bl-sm border px-4 py-3 text-body ${
                              msg.error
                                ? 'border-red-500/40 bg-red-500/10 text-red-300'
                                : 'border-line bg-card text-(--color-workbench-foreground)'
                            }`}
                          >
                            <div className="mb-1.5 flex items-center justify-between gap-2 text-caption text-text-muted">
                              <span className="inline-flex items-center gap-1.5 font-medium text-accent">
                                <SparklesIcon className="size-3" aria-hidden="true" />
                                <span>{msg.model ?? t('aiChat.assistantName')}</span>
                              </span>
                              {msg.durationMs
                                ? (
                                    <span className="tabular-nums">
                                      {(msg.durationMs / 1000).toFixed(1)}
                                      s
                                    </span>
                                  )
                                : null}
                            </div>

                            <p className="leading-relaxed whitespace-pre-wrap">{msg.content}</p>

                            {msg.warnings && msg.warnings.length > 0 && (
                              <ul className="mt-2.5 list-disc space-y-1 pl-4 text-xs text-amber-300">
                                {msg.warnings.map((w) => <li key={w}>{w}</li>)}
                              </ul>
                            )}

                            {msg.loadedId && (
                              <div className="mt-2.5">
                                <StatusPill tone="success" icon={<CheckIcon className="size-3" />}>
                                  {t('aiChat.openedRecord', { id: msg.loadedId })}
                                </StatusPill>
                              </div>
                            )}

                            {msg.searchHits && (
                              <div className="mt-3 flex flex-col gap-1.5">
                                {msg.searchHits.length === 0
                                  ? (
                                      <p className="text-xs text-text-muted">{t('aiChat.noSearchResults')}</p>
                                    )
                                  : (
                                      <>
                                        <span className="text-caption font-medium text-text-muted">
                                          {t('aiChat.searchResultsLabel', { count: msg.searchHits.length })}
                                        </span>
                                        <div className="flex flex-col gap-1.5">
                                          {msg.searchHits.map((hit) => {
                                            if (entityType === 'item') {
                                              const qualityColor = qualityColorFromValue(hit.quality ?? '1')
                                              const parsedName = parseWowColorName(hit.title || '(Unnamed)')
                                              const nameColor = parsedName.color ?? qualityColor
                                              return (
                                                <ItemTooltip key={hit.id} entry={hit.id} className="block w-full">
                                                  <button
                                                    type="button"
                                                    onClick={() => void handleOpenSearchHit(hit.id)}
                                                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg border border-line bg-surface px-2.5 py-2 text-left text-xs transition-colors hover:border-accent/50 hover:bg-surface-elevated"
                                                  >
                                                    <ItemIcon
                                                      displayId={hit.displayId}
                                                      build={iconBuildForEngine(engine)}
                                                      size={30}
                                                      alt={parsedName.text}
                                                      className="size-7.5 shrink-0 rounded-md border-2 bg-(--input-background) object-cover"
                                                      style={{ borderColor: qualityColor }}
                                                    />
                                                    <div className="min-w-0 flex-1">
                                                      <div
                                                        className="truncate text-body font-medium"
                                                        style={{ color: nameColor }}
                                                      >
                                                        {parsedName.text}
                                                      </div>
                                                      {hit.itemLevel !== null && hit.itemLevel !== undefined && hit.itemLevel > 0 && (
                                                        <div className="text-caption text-text-muted tabular-nums">
                                                          {`iLvl ${hit.itemLevel}${hit.requiredLevel ? ` · Req ${hit.requiredLevel}` : ''}`}
                                                        </div>
                                                      )}
                                                    </div>
                                                    <span className="shrink-0 font-mono text-caption text-text-muted tabular-nums">
                                                      {`#${hit.id}`}
                                                    </span>
                                                  </button>
                                                </ItemTooltip>
                                              )
                                            }
                                            return (
                                              <button
                                                key={`${hit.id}-${hit.title}`}
                                                type="button"
                                                onClick={() => void handleOpenSearchHit(hit)}
                                                className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-left text-xs transition-colors hover:border-accent/50 hover:bg-surface-elevated"
                                              >
                                                <div className="min-w-0 flex-1">
                                                  <div className="truncate font-medium text-(--color-workbench-foreground)">
                                                    {hit.title || '(Unnamed)'}
                                                  </div>
                                                  {hit.subtitle && (
                                                    <div className="truncate text-caption text-text-muted">
                                                      {hit.subtitle}
                                                    </div>
                                                  )}
                                                </div>
                                                <span className="shrink-0 font-mono text-text-muted">
                                                  {`#${hit.id}`}
                                                </span>
                                              </button>
                                            )
                                          })}
                                        </div>
                                      </>
                                    )}
                              </div>
                            )}

                            {msg.sql && msg.sql.length > 0 && (
                              <div className="mt-3.5 overflow-hidden rounded-lg border border-line bg-surface">
                                <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
                                  <span className="text-xs font-medium text-(--color-workbench-foreground)">
                                    {t('aiChat.proposedSql', { count: msg.sql.length })}
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    {msg.sqlExecuted && (
                                      <StatusPill tone="success" icon={<CheckIcon className="size-3" />}>
                                        {t('aiChat.executedBadge')}
                                      </StatusPill>
                                    )}
                                    <CopyButton
                                      variant="secondary"
                                      size="sm"
                                      value={msg.sql.join('\n')}
                                      copiedLabel={t('common.copied')}
                                      copiedIcon={<CheckIcon className="size-3.5 text-success" aria-hidden="true" />}
                                    >
                                      {t('aiChat.copySql')}
                                    </CopyButton>
                                    <Button
                                      type="button"
                                      variant="primary"
                                      size="sm"
                                      disabled={executingSqlMsgId === msg.id}
                                      onClick={() => void handleExecuteMessageSql(msg)}
                                    >
                                      {executingSqlMsgId === msg.id ? <Spinner className="size-3.5" /> : null}
                                      <span>{t('aiChat.executeSql')}</span>
                                    </Button>
                                  </div>
                                </div>
                                <Scrollable orientation="both" maxHeight={224}>
                                  <pre className="p-3 font-mono text-xs leading-relaxed text-(--color-code-foreground)">
                                    {msg.sql.join('\n')}
                                  </pre>
                                </Scrollable>
                              </div>
                            )}

                            {msg.diff && msg.diff.length > 0 && (
                              <div className="mt-3.5 flex flex-col gap-3">
                                {renderPreview && (
                                  <div>{renderPreview(currentForm, afterForm)}</div>
                                )}

                                <div className="overflow-hidden rounded-lg border border-line bg-surface">
                                  <div className="flex items-center justify-between border-b border-line px-3 py-2">
                                    <span className="text-xs font-medium text-(--color-workbench-foreground)">
                                      {t('aiChat.fieldChanges', { count: msg.diff.length })}
                                    </span>
                                    <div className="flex items-center gap-2">
                                      {msg.applied && (
                                        <StatusPill tone="success" icon={<CheckIcon className="size-3" />}>
                                          {t('aiChat.appliedBadge')}
                                        </StatusPill>
                                      )}
                                      <Button
                                        type="button"
                                        variant="primary"
                                        size="sm"
                                        disabled={selectedCount === 0}
                                        onClick={() => handleApplyMessagePatch(msg)}
                                      >
                                        {t('aiChat.applySelected', { count: selectedCount })}
                                      </Button>
                                    </div>
                                  </div>
                                  <div className="divide-y divide-line">
                                    {msg.diff.map((row) => {
                                      const checked = selectedSet.has(row.key)
                                      return (
                                        <label
                                          key={row.key}
                                          className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-xs hover:bg-surface-elevated/50"
                                        >
                                          <Checkbox.Root
                                            checked={checked}
                                            onCheckedChange={() => toggleField(msg.id, row.key)}
                                            aria-label={row.key}
                                          />
                                          <span className="w-32 shrink-0 truncate font-mono text-text-muted">{row.key}</span>
                                          <span className="min-w-0 flex-1 truncate font-mono text-red-400/85 line-through">
                                            {row.before || '∅'}
                                          </span>
                                          <span className="text-text-muted">→</span>
                                          <span className="min-w-0 flex-1 truncate font-mono text-success">
                                            {row.after || '∅'}
                                          </span>
                                        </label>
                                      )
                                    })}
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })}

                {generating && (
                  <div className="flex items-center gap-2.5 rounded-2xl rounded-bl-sm border border-line bg-card px-4 py-3 text-xs text-text-muted">
                    <Spinner className="size-3.5" />
                    <span>{statusText ?? t('aiChat.thinking')}</span>
                  </div>
                )}

                <div ref={bottomRef} />
              </div>
            </Scrollable>
          </Drawer.Body>

          <Drawer.Footer className="flex-col items-stretch gap-2 border-primary-dark/30">
            {providers.length === 0 && (
              <SettingsNotice tone="warning">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>{t('aiChat.configureProviderHint')}</span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      onOpenChange(false)
                      void navigate({ to: '/settings' })
                    }}
                  >
                    {t('aiChat.openSettings')}
                  </Button>
                </div>
              </SettingsNotice>
            )}

            <div className="flex w-full flex-col overflow-hidden rounded-field border border-(--input-border-color) bg-(--input-background) text-(--input-foreground) transition-colors focus-within:border-transparent focus-within:ring-2 focus-within:ring-primary">
              <textarea
                rows={2}
                value={input}
                disabled={generating || !activeProvider}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    void handleSend()
                  }
                }}
                placeholder={t('aiChat.inputPlaceholder')}
                className="max-h-36 min-h-12 w-full resize-none appearance-none border-0 bg-transparent px-3 pt-2.5 pb-1.5 text-body leading-relaxed text-inherit outline-none placeholder:text-(--input-placeholder) focus:ring-0 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              />

              <div className="flex items-center justify-between gap-2 px-2 pb-2">
                <div className="flex min-w-0 flex-1 items-center">
                  {providers.length > 0 && (
                    <SelectField
                      value={activeProvider?.id ?? ''}
                      size="sm"
                      side="top"
                      disabled={generating}
                      rootClassName="w-auto max-w-full"
                      className="h-7 gap-1.5 border-transparent bg-transparent px-2 text-xs text-text-muted shadow-none hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground) focus:border-transparent"
                      aria-label={t('aiChat.providerLabel')}
                      options={providers.map((p) => ({
                        value: p.id,
                        label: `${p.name} (${AI_PROVIDER_LABELS[p.kind]}${p.model ? ` · ${p.model}` : ''})`
                      }))}
                      onValueChange={(value) => setSelectedProviderId(value)}
                    />
                  )}
                </div>

                {generating
                  ? (
                      <button
                        type="button"
                        onClick={() => void handleCancel()}
                        aria-label={t('common.cancel')}
                        title={t('common.cancel')}
                        className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md border border-line bg-card text-text-muted transition-colors hover:border-red-500/50 hover:text-red-400"
                      >
                        <CloseIcon className="size-3.5" aria-hidden="true" />
                      </button>
                    )
                  : (
                      <button
                        type="button"
                        disabled={!activeProvider || !input.trim()}
                        onClick={() => void handleSend()}
                        aria-label={t('aiChat.send')}
                        title={t('aiChat.send')}
                        className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md bg-accent text-accent-on transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <ArrowUpIcon className="size-3.5" aria-hidden="true" />
                      </button>
                    )}
              </div>
            </div>

            <p className="text-caption text-text-muted">{t('aiChat.inputHint')}</p>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  )
}
