import { useId, useState } from 'react'
import { BedDouble, CarFront, Coins, Plus, Star, Users } from 'lucide-react'
import { tripApi } from '@/shared/lib/api'
import type { Trip, WorkspaceSection } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { sectionLabel } from './navigation'
import { moveSection } from './sections'
import { WorkspaceDialog } from './workspace-dialog'

const presets = [
  ['members', Users], ['expenses', Coins], ['lodging', BedDouble],
  ['transport', CarFront], ['favorites', Star],
] as const

type SectionActionProps = {
  trip: Trip
  close: () => void
  save: (sections: WorkspaceSection[]) => Promise<void>
}

export function AddSectionDialog({ trip, close, save, updated, select }: SectionActionProps & {
  updated: (trip: Trip) => void; select: (id: string) => void
}) {
  const { t } = useLanguage()
  const [title, setTitle] = useState('')
  const nameId = useId()

  async function openPreset(id: string) {
    const section = trip.sections.find(item => item.id === id)
    if (!section) return
    if (!section.visible) {
      await save(trip.sections.map(item => item.id === id ? { ...item, visible: true } : item))
    }
    select(id)
  }

  async function create() {
    const result = await tripApi.saveCustomSection(trip.id, {
      title: title.trim(), columns: [], confirmRemovedIds: [], expectedRevision: trip.revision,
    })
    const existing = new Set(trip.sectionData.customSections.map(item => item.id))
    const created = result.sectionData.customSections.find(item => !existing.has(item.id))
    updated(result)
    if (created) select(created.id)
  }

  return <WorkspaceDialog title="addSection" description="sectionSettingsHint" hideDescription sectionLayout="add"
    close={close} submitLabel="addBlankSection" submitIcon={<Plus aria-hidden="true" />}
    save={create} saveAlternative={openPreset} disabled={!title.trim()}>
    <div className="grid gap-2">
      {presets.map(([id, Icon]) => <Button key={id} type="submit" name="dialog-alternative" value={id}
        formNoValidate variant="outline" className="h-14 justify-start gap-3 rounded-lg border-border/50 bg-card text-sm font-semibold text-muted-foreground shadow-none">
        <Icon aria-hidden="true" className="size-5 text-muted-foreground" />{t(id)}
      </Button>)}
    </div>
    <div className="grid gap-1.5">
      <Label className="text-xs font-semibold text-muted-foreground" htmlFor={nameId}>{t('blankSectionName')}<span aria-hidden="true" className="-ml-2 text-destructive">*</span></Label>
      <Input id={nameId} required maxLength={60} className="min-h-11" value={title}
        onChange={event => setTitle(event.target.value)}
        onKeyDown={event => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
          event.preventDefault()
          event.currentTarget.form?.requestSubmit()
        }} />
    </div>
  </WorkspaceDialog>
}

export function ReorderSectionsDialog({ trip, close, save }: SectionActionProps) {
  const { t } = useLanguage()
  const visible = trip.sections.filter(item => item.visible)
  const [from, setFrom] = useState(0)
  const [to, setTo] = useState(0)
  const sectionId = useId()
  const positionId = useId()
  const selectClass = 'min-h-11 w-full rounded-lg border border-input bg-card px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring'

  return <WorkspaceDialog title="reorderSections" description="sectionSettingsHint" hideDescription sectionLayout="reorder"
    close={close} submitLabel="saveSections" disabled={!visible.length}
    save={async () => {
      if (from === to) return
      const order = moveSection(visible, from, to).values()
      await save(trip.sections.map(item => item.visible ? order.next().value ?? item : item))
    }}>
    <div className="grid gap-1.5">
      <Label className="text-xs font-semibold text-muted-foreground" htmlFor={sectionId}>{t('orderSection')}</Label>
      <select id={sectionId} className={selectClass} value={visible[from]?.id ?? ''} onChange={event => {
        const index = visible.findIndex(item => item.id === event.target.value)
        if (index >= 0) { setFrom(index); setTo(index) }
      }}>
        {visible.map(item => <option key={item.id} value={item.id}>{sectionLabel(trip, item.id, t)}</option>)}
      </select>
    </div>
    <div className="grid gap-1.5">
      <Label className="text-xs font-semibold text-muted-foreground" htmlFor={positionId}>{t('sectionPosition')}</Label>
      <select id={positionId} className={selectClass} value={to} onChange={event => setTo(Number(event.target.value))}>
        {visible.map((item, index) => <option key={item.id} value={index}>{index + 1}</option>)}
      </select>
    </div>
  </WorkspaceDialog>
}
