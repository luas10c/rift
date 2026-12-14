/**
 * SQL + mapping for the creature-template Trainer tab.
 *
 * - AzerothCore/TrinityCore assigns a creature its trainer through
 *   `creature_default_trainer` (one row per creature, `TrainerId` -> `trainer.Id`).
 * - SkyFire 5.4.8 and CMaNGOS use the per-creature `npc_trainer` spell list
 *   (`entry`, `spell`, `spellcost`, `reqskill`, `reqskillvalue`, `reqlevel`),
 *   with a fallback for newer forks that renamed columns to `ID`/`SpellID`/`MoneyCost`.
 */

import { sqlLiteral } from '#/utils/sql-literal'

export const TRAINER_SELECT_SQL = 'SELECT `TrainerId` FROM `creature_default_trainer` WHERE `CreatureId` = ?'

export type CreatureTrainerRow = {
  TrainerId: string
}

/** Maps a raw query row (numeric JSON cells) into a string form row. */
export function mapTrainerRow(row: Array<unknown>): CreatureTrainerRow {
  const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
  return { TrainerId: cell(row[0]) }
}

/**
 * Builds the statements to persist the assignment for one creature.
 * An empty/zero TrainerId removes the assignment instead of inserting a row.
 */
export function creatureTrainerStatements(creatureId: number, trainerId: string): Array<string> {
  const id = Math.trunc(creatureId)
  const statements = [`DELETE FROM \`creature_default_trainer\` WHERE \`CreatureId\` = ${id};`]
  const trimmed = trainerId.trim()
  const asNumber = Number(trimmed)
  if (trimmed === '' || (Number.isFinite(asNumber) && asNumber <= 0)) {
    // Empty or explicit zero = remove the assignment.
    return statements
  }
  // Non-zero values are inserted as-is (the UI validates format; if something
  // unexpected reaches the database it fails loudly and the transaction rolls back).
  statements.push(`INSERT INTO \`creature_default_trainer\` (\`CreatureId\`, \`TrainerId\`) VALUES (${id}, ${sqlLiteral(trimmed)});`)
  return statements
}

/** Returns a problem message when the TrainerId is invalid, or null when valid. */
export function trainerIdProblem(trainerId: string): string | null {
  const trimmed = trainerId.trim()
  if (trimmed === '') return null // empty = remove assignment
  const asNumber = Number(trimmed)
  if (!Number.isFinite(asNumber) || !Number.isInteger(asNumber)) {
    return 'TrainerId deve ser um número inteiro'
  }
  if (asNumber < 0) {
    return 'TrainerId deve ser um número inteiro não negativo'
  }
  return null
}

export type NpcTrainerSchema = 'legacy' | 'modern'

export const NPC_TRAINER_LEGACY_SELECT_SQL = 'SELECT `spell` AS `SpellID`, `spellcost` AS `MoneyCost`, `reqskill` AS `ReqSkillLine`, `reqskillvalue` AS `ReqSkillRank`, `reqlevel` AS `ReqLevel` FROM `npc_trainer` WHERE `entry` = ? ORDER BY `reqlevel`, `spell`'
export const NPC_TRAINER_MODERN_SELECT_SQL = 'SELECT `SpellID`, `MoneyCost`, `ReqSkillLine`, `ReqSkillRank`, `ReqLevel` FROM `npc_trainer` WHERE `ID` = ? ORDER BY `ReqLevel`, `SpellID`'

export function npcTrainerSelectSql(engine = 'skyfire-548', schema?: NpcTrainerSchema): string {
  if (schema === 'modern') return NPC_TRAINER_MODERN_SELECT_SQL
  if (schema === 'legacy' || engine.startsWith('cmangos-') || engine.startsWith('skyfire')) {
    return NPC_TRAINER_LEGACY_SELECT_SQL
  }
  return NPC_TRAINER_MODERN_SELECT_SQL
}

export const SKYFIRE_TRAINER_SELECT_SQL = npcTrainerSelectSql('skyfire-548')

export type NpcTrainerRow = {
  SpellID: string
  MoneyCost: string
  ReqSkillLine: string
  ReqSkillRank: string
  ReqLevel: string
}

export function mapNpcTrainerRow(row: Array<unknown>): NpcTrainerRow {
  const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
  return {
    SpellID: cell(row[0]),
    MoneyCost: cell(row[1]),
    ReqSkillLine: cell(row[2]),
    ReqSkillRank: cell(row[3]),
    ReqLevel: cell(row[4])
  }
}

export function npcTrainerFullSyncStatements(
  creatureId: number,
  rows: Array<NpcTrainerRow>,
  engine = 'skyfire-548',
  schema?: NpcTrainerSchema
): Array<string> {
  const id = Math.trunc(creatureId)
  const useLegacy = schema
    ? schema === 'legacy'
    : (engine.startsWith('cmangos-') || engine.startsWith('skyfire'))
  if (useLegacy) {
    const statements = [`DELETE FROM \`npc_trainer\` WHERE \`entry\` = ${id};`]
    if (rows.length > 0) {
      const tuples = rows.map((row) =>
        `(${id}, ${sqlLiteral(row.SpellID)}, ${sqlLiteral(row.MoneyCost)}, ${sqlLiteral(row.ReqSkillLine)}, ${sqlLiteral(row.ReqSkillRank)}, ${sqlLiteral(row.ReqLevel)})`).join(', ')
      statements.push(`INSERT INTO \`npc_trainer\` (\`entry\`, \`spell\`, \`spellcost\`, \`reqskill\`, \`reqskillvalue\`, \`reqlevel\`) VALUES ${tuples};`)
    }
    return statements
  }
  const statements = [`DELETE FROM \`npc_trainer\` WHERE \`ID\` = ${id};`]
  if (rows.length > 0) {
    const tuples = rows.map((row) =>
      `(${id}, ${sqlLiteral(row.SpellID)}, ${sqlLiteral(row.MoneyCost)}, ${sqlLiteral(row.ReqSkillLine)}, ${sqlLiteral(row.ReqSkillRank)}, ${sqlLiteral(row.ReqLevel)})`).join(', ')
    statements.push(`INSERT INTO \`npc_trainer\` (\`ID\`, \`SpellID\`, \`MoneyCost\`, \`ReqSkillLine\`, \`ReqSkillRank\`, \`ReqLevel\`) VALUES ${tuples};`)
  }
  return statements
}

/** 1-based indexes of invalid `npc_trainer` rows (non-integer, zero SpellID, negative reqs, or duplicate SpellID). */
export function invalidNpcTrainerRows(rows: Array<NpcTrainerRow>): Array<number> {
  const invalid: Array<number> = []
  const seenSpells = new Set<string>()
  const keys: Array<keyof NpcTrainerRow> = ['SpellID', 'MoneyCost', 'ReqSkillLine', 'ReqSkillRank', 'ReqLevel']

  rows.forEach((row, index) => {
    const allInts = keys.every((key) => {
      const value = String(row[key]).trim()
      if (value === '') return false
      const num = Number(value)
      return Number.isFinite(num) && Number.isInteger(num)
    })
    const spellKey = String(row.SpellID).trim()
    const duplicate = spellKey !== '' && seenSpells.has(spellKey)
    if (spellKey !== '') seenSpells.add(spellKey)

    const nonZeroSpell = Number(row.SpellID) !== 0
    const nonNegativeReqs = Number(row.MoneyCost) >= 0
      && Number(row.ReqSkillLine) >= 0
      && Number(row.ReqSkillRank) >= 0
      && Number(row.ReqLevel) >= 0

    if (!allInts || !nonZeroSpell || !nonNegativeReqs || duplicate) {
      invalid.push(index + 1)
    }
  })

  return invalid
}
