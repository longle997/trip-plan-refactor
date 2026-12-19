import { LogIn, LogOut } from 'lucide-react'
import { useLanguage } from '@/shared/lib/i18n'
import { Button } from '@/shared/ui/button'
import { useSession } from './session-provider'

export function SessionButton({ allowSignIn = true }: { allowSignIn?: boolean }) {
  const { t } = useLanguage()
  const { state, pending, failure, retry, signIn, signOut } = useSession()
  if (state.status === 'loading') return null
  if (state.status === 'error') return <Button variant="outline" size="sm" onClick={retry}>{t('retry')}</Button>
  const signedIn = state.data.signedIn
  if (!signedIn && !allowSignIn) return null
  return <div className="relative">
    <Button variant="outline" size="sm" disabled={pending} aria-busy={pending}
      className="min-h-10 border-border-subtle bg-card px-2.5 sm:px-3"
      onClick={() => void (signedIn ? signOut() : signIn())}>
      {signedIn ? <LogOut className="hidden sm:block" /> : <LogIn className="hidden sm:block" />}
      {t(signedIn ? 'signOut' : 'signIn')}
    </Button>
    {failure && <p role="alert" className="absolute top-full right-0 z-20 mt-2 w-max max-w-48 rounded-md border border-border bg-card p-2 text-xs text-destructive shadow">
      {t('requestError')}
    </p>}
  </div>
}
