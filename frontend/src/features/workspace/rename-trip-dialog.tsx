import { useState } from 'react'
import type { TripPreferences } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { WorkspaceDialog } from './workspace-dialog'

export function RenameTripDialog({ initial, close, save }: {
  initial: TripPreferences; close: () => void; save: (value: TripPreferences) => Promise<void>
}) {
  const { t } = useLanguage()
  const [title, setTitle] = useState(initial.title)
  return <WorkspaceDialog title="editTripName" description="editTripNameHint" hideDescription layout="single-field"
    submitLabel="sectionSave" disabled={!title.trim()} close={close}
    save={() => save({ ...initial, title: title.trim() })}>
    <div className="grid gap-2 max-sm:gap-1.5">
      <Label className="text-xs font-semibold text-muted-foreground" htmlFor="rename-trip-name">{t('tripName')}</Label>
      <Input id="rename-trip-name" className="h-10 border-input max-sm:h-[41px]" required maxLength={120}
        value={title} onChange={event => setTitle(event.target.value)} />
    </div>
  </WorkspaceDialog>
}
