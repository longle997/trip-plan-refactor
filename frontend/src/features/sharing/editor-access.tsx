import { useCallback, useRef, useState, type FormEvent } from 'react'
import { ApiError, tripApi } from '@/shared/lib/api'
import { useLanguage } from '@/shared/lib/i18n'
import { useResource } from '@/shared/lib/use-resource'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { ErrorState, Loading } from '@/shared/ui/load-state'

export function EditorAccess({ tripId }: { tripId: string }) {
  const { t } = useLanguage()
  const load = useCallback((signal: AbortSignal) => tripApi.listEditors(tripId, signal), [tripId])
  const { state, setState, retry } = useResource(load)
  const [email, setEmail] = useState('')
  const [confirm, setConfirm] = useState<string>()
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState<'editorSaved' | 'editorInvalid' | 'requestError'>()
  const busy = useRef(false)

  async function change(address: string, remove: boolean) {
    if (busy.current) return
    busy.current = true
    setPending(true)
    setMessage(undefined)
    try {
      const grants = await tripApi.changeEditor(tripId, address.trim(), remove)
      setState({ status: 'ready', data: grants })
      setConfirm(undefined)
      if (!remove) setEmail('')
      setMessage('editorSaved')
    } catch (error) {
      setMessage(error instanceof ApiError && error.status === 422 ? 'editorInvalid' : 'requestError')
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  function grant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void change(email, false)
  }

  return <section aria-labelledby="editor-access-heading" className="grid gap-3 border-t border-border pt-4">
    <h3 id="editor-access-heading" className="text-sm font-semibold">{t('editorAccess')}</h3>
    <p className="text-sm text-muted-foreground">{t('editorsDescription')}</p>
    {state.status === 'loading' && <Loading />}
    {state.status === 'error' && <ErrorState retry={retry} message="requestError" />}
    {state.status === 'ready' && <>
      {state.data.length ? <ul className="grid gap-2">{state.data.map(editor =>
        <li key={editor.email} className="grid gap-2 rounded-lg border border-border px-3 py-2 sm:grid-cols-[1fr_auto] sm:items-center">
          <div className="min-w-0">
            <p className="wrap-break-word text-sm font-medium" dir="ltr">{editor.email}</p>
            <p className="text-xs text-muted-foreground">{t(editor.status === 'active' ? 'editorActive' : 'editorPending')}</p>
          </div>
          {confirm === editor.email ? <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => setConfirm(undefined)}>{t('editorCancelRevoke')}</Button>
            <Button type="button" size="sm" variant="destructive" disabled={pending} onClick={() => void change(editor.email, true)}>{t('editorConfirmRevoke')}</Button>
          </div> : <Button type="button" size="sm" variant="outline" disabled={pending}
            onClick={() => setConfirm(editor.email)}>{t('editorRevoke')}</Button>}
        </li>)}</ul> : <p className="text-sm text-muted-foreground">{t('editorsEmpty')}</p>}
      <form className="grid gap-2" onSubmit={grant}>
        <Label htmlFor="editor-email">{t('editorEmail')}</Label>
        <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
          <Input id="editor-email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} />
          <Button type="submit" disabled={pending}>{t('editorGrant')}</Button>
        </div>
      </form>
    </>}
    {message && <p role={message === 'editorSaved' ? 'status' : 'alert'} className={message === 'editorSaved' ? 'text-sm' : 'text-sm text-destructive'}>
      {t(message)}
    </p>}
  </section>
}
