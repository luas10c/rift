import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useStore } from '@tanstack/react-form'
import { useDebouncedValue } from '@tanstack/react-pacer'
import { useNavigate } from '@tanstack/react-router'
import { open as openFileDialog } from '@tauri-apps/plugin-dialog'
import { useTranslation } from 'react-i18next'

import { ReactComponent as WifiSvg } from '#/assets/play.svg'
import { AlertDialog } from '#/components/AlertDialog'
import { Button } from '#/components/Button'
import { ReactComponent as CloseIcon } from '#/assets/x.svg'
import { ReactComponent as ErrorIcon } from '#/assets/warning-circle.svg'
import { Spinner } from '#/components/Spinner'
import { ReactComponent as PlayIcon } from '#/assets/play.svg'
import { ReactComponent as PlusIcon } from '#/assets/plus.svg'
import { ReactComponent as ServerIcon } from '#/assets/server.svg'
import { Scrollable } from '#/components/Scrollable'
import { ConnectionSummary } from '#/components/ConnectionSummary'
import { toast } from '#/components/Toaster'
import { UnsavedChangesAlert } from '#/components/UnsavedChangesAlert'
import {
  cancelConnection,
  connectSaved,
  deleteConnection,
  listConnections,
  parseConnectionsImport,
  pickConnectionsImportContents,
  saveConnection,
  saveConnectionsExportToFile,
  testConnectionDetails,
  type ConnectionErrorDetails
} from '#/bridge/connection'
import { isTauriRuntime } from '#/bridge/updater'
import { patchAppConfig, useAppConfig } from '#/bridge/config'
import { normalizeEngine, type EngineId } from '#/engines'
import { useEngines } from '#/engines/use-engines'
import { useNavigationBlocker } from '#/hooks/use-navigation-blocker'
import {
  clearConnectionError,
  connectionErrorCategoryForMessage,
  connectionErrorCategoryKey,
  setActiveConnection,
  useActiveConnection,
  useConnectionStore
} from '#/state/connection'
import type { SavedConnection } from '#/bridge/connection'
import { cn } from '#/utils/cn'

import {
  DEFAULT_CONNECTION_VALUES,
  extractFieldErrorMessage,
  normalizeHexColor,
  savedConnectionToForm,
  toConnectionConfig,
  toSavePayload,
  type ConnectionFormValues
} from './Connections/connection-schema'
import {
  ConnectionSidebar,
  type ConnectionFilterTab,
  type ConnectionSortKey
} from './Connections/ConnectionSidebar'
import {
  ConnectionFormSections,
  useConnectionForm,
  type FilePathField
} from './Connections/ConnectionFormSections'

const FIELD_ELEMENT_IDS: Partial<Record<keyof ConnectionFormValues, string>> = {
  database: 'conn-database',
  engine: 'conn-engine',
  name: 'conn-name',
  color: 'conn-color-picker',
  host: 'conn-host',
  port: 'conn-port',
  username: 'conn-username',
  password: 'conn-password',
  sshHost: 'ssh-host',
  sshPort: 'ssh-port',
  sshUsername: 'ssh-user',
  sshAuthType: 'ssh-auth-mode',
  sshPrivateKeyPath: 'ssh-private-key',
  sshPassword: 'ssh-auth-password',
  sslCaCert: 'ssl-ca-cert',
  sslClientCert: 'ssl-client-cert',
  sslClientKey: 'ssl-client-key'
}

const MOD_KEY = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform) ? '⌘' : 'Ctrl'

function ShortcutBadge({ keys, invert = false }: { keys: string[], invert?: boolean }) {
  return (
    <kbd
      aria-hidden="true"
      className={cn(
        'ml-1 hidden items-center gap-0.5 rounded px-1.5 py-0.5 font-mono text-micro font-medium sm:inline-flex',
        invert
          ? 'bg-black/25 text-current opacity-85'
          : 'border border-primary-dark/50 bg-primary-dark/30 text-text-muted'
      )}
    >
      {keys.join('+')}
    </kbd>
  )
}

export function NewConnectionScreen() {
  const { engines } = useEngines()
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const activeConnection = useActiveConnection()
  const connectionStore = useConnectionStore()
  const appConfig = useAppConfig()

  const initialFilterTab = (['all', 'ssh', 'ssl', 'direct'].includes(appConfig.connections?.launcherFilterTab ?? '')
    ? appConfig.connections?.launcherFilterTab
    : 'all') as ConnectionFilterTab
  const initialSortKey = (['name', 'host', 'engine'].includes(appConfig.connections?.launcherSortKey ?? '')
    ? appConfig.connections?.launcherSortKey
    : 'name') as ConnectionSortKey
  const lastUsedConnectionId = appConfig.connections?.lastConnectionId?.trim() || null

  const [connections, setConnections] = useState<SavedConnection[]>([])
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState(false)
  const [searchInput, setSearchInput] = useState('')
  const [searchQuery] = useDebouncedValue(searchInput, { wait: 250 })
  const [filterTab, setFilterTab] = useState<ConnectionFilterTab>(initialFilterTab)
  const [sortKey, setSortKey] = useState<ConnectionSortKey>(initialSortKey)
  const [selectedConnectionName, setSelectedConnectionName] = useState<string | null>(null)
  const [errorBannerMessages, setErrorBannerMessages] = useState<string[]>([])
  const [connectError, setConnectError] = useState<ConnectionErrorDetails | null>(null)
  const [testingConnection, setTestingConnection] = useState(false)
  const [savingConnection, setSavingConnection] = useState(false)
  const [localConnecting, setLocalConnecting] = useState(false)
  const [connectingTargetName, setConnectingTargetName] = useState<string | null>(null)
  const [connectionToDelete, setConnectionToDelete] = useState<string | null>(null)
  const [pendingOverwrite, setPendingOverwrite] = useState<{
    values: ConnectionFormValues
    connectAfterSave: boolean
  } | null>(null)
  const initialSelectionAppliedRef = useRef(false)

  const connecting = localConnecting || connectionStore.status === 'connecting'
  const effectiveConnectError = connectError ?? (connectionStore.status === 'error' ? connectionStore.lastError : null)

  const form = useConnectionForm({
    onSubmit: async (value, meta) => {
      await checkOverwriteAndSave(value, meta.connectAfterSave)
    },
    onSubmitInvalid: (allFields) => {
      const entries = Object.entries(allFields) as Array<
        [keyof ConnectionFormValues, { errors: unknown[] }]
      >
      const messages: string[] = []
      let firstInvalidField: keyof ConnectionFormValues | undefined
      for (const [fieldName, fieldErr] of entries) {
        const msg = extractFieldErrorMessage(fieldErr.errors)
        if (msg) {
          if (!firstInvalidField) firstInvalidField = fieldName
          if (messages.length < 3) messages.push(msg)
        }
      }
      setErrorBannerMessages(
        messages.length > 0 ? messages : [t('connections.errorSummary.title', { count: 1 })]
      )
      if (firstInvalidField) {
        const targetId = FIELD_ELEMENT_IDS[firstInvalidField]
        if (targetId) {
          window.setTimeout(() => document.getElementById(targetId)?.focus(), 0)
        }
      }
    }
  })

  const formValues = useStore(form.store, (state) => state.values)
  const isDirty = useStore(form.store, (state) => state.isDirty)
  const { sshEnabled, sslEnabled, sshAuthType } = formValues

  const clearFeedback = () => {
    setErrorBannerMessages([])
    setConnectError(null)
  }

  const applyFormValues = (values: ConnectionFormValues) => {
    form.reset(values)
  }

  const navBlocker = useNavigationBlocker({
    isDirty: isDirty && connectionStore.shellMode === 'launcher' && !localConnecting,
    blockWindowClose: true,
    onConfirmDiscard: () => {
      applyFormValues(DEFAULT_CONNECTION_VALUES)
      clearFeedback()
    }
  })

  const loadConnectionsList = async () => {
    setLoading(true)
    setListError(false)
    try {
      const list = await listConnections()
      setConnections(list)
    } catch {
      setListError(true)
      setConnections([])
    } finally {
      setLoading(false)
    }
  }

  const onInitialLoadConnections = useEffectEvent(loadConnectionsList)
  const onApplyInitialFormValues = useEffectEvent(applyFormValues)

  useEffect(() => {
    void onInitialLoadConnections()
  }, [])

  useEffect(() => {
    if (initialSelectionAppliedRef.current || loading || connections.length === 0) return
    if (isDirty || selectedConnectionName !== null) return
    const target
      = (lastUsedConnectionId && connections.find((c) => c.name === lastUsedConnectionId))
        || connections[0]
    if (target) {
      initialSelectionAppliedRef.current = true
      setSelectedConnectionName(target.name)
      onApplyInitialFormValues(savedConnectionToForm(target))
    }
  }, [connections, isDirty, lastUsedConnectionId, loading, selectedConnectionName])

  const matchesSearch = (conn: SavedConnection, query: string) => {
    if (!query) return true
    return (
      conn.name.toLowerCase().includes(query)
      || conn.host.toLowerCase().includes(query)
      || String(conn.port).includes(query)
      || Boolean(conn.database && conn.database.toLowerCase().includes(query))
      || conn.username.toLowerCase().includes(query)
    )
  }

  let list = connections
  if (filterTab === 'ssh') list = list.filter((c) => Boolean(c.ssh))
  else if (filterTab === 'ssl') list = list.filter((c) => Boolean(c.ssl))
  else if (filterTab === 'direct') list = list.filter((c) => !c.ssh && !c.ssl)

  const q = searchQuery.toLowerCase().trim()
  const filtered = list.filter((c) => matchesSearch(c, q))
  const collator = new Intl.Collator(i18n.language, { sensitivity: 'base' })
  const engineOrder: Record<string, number> = {
    'azerothcore-335a': 0,
    'trinitycore-335a': 1,
    'skyfire-548': 2
  }

  const filteredConnections = [...filtered].sort((a, b) => {
    if (sortKey === 'host') return collator.compare(a.host, b.host)
    if (sortKey === 'engine') return (engineOrder[a.engine ?? ''] ?? 0) - (engineOrder[b.engine ?? ''] ?? 0)
    return collator.compare(a.name, b.name)
  })

  const filterQuery = searchQuery.toLowerCase().trim()
  const filterBase = connections.filter((c) => matchesSearch(c, filterQuery))
  const filterCounts: Record<ConnectionFilterTab, number> = {
    all: filterBase.length,
    ssh: filterBase.filter((c) => Boolean(c.ssh)).length,
    ssl: filterBase.filter((c) => Boolean(c.ssl)).length,
    direct: filterBase.filter((c) => !c.ssh && !c.ssl).length
  }

  const isFiltering = searchInput.trim() !== '' || filterTab !== 'all' || searchQuery.trim() !== ''

  const clearFilters = () => {
    setSearchInput('')
    setFilterTab('all')
  }

  const selectSavedForEdit = (conn: SavedConnection) => {
    setSelectedConnectionName(conn.name)
    applyFormValues(savedConnectionToForm(conn))
    clearFeedback()
  }

  const handleSelectConnection = (conn: SavedConnection) => {
    navBlocker.requestDiscard(() => selectSavedForEdit(conn))
  }

  const handleNewConnection = () => {
    navBlocker.requestDiscard(() => {
      setSelectedConnectionName(null)
      applyFormValues(DEFAULT_CONNECTION_VALUES)
      clearFeedback()
    })
  }

  const handleDuplicate = (conn: SavedConnection) => {
    navBlocker.requestDiscard(() => {
      const copyName = `${conn.name} (${t('connections.duplicate.copySuffix')})`
      setSelectedConnectionName(null)
      applyFormValues({ ...savedConnectionToForm(conn), name: copyName })
      clearFeedback()
      toast(t('connections.duplicate.toast'), {
        description: t('connections.duplicate.description', { name: copyName })
      })
    })
  }

  const setFileField = (field: FilePathField, value: string) => {
    form.setFieldValue(field, value)
    if (form.state.submissionAttempts === 0) {
      void form.validateField(field, 'blur')
    }
  }

  const handleBrowseFile = async (field: FilePathField) => {
    try {
      const picked = await openFileDialog({ multiple: false, directory: false })
      if (picked && typeof picked === 'string') {
        setFileField(field, picked)
      }
    } catch {
      // dialog cancelled or unavailable
    }
  }

  const performSave = async (values: ConnectionFormValues, connectAfterSave: boolean) => {
    const name = values.name.trim()
    if (connectAfterSave) {
      setLocalConnecting(true)
      setConnectingTargetName(name)
      setConnectError(null)
    } else {
      setSavingConnection(true)
    }

    try {
      await saveConnection(toSavePayload(values))
      setErrorBannerMessages([])
      setSelectedConnectionName(name)
      applyFormValues(values)
      await loadConnectionsList()

      if (connectAfterSave) {
        await connectSaved(name)
        await patchAppConfig([{ key: 'connections.lastConnectionId', value: name }]).catch(() => {})
        form.reset(values)
        if (!isTauriRuntime()) {
          setActiveConnection(name, values.engine)
          void navigate({ to: '/', replace: true })
        }
        toast(t('connections.save.connectedToast'), {
          description: t('connections.save.connectedDescription', { name })
        })
      } else {
        toast(t('connections.save.savedToast'), {
          description: t('connections.save.savedDescription', { name })
        })
      }
    } catch (error) {
      const msg = String(error)
      const category = connectionErrorCategoryForMessage(msg)
      if (connectAfterSave && !msg.toLowerCase().includes('cancel')) {
        setConnectError({ category, message: msg })
      }
      toast.error(t(connectAfterSave ? 'connections.save.connectErrorToast' : 'connections.save.saveErrorToast'), {
        description: t(connectionErrorCategoryKey(category), {
          defaultValue: t('connections.errorCategory.unknown')
        })
      })
    } finally {
      if (connectAfterSave) {
        setLocalConnecting(false)
        setConnectingTargetName(null)
      } else {
        setSavingConnection(false)
      }
    }
  }

  const checkOverwriteAndSave = (values: ConnectionFormValues, connectAfterSave: boolean) => {
    const name = values.name.trim()
    const collides = connections.some((c) => c.name === name && c.name !== selectedConnectionName)
    if (collides) {
      setPendingOverwrite({ values, connectAfterSave })
      return
    }
    return performSave(values, connectAfterSave)
  }

  const submitSaveOnly = () => form.handleSubmit({ connectAfterSave: false })
  const submitSaveAndConnect = () => form.handleSubmit({ connectAfterSave: true })

  const handleConfirmOverwrite = async () => {
    const target = pendingOverwrite
    setPendingOverwrite(null)
    if (target) {
      await performSave(target.values, target.connectAfterSave)
    }
  }

  const handleConnectSaved = async (name: string) => {
    setLocalConnecting(true)
    setConnectingTargetName(name)
    setConnectError(null)
    try {
      await connectSaved(name)
      const latest = await listConnections()
      await patchAppConfig([{ key: 'connections.lastConnectionId', value: name }]).catch(() => {})
      form.reset(form.state.values)
      if (!isTauriRuntime()) {
        setActiveConnection(name, latest.find((c) => c.name === name)?.engine ?? null)
        void navigate({ to: '/', replace: true })
      }
      toast(t('connections.save.connectedToast'), {
        description: t('connections.save.connectedDescription', { name })
      })
    } catch (error) {
      const msg = String(error)
      const category = connectionErrorCategoryForMessage(msg)
      if (!msg.toLowerCase().includes('cancel')) {
        setConnectError({ category, message: msg })
      }
      toast.error(t('connections.save.connectErrorToast'), {
        description: t(connectionErrorCategoryKey(category), {
          defaultValue: t('connections.errorCategory.unknown')
        })
      })
    } finally {
      setLocalConnecting(false)
      setConnectingTargetName(null)
    }
  }

  const handleCancelConnecting = async () => {
    setLocalConnecting(false)
    setConnectingTargetName(null)
    await cancelConnection().catch(() => {})
  }

  const handleExport = async () => {
    try {
      const saved = await saveConnectionsExportToFile()
      if (!saved) return
      toast(t('connections.export.successToast', { count: connections.length }), {
        description: t('connections.export.description')
      })
    } catch (error) {
      toast.error(t('connections.export.errorToast'), {
        description: String(error)
      })
    }
  }

  const handleImport = async () => {
    try {
      const rawContents = await pickConnectionsImportContents()
      if (rawContents === null) return
      const { connections: imported, invalid } = await parseConnectionsImport(rawContents)
      if (imported.length === 0 && invalid > 0) {
        toast.error(t('connections.import.errorToast'), {
          description: t('connections.import.invalidFile')
        })
        return
      }

      const existing = new Set(connections.map((c) => c.name))
      let importedCount = 0
      let skippedCount = 0
      for (const entry of imported) {
        if (existing.has(entry.name)) {
          skippedCount += 1
          continue
        }
        await saveConnection({
          name: entry.name,
          host: entry.host,
          port: entry.port,
          username: entry.username,
          password: '',
          database: entry.database ?? null,
          color: entry.color ?? null,
          engine: normalizeEngine(entry.engine),
          ssh: entry.ssh
            ? {
                host: entry.ssh.host,
                port: entry.ssh.port,
                username: entry.ssh.username,
                private_key_path: entry.ssh.private_key_path ?? null
              }
            : null,
          ssl: entry.ssl
            ? {
                ca_cert: entry.ssl.ca_cert ?? null,
                client_cert: entry.ssl.client_cert ?? null,
                client_key: entry.ssl.client_key ?? null,
                accept_invalid_certs: entry.ssl.accept_invalid_certs ?? false
              }
            : null
        })
        existing.add(entry.name)
        importedCount += 1
      }
      await loadConnectionsList()
      toast(t('connections.import.successToast', { imported: importedCount }), {
        description:
          skippedCount > 0 || invalid > 0
            ? t('connections.import.partialDescription', { skipped: skippedCount, invalid })
            : undefined
      })
    } catch (error) {
      toast.error(t('connections.import.errorToast'), {
        description: String(error)
      })
    }
  }

  const anyModalOpen = navBlocker.open || connectionToDelete !== null || pendingOverwrite !== null

  const onWindowKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || anyModalOpen) return
    if (event.key === 's' || event.key === 'S') {
      event.preventDefault()
      void submitSaveOnly()
    } else if (event.key === 'n' || event.key === 'N') {
      event.preventDefault()
      handleNewConnection()
    } else if (event.key === 'Enter') {
      event.preventDefault()
      void submitSaveAndConnect()
    }
  })

  useEffect(() => {
    window.addEventListener('keydown', onWindowKeyDown)
    return () => window.removeEventListener('keydown', onWindowKeyDown)
  }, [])

  const handleTestConnection = async () => {
    const values = form.state.values
    if (!values.host.trim()) {
      toast.error(t('connections.test.hostRequiredToast'), {
        description: t('connections.test.hostRequiredDescription')
      })
      return
    }

    setTestingConnection(true)
    try {
      const result = await testConnectionDetails(toConnectionConfig(values))
      const detectedEngine = typeof result.detected_engine === 'string' ? result.detected_engine : null
      const detectedLabel = detectedEngine
        ? (engines.find((e) => e.id === detectedEngine)?.label ?? detectedEngine)
        : null
      const isMismatch = detectedEngine !== null && detectedEngine !== normalizeEngine(values.engine)

      const descriptionParts = [
        t('connections.test.successDescription', {
          host: values.host,
          port: values.port
        }),
        t('connections.test.okStatus', {
          ms: result.latency_ms,
          version: result.server_version
        })
      ]
      if (detectedLabel) {
        descriptionParts.push(
          isMismatch
            ? t('connections.test.engineMismatch', { detected: detectedLabel })
            : t('connections.test.engineDetected', { engine: detectedLabel })
        )
      }

      toast.success(t('connections.test.successToast'), {
        description: descriptionParts.join(' '),
        richColors: true,
        ...(isMismatch
          ? {
              duration: 8000,
              action: {
                label: t('connections.test.useDetectedEngine'),
                onClick: () => form.setFieldValue('engine', normalizeEngine(detectedEngine))
              }
            }
          : {})
      })
    } catch (error) {
      toast.error(t('connections.test.failedToast'), {
        description: String(error),
        richColors: true,
        duration: 8000
      })
    } finally {
      setTestingConnection(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!connectionToDelete) return
    try {
      await deleteConnection(connectionToDelete)
      toast(t('connections.delete.deletedToast'), {
        description: t('connections.delete.deletedDescription', { name: connectionToDelete })
      })
      if (selectedConnectionName === connectionToDelete) {
        setSelectedConnectionName(null)
        applyFormValues(DEFAULT_CONNECTION_VALUES)
        clearFeedback()
      }
      setConnectionToDelete(null)
      await loadConnectionsList()
    } catch (error) {
      toast.error(t('connections.delete.errorToast'), {
        description: String(error)
      })
    }
  }

  const normalizedEngine: EngineId = normalizeEngine(formValues.engine)

  return (
    <div className="flex size-full flex-1 overflow-hidden bg-(--color-workbench-background) text-(--color-workbench-foreground)">
      <ConnectionSidebar
        connections={connections}
        filteredConnections={filteredConnections}
        loading={loading}
        listError={listError}
        connecting={connecting}
        activeConnectionName={activeConnection.name}
        selectedConnectionName={selectedConnectionName}
        lastUsedConnectionName={lastUsedConnectionId}
        engines={engines}
        searchInput={searchInput}
        onSearchInputChange={setSearchInput}
        onSearchClear={() => {
          setSearchInput('')
        }}
        sortKey={sortKey}
        onSortKeyChange={(nextSort) => {
          setSortKey(nextSort)
          void patchAppConfig([{ key: 'connections.launcherSortKey', value: nextSort }]).catch(() => {})
        }}
        filterTab={filterTab}
        onFilterTabChange={(nextTab) => {
          setFilterTab(nextTab)
          void patchAppConfig([{ key: 'connections.launcherFilterTab', value: nextTab }]).catch(() => {})
        }}
        filterCounts={filterCounts}
        isFiltering={isFiltering}
        onClearFilters={clearFilters}
        onRetry={() => void loadConnectionsList()}
        onImport={() => void handleImport()}
        onExport={() => void handleExport()}
        onNewConnection={handleNewConnection}
        onSelectConnection={handleSelectConnection}
        onConnectSaved={(name) => void handleConnectSaved(name)}
        onDuplicate={handleDuplicate}
        onRequestDelete={setConnectionToDelete}
      />

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-primary-dark/30 px-5 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-primary-dark/50 bg-primary-dark/40 text-text-muted">
              <ServerIcon className="size-4" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-[15px] font-semibold text-(--color-workbench-foreground)">
                {selectedConnectionName ?? t('connections.header.newConnection')}
              </h2>
              <p className="mt-0.5 text-[11.5px] text-text-muted">
                {t(selectedConnectionName ? 'connections.header.editingHint' : 'connections.header.newHint')}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span
              className={cn(
                'rounded border px-1.5 py-0.5 text-micro font-semibold tracking-wide uppercase',
                selectedConnectionName
                  ? 'border-sky-500/30 bg-sky-500/15 text-sky-400'
                  : 'border-primary-dark/50 bg-primary-dark/40 text-text-muted'
              )}
            >
              {t(selectedConnectionName ? 'connections.header.editing' : 'connections.header.nova')}
            </span>
            {isDirty && (
              <span className="rounded border border-amber-500/30 bg-amber-500/15 px-1.5 py-0.5 text-micro font-semibold tracking-wide text-amber-400 uppercase">
                {t('connections.header.unsaved')}
              </span>
            )}
            {selectedConnectionName && (
              <Button size="sm" variant="secondary" onClick={handleNewConnection} className="h-7 gap-1.5 px-2.5 text-xs">
                <PlusIcon className="size-3.5" />
                {t('connections.header.newButton')}
              </Button>
            )}
          </div>
        </header>

        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            void submitSaveOnly()
          }}
          className="flex min-h-0 min-w-0 flex-1 flex-col"
        >
          <div className="flex min-h-0 flex-1">
            <Scrollable className="min-w-0 flex-1">
              <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-6 py-8">
                {connecting && (
                  <div
                    role="status"
                    aria-live="polite"
                    data-testid="connecting-banner"
                    className="flex items-center justify-between gap-3 rounded-lg border border-accent/35 bg-accent/10 px-4 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-2.5 text-xs text-(--color-workbench-foreground)">
                      <Spinner className="size-4 shrink-0 animate-spin text-accent" />
                      <span className="truncate font-medium">
                        {connectingTargetName
                          ? t('connections.connectingTo', { name: connectingTargetName })
                          : t('connections.save.connecting')}
                      </span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      data-testid="cancel-connect-button"
                      onClick={() => void handleCancelConnecting()}
                      className="h-7 shrink-0 px-2.5 text-xs"
                    >
                      {t('common.cancel')}
                    </Button>
                  </div>
                )}

                {effectiveConnectError && !connecting && (
                  <div
                    role="alert"
                    data-testid="connection-error-banner"
                    className="flex items-start gap-3 rounded-lg border border-red-500/35 bg-red-500/10 px-4 py-3"
                  >
                    <ErrorIcon className="mt-0.5 size-4 shrink-0 text-red-400" />
                    <div className="min-w-0 flex-1">
                      <p className="text-body font-semibold text-red-300">
                        {t(`connections.errorCategory.${effectiveConnectError.category}`, {
                          defaultValue: t('connections.save.connectErrorToast')
                        })}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={t('common.cancel')}
                      onClick={() => {
                        setConnectError(null)
                        clearConnectionError()
                      }}
                      className="shrink-0 rounded p-1 text-red-300/70 transition-colors hover:bg-red-500/10 hover:text-red-300 focus-visible:ring-2 focus-visible:ring-red-400/50 focus-visible:outline-none"
                    >
                      <CloseIcon className="size-4" />
                    </button>
                  </div>
                )}

                {errorBannerMessages.length > 0 && (
                  <div
                    role="alert"
                    className="flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3"
                  >
                    <ErrorIcon className="mt-0.5 size-4 shrink-0 text-red-400" />
                    <div className="min-w-0 flex-1">
                      <p className="text-body font-semibold text-red-300">
                        {t('connections.errorSummary.title', { count: errorBannerMessages.length })}
                      </p>
                      <ul className="mt-1 list-inside list-disc text-xs text-red-300/90">
                        {errorBannerMessages.map((msg) => (
                          <li key={msg}>{msg}</li>
                        ))}
                      </ul>
                    </div>
                    {/* accessible name provided by aria-label */}
                    <button
                      type="button"
                      aria-label={t('common.cancel')}
                      onClick={() => setErrorBannerMessages([])}
                      className="shrink-0 rounded p-1 text-red-300/70 transition-colors hover:bg-red-500/10 hover:text-red-300 focus-visible:ring-2 focus-visible:ring-red-400/50 focus-visible:outline-none"
                    >
                      <CloseIcon className="size-4" />
                    </button>
                  </div>
                )}

                <ConnectionFormSections
                  form={form}
                  selectedConnectionName={selectedConnectionName}
                  sshEnabled={sshEnabled}
                  sslEnabled={sslEnabled}
                  sshAuthType={sshAuthType}
                  onBrowseFile={(field) => void handleBrowseFile(field)}
                  onClearFile={(field) => setFileField(field, '')}
                />
              </div>
            </Scrollable>

            <ConnectionSummary
              name={formValues.name}
              host={formValues.host}
              port={formValues.port}
              username={formValues.username}
              database={formValues.database}
              color={normalizeHexColor(formValues.color)}
              engine={normalizedEngine}
              sshEnabled={sshEnabled}
              sslEnabled={sslEnabled}
              dirty={isDirty}
              editingExisting={selectedConnectionName !== null}
            />
          </div>

          <footer className="relative z-10 shrink-0 border-t border-primary-dark/30 bg-(--color-workbench-background)/85 px-5 py-3 backdrop-blur">
            <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-center gap-x-4 gap-y-2">
              <Button
                type="button"
                size="md"
                variant="outline"
                disabled={testingConnection}
                onClick={() => void handleTestConnection()}
                className="flex shrink-0 items-center gap-2"
              >
                {testingConnection
                  ? <span>{t('connections.test.testing')}</span>
                  : (
                      <>
                        <WifiSvg className="size-4" aria-hidden="true" />
                        <span>{t('connections.test.button')}</span>
                      </>
                    )}
              </Button>

              <div className="flex shrink-0 items-center gap-2">
                <Button
                  type="submit"
                  size="md"
                  variant="secondary"
                  disabled={savingConnection}
                  className="flex items-center gap-2"
                >
                  <span>{t(savingConnection ? 'connections.save.saving' : 'connections.save.button')}</span>
                  <ShortcutBadge keys={[MOD_KEY, 'S']} />
                </Button>

                <Button
                  type="button"
                  size="md"
                  variant="primary"
                  disabled={connecting}
                  onClick={() => void submitSaveAndConnect()}
                  className="flex items-center gap-2"
                >
                  {connecting
                    ? <span>{t('connections.save.connecting')}</span>
                    : (
                        <>
                          <PlayIcon className="size-4" />
                          <span>{t('connections.save.saveConnect')}</span>
                          <ShortcutBadge keys={[MOD_KEY, 'Enter']} invert />
                        </>
                      )}
                </Button>
              </div>
            </div>
          </footer>
        </form>
      </main>

      <AlertDialog.Root
        open={connectionToDelete !== null}
        status="danger"
        onOpenChange={(openState) => {
          if (!openState) setConnectionToDelete(null)
        }}
      >
        <AlertDialog.Content>
          <AlertDialog.Header>
            <AlertDialog.Icon />
            <div>
              <AlertDialog.Title>{t('connections.delete.title')}</AlertDialog.Title>
              <AlertDialog.Description>
                {t('connections.delete.description', { name: connectionToDelete ?? '' })}
              </AlertDialog.Description>
            </div>
          </AlertDialog.Header>
          <AlertDialog.Footer>
            <AlertDialog.Cancel onClick={() => setConnectionToDelete(null)}>
              {t('connections.delete.cancel')}
            </AlertDialog.Cancel>
            <AlertDialog.Action variant="danger" onClick={() => void handleConfirmDelete()}>
              {t('connections.delete.button')}
            </AlertDialog.Action>
          </AlertDialog.Footer>
        </AlertDialog.Content>
      </AlertDialog.Root>

      <UnsavedChangesAlert
        open={navBlocker.open}
        onOpenChange={navBlocker.setOpen}
        onConfirm={() => void navBlocker.confirmDiscard()}
      />

      <AlertDialog.Root
        open={pendingOverwrite !== null}
        status="warning"
        onOpenChange={(openState) => {
          if (!openState) setPendingOverwrite(null)
        }}
      >
        <AlertDialog.Content>
          <AlertDialog.Header>
            <AlertDialog.Icon />
            <div>
              <AlertDialog.Title>{t('connections.overwrite.title')}</AlertDialog.Title>
              <AlertDialog.Description>
                {t('connections.overwrite.description', {
                  name: pendingOverwrite?.values.name.trim() ?? ''
                })}
              </AlertDialog.Description>
            </div>
          </AlertDialog.Header>
          <AlertDialog.Footer>
            <AlertDialog.Cancel onClick={() => setPendingOverwrite(null)}>
              {t('connections.overwrite.cancel')}
            </AlertDialog.Cancel>
            <AlertDialog.Action variant="warning" onClick={() => void handleConfirmOverwrite()}>
              {t('connections.overwrite.button')}
            </AlertDialog.Action>
          </AlertDialog.Footer>
        </AlertDialog.Content>
      </AlertDialog.Root>
    </div>
  )
}
