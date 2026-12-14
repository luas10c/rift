/**
 * Read-only queries for the GO "Involved in" tab: quests this gameobject
 * starts (gameobject_queststarter), ends (gameobject_questender), or is an
 * objective of (RequiredNpcOrGo negative = gameobject).
 *
 * Engine-aware column selection for the quest_template row shape.
 */

import {
  buildInvolvedInQuery,
  mapInvolvedQuestRow,
  type InvolvedKind,
  type InvolvedQuestRow
} from '#/utils/involved-in-sql'

export type GOInvolvedKind = InvolvedKind
export type { InvolvedQuestRow }
export { mapInvolvedQuestRow }

export const GO_SUB_TABS: ReadonlyArray<{ value: GOInvolvedKind, label: string }> = [
  { value: 'starts', label: 'Starts quests' },
  { value: 'ends', label: 'Ends quests' },
  { value: 'objective', label: 'Objective of' }
]

export type GOInvolvedQuery = { sql: string, values: Array<number> } | null

export function goInvolvedInQuery(kind: GOInvolvedKind, entry: number, engine: string = 'azerothcore-335a'): GOInvolvedQuery {
  return buildInvolvedInQuery('gameobject', kind, entry, engine)
}
