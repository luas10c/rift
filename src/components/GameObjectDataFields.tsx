import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as ChevronDownIcon } from '#/assets/chevron-down.svg'
import { ReactComponent as ChevronUpIcon } from '#/assets/chevron-up.svg'
import { FormField } from '#/components/FormField'
import { SpellIdField } from '#/components/SpellIdField'
import { getGameObjectDataHint, getGameObjectDataLabel } from '#/utils/gameobject-data-labels'

function isSpellHint(hint: string | undefined): boolean {
  if (!hint) return false
  const lower = hint.toLowerCase()
  return lower === 'spell' || lower === 'spellid' || lower === 'spellid1' || lower === 'spellid2'
}

export interface GameObjectDataFieldsProps {
  goType: string
  visibleDataFields: ReadonlyArray<number>
  form: Record<string, string>
  snapshot: Record<string, string>
  showColumnNames: boolean
  onChangeField: (key: string, value: string) => void
  renderNumberField: (key: string, label: string) => ReactNode
}

export function GameObjectDataFields({
  goType,
  visibleDataFields,
  form,
  snapshot,
  showColumnNames,
  onChangeField,
  renderNumberField
}: GameObjectDataFieldsProps) {
  const { t } = useTranslation()
  const [showUnused, setShowUnused] = useState(false)

  const primaryIndices: Array<number> = []
  const unusedIndices: Array<number> = []

  for (const idx of visibleDataFields) {
    const key = `data${idx}`
    const hint = getGameObjectDataHint(goType, idx)
    const val = (form[key] ?? '0').trim()
    const snap = (snapshot[key] ?? '0').trim()
    const isNonZero = (val !== '' && val !== '0') || (snap !== '' && snap !== '0')
    if (hint || isNonZero) {
      primaryIndices.push(idx)
    } else {
      unusedIndices.push(idx)
    }
  }

  const renderDataField = (idx: number) => {
    const key = `data${idx}`
    const hint = getGameObjectDataHint(goType, idx)
    const label = getGameObjectDataLabel(goType, idx)

    if (isSpellHint(hint)) {
      return (
        <FormField
          key={key}
          label={label}
          helpId={`gameobject_template.${key}`}
          columnName={key}
          showColumnNames={showColumnNames}
          dirty={(form[key] ?? '') !== (snapshot[key] ?? '')}
          originalValue={snapshot[key] ?? null}
          onRevert={() => onChangeField(key, snapshot[key] ?? '')}
        >
          <SpellIdField
            value={form[key] ?? ''}
            onChange={(next) => onChangeField(key, next)}
            ariaLabel={label}
          />
        </FormField>
      )
    }

    return <div key={key}>{renderNumberField(key, label)}</div>
  }

  const displayedPrimary = primaryIndices.length > 0 ? primaryIndices : visibleDataFields
  const displayedUnused = primaryIndices.length > 0 ? unusedIndices : []

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {displayedPrimary.map(renderDataField)}
      </div>

      {displayedUnused.length > 0 && (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => setShowUnused((v) => !v)}
            aria-expanded={showUnused}
            className="inline-flex h-8 w-fit cursor-pointer items-center gap-1.5 rounded-md border border-dashed border-line px-3 text-caption font-medium text-fg-secondary transition-colors outline-none hover:border-accent/50 hover:text-accent focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            {showUnused
              ? <ChevronUpIcon className="size-3.5" aria-hidden="true" />
              : <ChevronDownIcon className="size-3.5" aria-hidden="true" />}
            <span>
              {showUnused
                ? t('gameObjectEditor.data.hideUnused', { count: displayedUnused.length })
                : t('gameObjectEditor.data.showUnused', { count: displayedUnused.length })}
            </span>
          </button>

          {showUnused && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {displayedUnused.map(renderDataField)}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
