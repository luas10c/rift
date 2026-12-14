import { useTranslation } from 'react-i18next'

import { ReadonlyQueryList, type ReadonlyColumn } from './ReadonlyQueryList'
import { useActiveConnection } from '#/state/connection'

export type SoldByRow = {
  entry: string
  name: string
  slot: string
  maxcount: string
  incrtime: string
  extendedCost: string
}

function soldBySql(engine?: string | null): string {
  if (engine?.startsWith('cmangos-')) {
    return 'SELECT v.`entry`, COALESCE(ct.`name`, \'\') AS `name`, 0 AS `slot`, v.`maxcount`, v.`incrtime`, v.`ExtendedCost` '
      + 'FROM `npc_vendor` v '
      + 'LEFT JOIN `creature_template` ct ON ct.`entry` = v.`entry` '
      + 'WHERE v.`item` = ? '
      + 'ORDER BY v.`entry` ASC, v.`item` ASC'
  }
  return 'SELECT v.`entry`, COALESCE(ct.`name`, \'\') AS `name`, v.`slot`, v.`maxcount`, v.`incrtime`, v.`ExtendedCost` '
    + 'FROM `npc_vendor` v '
    + 'LEFT JOIN `creature_template` ct ON ct.`entry` = v.`entry` '
    + 'WHERE v.`item` = ? '
    + 'ORDER BY v.`entry` ASC, v.`slot` ASC'
}

function mapSoldByRow(row: Array<unknown>): SoldByRow {
  const cell = (v: unknown) => (v === null || v === undefined ? '' : String(v))
  return {
    entry: cell(row[0]),
    name: cell(row[1]),
    slot: cell(row[2]),
    maxcount: cell(row[3]),
    incrtime: cell(row[4]),
    extendedCost: cell(row[5])
  }
}

const COLUMNS: ReadonlyArray<ReadonlyColumn<SoldByRow>> = [
  { key: 'entry', label: 'NPC Entry', mono: true },
  { key: 'name', label: 'Vendor Name', mono: false },
  { key: 'slot', label: 'Slot', align: 'right' },
  { key: 'maxcount', label: 'MaxCount', align: 'right' },
  { key: 'incrtime', label: 'IncrTime', align: 'right' },
  { key: 'extendedCost', label: 'ExtendedCost', align: 'right' }
]

export function SoldByTab({ itemEntry }: { itemEntry: number | null }) {
  const { t } = useTranslation()
  const activeConnection = useActiveConnection()
  return (
    <div className="p-4">
      <ReadonlyQueryList<SoldByRow>
        title={t('entityTabs.item.soldBy.title')}
        description={t('entityTabs.item.soldBy.description')}
        columns={COLUMNS}
        mapRow={mapSoldByRow}
        tableMinWidthClass="min-w-[760px]"
        query={itemEntry === null ? null : { sql: soldBySql(activeConnection.engine), values: [Math.trunc(itemEntry)] }}
        emptyMessage={t('entityTabs.item.soldBy.emptyMessage')}
      />
    </div>
  )
}
