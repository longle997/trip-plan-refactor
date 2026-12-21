import { useRef, useState, type FormEvent } from 'react'
import { useLanguage } from '@/shared/lib/i18n'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { supabase } from './supabase'

type Mode = 'signIn' | 'authSignUp' | 'authResend' | 'authForgot'
type Feedback = 'authEmailSent' | 'authVerificationNeeded' | 'authRejected' | 'authUnavailable'

export function AuthDialog({ trigger }: { trigger: React.ReactElement }) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<Mode>('signIn')
  const [email, setEmail] = useState('')
  const [feedback, setFeedback] = useState<Feedback>()
  const [busy, setBusy] = useState(false)
  const flow = useRef(0)
  const passwordRequired = mode === 'signIn' || mode === 'authSignUp'
  const redirect = (kind: 'verify' | 'recovery') => new URL('/auth/' + kind, window.location.origin).href

  function onOpenChange(value: boolean) {
    if (!value) {
      flow.current++
      setBusy(false)
      setMode('signIn')
      setFeedback(undefined)
    }
    setOpen(value)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    if (!supabase) { setFeedback('authUnavailable'); return }
    const form = new FormData(event.currentTarget)
    const address = email.trim()
    const password = String(form.get('password') ?? '')
    const id = ++flow.current
    setBusy(true)
    setFeedback(undefined)
    try {
      const auth = supabase.auth
      const result = mode === 'signIn' ? await auth.signInWithPassword({ email: address, password })
        : mode === 'authSignUp' ? await auth.signUp({ email: address, password, options: {
          emailRedirectTo: redirect('verify'), data: { display_name: String(form.get('name') ?? '').trim() },
        } })
        : mode === 'authResend' ? await auth.resend({ type: 'signup', email: address, options: { emailRedirectTo: redirect('verify') } })
        : await auth.resetPasswordForEmail(address, { redirectTo: redirect('recovery') })
      if (id !== flow.current) return
      if (result.error?.code === 'email_not_confirmed') setFeedback('authVerificationNeeded')
      else if (result.error?.status && result.error.status >= 500) setFeedback('authUnavailable')
      else if (result.error) setFeedback('authRejected')
      else if (mode === 'signIn') onOpenChange(false)
      else setFeedback('authEmailSent')
    } catch {
      if (id === flow.current) setFeedback('authUnavailable')
    } finally {
      if (id === flow.current) setBusy(false)
    }
  }

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogTrigger asChild>{trigger}</DialogTrigger>
    <DialogContent mobileSheet closeLabel={t('close')}
      overlayClassName="bg-[#20342b]/40 backdrop-blur-[3px] motion-reduce:animate-none"
      className="max-h-[min(92dvh,44rem)] gap-3 overflow-y-auto overscroll-contain rounded-2xl bg-card sm:max-w-[29rem]">
      <DialogHeader className="min-h-11 justify-center pr-14 text-left">
        <DialogTitle className="text-xl">{t(mode)}</DialogTitle>
        <DialogDescription className="sr-only">{t('authDescription')}</DialogDescription>
      </DialogHeader>
      <form className="grid gap-4" onSubmit={submit} aria-busy={busy}>
        {mode === 'authSignUp' && <div className="grid gap-2">
          <Label htmlFor="account-name">{t('authName')}</Label><Input id="account-name" name="name" autoComplete="name" maxLength={120} required />
        </div>}
        <div className="grid gap-2">
          <Label htmlFor="account-email">{t('authEmail')}</Label>
          <Input id="account-email" value={email} onChange={event => setEmail(event.target.value)} type="email" autoComplete="email" required />
        </div>
        {passwordRequired && <div className="grid gap-2">
          <Label htmlFor="account-password">{t('authPassword')}</Label>
          <Input key={mode} id="account-password" name="password" type="password" required
            minLength={mode === 'authSignUp' ? 8 : undefined} autoComplete={mode === 'authSignUp' ? 'new-password' : 'current-password'} />
        </div>}
        <div className="flex flex-wrap gap-x-4 border-t border-border pt-1 text-sm">
          {(['signIn', 'authSignUp', 'authForgot', 'authResend'] as const).filter(item => item !== mode).map(item =>
            <button key={item} type="button" disabled={busy}
              onClick={() => { setMode(item); setFeedback(undefined) }}
              className="min-h-11 rounded-sm text-left font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50">{t(item)}</button>)}
        </div>
        {feedback && <p role={feedback === 'authEmailSent' ? 'status' : 'alert'}
          className={feedback === 'authEmailSent' ? 'text-sm text-muted-foreground' : 'rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive'}>{t(feedback)}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <DialogClose asChild><Button type="button" variant="outline" className="min-h-11">{t('cancel')}</Button></DialogClose>
          <Button type="submit" disabled={busy} className="min-h-11">{t(passwordRequired ? mode : 'authSendEmail')}</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
}
