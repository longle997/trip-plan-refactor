import { ArrowUpRight, ChevronDown, MapPin } from 'lucide-react'
import cover from '@/shared/assets/dalat-cover.png'
import { SessionButton } from '@/features/session/session-button'
import { ShareTripDialog } from '@/features/sharing/share-trip-dialog'
import type { Member, Trip } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import { Brand } from '@/shared/ui/brand'
import { Button } from '@/shared/ui/button'
import { LanguagePicker } from '@/shared/ui/language-picker'

function CoverDate({ trip }: { trip: Trip }) {
  const { t, locale } = useLanguage()
  const datedDays = trip.days.flatMap(day => day.date ? [day.date] : []).sort()
  const first = datedDays.at(0)
  const last = datedDays.at(-1)
  if (!first || !last) return t('noDate')
  const formatter = new Intl.DateTimeFormat(locale, {
    day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC',
  })
  const displayDate = (date: string) => formatter.format(new Date(date + 'T00:00:00Z'))
  return first === last ? displayDate(first) : displayDate(first) + ' – ' + displayDate(last)
}

const avatarColors = ['bg-[#f7dfbd]', 'bg-[#d5e9d8]', 'bg-[#f6ddd0]', 'bg-[#ede1f5]']

function MemberStack({ members }: { members: Member[] }) {
  if (!members.length) return null
  return <div className="hidden shrink-0 -space-x-1.5 lg:flex">
    {members.slice(0, 4).map((member, index) => (
      <span key={member.id} title={member.name} aria-hidden="true"
        className={'grid size-7 place-items-center rounded-full border-2 border-white text-xs font-bold text-foreground ' + avatarColors[index]}>
        {Array.from(member.name.trim())[0]?.toLocaleUpperCase()}
      </span>
    ))}
  </div>
}

export function TripHeading({ trip, manage }: { trip: Trip; manage?: (trigger: HTMLButtonElement) => void }) {
  const { t, locale } = useLanguage()
  const count = new Intl.NumberFormat(locale).format(trip.members.length)
  return <div className="relative">
    <header className="flex min-h-14 items-center justify-between gap-1.5 border-b border-border/60 bg-card px-4 lg:absolute lg:top-4 lg:right-7 lg:z-10 lg:min-h-0 lg:border-0 lg:bg-transparent lg:p-0">
      <span className="lg:hidden"><Brand /></span>
      <div className="ml-auto flex min-w-0 items-center justify-end gap-1.5 [&_button]:h-8 [&_button]:min-h-8 [&_button]:rounded-lg [&_button]:text-xs max-lg:[&_button]:relative max-lg:[&_button]:after:absolute max-lg:[&_button]:after:inset-x-0 max-lg:[&_button]:after:-inset-y-1.5 max-lg:[&_button]:after:content-['']">
        <SessionButton allowSignIn={false} />
        {trip.access === 'owner' && <ShareTripDialog tripId={trip.id} />}
      </div>
    </header>
    <section className="relative isolate grid min-h-[173px] content-between gap-4 overflow-hidden border-b border-border bg-[#fbecd2] bg-cover bg-center px-2.5 pt-4 pb-6 lg:min-h-56 lg:px-7 lg:pt-4 lg:pb-12"
      style={{ backgroundImage: 'linear-gradient(0deg,#faead1 0%,#faead100 33%),url(' + cover + ')' }}>
      <div className="flex min-w-0 items-start justify-between gap-2 lg:pr-57">
        <div className="hidden min-w-0 items-center gap-1.5 self-center text-xs font-semibold text-foreground/85 lg:flex">
          <MapPin className="size-3.5 shrink-0" aria-hidden="true" /><span className="shrink-0">{t('yourTrips')}</span>
          <span aria-hidden="true">/</span><span className="truncate">{trip.title}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 lg:ml-auto">
          <a href="/" className="absolute left-2.5 top-4 inline-flex min-h-8 items-center gap-1 rounded-full bg-card px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-muted-foreground shadow-xs after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-[''] lg:after:hidden lg:static lg:rounded-lg">
            <ArrowUpRight className="hidden size-3.5 lg:block" aria-hidden="true" />
            <span className="lg:hidden">{t('switchTrip')}</span><span className="hidden lg:inline">{t('openAnotherTrip')}</span>
          </a>
        </div>
        <div className="ml-auto shrink-0 [&_select]:h-8 [&_select]:min-h-8 [&_select]:text-xs"><LanguagePicker /></div>
      </div>
      <div className="flex min-w-0 items-end justify-between gap-5">
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2.5 lg:gap-5">
            <h1 className="grow text-2xl leading-tight font-bold tracking-tight wrap-break-word [text-shadow:0_1px_6px_#faead1,0_0_14px_#faead1] lg:grow-0 lg:text-[2rem]">{trip.title}</h1>
            {manage && <Button type="button" size="icon" variant="ghost" aria-label={t('manageSections')}
              className="size-11 shrink-0 bg-transparent p-0 hover:bg-transparent lg:size-9"
              onClick={event => manage(event.currentTarget)}>
              <span className="grid size-9 place-items-center rounded-lg border border-border bg-card shadow-xs">
                <ChevronDown aria-hidden="true" />
              </span>
            </Button>}
          </div>
          <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs font-semibold [text-shadow:0_1px_6px_#faead1,0_0_14px_#faead1] lg:text-sm">
            <span><CoverDate trip={trip} /></span><span aria-hidden="true">•</span>
            <span>{count} {t(trip.members.length === 1 ? 'workspaceMember' : 'workspaceMembers')}</span>
          </p>
          {trip.access !== 'owner' && <p className="mt-2 w-fit rounded-md bg-card px-2.5 py-1 text-xs font-semibold">{t(trip.access === 'viewer' ? 'readOnly' : 'editorAccess')}</p>}
        </div>
        <MemberStack members={trip.members} />
      </div>
    </section>
  </div>
}
