import { TripAttachmentScope } from '@/features/attachments/trip-attachments'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { ChevronDown, Columns3, Clock3, Plus, Settings2, Sunrise } from 'lucide-react'
import { tripApi } from '@/shared/lib/api'
import type { ActivityDraft, DaysDraft, ItineraryColumnsEdit, MemberDraft, PollCategory, Trip, TripDay, TripPreferences, WorkspaceSection } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import { useResource } from '@/shared/lib/use-resource'
import { cn } from '@/shared/lib/utils'
import { Brand } from '@/shared/ui/brand'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { LanguagePicker } from '@/shared/ui/language-picker'
import { ErrorState, Loading } from '@/shared/ui/load-state'
import { ActivityDialog, type ActivityEditor } from './activity-dialog'
import { DayPlan, type PlanOrder } from './day-plans'
import { DayNavigation } from './day-navigation'
import { DaySettingsDialog } from './day-settings-dialog'
import { TripSettingsDialog } from './trip-settings-dialog'
import { AddDayDialog } from './add-day-dialog'
import { RenameTripDialog } from '@/features/workspace/rename-trip-dialog'
import { ColumnsDialog, type ColumnsEditor } from './columns-dialog'
import { SessionButton } from '@/features/session/session-button'
import { useSession } from '@/features/session/session-provider'
import { ExcelImportDialog } from '@/features/excel/excel-import-dialog'

import { Members } from '@/features/workspace/members'
import { WorkspaceActionBar } from '@/features/workspace/workspace-action-bar'
import { sectionHash } from '@/features/sharing/share-link'
import { useActiveSection, WorkspaceNavigation } from '@/features/workspace/navigation'
import { SectionsDialog } from '@/features/workspace/sections-dialog'
import { AddSectionDialog, ReorderSectionsDialog } from '@/features/workspace/section-actions'
import { TripHeading } from '@/features/workspace/trip-heading'
import { PollPanel } from '@/features/polls/poll-panel'
import { optionEntryTarget } from '@/features/polls/option-entry-target'
import { FinancePanel } from '@/features/finance/finance-panel'
import { SectionPanel, type SectionEntryPrefill } from '@/features/trip-sections/section-panel'

function Workspace({ trip, viewKey, save, addDay, saveDays, deleteActivity, saveSettings, saveColumns, onImported, saveMember, deleteMember, saveSections }: {
  trip: Trip
  viewKey?: string
  save: (editor: ActivityEditor, draft: ActivityDraft, dayId: string) => Promise<string | undefined>
  addDay: (date: string | null, expectedRevision: number) => Promise<Trip>
  saveDays: (draft: DaysDraft) => Promise<void>
  deleteActivity: (editor: ActivityEditor) => Promise<void>
  saveSettings: (preferences: TripPreferences) => Promise<void>
  saveColumns: (preferences: ItineraryColumnsEdit) => Promise<void>
  onImported: (trip: Trip) => void
  saveMember: (draft: MemberDraft, revision: number, id?: string) => Promise<void>
  deleteMember: (id: string, revision: number) => Promise<void>
  saveSections: (sections: WorkspaceSection[], revision: number) => Promise<void>
}) {
  const { t } = useLanguage()
  const active = useActiveSection(trip)
  const lastSection = useRef(active)
  const content = useRef<HTMLElement>(null)
  const manageTrigger = useRef<HTMLButtonElement | null>(null)
  const sectionDestination = useRef(false)
  const [sectionEditor, setSectionEditor] = useState<{ mode: 'manage' | 'add' | 'reorder'; trip: Trip }>()
  const [selected, setSelected] = useState<string | null>(trip.days[0]?.id ?? null)
  const [toolsOpen, setToolsOpen] = useState(false)
  const toolsId = useId()
  const [orderOverride, setOrder] = useState<PlanOrder>()
  const order = orderOverride ?? trip.itineraryMode
  const [columnsEditor, setColumnsEditor] = useState<ColumnsEditor>()
  const [preferences, setPreferences] = useState<TripPreferences>()
  const [editor, setEditor] = useState<ActivityEditor>()
  // Both day dialogs work on the days and revision captured when they opened.
  const [dayEditor, setDayEditor] = useState<{ mode: 'add' | 'settings'; days: TripDay[]; revision: number }>()
  const [renaming, setRenaming] = useState<TripPreferences>()
  const renameTrigger = useRef<HTMLButtonElement>(null)
  const [sectionPrefill, setSectionPrefill] = useState<SectionEntryPrefill & { section: 'lodging' | 'transport' }>()
  const addActivityTrigger = useRef<HTMLButtonElement>(null)
  const addDayTrigger = useRef<HTMLButtonElement>(null)
  const editorTrigger = useRef<HTMLButtonElement | null>(null)
  const currentDay = trip.days.find(day => day.id === selected)
  const displayDays = currentDay ? [currentDay] : trip.days
  const activityDay = currentDay ?? trip.days[0]
  const canEdit = trip.access !== 'viewer'

  useEffect(() => {
    if (lastSection.current === active) return
    lastSection.current = active
    if (sectionPrefill) {
      // SectionPanel consumes the draft only on its first render at the destination.
      setSectionPrefill(undefined)
      if (sectionPrefill.section === active && canEdit) return
    }
    if (active !== 'itinerary') setEditor(undefined)
    else if (editor?.prefillTitle && canEdit) return
    const panel = content.current?.querySelector<HTMLElement>('[data-workspace-panel]:not([hidden])')
    panel?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [active, canEdit, editor?.prefillTitle, sectionPrefill])

  function usePollOption(category: PollCategory, name: string) {
    const target = optionEntryTarget[category]
    if (!canEdit || !trip.sections.some(section => section.id === target.section && section.visible)) return
    if (target.section === 'itinerary') {
      const day = trip.days[0]
      editorTrigger.current = null
      setSelected(day?.id ?? null)
      setEditor({ dayId: day?.id ?? '', revision: trip.revision, prefillTitle: name })
    } else {
      setSectionPrefill({ ...target, name })
    }
    window.location.hash = sectionHash(target.section, window.location.hash)
  }

  function openEditor(next: ActivityEditor, trigger: HTMLButtonElement) {
    editorTrigger.current = trigger
    setEditor({ ...next, revision: trip.revision })
  }

  function closeEditor() {
    const trigger = editorTrigger.current
    setEditor(undefined)
    requestAnimationFrame(() => (trigger?.isConnected ? trigger : addActivityTrigger.current ?? addDayTrigger.current)?.focus())
  }

  function closeDayEditor() {
    const trigger = editorTrigger.current
    setDayEditor(undefined)
    requestAnimationFrame(() => (trigger?.isConnected && !trigger.disabled ? trigger : addDayTrigger.current)?.focus())
  }

  function openColumns(trigger: HTMLButtonElement, focusColumn?: string) {
    editorTrigger.current = trigger
    setColumnsEditor({ columns: trip.columns, revision: trip.revision, focusColumn })
  }

  function closeColumns() {
    const trigger = editorTrigger.current
    setColumnsEditor(undefined)
    requestAnimationFrame(() => (trigger?.isConnected ? trigger : addDayTrigger.current)?.focus())
  }

  function closePreferences() {
    const trigger = editorTrigger.current
    setPreferences(undefined)
    requestAnimationFrame(() => trigger?.focus())
  }

  function openDayEditor(mode: 'add' | 'settings', trigger: HTMLButtonElement) {
    editorTrigger.current = trigger
    setDayEditor({ mode, days: trip.days, revision: trip.revision })
  }

  function openRename(trigger: HTMLButtonElement) {
    renameTrigger.current = trigger
    setRenaming({ title: trip.title, itineraryMode: trip.itineraryMode, expectedRevision: trip.revision })
  }

  function closeRename() {
    setRenaming(undefined)
    requestAnimationFrame(() => renameTrigger.current?.focus())
  }

  function openSections(trigger: HTMLButtonElement, mode: 'manage' | 'add' | 'reorder' = 'manage') {
    manageTrigger.current = trigger
    sectionDestination.current = false
    setSectionEditor({ trip, mode })
  }

  function closeSections() {
    setSectionEditor(undefined)
    if (!sectionDestination.current) requestAnimationFrame(() => manageTrigger.current?.focus())
  }

  function selectAddedSection(id: string) {
    const destination = sectionHash(id, window.location.hash)
    sectionDestination.current = window.location.hash !== destination
    window.location.hash = destination
  }

  return <div className="grid min-h-dvh min-w-0 [--workspace-dock-height:64px] lg:grid-cols-[16rem_minmax(0,1fr)]">
    <WorkspaceNavigation trip={trip} active={active} />
    <div className="min-w-0">
      <TripHeading trip={trip} rename={canEdit ? openRename : undefined} manage={canEdit ? openSections : undefined}
        add={canEdit ? trigger => openSections(trigger, 'add') : undefined}
        reorder={canEdit ? trigger => openSections(trigger, 'reorder') : undefined} />
      <main ref={content} className="px-2.5 pt-6 pb-[calc(var(--workspace-dock-height)+5rem+env(safe-area-inset-bottom))] sm:px-6 md:pb-20 lg:pb-10 lg:px-7">
        <div data-workspace-panel hidden={active !== 'members'}><Members trip={trip} save={saveMember} remove={deleteMember} /></div>
        {active === 'expenses' && <div data-workspace-panel><TripAttachmentScope tripId={trip.id} revision={trip.revision} viewKey={viewKey}><FinancePanel trip={trip} updated={onImported} /></TripAttachmentScope></div>}
        {active === 'polls' && <div data-workspace-panel><PollPanel trip={trip} updated={onImported} useOption={usePollOption} /></div>}
        {active !== 'itinerary' && active !== 'members' && active !== 'expenses' && active !== 'polls' && <div data-workspace-panel>
          {active === 'lodging' || active === 'favorites'
            ? <TripAttachmentScope tripId={trip.id} revision={trip.revision} viewKey={viewKey}><SectionPanel key={active} active={active} trip={trip} updated={onImported}
              initialEntry={sectionPrefill?.section === active ? sectionPrefill : undefined} /></TripAttachmentScope>
            : <SectionPanel key={active} active={active} trip={trip} updated={onImported}
              initialEntry={sectionPrefill?.section === active ? sectionPrefill : undefined} />}
        </div>}
        <div data-workspace-panel hidden={active !== 'itinerary'}>
        <Card className="gap-0 overflow-hidden rounded-2xl border-border-subtle py-0">
          <CardContent className="grid min-w-0 gap-5 px-4 py-5 md:px-6 md:py-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h2 tabIndex={-1} className="text-xl font-bold tracking-tight text-primary md:text-2xl">{t('dailyPlan')}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{t(canEdit ? 'dailyDescription' : 'itineraryViewerDescription')}</p>
              </div>
              {canEdit && <Button type="button" variant="outline" size="icon" aria-label={t('itineraryTools')}
                aria-expanded={toolsOpen} aria-controls={toolsId} className="size-11 shrink-0 border-border-subtle bg-card md:hidden"
                onClick={() => setToolsOpen(open => !open)}>
                <ChevronDown aria-hidden="true" className={cn(toolsOpen && 'rotate-180')} />
              </Button>}
              {canEdit && <WorkspaceActionBar className="justify-end md:ml-auto">
                <Button variant="outline" className="hidden border-border-subtle bg-card md:inline-flex" disabled={!trip.days.length}
                  onClick={event => openDayEditor('settings', event.currentTarget)}>{t('daySettings')}</Button>
                <Button ref={addDayTrigger} variant="outline" className="min-h-11 flex-1 border-border-subtle bg-card text-xs md:min-h-0 md:flex-none md:text-sm" disabled={trip.days.length >= 366}
                  onClick={event => openDayEditor('add', event.currentTarget)}><Plus aria-hidden="true" />{t('addDay')}</Button>
                <Button ref={addActivityTrigger} className="min-h-11 flex-1 text-xs md:min-h-0 md:flex-none md:text-sm"
                  onClick={event => openEditor({ dayId: activityDay?.id ?? '' }, event.currentTarget)}><Plus aria-hidden="true" />{t('addActivity')}</Button>
              </WorkspaceActionBar>}
            </div>
            <div className="mt-4 grid min-w-0 gap-2 xl:flex xl:flex-wrap xl:items-center">
              <DayNavigation days={trip.days} selectedDayId={currentDay?.id ?? null} onSelect={setSelected} />
              <div role="group" aria-label={t('activityListFormat')} className="flex min-w-0 items-center gap-1 rounded-xl border border-border/50 bg-muted p-1 xl:self-start">
                <Button aria-pressed={order === 'grouped'} variant={order === 'grouped' ? 'default' : 'ghost'}
                  className="min-h-11 flex-1 text-xs font-semibold md:text-sm" onClick={() => setOrder('grouped')}><Sunrise />{t('grouped')}</Button>
                <Button aria-pressed={order === 'chronological'} variant={order === 'chronological' ? 'default' : 'ghost'}
                  className="min-h-11 flex-1 text-xs font-semibold md:text-sm" onClick={() => setOrder('chronological')}><Clock3 />{t('chronological')}</Button>
              </div>
              {canEdit && <div className="hidden items-center gap-2 md:flex xl:ml-auto">
                <Button variant="outline" className="hidden border-border-subtle bg-card xl:inline-flex" onClick={event => openColumns(event.currentTarget)}>
                  <Columns3 aria-hidden="true" />{t('manageColumns')}
                </Button>
                <Button type="button" variant="outline" size="icon" aria-label={t('itineraryTools')}
                  aria-expanded={toolsOpen} aria-controls={toolsId} className="border-border-subtle bg-card"
                  onClick={() => setToolsOpen(open => !open)}>
                  <ChevronDown aria-hidden="true" className={cn(toolsOpen && 'rotate-180')} />
                </Button>
              </div>}
            </div>
            {canEdit && <div id={toolsId} className={cn(
              'flex flex-wrap gap-2 rounded-xl border border-border-subtle bg-muted p-2',
              !toolsOpen && 'hidden',
            )}>
              <Button variant="outline" className="min-h-11 border-border-subtle bg-card" onClick={event => {
                editorTrigger.current = event.currentTarget
                setPreferences({ title: trip.title, itineraryMode: trip.itineraryMode, expectedRevision: trip.revision })
              }}><Settings2 aria-hidden="true" />{t('tripSettings')}</Button>
              <Button variant="outline" className="min-h-11 border-border-subtle bg-card xl:hidden" onClick={event => openColumns(event.currentTarget)}>
                <Columns3 aria-hidden="true" />{t('manageColumns')}
              </Button>
              <Button variant="outline" className="min-h-11 border-border-subtle bg-card md:hidden" disabled={!trip.days.length}
                onClick={event => openDayEditor('settings', event.currentTarget)}><Settings2 aria-hidden="true" />{t('daySettings')}</Button>
              <ExcelImportDialog tripId={trip.id} revision={trip.revision} onImported={onImported} />
            </div>}
            {!trip.days.length && <p className="rounded-lg border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">{t('noDays')}</p>}
            {displayDays.map(day => <DayPlan key={day.id} day={day} columns={trip.columns}
              editColumn={canEdit ? (id, trigger) => openColumns(trigger, id) : undefined}
              number={!currentDay ? trip.days.indexOf(day) + 1 : undefined} order={order}
              edit={canEdit ? (activity, trigger) => openEditor({ dayId: day.id, activity }, trigger) : undefined}
              remove={canEdit ? (activity, trigger) => openEditor({ dayId: day.id, activity, deleteOnly: true }, trigger) : undefined} />)}
          </CardContent>
        </Card>
        </div>
      </main>
    </div>
    <WorkspaceNavigation mobile trip={trip} active={active} />
    {canEdit && sectionEditor?.mode === 'manage' && <SectionsDialog initial={sectionEditor.trip.sections} trip={sectionEditor.trip}
      create={() => setSectionEditor({ ...sectionEditor, mode: 'add' })}
      reorder={() => setSectionEditor({ ...sectionEditor, mode: 'reorder' })}
      close={closeSections} save={sections => saveSections(sections, sectionEditor.trip.revision)} />}
    {canEdit && sectionEditor?.mode === 'add' && <AddSectionDialog trip={sectionEditor.trip}
      close={closeSections} updated={onImported} select={selectAddedSection}
      save={sections => saveSections(sections, sectionEditor.trip.revision)} />}
    {canEdit && sectionEditor?.mode === 'reorder' && <ReorderSectionsDialog trip={sectionEditor.trip}
      close={closeSections} save={sections => saveSections(sections, sectionEditor.trip.revision)} />}
    {active === 'itinerary' && canEdit && editor && <ActivityDialog editor={editor} days={trip.days} columns={trip.columns} close={closeEditor} onSave={async (draft, dayId) => {
      const createdDay = await save(editor, draft, dayId)
      if (createdDay) setSelected(createdDay)
    }}
      onDelete={editor.deleteOnly ? () => deleteActivity(editor) : undefined} />}
    {canEdit && columnsEditor && <ColumnsDialog editor={columnsEditor} close={closeColumns} save={saveColumns} />}
    {canEdit && preferences && <TripSettingsDialog initial={preferences} close={closePreferences}
      remove={trip.access === 'owner' ? async () => {
        await tripApi.deleteTrip(trip.id, preferences.expectedRevision)
        window.location.replace('/')
      } : undefined}
      save={async value => { await saveSettings(value); setOrder(undefined) }} />}
    {canEdit && renaming && <RenameTripDialog initial={renaming} close={closeRename} save={saveSettings} />}
    {canEdit && dayEditor?.mode === 'add' && <AddDayDialog days={dayEditor.days} close={closeDayEditor}
      save={async date => {
        const updated = await addDay(date, dayEditor.revision)
        const previous = new Set(dayEditor.days.map(day => day.id))
        const added = updated.days.filter(day => !previous.has(day.id))
        if (added.length === 1) setSelected(added[0].id)
      }} />}
    {canEdit && dayEditor?.mode === 'settings' && <DaySettingsDialog days={dayEditor.days} revision={dayEditor.revision}
      close={closeDayEditor} save={async draft => {
        await saveDays(draft)
        if (selected && draft.removedDayIds.includes(selected)) setSelected(null)
      }} />}
  </div>
}

export function ItineraryPage({ id, viewKey }: { id: string; viewKey?: string }) {
  const { state: session, userId } = useSession()
  const signedIn = session.status === 'ready' && session.data.signedIn
  // Changing session retires cached detail, drafts, and outstanding reads from the previous generation.
  return <ItineraryResource key={signedIn ? userId ?? 'signed-in' : 'public'} id={id} viewKey={viewKey}
    signedIn={signedIn}
    sessionLoading={session.status === 'loading'} />
}

function ItineraryResource({ id, viewKey, signedIn, sessionLoading }: {
  id: string; viewKey?: string; signedIn: boolean; sessionLoading: boolean
}) {
  const { t } = useLanguage()
  const load = useCallback((signal: AbortSignal) => tripApi.get(id, signal, viewKey), [id, viewKey])
  const { state, setState, retry } = useResource(load)

  function accept(data: Trip) {
    setState(current => current.status === 'ready' && current.data.revision > data.revision
      ? current : { status: 'ready', data })
  }

  async function refreshAfterWrite(fallback: (trip: Trip) => Trip, revision?: number) {
    try {
      accept(await tripApi.get(id))
    } catch {
      // The write was confirmed. Never retry it because the separate refresh failed.
      setState(current => current.status === 'ready' && (revision === undefined || current.data.revision === revision)
        ? { status: 'ready', data: fallback(current.data) } : current)
    }
  }

  async function save(editor: ActivityEditor, draft: ActivityDraft, dayId: string) {
    if (editor.activity && editor.revision === undefined) throw new Error('Missing activity revision')
    if (!dayId) {
      if (editor.revision === undefined) throw new Error('Missing activity revision')
      const updated = await tripApi.addFirstActivity(id, draft, editor.revision)
      accept(updated)
      return updated.days[0]?.id
    }
    const edit = editor.activity && editor.revision !== undefined
      ? { id: editor.activity.id, expectedRevision: editor.revision, dayId } : undefined
    const activity = await tripApi.saveActivity(id, edit ? editor.dayId : dayId, draft, edit)
    await refreshAfterWrite(trip => ({
      ...trip,
      days: trip.days.map(day => {
        const kept = day.activities.filter(row => row.id !== activity.id)
        if (day.id !== dayId) return { ...day, activities: kept }
        return { ...day, activities: kept.length < day.activities.length
          ? day.activities.map(row => row.id === activity.id ? activity : row) : [...day.activities, activity] }
      }),
    }), editor.revision)
  }

  async function addDay(date: string | null, expectedRevision: number) {
    const updated = await tripApi.addDay(id, date, expectedRevision)
    accept(updated)
    return updated
  }

  async function saveDays(draft: DaysDraft) {
    accept(await tripApi.saveDays(id, draft))
  }

  async function deleteActivity(editor: ActivityEditor) {
    const { activity, revision, dayId } = editor
    if (!activity || revision === undefined) return
    await tripApi.deleteActivity(id, dayId, activity.id, revision)
    await refreshAfterWrite(trip => ({
      ...trip, revision: revision + 1,
      days: trip.days.map(day => day.id !== dayId ? day : { ...day, activities: day.activities.filter(row => row.id !== activity.id) }),
    }), revision)
  }

  async function saveSettings(preferences: TripPreferences) {
    accept(await tripApi.saveSettings(id, preferences))
  }

  async function saveColumns(draft: ItineraryColumnsEdit) {
    accept(await tripApi.saveColumns(id, draft))
  }

  async function saveMember(draft: MemberDraft, revision: number, memberId?: string) {
    const member = await tripApi.saveMember(id, draft, revision, memberId)
    await refreshAfterWrite(trip => ({
      ...trip, revision: revision + 1,
      members: memberId ? trip.members.map(item => item.id === memberId ? member : item) : [...trip.members, member],
    }), revision)
  }

  async function deleteMember(memberId: string, revision: number) {
    await tripApi.deleteMember(id, memberId, revision)
    await refreshAfterWrite(trip => ({
      ...trip, revision: revision + 1, members: trip.members.filter(item => item.id !== memberId),
    }), revision)
  }

  async function saveSections(sections: WorkspaceSection[], revision: number) {
    accept(await tripApi.saveSections(id, sections, revision))
  }

  const ready = state.status === 'ready' && (state.data.access === 'viewer' || signedIn)
  if (ready) return <Workspace trip={state.data} viewKey={viewKey} save={save} addDay={addDay}
    saveDays={saveDays} deleteActivity={deleteActivity} saveSettings={saveSettings} saveColumns={saveColumns} onImported={accept}
    saveMember={saveMember} deleteMember={deleteMember} saveSections={saveSections} />
  return <main className="mx-auto grid max-w-3xl gap-6 px-4 py-6">
    <header className="flex flex-wrap items-center justify-between gap-2"><Brand /><LanguagePicker /><SessionButton /></header>
    {state.status === 'loading' || sessionLoading ? <Loading />
      : <ErrorState message={state.status === 'error' && !state.missing ? 'requestError' : 'notFound'}
          retry={state.status === 'error' && !state.missing ? retry : undefined} />}
    <a href="/" className="w-fit underline">{t('backToTrips')}</a>
  </main>
}
