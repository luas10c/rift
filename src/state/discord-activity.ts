import { useSyncExternalStore } from 'react'
import type { TFunction } from 'i18next'

import type { DiscordActivityDetail } from '#/bridge/config'
import type { DraftEntityType } from '#/bridge/drafts'

export interface DiscordEditorEntity {
  entityType: DraftEntityType
  entityId: string | null
  entityName: string | null
  isNewEntity: boolean
}

let currentEntity: DiscordEditorEntity | null = null
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

function sameEntity(a: DiscordEditorEntity | null, b: DiscordEditorEntity | null): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return (
    a.entityType === b.entityType
    && a.entityId === b.entityId
    && a.entityName === b.entityName
    && a.isNewEntity === b.isNewEntity
  )
}

export function setDiscordEditorEntity(next: DiscordEditorEntity | null): void {
  if (sameEntity(currentEntity, next)) return
  currentEntity = next
  emit()
}

export function clearDiscordEditorEntity(entityType?: DraftEntityType): void {
  if (!currentEntity) return
  if (entityType && currentEntity.entityType !== entityType) return
  currentEntity = null
  emit()
}

export function useDiscordEditorEntity(): DiscordEditorEntity | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    () => currentEntity,
    () => currentEntity
  )
}

export function discordSectionForPath(pathname: string): string | null {
  if (pathname === '/') return 'explorer'
  if (pathname.startsWith('/creatures')) return 'creatures'
  if (pathname.startsWith('/items')) return 'items'
  if (pathname.startsWith('/quests')) return 'quests'
  if (pathname.startsWith('/gameobjects')) return 'gameobjects'
  if (pathname.startsWith('/smartai')) return 'smartai'
  if (pathname.startsWith('/gossip')) return 'gossip'
  if (pathname.startsWith('/waypoints')) return 'waypoints'
  if (pathname.startsWith('/conditions')) return 'conditions'
  if (pathname.startsWith('/history')) return 'history'
  if (pathname.startsWith('/extensions')) return 'extensions'
  if (pathname.startsWith('/settings')) return 'settings'
  return null
}

function truncateField(value: string, maxChars: number): string {
  const trimmed = value.trim()
  const chars = Array.from(trimmed)
  if (chars.length <= maxChars) return trimmed
  return `${chars.slice(0, Math.max(0, maxChars - 1)).join('')}…`
}

export interface LocalizedDiscordPresenceInput {
  dbConnected: boolean
  detailMode: DiscordActivityDetail
  section: string | null
  entity: DiscordEditorEntity | null
  engineLabel: string | null
  themeLabel: string
}

export interface LocalizedDiscordPresenceCopy {
  localizedState: string
  localizedDetails: string
  localizedLargeText: string
}

export function buildLocalizedDiscordPresence(
  t: TFunction,
  input: LocalizedDiscordPresenceInput
): LocalizedDiscordPresenceCopy {
  const { dbConnected, detailMode, section, entity, engineLabel, themeLabel } = input
  const localizedLargeText = t('discordPresence.theme', {
    theme: themeLabel.trim() || 'system'
  })

  const sectionDetails = section
    ? t(`discordPresence.sections.${section}`, {
        defaultValue: t('discordPresence.sections.default')
      })
    : t('discordPresence.sections.default')

  if (!dbConnected) {
    const localizedState = t('discordPresence.states.idle')
    if (detailMode === 'minimal') {
      return {
        localizedState,
        localizedDetails: t('discordPresence.usingRift'),
        localizedLargeText
      }
    }
    const localizedDetails = section === 'settings' || section === 'extensions'
      ? sectionDetails
      : t('discordPresence.noDatabase')
    return { localizedState, localizedDetails, localizedLargeText }
  }

  const cleanEngine = engineLabel?.trim() || ''
  const localizedState = detailMode === 'minimal' || cleanEngine === ''
    ? t('discordPresence.states.databaseConnected')
    : cleanEngine

  if (detailMode === 'minimal') {
    return {
      localizedState,
      localizedDetails: t('discordPresence.usingRift'),
      localizedLargeText
    }
  }

  if (detailMode === 'detailed' && entity) {
    const entityLabel = t(`discordPresence.entities.${entity.entityType}`, {
      defaultValue: t('discordPresence.entities.default')
    })
    const entityId = entity.entityId?.trim() || ''
    const entityName = entity.entityName?.trim() || ''

    let localizedDetails = sectionDetails
    if (entity.isNewEntity) {
      localizedDetails = t('discordPresence.creatingEntity', { entity: entityLabel })
    } else if (entityName !== '' && entityId !== '') {
      localizedDetails = t('discordPresence.editingEntityNamed', {
        entity: entityLabel,
        name: truncateField(entityName, 64),
        id: entityId
      })
    } else if (entityId !== '') {
      localizedDetails = t('discordPresence.editingEntityById', {
        entity: entityLabel,
        id: entityId
      })
    }

    return { localizedState, localizedDetails, localizedLargeText }
  }

  return {
    localizedState,
    localizedDetails: sectionDetails,
    localizedLargeText
  }
}
