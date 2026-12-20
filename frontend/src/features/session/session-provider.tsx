import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { sessionApi } from '@/shared/lib/api'
import { useResource, type LoadState } from '@/shared/lib/use-resource'
import { supabase } from './supabase'

interface SessionContextValue {
  state: LoadState<{ signedIn: boolean }>
  userId: string | null
  pending: boolean
  failure: boolean
  retry: () => void
  signOut: () => Promise<void>
}

const SessionContext = createContext<SessionContextValue | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const { state, setState, retry } = useResource(sessionApi.get)
  const [userId, setUserId] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState(false)
  const busy = useRef(false)
  const previousUser = useRef<string | null>(null)

  useEffect(() => {
    const subscription = supabase?.auth.onAuthStateChange((event, session) => {
      if (event === 'TOKEN_REFRESHED') return
      const next = session?.user.id ?? null
      const changed = previousUser.current !== next
      previousUser.current = next
      setUserId(next)
      if (changed || event === 'SIGNED_OUT') {
        setState(next ? { status: 'loading' } : { status: 'ready', data: { signedIn: false } })
        if (next) retry()
      }
    }).data.subscription
    function refreshRestoredPage(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload()
    }
    window.addEventListener('pageshow', refreshRestoredPage)
    return () => {
      subscription?.unsubscribe()
      window.removeEventListener('pageshow', refreshRestoredPage)
    }
  }, [retry, setState])

  const signOut = useCallback(async () => {
    if (!supabase || busy.current) return
    busy.current = true
    setPending(true)
    setFailure(false)
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' })
      if (error) throw error
      window.location.replace('/')
    } catch {
      setFailure(true)
      busy.current = false
      setPending(false)
    }
  }, [])

  return <SessionContext value={{ state, userId, pending, failure, retry, signOut }}>{children}</SessionContext>
}

export function useSession() {
  const context = useContext(SessionContext)
  if (!context) throw new Error('SessionProvider is required')
  return context
}
