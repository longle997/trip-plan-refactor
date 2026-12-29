import { useCallback, useState } from 'react'
import { AuthDialog } from '@/features/session/auth-dialog'
import { useSession } from '@/features/session/session-provider'
import { agentApi, type AgentDraftView } from '@/shared/lib/api'
import { useLanguage } from '@/shared/lib/i18n'
import { useResource } from '@/shared/lib/use-resource'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card'
import { ErrorState, Loading } from '@/shared/ui/load-state'
import { AgentChrome } from './chrome'

export function DraftReviewPage({ id }: { id: string }) {
  const { t } = useLanguage()
  const { state: session } = useSession()
  const signedIn = session.status === 'ready' && session.data.signedIn
  const load = useCallback((signal: AbortSignal) => {
    if (!signedIn) return Promise.reject(new Error('auth'))
    return agentApi.getDraft(id, signal)
  }, [id, signedIn])
  const { state, setState, retry } = useResource<AgentDraftView>(load)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(false)

  async function decide(approve: boolean) {
    if (busy) return
    setBusy(true)
    setFailure(false)
    try {
      const next = await agentApi.decideDraft(id, approve)
      setState({ status: 'ready', data: next })
    } catch {
      setFailure(true)
    } finally {
      setBusy(false)
    }
  }

  const canDecide = state.status === 'ready' && (state.data.state === 'awaiting_approval' || state.data.state === 'approved')

  return <AgentChrome>
    <Card className="rounded-2xl border-border/70 shadow-xs">
      <CardHeader>
        <CardTitle className="font-serif text-2xl">{t('draftReviewTitle')}</CardTitle>
        <CardDescription>{t('draftReviewDescription')}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {session.status === 'loading' ? <Loading />
          : session.status === 'error' ? <ErrorState message="requestError" retry={retry} />
            : !signedIn ? <div className="grid gap-3">
              <p className="text-sm text-muted-foreground">{t('draftNeedSignIn')}</p>
              <AuthDialog trigger={<Button className="min-h-11">{t('signIn')}</Button>} />
            </div>
              : state.status === 'loading' ? <Loading />
                : state.status === 'error' ? <ErrorState message={state.missing ? 'notFound' : 'requestError'} retry={retry} />
                  : <>
                    <p className="text-sm font-semibold">{state.data.itinerary.title}</p>
                    <p className="text-xs text-muted-foreground">{t('draftState')}: {t(draftStateKey(state.data.state))}</p>
                    <ol className="grid gap-3">
                      {state.data.itinerary.days.map((day, index) => (
                        <li key={index} className="rounded-xl border border-border/70 p-3">
                          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                            {day.date || t('noDate')}
                          </p>
                          <ul className="mt-2 grid gap-1.5 text-sm">
                            {day.activities.length === 0
                              ? <li className="text-muted-foreground">{t('noActivities')}</li>
                              : day.activities.map((activity, activityIndex) => (
                                <li key={activityIndex}>
                                  <span className="font-medium">{activity.time || t('noTime')}</span>
                                  {' · '}
                                  {activity.title}
                                  {activity.location ? ` — ${activity.location}` : ''}
                                </li>
                              ))}
                          </ul>
                        </li>
                      ))}
                    </ol>
                    {failure && <p role="alert" className="text-sm font-medium text-destructive">{t('saveError')}</p>}
                    {canDecide && <div className="flex flex-wrap gap-3">
                      <Button className="min-h-11" disabled={busy} onClick={() => void decide(true)}>{t('draftApprove')}</Button>
                      <Button variant="outline" className="min-h-11" disabled={busy} onClick={() => void decide(false)}>{t('draftReject')}</Button>
                    </div>}
                    {state.data.state === 'consumed' && <p className="text-sm text-muted-foreground">{t('draftConsumed')}</p>}
                    {state.data.state === 'cancelled' && <p className="text-sm text-muted-foreground">{t('draftCancelled')}</p>}
                    <Button asChild variant="link" className="justify-start px-0"><a href="/">{t('backToTrips')}</a></Button>
                  </>}
      </CardContent>
    </Card>
  </AgentChrome>
}

function draftStateKey(state: string) {
  if (state === 'approved') return 'draftApproved' as const
  if (state === 'cancelled') return 'draftCancelled' as const
  if (state === 'expired') return 'draftExpired' as const
  if (state === 'consumed') return 'draftConsumed' as const
  return 'draftAwaiting' as const
}
