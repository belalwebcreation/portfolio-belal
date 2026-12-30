import test from 'node:test'
import assert from 'node:assert/strict'
import { isRefreshHashAccepted, rotatedSessionFields, REFRESH_GRACE_MS } from '../src/utils/refreshGrace.js'

const now = 1_700_000_000_000

test('current hash is accepted', () => {
  assert.equal(isRefreshHashAccepted({ refreshTokenHash: 'a' }, 'a', now), true)
})

test('previous hash is accepted inside the grace window (concurrent refresh race)', () => {
  const session = { refreshTokenHash: 'b', previousRefreshTokenHash: 'a', previousValidUntil: new Date(now + 1000) }
  assert.equal(isRefreshHashAccepted(session, 'a', now), true)
})

test('previous hash is rejected after the grace window', () => {
  const session = { refreshTokenHash: 'b', previousRefreshTokenHash: 'a', previousValidUntil: new Date(now - 1) }
  assert.equal(isRefreshHashAccepted(session, 'a', now), false)
})

test('unknown hash and missing session are rejected', () => {
  assert.equal(isRefreshHashAccepted({ refreshTokenHash: 'b' }, 'x', now), false)
  assert.equal(isRefreshHashAccepted(null, 'a', now), false)
  assert.equal(isRefreshHashAccepted({ refreshTokenHash: 'b' }, '', now), false)
})

test('rotation keeps the old hash as previous for the grace window', () => {
  const fields = rotatedSessionFields('a', 'b', now)
  assert.equal(fields.refreshTokenHash, 'b')
  assert.equal(fields.previousRefreshTokenHash, 'a')
  assert.equal(fields.previousValidUntil.getTime(), now + REFRESH_GRACE_MS)
})
