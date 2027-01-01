import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ensureCoworkerProfile, profilePayloadFromAccount } from '../src/utils/coworkerProfileLink.js'

// In-memory stand-ins enforcing the same unique slug + unique linked
// user rules as the Mongo indexes.
function fakeModels(seed = []) {
  const profiles = seed.map((p, i) => ({ _id: `profile-${i + 1}`, published: true, user: null, ...p }))
  const audits = []
  let nextId = profiles.length + 1
  const CoworkerProfile = {
    profiles,
    async findOne(query) {
      return profiles.find((p) =>
        (query.user !== undefined && String(p.user || '') === String(query.user)) ||
        (query.slug !== undefined && p.slug === query.slug)) || null
    },
    async create(payload) {
      if (profiles.some((p) => p.slug === payload.slug) ||
          (payload.user && profiles.some((p) => String(p.user || '') === String(payload.user)))) {
        const error = new Error('duplicate key'); error.code = 11000; throw error
      }
      const profile = { _id: `profile-${nextId++}`, ...payload, save: async () => profile }
      profiles.push(profile)
      return profile
    },
  }
  for (const p of profiles) p.save = async () => p
  const AuditLog = { audits, async create(entry) { audits.push(entry); return entry } }
  return { CoworkerProfile, AuditLog }
}

const approvedUser = (overrides = {}) => ({
  _id: 'user-faruque', name: 'MD Omar Faruque', email: 'omar@example.com',
  avatarUrl: 'https://example.com/omar.png', accountType: 'coworker',
  coworkerStatus: 'approved', coworkerSpecialty: 'Software Developer',
  isActive: true, ...overrides,
})
const application = {
  specialty: 'Software Developer', customSpecialty: '',
  portfolioUrl: 'https://omarfn.github.io/omardm/',
  summary: 'Builds Windows desktop tools and web apps.',
}

test('accepting a coworker creates an unpublished profile linked to the account (consent first)', async () => {
  const models = fakeModels()
  const result = await ensureCoworkerProfile({ user: approvedUser(), application, actorId: 'admin-1', models })
  assert.equal(result.created, true); assert.equal(result.linked, true)
  assert.equal(result.profile.slug, 'md-omar-faruque')
  assert.equal(result.profile.published, false)
  const [profile] = models.CoworkerProfile.profiles
  assert.equal(profile.user, 'user-faruque')
  assert.equal(profile.specialty.en, 'Software Developer')
  assert.equal(profile.bio.en, application.summary)
  assert.equal(profile.websiteUrl, application.portfolioUrl)
  assert.equal(profile.avatarUrl, 'https://example.com/omar.png')
  assert.equal(models.AuditLog.audits[0].action, 'coworker_profile_auto_created')
})

test('ensure is idempotent: second accept/backfill reuses the same profile', async () => {
  const models = fakeModels()
  const first = await ensureCoworkerProfile({ user: approvedUser(), application, models })
  const second = await ensureCoworkerProfile({ user: approvedUser(), application, models })
  assert.equal(second.created, false); assert.equal(second.linked, true)
  assert.equal(second.profile.id, first.profile.id)
  assert.equal(models.CoworkerProfile.profiles.length, 1)
})

test('slug collision with another person gets a numeric suffix', async () => {
  const models = fakeModels([{ slug: 'md-omar-faruque', name: 'MD Omar Faruque', user: 'someone-else' }])
  const result = await ensureCoworkerProfile({ user: approvedUser(), application, models })
  assert.equal(result.created, true)
  assert.equal(result.profile.slug, 'md-omar-faruque-2')
  assert.equal(models.CoworkerProfile.profiles.length, 2)
})

test('backfill links an existing unlinked manual profile instead of duplicating', async () => {
  const models = fakeModels([{ slug: 'md-omar-faruque', name: 'MD Omar Faruque', user: null, published: false }])
  const result = await ensureCoworkerProfile({ user: approvedUser(), application, actorId: 'admin-1', models })
  assert.equal(result.created, false); assert.equal(result.linked, true)
  assert.equal(models.CoworkerProfile.profiles.length, 1)
  assert.equal(models.CoworkerProfile.profiles[0].user, 'user-faruque')
  // Manual draft state is respected; admin publishes from Coworker profiles.
  assert.equal(result.profile.published, false)
  assert.equal(models.AuditLog.audits[0].action, 'coworker_profile_linked')
})

test('backfill creates the profile for an already-approved account with none', async () => {
  const models = fakeModels()
  const result = await ensureCoworkerProfile({ user: approvedUser(), application: null, models })
  assert.equal(result.created, true)
  assert.equal(result.profile.slug, 'md-omar-faruque')
  assert.equal(models.CoworkerProfile.profiles[0].specialty.en, 'Software Developer')
})

test('client, pending, rejected and inactive accounts get no profile', async () => {
  for (const user of [
    approvedUser({ accountType: 'client', coworkerStatus: 'not_applied' }),
    approvedUser({ accountType: 'client', coworkerStatus: 'pending' }),
    approvedUser({ accountType: 'client', coworkerStatus: 'rejected' }),
    approvedUser({ isActive: false }),
  ]) {
    const models = fakeModels()
    const result = await ensureCoworkerProfile({ user, application, models })
    assert.equal(result.skipped, true); assert.equal(result.profile, null)
    assert.equal(models.CoworkerProfile.profiles.length, 0)
  }
})

test('payload drops unsafe portfolio URLs and keeps slug from the name', () => {
  const payload = profilePayloadFromAccount(approvedUser(), { ...application, portfolioUrl: 'javascript:alert(1)' })
  assert.equal(payload.websiteUrl, '')
  assert.equal(payload.slug, 'md-omar-faruque')
  assert.equal(payload.published, false)
})
