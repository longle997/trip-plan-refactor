import { useRef, useState } from 'react'
import { BedDouble, CarFront, Columns3, MapPin, Pencil, Plus, Star, Table2 } from 'lucide-react'
import { tripApi } from '@/shared/lib/api'
import type { CustomSection, EntryKind, SectionEntry, SectionId, Trip } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import type { MessageKey } from '@/shared/lib/messages'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { ColumnsDialog } from '../itinerary/columns-dialog'
import { WorkspaceDialog } from '../workspace/workspace-dialog'
import { EntryEditor } from './entry-editor'
import { addLabel, entryFields } from './fields'
import { SectionRows } from './section-rows'
import { matchesSectionSearch } from './search'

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

type Editing = { entry?: SectionEntry; revision: number; remove?: boolean }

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
        if (created) window.location.hash = created.id
      }
    }}>
    <Label htmlFor="custom-section-name">{t('customSectionName')}</Label>
    <Input id="custom-section-name" required maxLength={80} value={title} onChange={event => setTitle(event.target.value)} />
  </WorkspaceDialog>
}

export function SectionPanel({ active, trip, updated }: { active: SectionId; trip: Trip; updated: (value: Trip) => void }) {
  const { t } = useLanguage()
  const definition = trip.sectionData.customSections.find(section => section.id === active)
  const choices = tabs[active]
  const [kind, setKind] = useState<EntryKind>(choices?.[0]?.kind ?? (active === 'lodging' ? 'lodging' : 'custom'))
  const [editing, setEditing] = useState<Editing>()
  const [columns, setColumns] = useState<{ revision: number; values: CustomSection['columns'] }>()
  const [rename, setRename] = useState(false)
  const [query, setQuery] = useState('')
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
  function close() {
    setEditing(undefined); setColumns(undefined); setRename(false)
    requestAnimationFrame(() => (trigger.current?.isConnected ? trigger.current : add.current)?.focus())
  }
  function open(button: HTMLElement, entry?: SectionEntry, remove?: boolean) {
    trigger.current = button
    setEditing({ entry, remove, revision: trip.revision })
  }

  return <Card className="gap-0 rounded-2xl border-border-subtle py-0">
    <CardContent className="grid min-w-0 gap-4 px-4 py-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 tabIndex={-1} className="flex items-center gap-2 text-xl font-bold tracking-tight text-primary md:text-2xl">
            <Icon className="size-5 shrink-0" aria-hidden="true" /><span className="break-words">{definition?.title ?? t(descriptor.title)}</span>
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{t(descriptor.description)}</p>
        </div>
        {editable && <div className="fixed inset-x-0 bottom-[calc(49px+max(.25rem,env(safe-area-inset-bottom)))] z-10 border-t border-border bg-background px-3 py-2 md:static md:border-0 md:bg-transparent md:p-0">
          <Button ref={add} type="button" className="min-h-11 w-full md:w-auto"
            onClick={event => open(event.currentTarget)}><Plus aria-hidden="true" />{t(addLabel[kind])}</Button>
        </div>}
      </div>
      {choices && <div className="flex gap-1 rounded-xl bg-muted p-1.5 md:w-fit" role="group" aria-label={t(descriptor.title)}>
        {choices.map(choice => <Button key={choice.kind} type="button" aria-pressed={choice.kind === kind}
          variant={choice.kind === kind ? 'default' : 'ghost'} className="min-h-11 flex-1"
          onClick={() => { setKind(choice.kind); setQuery('') }}>
          {active === 'favorites' ? <MapPin aria-hidden="true" /> : <CarFront aria-hidden="true" />}{t(choice.label)}
        </Button>)}
      </div>}
      {editable && (definition || builtinColumnsKind) && <div className="flex flex-wrap gap-2">
        {definition && <Button type="button" variant="outline" className="min-h-11" onClick={event => { trigger.current = event.currentTarget; setRename(true) }}><Pencil aria-hidden="true" />{t('renameCustomSection')}</Button>}
        <Button type="button" variant="outline" className="min-h-11" onClick={event => {
          trigger.current = event.currentTarget
          setColumns({ revision: trip.revision, values: columnDefinitions })
        }}><Columns3 aria-hidden="true" />{t('manageColumns')}</Button>
      </div>}
      {!!rows.length && <div className="grid gap-2">
        <Label htmlFor="workspace-entry-search">{t('sectionSearch')}</Label>
        <Input className="min-h-11" id="workspace-entry-search" type="search" maxLength={160} value={query}
          placeholder={t('sectionSearchHint')} onChange={event => setQuery(event.target.value)} />
      </div>}
      {visible.length ? <SectionRows rows={visible} fields={fields} custom={kind === 'custom'} editable={editable} edit={(row, button, remove) => open(button, row, remove)} />
        : <p role="status" className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">{t(rows.length ? 'sectionNoResults' : 'sectionEmpty')}</p>}
    </CardContent>
    {editing && editable && <EntryEditor kind={kind} row={editing.entry} fields={fields} close={close}
      remove={editing.remove && editing.entry ? async () => updated(await tripApi.deleteSectionEntry(trip.id, editing.entry!.id, editing.revision)) : undefined}
      save={async values => updated(await tripApi.saveSectionEntry(trip.id, {
        kind, values, sectionId: definition?.id ?? null,
      }, editing.revision, editing.entry?.id))} />}
    {definition && editable && rename && <CustomTitleEditor trip={trip} custom={definition} close={close} updated={updated} />}
    {editable && columns && <ColumnsDialog editor={{ columns: columns.values, revision: columns.revision }}
      close={close} save={async draft => {
        if (definition) updated(await tripApi.saveCustomSection(trip.id, { ...draft, title: definition.title }, definition.id))
        else if (builtinColumnsKind) updated(await tripApi.saveSectionColumns(trip.id, builtinColumnsKind, draft))
      }} />}
  </Card>
}
