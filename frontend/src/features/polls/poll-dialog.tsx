import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { ApiError, tripApi } from '@/shared/lib/api'
import type { Poll, PollCategory, PollMember, Trip } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import type { MessageKey } from '@/shared/lib/messages'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { Textarea } from '@/shared/ui/textarea'
import type { PollCopy } from './poll-copy'
import { makePollOptions, pollCategories } from './poll-model'

export type PollDialogState = { revision: number } & (
  | { mode: 'edit'; poll?: Poll; prefill?: { category?: PollCategory; optionNames?: string[] } }
  | { mode: 'delete'; poll: Poll }
  | { mode: 'vote' | 'reset'; poll: Poll; member: PollMember; name: string }
)

const selectStyle = 'min-h-11 min-w-0 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-ring'

export function PollDialog({ state, trip, c, close, updated }: {
  state: PollDialogState; trip: Trip; c: PollCopy; close: () => void; updated: (trip: Trip) => void
}) {
  const { t } = useLanguage()
  const { poll, revision } = state
  const prefill = state.mode === 'edit' ? state.prefill : undefined
  const [title, setTitle] = useState(poll?.title ?? '')
  const [category, setCategory] = useState<PollCategory>(poll?.category ?? prefill?.category ?? 'activity')
  const [choices, setChoices] = useState(poll?.options.map(option => option.name).join('\n') ?? prefill?.optionNames?.join('\n') ?? '')
  const [optionId, setOption] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<MessageKey>()
  const [invalid, setInvalid] = useState<'invalidTitle' | 'invalidOptions'>()
  const blocked = error === 'staleWorkspace' || error === 'workspacePermission'
  const option = poll?.options.find(entry => entry.id === optionId)
  const locked = Boolean(poll?.optionsLocked)
  const destructive = state.mode === 'delete' || state.mode === 'reset'
  const heading = state.mode === 'edit' ? (poll ? c.edit : c.add) : state.mode === 'vote' ? c.vote : state.mode === 'delete' ? c.remove : c.reset
  const description = state.mode === 'delete' ? c.deleteDescription : state.mode === 'reset' ? c.resetDescription : state.mode === 'vote' ? c.voteDescription : c.description
  const submit = state.mode === 'edit' ? (poll ? c.save : c.create) : state.mode === 'vote' ? (confirming ? c.confirmVote : c.next) : state.mode === 'delete' ? c.confirmDelete : c.confirmReset

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || blocked) return
    let write: () => Promise<Trip>
    switch (state.mode) {
      case 'edit': {
        const cleanedTitle = title.trim()
        if (!cleanedTitle || cleanedTitle.includes('\0') || Array.from(cleanedTitle).length > 120) { setInvalid('invalidTitle'); return }
        const options = poll?.optionsLocked ? poll.options : makePollOptions(choices, poll?.options ?? [], () => crypto.randomUUID())
        if (!options) { setInvalid('invalidOptions'); return }
        write = () => tripApi.savePoll(trip.id, { title: cleanedTitle, category: poll?.optionsLocked ? poll.category : category, options }, revision, poll?.id)
        break
      }
      case 'vote': {
        if (!option) return
        if (!confirming) { setConfirming(true); return }
        write = () => tripApi.castBallot(trip.id, state.poll.id, option.id, revision)
        break
      }
      case 'delete': write = () => tripApi.deletePoll(trip.id, state.poll.id, revision); break
      case 'reset': write = () => tripApi.resetBallot(trip.id, state.poll.id, state.member.id, revision); break
    }
    setInvalid(undefined)
    setPending(true)
    setError(undefined)
    try { updated(await write()); close() }
    catch (cause) {
      const status = cause instanceof ApiError ? cause.status : 0
      setError(status === 409 ? 'staleWorkspace' : [401, 403, 404].includes(status) ? 'workspacePermission' : status === 422 ? 'invalidRequest' : 'saveError')
      setPending(false)
    }
  }

  return <Dialog open onOpenChange={open => { if (!open && !pending) close() }}>
    <DialogContent closeLabel={t('close')} showCloseButton={!pending}
      className="max-h-[calc(100dvh-1rem)] overflow-y-auto sm:max-w-[28rem] max-sm:top-auto max-sm:bottom-0 max-sm:max-w-none max-sm:translate-y-0 max-sm:rounded-t-2xl max-sm:rounded-b-none max-sm:px-4 max-sm:pb-[max(2rem,env(safe-area-inset-bottom))] [&>[data-slot=dialog-close]]:grid [&>[data-slot=dialog-close]]:size-11 [&>[data-slot=dialog-close]]:place-items-center [&>[data-slot=dialog-close]]:rounded-lg [&>[data-slot=dialog-close]]:border [&>[data-slot=dialog-close]]:border-border md:[&>[data-slot=dialog-close]]:size-8"
      onEscapeKeyDown={event => { if (pending) event.preventDefault() }}
      onPointerDownOutside={event => { if (pending) event.preventDefault() }}>
      <DialogHeader className="min-h-10 pr-12 text-left">
        <DialogTitle className="text-xl font-semibold md:text-2xl">{heading}</DialogTitle>
        <DialogDescription className={state.mode === 'edit' ? 'sr-only' : undefined}>{description}</DialogDescription>
      </DialogHeader>
      <form className="grid min-w-0 gap-4" onSubmit={save}>
        {state.mode === 'edit' && <fieldset disabled={pending} className="grid min-w-0 gap-3">
          <div className="grid gap-1.5"><Label htmlFor="poll-title">{c.title}</Label>
            <Input id="poll-title" required maxLength={120} className="min-h-11" value={title}
              aria-invalid={invalid === 'invalidTitle' || undefined} aria-describedby={invalid === 'invalidTitle' ? 'poll-invalid' : undefined}
              onChange={event => { setTitle(event.target.value); setInvalid(undefined) }} /></div>
          <div className="grid gap-1.5"><Label htmlFor="poll-category">{c.category}</Label>
            <select id="poll-category" className={selectStyle} disabled={locked} value={category}
              onChange={event => setCategory(event.target.value as PollCategory)}>
              {pollCategories.map(key => <option value={key} key={key}>{c[key]}</option>)}
            </select></div>
          <div className="grid gap-1.5"><Label htmlFor="poll-options">{c.options}</Label>
            <Textarea id="poll-options" rows={4} disabled={locked} required={!locked} maxLength={24_300} className="min-h-[7.25rem]"
              aria-invalid={invalid === 'invalidOptions' || undefined} aria-describedby={invalid === 'invalidOptions' ? 'poll-invalid' : undefined}
              value={choices} onChange={event => { setChoices(event.target.value); setInvalid(undefined) }} /></div>
          {locked && <p className="text-sm text-muted-foreground">{c.lock}</p>}
        </fieldset>}
        {state.mode === 'vote' && <fieldset disabled={pending} className="grid min-w-0 gap-3">
          <p className="text-sm wrap-anywhere">{c.voteAs} <strong>{state.name}</strong>.</p>
          {confirming ? <p className="text-sm wrap-anywhere">{c.ballotChoice}: <strong>{option?.name}</strong></p>
            : <div className="grid gap-1.5"><Label htmlFor="poll-choice">{c.ballotChoice}</Label>
              <select id="poll-choice" className={selectStyle} value={optionId} required onChange={event => setOption(event.target.value)}>
                <option value="">{c.choose}</option>{state.poll.options.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select></div>}
        </fieldset>}
        {state.mode === 'delete' && <p className="text-sm font-semibold wrap-anywhere">{state.poll.title}</p>}
        {state.mode === 'reset' && <p className="text-sm font-semibold wrap-anywhere">{state.name} · {state.poll.title}</p>}
        {invalid && <p id="poll-invalid" role="alert" className="text-sm text-destructive">{c[invalid]}</p>}
        {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
        <DialogFooter className="flex-row flex-wrap justify-end">
          <DialogClose asChild><Button variant="outline" type="button" disabled={pending} className="min-h-11">{t('cancel')}</Button></DialogClose>
          {state.mode === 'vote' && confirming && <Button variant="outline" type="button" disabled={pending} className="min-h-11" onClick={() => setConfirming(false)}>{c.chooseAgain}</Button>}
          <Button type="submit" variant={destructive ? 'destructive' : 'default'} className="min-h-11 font-semibold" disabled={pending || blocked}>
            {state.mode === 'edit' && !poll && !pending && <Plus aria-hidden="true" />}{pending ? t('saving') : submit}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}
