import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { sessionApi } from '@/shared/lib/api'
import { useResource, type LoadState } from '@/shared/lib/use-resource'

interface SessionContextValue {
  state: LoadState<{ signedIn: boolean }>
  pending: boolean
  failure: boolean
  retry: () => void
  signIn: () => Promise<void>
  signOut: () => Promise<void>
}

const SessionContext = createContext<SessionContextValue | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const { state, setState, retry } = useResource(sessionApi.get)
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState(false)
  const busy = useRef(false)

  useEffect(() => {
    // A history restoration after logout must not reuse the signed-in page snapshot.
    function refreshRestoredPage(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload()
    }
    window.addEventListener('pageshow', refreshRestoredPage)
    return () => window.removeEventListener('pageshow', refreshRestoredPage)
  }, [])

  async function changeSession(signedIn: boolean) {
    if (busy.current) return
    busy.current = true
    setPending(true)
    setFailure(false)
    try {
      const result = signedIn ? await sessionApi.signIn() : await sessionApi.signOut()
      if (result.signedIn !== signedIn) throw new Error('Unexpected session status')
      setState({ status: 'ready', data: result })
      if (!signedIn) window.location.replace('/')
    } catch {
      setFailure(true)
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  return <SessionContext value={{
    state, pending, failure, retry,
    signIn: () => changeSession(true),
    signOut: () => changeSession(false),
  }}>{children}</SessionContext>
}

export function useSession() {
  const context = useContext(SessionContext)
  if (!context) throw new Error('SessionProvider is required')
  return context
}
