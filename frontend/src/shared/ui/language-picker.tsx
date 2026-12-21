import { cn } from '../lib/utils'
import { useLanguage } from '../lib/i18n'

export function LanguagePicker({ compact = false }: { compact?: boolean }) {
  const { language, setLanguage, t } = useLanguage()
  return <select aria-label={t('language')} value={language}
    onChange={event => setLanguage(event.target.value === 'vi' ? 'vi' : 'en')}
    className={cn("min-h-10 rounded-md border border-input bg-card px-2.5 text-sm font-semibold text-card-foreground shadow-xs", compact && "min-h-11 rounded-full px-1.5 text-xs")}>
    <option value="en" lang="en">{compact ? 'EN' : 'English'}</option>
    <option value="vi" lang="vi">{compact ? 'VI' : 'Tiếng Việt'}</option>
  </select>
}
