/**
 * SQL builders and mappers for `npc_spellclick_spells` and
 * `vehicle_template_accessory`, driven declaratively by `getEngineSpec`.
 */

import { DEFAULT_ENGINE_ID, getEngineSpec } from '#/engines/registry'
import type { EngineNpcSpellclickProfile, EngineVehicleAccessoryProfile } from '#/engines/types'
import { sqlLiteral, sqlStringLiteral } from '#/utils/sql-literal'

function quoteId(identifier: string): string {
  return `\`${identifier.split('`').join('')}\``
}

function sqlString(raw: string): string {
  return sqlStringLiteral(String(raw ?? ''))
}

function isIntString(raw: string, min = -2147483648, max = 2147483647): boolean {
  const trimmed = String(raw ?? '').trim()
  if (trimmed === '') return false
  const n = Number(trimmed)
  return Number.isFinite(n) && Number.isInteger(n) && n >= min && n <= max
}

function nullableCol(
  obj: Record<string, unknown> | undefined,
  key: string,
  fallback: string | null
): string | null {
  if (!obj || !(key in obj)) return fallback
  const val = obj[key]
  return typeof val === 'string' && val.trim() !== '' ? val : null
}

export const SPELLCLICK_CAST_FLAG_OPTIONS: ReadonlyArray<{ value: string, label: string }> = [
  { value: '0', label: '0 · NPC lança no NPC' },
  { value: '1', label: '1 · Player lança no NPC' },
  { value: '2', label: '2 · NPC lança no Player' },
  { value: '3', label: '3 · Player lança no Player' }
]

export const SPELLCLICK_USER_TYPE_OPTIONS: ReadonlyArray<{ value: string, label: string }> = [
  { value: '0', label: '0 · Todos os jogadores' },
  { value: '1', label: '1 · Apenas dono/summoner' },
  { value: '2', label: '2 · Grupo/Raid do dono' }
]

export const VEHICLE_SUMMON_TYPE_OPTIONS: ReadonlyArray<{ value: string, label: string }> = [
  { value: '1', label: '1 · TEMPSUMMON_TIMED_OR_DEAD_DESPAWN' },
  { value: '2', label: '2 · TEMPSUMMON_TIMED_OR_CORPSE_DESPAWN' },
  { value: '3', label: '3 · TEMPSUMMON_TIMED_DESPAWN' },
  { value: '5', label: '5 · TEMPSUMMON_CORPSE_DESPAWN' },
  { value: '6', label: '6 · TEMPSUMMON_CORPSE_TIMED_DESPAWN' },
  { value: '7', label: '7 · TEMPSUMMON_DEAD_DESPAWN' },
  { value: '8', label: '8 · TEMPSUMMON_MANUAL_DESPAWN' }
]

export type NpcSpellclickRow = {
  _id: string
  npc_entry: string
  spell_id: string
  cast_flags: string
  user_type: string
  VerifiedBuild: string
}

export type VehicleAccessoryRow = {
  _id: string
  entry: string
  accessory_entry: string
  seat_id: string
  minion: string
  description: string
  summontype: string
  summontimer: string
  VerifiedBuild: string
}

export type ResolvedSpellclickVehicleSchema = {
  spellclick: Required<Omit<EngineNpcSpellclickProfile, 'verifiedColumn'>> & { verifiedColumn: string | null }
  vehicleAccessory: Required<Omit<EngineVehicleAccessoryProfile, 'verifiedColumn'>> & { verifiedColumn: string | null }
}

const DEFAULT_SPELLCLICK: ResolvedSpellclickVehicleSchema['spellclick'] = {
  table: 'npc_spellclick_spells',
  npcEntryColumn: 'npc_entry',
  spellIdColumn: 'spell_id',
  castFlagsColumn: 'cast_flags',
  userTypeColumn: 'user_type',
  verifiedColumn: null
}

const DEFAULT_VEHICLE_ACCESSORY: ResolvedSpellclickVehicleSchema['vehicleAccessory'] = {
  table: 'vehicle_template_accessory',
  entryColumn: 'entry',
  accessoryEntryColumn: 'accessory_entry',
  seatIdColumn: 'seat_id',
  minionColumn: 'minion',
  descriptionColumn: 'description',
  summonTypeColumn: 'summontype',
  summonTimerColumn: 'summontimer',
  verifiedColumn: null
}

/** Resolves `npc_spellclick_spells` and `vehicle_template_accessory` columns from the engine spec. */
export function resolveSpellclickVehicleSchema(engine = DEFAULT_ENGINE_ID): ResolvedSpellclickVehicleSchema {
  const spec = getEngineSpec(engine)
  const sc = spec?.tables.npc_spellclick_spells
  const va = spec?.tables.vehicle_template_accessory

  return {
    spellclick: {
      table: sc?.table ?? DEFAULT_SPELLCLICK.table,
      npcEntryColumn: sc?.npcEntryColumn ?? DEFAULT_SPELLCLICK.npcEntryColumn,
      spellIdColumn: sc?.spellIdColumn ?? DEFAULT_SPELLCLICK.spellIdColumn,
      castFlagsColumn: sc?.castFlagsColumn ?? DEFAULT_SPELLCLICK.castFlagsColumn,
      userTypeColumn: sc?.userTypeColumn ?? DEFAULT_SPELLCLICK.userTypeColumn,
      verifiedColumn: nullableCol(sc as Record<string, unknown> | undefined, 'verifiedColumn', DEFAULT_SPELLCLICK.verifiedColumn)
    },
    vehicleAccessory: {
      table: va?.table ?? DEFAULT_VEHICLE_ACCESSORY.table,
      entryColumn: va?.entryColumn ?? DEFAULT_VEHICLE_ACCESSORY.entryColumn,
      accessoryEntryColumn: va?.accessoryEntryColumn ?? DEFAULT_VEHICLE_ACCESSORY.accessoryEntryColumn,
      seatIdColumn: va?.seatIdColumn ?? DEFAULT_VEHICLE_ACCESSORY.seatIdColumn,
      minionColumn: va?.minionColumn ?? DEFAULT_VEHICLE_ACCESSORY.minionColumn,
      descriptionColumn: va?.descriptionColumn ?? DEFAULT_VEHICLE_ACCESSORY.descriptionColumn,
      summonTypeColumn: va?.summonTypeColumn ?? DEFAULT_VEHICLE_ACCESSORY.summonTypeColumn,
      summonTimerColumn: va?.summonTimerColumn ?? DEFAULT_VEHICLE_ACCESSORY.summonTimerColumn,
      verifiedColumn: nullableCol(va as Record<string, unknown> | undefined, 'verifiedColumn', DEFAULT_VEHICLE_ACCESSORY.verifiedColumn)
    }
  }
}

let rowSeq = 0
function nextRowId(prefix: string): string {
  rowSeq += 1
  return `${prefix}-${Date.now()}-${rowSeq}`
}

export function createEmptySpellclickRow(entry = 0): NpcSpellclickRow {
  return {
    _id: nextRowId('sc'),
    npc_entry: String(entry),
    spell_id: '0',
    cast_flags: '1',
    user_type: '0',
    VerifiedBuild: '0'
  }
}

export function createEmptyVehicleAccessoryRow(entry = 0, seatId = 0): VehicleAccessoryRow {
  return {
    _id: nextRowId('va'),
    entry: String(entry),
    accessory_entry: '0',
    seat_id: String(seatId),
    minion: '1',
    description: '',
    summontype: '6',
    summontimer: '30000',
    VerifiedBuild: '0'
  }
}

export function spellclickSelectSql(engine = DEFAULT_ENGINE_ID): string {
  const { spellclick } = resolveSpellclickVehicleSchema(engine)
  const cols = [
    quoteId(spellclick.npcEntryColumn),
    quoteId(spellclick.spellIdColumn),
    quoteId(spellclick.castFlagsColumn),
    quoteId(spellclick.userTypeColumn)
  ]
  if (spellclick.verifiedColumn) cols.push(quoteId(spellclick.verifiedColumn))
  return `SELECT ${cols.join(', ')} FROM ${quoteId(spellclick.table)} WHERE ${quoteId(spellclick.npcEntryColumn)} = ? ORDER BY ${quoteId(spellclick.spellIdColumn)} ASC`
}

export function mapSpellclickRow(row: Array<unknown>, hasVerifiedColumn = false): NpcSpellclickRow {
  const cell = (v: unknown, fallback = '0') => (v === null || v === undefined ? fallback : String(v))
  return {
    _id: nextRowId('sc'),
    npc_entry: cell(row[0]),
    spell_id: cell(row[1]),
    cast_flags: cell(row[2], '1'),
    user_type: cell(row[3]),
    VerifiedBuild: hasVerifiedColumn ? cell(row[4]) : '0'
  }
}

export function invalidSpellclickRows(rows: ReadonlyArray<NpcSpellclickRow>): number[] {
  const invalid: number[] = []
  rows.forEach((row, idx) => {
    const ok = isIntString(row.spell_id, 1)
      && isIntString(row.cast_flags, 0, 255)
      && isIntString(row.user_type, 0, 65535)
      && isIntString(row.VerifiedBuild)
    if (!ok) invalid.push(idx + 1)
  })
  return invalid
}

export function spellclickFullSyncStatements(
  entry: number,
  rows: ReadonlyArray<NpcSpellclickRow>,
  engine = DEFAULT_ENGINE_ID
): string[] {
  const id = Math.trunc(entry)
  const { spellclick } = resolveSpellclickVehicleSchema(engine)
  const statements = [
    `DELETE FROM ${quoteId(spellclick.table)} WHERE ${quoteId(spellclick.npcEntryColumn)} = ${id};`
  ]
  if (rows.length > 0) {
    const cols = [
      quoteId(spellclick.npcEntryColumn),
      quoteId(spellclick.spellIdColumn),
      quoteId(spellclick.castFlagsColumn),
      quoteId(spellclick.userTypeColumn)
    ]
    if (spellclick.verifiedColumn) cols.push(quoteId(spellclick.verifiedColumn))

    const tuples = rows.map((row) => {
      const vals = [
        String(id),
        sqlLiteral(row.spell_id),
        sqlLiteral(row.cast_flags),
        sqlLiteral(row.user_type)
      ]
      if (spellclick.verifiedColumn) vals.push(sqlLiteral(row.VerifiedBuild))
      return `(${vals.join(', ')})`
    }).join(', ')

    statements.push(`INSERT INTO ${quoteId(spellclick.table)} (${cols.join(', ')}) VALUES ${tuples};`)
  }
  return statements
}

export function vehicleAccessorySelectSql(engine = DEFAULT_ENGINE_ID): string {
  const { vehicleAccessory } = resolveSpellclickVehicleSchema(engine)
  const cols = [
    quoteId(vehicleAccessory.entryColumn),
    quoteId(vehicleAccessory.accessoryEntryColumn),
    quoteId(vehicleAccessory.seatIdColumn),
    quoteId(vehicleAccessory.minionColumn),
    quoteId(vehicleAccessory.descriptionColumn),
    quoteId(vehicleAccessory.summonTypeColumn),
    quoteId(vehicleAccessory.summonTimerColumn)
  ]
  if (vehicleAccessory.verifiedColumn) cols.push(quoteId(vehicleAccessory.verifiedColumn))
  return `SELECT ${cols.join(', ')} FROM ${quoteId(vehicleAccessory.table)} WHERE ${quoteId(vehicleAccessory.entryColumn)} = ? ORDER BY ${quoteId(vehicleAccessory.seatIdColumn)} ASC`
}

export function mapVehicleAccessoryRow(row: Array<unknown>, hasVerifiedColumn = false): VehicleAccessoryRow {
  const numCell = (v: unknown, fallback = '0') => (v === null || v === undefined ? fallback : String(v))
  const strCell = (v: unknown) => (v === null || v === undefined ? '' : String(v))
  return {
    _id: nextRowId('va'),
    entry: numCell(row[0]),
    accessory_entry: numCell(row[1]),
    seat_id: numCell(row[2]),
    minion: numCell(row[3], '1'),
    description: strCell(row[4]),
    summontype: numCell(row[5], '6'),
    summontimer: numCell(row[6], '30000'),
    VerifiedBuild: hasVerifiedColumn ? numCell(row[7]) : '0'
  }
}

export function invalidVehicleAccessoryRows(rows: ReadonlyArray<VehicleAccessoryRow>): number[] {
  const invalid: number[] = []
  rows.forEach((row, idx) => {
    const ok = isIntString(row.accessory_entry, 1)
      && isIntString(row.seat_id, -1, 127)
      && isIntString(row.minion, 0, 1)
      && isIntString(row.summontype, 0, 255)
      && isIntString(row.summontimer, 0)
      && isIntString(row.VerifiedBuild)
    if (!ok) invalid.push(idx + 1)
  })
  return invalid
}

export function vehicleAccessoryFullSyncStatements(
  entry: number,
  rows: ReadonlyArray<VehicleAccessoryRow>,
  engine = DEFAULT_ENGINE_ID
): string[] {
  const id = Math.trunc(entry)
  const { vehicleAccessory } = resolveSpellclickVehicleSchema(engine)
  const statements = [
    `DELETE FROM ${quoteId(vehicleAccessory.table)} WHERE ${quoteId(vehicleAccessory.entryColumn)} = ${id};`
  ]
  if (rows.length > 0) {
    const cols = [
      quoteId(vehicleAccessory.entryColumn),
      quoteId(vehicleAccessory.accessoryEntryColumn),
      quoteId(vehicleAccessory.seatIdColumn),
      quoteId(vehicleAccessory.minionColumn),
      quoteId(vehicleAccessory.descriptionColumn),
      quoteId(vehicleAccessory.summonTypeColumn),
      quoteId(vehicleAccessory.summonTimerColumn)
    ]
    if (vehicleAccessory.verifiedColumn) cols.push(quoteId(vehicleAccessory.verifiedColumn))

    const tuples = rows.map((row) => {
      const vals = [
        String(id),
        sqlLiteral(row.accessory_entry),
        sqlLiteral(row.seat_id),
        sqlLiteral(row.minion),
        sqlString(row.description),
        sqlLiteral(row.summontype),
        sqlLiteral(row.summontimer)
      ]
      if (vehicleAccessory.verifiedColumn) vals.push(sqlLiteral(row.VerifiedBuild))
      return `(${vals.join(', ')})`
    }).join(', ')

    statements.push(`INSERT INTO ${quoteId(vehicleAccessory.table)} (${cols.join(', ')}) VALUES ${tuples};`)
  }
  return statements
}
