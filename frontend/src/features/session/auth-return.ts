export function authReturn(url: URL) {
  const recovery = url.pathname === '/auth/recovery'
  if (!recovery && url.pathname !== '/auth/verify') return null
  return { recovery, code: url.searchParams.has('error') ? null : url.searchParams.get('code') }
}
