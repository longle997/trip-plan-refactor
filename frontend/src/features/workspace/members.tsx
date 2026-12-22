import { useRef, useState } from 'react'
import { ChevronDown, Pencil, Phone, Plus, Trash2, UserRound, UsersRound } from 'lucide-react'
import { tripApi } from '@/shared/lib/api'
import type { Member, MemberDraft, Trip } from '@/shared/lib/contracts'
import { cn } from '@/shared/lib/utils'
import { useLanguage } from '@/shared/lib/i18n'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { WorkspaceDialog } from './workspace-dialog'
import { WorkspaceActionBar } from './workspace-action-bar'

function MemberInitial({ name, alternate }: { name: string; alternate: boolean }) {
  return <span aria-hidden="true" className={cn('grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-xs font-bold text-primary',
    alternate && 'bg-[#e5f1f2] text-[#285663]')}>
    {Array.from(name.trim())[0]?.toLocaleUpperCase()}
  </span>
}

type MemberEditor = { member?: Member; remove?: boolean; revision: number }

function MemberDialog({ editor, close, save, remove, roster, grant }: {
  editor: MemberEditor; close: () => void; save: (draft: MemberDraft) => Promise<void>; remove: () => Promise<void>
  roster: Member[]; grant?: (email: string, rosterMemberId: string | null) => Promise<void>
}) {
  const { t } = useLanguage()
  const [name, setName] = useState(editor.member?.name ?? '')
  const [phone, setPhone] = useState(editor.member?.phone ?? '')
  const [kind, setKind] = useState<'guest' | 'editor'>('guest')
  const [email, setEmail] = useState('')
  const [rosterId, setRosterId] = useState('')
  const adding = !editor.member
  const editorMode = adding && kind === 'editor' && Boolean(grant)
  if (editor.remove) return <WorkspaceDialog destructive title="removeMember" description="confirmMemberRemoval"
    submitLabel="removeMember" close={close} save={remove}><p className="font-semibold wrap-break-word">{editor.member?.name}</p></WorkspaceDialog>
  const marker = <span className="text-destructive" aria-hidden="true">*</span>
  const optional = <span className="font-normal" aria-hidden="true">· {t('optionalField')}</span>
  const labelClass = "gap-1 text-xs font-semibold text-muted-foreground"
  return <WorkspaceDialog title={adding ? 'addMember' : 'editMember'} description="rosterDescription"
    hideDescription={adding} submitLabel={editorMode ? 'memberGrant' : adding ? 'addMember' : 'saveSettings'}
    submitIcon={adding ? <Plus aria-hidden="true" /> : undefined}
    close={close} disabled={editorMode ? !email.trim() : !name.trim()}
    save={() => editorMode && grant ? grant(email.trim(), rosterId || null) : save({ name: name.trim(), phone: phone.trim() })}>
    {adding && grant && <div role="group" aria-label={t('memberKind')}
      className="grid grid-cols-2 gap-1 rounded-lg border border-border-subtle bg-muted/60 p-1">
      {(['guest', 'editor'] as const).map(choice => {
        const Icon = choice === 'guest' ? UsersRound : Pencil
        return <Button key={choice} type="button" variant="ghost" aria-pressed={kind === choice}
          className={cn('min-h-11 min-w-0 px-1.5 text-xs font-semibold sm:text-sm',
            kind === choice ? 'bg-secondary text-primary' : 'text-muted-foreground')}
          onClick={() => setKind(choice)}><Icon aria-hidden="true" />{t(choice === 'guest' ? 'memberGuest' : 'memberEditor')}</Button>
      })}
    </div>}
    {adding && <p className="pb-1 text-sm text-muted-foreground">{t(editorMode ? 'memberEditorHint' : 'memberGuestHint')}</p>}
    {editorMode ? <>
      <div className="grid gap-1.5">
        <Label htmlFor="member-editor-email" className={labelClass}>{t('memberEditorEmail')}{marker}</Label>
        <Input id="member-editor-email" type="email" autoComplete="email" required maxLength={254} className="min-h-11"
          placeholder={t('memberEmailSample')} value={email} onChange={event => setEmail(event.target.value)} />
      </div>
      <p className="text-xs text-muted-foreground">{t('memberEditorNameHint')}</p>
      {!!roster.length && <>
        <div className="grid gap-1.5">
          <Label htmlFor="member-roster-link" className={labelClass}>{t('memberRosterLink')}{optional}</Label>
          <select id="member-roster-link" className="min-h-11 min-w-0 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring"
            value={rosterId} onChange={event => setRosterId(event.target.value)}>
            <option value="">{t('memberNewRoster')}</option>
            {roster.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
          </select>
        </div>
        <p className="text-xs text-muted-foreground">{t('memberRosterLinkHint')}</p>
      </>}
    </> : <>
      <div className="grid gap-1.5">
        <Label htmlFor="roster-name" className={labelClass}>{t(adding ? 'guestMemberName' : 'memberName')}{adding && marker}</Label>
        <Input id="roster-name" required maxLength={120} className="min-h-11" value={name} onChange={event => setName(event.target.value)} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="roster-phone" className={labelClass}>{t(adding ? 'guestMemberPhone' : 'memberPhone')}{adding && optional}</Label>
        <Input id="roster-phone" type="tel" maxLength={40} className="min-h-11" value={phone} onChange={event => setPhone(event.target.value)} />
      </div>
    </>}
  </WorkspaceDialog>
}

export function Members({ trip, save, remove }: {
  trip: Trip
  save: (draft: MemberDraft, revision: number, id?: string) => Promise<void>
  remove: (id: string, revision: number) => Promise<void>
}) {
  const { t, locale } = useLanguage()
  const numberFormat = new Intl.NumberFormat(locale)
  const [editor, setEditor] = useState<MemberEditor>()
  const [granted, setGranted] = useState(false)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const add = useRef<HTMLButtonElement>(null)
  const canEdit = trip.access !== 'viewer'
  function open(button: HTMLButtonElement, member?: Member, remove?: boolean) {
    trigger.current = button
    setGranted(false)
    setEditor({ member, remove, revision: trip.revision })
  }
  function close() {
    setEditor(undefined)
    requestAnimationFrame(() => (trigger.current?.isConnected ? trigger.current : add.current)?.focus())
  }
  function actions(member: Member) {
    return canEdit && <div className="flex flex-wrap gap-1">
      <Button type="button" variant="outline" size="icon" className="size-11 border-border-subtle bg-secondary md:size-8" aria-label={t('editMember') + ': ' + member.name}
        onClick={event => open(event.currentTarget, member)}><Pencil aria-hidden="true" /></Button>
      <Button type="button" variant="outline" size="icon" className="size-11 border-destructive/55 bg-card text-destructive hover:text-destructive md:size-8" aria-label={t('removeMember') + ': ' + member.name}
        onClick={event => open(event.currentTarget, member, true)}><Trash2 aria-hidden="true" /></Button>
    </div>
  }

  return <Card className="gap-0 overflow-hidden rounded-2xl border-border-subtle py-0">
    <CardContent className="grid gap-5 px-4 py-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 tabIndex={-1} className="flex items-center gap-2 text-xl font-bold tracking-tight text-primary md:text-2xl"><UsersRound className="size-5" aria-hidden="true" />{t('memberRosterHeading')}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t(canEdit ? 'memberRosterSubtitle' : 'memberContactHidden')}</p></div>
        {canEdit && <WorkspaceActionBar><Button ref={add} type="button" className="min-h-11 w-full text-xs md:w-auto md:text-sm" onClick={event => open(event.currentTarget)}><Plus aria-hidden="true" />{t('addMember')}</Button></WorkspaceActionBar>}
      </div>
      {granted && <p role="status" className="text-sm text-muted-foreground">{t('editorSaved')}</p>}
      {!trip.members.length && <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">{t('rosterEmpty')}</p>}
      {!!trip.members.length && <>
        <div className="mt-3 hidden overflow-hidden rounded-lg border border-border-subtle md:block">
          <table className="w-full table-fixed text-left text-sm">
            <thead className="bg-secondary text-xs"><tr className="[&>th]:border-b [&>th]:border-border-subtle">
              <th scope="col" className="w-11 px-3 py-2.5 text-center">#</th>
              <th scope="col" className="border-l px-3 py-2.5"><span className="flex items-center gap-1.5"><UserRound className="size-3.5" aria-hidden="true" />{t('memberName')}</span></th>
              {canEdit && <>
                <th scope="col" className="border-l px-3 py-2.5"><span className="flex items-center gap-1.5"><Phone className="size-3.5" aria-hidden="true" />{t('rosterPhone')}</span></th>
                <th scope="col" className="w-25 border-l px-3 py-2.5">{t('actions')}</th>
              </>}
            </tr></thead>
            <tbody>{trip.members.map((member, index) => <tr key={member.id} className="border-b border-border-subtle last:border-0 [&>*+*]:border-l [&>*+*]:border-border-subtle">
              <td className="px-3 py-2 text-center text-xs text-muted-foreground tabular-nums">{numberFormat.format(index + 1)}</td>
              <th scope="row" className="px-3 py-2 font-semibold"><span className="flex min-w-0 items-center gap-3">
                <MemberInitial name={member.name} alternate={index % 2 === 1} /><span className="min-w-0 wrap-break-word">{member.name}</span>
              </span></th>
              {canEdit && <>
                <td className="px-3 py-2 wrap-break-word text-muted-foreground">{member.phone || '—'}</td>
                <td className="px-2 py-2">{actions(member)}</td>
              </>}
            </tr>)}</tbody>
          </table>
        </div>
        <ul className="mt-2 grid gap-2 md:hidden">{trip.members.map((member, index) => <li key={member.id} className="relative min-w-0 rounded-xl border border-border-subtle px-3 py-4">
          <div className={canEdit ? 'flex items-start gap-2 pr-12' : 'flex items-start gap-2'}>
            <MemberInitial name={member.name} alternate={index % 2 === 1} />
            <div className="min-w-0">
              <p className="font-bold wrap-break-word">{member.name}</p>
              {canEdit && <><p className="mt-1 text-xs text-muted-foreground">{t('rosterPhone')}</p>
                <p className="mt-1 flex items-center gap-1 text-sm wrap-anywhere text-muted-foreground">
                  <Phone aria-hidden="true" className="size-4 shrink-0" />{member.phone || '—'}
                </p></>}
            </div>
          </div>
          {canEdit && <details className="group">
            <summary className="absolute top-2 right-2 grid size-11 cursor-pointer list-none place-items-center rounded-lg border border-border-subtle text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
              <span className="sr-only">{t('memberActions')}: {member.name}</span>
              <ChevronDown aria-hidden="true" className="size-4 group-open:rotate-180" />
            </summary>
            <div className="mt-2 flex justify-end border-t border-border pt-2">{actions(member)}</div>
          </details>}
        </li>)}</ul>
      </>}
      {canEdit && editor && <MemberDialog editor={editor} close={close} roster={trip.members}
        grant={trip.access === 'owner' ? async (email, member) => {
          await tripApi.changeEditor(trip.id, email, false, member)
          setGranted(true)
        } : undefined}
        save={draft => save(draft, editor.revision, editor.member?.id)}
        remove={async () => { if (editor.member) await remove(editor.member.id, editor.revision) }} />}
    </CardContent>
  </Card>
}
