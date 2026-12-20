import { BedDouble, CarFront, Check, ChevronDown, CornerDownRight, Crown, Footprints, Pencil, Trash2 } from 'lucide-react'
import type { Poll } from '@/shared/lib/contracts'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import type { PollCopy } from './poll-copy'
import type { PollDialogState } from './poll-dialog'
import { memberLabels, pollResults } from './poll-model'

const icons = { activity: Footprints, hotel: BedDouble, transit: CarFront, rentalVehicles: CarFront }

export function PollCard({ poll, c, locale, access, expanded, onToggle, open, revision, useOption }: {
  poll: Poll; c: PollCopy; locale: string; access: 'owner' | 'editor' | 'viewer'; expanded: boolean; onToggle: () => void
  open: (state: PollDialogState, button: HTMLButtonElement) => void; revision: number
  useOption?: (name: string) => void
}) {
  const Icon = icons[poll.category]
  const contentId = 'poll-content-' + poll.id
  const canEdit = access !== 'viewer'
  const self = canEdit ? poll.members.find(item => item.id === poll.myMemberId) : undefined
  const summary = expanded ? pollResults(poll.options, poll.members) : undefined
  const names = memberLabels(poll.members, c.owner, c.editor)
  const options = new Map(poll.options.map(option => [option.id, option.name]))

  return <article className="min-w-0 rounded-xl border border-border/80 bg-card p-3.5 md:p-4">
    <div className="grid min-w-0 gap-x-3 gap-y-2 border border-border/50 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-secondary text-primary">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 py-1">
          <h3 className="text-lg font-bold leading-snug wrap-anywhere">{poll.title}</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">{c[poll.category]}</p>
        </div>
      </div>
      <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5 pb-3 md:pb-0">
        {poll.completed && <span className="rounded-md bg-secondary px-2 py-1 text-xs font-semibold text-primary">{c.completed}</span>}
        {canEdit && <>
          <Button variant="outline" className="min-h-11 px-2.5 md:min-h-8" aria-label={c.edit + ': ' + poll.title}
            onClick={event => open({ mode: 'edit', poll, revision }, event.currentTarget)}><Pencil aria-hidden="true" />{c.editShort}</Button>
          <Button variant="outline" className="min-h-11 px-2.5 text-destructive md:min-h-8" aria-label={c.remove + ': ' + poll.title}
            onClick={event => open({ mode: 'delete', poll, revision }, event.currentTarget)}><Trash2 aria-hidden="true" />{c.removeShort}</Button>
        </>}
        <Button variant="outline" size="icon" className="ml-1 size-11 md:size-10" aria-label={(expanded ? c.collapse : c.expand) + ': ' + poll.title}
          data-poll-disclosure={poll.id} aria-expanded={expanded} aria-controls={contentId} onClick={onToggle}>
          <ChevronDown className={cn('transition-transform motion-reduce:transition-none', expanded && 'rotate-180')} aria-hidden="true" />
        </Button>
      </div>
    </div>
    <div id={contentId} hidden={!expanded}>
      {summary && <div className="grid min-w-0 gap-4 pt-4">
        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <section aria-label={c.results + ': ' + poll.title} className="grid min-w-0 content-start gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h4 className="font-bold">{c.results}</h4><p className="text-xs text-muted-foreground">{summary.voted}/{poll.members.length} {c.voted}</p>
            </div>
            <ul className="grid min-w-0 gap-2">
              {summary.options.map(option => <li key={option.id} className={cn('grid min-w-0 gap-2 rounded-lg border border-border px-3 py-2.5', option.leading && 'bg-secondary/65')}>
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  {self?.optionId === option.id && <span role="img" aria-label={c.yourChoice}><Check aria-hidden="true" className="size-4 text-primary" /></span>}
                  <strong className="min-w-0 flex-1 text-sm wrap-anywhere">{option.name}</strong>
                  {option.leading && <span role="img" aria-label={c.leading}><Crown aria-hidden="true" className="size-4 text-amber-700" /></span>}
                  <span className="text-xs text-muted-foreground tabular-nums">{option.count} {locale.startsWith('en') && option.count === 1 ? 'vote' : c.votes} ({option.percent}%)</span>
                  {canEdit && useOption && <Button type="button" variant="outline" size="icon" className="size-11 shrink-0 md:size-8"
                    aria-label={`${c.useOption}: ${option.name} (${poll.title})`} title={c.useOption}
                    onClick={() => useOption(option.name)}><CornerDownRight aria-hidden="true" /></Button>}
                </div>
                <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary/80" style={{ width: option.percent + '%' }} /></span>
              </li>)}
            </ul>
          </section>
          <section aria-label={c.members + ': ' + poll.title} className="grid min-w-0 content-start gap-3">
            <div className="flex items-baseline justify-between gap-2">
              <h4 className="font-bold">{c.members}</h4><p className="text-xs text-muted-foreground tabular-nums">{summary.voted}/{poll.members.length}</p>
            </div>
            {!poll.members.length ? <p className="text-sm text-muted-foreground">{c.emptyMembers}</p> : <ul className="grid gap-2">
              {poll.members.map(member => {
                const name = names.get(member.id) ?? c[member.role]
                return <li key={member.id} className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg border border-border px-3 py-2">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-secondary text-sm font-semibold text-primary" aria-hidden="true">
                    {Array.from(name)[0]?.toLocaleUpperCase(locale)}
                  </span>
                  <div className="min-w-0 flex-1 text-sm wrap-anywhere">
                    <p className="font-bold">{name}</p>
                    <p className="text-muted-foreground">{member.optionId ? options.get(member.optionId) : c.notVoted}</p>
                  </div>
                  {access === 'owner' && member.optionId && <Button variant="outline" className="min-h-11 md:min-h-8" aria-label={c.reset + ': ' + name}
                    onClick={event => open({ mode: 'reset', poll, member, name, revision }, event.currentTarget)}>{c.reset}</Button>}
                </li>
              })}
            </ul>}
          </section>
        </div>
        {self && !self.optionId && !poll.completed && <div className="flex justify-end border-t border-border pt-3">
          <Button className="min-h-11" aria-label={c.vote + ': ' + poll.title} onClick={event =>
            open({ mode: 'vote', poll, member: self, name: names.get(self.id) ?? c[self.role], revision }, event.currentTarget)}>{c.vote}</Button>
        </div>}
      </div>}
    </div>
  </article>
}
