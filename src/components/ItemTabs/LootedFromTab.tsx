import { useTranslation } from 'react-i18next'

import { ReadonlyQueryList, type ReadonlyColumn } from './ReadonlyQueryList'
import { SourceEntryPopover } from './SourceEntryPopover'

import { ReferenceValuePopover } from '#/components/ReferenceEntryField'
import { useActiveConnection } from '#/state/connection'
import { lootedFromParamCount, lootedFromUnionSql, mapLootedFromRow, type LootedFromRow } from '#/utils/item-looted-from-sql'

const COLUMNS: ReadonlyArray<ReadonlyColumn<LootedFromRow>> = [
  { key: 'table', label: 'Source', mono: false },
  {
    key: 'entry',
    label: 'Entry',
    mono: true,
    render: (row) => <SourceEntryPopover table={row.table} entry={row.entry} />
  },
  { key: 'item', label: 'Item', mono: true, align: 'right' },
  {
    key: 'reference',
    label: 'Reference',
    align: 'right',
    widthClass: 'w-24',
    render: (row) => row.reference === '0' || row.reference === ''
      ? <span className="text-text-muted">—</span>
      : <ReferenceValuePopover value={row.reference} />
  },
  { key: 'chance', label: 'Chance', align: 'right' },
  { key: 'questRequired', label: 'QuestReq', align: 'right' },
  { key: 'lootMode', label: 'LootMode', align: 'right' },
  { key: 'groupId', label: 'Group', align: 'right' },
  { key: 'minCount', label: 'Min', align: 'right' },
  { key: 'maxCount', label: 'Max', align: 'right' },
  { key: 'comment', label: 'Comment' }
]

export function LootedFromTab({ itemEntry }: { itemEntry: number | null }) {
  const { t } = useTranslation()
  const activeConnection = useActiveConnection()
  const engine = activeConnection.engine ?? undefined
  const unionSql = lootedFromUnionSql(engine)
  const paramCount = lootedFromParamCount(engine)

  return (
    <div className="p-4">
      <ReadonlyQueryList<LootedFromRow>
        title={t('entityTabs.item.lootedFrom.title')}
        description={t('entityTabs.item.lootedFrom.description')}
        columns={COLUMNS}
        mapRow={mapLootedFromRow}
        tableMinWidthClass="min-w-[1180px]"
        query={itemEntry === null ? null : { sql: unionSql, values: Array(paramCount).fill(itemEntry) }}
        emptyMessage={t('entityTabs.item.lootedFrom.emptyMessage')}
      />
    </div>
  )
}
