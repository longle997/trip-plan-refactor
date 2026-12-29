import { useState, type ReactNode } from 'react'
import { ApiError, tripApi } from '@/shared/lib/api'
import type { Contribution, Expense, Trip } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import type { MessageKey } from '@/shared/lib/messages'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { NumberInput } from '@/shared/ui/number-input'
import { formatNumberInput } from '@/shared/lib/number-input'
import { Label } from '@/shared/ui/label'
import { Textarea } from '@/shared/ui/textarea'
import { financeCopy } from './copy'
import { parseVnd } from './presentation'
import { readPhoto } from '../attachments/photo-file'
import { PhotoPicker } from '../attachments/photo-picker'
import { PlacePicker } from '../itinerary/place-picker'
import { tripCity } from '../itinerary/weather'

export type FinanceEditor = { revision: number } & (
  | { mode: 'expense'; item?: Expense }
  | { mode: 'contribution'; item?: Contribution }
  | { mode: 'fund'; amount: string }
  | { mode: 'delete-expense'; item: Expense }
  | { mode: 'delete-contribution'; item: Contribution }
)

const selectClass = 'min-h-11 w-full min-w-0 rounded-md border border-input bg-card px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring'

function Field({ id, text, children }: { id: string; text: string; children: ReactNode }) {
  return <div className="grid min-w-0 gap-1.5"><Label htmlFor={id} className="text-xs font-semibold text-muted-foreground">{text}</Label>{children}</div>
}

export function FinanceDialog({ editor, trip, close, updated }: {
  editor: FinanceEditor; trip: Trip; close: () => void; updated: (trip: Trip) => void
}) {
  const { t, language } = useLanguage()
  const c = financeCopy(language)
  const expense = editor.mode === 'expense' ? editor.item : undefined
  const contribution = editor.mode === 'contribution' ? editor.item : undefined
  const [title, setTitle] = useState(expense?.title ?? '')
  const [amount, setAmount] = useState(() => formatNumberInput(
    editor.mode === 'fund' ? editor.amount : expense?.amount ?? contribution?.amount ?? '',
  ))
  const [date, setDate] = useState(expense?.date ?? contribution?.date ?? '')
  const [time, setTime] = useState(expense?.time ?? '')
  const [member, setMember] = useState(expense?.payerId ?? contribution?.memberId ?? '')
  const [split, setSplit] = useState(expense?.splitMode ?? 'all')
  const [participants, setParticipants] = useState(expense?.participantIds ?? [])
  const activeMembers = new Set(trip.members.map(item => item.id))
  const historicalMember = expense ? { id: expense.payerId, name: expense.payerName }
    : contribution ? { id: contribution.memberId, name: contribution.memberName } : undefined
  const memberOptions = historicalMember && !activeMembers.has(historicalMember.id) && member === historicalMember.id
    ? [...trip.members, historicalMember] : trip.members
  const historicalNames = new Map(trip.finance.settlement.rows.map(row => [row.memberId, row.name]))
  const participantOptions = [...trip.members, ...participants.filter(id => !activeMembers.has(id)).map(id => ({ id, name: historicalNames.get(id) ?? id }))]
  const [kind, setKind] = useState(contribution?.kind ?? 'additional')
  const [notes, setNotes] = useState(expense?.notes ?? '')
  const [receipt, setReceipt] = useState<File>()
  const expenseColumns = trip.sectionData.builtinColumns?.expense ?? []
  const [customValues, setCustomValues] = useState<Record<string, string>>(() => expense?.values ?? {})
  const [receiptError, setReceiptError] = useState(false)
  const [activity, setActivity] = useState(expense?.activityId ?? '')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<MessageKey>()
  const [invalidAmount, setInvalidAmount] = useState(false)
  const blocked = error === 'staleWorkspace' || error === 'workspacePermission'
  const removing = editor.mode === 'delete-expense' || editor.mode === 'delete-contribution'
  const activities = trip.days.flatMap(day => day.activities.map(item => ({ ...item, date: day.date })))
  const heading = editor.mode === 'expense' ? (expense ? c.editExpense : c.addExpense)
    : editor.mode === 'contribution' ? (contribution ? c.editContribution : c.addContribution)
    : editor.mode === 'fund' ? (editor.amount === '0' ? c.createFund : c.editFund)
    : editor.mode === 'delete-expense' ? c.deleteExpense : c.deleteContribution
  const description = editor.mode === 'expense' ? c.expenseDescription : editor.mode === 'contribution' ? c.contributionDescription : editor.mode === 'fund' ? c.fundDescription : c.deleteDescription
  const save = removing ? c.confirmDelete : editor.mode === 'expense' ? c.saveExpense : editor.mode === 'contribution' ? c.saveContribution : c.saveFund

  return <Dialog open onOpenChange={open => { if (!open && !pending) close() }}>
    <DialogContent mobileSheet closeLabel={t('close')} showCloseButton={!pending}
      overlayClassName="bg-foreground/35 backdrop-blur-[2px]"
      className="max-h-[calc(100dvh-1rem)] overflow-y-auto overscroll-contain rounded-2xl bg-card sm:max-w-[460px] max-sm:max-h-[94dvh] sm:[&>[data-slot=dialog-close]]:size-8"
      onEscapeKeyDown={event => { if (pending) event.preventDefault() }}
      onPointerDownOutside={event => event.preventDefault()}>
      <DialogHeader className="min-h-8 pr-12 text-left">
        <DialogTitle className="text-2xl font-normal sm:font-serif">{heading}</DialogTitle>
        <DialogDescription className={removing || editor.mode === 'fund' ? undefined : 'sr-only'}>{description}</DialogDescription>
      </DialogHeader>
      <form className="grid min-w-0 gap-4" onSubmit={async event => {
        event.preventDefault()
        if (pending || blocked || receiptError) return
        const amountValue = parseVnd(amount)
        if (!removing && (amountValue === null || amountValue.length > 30 || (amountValue === '0' && editor.mode !== 'fund'))) {
          setInvalidAmount(true)
          event.currentTarget.querySelector<HTMLInputElement>('#finance-amount')?.focus()
          return
        }
        if (editor.mode === 'expense' && (!title.trim() || (split === 'selected' && participants.length === 0))) return
        const revision = editor.revision
        setPending(true)
        setError(undefined)
        try {
          let result: Trip
          switch (editor.mode) {
            case 'expense': {
              let upload
              if (receipt) {
                try {
                  upload = await readPhoto(receipt)
                } catch {
                  setReceiptError(true)
                  setPending(false)
                  return
                }
              }
              result = await tripApi.saveExpense(trip.id, { title: title.trim(), amount: amountValue!, date: date || null, time, payerId: member,
                splitMode: split, participantIds: split === 'all' ? [] : participants, notes: notes.trim(), activityId: activity || null,
                values: Object.fromEntries(expenseColumns.map(column => [column.id, (customValues[column.id] ?? '').trim()])),
                ...(upload ? { receipt: upload } : {}) }, revision, expense?.id)
              break
            }
            case 'fund': result = await tripApi.saveFund(trip.id, amountValue!, revision); break
            case 'contribution': result = await tripApi.saveContribution(trip.id, { memberId: member, kind, amount: amountValue!, date: date || null }, revision, contribution?.id); break
            case 'delete-expense': result = await tripApi.deleteExpense(trip.id, editor.item.id, revision); break
            case 'delete-contribution': result = await tripApi.deleteContribution(trip.id, editor.item.id, revision); break
          }
          updated(result)
          close()
        } catch (cause) {
          const status = cause instanceof ApiError ? cause.status : 0
          setError(status === 409 ? 'staleWorkspace' : [401, 403, 404].includes(status) ? 'workspacePermission' : status === 422 ? 'invalidRequest' : 'saveError')
          setPending(false)
        }
      }}>
        {removing && <p className="text-sm font-medium wrap-anywhere">{editor.mode === 'delete-expense' ? editor.item.title : editor.item.memberName}</p>}
        {!removing && <fieldset disabled={pending} className="grid min-w-0 gap-3">
          {editor.mode === 'expense' && <Field id="finance-title" text={c.title}>
            <Input id="finance-title" required maxLength={120} value={title} onChange={e => setTitle(e.target.value)} className="min-h-11 bg-card" />
          </Field>}
          {editor.mode === 'contribution' && <>
            <Field id="finance-member" text={c.member}><select id="finance-member" className={selectClass} required value={member} onChange={e => setMember(e.target.value)}>
              <option value="">{c.chooseMember}</option>{memberOptions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select></Field>
          </>}
          <Field id="finance-amount" text={c.amount}>
            <NumberInput id="finance-amount" required maxLength={80} value={amount}
              aria-invalid={invalidAmount || undefined} aria-describedby={invalidAmount ? 'finance-amount-error' : undefined}
              onChange={next => { setAmount(next); setInvalidAmount(false) }} className="min-h-11 bg-card" />
            {invalidAmount && <p id="finance-amount-error" role="alert" className="text-sm text-destructive">{c.invalidAmount}</p>}
          </Field>
          {editor.mode === 'contribution' && <Field id="finance-kind" text={c.kind}>
            <select id="finance-kind" className={selectClass} value={kind} onChange={e => setKind(e.target.value === 'initial' ? 'initial' : 'additional')}>
              <option value="additional">{c.additional}</option><option value="initial">{c.initial}</option>
            </select>
          </Field>}
          {editor.mode === 'expense' && <>
            <Field id="finance-member" text={c.payer}><select id="finance-member" required className={selectClass} value={member} onChange={e => setMember(e.target.value)}>
              <option value="">{c.chooseMember}</option>{memberOptions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select></Field>
            <Field id="finance-split" text={c.split}><select id="finance-split" className={selectClass} value={split} onChange={e => setSplit(e.target.value === 'selected' ? 'selected' : 'all')}>
              <option value="all">{c.all}</option><option value="selected">{c.selected}</option>
            </select></Field>
            {split === 'selected' && <fieldset className="rounded-lg border border-border px-3"><legend className="px-1 text-sm font-semibold">{c.participants}</legend>
              {participantOptions.map(item => <label key={item.id} className="flex min-h-11 items-center gap-2 text-sm">
                <input type="checkbox" checked={participants.includes(item.id)} onChange={e => {
                  const checked = e.target.checked
                  setParticipants(ids => checked ? [...ids, item.id] : ids.filter(id => id !== item.id))
                }} />{item.name}
              </label>)}
            </fieldset>}
          </>}
          {editor.mode !== 'fund' && <Field id="finance-date" text={c.date}><Input id="finance-date" type="date" className="min-h-11 min-w-0 bg-card" value={date} onChange={e => setDate(e.target.value)} /></Field>}
          {editor.mode === 'expense' && <>
            <Field id="finance-time" text={c.time}><Input id="finance-time" type="time" className="min-h-11 min-w-0 bg-card" value={time} onChange={e => setTime(e.target.value)} /></Field>
            <PhotoPicker label={c.receipt} photo={receipt} invalid={receiptError}
              onSelect={(file, invalid) => { setReceipt(file); setReceiptError(invalid) }} />
            {activities.length > 0 && <Field id="finance-activity" text={c.activity}><select id="finance-activity" className={selectClass} value={activity} onChange={e => setActivity(e.target.value)}>
              <option value="">{c.noActivity}</option>{activities.map(item => <option key={item.id} value={item.id}>{item.title}{item.date ? ' · ' + item.date : ''}</option>)}
            </select></Field>}
            {expenseColumns.map(column => <Field key={column.id} id={'expense-col-' + column.id} text={column.label}>
              {column.kind === 'select'
                ? <select id={'expense-col-' + column.id} className={selectClass} value={customValues[column.id] ?? ''}
                    onChange={e => setCustomValues(current => ({ ...current, [column.id]: e.target.value }))}>
                    <option value="">—</option>
                    {column.options.map(option => <option key={option} value={option}>{option}</option>)}
                  </select>
                : column.kind === 'location'
                  ? <PlacePicker name={'expense-col-' + column.id} defaultValue={customValues[column.id] ?? ''}
                      city={tripCity(trip)} persistPin={false}
                      onLabelChange={next => setCustomValues(current => ({ ...current, [column.id]: next }))} />
                : <Input id={'expense-col-' + column.id} type={column.kind === 'time' ? 'time' : 'text'} maxLength={160}
                    className="min-h-11 bg-card" value={customValues[column.id] ?? ''}
                    onChange={e => setCustomValues(current => ({ ...current, [column.id]: e.target.value }))} />}
            </Field>)}
            <Field id="finance-notes" text={c.notes}><Textarea id="finance-notes" maxLength={500} className="min-h-11" value={notes} onChange={e => setNotes(e.target.value)} /></Field>
          </>}
        </fieldset>}
        {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
        <DialogFooter className="flex-row justify-end">
          <DialogClose asChild><Button type="button" variant="outline" className="min-h-11" disabled={pending}>{t('cancel')}</Button></DialogClose>
          <Button type="submit" variant={removing ? 'destructive' : 'default'} className="min-h-11" disabled={pending || blocked || receiptError ||
            (editor.mode === 'expense' && (!title.trim() || (split === 'selected' && participants.length === 0)))}>
            {pending ? c.pending : save}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}
