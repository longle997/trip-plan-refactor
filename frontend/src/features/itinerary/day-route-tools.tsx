import { useState } from 'react'
import { ArrowUpRight, Bike, CarFront, Footprints, Route } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { useLanguage } from '@/shared/lib/i18n'
import type { MessageKey } from '@/shared/lib/messages'
import { cn } from '@/shared/lib/utils'
import { formatKm, JOURNEY_MODES, journeyMode, type JourneyModeId } from './journey'
import { placeShortName, type RouteChip } from './pins'

const modeIcons = { driving: CarFront, bike: Bike, foot: Footprints }
const modeKeys = { driving: 'driveMode', bike: 'bikeMode', foot: 'walkMode' } as const
const chipKeys = { route: 'viewRoute', out: 'outboundRoute', back: 'returnRoute' } as const

function chipLabel(key: string, t: (key: MessageKey) => string) {
  return t((chipKeys[key as keyof typeof chipKeys] ?? 'viewRoute') as MessageKey)
}

export function JourneyChip({ dayIndex, km, className }: { dayIndex: number; km?: number | null; className?: string }) {
  const { t } = useLanguage()
  const label = formatKm(km)
  if (!label) return null
  return <p className={cn('rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-primary', className)}
    role="status" aria-label={`${t('journeyTotal')} ${t('day')} ${dayIndex + 1}: ${label}`}>
    {t('journeyTotal')} {label}
  </p>
}

export function JourneyModeSwitch({ value, onChange }: { value?: string; onChange?: (id: JourneyModeId) => void }) {
  const { t } = useLanguage()
  const mode = journeyMode(value)
  return <div className="flex items-center gap-0.5 rounded-lg border border-border-subtle bg-card p-0.5" role="radiogroup" aria-label={t('journeyModeGroup')}>
    {JOURNEY_MODES.map(item => {
      const Icon = modeIcons[item.id]
      const label = t(modeKeys[item.id])
      return <Button key={item.id} type="button" size="icon" variant={mode === item.id ? 'default' : 'ghost'}
        role="radio" aria-label={label} aria-checked={mode === item.id} aria-pressed={mode === item.id}
        className="size-8" onClick={() => onChange?.(item.id)}>
        <Icon aria-hidden="true" />
      </Button>
    })}
  </div>
}

function RouteTrack({ stops }: { stops: RouteChip['stops'] }) {
  if (stops.length < 2) return null
  const last = stops.length - 1
  return <div className="grid gap-2">
    <span className="flex items-center gap-1" aria-hidden="true">
      {stops.map((_, index) => (
        <span key={index} className={cn(
          'size-2 rounded-full',
          index === 0 || index === last ? 'bg-primary' : 'bg-muted-foreground/40',
        )} />
      ))}
    </span>
    <p className="route-stop-names text-xs leading-snug text-muted-foreground">
      {stops.map((pin, index) => {
        const name = placeShortName(pin)
        return <span key={`${pin.lat},${pin.lng},${index}`} className={cn(index === 0 || index === last ? 'font-medium text-foreground' : undefined)}>
          {index > 0 ? ' → ' : ''}{name}
        </span>
      })}
    </p>
  </div>
}

function RouteOverlay({ open, onOpenChange, chips, km, tripTitle, dayLabel, skipped }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  chips: RouteChip[]
  km?: number | null
  tripTitle?: string
  dayLabel?: string
  skipped?: number
}) {
  const { t } = useLanguage()
  const eyebrow = [tripTitle, dayLabel].filter(Boolean).join(' · ')
  const kmLabel = formatKm(km)
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="w-[min(36rem,calc(100%-2rem))] sm:max-w-[36rem]" closeLabel={t('close')}
      aria-describedby={undefined}>
      <DialogHeader className="pr-8 text-left">
        {eyebrow ? <DialogDescription className="route-overlay-kicker text-xs">{eyebrow}</DialogDescription> : null}
        <DialogTitle>{t('dayRouteTitle')}</DialogTitle>
      </DialogHeader>
      {kmLabel ? <p className="flex items-center gap-2 text-sm" role="status">
        <Route className="size-4" aria-hidden="true" />
        <span>{t('legDistance')}</span>
        <strong>{kmLabel}</strong>
      </p> : null}
      {skipped ? <p className="text-xs text-muted-foreground">{t('pinnedPlacesOnly')}</p> : null}
      <div className={cn('grid gap-2', chips.length > 1 && 'sm:grid-cols-2')}>
        {chips.map(chip => (
          <a key={chip.key} href={chip.href} target="_blank" rel="noreferrer"
            className="grid gap-2 rounded-xl border border-border-subtle bg-card p-3 hover:bg-muted">
            <span className="flex items-center justify-between gap-2 text-sm font-semibold">
              {chipLabel(chip.key, t)}
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </span>
            <RouteTrack stops={chip.stops} />
          </a>
        ))}
      </div>
    </DialogContent>
  </Dialog>
}

export function DayRouteTools({ chips, dayIndex, km, className, mode, onModeChange, tripTitle, dayLabel, skipped }: {
  chips?: RouteChip[]
  dayIndex: number
  km?: number | null
  className?: string
  mode?: string
  onModeChange?: (id: JourneyModeId) => void
  tripTitle?: string
  dayLabel?: string
  skipped?: number
}) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const showMode = typeof onModeChange === 'function' && Boolean(chips?.length)
  if (!chips?.length && !formatKm(km)) return null
  return <div className={cn('flex flex-wrap items-center justify-between gap-2', className)}>
    {chips?.length ? <Button type="button" variant="outline" size="sm"
      className="h-8 gap-1 rounded-md border-border-subtle bg-card px-2.5 text-xs font-medium"
      aria-haspopup="dialog" aria-expanded={open} aria-label={`${t('viewRoute')} ${t('day')} ${dayIndex + 1}`}
      onClick={() => setOpen(true)}>
      <Route className="size-3.5" aria-hidden="true" /> {t('viewRoute')}
    </Button> : <span />}
    <div className="flex items-center gap-2">
      <JourneyChip dayIndex={dayIndex} km={km} />
      {showMode && <JourneyModeSwitch value={mode} onChange={onModeChange} />}
    </div>
    {chips?.length ? <RouteOverlay open={open} onOpenChange={setOpen} chips={chips} km={km}
      tripTitle={tripTitle} dayLabel={dayLabel} skipped={skipped} /> : null}
  </div>
}
