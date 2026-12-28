import test from 'node:test'
import assert from 'node:assert/strict'
import { asPin, dayRouteChips, placeShortName } from '../src/features/itinerary/pins.ts'

test('two pins produce one maps route chip', () => {
  const a = asPin(11.94, 108.44, 'Chợ Đà Lạt')!
  const b = asPin(11.95, 108.45, 'Hồ Xuân Hương')!
  const chips = dayRouteChips([a, b])
  assert.equal(chips.length, 1)
  assert.equal(chips[0].key, 'route')
  assert.match(chips[0].href, /maps\/dir\/\?api=1/)
  assert.equal(chips[0].stops.length, 2)
})

test('many pins split into outbound and return chips', () => {
  const pins = Array.from({ length: 12 }, (_, index) => asPin(11.9 + index * 0.01, 108.44, `Stop ${index + 1}`)!)
  const chips = dayRouteChips(pins)
  assert.equal(chips.map(chip => chip.key).join(','), 'out,back')
  assert.ok(chips[0].stops.length >= 2)
  assert.ok(chips[1].stops.length >= 2)
})

test('place short names keep the first comma part', () => {
  assert.equal(placeShortName({ name: 'Chợ Đà Lạt, Phường 1, Đà Lạt' }), 'Chợ Đà Lạt')
})
