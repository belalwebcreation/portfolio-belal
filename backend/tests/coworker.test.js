import { test } from 'node:test'
import assert from 'node:assert/strict'
import { slugify, sanitizeCoworkerPayload, publicCoworker, normalizeProjectCoworker } from '../src/utils/coworker.js'

test('slugify builds a clean profile slug from the name', () => {
  assert.equal(slugify('Arif Hossain!'), 'arif-hossain')
  assert.equal(slugify('  UI/UX Designer  '), 'ui-ux-designer')
})

test('sanitizeCoworkerPayload whitelists fields and drops unsafe links', () => {
  const p = sanitizeCoworkerPayload({
    name: ' Arif ', role: { en: 'UI Designer', bn: 'UI ডিজাইনার' },
    githubUrl: 'https://github.com/arif', websiteUrl: 'javascript:alert(1)',
    skills: ['Figma', '', 'React'], published: true, isAdmin: true, passwordHash: 'x',
  })
  assert.equal(p.name, 'Arif'); assert.equal(p.slug, 'arif')
  assert.equal(p.githubUrl, 'https://github.com/arif')
  assert.equal(p.websiteUrl, '')
  assert.deepEqual(p.skills, ['Figma', 'React'])
  assert.equal('isAdmin' in p, false); assert.equal('passwordHash' in p, false)
})

test('publicCoworker hides unpublished profiles and private fields', () => {
  assert.equal(publicCoworker(null), null)
  assert.equal(publicCoworker({ name: 'Draft', published: false }), null)
  const pub = publicCoworker({ _id: 'abc', slug: 'arif', name: 'Arif', published: true, user: 'secret-id', order: 3 })
  assert.equal(pub.name, 'Arif'); assert.equal('user' in pub, false); assert.equal('order' in pub, false)
})

test('normalizeProjectCoworker accepts select values, clears, and rejects junk', () => {
  const id = '507f1f77bcf86cd799439011'
  assert.deepEqual(normalizeProjectCoworker({}), {})
  assert.deepEqual(normalizeProjectCoworker({ coworker: '' }), { coworker: null })
  assert.deepEqual(normalizeProjectCoworker({ coworker: id }), { coworker: id })
  assert.deepEqual(normalizeProjectCoworker({ coworker: { _id: id, name: 'Arif' } }), { coworker: id })
  assert.match(normalizeProjectCoworker({ coworker: 'not-an-id' }).error, /valid coworker/)
})
