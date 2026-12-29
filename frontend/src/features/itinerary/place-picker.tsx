import { useEffect, useId, useRef, useState } from 'react'
import { MapPin } from 'lucide-react'
import { useLanguage } from '@/shared/lib/i18n'
import { cn } from '@/shared/lib/utils'
import { Input } from '@/shared/ui/input'
import { asPin, parseMapsPin, plusCodeIn, type PlacePin } from './pins'
import {
  resolvePlace as defaultResolvePlace,
  searchPlaces as defaultSearchPlaces,
  type PlaceSuggestion,
} from './maps-api'

export const SEARCH_MIN_LENGTH = 4
export const SEARCH_DEBOUNCE_MS = 500

export function shouldSearchPlaces({ query, touched, locked, composing }: { query: string; touched: boolean; locked: boolean; composing: boolean }) {
  if (locked || !touched || composing) return false
  return String(query || '').trim().length >= SEARCH_MIN_LENGTH
}

function suggestionParts(item: { name?: string; address?: string }) {
  const title = item?.name || ''
  const detail = item?.address && item.address !== title ? item.address : ''
  if (title || detail) return { title: title || detail, detail: title ? detail : '' }
  return { title: '', detail: '' }
}

export function PlacePicker({
  name = 'location',
  defaultValue = '',
  defaultMap = '',
  defaultLat,
  defaultLng,
  city = '',
  required = false,
  disabled = false,
  persistPin = true,
  className,
  searchPlaces = defaultSearchPlaces,
  resolvePlace = defaultResolvePlace,
  onLabelChange,
  onPinChange,
}: {
  name?: string
  defaultValue?: string
  defaultMap?: string
  defaultLat?: number | null
  defaultLng?: number | null
  city?: string
  required?: boolean
  disabled?: boolean
  persistPin?: boolean
  className?: string
  searchPlaces?: typeof defaultSearchPlaces
  resolvePlace?: typeof defaultResolvePlace
  onLabelChange?: (label: string) => void
  onPinChange?: (pin: { lat: string; lng: string } | null) => void
}) {
  const { language } = useLanguage()
  const listId = useId()
  const requestId = useRef(0)
  const abortRef = useRef<AbortController | null>(null)
  const lockedPick = useRef(false)
  const initial = asPin(defaultLat, defaultLng, defaultValue)
  if (initial && defaultMap) initial.map = defaultMap
  const savedPin = Boolean(initial)
  const [query, setQuery] = useState(defaultValue || '')
  const [pin, setPin] = useState<PlacePin | null>(savedPin ? initial : null)
  const [matches, setMatches] = useState<PlaceSuggestion[]>([])
  const [open, setOpen] = useState(false)
  const [touched, setTouched] = useState(false)
  const [composing, setComposing] = useState(false)
  const [loading, setLoading] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const [searched, setSearched] = useState(false)
  const [provider, setProvider] = useState('')
  const [forceProvider, setForceProvider] = useState('')

  function closeList() {
    setMatches([])
    setOpen(false)
  }

  function notify(nextPin: PlacePin | null, label: string) {
    onLabelChange?.(label)
    onPinChange?.(persistPin && nextPin ? { lat: String(nextPin.lat), lng: String(nextPin.lng) } : null)
  }

  function applyPin(next: { lat?: number; lng?: number; name?: string; map?: string } | null, label?: string) {
    const confirmed = next ? asPin(next.lat, next.lng, label || next.name || query) : null
    if (confirmed && next?.map) confirmed.map = next.map
    setPin(confirmed)
    const nextLabel = confirmed?.name || label || next?.name
    if (nextLabel) setQuery(nextLabel)
    notify(confirmed, nextLabel || query)
  }

  function invalidateLookups() {
    requestId.current += 1
    abortRef.current?.abort()
    abortRef.current = null
  }

  useEffect(() => {
    if (savedPin && !touched) return undefined
    if (!shouldSearchPlaces({ query, touched, locked: lockedPick.current, composing })) {
      invalidateLookups()
      if (lockedPick.current || query.trim().length < SEARCH_MIN_LENGTH) closeList()
      return undefined
    }
    const text = query.trim()
    const parsed = parseMapsPin(text)
    if (parsed) {
      applyPin(parsed, parsed.name || text)
      closeList()
      return undefined
    }
    plusCodeIn(text)
    const id = ++requestId.current
    const timer = window.setTimeout(() => {
      abortRef.current?.abort()
      const ac = new AbortController()
      abortRef.current = ac
      setLoading(true)
      searchPlaces(text, city, { signal: ac.signal, provider: forceProvider || undefined }).then(body => {
        if (id !== requestId.current) return
        setMatches(body.suggestions)
        setUnavailable(Boolean(body.unavailable))
        setProvider(body.provider || forceProvider || '')
        setSearched(true)
        setOpen(true)
        setLoading(false)
      }).catch(error => {
        if (error?.name === 'AbortError' || id !== requestId.current) return
        setMatches([])
        setUnavailable(true)
        setSearched(true)
        setOpen(true)
        setLoading(false)
      })
    }, SEARCH_DEBOUNCE_MS)
    return () => {
      window.clearTimeout(timer)
      if (id === requestId.current) abortRef.current?.abort()
    }
  }, [query, city, touched, composing, savedPin, forceProvider, searchPlaces])

  async function choose(item: PlaceSuggestion) {
    lockedPick.current = true
    invalidateLookups()
    if (item?.ref && (item.lat == null || item.lng == null)) {
      setLoading(true)
      try {
        const details = await resolvePlace(item.ref)
        if (details?.lat != null) applyPin(details, details.name || item.name)
        else {
          setPin(null)
          setQuery(item.name || query)
          notify(null, item.name || query)
        }
      } catch {
        setPin(null)
        setQuery(item.name || query)
        notify(null, item.name || query)
      } finally {
        setLoading(false)
      }
    } else {
      applyPin(item, item.name)
    }
    closeList()
    setSearched(false)
  }

  function onChange(value: string) {
    lockedPick.current = false
    setTouched(true)
    setQuery(value)
    setSearched(false)
    const parsed = parseMapsPin(value)
    if (parsed) {
      const next = { ...parsed, name: parsed.name || value.trim() }
      setPin(next)
      notify(next, value)
      return
    }
    const cleared = pin && value.trim() !== pin.name ? null : pin
    if (cleared !== pin) setPin(cleared)
    notify(cleared, value)
  }

  function useOpenStreetMap() {
    lockedPick.current = false
    setTouched(true)
    setForceProvider('nominatim')
    setSearched(false)
  }

  function saveLabelOnly() {
    lockedPick.current = true
    invalidateLookups()
    setPin(null)
    closeList()
    setSearched(false)
    notify(null, query)
  }

  const showStatus = open && !loading && searched && (unavailable || matches.length === 0)
  const showFallback = showStatus && provider !== 'nominatim'
  const copy = language === 'vi'
    ? {
      placeholder: 'Tìm địa điểm hoặc nhập địa chỉ',
      empty: 'Không tìm thấy địa điểm phù hợp.',
      unavailable: 'Tìm kiếm địa điểm tạm thời không khả dụng.',
      manual: 'Lưu tên địa điểm không ghim vị trí',
      fallback: 'Tìm bằng OpenStreetMap',
    }
    : {
      placeholder: 'Search for a place or type an address',
      empty: 'No matching place found.',
      unavailable: 'Place search is temporarily unavailable.',
      manual: 'Save the place name without pinning it',
      fallback: 'Search with OpenStreetMap',
    }

  return <div className={cn('relative grid gap-1.5', className)}>
    <Input name={name} value={query} required={required} maxLength={160} autoComplete="off" disabled={disabled}
      placeholder={copy.placeholder} role="combobox" aria-autocomplete="list" aria-busy={loading ? 'true' : 'false'}
      aria-expanded={open ? 'true' : 'false'} aria-controls={open ? listId : undefined}
      className="min-h-[41px] rounded-lg border-border-subtle bg-card shadow-none sm:min-h-10"
      onChange={event => onChange(event.target.value)}
      onCompositionStart={() => setComposing(true)}
      onCompositionEnd={event => { setComposing(false); onChange(event.currentTarget.value) }}
      onFocus={() => { if (!lockedPick.current && !savedPin && matches.length) setOpen(true) }}
      onBlur={() => window.setTimeout(() => setOpen(false), 120)} />
    {persistPin ? <>
      <input type="hidden" name="lat" value={pin?.lat ?? ''} />
      <input type="hidden" name="lng" value={pin?.lng ?? ''} />
      <input type="hidden" name="mapUrl" value={pin?.map ?? ''} />
    </> : null}
    {open && matches.length > 0 && (
      <ul id={listId} role="listbox" className="absolute top-full z-20 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-border-subtle bg-card p-1 shadow-md">
        {matches.map((item, index) => {
          const parts = suggestionParts(item)
          return <li key={`${item.ref || ''},${item.lat},${item.lng},${index}`} role="option">
            <button type="button" className="flex w-full items-start gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-muted"
              onMouseDown={event => event.preventDefault()} onClick={() => choose(item)}>
              <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0">
                <strong className="block wrap-break-word">{parts.title}</strong>
                {parts.detail ? <span className="block text-xs text-muted-foreground wrap-break-word">{parts.detail}</span> : null}
              </span>
            </button>
          </li>
        })}
      </ul>
    )}
    {showStatus && <p role="status" className="text-xs text-muted-foreground">{unavailable ? copy.unavailable : copy.empty}</p>}
    {showStatus && <div className="flex flex-wrap gap-x-3 gap-y-1">
      {showFallback && <button type="button" className="w-fit text-xs text-primary underline-offset-2 hover:underline"
        onMouseDown={event => event.preventDefault()} onClick={useOpenStreetMap}>{copy.fallback}</button>}
      <button type="button" className="w-fit text-xs text-primary underline-offset-2 hover:underline"
        onMouseDown={event => event.preventDefault()} onClick={saveLabelOnly}>{copy.manual}</button>
    </div>}
    <p className="text-xs text-muted-foreground">{copy.manual}</p>
  </div>
}
