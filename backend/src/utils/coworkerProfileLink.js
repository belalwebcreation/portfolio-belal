// Auto-create + link a CoworkerProfile (unpublished until consent) for an approved coworker
// account. Used when admin approves a coworker application and by the
// backfill endpoint for accounts approved before this feature existed.
// Idempotent: one profile per user account (unique partial index on
// CoworkerProfile.user), never duplicates on repeat calls.
import { slugify, sanitizeCoworkerPayload } from './coworker.js'

const userIdOf = (user) => String(user?._id || user?.id || '')

// Only an approved coworker account gets a showcase profile. Clients,
// pending/rejected applicants and inactive accounts never do.
export const isApprovedCoworker = (user) =>
  Boolean(user && user.isActive !== false &&
    user.accountType === 'coworker' && user.coworkerStatus === 'approved')

// Profile fields derived from the account + application. The application
// summary becomes the English bio, its specialty the role/specialty and
// its portfolio URL the website link; admin can refine everything later
// in Coworker profiles. Slug is set once at creation and never renamed
// when the account name/email changes later.
export function profilePayloadFromAccount(user, application) {
  const specialty = String(application?.customSpecialty || application?.specialty ||
    user?.coworkerSpecialty || '').trim().slice(0, 80)
  return sanitizeCoworkerPayload({
    name: user?.name || 'Coworker',
    role: { en: specialty, bn: '' },
    specialty: { en: specialty, bn: '' },
    bio: { en: String(application?.summary || '').trim().slice(0, 2000), bn: '' },
    avatarUrl: user?.avatarUrl || '',
    websiteUrl: application?.portfolioUrl || '',
    // Consent-safe: approval alone does not publish the profile.
    // Admin publishes manually after the coworker agrees.
    published: false,
  })
}

const profileSummary = (profile, flags) => ({
  profile: profile ? {
    id: String(profile._id || profile.id || ''), slug: profile.slug || '',
    name: profile.name || '', published: profile.published === true,
  } : null,
  created: false, linked: false, skipped: false, ...flags,
})

// Ensure `user` has a linked CoworkerProfile, creating one if needed.
// An existing unlinked profile with the same slug (e.g. added manually
// in admin before the account existed) is linked instead of duplicated.
// models: { CoworkerProfile, AuditLog } — injected for tests.
export async function ensureCoworkerProfile({ user, application = null, actorId = null, models }) {
  const { CoworkerProfile, AuditLog } = models
  if (!isApprovedCoworker(user)) return profileSummary(null, { skipped: true })
  const userId = userIdOf(user)
  if (!userId) return profileSummary(null, { skipped: true })

  const existing = await CoworkerProfile.findOne({ user: userId })
  if (existing) return profileSummary(existing, { linked: true })

  const payload = profilePayloadFromAccount(user, application)
  const baseSlug = payload.slug || slugify(user.name) || 'coworker'

  // Link a manually created, still-unlinked profile for the same person.
  const unlinked = await CoworkerProfile.findOne({ slug: baseSlug })
  if (unlinked && !unlinked.user) {
    unlinked.user = userId
    if (!unlinked.avatarUrl && payload.avatarUrl) unlinked.avatarUrl = payload.avatarUrl
    if (!unlinked.websiteUrl && payload.websiteUrl) unlinked.websiteUrl = payload.websiteUrl
    await unlinked.save()
    if (AuditLog) await AuditLog.create({ actor: actorId, action: 'coworker_profile_linked', entity: 'CoworkerProfile', entityId: String(unlinked._id || unlinked.id) })
    return profileSummary(unlinked, { linked: true })
  }

  // Create with a collision-free slug (name, name-2, name-3, ...).
  for (let attempt = 1; attempt <= 50; attempt += 1) {
    const slug = attempt === 1 ? baseSlug : `${baseSlug}-${attempt}`
    try {
      const profile = await CoworkerProfile.create({ ...payload, slug, user: userId })
      if (AuditLog) await AuditLog.create({ actor: actorId, action: 'coworker_profile_auto_created', entity: 'CoworkerProfile', entityId: String(profile._id || profile.id) })
      return profileSummary(profile, { created: true, linked: true })
    } catch (error) {
      if (error?.code !== 11000) throw error
      // Lost a race: another request linked this user, or took the slug.
      const raced = await CoworkerProfile.findOne({ user: userId })
      if (raced) return profileSummary(raced, { linked: true })
    }
  }
  throw new Error('Could not create a unique coworker profile slug')
}
