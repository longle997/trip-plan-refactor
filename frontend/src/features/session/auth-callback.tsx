import { useEffect, useState, type FormEvent } from 'react'
import { useLanguage } from '@/shared/lib/i18n'
import { Button } from '@/shared/ui/button'
import { Brand } from '@/shared/ui/brand'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { LanguagePicker } from '@/shared/ui/language-picker'
import { authReturn } from './auth-return'
import { supabase } from './supabase'

const result = authReturn(new URL(window.location.href))
let exchange: Promise<boolean> | undefined
function acceptReturn() {
  if (!exchange) {
    // Remove short-lived authorization codes and provider error details from history.
    window.history.replaceState(null, '', window.location.pathname)
    exchange = result?.code && supabase
      ? supabase.auth.exchangeCodeForSession(result.code).then(({ data, error }) => Boolean(data.session && !error)).catch(() => false)
      : Promise.resolve(false)
  }
  return exchange
}

export function AuthCallback() {
  const { t } = useLanguage()
  const [state, setState] = useState<'waiting' | 'error' | 'verified' | 'recover' | 'passwordSet' | 'complete'>('waiting')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(false)

  useEffect(() => {
    let mounted = true
    void acceptReturn().then(ok => {
      if (mounted) setState(ok ? result?.recovery ? 'recover' : 'verified' : 'error')
    })
    return () => { mounted = false }
  }, [])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !supabase) return
    const password = String(new FormData(event.currentTarget).get('password') ?? '')
    setBusy(true)
    setFailure(false)
    try {
      if (state === 'recover') {
        const { error } = await supabase.auth.updateUser({ password })
        if (error) throw error
        setState('passwordSet')
      }
      const { error } = await supabase.auth.signOut({ scope: 'local' })
      if (error) throw error
      setState('complete')
    } catch {
      setFailure(true)
    } finally {
      setBusy(false)
    }
  }

  return <main className="mx-auto grid max-w-md gap-5 px-4 py-6">
    <header className="flex items-center justify-between"><Brand /><LanguagePicker /></header>
    <Card>
      <CardHeader><CardTitle>{t(result?.recovery ? 'authForgot' : 'authVerifyTitle')}</CardTitle></CardHeader>
      <CardContent className="grid gap-4">
        {state === 'waiting' && <p role="status">{t('loading')}</p>}
        {state === 'error' && <p role="alert">{t('authLinkExpired')}</p>}
        {state === 'verified' && <p role="status">{t('authVerified')}</p>}
        {state === 'complete' && <p role="status">{t('authPasswordChanged')}</p>}
        {(state === 'recover' || state === 'passwordSet') && <form onSubmit={save} className="grid gap-3">
          {state === 'recover' && <><Label htmlFor="new-password">{t('authNewPassword')}</Label>
            <Input id="new-password" name="password" type="password" autoComplete="new-password" required minLength={8} /></>}
          {failure && <p role="alert" className="text-destructive">{t('authRejected')}</p>}
          <Button disabled={busy} type="submit">{t(state === 'recover' ? 'authSavePassword' : 'signOut')}</Button>
        </form>}
        {['error', 'verified', 'complete'].includes(state) && <a href="/" className="underline">{t('backToTrips')}</a>}
      </CardContent>
    </Card>
  </main>
}
