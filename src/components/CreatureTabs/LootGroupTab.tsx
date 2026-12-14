import { useTranslation } from 'react-i18next'

import { LootStyleTab } from './LootStyleTab'
import { CreatureSubTabGroup } from './CreatureSubTabGroup'

export interface LootGroupTabProps {
  creatureEntry: number | null
  lootId?: number
  pickpocketLootId?: number
  skinLootId?: number
  discardNonce?: number
}

export function LootGroupTab({
  creatureEntry,
  lootId = 0,
  pickpocketLootId = 0,
  skinLootId = 0,
  discardNonce = 0
}: LootGroupTabProps) {
  const { t } = useTranslation()
  const prefix = `${creatureEntry ?? 'none'}-${discardNonce}`
  return (
    <CreatureSubTabGroup
      defaultTab="loot"
      items={[
        {
          value: 'loot',
          label: t('entityTabs.creature.lootGroup.loot'),
          content: (
            <LootStyleTab
              key={`creature-loot-${prefix}-${lootId}`}
              creatureEntry={lootId || creatureEntry}
              variant="loot"
            />
          )
        },
        {
          value: 'pickpocket',
          label: t('entityTabs.creature.lootGroup.pickpocket'),
          content: (
            <LootStyleTab
              key={`creature-pickpocket-${prefix}-${pickpocketLootId}`}
              creatureEntry={pickpocketLootId || creatureEntry}
              variant="pickpocket"
            />
          )
        },
        {
          value: 'skin',
          label: t('entityTabs.creature.lootGroup.skin'),
          content: (
            <LootStyleTab
              key={`creature-skin-${prefix}-${skinLootId}`}
              creatureEntry={skinLootId || creatureEntry}
              variant="skin"
            />
          )
        }
      ]}
    />
  )
}
