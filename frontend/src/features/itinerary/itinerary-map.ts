const googleSites = new Set(['google.com', 'www.google.com', 'google.com.vn', 'www.google.com.vn'])

// Do not turn arbitrary URLs into navigation or submit them as search text.
export function itineraryMapLink(location: string): string | null {
  const value = location.trim()
  if (!value) return null
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(value)) {
    let url: URL
    try { url = new URL(value) } catch { return null }
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
    const mapsPath = url.pathname === '/maps' || url.pathname.startsWith('/maps/')
    if ((googleSites.has(url.hostname) && mapsPath) ||
        (url.hostname === 'maps.app.goo.gl' && /^\/[a-z0-9]+\/?$/i.test(url.pathname)) ||
        (url.hostname === 'goo.gl' && /^\/maps\/[a-z0-9]+\/?$/i.test(url.pathname))) return url.href
    return null
  }
  const url = new URL('https://www.google.com/maps/search/')
  url.search = new URLSearchParams({ api: '1', query: value }).toString()
  return url.href
}
