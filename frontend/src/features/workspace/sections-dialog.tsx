import { useState } from 'react'
import { ArrowDown, ArrowUp, Plus } from 'lucide-react'
import type { Trip, WorkspaceSection } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import { Button } from '@/shared/ui/button'
import { sectionLabel } from './navigation'
import { moveSection } from './sections'
import { WorkspaceDialog } from './workspace-dialog'

export function SectionsDialog({ initial, close, save, trip, create, reorder }: {
  trip: Trip; create: () => void; reorder: () => void; initial: WorkspaceSection[]; close: () => void; save: (sections: WorkspaceSection[]) => Promise<void>
}) {
  const { t } = useLanguage()
  const [sections, setSections] = useState(initial)
  const noneVisible = !sections.some(section => section.visible)
  return <WorkspaceDialog title="manageSections" description="sectionSettingsHint" close={close} disabled={noneVisible} save={() => save(sections)}>
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" className="min-h-11" onClick={create}><Plus aria-hidden="true" />{t('addSection')}</Button>
      <Button type="button" variant="outline" className="min-h-11" onClick={reorder}>{t('reorderSections')}</Button>
    </div>
    {sections.map((section, index) => <div key={section.id} className="flex flex-wrap items-center gap-2 rounded-lg border p-2">
      <span className="mr-auto font-semibold">{sectionLabel(trip, section.id, t)}</span>
      <label className="inline-flex min-h-11 items-center gap-2 px-1 text-sm">
        <input className="size-4 accent-primary" type="checkbox" checked={section.visible} aria-label={t('sectionVisible') + ': ' + sectionLabel(trip, section.id, t)}
          onChange={event => {
            const visible = event.target.checked
            setSections(current => current.map(item => item.id === section.id ? { ...item, visible } : item))
          }} />{t('sectionVisible')}
      </label>
      <Button className="size-11" variant="outline" type="button" disabled={index === 0}
        aria-label={t('moveSectionUp') + ': ' + sectionLabel(trip, section.id, t)} onClick={() => setSections(current => moveSection(current, index, index - 1))}><ArrowUp aria-hidden="true" /></Button>
      <Button className="size-11" variant="outline" type="button" disabled={index === sections.length - 1}
        aria-label={t('moveSectionDown') + ': ' + sectionLabel(trip, section.id, t)} onClick={() => setSections(current => moveSection(current, index, index + 1))}><ArrowDown aria-hidden="true" /></Button>
    </div>)}
    {noneVisible && <p role="alert" className="text-sm text-destructive">{t('keepSectionVisible')}</p>}
  </WorkspaceDialog>
}
