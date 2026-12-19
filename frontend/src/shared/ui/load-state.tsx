import { useLanguage } from '../lib/i18n'
import type { MessageKey } from '../lib/messages'
import { Button } from './button'

export function Loading() {
  const { t } = useLanguage()
  return <p role="status" className="py-4 text-sm text-muted-foreground">{t('loading')}</p>
}

export function ErrorState({ message, retry }: { message: MessageKey; retry?: () => void }) {
  const { t } = useLanguage()
  return <div className="grid justify-items-start gap-3">
    <p role="alert" className="text-sm font-medium text-destructive">{t(message)}</p>
    {retry && <Button variant="outline" onClick={retry}>{t('retry')}</Button>}
  </div>
}
