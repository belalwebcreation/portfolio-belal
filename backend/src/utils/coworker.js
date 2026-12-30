// Coworker showcase helpers — pure functions, unit-tested in backend/tests.
export const slugify = (value = '') => String(value).toLowerCase().trim()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80)

// Names with no Latin letters (e.g. Bangla-only) slugify to ''. Fall back to a
// deterministic unique-ish slug so profile creation never fails on the name.
export const fallbackSlug = (name = '') => {
  let hash = 0
  for (const ch of String(name)) hash = ((hash * 31) + ch.codePointAt(0)) >>> 0
  return `coworker-${hash.toString(36)}`
}
export const slugForName = (slug, name) => slugify(slug || name) || (String(name || '').trim() ? fallbackSlug(name) : '')

const cleanUrl = (value) => {
  const url = String(value || '').trim().slice(0, 500)
  if (!url) return ''
  try {
    const parsed = new URL(url)
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.href : ''
  } catch { return '' }
}
const cleanBi = (value) => ({
  en: String(value?.en || '').trim().slice(0, 2000),
  bn: String(value?.bn || '').trim().slice(0, 2000),
})

// Whitelist + sanitize an admin-submitted coworker profile payload.
export function sanitizeCoworkerPayload(body = {}) {
  const name = String(body.name || '').trim().slice(0, 120)
  return {
    name,
    slug: slugForName(body.slug, name),
    role: cleanBi(body.role),
    specialty: cleanBi(body.specialty),
    bio: cleanBi(body.bio),
    avatarUrl: cleanUrl(body.avatarUrl),
    coverUrl: cleanUrl(body.coverUrl),
    location: String(body.location || '').trim().slice(0, 120),
    skills: Array.isArray(body.skills)
      ? body.skills.map((s) => String(s).trim().slice(0, 60)).filter(Boolean).slice(0, 30) : [],
    githubUrl: cleanUrl(body.githubUrl),
    linkedinUrl: cleanUrl(body.linkedinUrl),
    facebookUrl: cleanUrl(body.facebookUrl),
    websiteUrl: cleanUrl(body.websiteUrl),
    published: body.published !== false,
    order: Number.isFinite(Number(body.order)) ? Number(body.order) : 0,
  }
}

// Public shape of a coworker profile. Unpublished profiles never leak:
// a project assigned to a draft coworker shows no profile publicly.
export function publicCoworker(profile) {
  if (!profile || profile.published === false) return null
  const p = typeof profile.toObject === 'function' ? profile.toObject() : profile
  return {
    id: String(p._id || p.id || ''), slug: p.slug || '', name: p.name || '',
    role: p.role || { en: '', bn: '' }, specialty: p.specialty || { en: '', bn: '' },
    bio: p.bio || { en: '', bn: '' }, avatarUrl: p.avatarUrl || '', coverUrl: p.coverUrl || '',
    location: p.location || '', skills: p.skills || [],
    githubUrl: p.githubUrl || '', linkedinUrl: p.linkedinUrl || '',
    facebookUrl: p.facebookUrl || '', websiteUrl: p.websiteUrl || '',
  }
}

// Normalize the coworker assignment on a project payload.
// Returns { coworker: ObjectId-string|null } or { error }.
export function normalizeProjectCoworker(body = {}) {
  if (!('coworker' in body) && !('coworkerId' in body)) return {}
  const raw = body.coworker ?? body.coworkerId
  const id = raw && typeof raw === 'object' ? String(raw._id || raw.id || '') : String(raw || '').trim()
  if (!id) return { coworker: null }
  if (!/^[a-f0-9]{24}$/i.test(id)) return { error: 'Select a valid coworker' }
  return { coworker: id }
}

export const cleanCoworkerRole = (value) => cleanBi(value)
