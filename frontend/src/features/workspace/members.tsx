import { useRef, useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import type { Member, MemberDraft, Trip } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { WorkspaceDialog } from './workspace-dialog'

type MemberEditor = { member?: Member; remove?: boolean; revision: number }

function MemberDialog({ editor, close, save, remove }: {
  editor: MemberEditor; close: () => void; save: (draft: MemberDraft) => Promise<void>; remove: () => Promise<void>
}) {
  const { t } = useLanguage()
  const [name, setName] = useState(editor.member?.name ?? '')
  const [phone, setPhone] = useState(editor.member?.phone ?? '')
  if (editor.remove) return <WorkspaceDialog destructive title="removeMember" description="confirmMemberRemoval"
    submitLabel="removeMember" close={close} save={remove}><p className="font-semibold wrap-break-word">{editor.member?.name}</p></WorkspaceDialog>
  return <WorkspaceDialog title={editor.member ? 'editMember' : 'addMember'} description="rosterDescription"
    close={close} disabled={!name.trim()} save={() => save({ name: name.trim(), phone: phone.trim() })}>
    <Label htmlFor="roster-name">{t('memberName')}</Label>
    <Input id="roster-name" required maxLength={120} value={name} onChange={event => setName(event.target.value)} />
    <Label htmlFor="roster-phone">{t('memberPhone')}</Label>
    <Input id="roster-phone" type="tel" maxLength={40} value={phone} onChange={event => setPhone(event.target.value)} />
  </WorkspaceDialog>
}

export function Members({ trip, save, remove }: {
  trip: Trip
  save: (draft: MemberDraft, revision: number, id?: string) => Promise<void>
  remove: (id: string, revision: number) => Promise<void>
}) {
  const { t } = useLanguage()
  const [editor, setEditor] = useState<MemberEditor>()
  const trigger = useRef<HTMLButtonElement | null>(null)
  const add = useRef<HTMLButtonElement>(null)
  const canEdit = trip.access !== 'viewer'
  function open(button: HTMLButtonElement, member?: Member, remove?: boolean) {
    trigger.current = button
    setEditor({ member, remove, revision: trip.revision })
  }
  function close() {
    setEditor(undefined)
    requestAnimationFrame(() => (trigger.current?.isConnected ? trigger.current : add.current)?.focus())
  }
  function actions(member: Member) {
    return canEdit && <div className="flex flex-wrap gap-1">
      <Button type="button" variant="ghost" className="size-11" aria-label={t('editMember') + ': ' + member.name}
        onClick={event => open(event.currentTarget, member)}><Pencil aria-hidden="true" /></Button>
      <Button type="button" variant="ghost" className="size-11 text-destructive" aria-label={t('removeMember') + ': ' + member.name}
        onClick={event => open(event.currentTarget, member, true)}><Trash2 aria-hidden="true" /></Button>
    </div>
  }

  return <Card className="gap-0 overflow-hidden rounded-2xl border-border-subtle py-0">
    <CardContent className="grid gap-5 px-4 py-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 tabIndex={-1} className="text-xl font-bold tracking-tight text-primary md:text-2xl">{t('members')}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t(canEdit ? 'rosterDescription' : 'memberContactHidden')}</p></div>
        {canEdit && <Button ref={add} type="button" className="min-h-11" onClick={event => open(event.currentTarget)}><Plus aria-hidden="true" />{t('addMember')}</Button>}
      </div>
      {!trip.members.length && <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">{t('rosterEmpty')}</p>}
      {!!trip.members.length && <>
        <table className="hidden w-full table-fixed text-left text-sm md:table">
          <thead className="border-b bg-muted/50"><tr>
            <th scope="col" className="p-3">{t('memberName')}</th>
            {canEdit && <><th scope="col" className="p-3">{t('rosterPhone')}</th><td className="w-28" /></>}
          </tr></thead>
          <tbody>{trip.members.map(member => <tr key={member.id} className="border-b last:border-0">
            <th scope="row" className="p-3 font-semibold wrap-break-word">{member.name}</th>
            {canEdit && <><td className="p-3 wrap-break-word">{member.phone || '—'}</td><td>{actions(member)}</td></>}
          </tr>)}</tbody>
        </table>
        <ul className="grid gap-2 md:hidden">{trip.members.map(member => <li key={member.id} className="min-w-0 rounded-lg border p-3">
          <p className="font-semibold wrap-break-word">{member.name}</p>
          {canEdit && <p className="mt-1 text-sm wrap-break-word text-muted-foreground">{t('rosterPhone')}: {member.phone || '—'}</p>}
          {actions(member)}
        </li>)}</ul>
      </>}
      {canEdit && editor && <MemberDialog editor={editor} close={close}
        save={draft => save(draft, editor.revision, editor.member?.id)}
        remove={async () => { if (editor.member) await remove(editor.member.id, editor.revision) }} />}
    </CardContent>
  </Card>
}
