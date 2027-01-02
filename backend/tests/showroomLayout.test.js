import test from 'node:test'
import assert from 'node:assert/strict'
import { sanitizeShowroomLayout, LAYOUT_IDS } from '../src/routes/admin.routes.js'

test('layout ids are the 8 components', () => {
  assert.deepEqual(LAYOUT_IDS, ['brand','projects','services','more','journey','skills','team','blog'])
})
test('sanitize keeps valid, drops junk, clamps radius', () => {
  const out = sanitizeShowroomLayout({
    brand: [3, 4], projects: [100, 0], services: ['x', 1], evil: [1, 1], skills: [1], team: null,
  })
  assert.deepEqual(out.brand, [3, 4])
  assert.deepEqual(out.projects, [52, 0])
  assert.equal(out.services, undefined)
  assert.equal(out.evil, undefined)
  assert.equal(out.skills, undefined)
})
