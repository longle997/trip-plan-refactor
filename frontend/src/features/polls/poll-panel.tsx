import { useRef, useState } from 'react'
import { ClipboardCheck, Plus } from 'lucide-react'
import type { PollCategory, Trip } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import { Button } from '@/shared/ui/button'
import { optionEntryTarget } from './option-entry-target'
import { PollCard } from './poll-card'
import { pollCopy } from './poll-copy'
import { PollDialog, type PollDialogState } from './poll-dialog'

export function PollPanel({ trip, updated, useOption }: {
  trip: Trip; updated: (trip: Trip) => void; useOption: (category: PollCategory, name: string) => void
}) {
  const { t, language, locale } = useLanguage()
  const c = pollCopy(language)
  const [editor, setEditor] = useState<PollDialogState>()
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const heading = useRef<HTMLHeadingElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const canEdit = trip.access !== 'viewer'
  const polls = trip.polls
  function canUse(category: PollCategory) {
    const target = optionEntryTarget[category]
    return canEdit && trip.sections.some(section => section.id === target.section && section.visible)
      && (target.section !== 'itinerary' || trip.days.length > 0)
  }
  function open(state: PollDialogState, button: HTMLButtonElement) {
    trigger.current = button
    setEditor(state)
  }
  function close() {
    const last = trigger.current
    const pollId = editor?.poll?.id
    setEditor(undefined)
    requestAnimationFrame(() => {
      const disclosure = pollId ? document.querySelector<HTMLButtonElement>('[data-poll-disclosure="' + CSS.escape(pollId) + '"]') : null
      const target = last?.isConnected ? last : disclosure ?? heading.current
      target?.focus({ preventScroll: true })
    })
  }
  function toggle(id: string) {
    setExpanded(current => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return <section aria-labelledby="polls-heading" className="grid min-w-0 gap-8 rounded-2xl border border-border-subtle bg-card p-4 max-md:min-h-[22.8rem] max-md:content-start max-md:gap-9 md:px-6 md:py-5">
    <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 id="polls-heading" ref={heading} tabIndex={-1} className="flex items-center gap-2 text-xl font-bold tracking-tight text-primary md:text-2xl">
          <ClipboardCheck aria-hidden="true" className="size-5 shrink-0" />{t('polls')}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{c.description}</p>
      </div>
      {canEdit && <div className="fixed inset-x-0 bottom-[calc(var(--workspace-dock-height)+env(safe-area-inset-bottom))] z-10 flex border-t border-border bg-background px-4 py-2 md:static md:border-0 md:bg-transparent md:p-0">
        <Button className="min-h-11 flex-1 font-bold md:min-h-8 md:flex-none" onClick={event =>
          open({ mode: 'edit', revision: trip.revision }, event.currentTarget)}><Plus aria-hidden="true" />{c.add}</Button>
      </div>}
    </div>
    {polls.length === 0 ? <p className="text-sm text-muted-foreground">{c.empty}</p> : <div className="grid min-w-0 gap-3">
      {polls.map(poll => <PollCard key={poll.id} poll={poll} c={c} locale={locale} access={trip.access} expanded={expanded.has(poll.id)}
        revision={trip.revision} useOption={canUse(poll.category) ? name => useOption(poll.category, name) : undefined}
        onToggle={() => toggle(poll.id)} open={open} />)}
    </div>}
    {canEdit && editor && <PollDialog state={editor} trip={trip} c={c} close={close} updated={updated} />}
  </section>
}
