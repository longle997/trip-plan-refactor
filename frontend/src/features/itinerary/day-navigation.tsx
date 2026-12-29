import { useEffect, useId, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import type { TripDay } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import { Button } from '@/shared/ui/button'
import { effectiveTripTimeZone, isHomNayDay, msUntilNextMidnightInTimeZone } from './itinerary-day'
import { formatNavigationDate } from './navigation-date'

type DayNavigationProps = {
  days: TripDay[]
  selectedDayId: string | null
  onSelect: (dayId: string | null) => void
  trip?: { timeZone?: string | null; city?: string; title?: string }
}

export function DayNavigation({ days, selectedDayId, onSelect, trip }: DayNavigationProps) {
  const { t, locale } = useLanguage()
  const strip = useRef<HTMLDivElement>(null)
  const dateDescription = useId()
  const current = days.findIndex(day => day.id === selectedDayId)
  const all = current < 0
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const wait = Math.max(1000, msUntilNextMidnightInTimeZone(effectiveTripTimeZone(trip)))
    const id = window.setTimeout(() => setTick(value => value + 1), wait)
    return () => window.clearTimeout(id)
  }, [tick, trip?.timeZone])

  useEffect(() => {
    const row = strip.current
    if (!row) return
    function reveal() {
      const selected = row?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
      if (!row || !selected || !row.clientWidth) return
      const viewport = row.getBoundingClientRect()
      const item = selected.getBoundingClientRect()
      if (item.left < viewport.left || item.right > viewport.right) {
        row.scrollLeft += item.left - viewport.left - (viewport.width - item.width) / 2
      }
    }
    reveal()
    const resize = new ResizeObserver(reveal)
    resize.observe(row)
    return () => resize.disconnect()
  }, [selectedDayId])

  const dateLabel = (day: TripDay) => day.date ? formatNavigationDate(day.date, locale) : t('noDate')
  const dayLabel = (index: number) => t('day') + ' ' + (index + 1)
  const todayBadge = (day: TripDay) => isHomNayDay(day.date, days, trip)
    ? <span className="rounded-full bg-secondary px-1.5 py-px text-[9px] font-bold tracking-wide text-primary">{t('todayLabel')}</span>
    : null

  if (!days.length) return null

  return <>
    <div role="group" aria-label={t('itineraryDays')} className="grid min-h-14 min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-2.5 lg:hidden">
      <Button variant={all ? 'default' : 'outline'} aria-pressed={all}
        className="h-11 shrink-0 border-border-subtle px-2.5 text-xs font-semibold"
        onClick={() => onSelect(null)}>{t('allDays')}</Button>
      <div ref={strip} data-day-strip className="flex min-h-[52px] min-w-0 gap-1 overflow-x-auto overflow-y-hidden rounded-xl bg-muted p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {days.map((day, index) => <Button key={day.id} type="button" aria-label={dayLabel(index)} aria-describedby={dateDescription + '-' + index}
          variant={selectedDayId === day.id ? 'default' : 'ghost'} aria-pressed={selectedDayId === day.id}
          className="h-auto min-h-11 min-w-[5.5rem] shrink-0 flex-col gap-0 px-2.5 py-1 font-semibold"
          onClick={() => onSelect(day.id)}>
          <span>{dayLabel(index)}</span>
          <span id={dateDescription + '-' + index} className="text-[11px] leading-tight font-normal tabular-nums">{dateLabel(day)}</span>
          {todayBadge(day)}
        </Button>)}
      </div>
    </div>
    <div role="group" aria-label={t('itineraryDays')} className="hidden min-h-14 w-[348px] max-w-full shrink-0 items-center gap-1.5 rounded-xl border border-border-subtle bg-muted p-1 lg:flex">
      <Button type="button" variant="secondary" size="icon" aria-label={t('previousDay')}
        className="size-11 shrink-0" disabled={current <= 0}
        onClick={() => onSelect(days[current - 1].id)}>
        <ChevronLeft aria-hidden="true" />
      </Button>
      <span className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-bold" aria-live="polite">
        {all ? t('allDays') : <><span>{dayLabel(current)}</span><span className="font-normal tabular-nums">{dateLabel(days[current])}</span>{todayBadge(days[current])}</>}
      </span>
      <Button type="button" variant="secondary" size="icon" aria-label={t('nextDay')}
        className="size-11 shrink-0" disabled={all || current >= days.length - 1}
        onClick={() => onSelect(days[current + 1].id)}>
        <ChevronRight aria-hidden="true" />
      </Button>
      <div className="ml-1 border-l border-border-subtle pl-2.5">
        <Button type="button" variant="outline" className="h-11 border-border-subtle px-2.5 text-xs font-semibold"
          onClick={() => onSelect(all ? days[0].id : null)}>
          <CalendarDays aria-hidden="true" />{all ? t('firstDay') : t('allDays')}
        </Button>
      </div>
    </div>
  </>
}
