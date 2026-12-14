import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { toast } from '#/components/Toaster'

import type { DraftEntityType } from '#/bridge/drafts'
import { executeQuery } from '#/bridge/database'
import { useRegisterSubTabDirty } from '#/state/editor-dirty'
import { useRegisterEntityQuery } from '#/state/entity-query-registry'
import { executeSqlWithFeedback } from '#/utils/execute-sql'

export type CreatureRow = Record<string, string> & { _id: string }

let rowIdCounter = 0
export const nextCreatureRowId = (): string => `creature-row-${++rowIdCounter}`

export interface CreatureTableConfig<T extends Record<string, string>> {
  query: string
  fallbackQuery?: string
  onQueryResolved?: (usedFallback: boolean) => void
  mapRow: (row: Array<string | null>) => T
  validate: (rows: Array<T & CreatureRow>) => Array<number>
  buildStatements: (entry: number, rows: Array<T>) => Array<string>
  buildBatchStatements?: (
    entry: number,
    baseline: Array<T & CreatureRow>,
    current: Array<T & CreatureRow>
  ) => Array<string>
  feedbackLabel: string
  dirtyScope?: { editor?: DraftEntityType, tabId?: string }
  createRow: (rows: Array<T & CreatureRow>) => T
}

export interface UseCreatureRowsResult<T extends Record<string, string>> {
  rows: Array<T & CreatureRow>
  loading: boolean
  saving: boolean
  error: string | null
  dirty: boolean
  statements: Array<string>
  fullStatements: Array<string>
  batchStatements: Array<string>
  sql: string
  updateField: (id: string, key: string, value: string) => void
  addRow: () => void
  duplicateRow: (id: string) => void
  deleteRow: (id: string) => void
  reorderRows: (fromIndex: number, toIndex: number, reindexKey?: keyof T & string) => void
  save: () => Promise<void>
  commitSnapshot: () => void
  discardChanges: () => void
  retry: () => void
}

const normalize = (rows: Array<Record<string, string>>): string =>
  JSON.stringify(rows.map((row) => Object.fromEntries(Object.entries(row).filter(([key]) => key !== '_id'))))

const stripId = <T extends Record<string, string>>(rows: Array<T & CreatureRow>): Array<T> =>
  rows.map((row) => Object.fromEntries(Object.entries(row).filter(([key]) => key !== '_id')) as T)

export function useCreatureRows<T extends Record<string, string>>(
  creatureEntry: number | null,
  config: CreatureTableConfig<T>
): UseCreatureRowsResult<T> {
  const { t } = useTranslation()
  const [rows, setRows] = useState<Array<T & CreatureRow>>([])
  const [baselineRows, setBaselineRows] = useState<Array<T & CreatureRow>>([])
  const [loadedSnapshot, setLoadedSnapshot] = useState('[]')
  const [loading, setLoading] = useState(() => creatureEntry !== null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = useState(0)

  const configRef = useRef(config)
  useEffect(() => {
    configRef.current = config
  })

  const loadKey = `${creatureEntry}:${reloadNonce}`
  const [prevLoadKey, setPrevLoadKey] = useState(loadKey)
  if (prevLoadKey !== loadKey) {
    setPrevLoadKey(loadKey)
    setRows([])
    setBaselineRows([])
    setLoadedSnapshot('[]')
    setError(null)
    setLoading(creatureEntry !== null)
  }

  useEffect(() => {
    if (creatureEntry === null) return undefined
    let cancelled = false
    void (async () => {
      try {
        let result
        let usedFallback = false
        try {
          result = await executeQuery({
            query: configRef.current.query,
            values: [creatureEntry],
            limit: 1000
          })
        } catch (primaryErr) {
          if (!configRef.current.fallbackQuery) throw primaryErr
          result = await executeQuery({
            query: configRef.current.fallbackQuery,
            values: [creatureEntry],
            limit: 1000
          })
          usedFallback = true
        }
        if (cancelled) return
        configRef.current.onQueryResolved?.(usedFallback)
        const next = result.rows.map((row) => ({
          _id: nextCreatureRowId(),
          ...configRef.current.mapRow(row)
        }))
        setRows(next)
        setBaselineRows(next)
        setLoadedSnapshot(normalize(next))
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [creatureEntry, reloadNonce])

  const dirty = normalize(rows) !== loadedSnapshot
  useRegisterSubTabDirty(
    config.dirtyScope?.editor,
    config.dirtyScope?.tabId ?? config.feedbackLabel,
    dirty
  )

  const fullStatements = (creatureEntry === null ? [] : configRef.current.buildStatements(creatureEntry, stripId(rows)))

  const batchStatements = (creatureEntry === null
    ? []
    : configRef.current.buildBatchStatements
      ? configRef.current.buildBatchStatements(creatureEntry, baselineRows, rows)
      : configRef.current.buildStatements(creatureEntry, stripId(rows)))

  const statements = fullStatements
  const sql = (statements.join('\n'))

  const commitSnapshot = () => {
    const committed = rows.map((row) => ({ ...row }))
    setBaselineRows(committed)
    setLoadedSnapshot(normalize(committed))
  }

  useRegisterEntityQuery(
    config.dirtyScope?.editor,
    config.dirtyScope?.tabId ?? config.feedbackLabel,
    dirty && creatureEntry !== null
      ? {
          table: config.feedbackLabel,
          entry: creatureEntry,
          statements: fullStatements,
          batchStatements,
          onCommitted: commitSnapshot
        }
      : null
  )

  const updateField = (id: string, key: string, value: string) => {
    setRows((prev) => prev.map((row) => (row._id === id ? { ...row, [key]: value } : row)))
  }

  const addRow = () => {
    setRows((prev) => {
      const created = configRef.current.createRow(prev)
      return [...prev, { _id: nextCreatureRowId(), ...created }]
    })
  }

  const duplicateRow = (id: string) => {
    setRows((prev) => {
      const source = prev.find((row) => row._id === id)
      if (!source) return prev
      const created = configRef.current.createRow([...prev, source])
      const next: Record<string, string> = { ...created, ...source }
      if ('guid' in created && created.guid !== '') next.guid = created.guid
      if ('slot' in created && created.slot !== '') next.slot = created.slot
      if ('ID' in created && created.ID !== '' && 'CreatureID' in created) next.ID = created.ID
      return [...prev, { ...(next as T), _id: nextCreatureRowId() }]
    })
  }

  const deleteRow = (id: string) => {
    setRows((prev) => prev.filter((row) => row._id !== id))
  }

  const reorderRows = (fromIndex: number, toIndex: number, reindexKey?: keyof T & string) => {
    setRows((prev) => {
      if (fromIndex < 0 || toIndex < 0 || fromIndex >= prev.length || toIndex >= prev.length || fromIndex === toIndex) {
        return prev
      }
      const next = [...prev]
      const [moved] = next.splice(fromIndex, 1)
      next.splice(toIndex, 0, moved)
      if (reindexKey) {
        const base = prev.some((row) => Number(row[reindexKey]) === 0) ? 0 : 1
        return next.map((row, index) => ({ ...row, [reindexKey]: String(base + index) }))
      }
      return next
    })
  }

  const discardChanges = () => {
    setRows(baselineRows.map((row) => ({ ...row })))
  }

  const save = async () => {
    if (creatureEntry === null || saving) return
    const invalid = configRef.current.validate(rows)
    if (invalid.length > 0) {
      toast.error(t('entityTabs.common.invalidRows'), {
        description: t('entityTabs.common.fixInvalidRowsDesc', { rows: invalid.join(', ') })
      })
      return
    }
    setSaving(true)
    const statementsToRun = configRef.current.buildStatements(creatureEntry, stripId(rows))
    const ok = await executeSqlWithFeedback(statementsToRun, configRef.current.feedbackLabel)
    setSaving(false)
    if (ok) commitSnapshot()
  }

  const retry = () => {
    setReloadNonce((nonce) => nonce + 1)
  }

  return {
    rows,
    loading,
    saving,
    error,
    dirty,
    statements,
    fullStatements,
    batchStatements,
    sql,
    updateField,
    addRow,
    duplicateRow,
    deleteRow,
    reorderRows,
    save,
    commitSnapshot,
    discardChanges,
    retry
  }
}
