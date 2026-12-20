import { EntryAttachments } from '@/features/attachments/trip-attachments'
import { Banknote, Clock3, MapPin } from 'lucide-react'
import type { SectionEntry } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import { cn } from '@/shared/lib/utils'
import { RowActions, useRowPresentation, type EditRow } from './row-presentation'
import { sectionCopy } from './section-copy'

export function FavoriteCards({ rows, kind, editable, edit }: {
  rows: SectionEntry[]; kind: 'check-in' | 'food'; editable: boolean; edit: EditRow
}) {
  const { language, t } = useLanguage()
  const copy = sectionCopy[language]
  const { title, map, amount, clock } = useRowPresentation()
  const food = kind === 'food'
  return <ul aria-label={t(food ? 'foodTab' : 'checkInTab')}
    className="grid min-w-0 gap-3 md:grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))]">
    {rows.map(row => {
      const { location, price, fee, eaten, opens, closes } = row.values
      return <li key={row.id} className="grid min-w-0 content-start gap-3 rounded-xl border border-border-subtle bg-card p-3 md:max-w-72 md:p-4">
        <div className="flex min-w-0 items-start justify-between gap-2">
          {!food && <div className="flex size-9 items-center justify-center rounded-lg bg-secondary text-primary"><MapPin className="size-4" aria-hidden="true" /></div>}
          {food && <div className="grid min-w-0 justify-items-start gap-1.5">
            <h3 className="text-sm font-bold wrap-break-word text-primary">{title(row)}</h3>
            <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold',
              eaten === 'yes' ? 'bg-secondary text-primary' : 'bg-muted text-muted-foreground')}>
              {eaten === 'yes' ? copy.eaten : copy.uneaten}
            </span>
          </div>}
          {editable && <div className="ml-auto shrink-0">
            <div className="md:hidden"><RowActions row={row} edit={edit} disclosure /></div>
            <div className="hidden md:block"><RowActions row={row} edit={edit} /></div>
          </div>}
        </div>
        {!food && <h3 className="text-sm font-bold wrap-break-word text-primary">{title(row)}</h3>}
        {location && <p className="text-sm wrap-break-word text-muted-foreground">{location}</p>}
        {food ? <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {price && <span className="inline-flex items-center gap-1"><Banknote className="size-3.5" aria-hidden="true" />{amount(price)}</span>}
          {opens && closes && <span className="inline-flex items-center gap-1"><Clock3 className="size-3.5" aria-hidden="true" />{clock(opens)} – {clock(closes)}</span>}
        </div> : fee && <div className="flex items-center gap-1.5 rounded-md border border-border-subtle bg-muted px-2 py-2 text-sm font-semibold">
          <Banknote className="size-4" aria-hidden="true" />{amount(fee)}
        </div>}
        {food && <EntryAttachments targetId={row.id} title={title(row)} />}
        {location && <div className="border-t border-border-subtle pt-2">{map(location)}</div>}
      </li>
    })}
  </ul>
}
