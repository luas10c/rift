import { useTranslation } from 'react-i18next'

import { AddonTab } from './AddonTab'
import { FormationsTab } from './FormationsTab'
import { SpawnTab } from './SpawnTab'
import { CreatureSubTabGroup } from './CreatureSubTabGroup'

export interface SpawnGroupTabProps {
  creatureEntry: number | null
  engine?: string
  discardNonce?: number
  onOpenWaypointPath?: (pathId: number) => void
}

export function SpawnGroupTab({
  creatureEntry,
  engine = 'azerothcore-335a',
  discardNonce = 0,
  onOpenWaypointPath
}: SpawnGroupTabProps) {
  const { t } = useTranslation()
  const prefix = `${creatureEntry ?? 'none'}-${engine}-${discardNonce}`
  return (
    <CreatureSubTabGroup
      defaultTab="spawns"
      items={[
        {
          value: 'spawns',
          label: t('entityTabs.creature.spawnGroup.spawns'),
          content: (
            <SpawnTab
              key={`creature-spawn-${prefix}`}
              creatureEntry={creatureEntry}
              engine={engine}
            />
          )
        },
        {
          value: 'addon',
          label: t('entityTabs.creature.spawnGroup.addon'),
          content: (
            <AddonTab
              key={`creature-spawn-addon-${prefix}`}
              creatureEntry={creatureEntry}
              engine={engine}
              onOpenWaypointPath={onOpenWaypointPath}
            />
          )
        },
        {
          value: 'formations',
          label: t('entityTabs.creature.spawnGroup.formations'),
          content: (
            <FormationsTab
              key={`creature-formations-${prefix}`}
              creatureEntry={creatureEntry}
              engine={engine}
            />
          )
        }
      ]}
    />
  )
}
