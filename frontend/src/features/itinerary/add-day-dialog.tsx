import { useState } from 'react'
import { Plus } from 'lucide-react'
import { WorkspaceDialog } from '@/features/workspace/workspace-dialog'
import type { TripDay } from '@/shared/lib/contracts'
import { nextTripDate } from '@/shared/lib/dates'
import { useLanguage } from '@/shared/lib/i18n'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'

export function AddDayDialog({ days, close, save }: {
  days: TripDay[]; close: () => void; save: (date: string | null) => Promise<void>
}) {
  const { t } = useLanguage()
  const [date, setDate] = useState(() => nextTripDate(days))
  return <WorkspaceDialog title="addDay" description="dayDateHint" hideDescription layout="single-field"
    submitLabel="addDay" submitIcon={<Plus aria-hidden="true" />} invalidMessage="invalidDay"
    close={close} save={() => save(date || null)}>
    <div className="grid gap-2 max-sm:gap-1.5">
      <Label className="gap-1 text-xs text-muted-foreground" htmlFor="new-day-date">
        <span className="font-semibold">{t('dayDate')}</span>{' '}<span className="font-normal">· {t('optionalField')}</span>
      </Label>
      <Input id="new-day-date" className="h-10 border-input max-sm:h-[41px]" type="date" min="0001-01-01" max="9999-12-31"
        value={date} onChange={event => setDate(event.target.value)} />
    </div>
  </WorkspaceDialog>
}
