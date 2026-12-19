import { createClient } from '@supabase/supabase-js'

const baseUrl = import.meta.env?.VITE_SUPABASE_URL
const publicKey = import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY

export const supabase = baseUrl && publicKey ? createClient(baseUrl, publicKey, {
  auth: { flowType: 'pkce', detectSessionInUrl: false },
}) : null

export async function authHeaders(headers: Headers) {
  if (!supabase) return
  const { data: { session }, error } = await supabase.auth.getSession()
  if (!error && session) headers.set('Authorization', 'Bearer ' + session.access_token)
}
