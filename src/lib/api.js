// API client with honest offline fallback.
// Fallback (browser localStorage) is used ONLY when VITE_API_URL is not set,
// so a configured production build never silently bypasses the real backend.
export const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
export const hasApi = Boolean(API_URL)

const TOKEN_KEY = 'adminAccessToken'
const USER_KEY = 'adminUser'
export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const getUser = () => { try { return JSON.parse(localStorage.getItem(USER_KEY)) } catch { return null } }
export const setSession = (token, user) => {
  localStorage.setItem(TOKEN_KEY, token); localStorage.setItem(USER_KEY, JSON.stringify(user))
}
export const clearSession = () => { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY) }

export async function apiFetch(path, { method = 'GET', body, auth = false } = {}) {
  if (!hasApi) throw new Error('API not configured')
  const res = await fetch(`${API_URL}${path}`, {
    method, credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(auth && getToken() ? { Authorization: `Bearer ${getToken()}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  if (res.status === 401 && auth) {
    // one refresh attempt via httpOnly cookie, then retry once
    const r = await fetch(`${API_URL}/api/v1/auth/refresh`, { method: 'POST', credentials: 'include' }).catch(() => null)
    if (r?.ok) {
      const data = await r.json(); setSession(data.accessToken, data.user)
      return apiFetch(path, { method, body, auth })
    }
    clearSession()
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`)
  return data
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
