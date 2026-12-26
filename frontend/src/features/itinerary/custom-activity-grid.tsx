import { Pencil, Settings2, Trash2 } from 'lucide-react'
import type { Activity, Expense, ItineraryColumn, ItineraryMode } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import { formatVnd } from '@/features/finance/presentation'
import { Button } from '@/shared/ui/button'
import { cn } from '@/shared/lib/utils'
import { groupActivities, sortActivities, type Period } from './activity-form'
import { activitySpendTotal } from './activity-spend'
import { itineraryMapLink } from './itinerary-map'
import { isPastActivity } from './itinerary-day'
import { ActivityNotes, ActivityPlace } from './activity-details'
import { weatherForActivity, type WeatherHour } from './weather'

export type EditActivity = (activity: Activity, trigger: HTMLButtonElement) => void
export type EditColumn = (columnId: string, trigger: HTMLButtonElement) => void

function Place({ value }: { value: string }) {
  const link = itineraryMapLink(value)
  return link ? <a href={link} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
    {value}
  </a> : <>{value}</>
}

export function CustomActivityGrid({ columns, activities, order, edit, remove, editColumn, expenses = [], hours, dayDate }: {
  columns: ItineraryColumn[]
  activities: Activity[]
  order: ItineraryMode
  edit?: EditActivity
  remove?: EditActivity
  editColumn?: EditColumn
  expenses?: Expense[]
  hours?: WeatherHour[]
  dayDate?: string | null
}) {
  const { t, locale } = useLanguage()
  const groups: [Period | null, Activity[]][] = order === 'grouped'
    ? groupActivities(activities) : [[null, sortActivities(activities)]]
  return <div className="max-w-full min-w-0 overflow-x-auto overscroll-x-contain"
    role="region" aria-label={t('itineraryGrid')} tabIndex={0} data-itinerary-grid>
    <table className="w-max min-w-full text-left text-sm">
      <thead className="bg-muted text-xs text-muted-foreground">
        <tr>
          <th scope="col" className="w-28 px-3 py-2">{t('time')}</th>
          <th scope="col" className="w-44 px-3 py-2">{t('activityTitle')}</th>
          {edit && <th scope="col" className="w-28 px-3 py-2">{t('actions')}</th>}
          <th scope="col" className="w-40 px-3 py-2">{t('location')}</th>
          <th scope="col" className="w-28 px-3 py-2">{t('amount')}</th>
          <th scope="col" className="w-44 px-3 py-2">{t('notes')}</th>
          {columns.map(column => <th scope="col" key={column.id} className="w-40 min-w-40 px-3 py-2">
            <div className="flex items-center gap-2">
              <span className="max-w-32 wrap-break-word">{column.label}</span>
              {editColumn && <Button variant="ghost" size="icon" className="size-11 shrink-0"
                aria-label={t('manageColumns') + ': ' + column.label} onClick={event => editColumn(column.id, event.currentTarget)}>
                <Settings2 aria-hidden="true" />
              </Button>}
            </div>
          </th>)}
        </tr>
      </thead>
      {groups.map(([period, rows]) => <tbody key={period ?? 'clock'}>
        {period && <tr><th scope="rowgroup" colSpan={columns.length + (edit ? 6 : 5)}
          className="border-y border-border bg-secondary px-3 py-2 text-xs uppercase">{t(period)}</th></tr>}
        {rows.map(activity => {
          const spend = activitySpendTotal(expenses, activity.id)
          return <tr key={activity.id} className={cn('border-b border-border last:border-b-0', isPastActivity(dayDate, activity.time) && 'opacity-60')}>
          <td className="px-3 py-2">{activity.time ? <time dateTime={activity.time}>{activity.time}</time> : t('noTime')}</td>
          <th scope="row" className="max-w-44 wrap-break-word px-3 py-2">{activity.title}</th>
          {edit && <td className="px-3 py-2"><div className="flex gap-1.5">
            <Button variant="outline" size="icon" className="size-11"
              aria-label={t('editActivity')} title={activity.title} onClick={event => edit(activity, event.currentTarget)}>
              <Pencil aria-hidden="true" />
            </Button>
            {remove && <Button variant="outline" size="icon" aria-label={t('deleteActivity')} title={activity.title}
              className="size-11 border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={event => remove(activity, event.currentTarget)}>
              <Trash2 aria-hidden="true" />
            </Button>}
          </div></td>}
          <td className="max-w-40 wrap-break-word px-3 py-2">
            <ActivityPlace value={activity.location} />
            {order === 'chronological' && weatherForActivity(hours, activity.time)?.summary
              ? <span className="mt-1 block text-xs text-muted-foreground">{weatherForActivity(hours, activity.time)?.summary}</span>
              : null}
          </td>
          <td className="px-3 py-2">{spend > 0 ? formatVnd(String(spend), locale) : '—'}</td>
          <td className="max-w-44 wrap-break-word whitespace-pre-wrap px-3 py-2"><ActivityNotes value={activity.notes} /></td>
          {columns.map(column => {
            const value = activity.customValues?.[column.id] ?? ''
            return <td key={column.id} className="max-w-52 wrap-break-word px-3 py-2">
              {column.kind === 'location' ? <Place value={value} /> : value}
            </td>
          })}
        </tr>
        })}
      </tbody>)}
    </table>
  </div>
}
