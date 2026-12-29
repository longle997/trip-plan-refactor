import { useRef, useState } from 'react'
import { Coins, Columns3, Plus, UsersRound } from 'lucide-react'
import { tripApi } from '@/shared/lib/api'
import type { Trip } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { ColumnsDialog } from '@/features/itinerary/columns-dialog'
import { matchesSectionSearch } from '@/features/trip-sections/search'
import { financeCopy } from './copy'
import { FinanceDialog, type FinanceEditor } from './finance-dialog'
import { Contributions, ExpenseList, Settlement } from './finance-lists'
import { formatVnd } from './presentation'

export function FinancePanel({ trip, updated }: { trip: Trip; updated: (trip: Trip) => void }) {
  const { language, locale } = useLanguage()
  const c = financeCopy(language)
  const [tab, setTab] = useState<'expenses' | 'settlement'>('expenses')
  const [showBalances, setShowBalances] = useState(false)
  const [query, setQuery] = useState('')
  const [editor, setEditor] = useState<FinanceEditor>()
  const [columns, setColumns] = useState<{ revision: number }>()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const resultRef = useRef<HTMLDivElement>(null)
  const { expenses, fund, settlement } = trip.finance
  const canEdit = trip.access !== 'viewer'
  const canRecord = trip.members.length > 0
  // Initial attributions describe money already included in the initial fund.
  const total = fund.contributions.reduce((value, entry) => entry.kind === 'additional' ? value + BigInt(entry.amount) : value, BigInt(fund.initialAmount))
  const setEditorFrom = (next: FinanceEditor, trigger: HTMLButtonElement) => { triggerRef.current = trigger; setEditor(next) }
  const close = () => {
    const trigger = triggerRef.current
    setEditor(undefined)
    requestAnimationFrame(() => (trigger?.isConnected ? trigger : headingRef.current)?.focus())
  }
  const expenseColumns = trip.sectionData.builtinColumns?.expense ?? []
  const matching = expenses.filter(expense => matchesSectionSearch([
    expense.title, expense.payerName, expense.notes, expense.date ?? '',
    ...Object.values(expense.values ?? {}),
  ], query))
  const metrics = [
    { name: c.totalFund, amount: total.toString(), icon: UsersRound },
    { name: c.spent, amount: settlement.expenseTotal, icon: Coins },
    { name: c.currentBalance, amount: settlement.fundBalance, icon: Coins, isNegative: BigInt(settlement.fundBalance) < 0n },
  ]

  return <section aria-labelledby="finance-heading" className="grid min-w-0 gap-5 rounded-2xl border border-border-subtle bg-card p-4 md:px-6 md:py-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1">
        <h2 id="finance-heading" ref={headingRef} tabIndex={-1} className="flex items-center gap-2 text-xl font-bold tracking-tight text-primary md:text-2xl"><Coins aria-hidden="true" className="size-5 shrink-0" />{c.heading}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{c.description}</p>
        {canEdit && !canRecord && <p className="mt-2 text-sm font-medium text-primary">{c.missingMembers}</p>}
      </div>
      {(canEdit || tab === 'settlement') && <div className="fixed inset-x-0 bottom-[calc(var(--workspace-dock-height)+env(safe-area-inset-bottom))] z-10 flex gap-2 border-t border-border bg-background px-4 py-2 md:static md:flex-col md:items-start md:border-0 md:bg-transparent md:p-0">
        {canEdit && tab === 'expenses' && <Button variant="outline" className="min-h-11 flex-1 text-xs font-semibold md:min-h-8 md:flex-none"
          onClick={() => setColumns({ revision: trip.revision })}><Columns3 aria-hidden="true" />{c.showTools}</Button>}
        {canEdit && <Button disabled={!canRecord} className="min-h-11 flex-1 font-bold md:min-h-8 md:flex-none" onClick={e =>
          setEditorFrom({ mode: tab === 'expenses' ? 'expense' : 'contribution', revision: trip.revision }, e.currentTarget)}>
          <Plus aria-hidden="true" />{tab === 'expenses' ? c.addExpense : c.addContribution}
        </Button>}
        {tab === 'settlement' && <Button variant="outline" className="min-h-11 flex-1 text-xs font-semibold md:min-h-8 md:flex-none"
          aria-expanded={showBalances} onClick={() => {
            setShowBalances(value => !value)
            if (!showBalances) requestAnimationFrame(() => { resultRef.current?.scrollIntoView({ block: 'nearest' }); resultRef.current?.focus({ preventScroll: true }) })
          }}>{c.settle}</Button>}
      </div>}
    </div>
    <section aria-labelledby="fund-heading" className="grid min-w-0 gap-3 rounded-xl border border-border bg-muted/70 p-4 md:border-0 md:bg-transparent md:p-0">
      <div className="flex flex-col items-start justify-between gap-3 md:flex-row">
        <div><h3 id="fund-heading" className="font-bold">{c.fund}</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">{fund.initialAmount === '0' ? c.fundNone : c.fundCurrent + ': ' + formatVnd(fund.initialAmount, locale)}</p>
        </div>
        {canEdit && <Button variant="outline" className="min-h-11 md:min-h-8" onClick={e => setEditorFrom({ mode: 'fund', amount: fund.initialAmount, revision: trip.revision }, e.currentTarget)}>
          <Plus aria-hidden="true" />{fund.initialAmount === '0' ? c.createFund : c.editFund}
        </Button>}
      </div>
      <dl className="grid min-w-0 gap-1 md:grid-cols-3 md:gap-3">{metrics.map(({ name, amount, icon: Icon, isNegative }) =>
        <div key={name} className={cn('grid min-w-0 grid-cols-[2rem_minmax(0,1fr)] items-center gap-2 rounded-lg px-3 py-2 md:border md:border-border/70', isNegative ? 'bg-red-50' : 'md:bg-muted/65')}>
          <span className="grid size-8 place-items-center rounded-full text-primary md:bg-secondary"><Icon aria-hidden="true" className="size-4" /></span>
          <div className="min-w-0"><dt className="text-xs text-muted-foreground">{name}</dt>
            <dd className={cn('text-lg font-bold tabular-nums wrap-anywhere md:text-base', isNegative ? 'text-red-700' : 'text-primary')}>{formatVnd(amount, locale)}</dd></div>
        </div>)}</dl>
    </section>
    <div role="group" aria-label={c.heading} className="grid min-w-0 grid-cols-2 gap-1 rounded-lg border border-border/60 bg-muted p-1">
      <Button variant="ghost" aria-pressed={tab === 'expenses'} className={cn('min-h-11 min-w-0 whitespace-normal font-bold md:min-h-9', tab === 'expenses' && 'bg-secondary text-primary')}
        onClick={() => setTab('expenses')}><Coins aria-hidden="true" />{c.expenses}</Button>
      <Button variant="ghost" aria-pressed={tab === 'settlement'} className={cn('min-h-11 min-w-0 whitespace-normal font-bold md:min-h-9', tab === 'settlement' && 'bg-secondary text-primary')}
        onClick={() => setTab('settlement')}><UsersRound aria-hidden="true" />{c.settlement}</Button>
    </div>
    {tab === 'expenses' ? <div className="grid min-w-0 gap-3">
      <div className="grid w-full max-w-sm gap-1.5"><Label htmlFor="expense-search">{c.search}</Label><Input id="expense-search" className="min-h-11" value={query} onChange={e => setQuery(e.target.value)} /></div>
      <ExpenseList trip={trip} expenses={matching} canEdit={canEdit} c={c} locale={locale}
        onEdit={(item, trigger) => setEditorFrom({ mode: 'expense', item, revision: trip.revision }, trigger)}
        onRemove={(item, trigger) => setEditorFrom({ mode: 'delete-expense', item, revision: trip.revision }, trigger)} />
    </div> : <div className="grid min-w-0 gap-4">
      <Contributions items={fund.contributions} c={c} locale={locale} renderActions={!canEdit ? undefined : {
        edit: (id, trigger) => { const item = fund.contributions.find(entry => entry.id === id); if (item) setEditorFrom({ mode: 'contribution', item, revision: trip.revision }, trigger) },
        remove: (id, trigger) => { const item = fund.contributions.find(entry => entry.id === id); if (item) setEditorFrom({ mode: 'delete-contribution', item, revision: trip.revision }, trigger) },
      }} />
      {showBalances && <div ref={resultRef} tabIndex={-1}><Settlement snapshot={settlement} c={c} locale={locale} /></div>}
    </div>}
    {editor && canEdit && <FinanceDialog editor={editor} trip={trip} close={close} updated={updated} />}
    {canEdit && columns && <ColumnsDialog editor={{ columns: expenseColumns, revision: columns.revision }}
      hint="expenseColumnsHint"
      close={() => setColumns(undefined)}
      save={async draft => updated(await tripApi.saveSectionColumns(trip.id, 'expense', draft))} />}
  </section>
}
