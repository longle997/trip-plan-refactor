import { Mountain } from 'lucide-react'
import { useLanguage } from '../lib/i18n'

export function Brand() {
  const { t } = useLanguage()
  return <a href="/" aria-label={t('home')} className="inline-flex shrink-0 items-center gap-2.5 text-xl font-bold tracking-tight">
    <Mountain aria-hidden="true" className="size-6 stroke-gold" />
    TripPlan
  </a>
}
