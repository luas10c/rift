import type { SmartAiRow } from './smartai-sql'

export type SmartParamLabels = readonly [string?, string?, string?, string?, string?, string?]

export type SmartTypeDef = {
  id: number
  name: string
  description: string
  paramLabels?: SmartParamLabels
}

export type SmartTargetDef = {
  id: number
  name: string
  description: string
  paramLabels?: readonly [string?, string?, string?, string?]
  usesCoordinates?: boolean
}

export const SMART_EVENTS: ReadonlyArray<SmartTypeDef> = [
  { id: 0, name: 'UPDATE_IC', description: 'Timer enquanto em combate', paramLabels: ['InitialMin (ms)', 'InitialMax (ms)', 'RepeatMin (ms)', 'RepeatMax (ms)'] },
  { id: 1, name: 'UPDATE_OOC', description: 'Timer fora de combate (ou em ActionList)', paramLabels: ['InitialMin (ms)', 'InitialMax (ms)', 'RepeatMin (ms)', 'RepeatMax (ms)'] },
  { id: 2, name: 'HEALTH_PCT', description: 'Quando HP fica entre Min% e Max%', paramLabels: ['HPMin (%)', 'HPMax (%)', 'RepeatMin (ms)', 'RepeatMax (ms)'] },
  { id: 3, name: 'MANA_PCT', description: 'Quando Mana fica entre Min% e Max%', paramLabels: ['ManaMin (%)', 'ManaMax (%)', 'RepeatMin (ms)', 'RepeatMax (ms)'] },
  { id: 4, name: 'AGGRO', description: 'Ao entrar em combate (Aggro)' },
  { id: 5, name: 'KILL', description: 'Ao matar um alvo', paramLabels: ['CooldownMin (ms)', 'CooldownMax (ms)', 'PlayerOnly (0/1)', 'CreatureEntry'] },
  { id: 6, name: 'DEATH', description: 'Ao morrer' },
  { id: 7, name: 'EVADE', description: 'Ao dar Evade / resetar combate' },
  { id: 8, name: 'SPELLHIT', description: 'Ao receber uma spell', paramLabels: ['SpellID', 'SchoolMask', 'CooldownMin (ms)', 'CooldownMax (ms)'] },
  { id: 9, name: 'RANGE', description: 'Alvo entra em distância Min–Max', paramLabels: ['MinDist', 'MaxDist', 'RepeatMin (ms)', 'RepeatMax (ms)'] },
  { id: 10, name: 'OOC_LOS', description: 'Line of Sight fora de combate', paramLabels: ['NoHostile (0/1)', 'MaxRange', 'CooldownMin (ms)', 'CooldownMax (ms)', 'PlayerOnly (0/1)'] },
  { id: 11, name: 'RESPAWN', description: 'Ao spawnar / respawnar', paramLabels: ['Type (0=All/1=Map/2=Area)', 'MapID', 'ZoneID'] },
  { id: 12, name: 'TARGET_HEALTH_PCT', description: 'HP do alvo entre Min% e Max%', paramLabels: ['HPMin (%)', 'HPMax (%)', 'RepeatMin (ms)', 'RepeatMax (ms)'] },
  { id: 13, name: 'VICTIM_CASTING', description: 'Quando o alvo está conjurando', paramLabels: ['RepeatMin (ms)', 'RepeatMax (ms)', 'SpellID (0=Any)'] },
  { id: 14, name: 'FRIENDLY_HEALTH', description: 'Aliado próximo com HP baixo', paramLabels: ['HPDeficit', 'Radius', 'RepeatMin (ms)', 'RepeatMax (ms)'] },
  { id: 17, name: 'SUMMONED_UNIT', description: 'Quando sumona uma criatura', paramLabels: ['CreatureEntry (0=Any)', 'CooldownMin (ms)', 'CooldownMax (ms)'] },
  { id: 19, name: 'ACCEPTED_QUEST', description: 'Ao aceitar uma quest nesta entidade', paramLabels: ['QuestID (0=Any)'] },
  { id: 20, name: 'REWARD_QUEST', description: 'Ao entregar/completar uma quest', paramLabels: ['QuestID (0=Any)'] },
  { id: 21, name: 'REACHED_HOME', description: 'Ao chegar no ponto de origem (Home)' },
  { id: 22, name: 'RECEIVE_EMOTE', description: 'Ao receber um emote de jogador', paramLabels: ['EmoteID', 'CooldownMin (ms)', 'CooldownMax (ms)', 'Condition'] },
  { id: 23, name: 'HAS_AURA', description: 'Enquanto possuir uma aura', paramLabels: ['SpellID', 'Stacks', 'RepeatMin (ms)', 'RepeatMax (ms)'] },
  { id: 25, name: 'RESET', description: 'Ao spawnar ou dar evade (Reset)' },
  { id: 26, name: 'IC_LOS', description: 'Line of Sight em combate', paramLabels: ['NoHostile (0/1)', 'MaxRange', 'CooldownMin (ms)', 'CooldownMax (ms)', 'PlayerOnly (0/1)'] },
  { id: 31, name: 'SPELLHIT_TARGET', description: 'Ao acertar uma spell em um alvo', paramLabels: ['SpellID', 'SchoolMask', 'CooldownMin (ms)', 'CooldownMax (ms)'] },
  { id: 32, name: 'DAMAGED', description: 'Ao sofrer dano', paramLabels: ['MinDmg', 'MaxDmg', 'RepeatMin (ms)', 'RepeatMax (ms)'] },
  { id: 34, name: 'MOVEMENTINFORM', description: 'Ao concluir movimento', paramLabels: ['MovementType (0=Any)', 'PointID'] },
  { id: 37, name: 'AI_INIT', description: 'Na inicialização da AI' },
  { id: 38, name: 'DATA_SET', description: 'Quando SetData(Field, Value) é chamado', paramLabels: ['Field', 'Value', 'CooldownMin (ms)', 'CooldownMax (ms)'] },
  { id: 40, name: 'WAYPOINT_REACHED', description: 'Ao atingir ponto de Waypoint', paramLabels: ['PointID (0=Any)', 'PathID (0=Any)'] },
  { id: 46, name: 'AREATRIGGER_ONTRIGGER', description: 'Ao jogador entrar no AreaTrigger' },
  { id: 52, name: 'TEXT_OVER', description: 'Quando uma fala (creature_text) termina', paramLabels: ['GroupID', 'CreatureEntry (0=Any)'] },
  { id: 54, name: 'JUST_SUMMONED', description: 'Logo após esta entidade ser sumonada' },
  { id: 58, name: 'WAYPOINT_ENDED', description: 'Ao finalizar um caminho de Waypoint', paramLabels: ['PointID (0=Any)', 'PathID (0=Any)'] },
  { id: 60, name: 'UPDATE', description: 'Timer independente de combate', paramLabels: ['InitialMin (ms)', 'InitialMax (ms)', 'RepeatMin (ms)', 'RepeatMax (ms)'] },
  { id: 61, name: 'LINK', description: 'Encadeado pelo evento anterior (via Link)' },
  { id: 62, name: 'GOSSIP_SELECT', description: 'Ao selecionar opção de Gossip', paramLabels: ['MenuID', 'OptionID'] },
  { id: 64, name: 'GOSSIP_HELLO', description: 'Ao abrir conversa (Gossip Hello)', paramLabels: ['Filter (0=Any/1=NoGossip/2=HasGossip)'] },
  { id: 70, name: 'GO_STATE_CHANGED', description: 'Quando estado do GameObject muda', paramLabels: ['State'] },
  { id: 71, name: 'GO_EVENT_INFORM', description: 'Evento interno do GameObject', paramLabels: ['EventID'] },
  { id: 73, name: 'ACTION_DONE', description: 'Quando Timed ActionList termina', paramLabels: ['EventID'] },
  { id: 74, name: 'ON_SPELLCLICK', description: 'Ao jogador clicar via spellclick' },
  { id: 75, name: 'DISTANCE_CREATURE', description: 'Distância para outra criatura', paramLabels: ['GUID', 'Entry', 'Distance', 'Repeat (ms)'] },
  { id: 77, name: 'COUNTER_SET', description: 'Quando um contador atinge valor', paramLabels: ['CounterID', 'Value', 'CooldownMin (ms)', 'CooldownMax (ms)'] }
]

export const SMART_ACTIONS: ReadonlyArray<SmartTypeDef> = [
  { id: 0, name: 'NONE', description: 'Nenhuma ação' },
  { id: 1, name: 'TALK', description: 'Falar linha de creature_text', paramLabels: ['TextGroupID', 'Duration (ms)', 'UseTalkTarget (0/1)'] },
  { id: 2, name: 'SET_FACTION', description: 'Alterar facção', paramLabels: ['FactionID (0=Reset)'] },
  { id: 3, name: 'MORPH_TO_ENTRY_OR_MODEL', description: 'Alterar aparência (Entry ou ModelID)', paramLabels: ['CreatureEntry', 'ModelID'] },
  { id: 4, name: 'SOUND', description: 'Tocar som', paramLabels: ['SoundID', 'OnlySelf (0/1)'] },
  { id: 5, name: 'PLAY_EMOTE', description: 'Executar emote único', paramLabels: ['EmoteID'] },
  { id: 11, name: 'CAST', description: 'Conjurar spell', paramLabels: ['SpellID', 'CastFlags', 'TriggerFlags'] },
  { id: 12, name: 'SUMMON_CREATURE', description: 'Sumonar criatura', paramLabels: ['CreatureEntry', 'SummonType', 'Duration (ms)', 'AttackInvoker (0/1)'] },
  { id: 17, name: 'SET_EMOTE_STATE', description: 'Definir emote contínuo', paramLabels: ['EmoteID'] },
  { id: 20, name: 'SET_ACTIVE', description: 'Manter grid ativo', paramLabels: ['Active (0/1)'] },
  { id: 22, name: 'SET_EVENT_PHASE', description: 'Definir fase do SmartAI', paramLabels: ['Phase'] },
  { id: 23, name: 'INC_EVENT_PHASE', description: 'Incrementar/decrementar fase', paramLabels: ['Increment', 'Decrement'] },
  { id: 24, name: 'EVADE', description: 'Forçar Evade' },
  { id: 25, name: 'FLEE_FOR_ASSIST', description: 'Fugir para chamar ajuda', paramLabels: ['WithEmote (0/1)'] },
  { id: 28, name: 'REMOVEAURASFROMSPELL', description: 'Remover auras de uma spell', paramLabels: ['SpellID (0=All)', 'Charges'] },
  { id: 29, name: 'FOLLOW', description: 'Seguir o alvo', paramLabels: ['Distance', 'Angle', 'EndCreatureEntry', 'Credit', 'CreditType'] },
  { id: 33, name: 'KILL_UNIT', description: 'Matar alvo / KillCredit' },
  { id: 41, name: 'FORCE_DESPAWN', description: 'Despawnar após delay', paramLabels: ['Delay (ms)', 'RespawnTimer (s)'] },
  { id: 45, name: 'SET_DATA', description: 'Enviar SetData(Field, Data) ao alvo', paramLabels: ['Field', 'Data'] },
  { id: 48, name: 'SET_REACT_STATE', description: 'Definir ReactState (0=Passive/1=Def/2=Agg)', paramLabels: ['ReactState'] },
  { id: 50, name: 'SUMMON_GO', description: 'Sumonar GameObject', paramLabels: ['GameObjectEntry', 'DespawnTime (ms)', 'SummonType'] },
  { id: 53, name: 'WP_START', description: 'Iniciar rota de Waypoint', paramLabels: ['Run (0/1)', 'PathID', 'CanRepeat (0/1)', 'QuestID', 'DespawnTime (ms)', 'ReactState'] },
  { id: 54, name: 'WP_PAUSE', description: 'Pausar Waypoint', paramLabels: ['Duration (ms)'] },
  { id: 55, name: 'WP_STOP', description: 'Parar Waypoint', paramLabels: ['DespawnTime (ms)', 'QuestID', 'Fail (0/1)'] },
  { id: 64, name: 'STORE_TARGET_LIST', description: 'Salvar alvo(s) em variável', paramLabels: ['VarID'] },
  { id: 69, name: 'MOVE_TO_POS', description: 'Mover até coordenadas do Target', paramLabels: ['PointID', 'Transport (0/1)', 'DisablePathfinding (0/1)', 'ContactDistance'] },
  { id: 75, name: 'ADD_AURA', description: 'Aplicar aura no alvo', paramLabels: ['SpellID'] },
  { id: 80, name: 'CALL_TIMED_ACTIONLIST', description: 'Executar Timed ActionList (source_type=9)', paramLabels: ['ActionListID', 'TimerUpdateType (0=OOC/1=IC/2=Always)', 'AllowOverride (0/1)'] },
  { id: 81, name: 'SET_NPC_FLAG', description: 'Definir NPC Flags', paramLabels: ['NpcFlags'] },
  { id: 85, name: 'CROSS_CAST', description: 'Alvo conjura spell em outro alvo', paramLabels: ['SpellID', 'CastFlags', 'CasterTargetType', 'CasterParam1', 'CasterParam2', 'CasterParam3'] },
  { id: 87, name: 'CALL_RANDOM_TIMED_ACTIONLIST', description: 'Sortear entre ActionLists', paramLabels: ['ID1', 'ID2', 'ID3', 'ID4', 'ID5', 'ID6'] },
  { id: 90, name: 'SET_UNIT_FLAG', description: 'Adicionar Unit Flags', paramLabels: ['Flags', 'Type (0=Flags/1=Flags2)'] },
  { id: 91, name: 'REMOVE_UNIT_FLAG', description: 'Remover Unit Flags', paramLabels: ['Flags', 'Type (0=Flags/1=Flags2)'] },
  { id: 97, name: 'CALL_AREAEXPLOREDOREVENTHAPPENS', description: 'Completar objetivo de quest no jogador', paramLabels: ['QuestID'] },
  { id: 101, name: 'SET_HOME_POS', description: 'Atualizar posição Home' },
  { id: 111, name: 'GAMEOBJECT_SET_STATE', description: 'Alterar estado do GameObject', paramLabels: ['State'] },
  { id: 113, name: 'START_CLOSEST_WAYPOINT', description: 'Iniciar waypoint mais próximo', paramLabels: ['WP1', 'WP2', 'WP3', 'WP4', 'WP5', 'WP6'] }
]

export const SMART_TARGETS: ReadonlyArray<SmartTargetDef> = [
  { id: 0, name: 'NONE', description: 'Nenhum alvo' },
  { id: 1, name: 'SELF', description: 'A própria entidade' },
  { id: 2, name: 'VICTIM', description: 'Alvo atual de ataque (Victim)' },
  { id: 3, name: 'HOSTILE_SECOND_AGGRO', description: '2º na lista de aggro', paramLabels: ['MaxDist', 'PlayerOnly', 'PowerType', 'MissingAura'] },
  { id: 4, name: 'HOSTILE_LAST_AGGRO', description: 'Último na lista de aggro', paramLabels: ['MaxDist', 'PlayerOnly', 'PowerType', 'MissingAura'] },
  { id: 5, name: 'HOSTILE_RANDOM', description: 'Alvo hostil aleatório', paramLabels: ['MaxDist', 'PlayerOnly', 'PowerType', 'MissingAura'] },
  { id: 6, name: 'HOSTILE_RANDOM_NOT_TOP', description: 'Alvo aleatório exceto o tank', paramLabels: ['MaxDist', 'PlayerOnly', 'PowerType', 'MissingAura'] },
  { id: 7, name: 'ACTION_INVOKER', description: 'Quem disparou o evento (Player/Unit)' },
  { id: 8, name: 'POSITION', description: 'Posição fixa (x, y, z, o)', usesCoordinates: true },
  { id: 9, name: 'CREATURE_RANGE', description: 'Criaturas em alcance', paramLabels: ['CreatureEntry', 'MinDist', 'MaxDist'] },
  { id: 10, name: 'CREATURE_GUID', description: 'Criatura por GUID', paramLabels: ['SpawnGUID', 'CreatureEntry'] },
  { id: 11, name: 'CREATURE_DISTANCE', description: 'Criaturas até distância', paramLabels: ['CreatureEntry', 'MaxDist'] },
  { id: 12, name: 'STORED', description: 'Alvo salvo em STORE_TARGET_LIST', paramLabels: ['VarID'] },
  { id: 13, name: 'GAMEOBJECT_RANGE', description: 'GameObjects em alcance', paramLabels: ['GameObjectEntry', 'MinDist', 'MaxDist'] },
  { id: 14, name: 'GAMEOBJECT_GUID', description: 'GameObject por GUID', paramLabels: ['SpawnGUID', 'GameObjectEntry'] },
  { id: 15, name: 'GAMEOBJECT_DISTANCE', description: 'GameObjects até distância', paramLabels: ['GameObjectEntry', 'MaxDist'] },
  { id: 16, name: 'INVOKER_PARTY', description: 'Grupo do Action Invoker' },
  { id: 17, name: 'PLAYER_RANGE', description: 'Jogadores em alcance', paramLabels: ['MinDist', 'MaxDist'] },
  { id: 18, name: 'PLAYER_DISTANCE', description: 'Jogadores até distância', paramLabels: ['MaxDist'] },
  { id: 19, name: 'CLOSEST_CREATURE', description: 'Criatura mais próxima', paramLabels: ['CreatureEntry', 'MaxDist', 'Dead (0/1)'] },
  { id: 20, name: 'CLOSEST_GAMEOBJECT', description: 'GameObject mais próximo', paramLabels: ['GameObjectEntry', 'MaxDist'] },
  { id: 21, name: 'CLOSEST_PLAYER', description: 'Jogador mais próximo', paramLabels: ['MaxDist'] },
  { id: 23, name: 'OWNER_OR_SUMMONER', description: 'Dono ou invocador da criatura', paramLabels: ['IsCharmer (0/1)'] },
  { id: 25, name: 'CLOSEST_FRIENDLY', description: 'Aliado mais próximo', paramLabels: ['MaxDist', 'PlayerOnly (0/1)'] },
  { id: 26, name: 'CLOSEST_ENEMY', description: 'Inimigo mais próximo', paramLabels: ['MaxDist', 'PlayerOnly (0/1)'] }
]

const EVENT_MAP = new Map(SMART_EVENTS.map((e) => [e.id, e]))
const ACTION_MAP = new Map(SMART_ACTIONS.map((a) => [a.id, a]))
const TARGET_MAP = new Map(SMART_TARGETS.map((t) => [t.id, t]))

export function getSmartEventMeta(id: string | number): SmartTypeDef | undefined {
  const num = Number(id)
  return Number.isInteger(num) ? EVENT_MAP.get(num) : undefined
}

export function getSmartActionMeta(id: string | number): SmartTypeDef | undefined {
  const num = Number(id)
  return Number.isInteger(num) ? ACTION_MAP.get(num) : undefined
}

export function getSmartTargetMeta(id: string | number): SmartTargetDef | undefined {
  const num = Number(id)
  return Number.isInteger(num) ? TARGET_MAP.get(num) : undefined
}

export function getTimedActionListIds(row: SmartAiRow): number[] {
  const actionType = Number(row.action_type)
  if (actionType === 80) {
    const id = Number(row.action_param1)
    return Number.isInteger(id) && id > 0 ? [id] : []
  }
  if (actionType === 87) {
    const keys: Array<keyof SmartAiRow> = [
      'action_param1',
      'action_param2',
      'action_param3',
      'action_param4',
      'action_param5',
      'action_param6'
    ]
    return keys
      .map((key) => Number(row[key]))
      .filter((id) => Number.isInteger(id) && id > 0)
  }
  return []
}

export function getWaypointPathIds(row: SmartAiRow): number[] {
  const actionType = Number(row.action_type)
  if (actionType === 53) {
    const id = Number(row.action_param2)
    return Number.isInteger(id) && id > 0 ? [id] : []
  }
  if (actionType === 113) {
    const keys: Array<keyof SmartAiRow> = [
      'action_param1',
      'action_param2',
      'action_param3',
      'action_param4',
      'action_param5',
      'action_param6'
    ]
    return keys
      .map((key) => Number(row[key]))
      .filter((id) => Number.isInteger(id) && id > 0)
  }
  return []
}

export function summarizeSmartAiRow(row: SmartAiRow): {
  eventLabel: string
  actionLabel: string
  targetLabel: string
} {
  const ev = getSmartEventMeta(row.event_type)
  const act = getSmartActionMeta(row.action_type)
  const tgt = getSmartTargetMeta(row.target_type)
  return {
    eventLabel: ev ? `${ev.id} · ${ev.name}` : `Event #${row.event_type || '0'}`,
    actionLabel: act ? `${act.id} · ${act.name}` : `Action #${row.action_type || '0'}`,
    targetLabel: tgt ? `${tgt.id} · ${tgt.name}` : `Target #${row.target_type || '0'}`
  }
}

export function generateSmartAiComment(entityLabel: string, row: SmartAiRow): string {
  const prefix = entityLabel.trim() || 'Entity'
  const evName = getSmartEventMeta(row.event_type)?.name ?? `EVENT_${row.event_type || '0'}`
  const actName = getSmartActionMeta(row.action_type)?.name ?? `ACTION_${row.action_type || '0'}`
  const tgtName = getSmartTargetMeta(row.target_type)?.name ?? `TARGET_${row.target_type || '0'}`
  return `${prefix} - On ${evName} - ${actName} (${tgtName})`
}
