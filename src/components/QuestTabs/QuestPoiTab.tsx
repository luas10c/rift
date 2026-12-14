import { useEffect, useEffectEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { executeQuery } from '#/bridge/database'
import { Button } from '#/components/Button'
import { Dialog } from '#/components/Dialog'
import { ReactComponent as CloseIcon } from '#/assets/x.svg'
import { ReactComponent as CopyIcon } from '#/assets/copy.svg'
import { ReactComponent as PlusIcon } from '#/assets/plus.svg'
import { ReactComponent as TrashIcon } from '#/assets/trash.svg'
import { Scrollable } from '#/components/Scrollable'
import { EntityTabEmptySelection, EntityTabError } from '#/components/CreatureTabs/CreatureTabShell'
import { NumberField } from '#/components/NumberField'
import { toast } from '#/components/Toaster'
import { useRegisterSubTabDirty } from '#/state/editor-dirty'
import { useRegisterEntityQuery } from '#/state/entity-query-registry'
import { cn } from '#/utils/cn'
import {
  questSpawnGoAttachmentsSql,
  buildPolygonAroundSpawns,
  createEmptyPoi,
  createEmptyPoiPoint,
  mapQuestPoiPointRow,
  mapQuestPoiRow,
  nextPoiId,
  nextPoiLocalId,
  nextPointIdx2,
  poiDataSignature,
  questObjectiveSpawnsSql,
  questPoiFullSyncStatements,
  questPoiPointsSelectSql,
  questPoiSelectSql,
  questSpawnCreatureAttachmentsSql,
  resolveQuestPoiSchema,
  validateQuestPoiData,
  type QuestPoiPointRow,
  type QuestPoiRow,
  type QuestRelatedSpawn
} from '#/utils/quest-poi-sql'

import { PoiCanvas } from './PoiCanvas'

const POI_FIELDS: ReadonlyArray<{ key: keyof Omit<QuestPoiRow, '_id'>, label: string, min?: number }> = [
  { key: 'id', label: 'id (Idx1)', min: 0 },
  { key: 'objectiveIndex', label: 'ObjectiveIndex' },
  { key: 'mapId', label: 'MapID', min: 0 },
  { key: 'worldMapAreaId', label: 'WorldMapAreaId', min: 0 },
  { key: 'floor', label: 'Floor', min: 0 },
  { key: 'priority', label: 'Priority', min: 0 },
  { key: 'flags', label: 'Flags', min: 0 },
  { key: 'verifiedBuild', label: 'VerifiedBuild', min: 0 }
]

export function QuestPoiTab({
  questId,
  engine = 'azerothcore-335a',
  objectiveNpcOrGoIds = []
}: {
  questId: number | null
  engine?: string
  objectiveNpcOrGoIds?: ReadonlyArray<number>
}) {
  const { t } = useTranslation()
  const schema = (resolveQuestPoiSchema(engine))
  const visiblePoiFields = (schema.poi.verifiedColumn ? POI_FIELDS : POI_FIELDS.filter((f) => f.key !== 'verifiedBuild'))
  const [pois, setPois] = useState<Array<QuestPoiRow>>([])
  const [points, setPoints] = useState<Array<QuestPoiPointRow>>([])
  const [snapshotSig, setSnapshotSig] = useState(() => poiDataSignature([], []))
  const [selectedPoiLocalId, setSelectedPoiLocalId] = useState<string | null>(null)
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null)

  const [spawns, setSpawns] = useState<Array<QuestRelatedSpawn>>([])
  const [loadingSpawns, setLoadingSpawns] = useState(false)
  const [spawnsLoadedOnce, setSpawnsLoadedOnce] = useState(false)

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [mapModalOpen, setMapModalOpen] = useState(false)

  const currentSig = (poiDataSignature(pois, points))
  const dirty = currentSig !== snapshotSig
  useRegisterSubTabDirty('quest', 'poi', dirty)

  const load = async () => {
    if (questId === null) {
      setPois([])
      setPoints([])
      setSnapshotSig(poiDataSignature([], []))
      setSelectedPoiLocalId(null)
      setSelectedPointId(null)
      setError(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const [poiRes, ptRes] = await Promise.all([
        executeQuery({ query: questPoiSelectSql(engine), values: [questId], limit: 500 }),
        executeQuery({ query: questPoiPointsSelectSql(engine), values: [questId], limit: 2000 })
      ])
      const nextPois = poiRes.rows.map((r) => mapQuestPoiRow(r, Boolean(schema.poi.verifiedColumn)))
      const nextPoints = ptRes.rows.map((r) => mapQuestPoiPointRow(r, Boolean(schema.points.verifiedColumn)))
      setPois(nextPois)
      setPoints(nextPoints)
      setSnapshotSig(poiDataSignature(nextPois, nextPoints))
      setSelectedPoiLocalId(nextPois[0]?._id ?? null)
      setSelectedPointId(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  const loadOnChange = useEffectEvent(load)

  useEffect(() => {
    void loadOnChange()
  }, [engine, questId])

  const loadRelatedSpawns = async () => {
    if (questId === null || loadingSpawns) return
    setLoadingSpawns(true)
    try {
      const objectiveQuery = questObjectiveSpawnsSql(objectiveNpcOrGoIds, engine)
      const queries = [
        executeQuery({ query: questSpawnCreatureAttachmentsSql(engine), values: [questId, questId], limit: 200 }),
        executeQuery({ query: questSpawnGoAttachmentsSql(engine), values: [questId, questId], limit: 200 }),
        objectiveQuery
          ? executeQuery({ query: objectiveQuery.sql, values: objectiveQuery.values, limit: 250 })
          : Promise.resolve({ columns: [], rows: [] })
      ]
      const [creRes, goRes, objRes] = await Promise.allSettled(queries)
      const collected: Array<QuestRelatedSpawn> = []

      if (creRes.status === 'fulfilled') {
        for (const r of creRes.value.rows) {
          collected.push({
            role: r[0] === 'ender' ? 'ender' : 'starter',
            kind: 'creature',
            entry: Number(r[1] ?? 0),
            name: String(r[2] ?? ''),
            mapId: Number(r[3] ?? 0),
            x: Number(r[4] ?? 0),
            y: Number(r[5] ?? 0)
          })
        }
      }
      if (goRes.status === 'fulfilled') {
        for (const r of goRes.value.rows) {
          collected.push({
            role: r[0] === 'ender' ? 'ender' : 'starter',
            kind: 'gameobject',
            entry: Number(r[1] ?? 0),
            name: String(r[2] ?? ''),
            mapId: Number(r[3] ?? 0),
            x: Number(r[4] ?? 0),
            y: Number(r[5] ?? 0)
          })
        }
      }
      if (objRes.status === 'fulfilled') {
        for (const r of objRes.value.rows) {
          collected.push({
            role: 'objective',
            kind: r[1] === 'gameobject' ? 'gameobject' : 'creature',
            entry: Number(r[2] ?? 0),
            name: String(r[3] ?? ''),
            mapId: Number(r[4] ?? 0),
            x: Number(r[5] ?? 0),
            y: Number(r[6] ?? 0)
          })
        }
      }

      setSpawns(collected)
      setSpawnsLoadedOnce(true)
      if (collected.length === 0) {
        toast.info(t('entityTabs.quest.poi.noSpawnsTitle'), {
          description: t('entityTabs.quest.poi.noSpawnsDesc')
        })
      } else {
        toast.success(t('entityTabs.quest.poi.spawnsLoadedTitle', { count: collected.length }), {
          description: t('entityTabs.quest.poi.spawnsLoadedDesc')
        })
      }
    } catch (err) {
      toast.error(t('entityTabs.quest.poi.spawnsError'), { description: err instanceof Error ? err.message : String(err) })
    } finally {
      setLoadingSpawns(false)
    }
  }

  const selectedPoi = (pois.find((p) => p._id === selectedPoiLocalId) ?? pois[0] ?? null)

  const activePoiPoints = selectedPoi
    ? points
        .filter((pt) => pt.idx1 === selectedPoi.id)
        .sort((a, b) => (Number(a.idx2) || 0) - (Number(b.idx2) || 0))
    : []

  const statements = (questId === null ? [] : questPoiFullSyncStatements(questId, pois, points, engine))

  const addPoi = () => {
    const created = createEmptyPoi(pois)
    if (spawns.length > 0) {
      created.mapId = String(spawns[0].mapId)
    }
    setPois((prev) => [...prev, created])
    setSelectedPoiLocalId(created._id)
    setSelectedPointId(null)
  }

  const duplicatePoi = () => {
    if (!selectedPoi) return
    const nextId = nextPoiId(pois)
    const clonedPoi: QuestPoiRow = { ...selectedPoi, _id: nextPoiLocalId(), id: nextId }
    const clonedPoints = points
      .filter((pt) => pt.idx1 === selectedPoi.id)
      .map((pt) => ({ ...pt, _id: nextPoiLocalId(), idx1: nextId }))
    setPois((prev) => [...prev, clonedPoi])
    setPoints((prev) => [...prev, ...clonedPoints])
    setSelectedPoiLocalId(clonedPoi._id)
    setSelectedPointId(null)
  }

  const deletePoi = (poi: QuestPoiRow) => {
    const remaining = pois.filter((p) => p._id !== poi._id)
    setPois(remaining)
    setPoints((prev) => prev.filter((pt) => pt.idx1 !== poi.id))
    if (selectedPoi?._id === poi._id) {
      setSelectedPoiLocalId(remaining[0]?._id ?? null)
      setSelectedPointId(null)
    }
  }

  const updatePoiField = (key: keyof Omit<QuestPoiRow, '_id'>, value: string) => {
    if (!selectedPoi) return
    const prevId = selectedPoi.id
    setPois((prev) => prev.map((p) => (p._id === selectedPoi._id ? { ...p, [key]: value } : p)))
    if (key === 'id' && value !== prevId) {
      setPoints((prev) => prev.map((pt) => (pt.idx1 === prevId ? { ...pt, idx1: value } : pt)))
    }
  }

  const addVertex = (x = 0, y = 0) => {
    if (!selectedPoi) return
    const idx2 = nextPointIdx2(points, selectedPoi.id)
    const created = createEmptyPoiPoint(selectedPoi.id, idx2, String(Math.round(x)), String(Math.round(y)))
    setPoints((prev) => [...prev, created])
    setSelectedPointId(created._id)
  }

  const updatePointField = (pointId: string, key: keyof Omit<QuestPoiPointRow, '_id'>, value: string) => {
    setPoints((prev) => prev.map((pt) => (pt._id === pointId ? { ...pt, [key]: value } : pt)))
  }

  const movePoint = (pointId: string, x: number, y: number) => {
    setPoints((prev) => prev.map((pt) => (
      pt._id === pointId ? { ...pt, x: String(Math.round(x)), y: String(Math.round(y)) } : pt
    )))
  }

  const deletePoint = (pointId: string) => {
    setPoints((prev) => prev.filter((pt) => pt._id !== pointId))
    if (selectedPointId === pointId) setSelectedPointId(null)
  }

  const reindexActivePoints = () => {
    if (!selectedPoi) return
    let counter = 0
    const orderById = new Map<string, string>()
    for (const pt of activePoiPoints) {
      orderById.set(pt._id, String(counter++))
    }
    setPoints((prev) => prev.map((pt) => {
      const next = orderById.get(pt._id)
      return next === undefined ? pt : { ...pt, idx2: next }
    }))
  }

  const generateAreaFromSpawns = () => {
    if (!selectedPoi || spawns.length === 0) return
    const currentMap = Number(selectedPoi.mapId)
    const sameMapSpawns = spawns.filter((s) => s.mapId === currentMap)
    const targetSpawns = sameMapSpawns.length > 0 ? sameMapSpawns : spawns
    const chosenMap = targetSpawns[0].mapId

    const objectives = targetSpawns.filter((s) => s.role === 'objective')
    const pool = objectives.length > 0 ? objectives : targetSpawns
    const polygon = buildPolygonAroundSpawns(pool)
    if (polygon.length === 0) return

    const generatedPoints = polygon.map((coord, index) =>
      createEmptyPoiPoint(selectedPoi.id, String(index), String(coord.x), String(coord.y)))

    setPois((prev) => prev.map((p) => (
      p._id === selectedPoi._id ? { ...p, mapId: String(chosenMap) } : p
    )))
    setPoints((prev) => [
      ...prev.filter((pt) => pt.idx1 !== selectedPoi.id),
      ...generatedPoints
    ])
    setSelectedPointId(generatedPoints[0]?._id ?? null)
  }

  useRegisterEntityQuery(
    'quest',
    'poi',
    dirty && questId !== null && statements.length > 0 && validateQuestPoiData(pois, points, engine).length === 0
      ? {
          table: 'quest_poi',
          entry: questId,
          statements,
          onCommitted: () => {
            void load()
          }
        }
      : null
  )

  if (questId === null) {
    return (
      <EntityTabEmptySelection
        title={t('entityTabs.quest.poi.emptyTitle')}
        description={t('entityTabs.quest.poi.emptyDesc')}
      />
    )
  }

  const mapFilter = selectedPoi && Number.isFinite(Number(selectedPoi.mapId))
    ? Number(selectedPoi.mapId)
    : null

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-(--input-border-color) bg-card px-4 py-3">
        <div>
          <h3 className="text-body font-semibold tracking-wider text-text-muted uppercase">{t('entityTabs.quest.poi.title')}</h3>
          <p className="mt-0.5 text-label text-text-secondary">
            {t('entityTabs.quest.poi.description')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={loadingSpawns}
            onClick={() => void loadRelatedSpawns()}
          >
            {loadingSpawns ? t('entityTabs.quest.poi.loadingSpawns') : spawnsLoadedOnce ? t('entityTabs.quest.poi.reloadSpawns', { count: spawns.length }) : t('entityTabs.quest.poi.importSpawns')}
          </Button>
          {selectedPoi && spawns.length > 0 && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={generateAreaFromSpawns}
            >
              {t('entityTabs.quest.poi.generateArea')}
            </Button>
          )}
          {selectedPoi && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setMapModalOpen(true)}
            >
              {t('entityTabs.quest.poi.enlargedMap')}
            </Button>
          )}
        </div>
      </div>

      <div className="p-4">
        {loading && <p className="py-6 text-center text-body text-text-muted">{t('entityTabs.common.loading')}</p>}
        {!loading && error && <EntityTabError title="quest_poi" error={error} onRetry={() => void load()} />}

        {!loading && !error && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[270px_minmax(0,1fr)]">
            <div className="flex flex-col overflow-hidden rounded-xl border border-(--input-border-color) bg-card">
              <div className="flex items-center justify-between border-b border-(--input-border-color) px-3 py-2.5">
                <span className="text-caption font-semibold tracking-wider text-text-muted uppercase">
                  {`POIs (${pois.length})`}
                </span>
                <button
                  type="button"
                  onClick={addPoi}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-(--input-border-color) bg-(--input-background) px-2 text-label font-medium text-text-muted transition-colors hover:border-accent/40 hover:text-accent"
                >
                  <PlusIcon className="size-3.5" />
                  {t('entityTabs.quest.poi.newPoi')}
                </button>
              </div>

              {pois.length === 0
                ? (
                    <p className="p-6 text-center text-[12.5px] text-text-muted">
                      {t('entityTabs.quest.poi.noPois')}
                    </p>
                  )
                : (
                    <Scrollable className="max-h-120">
                      <div className="divide-y divide-[color-mix(in_srgb,var(--input-border-color)_55%,transparent)]">
                        {pois.map((poi) => {
                          const isSelected = selectedPoi?._id === poi._id
                          const ptsCount = points.filter((pt) => pt.idx1 === poi.id).length
                          return (
                            <div
                              key={poi._id}
                              className={cn(
                                'group flex items-center justify-between gap-2 px-3 py-2.5 transition-colors',
                                isSelected ? 'bg-accent/10' : 'hover:bg-(--input-background)'
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedPoiLocalId(poi._id)
                                  setSelectedPointId(null)
                                }}
                                className="min-w-0 flex-1 text-left focus-visible:outline-none"
                              >
                                <div className="flex items-center gap-2">
                                  <span
                                    className={cn(
                                      'rounded px-1.5 py-0.5 font-mono text-caption font-semibold',
                                      isSelected ? 'bg-accent text-black' : 'bg-primary-dark/35 text-text-muted'
                                    )}
                                  >
                                    {`POI #${poi.id}`}
                                  </span>
                                  <span className="font-mono text-caption text-text-muted">
                                    {`Map ${poi.mapId}`}
                                  </span>
                                </div>
                                <p className="mt-1 text-[11.5px] text-text-secondary">
                                  {`ObjIdx: ${poi.objectiveIndex} · ${t('entityTabs.quest.poi.pointCount', { count: ptsCount })}`}
                                </p>
                              </button>
                              <button
                                type="button"
                                aria-label={t('entityTabs.quest.poi.removePoiAria', { id: poi.id })}
                                onClick={() => deletePoi(poi)}
                                className="flex size-7 shrink-0 items-center justify-center rounded text-text-muted opacity-70 transition-colors group-hover:opacity-100 hover:bg-(--button-ghost-hover-background) hover:text-red-400"
                              >
                                <TrashIcon className="size-3.5" />
                              </button>
                            </div>
                          )
                        })}
                      </div>
                    </Scrollable>
                  )}
            </div>

            {!selectedPoi
              ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-(--input-border-color) p-10 text-center">
                    <p className="text-[13.5px] font-medium text-text-muted">{t('entityTabs.quest.poi.selectOrCreateTitle')}</p>
                    <p className="mt-1 text-label text-text-secondary">
                      {t('entityTabs.quest.poi.selectOrCreateDesc')}
                    </p>
                  </div>
                )
              : (
                  <div className="flex min-w-0 flex-col gap-4">
                    <section className="rounded-xl border border-(--input-border-color) bg-card p-4">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-body font-semibold text-(--color-workbench-foreground)">
                          {`quest_poi #${selectedPoi.id}`}
                        </h4>
                        <button
                          type="button"
                          onClick={duplicatePoi}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-(--input-border-color) bg-(--input-background) px-2.5 text-label text-text-muted transition-colors hover:text-(--color-workbench-foreground)"
                        >
                          <CopyIcon className="size-3.5" />
                          {t('entityTabs.quest.poi.duplicatePoi')}
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        {visiblePoiFields.map(({ key, label, min }) => (
                          <div key={key} className="flex flex-col gap-1">
                            <label htmlFor={`poi-field-${key}`} className="text-[11.5px] font-medium text-text-muted">{label}</label>
                            <NumberField
                              id={`poi-field-${key}`}
                              value={selectedPoi[key]}
                              min={min}
                              onChange={(event) => updatePoiField(key, event.target.value)}
                              className="h-9"
                              aria-label={label}
                            />
                          </div>
                        ))}
                      </div>
                    </section>

                    <PoiCanvas
                      points={activePoiPoints}
                      selectedPointId={selectedPointId}
                      spawns={spawns}
                      mapIdFilter={mapFilter}
                      onSelectPoint={setSelectedPointId}
                      onAddPointAt={(x, y) => addVertex(x, y)}
                      onMovePoint={movePoint}
                      onSelectSpawn={(spawn) => addVertex(spawn.x, spawn.y)}
                      heightClass="h-64"
                    />

                    <section className="rounded-xl border border-(--input-border-color) bg-card p-4">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-body font-semibold text-(--color-workbench-foreground)">
                            {`quest_poi_points (Idx1 = ${selectedPoi.id})`}
                          </h4>
                          <p className="text-[11.5px] text-text-secondary">
                            {t('entityTabs.quest.poi.pointsDesc')}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button type="button" variant="secondary" size="sm" onClick={reindexActivePoints} disabled={activePoiPoints.length === 0}>
                            {t('entityTabs.quest.poi.reorderIdx2')}
                          </Button>
                          <Button type="button" variant="primary" size="sm" onClick={() => addVertex(0, 0)}>
                            {t('entityTabs.quest.poi.addPoint')}
                          </Button>
                        </div>
                      </div>

                      {activePoiPoints.length === 0
                        ? (
                            <p className="rounded-lg border border-dashed border-(--input-border-color) p-5 text-center text-[12.5px] text-text-secondary">
                              {t('entityTabs.quest.poi.noPoints')}
                            </p>
                          )
                        : (
                            <Scrollable orientation="both" className="max-h-64 rounded-lg border border-(--input-border-color)">
                              <table aria-label={t('entityTabs.quest.poi.pointsTableAria')} className="w-full min-w-115 border-collapse text-body">
                                <thead>
                                  <tr className="border-b border-(--input-border-color)">
                                    <th scope="col" className="h-9 w-24 px-2.5 text-left text-label font-semibold text-text-muted">Idx2</th>
                                    <th scope="col" className="h-9 px-2.5 text-left text-label font-semibold text-text-muted">X</th>
                                    <th scope="col" className="h-9 px-2.5 text-left text-label font-semibold text-text-muted">Y</th>
                                    {schema.points.verifiedColumn && (
                                      <th scope="col" className="h-9 w-28 px-2.5 text-left text-label font-semibold text-text-muted">VerifiedBuild</th>
                                    )}
                                    <th scope="col" className="h-9 w-12 px-2"><span className="sr-only">{t('entityTabs.quest.attachments.remove')}</span></th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {activePoiPoints.map((pt) => {
                                    const active = pt._id === selectedPointId
                                    return (
                                      <tr
                                        key={pt._id}
                                        onFocus={() => setSelectedPointId(pt._id)}
                                        className={cn(
                                          'border-b border-[color-mix(in_srgb,var(--input-border-color)_55%,transparent)] last:border-0',
                                          active && 'bg-accent/10'
                                        )}
                                      >
                                        <td className="px-2 py-1.5">
                                          <NumberField
                                            value={pt.idx2}
                                            min={0}
                                            onChange={(event) => updatePointField(pt._id, 'idx2', event.target.value)}
                                            className="h-8"
                                            aria-label="Idx2"
                                          />
                                        </td>
                                        <td className="px-2 py-1.5">
                                          <NumberField
                                            value={pt.x}
                                            onChange={(event) => updatePointField(pt._id, 'x', event.target.value)}
                                            className="h-8"
                                            aria-label="X"
                                          />
                                        </td>
                                        <td className="px-2 py-1.5">
                                          <NumberField
                                            value={pt.y}
                                            onChange={(event) => updatePointField(pt._id, 'y', event.target.value)}
                                            className="h-8"
                                            aria-label="Y"
                                          />
                                        </td>
                                        {schema.points.verifiedColumn && (
                                          <td className="px-2 py-1.5">
                                            <NumberField
                                              value={pt.verifiedBuild}
                                              min={0}
                                              onChange={(event) => updatePointField(pt._id, 'verifiedBuild', event.target.value)}
                                              className="h-8"
                                              aria-label="VerifiedBuild"
                                            />
                                          </td>
                                        )}
                                        <td className="px-2 py-1.5 text-center">
                                          <button
                                            type="button"
                                            aria-label={t('entityTabs.quest.poi.removePointAria', { idx: pt.idx2 })}
                                            onClick={(event) => {
                                              event.stopPropagation()
                                              deletePoint(pt._id)
                                            }}
                                            className="inline-flex size-7 items-center justify-center rounded text-text-muted transition-colors hover:bg-(--button-ghost-hover-background) hover:text-red-400"
                                          >
                                            <TrashIcon className="size-3.5" />
                                          </button>
                                        </td>
                                      </tr>
                                    )
                                  })}
                                </tbody>
                              </table>
                            </Scrollable>
                          )}
                    </section>
                  </div>
                )}
          </div>
        )}
      </div>

      <Dialog.Root open={mapModalOpen && selectedPoi !== null} onOpenChange={setMapModalOpen}>
        <Dialog.Overlay />
        <Dialog.Content className="max-w-5xl">
          <div className="flex items-center justify-between gap-4 border-b border-(--input-border-color) px-5 py-3.5">
            <div>
              <Dialog.Title className="text-[15px] font-semibold text-(--color-workbench-foreground)">
                {selectedPoi ? t('entityTabs.quest.poi.modalTitle', { id: selectedPoi.id, mapId: selectedPoi.mapId }) : 'Quest POI'}
              </Dialog.Title>
              <Dialog.Description className="text-label text-text-muted">
                {t('entityTabs.quest.poi.modalDesc')}
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label={t('common.close')}
              className="inline-flex size-8 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground)"
            >
              <CloseIcon className="size-4" />
            </Dialog.Close>
          </div>

          <div className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_260px]">
            <PoiCanvas
              points={activePoiPoints}
              selectedPointId={selectedPointId}
              spawns={spawns}
              mapIdFilter={mapFilter}
              onSelectPoint={setSelectedPointId}
              onAddPointAt={(x, y) => addVertex(x, y)}
              onMovePoint={movePoint}
              onSelectSpawn={(spawn) => addVertex(spawn.x, spawn.y)}
              heightClass="h-[54vh]"
            />

            <div className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-(--input-border-color) bg-card">
              <div className="flex items-center justify-between border-b border-(--input-border-color) px-3 py-2">
                <span className="text-caption font-semibold text-text-muted uppercase">
                  {t('entityTabs.quest.poi.verticesCount', { count: activePoiPoints.length })}
                </span>
                <button
                  type="button"
                  onClick={() => addVertex(0, 0)}
                  className="rounded border border-(--input-border-color) bg-(--input-background) px-2 py-0.5 text-[11.5px] text-text-muted hover:text-(--color-workbench-foreground)"
                >
                  {t('entityTabs.quest.poi.addPoint')}
                </button>
              </div>
              <Scrollable className="max-h-[48vh] flex-1">
                <div className="divide-y divide-[color-mix(in_srgb,var(--input-border-color)_55%,transparent)]">
                  {activePoiPoints.map((pt) => {
                    const active = pt._id === selectedPointId
                    return (
                      <div
                        key={pt._id}
                        className={cn('flex items-center justify-between gap-2 px-3 py-2 text-label', active && 'bg-accent/10')}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedPointId(pt._id)}
                          className="min-w-0 flex-1 text-left font-mono focus-visible:outline-none"
                        >
                          <span className="font-semibold text-accent">{`#${pt.idx2}`}</span>
                          {' '}
                          <span className="text-(--color-workbench-foreground)">{`(${pt.x}, ${pt.y})`}</span>
                        </button>
                        <button
                          type="button"
                          aria-label={t('entityTabs.quest.poi.removeVertexAria', { idx: pt.idx2 })}
                          onClick={() => deletePoint(pt._id)}
                          className="text-text-muted hover:text-red-400"
                        >
                          <TrashIcon className="size-3.5" />
                        </button>
                      </div>
                    )
                  })}
                </div>
              </Scrollable>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Root>
    </div>
  )
}
