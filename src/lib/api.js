// API client with honest offline fallback.
// Fallback (browser localStorage) is used ONLY when VITE_API_URL is not set,
// so a configured production build never silently bypasses the real backend.
// Production: same-origin /api via the Cloudflare Pages Function proxy
// (functions/api/[[path]].js) so auth cookies stay first-party on Safari.
// VITE_API_URL still overrides (local dev / direct backend); in dev without
// it, the localStorage preview fallback is used as before.
export const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
export const hasApi = Boolean(API_URL) || import.meta.env.PROD

const TOKEN_KEY = 'adminAccessToken'
const USER_KEY = 'adminUser'
let accessToken = null
let restorePromise = null
// The access token lives in sessionStorage (tab-scoped, cleared when the tab
// closes) so the full-page navigation from /login to /admin does not lose it.
// The long-lived credential stays the httpOnly refresh cookie; the access
// token is short-lived (15m) and never written to localStorage in production.
const readStoredToken = () => {
  try { return sessionStorage.getItem(TOKEN_KEY) || (!hasApi ? localStorage.getItem(TOKEN_KEY) : null) } catch { return null }
}
export const getToken = () => accessToken || readStoredToken()
export const getUser = () => { try { return JSON.parse(localStorage.getItem(USER_KEY)) } catch { return null } }
export const setSession = (token, user) => {
  accessToken = token || null
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token)
    else sessionStorage.removeItem(TOKEN_KEY)
  } catch { /* storage unavailable: in-memory token still works for this page */ }
  if (hasApi) localStorage.removeItem(TOKEN_KEY)
  else if (token) localStorage.setItem(TOKEN_KEY, token)
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}
export const clearSession = () => {
  accessToken = null
  try { sessionStorage.removeItem(TOKEN_KEY) } catch { /* ignore */ }
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
}

// Verify the stored access token directly (no refresh attempt, so no
// rotation side effects). Returns the user or null.
export async function verifySession() {
  const token = getToken()
  if (!hasApi || !token) return null
  const response = await fetch(`${API_URL}/api/v1/auth/me`, {
    credentials: 'include',
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => null)
  // Network failure (offline) is not proof the session ended: keep the
  // stored user so a refresh while offline does not log the user out.
  if (!response) return getUser()
  if (!response.ok) return null
  const data = await response.json().catch(() => null)
  if (!data?.user) return null
  setSession(token, data.user)
  return data.user
}

async function refreshOnce() {
  const response = await fetch(`${API_URL}/api/v1/auth/refresh`, { method: 'POST', credentials: 'include' }).catch(() => null)
  if (response?.ok) {
    const data = await response.json().catch(() => null)
    if (data?.accessToken && data?.user) {
      setSession(data.accessToken, data.user)
      return data
    }
  }
  // Refresh failed (cookie blocked/rotated/expired). Do NOT clear the
  // session or log out here: a still-valid access token may exist, and
  // deleting the server session on a transient failure caused the
  // sign-in loop back to /login. Verify the token instead.
  const user = await verifySession()
  if (user) return { accessToken: getToken(), user }
  // Offline with a stored session: keep it; only a definitive server
  // rejection (refresh + verify both answered non-OK) clears the session.
  if (!response && getToken() && getUser()) return { accessToken: getToken(), user: getUser() }
  clearSession()
  return null
}

export function restoreSession() {
  if (!hasApi) return Promise.resolve(null)
  // Anonymous visitor: no stored session to restore, so do not call
  // /refresh and log a 401 in every visitor's console.
  if (!getToken() && !getUser()) return Promise.resolve(null)
  if (restorePromise) return restorePromise
  // Serialize refresh across tabs where supported: concurrent /refresh
  // calls rotate the refresh-token hash and can invalidate each other.
  const run = () => (typeof navigator !== 'undefined' && navigator.locks?.request
    ? navigator.locks.request('portfolio-auth-refresh', refreshOnce)
    : refreshOnce())
  restorePromise = run().finally(() => { restorePromise = null })
  return restorePromise
}

export async function apiFetch(path, { method = 'GET', body, auth = false, _retried = false } = {}) {
  if (!hasApi) throw new Error('API not configured')
  const res = await fetch(`${API_URL}${path}`, {
    method, credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(auth && getToken() ? { Authorization: `Bearer ${getToken()}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  if (res.status === 401 && auth && !_retried) {
    // Refresh the short-lived bearer token through the httpOnly cookie, then retry once.
    if (await restoreSession()) return apiFetch(path, { method, body, auth, _retried: true })
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`)
  return data
}

export async function apiDownload(path) {
  if (!hasApi) throw new Error('API not configured')
  const request = () => fetch(`${API_URL}${path}`, {
    credentials: 'include',
    headers: getToken() ? { Authorization: `Bearer ${getToken()}` } : {},
  })
  let response = await request()
  if (response.status === 401 && await restoreSession()) response = await request()
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new Error(data.error || `Request failed (${response.status})`)
  }
  return { blob: await response.blob(), filename: response.headers.get('content-disposition')?.match(/filename="?([^";]+)"?/i)?.[1] || 'document' }
}

// ---- local fallback store (dev preview only) ----
const storeKey = (name) => `adminLocal:${name}`
export const localList = (name, seed = []) => {
  try {
    const raw = localStorage.getItem(storeKey(name))
    if (raw) return JSON.parse(raw)
  } catch {}
  localStorage.setItem(storeKey(name), JSON.stringify(seed))
  return seed
}
export const localSave = (name, items) => localStorage.setItem(storeKey(name), JSON.stringify(items))
export const localId = () => 'local-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
