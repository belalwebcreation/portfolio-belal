import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BlogPost, CoworkerProfile, GalleryImage, Project, Testimonial } from '../src/models/index.js'
import { sanitizeCoworkerPayload } from '../src/utils/coworker.js'
import { fileNameFromHeader } from '../src/routes/portal.routes.js'
import { contentDisposition } from '../src/routes/admin.routes.js'
import app from '../src/app.js'

// BUG-11: slug is required on blog posts and projects (no "" collisions).
test('blog and project slugs are required', async () => {
  await assert.rejects(new BlogPost({}).validate(), /slug/)
  await assert.rejects(new Project({}).validate(), /slug/)
  await new BlogPost({ slug: ' hello-world ' }).validate()
})

// BUG-10: testimonial rating is bounded 1-5.
test('testimonial rating must be between 1 and 5', async () => {
  await assert.rejects(new Testimonial({ rating: 999 }).validate(), /rating/)
  await assert.rejects(new Testimonial({ rating: 0 }).validate(), /rating/)
  await new Testimonial({ rating: 5 }).validate()
})

// BUG-13: coworker profiles are unpublished by default (consent first);
// only an explicit published:true publishes.
test('coworker profile defaults to unpublished', () => {
  assert.equal(new CoworkerProfile({ slug: 'a', name: 'A' }).published, false)
  assert.equal(sanitizeCoworkerPayload({ name: 'Arif' }).published, false)
  assert.equal(sanitizeCoworkerPayload({ name: 'Arif', published: true }).published, true)
})

// BUG-31: gallery images are publishable content, visible by default.
test('gallery image defaults to published', () => {
  assert.equal(new GalleryImage({ url: 'https://example.com/a.jpg' }).published, true)
})

// BUG-27: Bangla vowel marks survive upload naming and download header.
test('Bangla filename is preserved', () => {
  assert.equal(fileNameFromHeader(encodeURIComponent('আমার.pdf'), 'cv'), 'আমার.pdf')
  const header = contentDisposition('আমার.pdf')
  assert.match(header, /filename\*=/u)
  assert.ok(header.includes(`filename*=UTF-8''${encodeURIComponent('আমার.pdf')}`))
})

// BUG-33: /health is 503 while MongoDB is not connected.
test('health reports 503 without a database connection', async () => {
  const server = app.listen(0)
  try {
    const { port } = server.address()
    const res = await fetch(`http://127.0.0.1:${port}/health`)
    assert.equal(res.status, 503)
    assert.equal((await res.json()).ok, false)
  } finally {
    server.close()
  }
})
