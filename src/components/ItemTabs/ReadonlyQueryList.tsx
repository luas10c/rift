import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Scrollable } from '#/components/Scrollable'
import { executeQuery } from '#/bridge/database'

export type ReadonlyColumn<T = Record<string, string>> = {
  key: string
  label: string
  widthClass?: string
  align?: 'left' | 'right'
  mono?: boolean
  render?: (row: T) => ReactNode
}

export function ReadonlyQueryList<T>({
  title,
  description,
  columns,
  mapRow,
  query,
  emptyMessage,
  tableMinWidthClass = 'min-w-[760px]',
  className
}: {
  title: string
  description?: string
  columns: ReadonlyArray<ReadonlyColumn<T>>
  mapRow: (row: Array<unknown>) => T
  query: { sql: string, values: Array<string | number> } | null
  emptyMessage?: string
  tableMinWidthClass?: string
  className?: string
}): ReactNode {
  const { t } = useTranslation()
  const resolvedEmptyMessage = emptyMessage ?? t('entityTabs.common.noRecords')
  const [rows, setRows] = useState<Array<T>>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = useState(0)

  const mapRowRef = useRef(mapRow)
  useEffect(() => {
    mapRowRef.current = mapRow
  })
  const queryRef = useRef(query)
  useEffect(() => {
    queryRef.current = query
  })
  const querySql = query?.sql ?? null
  const queryValuesKey = query === null ? null : JSON.stringify(query.values)

  useEffect(() => {
    const active = queryRef.current
    if (active === null) {
      setRows([])
      setError(null)
      setLoading(false)
      return undefined
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    void (async () => {
      try {
        const result = await executeQuery({ query: active.sql, values: active.values, limit: 1000 })
        if (cancelled) return
        setRows(result.rows.map((row) => mapRowRef.current(row as Array<unknown>)))
      } catch (err) {
        if (cancelled) return
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [querySql, queryValuesKey, reloadNonce])

  const retry = () => setReloadNonce((n) => n + 1)

  return (
    <div className={className}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-body font-semibold tracking-wider text-text-muted uppercase">{title}</h3>
          {description && <p className="mt-0.5 text-[11.5px] text-text-secondary">{description}</p>}
        </div>
        {query !== null && !loading && !error && (
          <span className="text-label text-text-muted">
            {t('entityTabs.common.recordCount', { count: rows.length })}
          </span>
        )}
      </div>

      {query === null && (
        <p className="rounded-lg border border-dashed border-(--input-border-color) p-6 text-center text-body text-text-secondary">
          {resolvedEmptyMessage}
        </p>
      )}

      {query !== null && loading && <p className="py-6 text-center text-body text-text-muted">{t('entityTabs.common.loading')}</p>}

      {query !== null && !loading && error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/5 p-4">
          <p className="text-body font-medium text-red-400">{t('entityTabs.common.errorLoading')}</p>
          <p className="mt-1 text-label break-all text-text-muted">{error}</p>
          <button type="button" onClick={retry} className="mt-2 rounded-md border border-(--input-border-color) bg-(--input-background) px-3 py-1.5 text-label text-text-muted transition-colors hover:text-(--color-workbench-foreground)">
            {t('entityTabs.common.retry')}
          </button>
        </div>
      )}

      {query !== null && !loading && !error && rows.length === 0 && (
        <p className="rounded-lg border border-dashed border-(--input-border-color) p-6 text-center text-body text-text-secondary">
          {resolvedEmptyMessage}
        </p>
      )}

      {query !== null && !loading && !error && rows.length > 0 && (
        <Scrollable orientation="both" className="rounded-lg border border-(--input-border-color)">
          <table aria-label={title} className={`border-collapse text-body ${tableMinWidthClass} w-full`}>
            <thead>
              <tr className="border-b border-(--input-border-color)">
                {columns.map(({ key, label, align }) => (
                  <th
                    key={key}
                    scope="col"
                    className={`h-10 px-3 text-label font-medium text-text-muted ${align === 'right' ? 'text-right' : 'text-left'}`}
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const record = row as Record<string, string>
                const rowKey = String(index)
                return (
                  <tr
                    key={rowKey}
                    className="border-b border-[color-mix(in_srgb,var(--input-border-color)_55%,transparent)] last:border-0 hover:bg-(--input-background)"
                  >
                    {columns.map(({ key, align, mono, render }) => {
                      const value = record[key] ?? ''
                      return (
                        <td
                          key={key}
                          className={`px-3 py-2 text-body ${align === 'right' ? 'text-right tabular-nums' : ''} ${mono ? 'font-mono text-label text-accent' : ''}`}
                        >
                          {render
                            ? render(row)
                            : value === ''
                              ? <span className="text-text-muted">—</span>
                              : value}
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </Scrollable>
      )}
    </div>
  )
}
