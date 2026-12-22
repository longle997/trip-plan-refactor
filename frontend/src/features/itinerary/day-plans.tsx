import { useId, useRef, useState } from 'react'
import { CalendarDays, ChevronDown, Clock3, MapPin, MoonStar, NotebookText, Pencil, Settings2, Sun, Sunrise, Trash2 } from 'lucide-react'
import type { Activity, ItineraryColumn, ItineraryMode, TripDay } from '@/shared/lib/contracts'
import { formatDate } from '@/shared/lib/dates'
import { useLanguage } from '@/shared/lib/i18n'
import { Button } from '@/shared/ui/button'
import { groupActivities, sortActivities } from './activity-form'
import { ActivityNotes, ActivityPlace } from './activity-details'
import { cn } from '@/shared/lib/utils'
import { CustomActivityGrid, type EditActivity, type EditColumn } from './custom-activity-grid'

export type PlanOrder = ItineraryMode

const grid = 'md:grid-cols-[minmax(4rem,0.71fr)_minmax(0,1.21fr)_minmax(0,1fr)_minmax(0,1.05fr)_var(--row-action-width)]'
const periodIcons = { morning: Sunrise, afternoon: Sun, evening: MoonStar, unscheduled: Clock3 }
const cell = 'min-w-0 md:border-r md:border-border/75 md:px-3 md:py-2'

function ActivityRowActions({ activity, edit, remove }: {
  activity: Activity; edit: EditActivity; remove?: EditActivity
}) {
  const { t } = useLanguage()
  const menuId = useId()
  const toggle = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)

  function choose(action: EditActivity, trigger: HTMLButtonElement) {
    setOpen(false)
    const mobileToggle = toggle.current
    action(activity, mobileToggle?.getClientRects().length ? mobileToggle : trigger)
  }

  return <div className="contents" onKeyDown={event => {
    if (open && event.key === 'Escape') {
      event.stopPropagation()
      setOpen(false)
      toggle.current?.focus()
    }
  }}>
    <Button ref={toggle} type="button" variant="outline" size="icon"
      aria-label={`${t('actions')}: ${activity.title}`} aria-expanded={open} aria-controls={menuId}
      className="col-start-3 row-start-1 size-11 border-border-subtle bg-card md:hidden"
      onClick={() => setOpen(value => !value)}>
      <ChevronDown aria-hidden="true" className={cn(open && 'rotate-180')} />
    </Button>
    <div id={menuId} className={cn(
      'col-span-full row-start-3 gap-2 border-t border-border-subtle pt-2 md:col-span-1 md:col-start-5 md:row-start-1 md:flex md:justify-center md:gap-1.5 md:border-0 md:p-2',
      open ? 'flex flex-wrap' : 'hidden',
    )}>
      <Button type="button" variant="outline" size="icon" aria-label={t('editActivity')} title={t('editActivity')}
        className="size-auto min-h-11 flex-1 border-border-subtle bg-secondary px-2 md:size-8 md:min-h-0 md:flex-none md:px-0"
        onClick={event => choose(edit, event.currentTarget)}>
        <Pencil aria-hidden="true" /><span className="md:hidden">{t('editActivity')}</span>
      </Button>
      {remove && <Button type="button" variant="outline" size="icon" aria-label={t('deleteActivity')} title={t('deleteActivity')}
        className="size-auto min-h-11 flex-1 border-destructive/40 bg-card px-2 text-destructive hover:bg-destructive/10 hover:text-destructive md:size-8 md:min-h-0 md:flex-none md:px-0"
        onClick={event => choose(remove, event.currentTarget)}>
        <Trash2 aria-hidden="true" /><span className="md:hidden">{t('deleteActivity')}</span>
      </Button>}
    </div>
  </div>
}

function ActivityRow({ activity, edit, remove }: { activity: Activity; edit?: EditActivity; remove?: EditActivity }) {
  const { t } = useLanguage()
  return <li className={cn('grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-2.5 gap-y-2 rounded-xl border border-border bg-card p-3 md:items-stretch md:gap-0 md:rounded-none md:border-x-0 md:border-t-0 md:p-0 md:last:border-b-0', grid)}>
    <span className={cn('col-start-1 row-start-1 flex items-center gap-1.5 border-r border-border pr-2 font-mono text-xs font-semibold md:font-sans md:text-sm', cell)}>
      {activity.time ? <time dateTime={activity.time}>{activity.time}</time> : t('noTime')}
    </span>
    <strong className={cn('col-start-2 row-start-1 min-w-0 wrap-break-word text-sm', cell)}>{activity.title}</strong>
    <div className="col-start-2 col-end-4 row-start-2 flex min-w-0 flex-wrap items-end gap-2 md:contents">
      <div className={cn('min-w-0 md:col-start-3 md:row-start-1', activity.location && 'flex-1', cell)}>
        <ActivityPlace value={activity.location} />
      </div>
      <div className={cn('min-w-0 md:col-start-4 md:row-start-1', cell)}>
        <ActivityNotes value={activity.notes} />
      </div>
    </div>
    {edit && <ActivityRowActions activity={activity} edit={edit} remove={remove} />}
  </li>
}

export function DayPlan({ day, number, order, edit, remove, settings, columns, editColumn }: {
  day: TripDay; number?: number; order: PlanOrder; edit?: EditActivity
  remove?: EditActivity
  settings?: (trigger: HTMLButtonElement) => void
  columns: ItineraryColumn[]
  editColumn?: EditColumn
}) {
  const { t, locale } = useLanguage()
  const grouped = order === 'grouped' ? groupActivities(day.activities) : null
  return <section className={cn("grid min-w-0 gap-2 md:gap-0 md:overflow-hidden md:rounded-xl md:border md:border-border", edit ? "[--row-action-width:7.875rem]" : "[--row-action-width:0px]")}>
    {number && <div className="flex min-w-0 items-center justify-between gap-2 rounded-md bg-primary px-3.5 py-2 text-primary-foreground md:rounded-none">
      <h3 className="text-sm font-semibold">{t('day')} {number} <span className="ml-2 font-normal">{day.date ? formatDate(day.date, locale) : t('noDate')}</span></h3>
      {settings && <Button type="button" variant="secondary" size="icon" aria-label={t('daySettings') + ': ' + t('day') + ' ' + number}
        className="size-11 shrink-0" onClick={event => settings(event.currentTarget)}><Settings2 aria-hidden="true" /></Button>}
    </div>}
    {!day.activities.length
      ? <p className="rounded-lg border border-dashed border-border px-4 py-6 text-sm text-muted-foreground md:rounded-none md:border-0">{t('noActivities')}</p>
      : columns.length ? <CustomActivityGrid columns={columns} activities={day.activities} order={order}
        edit={edit} editColumn={editColumn} />
      : <>
        <div className={cn('hidden border-b border-border bg-muted text-xs font-semibold md:grid', grid)}>
          <span className={cn(cell, 'flex items-center gap-1')}><Clock3 className="size-3.5" aria-hidden="true" />{t('activityFormStart')}</span>
          <span className={cn(cell, 'flex items-center gap-1')}><CalendarDays className="size-3.5" aria-hidden="true" />{t('activityFormName')}</span>
          <span className={cn(cell, 'flex items-center gap-1')}><MapPin className="size-3.5" aria-hidden="true" />{t('location')}</span>
          <span className={cn(cell, 'flex items-center gap-1')}><NotebookText className="size-3.5" aria-hidden="true" />{t('notes')}</span>
          {edit && <span className="flex items-center justify-center gap-1 px-2 py-2"><Pencil className="size-3.5" aria-hidden="true" />{t('actions')}</span>}
        </div>
        {grouped ? grouped.map(([period, activities]) => {
          const PeriodIcon = periodIcons[period]
          return <div key={period} className="grid gap-2 md:gap-0">
            <h4 className="flex items-center gap-2 rounded-md bg-secondary px-3.5 py-2 text-xs font-bold tracking-wide uppercase md:rounded-none md:border-y md:border-border md:tracking-normal md:normal-case">
              <PeriodIcon className="size-4 stroke-gold" aria-hidden="true" />{t(period)}
            </h4>
            <ul className="grid gap-2 md:gap-0">{activities.map(activity => <ActivityRow key={activity.id} activity={activity} edit={edit} remove={remove} />)}</ul>
          </div>
        }) : <ul className="grid gap-2 md:gap-0">{sortActivities(day.activities).map(activity => <ActivityRow key={activity.id} activity={activity} edit={edit} remove={remove} />)}</ul>}
      </>}
  </section>
}
