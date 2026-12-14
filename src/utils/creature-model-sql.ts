/**
 * SQL + mapping for the creature "Creature Models" tab, backed by the real
 * `creature_template_model` table (AzerothCore/TrinityCore 3.3.5a).
 * SkyFire 5.4.8 stores models inline on `creature_template` (modelid1..4 + scale)
 * and uses `creature_model_info` for display-global data — see ModelInfoTab.
 *
 * Layout: one row per (CreatureID, Idx) — Idx 0 = primary model, 1..3 = alternates.
 * `Probability` is a relative weight (official data keeps 1 for every model),
 * not a percentage.
 */

export type CreatureModelRow = {
  Idx: string
  CreatureDisplayID: string
  DisplayScale: string
  Probability: string
  VerifiedBuild: string
}

export const MODEL_SELECT_SQL = 'SELECT `Idx`, `CreatureDisplayID`, `DisplayScale`, `Probability`, `VerifiedBuild` FROM `creature_template_model` WHERE `CreatureID` = ? ORDER BY `Idx`'

const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))

export function mapModelRow(row: Array<unknown>): CreatureModelRow {
  return {
    Idx: cell(row[0]),
    CreatureDisplayID: cell(row[1]),
    DisplayScale: cell(row[2]),
    Probability: cell(row[3]),
    VerifiedBuild: cell(row[4])
  }
}

export function emptyModelRow(idx: string): CreatureModelRow {
  return {
    Idx: idx,
    CreatureDisplayID: '0',
    DisplayScale: '1',
    Probability: '1',
    VerifiedBuild: '0'
  }
}

/** First unused Idx in 0..3; returns '4' when every slot is taken (fails validation). */
export function nextFreeIdx(rows: ReadonlyArray<{ Idx: string }>): string {
  const used = new Set(rows.map((row) => Number(row.Idx)))
  for (let idx = 0; idx <= 3; idx += 1) {
    if (!used.has(idx)) return String(idx)
  }
  return '4'
}

const isNonNegativeNumber = (raw: string): boolean => {
  const value = Number(String(raw).trim())
  return String(raw).trim() !== '' && Number.isFinite(value) && value >= 0
}

/** Returns 1-based row indexes whose values are invalid; empty means valid. */
export function invalidModelRows(rows: ReadonlyArray<CreatureModelRow>): Array<number> {
  const invalid: Array<number> = []
  const idxSeen = new Set<number>()

  rows.forEach((row, index) => {
    const idxRaw = String(row.Idx).trim()
    const displayRaw = String(row.CreatureDisplayID).trim()
    const idx = Number(idxRaw)
    const display = Number(displayRaw)

    const idxOk = idxRaw !== '' && Number.isInteger(idx) && idx >= 0 && idx <= 3 && !idxSeen.has(idx)
    if (idxOk) idxSeen.add(idx)

    const displayOk = displayRaw !== '' && Number.isInteger(display) && display > 0
    const scaleOk = isNonNegativeNumber(row.DisplayScale)
    const probabilityOk = isNonNegativeNumber(row.Probability)
    const buildRaw = String(row.VerifiedBuild).trim()
    const buildOk = buildRaw === '' || (Number.isInteger(Number(buildRaw)) && Number(buildRaw) >= 0)

    if (!idxOk || !displayOk || !scaleOk || !probabilityOk || !buildOk) {
      invalid.push(index + 1)
    }
  })

  return invalid
}

/** Full sync (DELETE + INSERT) of the creature's model rows. */
export function creatureModelFullSyncStatements(entry: number, rows: ReadonlyArray<CreatureModelRow>): Array<string> {
  const id = Math.trunc(entry)
  const statements = [`DELETE FROM \`creature_template_model\` WHERE \`CreatureID\` = ${id};`]
  if (rows.length > 0) {
    const tuples = rows.map((row) => {
      const displayId = Math.trunc(Number(row.CreatureDisplayID))
      const scale = String(row.DisplayScale).trim()
      const probability = String(row.Probability).trim()
      const verified = String(row.VerifiedBuild).trim() === '' ? '0' : Math.trunc(Number(row.VerifiedBuild))
      return `(${id}, ${Math.trunc(Number(row.Idx))}, ${displayId}, ${scale}, ${probability}, ${verified})`
    }).join(', ')
    statements.push(`INSERT INTO \`creature_template_model\` (\`CreatureID\`, \`Idx\`, \`CreatureDisplayID\`, \`DisplayScale\`, \`Probability\`, \`VerifiedBuild\`) VALUES ${tuples};`)
  }
  return statements
}
