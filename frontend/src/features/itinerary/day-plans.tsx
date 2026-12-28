import { useState } from 'react'
import { CalendarDays, ChevronDown, CloudSun, Coins, Clock3, MapPin, MoonStar, NotebookText, Pencil, Plus, Sun, Sunrise, Trash2 } from 'lucide-react'
import type { Activity, Expense, ItineraryColumn, ItineraryMode, TripDay } from '@/shared/lib/contracts'
import { formatDate } from '@/shared/lib/dates'
import { useLanguage } from '@/shared/lib/i18n'
import { formatVnd } from '@/features/finance/presentation'
import { Button } from '@/shared/ui/button'
import { groupActivities, sortActivities } from './activity-form'
import { ActivityNotes, ActivityPlace, itineraryChipClass, MoreMenu, moreMenuItemClass, rowDeleteClass, rowEditClass } from './activity-details'
import { activitySpendTotal } from './activity-spend'
import { DayRouteTools } from './day-route-tools'
import { isPastActivity } from './itinerary-day'
import { formatKm, type JourneyModeId } from './journey'
import { confirmedPin, type RouteChip } from './pins'
import { weatherForActivity, weatherForPeriod, weatherSummary, type WeatherHour } from './weather'
import { cn } from '@/shared/lib/utils'
import { CustomActivityGrid, type EditActivity, type EditColumn } from './custom-activity-grid'

export type PlanOrder = ItineraryMode

const grid = 'md:grid-cols-[minmax(4rem,0.71fr)_minmax(0,1.21fr)_minmax(0,1fr)_minmax(5.5rem,0.7fr)_minmax(0,1.05fr)_var(--row-action-width)]'
const periodIcons = { morning: Sunrise, afternoon: Sun, evening: MoonStar, unscheduled: Clock3 }
const cell = 'min-w-0 md:border-r md:border-border/75 md:px-3 md:py-2'

function ActivityRowActions({ activity, edit, remove }: {
  activity: Activity; edit: EditActivity; remove?: EditActivity
}) {
  const { t } = useLanguage()
  return <>
    <MoreMenu label={`${t('activityOptions')}: ${activity.title}`} className="col-start-3 row-start-1 md:hidden">
      <Button type="button" variant="ghost" className={moreMenuItemClass}
        onClick={event => edit(activity, event.currentTarget)}>
        <Pencil aria-hidden="true" />{t('editActivity')}
      </Button>
      {remove && <Button type="button" variant="ghost" className={cn(moreMenuItemClass, 'text-destructive hover:text-destructive')}
        onClick={event => remove(activity, event.currentTarget)}>
        <Trash2 aria-hidden="true" />{t('deleteActivity')}
      </Button>}
    </MoreMenu>
    <div className="hidden md:col-start-6 md:row-start-1 md:flex md:items-center md:justify-center md:gap-1.5 md:p-2">
      <Button type="button" variant="outline" size="icon-sm" aria-label={t('editActivity')} title={t('editActivity')}
        className={rowEditClass} onClick={event => edit(activity, event.currentTarget)}>
        <Pencil aria-hidden="true" />
      </Button>
      {remove && <Button type="button" variant="outline" size="icon-sm" aria-label={t('deleteActivity')} title={t('deleteActivity')}
        className={rowDeleteClass} onClick={event => remove(activity, event.currentTarget)}>
        <Trash2 aria-hidden="true" />
      </Button>}
    </div>
  </>
}

function WeatherHint({ slot, className }: { slot: WeatherHour | null | undefined; className?: string }) {
  const { t } = useLanguage()
  const text = weatherSummary(slot)
  if (!text) return null
  const Icon = slot?.icon === 'sun' ? Sun : CloudSun
  return <span className={cn('inline-flex items-center gap-1 text-xs text-muted-foreground', className)} aria-label={`${t('weatherHint')} ${text}`}>
    <Icon className="size-3.5" aria-hidden="true" />{text}
  </span>
}

function MoreDisclosure({ note, spend }: { note: string; spend: number }) {
  const { t, locale } = useLanguage()
  const [open, setOpen] = useState(false)
  if (!note && spend <= 0) return null
  return <>
    <button type="button" aria-expanded={open} className={cn(itineraryChipClass, 'md:hidden', open && 'bg-secondary')}
      onClick={() => setOpen(value => !value)}>
      {t('seeMore')} <ChevronDown aria-hidden="true" className={cn('size-3.5', open && 'rotate-180')} />
    </button>
    <div hidden={!open} className="w-full basis-full text-left text-sm text-muted-foreground md:hidden">
      {note ? <div>{t('notes')} · {note}</div> : null}
      {spend > 0 ? <div>{t('activitySpend')} · {formatVnd(String(spend), locale)}</div> : null}
    </div>
  </>
}

function ActivityRow({ activity, dayDate, hours, spend, chronological, edit, remove }: {
  activity: Activity; dayDate?: string | null; hours?: WeatherHour[]; spend: number
  chronological: boolean; edit?: EditActivity; remove?: EditActivity
}) {
  const { t, locale } = useLanguage()
  const past = isPastActivity(dayDate, activity.time)
  const activityWeather = chronological ? weatherForActivity(hours, activity.time) : null
  return <li className={cn('grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-2.5 gap-y-2 rounded-xl border border-border bg-card p-3 md:items-stretch md:gap-0 md:rounded-none md:border-x-0 md:border-t-0 md:p-0 md:last:border-b-0', grid, past && 'opacity-60')}>
    <span className={cn('col-start-1 row-start-1 flex items-center gap-1.5 border-r border-border pr-2 font-mono text-xs font-semibold md:font-sans md:text-sm', cell)}>
      {activity.time ? <time dateTime={activity.time}>{activity.time}</time> : t('noTime')}
    </span>
    {edit
      ? <button type="button" className={cn('col-start-2 row-start-1 min-w-0 wrap-break-word text-left text-sm font-semibold hover:underline', cell)}
          onClick={event => edit(activity, event.currentTarget)}>{activity.title}</button>
      : <strong className={cn('col-start-2 row-start-1 min-w-0 wrap-break-word text-sm', cell)}>{activity.title}</strong>}
    <div className="col-start-2 col-end-4 row-start-2 flex min-w-0 flex-wrap items-end gap-2 md:contents">
      <div className={cn('min-w-0 md:col-start-3 md:row-start-1', activity.location && 'flex-1', cell)}>
        {activity.location.trim()
          ? <ActivityPlace value={activity.location} extra={<MoreDisclosure note={activity.notes} spend={spend} />}>
            <WeatherHint slot={activityWeather} className="mt-1" />
            {spend > 0 && <span className="mt-1 block text-xs font-semibold md:hidden">{formatVnd(String(spend), locale)}</span>}
          </ActivityPlace>
          : <>
            <span className="hidden text-muted-foreground md:inline">—</span>
            <WeatherHint slot={activityWeather} className="mt-1" />
            {spend > 0 && <span className="mt-1 block text-xs font-semibold md:hidden">{formatVnd(String(spend), locale)}</span>}
            <MoreDisclosure note={activity.notes} spend={spend} />
          </>}
      </div>
      <div className={cn('hidden min-w-0 md:col-start-4 md:row-start-1 md:block', cell)}>
        {spend > 0 ? formatVnd(String(spend), locale) : '—'}
      </div>
      <div className={cn('hidden min-w-0 md:col-start-5 md:row-start-1 md:block', cell)}>
        {activity.notes.trim() ? <ActivityNotes value={activity.notes} /> : <span className="text-muted-foreground">—</span>}
      </div>
    </div>
    {edit && <ActivityRowActions activity={activity} edit={edit} remove={remove} />}
  </li>
}

export function DayPlan({ day, number, order, edit, remove, add, columns, editColumn, expenses = [], hours, journeyKm, routeChips, journeyMode, onJourneyMode, tripTitle }: {
  day: TripDay; number?: number; order: PlanOrder; edit?: EditActivity
  remove?: EditActivity
  add?: (trigger: HTMLButtonElement) => void
  columns: ItineraryColumn[]
  editColumn?: EditColumn
  expenses?: Expense[]
  hours?: WeatherHour[]
  journeyKm?: number | null
  routeChips?: RouteChip[]
  journeyMode?: string
  onJourneyMode?: (id: JourneyModeId) => void
  tripTitle?: string
}) {
  const { t, locale } = useLanguage()
  const grouped = order === 'grouped' ? groupActivities(day.activities) : null
  const allDays = number != null
  const showTools = allDays && Boolean(routeChips?.length || formatKm(journeyKm))
  function spend(activity: Activity) { return activitySpendTotal(expenses, activity.id) }
  function row(activity: Activity) {
    return <ActivityRow key={activity.id} activity={activity} dayDate={day.date} hours={hours} spend={spend(activity)}
      chronological={order === 'chronological'} edit={edit} remove={remove} />
  }
  return <section className={cn("grid min-w-0 gap-2 md:gap-0 md:overflow-hidden md:rounded-xl md:border md:border-border", edit ? "[--row-action-width:7.875rem]" : "[--row-action-width:0px]")}>
    {number && <div className="flex min-w-0 items-center justify-between gap-2 rounded-md bg-primary px-3.5 py-2 text-primary-foreground md:rounded-none">
      <h3 className="text-sm font-semibold">{t('day')} {number} <span className="ml-2 font-normal">{day.date ? formatDate(day.date, locale) : t('noDate')}</span></h3>
    </div>}
    {showTools && <div className="px-3 py-2 md:border-b md:border-border">
      <DayRouteTools chips={routeChips} dayIndex={(number ?? 1) - 1} km={journeyKm} mode={journeyMode}
        onModeChange={onJourneyMode} tripTitle={tripTitle}
        dayLabel={day.date ? formatDate(day.date, locale) : t('noDate')}
        skipped={day.activities.filter(activity => !confirmedPin(activity)).length} />
    </div>}
    {!day.activities.length
      ? add
        ? <div className="px-3 py-4 md:px-3"><Button type="button" variant="ghost" className="min-h-11 gap-1.5 text-sm font-semibold"
            onClick={event => add(event.currentTarget)}><Plus aria-hidden="true" />{t('addActivity')}</Button></div>
        : <p className="rounded-lg border border-dashed border-border px-4 py-6 text-sm text-muted-foreground md:rounded-none md:border-0">{t('noActivities')}</p>
      : columns.length ? <CustomActivityGrid columns={columns} activities={day.activities} order={order}
        edit={edit} remove={remove} editColumn={editColumn} expenses={expenses} hours={hours} dayDate={day.date} />
      : <>
        <div className={cn('hidden border-b border-border bg-muted text-xs font-semibold md:grid', grid)}>
          <span className={cn(cell, 'flex items-center gap-1')}><Clock3 className="size-3.5" aria-hidden="true" />{t('activityFormStart')}</span>
          <span className={cn(cell, 'flex items-center gap-1')}><CalendarDays className="size-3.5" aria-hidden="true" />{t('activityFormName')}</span>
          <span className={cn(cell, 'flex items-center gap-1')}><MapPin className="size-3.5" aria-hidden="true" />{t('location')}</span>
          <span className={cn(cell, 'flex items-center gap-1')}><Coins className="size-3.5" aria-hidden="true" />{t('amount')}</span>
          <span className={cn(cell, 'flex items-center gap-1')}><NotebookText className="size-3.5" aria-hidden="true" />{t('notes')}</span>
          {edit && <span className="flex items-center justify-center gap-1 px-2 py-2"><Pencil className="size-3.5" aria-hidden="true" />{t('actions')}</span>}
        </div>
        {grouped ? grouped.map(([period, activities]) => {
          const PeriodIcon = periodIcons[period]
          const periodWeather = period === 'unscheduled' ? null : weatherForPeriod(hours, period, activities[0]?.time)
          return <div key={period} className="grid gap-2 md:gap-0">
            <h4 className="flex items-center justify-between gap-2 rounded-md bg-secondary px-3.5 py-2 text-xs font-bold tracking-wide uppercase md:rounded-none md:border-y md:border-border md:tracking-normal md:normal-case">
              <span className="inline-flex items-center gap-2"><PeriodIcon className="size-4 stroke-gold" aria-hidden="true" />{t(period)}</span>
              <WeatherHint slot={periodWeather} />
            </h4>
            <ul className="grid gap-2 md:gap-0">{activities.map(row)}</ul>
          </div>
        }) : <ul className="grid gap-2 md:gap-0">{sortActivities(day.activities).map(row)}</ul>}
      </>}
  </section>
}
