import { StrictMode, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { ItineraryPage } from '@/features/itinerary/itinerary-page'
import { HomePage } from '@/features/trips/home-page'
import { AuthCallback } from '@/features/session/auth-callback'
import { authReturn } from '@/features/session/auth-return'
import { SessionProvider } from '@/features/session/session-provider'
import { parseReadOnlyKey } from '@/features/sharing/share-link'
import { LanguageProvider } from '@/shared/lib/i18n'
import './global.css'

function pathTripId(path: string) {
  const match = /^\/trips\/([^/]+)\/?$/.exec(path)
  try { return match ? decodeURIComponent(match[1]) : null } catch { return null }
}

function observeHash(notify: () => void) {
  window.addEventListener('hashchange', notify)
  return () => window.removeEventListener('hashchange', notify)
}

function TripRoute({ id }: { id: string }) {
  const viewKey = useSyncExternalStore(observeHash, () => parseReadOnlyKey(window.location.hash))
  return <ItineraryPage id={id} viewKey={viewKey} />
}

const tripId = pathTripId(window.location.pathname)
const root = document.getElementById('root')
if (!root) throw new Error('TripPlan needs a page root')
createRoot(root).render(<StrictMode>
  <LanguageProvider>{authReturn(new URL(window.location.href)) ? <AuthCallback /> : <SessionProvider>
    {tripId ? <TripRoute id={tripId} /> : <HomePage />}
  </SessionProvider>}</LanguageProvider>
</StrictMode>)
