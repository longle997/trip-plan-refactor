import { Mountain } from 'lucide-react'
import { cn } from '../lib/utils'
import { useLanguage } from '../lib/i18n'

export function Brand({ workspace = false, compact = false }: { workspace?: boolean; compact?: boolean }) {
  const { t } = useLanguage()
  return <a href="/" aria-label={t('home')} className={cn('inline-flex shrink-0 items-center gap-2.5 text-xl font-bold tracking-tight',
      workspace && 'text-[21px] font-extrabold', compact && 'gap-2 text-base tracking-normal')}>
    {workspace || compact ? <svg aria-hidden="true" className={compact ? "size-5" : "size-7 text-gold"} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="m2 19 7-8 3 3 4-6 6 7M9 11l2-2 3 3" />
    </svg> : <Mountain aria-hidden="true" className="size-6 stroke-gold" />}
    TripPlan
  </a>
}
