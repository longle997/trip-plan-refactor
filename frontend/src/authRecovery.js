// Register before React mounts so Supabase's one-shot recovery event cannot
// be lost while the client initializes the callback session.
export function createRecoveryWatcher(client) {
  let pending = false
  let listener = null
  client?.auth.onAuthStateChange((event, session) => {
    if (event !== 'PASSWORD_RECOVERY' || !session?.user) return
    if (listener) listener()
    else pending = true
  })
  return {
    listen(callback) {
      listener = callback
      if (pending) { pending = false; callback() }
      return () => { if (listener === callback) listener = null }
    },
  }
}
