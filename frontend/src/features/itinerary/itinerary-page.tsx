import { useCallback, useRef, useState } from 'react'
import { ArrowLeft, CalendarDays, Columns3, Clock3, Plus, Settings2, Sunrise } from 'lucide-react'
import cover from '@/shared/assets/dalat-cover.png'
import { tripApi } from '@/shared/lib/api'
import type { ActivityDraft, ItineraryColumnsEdit, Trip, TripPreferences } from '@/shared/lib/contracts'
import { formatDate } from '@/shared/lib/dates'
import { useLanguage } from '@/shared/lib/i18n'
import { useResource } from '@/shared/lib/use-resource'
import { Brand } from '@/shared/ui/brand'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { LanguagePicker } from '@/shared/ui/language-picker'
import { ErrorState, Loading } from '@/shared/ui/load-state'
import { ActivityDialog, type ActivityEditor } from './activity-dialog'
import { DayPlan, type PlanOrder } from './day-plans'
import { DayNavigation } from './day-navigation'
import { DaySettingsDialog, type DayEditor } from './day-settings-dialog'
import { TripSettingsDialog } from './trip-settings-dialog'
import { ColumnsDialog, type ColumnsEditor } from './columns-dialog'
import { SessionButton } from '@/features/session/session-button'
import { useSession } from '@/features/session/session-provider'
import { ShareTripDialog } from '@/features/sharing/share-trip-dialog'
import { ExcelImportDialog } from '@/features/excel/excel-import-dialog'

function TripNavigation({ trip }: { trip: Trip }) {
  const { t } = useLanguage()
  return <aside className="sticky top-0 hidden h-dvh w-64 flex-col gap-5 border-r border-border/70 bg-card p-4 lg:flex">
    <div className="px-1 py-2"><Brand /></div>
    <nav aria-label={t('navigation')} className="grid gap-4">
      <div>
        <p className="mb-2 px-2 text-xs font-bold tracking-widest text-muted-foreground uppercase">{t('yourTrips')}</p>
        <a href="/" className="block rounded-md px-2 py-2 text-sm font-medium text-muted-foreground hover:bg-secondary">{t('backToTrips')}</a>
        <p className="rounded-lg bg-secondary px-3 py-2 text-sm font-semibold wrap-break-word">{trip.title}</p>
      </div>
      <div className="border-t border-border pt-4">
        <a href="#itinerary" aria-current="page" className="flex min-h-10 items-center gap-2 rounded-lg bg-secondary px-3 py-2 text-sm font-semibold">
          <CalendarDays className="size-4" aria-hidden="true" /> {t('itinerary')}
        </a>
      </div>
    </nav>
  </aside>
}

function TripHeading({ trip }: { trip: Trip }) {
  const { t, locale } = useLanguage()
  const datedDays = trip.days.flatMap(day => day.date ? [day.date] : []).sort()
  const first = datedDays.at(0)
  const last = datedDays.at(-1)
  const range = first && last ? (first === last ? formatDate(first, locale)
    : formatDate(first, locale) + ' · ' + formatDate(last, locale)) : t('noDate')
  return <div className="relative">
    <header className="flex items-center justify-between gap-2 border-b border-border bg-card px-4 py-2 lg:absolute lg:top-4 lg:right-7 lg:z-10 lg:border-0 lg:bg-transparent lg:p-0">
      <span className="lg:hidden"><Brand /></span>
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        <SessionButton allowSignIn={false} />
        {trip.access === 'owner' && <ShareTripDialog tripId={trip.id} />}
      </div>
    </header>
    <section className="isolate grid min-h-44 content-between gap-3 bg-cover bg-center p-3.5 sm:p-6 lg:min-h-56 lg:px-7"
      style={{ backgroundImage: 'linear-gradient(0deg,#f9e8c6 0%,#fff4cd30 65%,#33291215 100%),url(' + cover + ')' }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <a href="/" className="inline-flex min-h-10 items-center gap-1.5 rounded-md bg-card px-2.5 py-1.5 text-xs font-semibold text-muted-foreground shadow-xs">
          <ArrowLeft aria-hidden="true" className="size-4" /> {t('backToTrips')}
        </a>
        <div className="lg:mr-58"><LanguagePicker /></div>
      </div>
      <div className="min-w-0 pb-1 sm:pb-3">
        <h1 className="text-2xl leading-tight font-bold wrap-break-word sm:text-4xl">{trip.title}</h1>
        {trip.access !== 'owner' && <p className="mt-2 w-fit rounded-md bg-card px-2.5 py-1 text-xs font-semibold">{t(trip.access === 'viewer' ? 'readOnly' : 'editorAccess')}</p>}
        <p className="mt-2 text-xs font-semibold sm:text-sm">{range}</p>
      </div>
    </section>
  </div>
}

function Workspace({ trip, save, saveDay, deleteDay, deleteActivity, saveSettings, saveColumns, onImported }: {
  trip: Trip
  save: (editor: ActivityEditor, draft: ActivityDraft) => Promise<void>
  saveDay: (editor: DayEditor, date: string | null) => Promise<Trip>
  deleteDay: (editor: DayEditor) => Promise<void>
  deleteActivity: (editor: ActivityEditor) => Promise<void>
  saveSettings: (preferences: TripPreferences) => Promise<void>
  saveColumns: (preferences: ItineraryColumnsEdit) => Promise<void>
  onImported: (trip: Trip) => void
}) {
  const { t } = useLanguage()
  const [selected, setSelected] = useState<string | null>(trip.days[0]?.id ?? null)
  const [orderOverride, setOrder] = useState<PlanOrder>()
  const order = orderOverride ?? trip.itineraryMode
  const [columnsEditor, setColumnsEditor] = useState<ColumnsEditor>()
  const [preferences, setPreferences] = useState<TripPreferences>()
  const [editor, setEditor] = useState<ActivityEditor>()
  const [dayEditor, setDayEditor] = useState<DayEditor>()
  const addDayTrigger = useRef<HTMLButtonElement>(null)
  const editorTrigger = useRef<HTMLButtonElement | null>(null)
  const currentDay = trip.days.find(day => day.id === selected)
  const displayDays = currentDay ? [currentDay] : trip.days
  const activityDay = currentDay ?? trip.days[0]
  const canEdit = trip.access !== 'viewer'

  function openEditor(next: ActivityEditor, trigger: HTMLButtonElement) {
    editorTrigger.current = trigger
    setEditor({ ...next, revision: trip.revision })
  }

  function closeEditor() {
    const trigger = editorTrigger.current
    setEditor(undefined)
    requestAnimationFrame(() => (trigger?.isConnected ? trigger : addDayTrigger.current)?.focus())
  }

  function closeDayEditor() {
    const trigger = editorTrigger.current
    setDayEditor(undefined)
    requestAnimationFrame(() => (trigger?.isConnected ? trigger : addDayTrigger.current)?.focus())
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

  function openDayEditor(day: DayEditor['day'], trigger: HTMLButtonElement) {
    editorTrigger.current = trigger
    setDayEditor({ day, revision: trip.revision })
  }

  return <div className="grid min-h-dvh min-w-0 lg:grid-cols-[16rem_minmax(0,1fr)]">
    <TripNavigation trip={trip} />
    <div className="min-w-0">
      <TripHeading trip={trip} />
      <main className="px-2.5 pt-6 pb-24 sm:px-6 md:pb-10 lg:px-7">
        <Card id="itinerary" className="gap-0 overflow-hidden rounded-2xl border-border-subtle py-0">
          <CardContent className="grid min-w-0 gap-5 px-4 py-5 md:px-6 md:py-6">
            <div className="flex items-start justify-between gap-5">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-primary md:text-2xl">{t('dailyPlan')}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{t('dailyDescription')}</p>
              </div>
              {canEdit && activityDay && <div className="fixed inset-x-0 bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 border-t border-border bg-background px-3 pt-2 pb-[max(.5rem,env(safe-area-inset-bottom))] md:static md:w-auto md:border-0 md:bg-transparent md:p-0">
                <ExcelImportDialog tripId={trip.id} days={trip.days} revision={trip.revision} onImported={onImported} />
                <Button className="min-h-11 flex-1 font-bold md:flex-none"
                  onClick={event => openEditor({ dayId: activityDay.id, date: activityDay.date }, event.currentTarget)}><Plus /> {t('addActivity')}</Button>
              </div>}
            </div>
            <div className="grid min-w-0 gap-3 xl:flex xl:flex-wrap">
              <DayNavigation days={trip.days} selectedDayId={currentDay?.id ?? null} onSelect={setSelected} />
              <div role="group" aria-label={t('activityListFormat')} className="flex min-w-0 items-center gap-1.5 rounded-xl bg-muted p-1.5 xl:self-start">
                <Button aria-pressed={order === 'grouped'} variant={order === 'grouped' ? 'default' : 'ghost'}
                  className="min-h-11 flex-1" onClick={() => setOrder('grouped')}><Sunrise />{t('grouped')}</Button>
                <Button aria-pressed={order === 'chronological'} variant={order === 'chronological' ? 'default' : 'ghost'}
                  className="min-h-11 flex-1" onClick={() => setOrder('chronological')}><Clock3 />{t('chronological')}</Button>
              </div>
            </div>
            {canEdit && <div className="flex flex-wrap gap-2">
              <Button ref={addDayTrigger} variant="outline" className="min-h-11" disabled={trip.days.length >= 366}
                onClick={event => openDayEditor(undefined, event.currentTarget)}><Plus aria-hidden="true" />{t('addDay')}</Button>
              <Button variant="outline" className="min-h-11" onClick={event => {
                editorTrigger.current = event.currentTarget
                setPreferences({ title: trip.title, itineraryMode: trip.itineraryMode, expectedRevision: trip.revision })
              }}><Settings2 aria-hidden="true" />{t('tripSettings')}</Button>
              <Button variant="outline" className="min-h-11" onClick={event => openColumns(event.currentTarget)}>
                <Columns3 aria-hidden="true" />{t('manageColumns')}
              </Button>
              {currentDay && <Button variant="outline" className="min-h-11"
                onClick={event => openDayEditor(currentDay, event.currentTarget)}><Settings2 aria-hidden="true" />{t('daySettings')}</Button>}
            </div>}
            {displayDays.map(day => <DayPlan key={day.id} day={day} columns={trip.columns}
              editColumn={canEdit ? (id, trigger) => openColumns(trigger, id) : undefined}
              number={!currentDay ? trip.days.indexOf(day) + 1 : undefined} order={order}
              settings={canEdit && !currentDay ? trigger => openDayEditor(day, trigger) : undefined}
              edit={canEdit ? (activity, trigger) => openEditor({ dayId: day.id, date: day.date, activity }, trigger) : undefined} />)}
          </CardContent>
        </Card>
      </main>
    </div>
    {canEdit && editor && <ActivityDialog editor={editor} columns={trip.columns} close={closeEditor} onSave={draft => save(editor, draft)}
      onDelete={editor.activity ? () => deleteActivity(editor) : undefined} />}
    {canEdit && columnsEditor && <ColumnsDialog editor={columnsEditor} close={closeColumns} save={saveColumns} />}
    {canEdit && preferences && <TripSettingsDialog initial={preferences} close={closePreferences}
      save={async value => { await saveSettings(value); setOrder(undefined) }} />}
    {canEdit && dayEditor && <DaySettingsDialog editor={dayEditor} close={closeDayEditor}
      canDelete={Boolean(dayEditor.day) && trip.days.length > 1}
      save={async date => {
        const updated = await saveDay(dayEditor, date)
        if (!dayEditor.day) {
          const previous = new Set(trip.days.map(day => day.id))
          const added = updated.days.filter(day => !previous.has(day.id))
          if (added.length === 1) setSelected(added[0].id)
        }
      }}
      remove={async () => {
        await deleteDay(dayEditor)
        if (dayEditor.day?.id === selected) setSelected(null)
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

  async function save(editor: ActivityEditor, draft: ActivityDraft) {
    if (editor.activity && editor.revision === undefined) throw new Error('Missing activity revision')
    const activity = await tripApi.saveActivity(id, editor.dayId, draft, editor.activity && editor.revision !== undefined
      ? { id: editor.activity.id, expectedRevision: editor.revision } : undefined)
    await refreshAfterWrite(trip => ({
      ...trip,
      days: trip.days.map(day => day.id !== editor.dayId ? day : {
        ...day,
        activities: editor.activity ? day.activities.map(row => row.id === activity.id ? activity : row) : [...day.activities, activity],
      }),
    }), editor.revision)
  }

  async function saveDay(editor: DayEditor, date: string | null) {
    const updated = await tripApi.saveDay(id, date, editor.revision, editor.day?.id)
    accept(updated)
    return updated
  }

  async function deleteDay(editor: DayEditor) {
    if (!editor.day) return
    await tripApi.deleteDay(id, editor.day.id, editor.revision)
    await refreshAfterWrite(trip => ({
      ...trip, revision: editor.revision + 1, days: trip.days.filter(day => day.id !== editor.day?.id),
    }), editor.revision)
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

  const ready = state.status === 'ready' && (state.data.access === 'viewer' || signedIn)
  if (ready) return <Workspace trip={state.data} save={save} saveDay={saveDay}
    deleteDay={deleteDay} deleteActivity={deleteActivity} saveSettings={saveSettings} saveColumns={saveColumns} onImported={accept} />
  return <main className="mx-auto grid max-w-3xl gap-6 px-4 py-6">
    <header className="flex flex-wrap items-center justify-between gap-2"><Brand /><LanguagePicker /><SessionButton /></header>
    {state.status === 'loading' || sessionLoading ? <Loading />
      : <ErrorState message={state.status === 'error' && !state.missing ? 'requestError' : 'notFound'}
          retry={state.status === 'error' && !state.missing ? retry : undefined} />}
    <a href="/" className="w-fit underline">{t('backToTrips')}</a>
  </main>
}
