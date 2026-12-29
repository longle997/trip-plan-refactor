import { useState } from 'react'
import { Plus } from 'lucide-react'
import type { EntryKind, PhotoUpload, SectionEntry } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import { cn } from '@/shared/lib/utils'
import { Input } from '@/shared/ui/input'
import { NumberInput } from '@/shared/ui/number-input'
import { formatNumberInput } from '@/shared/lib/number-input'
import { Label } from '@/shared/ui/label'
import { PlacePicker } from '../itinerary/place-picker'
import { readPhoto } from '../attachments/photo-file'
import { PhotoPicker } from '../attachments/photo-picker'
import { WorkspaceDialog } from '../workspace/workspace-dialog'
import { applyEntryPin, persistLocationPin } from './entry-location'
import { addLabel, type Field } from './fields'

export function EntryEditor({ kind, row, fields, remove, close, save, prefillName, photoOnly, city = '' }: {
  kind: EntryKind; row?: SectionEntry; fields: Field[]; remove?: () => Promise<void>
  prefillName?: string; photoOnly?: boolean; city?: string; close: () => void
  save: (values: Record<string, string>, photos?: PhotoUpload[]) => Promise<void>
}) {
  const { t } = useLanguage()
  const [photos, setPhotos] = useState<File[]>([])
  const [invalidPhoto, setInvalidPhoto] = useState(false)
  const [values, setValues] = useState<Record<string, string>>(() => {
    const initial = row?.values ?? (kind === 'food' ? { eaten: 'no' } : prefillName ? { name: prefillName } : {})
    return Object.fromEntries(Object.entries(initial).map(([key, value]) => {
      const field = fields.find(item => item.key === key)
      return [key, field?.type === 'amount' ? formatNumberInput(value) : value]
    }))
  })
  const [pin, setPin] = useState<{ lat?: string; lng?: string }>({ lat: row?.values.lat, lng: row?.values.lng })
  const isPhotoForm = kind === 'lodging' || kind === 'food' || kind === 'check-in'
  const photoLabel = t(kind === 'lodging' ? 'hotelPhoto' : kind === 'food' ? 'menuPhoto' : 'placePhoto')
  const picker = <PhotoPicker label={photoLabel} photos={photos} invalid={invalidPhoto} multiple={isPhotoForm}
    onSelectFiles={(files, invalid) => { setPhotos(files); setInvalidPhoto(invalid) }} />
  const display = (label: Field['label']) => typeof label === 'string' ? t(label) : label.text
  const change = (key: string, value: string) => setValues(current => ({ ...current, [key]: value }))

  function renderField(field: Field) {
    const id = 'section-value-' + field.key
    const type = field.type === 'amount' || field.type === 'location' ? 'text' : field.type ?? 'text'
    const required = field.required || (kind === 'food' && (field.key === 'opens' || field.key === 'closes')
      && Boolean(values[field.key === 'opens' ? 'closes' : 'opens']))
    if (kind === 'food' && field.key === 'eaten') return <Label key={id} htmlFor={id} className="min-h-11 text-sm text-muted-foreground">
      <input type="checkbox" id={id} checked={values.eaten === 'yes'} className="size-4 accent-primary"
        onChange={event => change(field.key, event.currentTarget.checked ? 'yes' : 'no')} />
      {display(field.label)}
    </Label>
    const label = kind === 'lodging' && field.key === 'name' ? t('hotelFormName')
      : (kind === 'food' && field.key === 'price') || (kind === 'check-in' && field.key === 'fee') ? t('foodPrice') + ' (VND)' : display(field.label)
    if (field.type === 'location') {
      const keepPin = persistLocationPin(kind, field.key)
      return <div key={id} className="grid min-w-0 gap-1.5">
        <Label htmlFor={id} className={cn(isPhotoForm && 'gap-0.5 text-xs font-semibold text-muted-foreground')}>
          {label}
          {isPhotoForm && <span aria-hidden="true" className={required ? 'text-destructive' : 'font-normal'}>
            {required ? '*' : ' · ' + t('optionalField')}
          </span>}
        </Label>
        <PlacePicker name={field.key} defaultValue={values[field.key] ?? ''} city={city} required={required}
          persistPin={keepPin}
          defaultLat={keepPin && values.lat ? Number(values.lat) : null}
          defaultLng={keepPin && values.lng ? Number(values.lng) : null}
          onLabelChange={next => change(field.key, next)}
          onPinChange={keepPin ? next => setPin(next ?? {}) : undefined} />
      </div>
    }
    return <div key={id} className="grid min-w-0 gap-1.5">
      <Label htmlFor={id} className={cn(isPhotoForm && 'gap-0.5 text-xs font-semibold text-muted-foreground')}>
        {label}
        {isPhotoForm && <span aria-hidden="true" className={required ? 'text-destructive' : 'font-normal'}>
          {required ? '*' : ' · ' + t('optionalField')}
        </span>}
      </Label>
      {field.choices ? <select id={id} required={required} value={values[field.key] ?? ''}
        className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring"
        onChange={event => change(field.key, event.target.value)}>
        <option value="">—</option>
        {field.choices.map(choice => <option key={choice.value} value={choice.value}>{display(choice.label)}</option>)}
      </select> : field.type === 'amount'
        ? <NumberInput className="min-h-11 min-w-0" id={id} required={required} maxLength={21}
            value={values[field.key] ?? ''} onChange={next => change(field.key, next)} />
        : <Input className="min-h-11 min-w-0" id={id} required={required} type={type}
            maxLength={field.max ?? 120}
            min={field.key === 'returnDate' ? values.pickupDate : field.key === 'arrivalDate' ? values.date : undefined}
            value={values[field.key] ?? ''} onChange={event => change(field.key, event.target.value)} />}
    </div>
  }

  async function uploads() {
    if (!photos.length) return undefined
    return Promise.all(photos.map(file => readPhoto(file)))
  }

  if (remove) return <WorkspaceDialog title="sectionRemove" description="sectionRemoveHint"
    destructive submitLabel="sectionRemove" close={close} save={remove}>
    <p className="font-semibold break-words">{row?.values.name || t('sectionUntitled')}</p>
  </WorkspaceDialog>

  if (photoOnly && row) return <WorkspaceDialog title="addEntryPhoto" description="sectionEntryHint"
    hideDescription submitLabel="sectionSave" close={close} disabled={!photos.length || invalidPhoto}
    save={async () => { const files = await uploads(); if (files) await save(row.values, files) }}>
    <p className="text-sm font-semibold wrap-break-word">{row.values.name}</p>
    {picker}
  </WorkspaceDialog>

  const foodClose = kind === 'food' ? fields.find(field => field.key === 'closes') : undefined
  const addingPhotoEntry = !row && isPhotoForm
  return <WorkspaceDialog title={row ? 'sectionEdit' : kind === 'check-in' ? 'addCheckInTitle' : addLabel[kind]} description="sectionEntryHint"
    hideDescription={isPhotoForm} submitLabel={addingPhotoEntry ? (kind === 'lodging' ? 'addLodging' : 'sectionAdd') : 'sectionSave'}
    submitIcon={addingPhotoEntry ? <Plus aria-hidden="true" /> : undefined} close={close} disabled={invalidPhoto}
    save={async () => {
      const next = Object.fromEntries(fields.map(field => {
        const raw = (values[field.key] ?? '').trim()
        return [field.key, field.type === 'amount' ? raw.replaceAll(',', '') : raw]
      }))
      await save(applyEntryPin(next, kind, pin), await uploads())
    }}>
    {fields.map(field => {
      if (foodClose && field.key === 'closes') return null
      if (foodClose && field.key === 'opens') return <div key={field.key} className="grid gap-3">
        {picker}
        <div className="grid min-w-0 grid-cols-2 items-end gap-3">{renderField(field)}{renderField(foodClose)}</div>
      </div>
      return renderField(field)
    })}
    {(kind === 'lodging' || kind === 'check-in') && picker}
  </WorkspaceDialog>
}
