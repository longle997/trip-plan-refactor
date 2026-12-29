import { StrictMode, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { DraftReviewPage } from '@/features/agent/draft-review'
import { OauthConsentPage } from '@/features/agent/oauth-consent'
import { ItineraryPage } from '@/features/itinerary/itinerary-page'
import { HomePage } from '@/features/trips/home-page'
import { AuthCallback } from '@/features/session/auth-callback'
import { authReturn } from '@/features/session/auth-return'
import { SessionProvider } from '@/features/session/session-provider'
import { parseReadOnlyKey } from '@/features/sharing/share-link'
import { LanguageProvider } from '@/shared/lib/i18n'
import { appRoute } from './routes'
import './global.css'

function observeHash(notify: () => void) {
  window.addEventListener('hashchange', notify)
  return () => window.removeEventListener('hashchange', notify)
}

function TripRoute({ id }: { id: string }) {
  const viewKey = useSyncExternalStore(observeHash, () => parseReadOnlyKey(window.location.hash))
  return <ItineraryPage id={id} viewKey={viewKey} />
}

const route = appRoute(window.location.pathname)
const root = document.getElementById('root')
if (!root) throw new Error('TripPlan needs a page root')
createRoot(root).render(<StrictMode>
  <LanguageProvider>{authReturn(new URL(window.location.href)) ? <AuthCallback /> : <SessionProvider>
    {route.kind === 'trip' ? <TripRoute id={route.id} />
      : route.kind === 'draft' ? <DraftReviewPage id={route.id} />
        : route.kind === 'consent' ? <OauthConsentPage />
          : <HomePage />}
  </SessionProvider>}</LanguageProvider>
</StrictMode>)
