import { useCallback, useRef, useState } from 'react'
import { ArrowLeft, CalendarDays, Clock3, Plus, Sunrise } from 'lucide-react'
import cover from '@/shared/assets/dalat-cover.png'
import { tripApi } from '@/shared/lib/api'
import type { ActivityDraft, Trip } from '@/shared/lib/contracts'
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
        {trip.access === 'viewer' && <p className="mt-2 w-fit rounded-md bg-card px-2.5 py-1 text-xs font-semibold">{t('readOnly')}</p>}
        <p className="mt-2 text-xs font-semibold sm:text-sm">{formatDate(trip.startDate, locale)} · {formatDate(trip.endDate, locale)}</p>
      </div>
    </section>
  </div>
}

function Workspace({ trip, save, onImported }: {
  trip: Trip
  save: (editor: ActivityEditor, draft: ActivityDraft) => Promise<void>
  onImported: (trip: Trip) => void
}) {
  const { t } = useLanguage()
  const [selected, setSelected] = useState<string | null>(trip.days[0]?.date ?? null)
  const [order, setOrder] = useState<PlanOrder>('grouped')
  const [editor, setEditor] = useState<ActivityEditor>()
  const editorTrigger = useRef<HTMLButtonElement | null>(null)
  const displayDays = selected ? trip.days.filter(day => day.date === selected) : trip.days
  const addDate = selected ?? trip.days[0]?.date
  const canEdit = trip.access === 'owner'

  function openEditor(next: ActivityEditor, trigger: HTMLButtonElement) {
    editorTrigger.current = trigger
    setEditor({ ...next, revision: trip.revision })
  }

  function closeEditor() {
    const trigger = editorTrigger.current
    setEditor(undefined)
    requestAnimationFrame(() => trigger?.focus())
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
              {canEdit && addDate && <div className="fixed inset-x-0 bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 border-t border-border bg-background px-3 pt-2 pb-[max(.5rem,env(safe-area-inset-bottom))] md:static md:w-auto md:border-0 md:bg-transparent md:p-0">
                <ExcelImportDialog tripId={trip.id} days={trip.days} revision={trip.revision} onImported={onImported} />
                <Button className="min-h-11 flex-1 font-bold md:flex-none"
                  onClick={event => openEditor({ date: addDate }, event.currentTarget)}><Plus /> {t('addActivity')}</Button>
              </div>}
            </div>
            <div className="grid min-w-0 gap-3 xl:flex xl:flex-wrap">
              <DayNavigation days={trip.days} selectedDate={selected} onSelect={setSelected} />
              <div role="group" aria-label={t('activityListFormat')} className="flex min-w-0 items-center gap-1.5 rounded-xl bg-muted p-1.5 xl:self-start">
                <Button aria-pressed={order === 'grouped'} variant={order === 'grouped' ? 'default' : 'ghost'}
                  className="min-h-11 flex-1" onClick={() => setOrder('grouped')}><Sunrise />{t('grouped')}</Button>
                <Button aria-pressed={order === 'chronological'} variant={order === 'chronological' ? 'default' : 'ghost'}
                  className="min-h-11 flex-1" onClick={() => setOrder('chronological')}><Clock3 />{t('chronological')}</Button>
              </div>
            </div>
            {displayDays.map(day => <DayPlan key={day.date} day={day}
              number={selected === null ? trip.days.indexOf(day) + 1 : undefined} order={order}
              edit={canEdit ? (activity, trigger) => openEditor({ date: day.date, activity }, trigger) : undefined} />)}
          </CardContent>
        </Card>
      </main>
    </div>
    {canEdit && editor && <ActivityDialog editor={editor} close={closeEditor} onSave={draft => save(editor, draft)} />}
  </div>
}

export function ItineraryPage({ id, viewKey }: { id: string; viewKey?: string }) {
  const { state: session } = useSession()
  const signedIn = session.status === 'ready' && session.data.signedIn
  // Changing session retires cached detail, drafts, and outstanding reads from the previous generation.
  return <ItineraryResource key={signedIn ? 'signed-in' : 'public'} id={id} viewKey={viewKey}
    signedIn={signedIn} showLocalDemo={session.status === 'ready' && !signedIn}
    sessionLoading={session.status === 'loading'} />
}

function ItineraryResource({ id, viewKey, signedIn, showLocalDemo, sessionLoading }: {
  id: string; viewKey?: string; signedIn: boolean; showLocalDemo: boolean; sessionLoading: boolean
}) {
  const { t } = useLanguage()
  const load = useCallback((signal: AbortSignal) => tripApi.get(id, signal, viewKey), [id, viewKey])
  const { state, setState, retry } = useResource(load)

  async function save(editor: ActivityEditor, draft: ActivityDraft) {
    if (editor.activity && editor.revision === undefined) throw new Error("Missing activity revision")
    const activity = await tripApi.saveActivity(id, editor.date, draft, editor.activity && editor.revision !== undefined
      ? { id: editor.activity.id, expectedRevision: editor.revision } : undefined)
    try {
      const trip = await tripApi.get(id)
      setState({ status: 'ready', data: trip })
    } catch {
      // The write already succeeded. Render the confirmed result if the refresh fails.
      setState(current => current.status === 'ready' ? {
        status: 'ready',
        data: { ...current.data, days: current.data.days.map(day => day.date !== editor.date ? day : {
          ...day,
          activities: editor.activity ? day.activities.map(row => row.id === activity.id ? activity : row) : [...day.activities, activity],
        }) },
      } : current)
    }
  }

  const ready = state.status === 'ready' && (state.data.access === 'viewer' || signedIn)
  if (ready) return <Workspace trip={state.data} save={save} onImported={data => setState({ status: 'ready', data })} />
  return <main className="mx-auto grid max-w-3xl gap-6 px-4 py-6">
    <header className="flex flex-wrap items-center justify-between gap-2"><Brand /><LanguagePicker /><SessionButton /></header>
    {showLocalDemo && <p className="text-sm text-muted-foreground">{t('localDemo')}</p>}
    {state.status === 'loading' || sessionLoading ? <Loading />
      : <ErrorState message={state.status === 'error' && !state.missing ? 'requestError' : 'notFound'}
          retry={state.status === 'error' && !state.missing ? retry : undefined} />}
    <a href="/" className="w-fit underline">{t('backToTrips')}</a>
  </main>
}
