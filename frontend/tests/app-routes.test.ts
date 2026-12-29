import { test } from 'node:test'
import assert from 'node:assert/strict'
import { appRoute } from '../src/app/routes.ts'

test('trip, draft review, and consent paths are distinct from home', () => {
  assert.deepEqual(appRoute('/trips/0476891a-4958-48e6-9a5f-50a02d69dd0c'), {
    kind: 'trip', id: '0476891a-4958-48e6-9a5f-50a02d69dd0c',
  })
  assert.deepEqual(appRoute('/ai/drafts/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/review'), {
    kind: 'draft', id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  })
  assert.deepEqual(appRoute('/oauth/consent'), { kind: 'consent' })
  assert.deepEqual(appRoute('/'), { kind: 'home' })
  assert.deepEqual(appRoute('/oauth/authorize'), { kind: 'home' })
})
