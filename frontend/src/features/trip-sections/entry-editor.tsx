import { useState } from 'react'
import type { EntryKind, SectionEntry } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { WorkspaceDialog } from '../workspace/workspace-dialog'
import { addLabel, type Field } from './fields'

export function EntryEditor({ kind, row, fields, remove, close, save, prefillName }: {
  kind: EntryKind; row?: SectionEntry; fields: Field[]; remove?: () => Promise<void>
  prefillName?: string; close: () => void; save: (values: Record<string, string>) => Promise<void>
}) {
  const { t } = useLanguage()
  const [values, setValues] = useState<Record<string, string>>(
    () => row?.values ?? (kind === 'food' ? { eaten: 'no' } : prefillName ? { name: prefillName } : {}),
  )
  const display = (label: Field['label']) => typeof label === 'string' ? t(label) : label.text
  if (remove) return <WorkspaceDialog title="sectionRemove" description="sectionRemoveHint"
    destructive submitLabel="sectionRemove" close={close} save={remove}>
    <p className="font-semibold break-words">{row?.values.name || t('sectionUntitled')}</p>
  </WorkspaceDialog>
  return <WorkspaceDialog title={row ? 'sectionEdit' : addLabel[kind]} description="sectionEntryHint"
    submitLabel="sectionSave" close={close} save={() => save(Object.fromEntries(
      fields.map(field => [field.key, (values[field.key] ?? '').trim()]),
    ))}>
    {fields.map(field => {
      const id = 'section-value-' + field.key
      const change = (value: string) => setValues(current => ({ ...current, [field.key]: value }))
      const type = field.type === 'amount' || field.type === 'location' ? 'text' : field.type ?? 'text'
      const required = field.required || (kind === 'food' && (field.key === 'opens' || field.key === 'closes')
        && Boolean(values[field.key === 'opens' ? 'closes' : 'opens']))
      return <div key={id} className="grid gap-2">
        <Label htmlFor={id}>{display(field.label)}</Label>
        {field.choices ? <select id={id} required={required} value={values[field.key] ?? ''}
          className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring"
          onChange={event => change(event.target.value)}>
          <option value="">—</option>
          {field.choices.map(choice => <option key={choice.value} value={choice.value}>{display(choice.label)}</option>)}
        </select> : <Input className="min-h-11" id={id} required={required} type={type}
          inputMode={field.type === 'amount' ? 'numeric' : undefined}
          pattern={field.type === 'amount' ? '[0-9]+' : undefined}
          maxLength={field.type === 'amount' ? 16 : field.max ?? 120}
          min={field.key === 'returnDate' ? values.pickupDate : field.key === 'arrivalDate' ? values.date : undefined}
          value={values[field.key] ?? ''} onChange={event => change(event.target.value)} />}
      </div>
    })}
  </WorkspaceDialog>
}
