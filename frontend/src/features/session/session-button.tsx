import { LogIn, LogOut } from 'lucide-react'
import { useLanguage } from '@/shared/lib/i18n'
import { Button } from '@/shared/ui/button'
import { AuthDialog } from './auth-dialog'
import { useSession } from './session-provider'

const style = 'min-h-11 border-border-subtle bg-card px-2.5 sm:px-3'

export function SessionButton({ allowSignIn = true }: { allowSignIn?: boolean }) {
  const { t } = useLanguage()
  const { state, pending, failure, retry, signOut } = useSession()
  if (state.status === 'loading') return null
  if (state.status === 'error') return <Button variant="outline" size="sm" onClick={retry}>{t('retry')}</Button>
  if (!state.data.signedIn) return !allowSignIn || pending ? null : <AuthDialog trigger={
    <Button variant="outline" size="sm" className={style}><LogIn className="hidden sm:block" />{t('signIn')}</Button>
  } />
  return <div className="relative">
    <Button variant="outline" size="sm" disabled={pending} aria-busy={pending} className={style} onClick={() => void signOut()}>
      <LogOut className="hidden sm:block" />{t('signOut')}
    </Button>
    {failure && <p role="alert" className="absolute top-full right-0 z-20 mt-2 w-max max-w-48 rounded-md border border-border bg-card p-2 text-xs text-destructive shadow">
      {t('requestError')}
    </p>}
  </div>
}
