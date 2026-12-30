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
export const getToken = () => accessToken || (!hasApi ? localStorage.getItem(TOKEN_KEY) : null)
export const getUser = () => { try { return JSON.parse(localStorage.getItem(USER_KEY)) } catch { return null } }
export const setSession = (token, user) => {
  accessToken = token || null
  if (hasApi) localStorage.removeItem(TOKEN_KEY)
  else if (token) localStorage.setItem(TOKEN_KEY, token)
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}
export const clearSession = () => { accessToken = null; localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY) }

export function restoreSession() {
  if (!hasApi) return Promise.resolve(null)
  if (restorePromise) return restorePromise
  restorePromise = (async () => {
    const response = await fetch(`${API_URL}/api/v1/auth/refresh`, { method: 'POST', credentials: 'include' }).catch(() => null)
    if (!response?.ok) { clearSession(); return null }
    const data = await response.json().catch(() => null)
    if (!data?.accessToken || !data?.user) { clearSession(); return null }
    setSession(data.accessToken, data.user)
    return data
  })().finally(() => { restorePromise = null })
  return restorePromise
}

export async function apiFetch(path, { method = 'GET', body, auth = false } = {}) {
  if (!hasApi) throw new Error('API not configured')
  const res = await fetch(`${API_URL}${path}`, {
    method, credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(auth && getToken() ? { Authorization: `Bearer ${getToken()}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  if (res.status === 401 && auth) {
    // Refresh the short-lived bearer token through the httpOnly cookie, then retry once.
    if (await restoreSession()) return apiFetch(path, { method, body, auth })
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
