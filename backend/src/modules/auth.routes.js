import { Router } from 'express'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import rateLimit from 'express-rate-limit'
import { OAuth2Client } from 'google-auth-library'
import { Role, User, UserSession } from '../models/index.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { authenticate } from '../middlewares/auth.js'
import { isRefreshHashAccepted, rotatedSessionFields } from '../utils/refreshGrace.js'

const r = Router()
const googleClient = new OAuth2Client()
const oauthLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false })
const passwordLoginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false })
const refreshLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 60, standardHeaders: 'draft-7', legacyHeaders: false })
const adminRoleNames = new Set(['Super Admin', 'Admin', 'Content Manager', 'Support Manager'])
const normalizeAvatarUrl = (value) => {
  try { const url = new URL(String(value || '')); return url.protocol === 'https:' ? url.href : '' } catch { return '' }
}

const cookieOptions = (maxAge) => {
  const defaultSameSite = 'lax' // first-party via Pages /api proxy; set COOKIE_SAME_SITE=none only for direct cross-site API use
  const requestedSameSite = String(process.env.COOKIE_SAME_SITE || defaultSameSite).toLowerCase()
  const sameSite = ['lax', 'strict', 'none'].includes(requestedSameSite) ? requestedSameSite : 'lax'
  return { httpOnly: true, sameSite, secure: process.env.NODE_ENV === 'production' || sameSite === 'none', path: '/', ...(maxAge ? { maxAge } : {}) }
}
const readCookie = (req, name) => {
  const pair = (req.headers.cookie || '').split(';').map((x) => x.trim()).find((x) => x.startsWith(`${name}=`))
  if (!pair) return ''
  try { return decodeURIComponent(pair.slice(name.length + 1)) } catch { return '' }
}
const allowedOrigins = () => String(process.env.CORS_ORIGINS || 'http://localhost:5173').split(',').map((origin) => origin.trim()).filter(Boolean)
const hasAllowedOrigin = (req, { required = false } = {}) => {
  const origin = req.get('origin')
  return origin ? allowedOrigins().includes(origin) : !required
}
const publicUser = (u) => {
  const roleName = u.role?.name || ''
  const accountType = adminRoleNames.has(roleName) ? 'admin' : (u.accountType || 'client')
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    avatarUrl: u.avatarUrl || '',
    role: roleName,
    permissions: u.role?.permissions || [],
    accountType,
    coworkerStatus: u.coworkerStatus || 'not_applied',
    coworkerSpecialty: u.coworkerSpecialty || '',
  }
}
const findRole = async (name) => Role.findOneAndUpdate({ name }, { $setOnInsert: { name, permissions: [] } }, { upsert: true, new: true })
const hashToken = (token) => createHash('sha256').update(String(token)).digest('hex')
const issueSession = async (res, user) => {
  const accessToken = jwt.sign({ sub: user.id, tv: user.tokenVersion || 0 }, process.env.JWT_ACCESS_SECRET, { expiresIn: '15m' })
  const refreshToken = jwt.sign({ sub: user.id, jti: randomUUID() }, process.env.JWT_REFRESH_SECRET, { expiresIn: '7d' })
  await UserSession.create({ user: user.id, refreshTokenHash: hashToken(refreshToken), expiresAt: new Date(Date.now() + 7 * 864e5) })
  res.cookie('refreshToken', refreshToken, cookieOptions(7 * 864e5))
  return { accessToken, user: publicUser(user) }
}
const verifyCsrf = (req, res, next) => {
  if (!hasAllowedOrigin(req, { required: true })) return res.status(403).json({ error: 'OAuth sign-in is only allowed from the configured website origin.' })
  let payload
  try { payload = jwt.verify(String(req.body?.csrfToken || ''), process.env.JWT_ACCESS_SECRET) } catch {
    return res.status(403).json({ error: 'OAuth request expired. Reload and try again.' })
  }
  if (payload.purpose !== 'oauth-login') return res.status(403).json({ error: 'OAuth request expired. Reload and try again.' })
  next()
}

r.get('/csrf', (req, res) => {
  if (!hasAllowedOrigin(req)) return res.status(403).json({ error: 'OAuth sign-in is only allowed from the configured website origin.' })
  const csrfToken = jwt.sign({ purpose: 'oauth-login', nonce: randomBytes(24).toString('hex') }, process.env.JWT_ACCESS_SECRET, { expiresIn: '10m' })
  res.set('Cache-Control', 'no-store')
  res.json({ csrfToken })
})

r.post('/login', passwordLoginLimiter, asyncHandler(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase()
  const password = String(req.body?.password || '')
  const user = await User.findOne({ email }).select('+passwordHash').populate('role')
  if (!user?.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) return res.status(401).json({ error: 'Invalid email or password' })
  if (!user.isActive) return res.status(403).json({ error: 'Account inactive' })
  res.json(await issueSession(res, user))
}))

async function createOrFindSocialUser({ provider, providerId, email, name, avatarUrl }) {
  const key = `${provider}:${providerId}`
  const safeAvatarUrl = normalizeAvatarUrl(avatarUrl)
  let user = await User.findOne({ 'providerAccounts.key': key }).populate('role')
  if (user) {
    if (safeAvatarUrl && user.avatarUrl !== safeAvatarUrl) {
      user.avatarUrl = safeAvatarUrl
      await user.save()
      return User.findById(user.id).populate('role')
    }
    return user
  }

  const normalizedEmail = String(email || '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    const error = new Error('This provider did not return an email address. Try Google sign-in or contact the administrator.')
    error.status = 422
    throw error
  }
  user = await User.findOne({ email: normalizedEmail }).populate('role')
  if (user && !user.isActive) {
    const error = new Error('Account inactive')
    error.status = 403
    throw error
  }
  if (user && adminRoleNames.has(user.role?.name)) {
    const adminEmail = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase()
    if (provider === 'google' && adminEmail && normalizedEmail === adminEmail) {
      user.providerAccounts = [...(user.providerAccounts || []), { provider, providerId: String(providerId), key, email: normalizedEmail, linkedAt: new Date() }]
      if (safeAvatarUrl) user.avatarUrl = safeAvatarUrl
      await user.save()
      return User.findById(user.id).populate('role')
    }
    const error = new Error('For security, sign in to this administrator account with its existing login method.')
    error.status = 409
    throw error
  }
  if (user) {
    const error = new Error('An account with this email already uses a different sign-in method. Sign in with the original provider or contact the administrator to link accounts.')
    error.status = 409
    throw error
  }
  const account = { provider, providerId: String(providerId), key, email: normalizedEmail, linkedAt: new Date() }
  const clientRole = await findRole('Client')
  user = await User.create({ name: String(name || 'Client').trim().slice(0, 120), email: normalizedEmail, avatarUrl: safeAvatarUrl, providerAccounts: [account], accountType: 'client', coworkerStatus: 'not_applied', role: clientRole.id })
  return User.findById(user.id).populate('role')
}

r.post('/oauth/google', oauthLimiter, verifyCsrf, asyncHandler(async (req, res) => {
  const credential = String(req.body?.credential || '')
  const clientId = process.env.GOOGLE_CLIENT_ID
  if (!clientId) return res.status(503).json({ error: 'Google sign-in is not configured yet.' })
  if (!credential || credential.length > 10000) return res.status(422).json({ error: 'Google credential is missing or invalid.' })
  try {
    const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: clientId })
    const payload = ticket.getPayload()
    if (!payload?.sub || !payload.email || payload.email_verified !== true) return res.status(401).json({ error: 'Google did not confirm this email address.' })
    const user = await createOrFindSocialUser({ provider: 'google', providerId: payload.sub, email: payload.email, name: payload.name, avatarUrl: payload.picture })
    if (!user?.isActive) return res.status(403).json({ error: 'Account inactive' })
    res.json(await issueSession(res, user))
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message })
    if (/audience|recipient/i.test(String(error.message || ''))) {
      return res.status(401).json({ error: 'Google Client ID mismatch. Set the same Web client ID as VITE_GOOGLE_CLIENT_ID in backend GOOGLE_CLIENT_ID, then rebuild and redeploy.' })
    }
    if (error.name?.startsWith('Mongo') || error.name === 'ValidationError') throw error
    return res.status(401).json({ error: 'Google sign-in could not be verified. Try again.' })
  }
}))

r.post('/oauth/facebook', oauthLimiter, verifyCsrf, asyncHandler(async (req, res) => {
  const userToken = String(req.body?.accessToken || '')
  const appId = process.env.FACEBOOK_APP_ID
  const appSecret = process.env.FACEBOOK_APP_SECRET
  if (!appId || !appSecret) return res.status(503).json({ error: 'Facebook sign-in is not configured yet.' })
  if (!userToken || userToken.length > 10000) return res.status(422).json({ error: 'Facebook access token is missing or invalid.' })
  try {
    const graphVersion = process.env.FACEBOOK_GRAPH_VERSION || 'v24.0'
    const debugUrl = new URL(`https://graph.facebook.com/${graphVersion}/debug_token`)
    debugUrl.searchParams.set('input_token', userToken)
    debugUrl.searchParams.set('access_token', `${appId}|${appSecret}`)
    const debugResponse = await fetch(debugUrl, { signal: AbortSignal.timeout(8000), cache: 'no-store' })
    const debug = await debugResponse.json()
    if (!debugResponse.ok || !debug?.data?.is_valid || debug.data.app_id !== appId || !debug.data.user_id) {
      return res.status(401).json({ error: 'Facebook sign-in could not be verified. Try again.' })
    }
    const profileUrl = new URL(`https://graph.facebook.com/${graphVersion}/me`)
    profileUrl.searchParams.set('fields', 'id,name,email,picture.type(large)')
    profileUrl.searchParams.set('access_token', userToken)
    const profileResponse = await fetch(profileUrl, { signal: AbortSignal.timeout(8000), cache: 'no-store' })
    const profile = await profileResponse.json()
    if (!profileResponse.ok || profile.id !== debug.data.user_id || !profile.email) {
      return res.status(422).json({ error: 'Facebook did not return an email address. Try Google sign-in or contact the administrator.' })
    }
    const user = await createOrFindSocialUser({ provider: 'facebook', providerId: profile.id, email: profile.email, name: profile.name, avatarUrl: profile.picture?.data?.url })
    if (!user?.isActive) return res.status(403).json({ error: 'Account inactive' })
    res.json(await issueSession(res, user))
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message })
    if (error.name?.startsWith('Mongo') || error.name === 'ValidationError') throw error
    return res.status(401).json({ error: 'Facebook sign-in could not be verified. Try again.' })
  }
}))

const cookie = (req, name) => readCookie(req, name)
r.post('/refresh', refreshLimiter, asyncHandler(async (req, res) => {
  const token = cookie(req, 'refreshToken')
  if (!token) return res.status(401).json({ error: 'No refresh token' })
  let payload
  try { payload = jwt.verify(token, process.env.JWT_REFRESH_SECRET) } catch { return res.status(401).json({ error: 'Refresh token expired' }) }
  const presentedHash = hashToken(token)
  const candidates = await UserSession.find({ user: payload.sub, expiresAt: { $gt: new Date() } })
  const matched = candidates.find((session) => isRefreshHashAccepted(session, presentedHash))
  if (!matched) return res.status(401).json({ error: 'Session revoked' })
  const user = await User.findById(payload.sub).populate('role')
  if (!user || !user.isActive) {
    // Suspended (or deleted) account: kill every refresh session so a
    // later reactivation cannot silently revive an old cookie; the user
    // must sign in again. Access tokens already fail authenticate()'s
    // isActive check on the next request.
    if (user) await UserSession.deleteMany({ user: user.id })
    return res.status(401).json({ error: 'Account inactive' })
  }
  const refreshToken = jwt.sign({ sub: user.id, jti: randomUUID() }, process.env.JWT_REFRESH_SECRET, { expiresIn: '7d' })
  Object.assign(matched, rotatedSessionFields(matched.refreshTokenHash, hashToken(refreshToken)))
  matched.expiresAt = new Date(Date.now() + 7 * 864e5)
  await matched.save()
  res.cookie('refreshToken', refreshToken, cookieOptions(7 * 864e5))
  res.json({ accessToken: jwt.sign({ sub: user.id, tv: user.tokenVersion || 0 }, process.env.JWT_ACCESS_SECRET, { expiresIn: '15m' }), user: publicUser(user) })
}))

r.post('/logout', asyncHandler(async (req, res) => {
  const token = cookie(req, 'refreshToken')
  if (token) {
    try {
      const payload = jwt.verify(token, process.env.JWT_REFRESH_SECRET)
      await UserSession.deleteOne({ user: payload.sub, $or: [{ refreshTokenHash: hashToken(token) }, { previousRefreshTokenHash: hashToken(token) }] })
      // Revoke outstanding access tokens too, not just the refresh
      // session: bumping tokenVersion invalidates every access token
      // issued so far. Other devices keep their refresh sessions and
      // silently mint a fresh access token on their next 401/refresh.
      await User.updateOne({ _id: payload.sub }, { $inc: { tokenVersion: 1 } })
    } catch {}
  }
  res.clearCookie('refreshToken', cookieOptions())
  res.json({ ok: true })
}))

r.get('/me', authenticate, (req, res) => res.json({ user: publicUser(req.user) }))
export default r
