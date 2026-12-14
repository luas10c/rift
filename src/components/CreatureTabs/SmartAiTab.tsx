import { SmartAiEditor } from '#/components/SmartAiEditor'

export function SmartAiTab({
  creatureEntry,
  sourceType = 0,
  entityName,
  onOpenFullEditor,
  onOpenActionList
}: {
  creatureEntry: number | null
  sourceType?: 0 | 1 | 2 | 9
  entityName?: string
  onOpenFullEditor?: (sourceType: 0 | 1 | 2 | 9, entry: number) => void
  onOpenActionList?: (actionListId: number) => void
}) {
  return (
    <SmartAiEditor
      sourceType={sourceType}
      entry={creatureEntry}
      entityName={entityName}
      onOpenFullEditor={onOpenFullEditor}
      onOpenActionList={onOpenActionList}
    />
  )
}
