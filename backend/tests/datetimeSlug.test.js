import test from 'node:test'
import assert from 'node:assert/strict'
import { toLocalInputValue, fromLocalInputValue } from '../../src/lib/datetime.js'
import { sanitizeCoworkerPayload, slugForName } from '../src/utils/coworker.js'

const DHAKA = 360 // UTC+6

test('scheduled blog: Dhaka 10:00 round-trips through datetime-local', () => {
  const iso = fromLocalInputValue('2026-12-30T10:00', DHAKA)
  assert.equal(iso, '2026-12-30T04:00:00.000Z')
  assert.equal(toLocalInputValue(iso, DHAKA), '2026-12-30T10:00')
})

test('datetime helpers handle empty/invalid', () => {
  assert.equal(toLocalInputValue(''), '')
  assert.equal(toLocalInputValue('not-a-date'), '')
  assert.equal(fromLocalInputValue(''), '')
})

test('Bangla-only coworker name gets a fallback slug, not an error', () => {
  const payload = sanitizeCoworkerPayload({ name: 'মোহাম্মদ ওমর ফারুক' })
  assert.equal(payload.name, 'মোহাম্মদ ওমর ফারুক')
  assert.match(payload.slug, /^coworker-[a-z0-9]+$/)
  // deterministic: same name -> same slug (collision handling adds -2 etc.)
  assert.equal(sanitizeCoworkerPayload({ name: 'মোহাম্মদ ওমর ফারুক' }).slug, payload.slug)
  assert.notEqual(sanitizeCoworkerPayload({ name: 'আরেকজন মানুষ' }).slug, payload.slug)
})

test('Latin names and explicit slugs unchanged', () => {
  assert.equal(slugForName('', 'MD Omar Faruque'), 'md-omar-faruque')
  assert.equal(slugForName('custom-slug', 'মোহাম্মদ'), 'custom-slug')
  assert.equal(slugForName('', ''), '')
})
