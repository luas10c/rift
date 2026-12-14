export type ConditionSourceTypeMeta = {
  id: number
  name: string
  category: 'loot' | 'gossip' | 'quest' | 'spell' | 'smartai' | 'vendor' | 'world'
  description: string
  groupLabel?: string
  entryLabel?: string
  idLabel?: string
}

export type ConditionTypeMeta = {
  id: number
  name: string
  description: string
  valueLabels?: readonly [string?, string?, string?]
}

export const CONDITION_SOURCE_TYPES: ReadonlyArray<ConditionSourceTypeMeta> = [
  { id: 1, name: 'CREATURE_LOOT_TEMPLATE', category: 'loot', description: 'Drop na tabela creature_loot_template', groupLabel: 'Loot Entry', entryLabel: 'ItemID' },
  { id: 2, name: 'DISENCHANT_LOOT_TEMPLATE', category: 'loot', description: 'Drop ao desencantar item', groupLabel: 'Loot Entry', entryLabel: 'ItemID' },
  { id: 3, name: 'FISHING_LOOT_TEMPLATE', category: 'loot', description: 'Drop ao pescar em área', groupLabel: 'AreaID', entryLabel: 'ItemID' },
  { id: 4, name: 'GAMEOBJECT_LOOT_TEMPLATE', category: 'loot', description: 'Drop de baús / objetos', groupLabel: 'Loot Entry', entryLabel: 'ItemID' },
  { id: 5, name: 'ITEM_LOOT_TEMPLATE', category: 'loot', description: 'Drop ao abrir item/container', groupLabel: 'Item Entry', entryLabel: 'ItemID' },
  { id: 6, name: 'MAIL_LOOT_TEMPLATE', category: 'loot', description: 'Anexo de e-mail', groupLabel: 'Mail Entry', entryLabel: 'ItemID' },
  { id: 7, name: 'MILLING_LOOT_TEMPLATE', category: 'loot', description: 'Drop ao moer ervas (Inscription)', groupLabel: 'Item Entry', entryLabel: 'ItemID' },
  { id: 8, name: 'PICKPOCKETING_LOOT_TEMPLATE', category: 'loot', description: 'Drop de pickpocket', groupLabel: 'Loot Entry', entryLabel: 'ItemID' },
  { id: 9, name: 'PROSPECTING_LOOT_TEMPLATE', category: 'loot', description: 'Drop ao prospectar minérios', groupLabel: 'Item Entry', entryLabel: 'ItemID' },
  { id: 10, name: 'REFERENCE_LOOT_TEMPLATE', category: 'loot', description: 'Drop em reference_loot_template', groupLabel: 'Reference Entry', entryLabel: 'ItemID' },
  { id: 11, name: 'SKINNING_LOOT_TEMPLATE', category: 'loot', description: 'Drop ao esfolar criatura', groupLabel: 'Loot Entry', entryLabel: 'ItemID' },
  { id: 12, name: 'SPELL_LOOT_TEMPLATE', category: 'loot', description: 'Drop gerado por spell', groupLabel: 'Spell Entry', entryLabel: 'ItemID' },
  { id: 13, name: 'SPELL_IMPLICIT_TARGET', category: 'spell', description: 'Filtra alvos implícitos da spell', groupLabel: 'EffectMask (1/2/4)', entryLabel: 'SpellID' },
  { id: 14, name: 'GOSSIP_MENU', category: 'gossip', description: 'Exibir texto específico em gossip_menu', groupLabel: 'MenuID', entryLabel: 'TextID' },
  { id: 15, name: 'GOSSIP_MENU_OPTION', category: 'gossip', description: 'Exibir opção em gossip_menu_option', groupLabel: 'MenuID', entryLabel: 'OptionID' },
  { id: 16, name: 'CREATURE_TEMPLATE_VEHICLE', category: 'world', description: 'Condição de veículo', groupLabel: '0', entryLabel: 'CreatureEntry' },
  { id: 17, name: 'SPELL', category: 'spell', description: 'Pré-requisito para conjurar spell', groupLabel: '0', entryLabel: 'SpellID' },
  { id: 18, name: 'SPELL_CLICK_EVENT', category: 'spell', description: 'Condição para liberar SpellClick no NPC', groupLabel: 'CreatureEntry', entryLabel: 'SpellID' },
  { id: 19, name: 'QUEST_AVAILABLE', category: 'quest', description: 'Quest disponível para aceitar', groupLabel: '0', entryLabel: 'QuestID' },
  { id: 21, name: 'VEHICLE_SPELL', category: 'spell', description: 'Spell de barra de veículo', groupLabel: 'CreatureEntry', entryLabel: 'SpellID' },
  { id: 22, name: 'SMART_EVENT', category: 'smartai', description: 'Condição vinculada a linha de SmartAI', groupLabel: 'Step ID + 1', entryLabel: 'EntryOrGuid', idLabel: 'SourceType (0/1/2/9)' },
  { id: 23, name: 'NPC_VENDOR', category: 'vendor', description: 'Exibir item à venda no npc_vendor', groupLabel: 'CreatureEntry', entryLabel: 'ItemEntry' },
  { id: 24, name: 'SPELL_PROC', category: 'spell', description: 'Condição para proc de spell', groupLabel: '0', entryLabel: 'SpellID' },
  { id: 25, name: 'TERRAIN_SWAP', category: 'world', description: 'Terrain swap dinâmico', groupLabel: '0', entryLabel: 'TerrainSwapMap' },
  { id: 26, name: 'PHASE', category: 'world', description: 'Fase dinâmica por zona/área', groupLabel: 'PhaseID', entryLabel: 'AreaID' }
]

export const CONDITION_TYPES: ReadonlyArray<ConditionTypeMeta> = [
  { id: 0, name: 'CONDITION_NONE', description: 'Sempre verdadeiro (ou referência se < 0)' },
  { id: 1, name: 'CONDITION_AURA', description: 'Possui uma aura ativa', valueLabels: ['SpellID', 'EffectIndex (0..2)'] },
  { id: 2, name: 'CONDITION_ITEM', description: 'Possui item no inventário', valueLabels: ['ItemEntry', 'Count', 'InBank (0/1)'] },
  { id: 3, name: 'CONDITION_ITEM_EQUIPPED', description: 'Está com o item equipado', valueLabels: ['ItemEntry'] },
  { id: 4, name: 'CONDITION_ZONEID', description: 'Está na zona (ZoneID)', valueLabels: ['ZoneID'] },
  { id: 5, name: 'CONDITION_REPUTATION_RANK', description: 'Rank de reputação mínimo/mask', valueLabels: ['FactionID', 'RankMask'] },
  { id: 6, name: 'CONDITION_TEAM', description: 'Facção do jogador (469=Alliance / 67=Horde)', valueLabels: ['TeamID (469 / 67)'] },
  { id: 7, name: 'CONDITION_SKILL', description: 'Possui skill com nível mínimo', valueLabels: ['SkillID', 'SkillValue'] },
  { id: 8, name: 'CONDITION_QUESTREWARDED', description: 'Já completou e entregou a quest', valueLabels: ['QuestID'] },
  { id: 9, name: 'CONDITION_QUESTTAKEN', description: 'Está com a quest ativa no log', valueLabels: ['QuestID'] },
  { id: 10, name: 'CONDITION_DRUNKENSTATE', description: 'Estado de embriaguez', valueLabels: ['DrunkenState (0..3)'] },
  { id: 11, name: 'CONDITION_WORLD_STATE', description: 'Valor de uma WorldState', valueLabels: ['WorldStateID', 'Value'] },
  { id: 12, name: 'CONDITION_ACTIVE_EVENT', description: 'Game Event está ativo', valueLabels: ['EventEntry'] },
  { id: 13, name: 'CONDITION_INSTANCE_INFO', description: 'Estado/dados de instância', valueLabels: ['Entry', 'Data', 'Type'] },
  { id: 14, name: 'CONDITION_QUEST_NONE', description: 'Não aceitou nem completou a quest', valueLabels: ['QuestID'] },
  { id: 15, name: 'CONDITION_CLASS', description: 'Classe permitida (Bitmask)', valueLabels: ['ClassMask'] },
  { id: 16, name: 'CONDITION_RACE', description: 'Raça permitida (Bitmask)', valueLabels: ['RaceMask'] },
  { id: 17, name: 'CONDITION_ACHIEVEMENT', description: 'Possui conquista (Achievement)', valueLabels: ['AchievementID'] },
  { id: 18, name: 'CONDITION_TITLE', description: 'Possui título', valueLabels: ['TitleID'] },
  { id: 19, name: 'CONDITION_SPAWNMASK', description: 'SpawnMask da dificuldade atual', valueLabels: ['SpawnMask'] },
  { id: 20, name: 'CONDITION_GENDER', description: 'Gênero (0=Male / 1=Female / 2=None)', valueLabels: ['Gender'] },
  { id: 21, name: 'CONDITION_UNIT_STATE', description: 'UnitState ativo', valueLabels: ['UnitState'] },
  { id: 22, name: 'CONDITION_MAPID', description: 'Está no mapa (MapID)', valueLabels: ['MapID'] },
  { id: 23, name: 'CONDITION_AREAID', description: 'Está na área (AreaID)', valueLabels: ['AreaID'] },
  { id: 24, name: 'CONDITION_CREATURE_TYPE', description: 'CreatureType do alvo', valueLabels: ['CreatureType'] },
  { id: 25, name: 'CONDITION_SPELL', description: 'Conhece a spell', valueLabels: ['SpellID'] },
  { id: 26, name: 'CONDITION_PHASEMASK', description: 'PhaseMask atual', valueLabels: ['PhaseMask'] },
  { id: 27, name: 'CONDITION_LEVEL', description: 'Comparação de nível', valueLabels: ['Level', 'Comparision (0=EQ/1=GT/2=LT/3=GTE/4=LTE)'] },
  { id: 28, name: 'CONDITION_QUEST_COMPLETE', description: 'Objetivos da quest completos (pronta para entrega)', valueLabels: ['QuestID'] },
  { id: 29, name: 'CONDITION_NEAR_CREATURE', description: 'Criatura próxima', valueLabels: ['CreatureEntry', 'Distance', 'Alive (0/1)'] },
  { id: 30, name: 'CONDITION_NEAR_GAMEOBJECT', description: 'GameObject próximo', valueLabels: ['GameObjectEntry', 'Distance'] },
  { id: 31, name: 'CONDITION_OBJECT_ENTRY_GUID', description: 'Filtra TypeID + Entry/GUID do alvo', valueLabels: ['TypeID (3=Unit/4=Player/5=GO)', 'Entry', 'GUID'] },
  { id: 32, name: 'CONDITION_TYPE_MASK', description: 'TypeMask do alvo', valueLabels: ['TypeMask'] },
  { id: 33, name: 'CONDITION_RELATION_TO', description: 'Relação com outro alvo', valueLabels: ['Target', 'RelationType'] },
  { id: 34, name: 'CONDITION_REACTION_TO', description: 'Reação de reputação com alvo', valueLabels: ['Target', 'RankMask'] },
  { id: 35, name: 'CONDITION_DISTANCE_TO', description: 'Distância até outro alvo', valueLabels: ['Target', 'Distance', 'Comparision'] },
  { id: 36, name: 'CONDITION_ALIVE', description: 'Alvo está vivo', valueLabels: [] },
  { id: 37, name: 'CONDITION_HP_VAL', description: 'HP numérico do alvo', valueLabels: ['HP', 'Comparision'] },
  { id: 38, name: 'CONDITION_HP_PCT', description: 'HP % do alvo', valueLabels: ['Percent (%)', 'Comparision'] },
  { id: 42, name: 'CONDITION_STAND_STATE', description: 'StandState (0=Stand / 1=Sit)', valueLabels: ['StateType', 'ExactState'] },
  { id: 47, name: 'CONDITION_QUEST_OBJECTIVE_PROGRESS', description: 'Progresso de objetivo de quest', valueLabels: ['QuestID', 'ObjectiveIndex', 'Count'] }
]

const SOURCE_MAP = new Map(CONDITION_SOURCE_TYPES.map((s) => [s.id, s]))
const CONDITION_MAP = new Map(CONDITION_TYPES.map((c) => [c.id, c]))

export function getConditionSourceMeta(id: string | number): ConditionSourceTypeMeta | undefined {
  const num = Number(id)
  return Number.isInteger(num) ? SOURCE_MAP.get(num) : undefined
}

export function getConditionTypeMeta(id: string | number): ConditionTypeMeta | undefined {
  const num = Number(id)
  return Number.isInteger(num) ? CONDITION_MAP.get(num) : undefined
}

export function summarizeConditionExpression(input: {
  conditionType: string | number
  negativeCondition: string | number
  value1: string | number
  value2: string | number
  value3: string | number
}): string {
  const typeId = Number(input.conditionType)
  const neg = Number(input.negativeCondition) === 1
  if (Number.isInteger(typeId) && typeId < 0) {
    return `${neg ? 'NOT ' : ''}REF(${Math.abs(typeId)})`
  }
  const meta = getConditionTypeMeta(typeId)
  const label = meta ? meta.name.replace('CONDITION_', '') : `COND_${input.conditionType || '0'}`
  const vals = [input.value1, input.value2, input.value3]
    .map((v) => String(v ?? '0').trim())
    .filter((v, idx) => idx === 0 || (v !== '' && v !== '0'))
  return `${neg ? 'NOT ' : ''}${label}(${vals.join(', ')})`
}
