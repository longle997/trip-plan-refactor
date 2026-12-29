import { EntryAttachments } from '@/features/attachments/trip-attachments'
import { Coins, Pencil, Trash2 } from 'lucide-react'
import type { Expense, Trip } from '@/shared/lib/contracts'
import { formatDate } from '@/shared/lib/dates'
import { Button } from '@/shared/ui/button'
import type { FinanceCopy } from './copy'
import { formatVnd, groupByFinanceDate } from './presentation'

const headClass = 'border-b border-border bg-muted px-3 py-2.5 align-bottom text-xs font-semibold'
const cellClass = 'border-b border-border/65 px-3 py-2.5 align-top text-sm wrap-anywhere'

function RowActions({ edit, remove, onEdit, onRemove }: { edit: string; remove: string; onEdit: (trigger: HTMLButtonElement) => void; onRemove: (trigger: HTMLButtonElement) => void }) {
  return <div className="flex shrink-0 justify-end gap-1">
    <Button variant="outline" size="icon" className="size-11 lg:size-8" aria-label={edit} onClick={e => onEdit(e.currentTarget)}><Pencil aria-hidden="true" /></Button>
    <Button variant="outline" size="icon" className="size-11 text-destructive lg:size-8" aria-label={remove} onClick={e => onRemove(e.currentTarget)}><Trash2 aria-hidden="true" /></Button>
  </div>
}

export function ExpenseList({ trip, expenses, canEdit, c, locale, onEdit, onRemove }: {
  trip: Trip; expenses: Expense[]; canEdit: boolean; c: FinanceCopy; locale: string
  onEdit: (item: Expense, trigger: HTMLButtonElement) => void; onRemove: (item: Expense, trigger: HTMLButtonElement) => void
}) {
  const expenseColumns = trip.sectionData.builtinColumns?.expense ?? []
  if (!expenses.length) return <p className="text-sm text-muted-foreground">{c.empty}</p>
  const names = new Map([...trip.finance.settlement.rows.map(item => [item.memberId, item.name] as const), ...trip.members.map(item => [item.id, item.name] as const)])
  const activityNames = new Map(trip.days.flatMap(day => day.activities.map(item => [item.id, item.title] as const)))
  const participants = (item: Expense) => item.splitMode === 'all' ? c.all : item.participantIds.map(id => names.get(id)).filter(Boolean).join(', ') || c.none
  const actions = (item: Expense) => <RowActions edit={c.editExpense + ': ' + item.title} remove={c.deleteExpense + ': ' + item.title}
    onEdit={trigger => onEdit(item, trigger)} onRemove={trigger => onRemove(item, trigger)} />
  const linkedTitle = (item: Expense) => item.activityId ? activityNames.get(item.activityId) : undefined

  return <>
    <div className="hidden min-w-0 overflow-x-auto rounded-lg border border-border lg:block">
      <table aria-label={c.expenses} className="w-full min-w-[40rem] table-fixed text-left">
        <thead><tr>{[c.title, c.amount, c.payer, c.participants, c.date, ...expenseColumns.map(column => column.label), c.notes, ...(canEdit ? [c.actions] : [])].map((label, index) =>
          <th key={label + String(index)} scope="col" className={headClass + (index === 0 ? ' w-[23%]' : label === c.actions ? ' w-24 text-right' : '')}>{label}</th>)}</tr></thead>
        <tbody>{expenses.map(item => <tr key={item.id} className="last:[&>td]:border-b-0">
          <td className={cellClass}><span className="font-semibold">{item.title}</span><div><EntryAttachments targetId={item.id} title={item.title} receipt /></div>{linkedTitle(item) && <small className="mt-1 block text-muted-foreground">{linkedTitle(item)}</small>}</td>
          <td className={cellClass + ' font-bold tabular-nums'}>{formatVnd(item.amount, locale)}</td>
          <td className={cellClass}>{item.payerName}</td>
          <td className={cellClass}>{participants(item)}</td>
          <td className={cellClass}>{item.date ? <time dateTime={item.date}>{formatDate(item.date, locale)}</time> : c.none}{item.time && <time className="block text-muted-foreground" dateTime={item.time}>{item.time}</time>}</td>
          {expenseColumns.map(column => <td key={column.id} className={cellClass}>{item.values?.[column.id] || c.none}</td>)}
          <td className={cellClass}>{item.notes || c.none}</td>
          {canEdit && <td className={cellClass}>{actions(item)}</td>}
        </tr>)}</tbody>
      </table>
    </div>
    <div className="grid gap-4 lg:hidden">{groupByFinanceDate(expenses).map(([date, rows]) => <section key={date ?? 'undated'}>
      <h3 className="mb-2 text-sm font-bold text-primary">{date ? <time dateTime={date}>{formatDate(date, locale)}</time> : c.undated}</h3>
      <ul className="grid gap-2">{rows.map(item => <li key={item.id} className="min-w-0 rounded-xl border border-border bg-card p-3.5">
        <div className="flex min-w-0 items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2"><Coins aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" /><h4 className="min-w-0 font-bold wrap-anywhere">{item.title}</h4></div>
          <span className="min-w-0 text-right text-sm font-bold text-primary tabular-nums wrap-anywhere">{formatVnd(item.amount, locale)}</span>
        </div>
        <EntryAttachments targetId={item.id} title={item.title} receipt />
        <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
          <div className="min-w-0"><dt className="text-xs text-muted-foreground">{c.payer}</dt><dd className="wrap-anywhere">{item.payerName}</dd></div>
          <div className="min-w-0"><dt className="text-xs text-muted-foreground">{c.participants}</dt><dd className="wrap-anywhere">{participants(item)}</dd></div>
          {item.time && <div><dt className="text-xs text-muted-foreground">{c.time}</dt><dd><time dateTime={item.time}>{item.time}</time></dd></div>}
          {linkedTitle(item) && <div className="min-w-0"><dt className="text-xs text-muted-foreground">{c.activity}</dt><dd className="wrap-anywhere">{linkedTitle(item)}</dd></div>}
          {expenseColumns.map(column => item.values?.[column.id] ? <div key={column.id} className="min-w-0"><dt className="text-xs text-muted-foreground">{column.label}</dt><dd className="wrap-anywhere">{item.values[column.id]}</dd></div> : null)}
          {item.notes && <div className="col-span-2 min-w-0"><dt className="text-xs text-muted-foreground">{c.notes}</dt><dd className="whitespace-pre-wrap wrap-anywhere">{item.notes}</dd></div>}
        </dl>
        {canEdit && <div className="mt-2">{actions(item)}</div>}
      </li>)}</ul>
    </section>)}</div>
  </>
}

export function Contributions({ items, c, locale, renderActions }: {
  items: Trip['finance']['fund']['contributions']; c: FinanceCopy; locale: string
  renderActions?: { edit: (id: string, trigger: HTMLButtonElement) => void; remove: (id: string, trigger: HTMLButtonElement) => void }
}) {
  return <section aria-label={c.contributionHeading} className="grid gap-3">
    <h3 className="font-bold">{c.contributionHeading}</h3>
    {!items.length ? <p className="text-sm text-muted-foreground">{c.emptyContributions}</p> : <ul className="grid gap-2">{items.map(item =>
      <li key={item.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm">
        <div className="min-w-0"><p className="font-semibold wrap-anywhere">{item.memberName}</p><p className="text-muted-foreground">
          {c[item.kind]}{item.date && <> · <time dateTime={item.date}>{formatDate(item.date, locale)}</time></>}
        </p></div>
        <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
          <span className="font-bold tabular-nums wrap-anywhere">{formatVnd(item.amount, locale)}</span>
          {renderActions && <RowActions edit={c.editContribution + ': ' + item.memberName} remove={c.deleteContribution + ': ' + item.memberName}
            onEdit={trigger => renderActions.edit(item.id, trigger)} onRemove={trigger => renderActions.remove(item.id, trigger)} />}
        </div>
      </li>)}</ul>}
  </section>
}

export function Settlement({ snapshot, c, locale }: { snapshot: Trip['finance']['settlement']; c: FinanceCopy; locale: string }) {
  return <section aria-label={c.balances} className="grid min-w-0 gap-3 rounded-xl border border-border bg-muted/30 p-3 md:p-4">
    <h3 className="font-bold">{c.balances}</h3>
    <p className="text-sm text-muted-foreground">{c.settlementExplanation}</p>
    {(snapshot.unattributedInitial !== '0' || snapshot.unallocatedExpense !== '0') && <ul className="list-inside list-disc rounded-lg bg-amber-100 p-3 text-sm text-amber-950">
      {snapshot.unattributedInitial !== '0' && <li>{c.unattributed}: {formatVnd(snapshot.unattributedInitial, locale)}</li>}
      {snapshot.unallocatedExpense !== '0' && <li>{c.unallocated}: {formatVnd(snapshot.unallocatedExpense, locale)}</li>}
    </ul>}
    {snapshot.rows.length > 0 && <div className="min-w-0 overflow-x-auto rounded-lg border border-border">
      <table className="w-full min-w-72 table-fixed text-left"><thead><tr>{[c.member, c.spent, c.contributed, c.balance].map(label => <th className="bg-muted px-2 py-2 text-xs" key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>{snapshot.rows.map(row => <tr key={row.memberId} className="border-t border-border">
        <th scope="row" className="px-2 py-2 text-sm font-semibold wrap-anywhere">{row.name}</th>
        {[row.spent, row.contributed, row.balance].map((amount, index) => <td key={index} className={'px-2 py-2 text-sm tabular-nums wrap-anywhere' + (index === 2 ? ' font-bold' : '')}>{formatVnd(amount, locale)}</td>)}
      </tr>)}</tbody></table>
    </div>}
  </section>
}
