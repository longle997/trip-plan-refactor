import { Bike, CarFront, Footprints, Route } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { cn } from '@/shared/lib/utils'
import { formatKm, JOURNEY_MODES, journeyMode, type JourneyModeId } from './journey'

const modeIcons = { driving: CarFront, bike: Bike, foot: Footprints }

export function JourneyChip({ dayIndex, km, className }: { dayIndex: number; km?: number | null; className?: string }) {
  const label = formatKm(km)
  if (!label) return null
  return <p className={cn('rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-primary', className)}
    role="status" aria-label={`Tổng quãng đường ngày ${dayIndex + 1}: ${label}`}>
    Tổng {label}
  </p>
}

export function JourneyModeSwitch({ value, onChange }: { value?: string; onChange?: (id: JourneyModeId) => void }) {
  const mode = journeyMode(value)
  return <div className="flex items-center gap-0.5 rounded-lg border border-border-subtle bg-card p-0.5" role="radiogroup" aria-label="Phương tiện đo quãng đường">
    {JOURNEY_MODES.map(item => {
      const Icon = modeIcons[item.id]
      return <Button key={item.id} type="button" size="icon" variant={mode === item.id ? 'default' : 'ghost'}
        role="radio" aria-label={item.label} aria-checked={mode === item.id} aria-pressed={mode === item.id}
        className="size-8" onClick={() => onChange?.(item.id)}>
        <Icon aria-hidden="true" />
      </Button>
    })}
  </div>
}

export function RouteChips({ chips, className }: { chips?: { key: string; label: string; href: string }[]; className?: string }) {
  if (!chips?.length) return null
  return <div className={cn('flex flex-wrap items-center gap-2', chips.length > 1 && 'justify-between', className)}>
    {chips.map(chip => (
      <a key={chip.key} className="inline-flex min-h-8 items-center gap-1 rounded-md border border-border-subtle bg-card px-2.5 text-xs font-medium hover:bg-muted"
        href={chip.href} target="_blank" rel="noreferrer">
        <Route className="size-3.5" aria-hidden="true" /> {chip.label}
      </a>
    ))}
  </div>
}

export function DayRouteTools({ chips, dayIndex, km, className, mode, onModeChange }: {
  chips?: { key: string; label: string; href: string }[]
  dayIndex: number
  km?: number | null
  className?: string
  mode?: string
  onModeChange?: (id: JourneyModeId) => void
}) {
  const showMode = typeof onModeChange === 'function' && Boolean(chips?.length)
  if (!chips?.length && !formatKm(km)) return null
  return <div className={cn('flex flex-wrap items-center justify-between gap-2', chips && chips.length > 1 && 'flex-col items-stretch sm:flex-row sm:items-center', className)}>
    <RouteChips chips={chips} />
    <div className="flex items-center gap-2">
      <JourneyChip dayIndex={dayIndex} km={km} />
      {showMode && <JourneyModeSwitch value={mode} onChange={onModeChange} />}
    </div>
  </div>
}
