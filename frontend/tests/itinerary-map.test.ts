import assert from 'node:assert/strict'
import test from 'node:test'
import { itineraryMapLink } from '../src/features/itinerary/itinerary-map.ts'

test('travel locations either preserve a recognized HTTPS Maps link or use a place search', () => {
  const map = 'https://www.google.com/maps/place/%C4%90%C3%A0+L%E1%BA%A1t'
  const short = 'https://maps.app.goo.gl/Abcd1234'
  assert.equal(itineraryMapLink(map), map)
  assert.equal(itineraryMapLink(short), short)
  const result = new URL(itineraryMapLink(' Cầu Đất & cà phê ')!)
  assert.equal(result.origin, 'https://www.google.com')
  assert.equal(result.pathname, '/maps/search/')
  assert.equal(result.searchParams.get('query'), 'Cầu Đất & cà phê')
})

test('missing places and non-Maps URLs do not generate a clickable link', () => {
  for (const value of ['', '  ', 'https://example.test/maps/place/test', 'http://www.google.com/maps/place/test',
    'https://www.google.com/url?q=https://example.test', 'https://user@www.google.com/maps/place/test',
    'javascript:alert(1)', '//example.test']) assert.equal(itineraryMapLink(value), null, value)
})
