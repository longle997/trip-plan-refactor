import assert from 'node:assert/strict'
import { test } from 'node:test'
import { moveSection, resolveSection } from '../src/features/workspace/sections.ts'
import type { WorkspaceSection } from '../src/shared/lib/contracts.ts'

const sections: WorkspaceSection[] = [
  { id: 'members', visible: true },
  { id: 'itinerary', visible: false },
]
test('hidden routes fall back to the first visible saved section', () => {
  assert.equal(resolveSection('#itinerary', sections), 'members')
  assert.equal(resolveSection('#members', sections), 'members')
  assert.equal(resolveSection('#unknown', sections), 'members')
  const both: WorkspaceSection[] = [{ id: 'members', visible: true }, { id: 'itinerary', visible: true }]
  assert.equal(resolveSection('#key=secret&section=itinerary', both), 'itinerary')
  assert.equal(resolveSection('#key=secret', both), 'members')
})
test('moving a section preserves visibility and does not mutate the input', () => {
  assert.deepEqual(moveSection(sections, 0, 1), [sections[1], sections[0]])
  assert.equal(sections[0].id, 'members')
  assert.deepEqual(moveSection(sections, 0, -1), sections)
})
