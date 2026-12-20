import { Clock3, MapPin, Pencil, Settings2, Sunrise } from 'lucide-react'
import type { Activity, ItineraryColumn, ItineraryMode, TripDay } from '@/shared/lib/contracts'
import { formatDate } from '@/shared/lib/dates'
import { useLanguage } from '@/shared/lib/i18n'
import { Button } from '@/shared/ui/button'
import { groupActivities, sortActivities } from './activity-form'
import { itineraryMapLink } from './itinerary-map'
import { CustomActivityGrid, type EditActivity, type EditColumn } from './custom-activity-grid'

export type PlanOrder = ItineraryMode

function ActivityRow({ activity, edit }: { activity: Activity; edit?: EditActivity }) {
  const { t } = useLanguage()
  const map = itineraryMapLink(activity.location)
  return <li className="grid min-w-0 grid-cols-[1fr_auto] items-start gap-x-3 gap-y-2 rounded-xl border border-border bg-card p-3 md:grid-cols-[7rem_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.1fr)_auto] md:items-center md:gap-3 md:rounded-none md:border-x-0 md:border-t-0 md:px-3.5 md:last:border-b-0">
    <span className="col-start-1 row-start-1 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground md:text-sm">
      <Clock3 className="size-3.5" aria-hidden="true" />{activity.time ? <time dateTime={activity.time}>{activity.time}</time> : t('noTime')}
    </span>
    <strong className="col-start-1 row-start-2 min-w-0 wrap-break-word text-sm md:col-start-2 md:row-start-1">{activity.title}</strong>
    <span className="col-start-1 min-w-0 wrap-break-word text-sm text-muted-foreground empty:hidden md:col-start-3 md:row-start-1">
      {activity.location && (map
        ? <a href={map} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
          <MapPin aria-hidden="true" className="mr-1 inline size-4" />{activity.location}
        </a>
        : <><MapPin aria-hidden="true" className="mr-1 inline size-4" />{activity.location}</>)}
    </span>
    <span className="col-start-1 min-w-0 wrap-break-word whitespace-pre-wrap text-sm text-muted-foreground empty:hidden md:col-start-4 md:row-start-1">{activity.notes}</span>
    {edit && <Button variant="outline" size="icon" aria-label={t('editActivity')} title={activity.title}
      className="col-start-2 row-start-1 row-span-2 size-11 self-center border-border-subtle md:col-start-5 md:row-span-1 md:size-9" onClick={event => edit(activity, event.currentTarget)}>
      <Pencil aria-hidden="true" />
    </Button>}
  </li>
}

export function DayPlan({ day, number, order, edit, settings, columns, editColumn }: {
  day: TripDay; number?: number; order: PlanOrder; edit?: EditActivity
  settings?: (trigger: HTMLButtonElement) => void
  columns: ItineraryColumn[]
  editColumn?: EditColumn
}) {
  const { t, locale } = useLanguage()
  const grouped = order === 'grouped' ? groupActivities(day.activities) : null
  return <section className="grid min-w-0 gap-2 md:overflow-hidden md:rounded-xl md:border md:border-border">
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
        <div className="hidden grid-cols-[7rem_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.1fr)_auto] gap-3 border-b border-border bg-muted px-3.5 py-2.5 text-xs font-semibold text-muted-foreground md:grid">
          <span>{t('time')}</span><span>{t('activityTitle')}</span><span>{t('location')}</span><span>{t('notes')}</span>{edit && <span>{t('actions')}</span>}
        </div>
        {grouped ? grouped.map(([period, activities]) => <div key={period} className="grid gap-2 md:gap-0">
          <h4 className="flex items-center gap-2 rounded-md bg-secondary px-3.5 py-2 text-xs font-bold tracking-wide uppercase md:rounded-none md:border-y md:border-border">
            <Sunrise className="size-4 stroke-gold" aria-hidden="true" />{t(period)}
          </h4>
          <ul className="grid gap-2 md:gap-0">{activities.map(activity => <ActivityRow key={activity.id} activity={activity} edit={edit} />)}</ul>
        </div>) : <ul className="grid gap-2 md:gap-0">{sortActivities(day.activities).map(activity => <ActivityRow key={activity.id} activity={activity} edit={edit} />)}</ul>}
      </>}
  </section>
}
