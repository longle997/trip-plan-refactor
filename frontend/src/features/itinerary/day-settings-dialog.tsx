import { useState } from 'react'
import { WorkspaceDialog } from '@/features/workspace/workspace-dialog'
import type { DaysDraft, TripDay } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { formatNavigationDate } from './navigation-date'

export function DaySettingsDialog({ days, revision, close, save }: {
  days: TripDay[]; revision: number; close: () => void; save: (draft: DaysDraft) => Promise<void>
}) {
  const { t, locale } = useLanguage()
  const [dates, setDates] = useState(() => Object.fromEntries(days.map(day => [day.id, day.date ?? ''])))
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set())
  const [confirming, setConfirming] = useState(false)
  const kept = days.filter(day => !removed.has(day.id))

  function back() {
    setConfirming(false)
    requestAnimationFrame(() => document.getElementById('remove-day-' + [...removed][0])?.focus())
  }

  return <WorkspaceDialog title="daySettings" description="daySettingsHint" layout="compact" contentClassName="max-sm:pb-[max(1.25rem,env(safe-area-inset-bottom))]" invalidMessage="invalidDay"
    submitLabel={confirming ? 'confirmDelete' : 'sectionSave'} destructive={confirming} disabled={!kept.length}
    close={close} back={confirming ? back : undefined}
    beforeSave={() => {
      if (!removed.size || confirming) return true
      setConfirming(true)
      return false
    }}
    save={() => save({
      days: kept.map(day => ({ id: day.id, date: dates[day.id] || null })),
      removedDayIds: [...removed], confirm: removed.size > 0, expectedRevision: revision,
    })}>
    {confirming ? <div role="status" className="grid gap-2 text-sm">
      <p className="text-destructive">{t('removeDaysWarning')}</p>
      <ul className="grid gap-1 font-semibold">
        {days.map((day, index) => removed.has(day.id) && <li key={day.id}>
          {t('day')} {index + 1} · {day.date ? formatNavigationDate(day.date, locale) : t('noDate')} ·{' '}
          {t(day.activities.length === 1 ? 'dayActivityOne' : 'dayActivityMany').replace('{count}', String(day.activities.length))}
        </li>)}
      </ul>
    </div> : <div>{days.map((day, index) => <div key={day.id} className="grid">
      <Label className="mb-1.5 text-xs font-semibold text-muted-foreground" htmlFor={'day-date-' + day.id}>
        {t('day')} {index + 1}
      </Label>
      <Input id={'day-date-' + day.id} className="h-[41px] border-input" type="date" min="0001-01-01" max="9999-12-31"
        value={dates[day.id]} onChange={event => setDates(current => ({ ...current, [day.id]: event.target.value }))} />
      <label className="flex min-h-10 items-center gap-2.5 pl-1 text-xs max-sm:text-[13px]">
        <input id={'remove-day-' + day.id} type="checkbox" className="size-[13px] shrink-0 accent-primary" checked={removed.has(day.id)}
          onChange={event => {
            const marked = event.target.checked
            setRemoved(current => {
              const next = new Set(current)
              if (marked) next.add(day.id)
              else next.delete(day.id)
              return next
            })
          }} />
        {t('removeDayChoice').replace('{day}', String(index + 1))}
      </label>
    </div>)}</div>}
    {!kept.length && <p role="alert" className="text-sm text-destructive">{t('keepOneDay')}</p>}
  </WorkspaceDialog>
}
