/**
 * SQL + mapping for the creature-template Model Info tab, backed by the real
 * `creature_model_info` table. Display IDs are shared between creatures, so
 * rows are fetched and saved by explicit DisplayID rather than by entry.
 */

import { sqlLiteral } from '#/utils/sql-literal'

export type CreatureModelInfoRow = {
  DisplayID: string
  BoundingRadius: string
  CombatReach: string
  Gender: string
  DisplayID_Other_Gender: string
  VerifiedBuild: string
  /** Legacy-schema preservation fields (SkyFire/CMaNGOS `creature_model_info`). */
  SpeedWalk?: string
  SpeedRun?: string
  DisplayID_Alternative?: string
}

function usesLegacyModelInfo(engine = 'azerothcore-335a'): boolean {
  return engine === 'skyfire-548' || engine.startsWith('cmangos-')
}

export function modelInfoSelectSql(engine = 'azerothcore-335a'): string {
  if (usesLegacyModelInfo(engine)) {
    return 'SELECT `modelid` AS `DisplayID`, `bounding_radius` AS `BoundingRadius`, `combat_reach` AS `CombatReach`, `gender` AS `Gender`, `modelid_other_gender` AS `DisplayID_Other_Gender`, 0 AS `VerifiedBuild`, `SpeedWalk`, `SpeedRun`, `modelid_alternative` AS `DisplayID_Alternative` FROM `creature_model_info` WHERE `modelid` = ?'
  }
  if (engine === 'trinitycore-335a') {
    // TC 3.3.5a creature_model_info has no VerifiedBuild column.
    return 'SELECT `DisplayID`, `BoundingRadius`, `CombatReach`, `Gender`, `DisplayID_Other_Gender`, 0 AS `VerifiedBuild` FROM `creature_model_info` WHERE `DisplayID` = ?'
  }
  return 'SELECT `DisplayID`, `BoundingRadius`, `CombatReach`, `Gender`, `DisplayID_Other_Gender`, `VerifiedBuild` FROM `creature_model_info` WHERE `DisplayID` = ?'
}

export const MODEL_INFO_SELECT_SQL = modelInfoSelectSql('azerothcore-335a')

export function mapModelInfoRow(row: Array<unknown>): CreatureModelInfoRow {
  const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
  return {
    DisplayID: cell(row[0]),
    BoundingRadius: cell(row[1]),
    CombatReach: cell(row[2]),
    Gender: cell(row[3]),
    DisplayID_Other_Gender: cell(row[4]),
    VerifiedBuild: cell(row[5]),
    ...(row.length > 6 ? { SpeedWalk: cell(row[6]), SpeedRun: cell(row[7]), DisplayID_Alternative: cell(row[8]) } : {})
  }
}

export function emptyModelInfoRow(displayId = ''): CreatureModelInfoRow {
  return { DisplayID: displayId, BoundingRadius: '', CombatReach: '', Gender: '2', DisplayID_Other_Gender: '0', VerifiedBuild: '' }
}

export function modelInfoSaveStatements(
  row: CreatureModelInfoRow,
  engine = 'azerothcore-335a'
): Array<string> {
  const id = Math.trunc(Number(row.DisplayID))
  if (usesLegacyModelInfo(engine)) {
    const baseCols = '`modelid`, `bounding_radius`, `combat_reach`, `gender`, `modelid_other_gender`'
    const baseVals = `${id}, ${sqlLiteral(row.BoundingRadius)}, ${sqlLiteral(row.CombatReach)}, ${sqlLiteral(row.Gender)}, ${sqlLiteral(row.DisplayID_Other_Gender)}`
    const hasLegacyExtras = row.SpeedWalk !== undefined || row.SpeedRun !== undefined || row.DisplayID_Alternative !== undefined
    return [
      `DELETE FROM \`creature_model_info\` WHERE \`modelid\` = ${id};`,
      hasLegacyExtras
        ? `INSERT INTO \`creature_model_info\` (${baseCols}, \`SpeedWalk\`, \`SpeedRun\`, \`modelid_alternative\`) VALUES (${baseVals}, ${sqlLiteral(row.SpeedWalk ?? '0')}, ${sqlLiteral(row.SpeedRun ?? '0')}, ${sqlLiteral(row.DisplayID_Alternative ?? '0')});`
        : `INSERT INTO \`creature_model_info\` (${baseCols}) VALUES (${baseVals});`
    ]
  }
  if (engine === 'trinitycore-335a') {
    return [
      `DELETE FROM \`creature_model_info\` WHERE \`DisplayID\` = ${id};`,
      `INSERT INTO \`creature_model_info\` (\`DisplayID\`, \`BoundingRadius\`, \`CombatReach\`, \`Gender\`, \`DisplayID_Other_Gender\`) VALUES (${id}, ${sqlLiteral(row.BoundingRadius)}, ${sqlLiteral(row.CombatReach)}, ${sqlLiteral(row.Gender)}, ${sqlLiteral(row.DisplayID_Other_Gender)});`
    ]
  }
  return [
    `DELETE FROM \`creature_model_info\` WHERE \`DisplayID\` = ${id};`,
    `INSERT INTO \`creature_model_info\` (\`DisplayID\`, \`BoundingRadius\`, \`CombatReach\`, \`Gender\`, \`DisplayID_Other_Gender\`, \`VerifiedBuild\`) VALUES (${id}, ${sqlLiteral(row.BoundingRadius)}, ${sqlLiteral(row.CombatReach)}, ${sqlLiteral(row.Gender)}, ${sqlLiteral(row.DisplayID_Other_Gender)}, ${sqlLiteral(row.VerifiedBuild)});`
  ]
}

export function modelInfoProblem(row: CreatureModelInfoRow): string | null {
  const display = Number(String(row.DisplayID).trim())
  if (!Number.isFinite(display) || !Number.isInteger(display) || display <= 0) {
    return 'DisplayID deve ser um inteiro positivo'
  }
  for (const raw of [row.BoundingRadius, row.CombatReach]) {
    const value = String(raw).trim()
    if (value === '' || !Number.isFinite(Number(value)) || Number(value) < 0) {
      return 'BoundingRadius e CombatReach devem ser números >= 0'
    }
  }
  const gender = Number(String(row.Gender).trim())
  if (!Number.isFinite(gender) || !Number.isInteger(gender) || gender < 0 || gender > 3) {
    return 'Gender deve ser 0, 1, 2 ou 3'
  }
  const other = Number(String(row.DisplayID_Other_Gender).trim())
  if (!Number.isFinite(other) || !Number.isInteger(other) || other < 0) {
    return 'DisplayID_Other_Gender deve ser um inteiro >= 0'
  }
  return null
}
