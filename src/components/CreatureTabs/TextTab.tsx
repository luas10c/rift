import { useTranslation } from 'react-i18next'

import { NumberField } from '#/components/NumberField'
import { SelectField } from '#/components/SelectField'
import { TextField } from '#/components/TextField'
import { DEFAULT_ENGINE, normalizeEngine } from '#/engines'
import { useActiveConnection } from '#/state/connection'
import {
  invalidTextRows,
  mapTextRow,
  textFullSyncStatements,
  textSelectSql,
  type CreatureTextRow
} from '#/utils/creature-text-sql'

import { CreatureRepeatableTabShell, RepeatableCardHeader } from './CreatureRepeatableTabShell'
import { useCreatureRows } from './use-creature-rows'

const TEXT_TYPE_OPTIONS = [
  { value: '12', label: '12 - Say' },
  { value: '14', label: '14 - Yell' },
  { value: '15', label: '15 - Whisper' },
  { value: '16', label: '16 - Emote' },
  { value: '41', label: '41 - Raid Boss Emote' },
  { value: '42', label: '42 - Raid Boss Whisper' }
] as const

const TEXT_RANGE_OPTIONS = [
  { value: '0', label: '0 - Normal' },
  { value: '1', label: '1 - Area' },
  { value: '2', label: '2 - Zone' },
  { value: '3', label: '3 - Map' },
  { value: '4', label: '4 - World' },
  { value: '6', label: '6 - Personal' }
] as const

export function TextTab({ creatureEntry }: { creatureEntry: number | null }) {
  const { t } = useTranslation()
  const activeConnection = useActiveConnection()
  const engine = normalizeEngine(activeConnection.engine ?? DEFAULT_ENGINE)
  const isSkyFire = engine === 'skyfire-548'

  const tab = useCreatureRows<CreatureTextRow>(creatureEntry, {
    query: textSelectSql(engine),
    mapRow: mapTextRow,
    validate: (rows) => invalidTextRows(rows),
    buildStatements: (entry, rows) => textFullSyncStatements(entry, rows, engine),
    feedbackLabel: 'creature_text',
    dirtyScope: { editor: 'creature' },
    createRow: () => ({
      CreatureID: '',
      GroupID: '0',
      ID: '0',
      Text: '',
      Type: '12',
      Language: '0',
      Probability: '100',
      Emote: '0',
      Duration: '0',
      Sound: '0',
      BroadcastTextId: '0',
      TextRange: '0',
      comment: ''
    })
  })

  return (
    <CreatureRepeatableTabShell
      title="creature_text"
      description={t('entityTabs.creature.text.description')}
      emptyMessage={t('entityTabs.creature.text.emptyMessage')}
      addLabel={t('entityTabs.creature.repeatable.text.add')}
      creatureEntry={creatureEntry}
      rows={tab.rows}
      loading={tab.loading}
      saving={tab.saving}
      error={tab.error}
      dirty={tab.dirty}
      onAddRow={tab.addRow}
      onDeleteRow={tab.deleteRow}
      onReorderRows={tab.reorderRows}
      onSave={() => void tab.save()}
      onRetry={tab.retry}
      renderRow={(row, index) => {
        const n = index + 1
        const id = row._id
        return (
          <div className="flex flex-col gap-2.5 rounded-lg border border-line bg-(--input-background) p-3 pr-10">
            <RepeatableCardHeader
              label={t('entityTabs.creature.repeatable.text.cardLabel', { n })}
              onDuplicate={() => tab.duplicateRow(id)}
            />

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-12">
              <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.text.fields.groupId')}
                </span>
                <NumberField
                  value={row.GroupID}
                  onChange={(e) => tab.updateField(id, 'GroupID', e.target.value)}
                  min={0}
                  max={255}
                  aria-label={`${t('entityTabs.creature.repeatable.text.fields.groupId')} ${n}`}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.text.fields.id')}
                </span>
                <NumberField
                  value={row.ID}
                  onChange={(e) => tab.updateField(id, 'ID', e.target.value)}
                  min={0}
                  max={255}
                  aria-label={`${t('entityTabs.creature.repeatable.text.fields.id')} ${n}`}
                />
              </div>

              <div className="col-span-2 flex flex-col gap-1 sm:col-span-4">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.text.fields.type')}
                </span>
                <SelectField
                  value={row.Type}
                  onValueChange={(value) => tab.updateField(id, 'Type', value)}
                  options={[...TEXT_TYPE_OPTIONS]}
                  aria-label={`${t('entityTabs.creature.repeatable.text.fields.type')} ${n}`}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.text.fields.probability')}
                </span>
                <NumberField
                  value={row.Probability}
                  onChange={(e) => tab.updateField(id, 'Probability', e.target.value)}
                  step={0.1}
                  min={0}
                  max={100}
                  aria-label={`${t('entityTabs.creature.repeatable.text.fields.probability')} ${n}`}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.text.fields.language')}
                </span>
                <NumberField
                  value={row.Language}
                  onChange={(e) => tab.updateField(id, 'Language', e.target.value)}
                  min={0}
                  aria-label={`${t('entityTabs.creature.repeatable.text.fields.language')} ${n}`}
                />
              </div>

              <div className="col-span-2 flex flex-col gap-1 sm:col-span-12">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.text.fields.text')}
                </span>
                <TextField
                  value={row.Text}
                  onChange={(e) => tab.updateField(id, 'Text', e.target.value)}
                  placeholder={t('entityTabs.creature.repeatable.text.fields.textPlaceholder')}
                  aria-label={`${t('entityTabs.creature.repeatable.text.fields.text')} ${n}`}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.text.fields.emote')}
                </span>
                <NumberField
                  value={row.Emote}
                  onChange={(e) => tab.updateField(id, 'Emote', e.target.value)}
                  min={0}
                  aria-label={`${t('entityTabs.creature.repeatable.text.fields.emote')} ${n}`}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.text.fields.duration')}
                </span>
                <NumberField
                  value={row.Duration}
                  onChange={(e) => tab.updateField(id, 'Duration', e.target.value)}
                  min={0}
                  aria-label={`${t('entityTabs.creature.repeatable.text.fields.duration')} ${n}`}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.text.fields.sound')}
                </span>
                <NumberField
                  value={row.Sound}
                  onChange={(e) => tab.updateField(id, 'Sound', e.target.value)}
                  min={0}
                  aria-label={`${t('entityTabs.creature.repeatable.text.fields.sound')} ${n}`}
                />
              </div>

              {!isSkyFire && (
                <>
                  <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                    <span className="text-caption font-medium text-text-muted">
                      {t('entityTabs.creature.repeatable.text.fields.broadcastTextId')}
                    </span>
                    <NumberField
                      value={row.BroadcastTextId}
                      onChange={(e) => tab.updateField(id, 'BroadcastTextId', e.target.value)}
                      min={0}
                      aria-label={`${t('entityTabs.creature.repeatable.text.fields.broadcastTextId')} ${n}`}
                    />
                  </div>

                  <div className="col-span-2 flex flex-col gap-1 sm:col-span-3">
                    <span className="text-caption font-medium text-text-muted">
                      {t('entityTabs.creature.repeatable.text.fields.textRange')}
                    </span>
                    <SelectField
                      value={row.TextRange}
                      onValueChange={(value) => tab.updateField(id, 'TextRange', value)}
                      options={[...TEXT_RANGE_OPTIONS]}
                      aria-label={`${t('entityTabs.creature.repeatable.text.fields.textRange')} ${n}`}
                    />
                  </div>
                </>
              )}

              <div className="col-span-2 flex flex-col gap-1 sm:col-span-12">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.text.fields.comment')}
                </span>
                <TextField
                  value={row.comment}
                  onChange={(e) => tab.updateField(id, 'comment', e.target.value)}
                  placeholder={t('entityTabs.creature.repeatable.text.fields.commentPlaceholder')}
                  aria-label={`${t('entityTabs.creature.repeatable.text.fields.comment')} ${n}`}
                />
              </div>
            </div>
          </div>
        )
      }}
    />
  )
}
