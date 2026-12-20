import assert from 'node:assert/strict'
import { test } from 'node:test'
import { matchesSectionSearch } from '../src/features/trip-sections/search.ts'

test('favorites search matches words without requiring Vietnamese accents', () => {
  assert.equal(matchesSectionSearch(['Đà Lạt', 'Vườn hoa'], 'da lat'), true)
  assert.equal(matchesSectionSearch(['Đà Lạt', 'Vườn hoa'], 'vuon hoa'), true)
  assert.equal(matchesSectionSearch(['Đà Lạt', 'Vườn hoa'], 'chợ đêm'), false)
  assert.equal(matchesSectionSearch(['Đà Lạt'], ' '), true)
})
