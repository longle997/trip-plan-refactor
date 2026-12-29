import { useMemo, useState } from 'react'
import { AuthDialog } from '@/features/session/auth-dialog'
import { useSession } from '@/features/session/session-provider'
import { agentApi } from '@/shared/lib/api'
import { useLanguage } from '@/shared/lib/i18n'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card'
import { ErrorState, Loading } from '@/shared/ui/load-state'
import { AgentChrome } from './chrome'

function consentParams() {
  const query = new URLSearchParams(window.location.search)
  const clientId = query.get('client_id') || ''
  const redirectUri = query.get('redirect_uri') || ''
  const codeChallenge = query.get('code_challenge') || ''
  return {
    clientId,
    redirectUri,
    codeChallenge,
    state: query.get('state') || '',
    resource: query.get('resource'),
    scope: query.get('scope') || 'profile trips.read trips.write',
    valid: Boolean(clientId && redirectUri && codeChallenge.length >= 43),
  }
}

export function OauthConsentPage() {
  const { t } = useLanguage()
  const { state } = useSession()
  const params = useMemo(consentParams, [])
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(false)
  const signedIn = state.status === 'ready' && state.data.signedIn

  async function decide(approve: boolean) {
    if (busy || !params.valid) return
    setBusy(true)
    setFailure(false)
    try {
      const result = await agentApi.consent({
        clientId: params.clientId,
        redirectUri: params.redirectUri,
        codeChallenge: params.codeChallenge,
        state: params.state,
        resource: params.resource,
        scope: params.scope,
        approve,
      })
      window.location.replace(result.redirect)
    } catch {
      setFailure(true)
      setBusy(false)
    }
  }

  return <AgentChrome>
    <Card className="rounded-2xl border-border/70 shadow-xs">
      <CardHeader>
        <CardTitle className="font-serif text-2xl">{t('consentTitle')}</CardTitle>
        <CardDescription>{t('consentDescription')}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {!params.valid ? <ErrorState message="consentMissingParams" />
          : state.status === 'loading' ? <Loading />
            : state.status === 'error' ? <ErrorState message="requestError" />
              : !signedIn ? <div className="grid gap-3">
                <p className="text-sm text-muted-foreground">{t('consentNeedSignIn')}</p>
                <AuthDialog trigger={<Button className="min-h-11">{t('signIn')}</Button>} />
              </div>
                : <>
                  <ul className="grid gap-1.5 text-sm text-muted-foreground">
                    <li>{t('agentScopeProfile')}</li>
                    <li>{t('agentScopeRead')}</li>
                    <li>{t('agentScopeWrite')}</li>
                  </ul>
                  <p className="text-xs text-muted-foreground">{t('consentClient')}: {params.clientId}</p>
                  {failure && <p role="alert" className="text-sm font-medium text-destructive">{t('requestError')}</p>}
                  <div className="flex flex-wrap gap-3">
                    <Button className="min-h-11" disabled={busy} onClick={() => void decide(true)}>{t('consentApprove')}</Button>
                    <Button variant="outline" className="min-h-11" disabled={busy} onClick={() => void decide(false)}>{t('consentDeny')}</Button>
                  </div>
                </>}
      </CardContent>
    </Card>
  </AgentChrome>
}
