import { useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUp, Plus } from 'lucide-react'
import { ApiError } from '@/shared/lib/api'
import type { ColumnKind, ItineraryColumn, ItineraryColumnsEdit } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import type { MessageKey } from '@/shared/lib/messages'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { Textarea } from '@/shared/ui/textarea'

export type ColumnsEditor = {
  columns: ItineraryColumn[]
  revision: number
  focusColumn?: string
}

const kinds: ColumnKind[] = ['text', 'time', 'select', 'location']
const kindLabel = {
  text: 'columnText', time: 'time', select: 'columnChoice', location: 'location',
} as const

type Draft = Omit<ItineraryColumn, 'options'> & { choices: string }

export function ColumnsDialog({ editor, close, save, hint = 'columnsHint' }: {
  editor: ColumnsEditor
  close: () => void
  save: (value: ItineraryColumnsEdit) => Promise<void>
  hint?: MessageKey
}) {
  const { t } = useLanguage()
  const [draft, setDraft] = useState<Draft[]>(() => editor.columns.map(({ options, ...column }) =>
    ({ ...column, choices: options.join('\n') })))
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState<MessageKey>()
  const [pending, setPending] = useState(false)
  const [focusColumn, setFocusColumn] = useState(editor.focusColumn)
  const originalIds = new Set(editor.columns.map(item => item.id))
  const remainingIds = new Set(draft.map(item => item.id))
  const removed = editor.columns.filter(item => !remainingIds.has(item.id))
  const stale = error === 'staleActivity'

  function update(id: string, changes: Partial<Draft>) {
    setDraft(current => current.map(column => column.id === id ? { ...column, ...changes } : column))
  }

  function move(index: number, delta: number) {
    setDraft(current => {
      const reordered = current.slice()
      ;[reordered[index], reordered[index + delta]] = [reordered[index + delta], reordered[index]]
      return reordered
    })
  }

  function add() {
    const id = crypto.randomUUID()
    setDraft(current => [...current, { id, label: '', kind: 'text', choices: '' }])
    setFocusColumn(id)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || stale) return
    const columns = draft.map(({ choices, ...item }) => ({
      ...item, label: item.label.trim(),
      options: item.kind === 'select' ? choices.split('\n').map(value => value.trim()).filter(Boolean) : [],
    }))
    if (columns.some(c => !c.label || c.label.length > 80 || (c.kind === 'select' && !c.options.length)) ||
        new Set(columns.map(c => c.label.toLowerCase())).size !== columns.length) return setError('invalidColumns')
    if (removed.length && !confirm) {
      setConfirm(true)
      return
    }
    setPending(true)
    setError(undefined)
    try {
      await save({ columns, confirmRemovedIds: removed.map(c => c.id), expectedRevision: editor.revision })
      close()
    } catch (error) {
      setError(error instanceof ApiError && error.status === 409 ? 'staleActivity'
        : error instanceof ApiError && error.status === 422 ? 'invalidColumns' : 'saveError')
      setPending(false)
      setConfirm(false)
    }
  }

  return <Dialog open onOpenChange={open => { if (!open && !pending) close() }}>
    <DialogContent mobileSheet overlayClassName="bg-foreground/35 backdrop-blur-[2px]"
      className="max-h-[94dvh] overflow-y-auto overscroll-contain bg-card sm:max-w-[460px]" showCloseButton={!pending}
      closeLabel={t('close')} onEscapeKeyDown={event => { if (pending) event.preventDefault() }}
      onPointerDownOutside={event => { if (pending) event.preventDefault() }}>
      <DialogHeader className="pr-11 text-left">
        <DialogTitle className="font-serif text-2xl font-normal">{t('manageColumns')}</DialogTitle>
        <DialogDescription>{t(hint)}</DialogDescription>
      </DialogHeader>
      <form className="grid gap-4" onSubmit={submit}>
        <fieldset disabled={pending || stale || confirm} className="grid min-w-0 gap-3">
          {draft.map((column, index) => <div key={column.id} className="grid gap-2 rounded-lg border border-border p-3">
            <Label htmlFor={column.id + '-label'}>{t('columnName')} {index + 1}</Label>
            <Input id={column.id + '-label'} required maxLength={80} value={column.label}
              ref={node => { if (node && column.id === focusColumn && node !== document.activeElement) node.focus() }}
              onFocus={() => setFocusColumn(undefined)}
              onChange={event => update(column.id, { label: event.target.value })} />
            <Label htmlFor={column.id + '-kind'}>{t('columnType')} {index + 1}</Label>
            <select id={column.id + '-kind'} className="h-11 rounded-md border border-input bg-background px-3 text-sm"
              value={column.kind} disabled={originalIds.has(column.id)}
              onChange={event => {
                const kind = kinds.find(kind => kind === event.target.value)
                if (kind) update(column.id, { kind })
              }}>
              {kinds.map(kind => <option key={kind} value={kind}>{t(kindLabel[kind])}</option>)}
            </select>
            {column.kind === 'select' && <>
              <Label htmlFor={column.id + '-choices'}>{t('columnOptions')}</Label>
              <Textarea id={column.id + '-choices'} required maxLength={1944} value={column.choices}
                onChange={event => update(column.id, { choices: event.target.value })} />
            </>}
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="icon" variant="outline" className="size-11"
                aria-label={t('moveColumnUp') + ' ' + (index + 1)} disabled={index === 0}
                onClick={() => move(index, -1)}><ArrowUp aria-hidden="true" /></Button>
              <Button type="button" size="icon" variant="outline" className="size-11"
                aria-label={t('moveColumnDown') + ' ' + (index + 1)} disabled={index === draft.length - 1}
                onClick={() => move(index, 1)}><ArrowDown aria-hidden="true" /></Button>
              <Button type="button" variant="outline" className="min-h-11"
                onClick={() => setDraft(current => current.filter(item => item.id !== column.id))}>{t('removeColumn')}</Button>
            </div>
          </div>)}
          <Button type="button" variant="outline" className="min-h-11 w-fit" disabled={draft.length >= 12} onClick={add}>
            <Plus aria-hidden="true" />{t('addColumn')}
          </Button>
        </fieldset>
        {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
        {confirm && <div role="status" className="grid gap-1 text-sm text-destructive">
          <p>{t('removeColumnWarning')}</p>
          <ul className="list-disc pl-5">{removed.map(column => <li key={column.id}>{column.label}</li>)}</ul>
        </div>}
        <DialogFooter className="flex-row flex-wrap justify-end [&>button]:min-h-11">
          <DialogClose asChild><Button type="button" variant="outline" disabled={pending}>{t('cancel')}</Button></DialogClose>
          <Button type="submit" variant={confirm ? 'destructive' : 'default'} disabled={pending || stale}>
            {t(pending ? 'saving' : confirm ? 'confirmDelete' : 'saveColumns')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}
