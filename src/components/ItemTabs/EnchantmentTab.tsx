import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '#/utils/cn'
import { NumberField } from '#/components/NumberField'
import { toast } from '#/components/Toaster'

import { CreatureTabShell, type CreatureColumn } from '#/components/CreatureTabs/CreatureTabShell'
import { useCreatureRows } from '#/components/CreatureTabs/use-creature-rows'
import {
  ENCHANT_SELECT_SQL,
  enchantmentFullSyncStatements,
  invalidEnchantmentRows,
  mapEnchantmentRow,
  type ItemEnchantmentRow
} from '#/utils/item-enchantment-sql'

const COLUMNS: ReadonlyArray<CreatureColumn> = [
  { key: 'ench', label: 'Enchant ID', emphasis: true },
  { key: 'chance', label: 'Chance', widthClass: 'w-32', step: 0.1 }
]

export type EnchantmentTabProps = {
  defaultEntry: number | null
  title?: string
  className?: string
}

export function EnchantmentTab({ defaultEntry, title = 'Enchantment', className }: EnchantmentTabProps) {
  const { t } = useTranslation()
  const producer = defaultEntry === null ? '' : String(defaultEntry)
  const [entryState, setEntryState] = useState(producer)
  const [lastSynced, setLastSynced] = useState(producer)
  if (producer !== lastSynced) {
    setLastSynced(producer)
    if (entryState === lastSynced) setEntryState(producer)
  }

  const entryNum = entryState.trim() === '' ? null : Number(entryState)

  const tab = useCreatureRows<ItemEnchantmentRow & Record<string, string>>(entryNum, {
    query: ENCHANT_SELECT_SQL,
    mapRow: mapEnchantmentRow,
    validate: invalidEnchantmentRows,
    buildStatements: (id, rows) => enchantmentFullSyncStatements(id, rows),
    feedbackLabel: 'item_enchantment_template',
    dirtyScope: { editor: 'item', tabId: 'enchantment' },
    createRow: () => ({ entry: '', ench: '', chance: '100' })
  })

  const onEntryChange = (raw: string) => {
    setEntryState(raw)
  }

  const handleEntryBlur = () => {
    const trimmed = entryState.trim()
    if (trimmed !== '') {
      const value = Number(trimmed)
      if (!Number.isFinite(value) || !Number.isInteger(value) || value < 0) {
        toast.error(t('entityTabs.item.enchantment.invalidEntry'), { description: t('entityTabs.item.enchantment.invalidEntryDesc') })
      }
    }
  }

  return (
    <div className={cn('flex h-full min-h-0 flex-col', className)}>
      <div className="flex flex-wrap items-end gap-3 border-b border-(--input-border-color) bg-card px-4 py-3">
        <div className="w-44">
          <label htmlFor="enchantment-entry" className="mb-1 block text-body font-medium text-text-muted">
            Enchantment ID
          </label>
          <NumberField
            id="enchantment-entry"
            value={entryState}
            onChange={(event) => onEntryChange(event.target.value)}
            onBlur={handleEntryBlur}
            min={0}
            className="h-10"
            aria-label="Enchantment ID"
            placeholder="RandomProperty / Suffix"
          />
        </div>
        <p className="max-w-md pb-2 text-[11.5px] leading-snug text-text-secondary">
          {t('entityTabs.item.enchantment.helper')}
        </p>
      </div>

      <div className="min-h-0 flex-1">
        <CreatureTabShell
          title={title}
          description={t('entityTabs.item.enchantment.description')}
          emptyMessage={t('entityTabs.item.enchantment.emptyMessage')}
          tableLabel={t('entityTabs.item.enchantment.tableLabel')}
          creatureEntry={entryNum}
          nullMessage={{
            title: t('entityTabs.item.enchantment.nullTitle'),
            description: t('entityTabs.item.enchantment.nullDesc')
          }}
          columns={COLUMNS}
          rows={tab.rows}
          loading={tab.loading}
          saving={tab.saving}
          error={tab.error}
          dirty={tab.dirty}
          sql={tab.sql}
          onField={tab.updateField}
          onAddRow={tab.addRow}
          onDuplicateRow={tab.duplicateRow}
          onDeleteRow={tab.deleteRow}
          onExecute={() => void tab.save()}
          onRetry={tab.retry}
        />
      </div>
    </div>
  )
}
