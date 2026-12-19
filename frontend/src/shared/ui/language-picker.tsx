import { useLanguage } from '../lib/i18n'

export function LanguagePicker() {
  const { language, setLanguage, t } = useLanguage()
  return <select aria-label={t('language')} value={language}
    onChange={event => setLanguage(event.target.value === 'vi' ? 'vi' : 'en')}
    className="min-h-10 rounded-md border border-input bg-card px-2.5 text-sm font-semibold text-card-foreground shadow-xs">
    <option value="en" lang="en">English</option>
    <option value="vi" lang="vi">Tiếng Việt</option>
  </select>
}
