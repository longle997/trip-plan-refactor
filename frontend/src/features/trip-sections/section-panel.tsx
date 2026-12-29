import { useId, useRef, useState } from 'react'
import { BedDouble, CarFront, ChevronDown, Columns3, KeyRound, MapPin, Pencil, Plus, Search, Star, Table2, Utensils, Vote } from 'lucide-react'
import { tripApi } from '@/shared/lib/api'
import type { CustomSection, EntryKind, SectionEntry, SectionId, Trip } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import { cn } from '@/shared/lib/utils'
import type { MessageKey } from '@/shared/lib/messages'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { ColumnsDialog } from '../itinerary/columns-dialog'
import { pollCopy } from '../polls/poll-copy'
import { PollDialog } from '../polls/poll-dialog'
import { WorkspaceDialog } from '../workspace/workspace-dialog'
import { tripCity } from '../itinerary/weather'
import { EntryEditor } from './entry-editor'
import { addLabel, entryFields } from './fields'
import { FavoriteCards } from './favorite-cards'
import { favoriteActivityLocation, placeSelectionKey, pollOptionNamesFromSelection } from './favorite-import'
import { sectionCopy } from './section-copy'
import { SectionRows } from './section-rows'
import { matchesSectionSearch } from './search'
import { sectionHash } from '@/features/sharing/share-link'

const tabs: Partial<Record<SectionId, Array<{ kind: EntryKind; label: MessageKey }>>> = {
  transport: [{ kind: 'ride', label: 'rideTab' }, { kind: 'rental', label: 'rentalTab' }],
  favorites: [{ kind: 'check-in', label: 'checkInTab' }, { kind: 'food', label: 'foodTab' }],
}
const panelInfo = {
  lodging: { icon: BedDouble, title: 'lodgingHeading', description: 'lodgingDescription' },
  transport: { icon: CarFront, title: 'transport', description: 'transportDescription' },
  favorites: { icon: Star, title: 'favoriteHeading', description: 'favoriteDescription' },
  custom: { icon: Table2, title: 'customEntryName', description: 'customDescription' },
} as const

type Editing = { entry?: SectionEntry; revision: number; remove?: boolean; photoOnly?: boolean; prefillName?: string }
export type SectionEntryPrefill = { kind: 'lodging' | 'ride' | 'rental'; name: string }

export function CustomTitleEditor({ trip, custom, close, updated }: {
  trip: Trip; custom?: CustomSection; close: () => void; updated: (trip: Trip) => void
}) {
  const { t } = useLanguage()
  const [title, setTitle] = useState(custom?.title ?? '')
  const [revision] = useState(trip.revision)
  return <WorkspaceDialog title={custom ? 'renameCustomSection' : 'addCustomSection'} description="customDescription"
    close={close} submitLabel="sectionSave" disabled={!title.trim()} save={async () => {
      const result = await tripApi.saveCustomSection(trip.id, {
        title: title.trim(), columns: custom?.columns ?? [], confirmRemovedIds: [], expectedRevision: revision,
      }, custom?.id)
      updated(result)
      if (!custom) {
        const known = new Set(trip.sectionData.customSections.map(section => section.id))
        const created = result.sectionData.customSections.find(section => !known.has(section.id))
        if (created) window.location.hash = sectionHash(created.id, window.location.hash)
      }
    }}>
    <Label htmlFor="custom-section-name">{t('customSectionName')}</Label>
    <Input id="custom-section-name" required maxLength={80} value={title} onChange={event => setTitle(event.target.value)} />
  </WorkspaceDialog>
}

export function SectionPanel({ active, trip, updated, initialEntry, onAddToItinerary }: {
  active: SectionId; trip: Trip; updated: (value: Trip) => void; initialEntry?: SectionEntryPrefill
  onAddToItinerary?: (location: string) => void
}) {
  const { t, language } = useLanguage()
  const copy = sectionCopy[language]
  const definition = trip.sectionData.customSections.find(section => section.id === active)
  const choices = tabs[active]
  const prefill = trip.access !== 'viewer' ? initialEntry : undefined
  const [kind, setKind] = useState<EntryKind>(prefill?.kind ?? choices?.[0]?.kind ?? (active === 'lodging' ? 'lodging' : 'custom'))
  const [editing, setEditing] = useState<Editing | undefined>(() => prefill
    ? { prefillName: prefill.name, revision: trip.revision }
    : undefined)
  const [columns, setColumns] = useState<{ revision: number; values: CustomSection['columns'] }>()
  const [rename, setRename] = useState(false)
  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [votePickerOpen, setVotePickerOpen] = useState(false)
  const [selectedPlaces, setSelectedPlaces] = useState(() => new Set<string>())
  const [pollFromPlaces, setPollFromPlaces] = useState<{ revision: number; optionNames: string[] }>()
  const searchId = useId()
  const tabSummaryId = useId()
  const searchInput = useRef<HTMLInputElement>(null)
  const mobileTools = useRef<HTMLDetailsElement>(null)
  const mobileToolsToggle = useRef<HTMLElement>(null)
  const add = useRef<HTMLButtonElement>(null)
  const trigger = useRef<HTMLElement | null>(null)
  const editable = trip.access !== 'viewer'
  const builtinColumnsKind = kind === 'lodging' || kind === 'ride' || kind === 'rental' ? kind : undefined
  const columnDefinitions = definition?.columns ?? (builtinColumnsKind ? trip.sectionData.builtinColumns?.[builtinColumnsKind] ?? [] : [])
  const fields = entryFields(kind, columnDefinitions).filter(field => editable || field.key !== 'phone')
  const rows = trip.sectionData.entries.filter(row => row.kind === kind && row.sectionId === (definition?.id ?? null))
  const visible = rows.filter(row => matchesSectionSearch(fields.flatMap(field => {
    const value = row.values[field.key]
    const choice = field.choices?.find(item => item.value === value)
    return [value ?? '', choice ? (typeof choice.label === 'string' ? t(choice.label) : choice.label.text) : '']
  }), query))
  const descriptor = active === 'lodging' || active === 'transport' || active === 'favorites'
    ? panelInfo[active] : panelInfo.custom
  const Icon = descriptor.icon
  const favoriteKind = kind === 'check-in' || kind === 'food' ? kind : undefined
  const displayTitle = definition?.title ?? t(kind === 'rental' ? 'rentalTab' : descriptor.title)
  const displayDescription = kind === 'rental' ? copy.rentalDescription : t(descriptor.description)
  const favoriteCounts = {
    'check-in': trip.sectionData.entries.filter(row => row.kind === 'check-in' && row.sectionId === null).length,
    food: trip.sectionData.entries.filter(row => row.kind === 'food' && row.sectionId === null).length,
  }
  const hasSearch = !favoriteKind && rows.length > 0
  const hasTableTools = editable && Boolean(definition || builtinColumnsKind)

  function toggleSearch() {
    const next = !searchOpen
    setSearchOpen(next)
    if (!next) setQuery('')
    if (mobileTools.current) mobileTools.current.open = false
    if (next) requestAnimationFrame(() => searchInput.current?.focus())
    else if (mobileToolsToggle.current?.getClientRects().length) mobileToolsToggle.current.focus()
  }

  function openTool(button: HTMLElement, tool: 'rename' | 'columns') {
    trigger.current = mobileTools.current?.contains(button) ? mobileToolsToggle.current : button
    if (mobileTools.current) mobileTools.current.open = false
    if (tool === 'rename') setRename(true)
    else setColumns({ revision: trip.revision, values: columnDefinitions })
  }
  function close() {
    setEditing(undefined); setColumns(undefined); setRename(false)
    requestAnimationFrame(() => (trigger.current?.isConnected && trigger.current.getClientRects().length ? trigger.current : add.current)?.focus())
  }
  function open(button: HTMLElement, entry?: SectionEntry, remove?: boolean) {
    trigger.current = button
    setEditing({ entry, remove, revision: trip.revision })
  }

  function openRow(row: SectionEntry, button: HTMLElement, remove?: boolean) { open(button, row, remove) }

  function openRowPhoto(row: SectionEntry, button: HTMLElement) {
    trigger.current = button
    setEditing({ entry: row, photoOnly: true, revision: trip.revision })
  }

  function togglePlaceSelection(row: SectionEntry) {
    if (kind !== 'check-in' && kind !== 'food') return
    const key = placeSelectionKey(kind, row.id)
    setSelectedPlaces(previous => {
      const next = new Set(previous)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function rowBySelectionKey(key: string) {
    const [listKind, id] = key.split(':') as ['check-in' | 'food', string]
    return trip.sectionData.entries.find(row => row.kind === listKind && row.id === id)
  }

  function continueVoteImport() {
    const optionNames = pollOptionNamesFromSelection(selectedPlaces, rowBySelectionKey)
    if (optionNames.length < 2) return
    setPollFromPlaces({ revision: trip.revision, optionNames })
  }

  function cancelVotePicker() {
    setVotePickerOpen(false)
    setSelectedPlaces(new Set())
  }

  function tools(mobile: boolean) {
    const buttonClass = mobile ? 'min-h-11 justify-start' : 'min-h-9 px-2.5 text-xs'
    return <>
      {hasSearch && <Button type="button" variant="outline" className={buttonClass}
        aria-controls={searchOpen ? searchId : undefined} aria-expanded={searchOpen} onClick={toggleSearch}>
        <Search aria-hidden="true" />{t('sectionSearch')}
      </Button>}
      {hasTableTools && definition && <Button type="button" variant="outline" className={buttonClass}
        onClick={event => openTool(event.currentTarget, 'rename')}><Pencil aria-hidden="true" />{t('renameCustomSection')}</Button>}
      {hasTableTools && <Button type="button" variant="outline" className={buttonClass}
        onClick={event => openTool(event.currentTarget, 'columns')}><Columns3 aria-hidden="true" />{t('manageColumns')}</Button>}
    </>
  }

  return <Card className="gap-0 rounded-2xl border-border-subtle py-0">
    <CardContent className="grid min-w-0 gap-4 px-4 py-5 md:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 tabIndex={-1} aria-describedby={favoriteKind ? tabSummaryId : undefined} className="flex flex-wrap items-center gap-2 text-xl font-bold tracking-tight text-primary md:text-2xl">
            {!definition && !favoriteKind && <Icon className="size-5 shrink-0" aria-hidden="true" />}
            <span className="wrap-break-word">{displayTitle}</span>
            {favoriteKind && <span aria-hidden="true" className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold tracking-normal">
              {favoriteKind === 'food' ? copy.foodCount(rows.length) : copy.placeCount(rows.length)}
            </span>}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{displayDescription}</p>
        </div>
        {(hasSearch || hasTableTools) && <details ref={mobileTools} className="relative shrink-0 md:hidden">
          <summary ref={mobileToolsToggle} aria-label={copy.tools}
            className="flex size-11 cursor-pointer list-none items-center justify-center rounded-md border border-border-subtle bg-card focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            <ChevronDown aria-hidden="true" className="size-4" />
          </summary>
          <div className="absolute right-0 z-[3] mt-1 grid min-w-max gap-1.5 rounded-lg border border-border-subtle bg-card p-2 shadow-md">{tools(true)}</div>
        </details>}
        {editable && <div className="fixed inset-x-0 bottom-[calc(var(--workspace-dock-height)+env(safe-area-inset-bottom))] z-10 border-t border-border-subtle bg-background px-3 py-2 md:static md:shrink-0 md:border-0 md:bg-transparent md:p-0">
          <Button ref={add} type="button" className="min-h-11 w-full md:min-h-9 md:w-auto"
            onClick={event => open(event.currentTarget)}><Plus aria-hidden="true" />{t(addLabel[kind])}</Button>
        </div>}
      </div>
      {choices && <div className="grid w-full min-w-0 grid-cols-2 gap-1 rounded-xl bg-muted p-1.5" role="group"
        aria-label={t(descriptor.title)} aria-describedby={favoriteKind ? tabSummaryId : undefined}>
        {favoriteKind && <span className="sr-only" id={tabSummaryId}>{copy.favoriteCounts(favoriteCounts['check-in'], favoriteCounts.food)}</span>}
        {choices.map(choice => {
          const activeChoice = choice.kind === kind
          const ChoiceIcon = choice.kind === 'food' ? Utensils : choice.kind === 'check-in' ? MapPin : choice.kind === 'rental' ? KeyRound : CarFront
          const count = choice.kind === 'check-in' || choice.kind === 'food' ? favoriteCounts[choice.kind] : undefined
          return <Button key={choice.kind} type="button" aria-pressed={activeChoice}
            variant={activeChoice ? 'default' : 'ghost'}
            className={cn('min-h-11 min-w-0 gap-1.5 px-2 text-xs font-semibold md:min-h-9 md:text-sm',
              activeChoice && 'md:bg-secondary md:text-primary md:hover:bg-secondary')}
            onClick={() => { setKind(choice.kind); setQuery(''); setSearchOpen(false) }}>
            <ChoiceIcon aria-hidden="true" />{t(choice.label)}
            {count !== undefined && <span aria-hidden="true" className={cn('rounded-full px-1.5 py-0.5 tabular-nums',
              activeChoice ? 'bg-primary-foreground/20 md:bg-primary/10' : 'bg-secondary')}>{count}</span>}
          </Button>
        })}
      </div>}
      {(hasSearch || hasTableTools) && <div className="hidden flex-wrap justify-end gap-2 md:flex">{tools(false)}</div>}
      {editable && favoriteKind && rows.length > 0 && <div>
        {!votePickerOpen
          ? <Button type="button" variant="outline" className="min-h-11 md:min-h-9" onClick={() => setVotePickerOpen(true)}>
            <Vote aria-hidden="true" />{t('createPollFromPlaces')}
          </Button>
          : <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-secondary/60 px-3 py-2.5" role="status" aria-live="polite">
            <span className="text-sm">{t('selectedPlaceCount').replace('{count}', String(selectedPlaces.size))}</span>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" className="min-h-11 md:min-h-8" onClick={cancelVotePicker}>{t('cancel')}</Button>
              <Button type="button" className="min-h-11 md:min-h-8" disabled={selectedPlaces.size < 2} onClick={continueVoteImport}>{t('continuePoll')}</Button>
            </div>
          </div>}
      </div>}
      {(favoriteKind || searchOpen) && <div className={cn('grid min-w-0 gap-2', favoriteKind && 'md:max-w-96')}>
        <Label className="text-xs" htmlFor={searchId}>{t('sectionSearch')}</Label>
        <Input ref={searchInput} className="min-h-11" id={searchId} type="search" maxLength={160} value={query}
          placeholder={favoriteKind === 'food' ? copy.foodSearch : favoriteKind === 'check-in' ? copy.placeSearch : t('sectionSearchHint')}
          onChange={event => setQuery(event.target.value)} />
      </div>}
      {visible.length ? (favoriteKind
        ? <FavoriteCards rows={visible} kind={favoriteKind} editable={editable} edit={openRow} addPhoto={openRowPhoto}
          addToItinerary={onAddToItinerary ? row => onAddToItinerary(favoriteActivityLocation(row)) : undefined}
          votePicker={votePickerOpen} selectedKeys={selectedPlaces} onToggleSelect={togglePlaceSelection}
          onToggleEaten={async (row, eaten) => updated(await tripApi.saveSectionEntry(trip.id, {
            kind: 'food', values: { ...row.values, eaten }, sectionId: null,
          }, trip.revision, row.id))} />
        : <SectionRows rows={visible} fields={fields} kind={kind} editable={editable} edit={openRow} addPhoto={openRowPhoto} />)
        : <p role="status" className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">{t(rows.length ? 'sectionNoResults' : 'sectionEmpty')}</p>}
    </CardContent>
    {editing && editable && <EntryEditor kind={kind} row={editing.entry} photoOnly={editing.photoOnly} prefillName={editing.prefillName} fields={fields} close={close}
      city={tripCity(trip)}
      remove={editing.remove && editing.entry ? async () => updated(await tripApi.deleteSectionEntry(trip.id, editing.entry!.id, editing.revision)) : undefined}
      save={async (values, photos) => updated(await tripApi.saveSectionEntry(trip.id, {
        kind, values, sectionId: definition?.id ?? null, ...(photos?.length ? { photos } : {}),
      }, editing.revision, editing.entry?.id))} />}
    {definition && editable && rename && <CustomTitleEditor trip={trip} custom={definition} close={close} updated={updated} />}
    {editable && pollFromPlaces && <PollDialog
      state={{ mode: 'edit', revision: pollFromPlaces.revision, prefill: { category: 'activity', optionNames: pollFromPlaces.optionNames } }}
      trip={trip} c={pollCopy(language)}
      close={() => setPollFromPlaces(undefined)}
      updated={next => {
        updated(next)
        cancelVotePicker()
        setPollFromPlaces(undefined)
      }} />}
    {editable && columns && <ColumnsDialog editor={{ columns: columns.values, revision: columns.revision }}
      close={close} save={async draft => {
        if (definition) updated(await tripApi.saveCustomSection(trip.id, { ...draft, title: definition.title }, definition.id))
        else if (builtinColumnsKind) updated(await tripApi.saveSectionColumns(trip.id, builtinColumnsKind, draft))
      }} />}
  </Card>
}
