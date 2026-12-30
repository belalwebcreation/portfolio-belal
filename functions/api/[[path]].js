// Cloudflare Pages Function: same-origin /api proxy to the Render backend.
// Keeps the refresh-token cookie first-party (pages.dev) so Safari/iPhone
// does not block it as a cross-site cookie. Set API_ORIGIN in Pages env to
// override the backend origin; defaults to the production Render service.
const DEFAULT_ORIGIN = 'https://portfolio-belal.onrender.com'

export async function onRequest(context) {
  const { request, env } = context
  const origin = String(env.API_ORIGIN || DEFAULT_ORIGIN).replace(/\/$/, '')
  const url = new URL(request.url)
  const target = origin + url.pathname + url.search
  const headers = new Headers(request.headers)
  headers.delete('host')
  const init = { method: request.method, headers, redirect: 'manual' }
  if (!['GET', 'HEAD'].includes(request.method)) init.body = request.body
  const upstream = await fetch(target, init)
  const responseHeaders = new Headers(upstream.headers)
  // Rewrite Set-Cookie for first-party use: drop Domain, SameSite=None -> Lax.
  const cookies = typeof upstream.headers.getSetCookie === 'function'
    ? upstream.headers.getSetCookie()
    : [upstream.headers.get('set-cookie')].filter(Boolean)
  if (cookies.length) {
    responseHeaders.delete('set-cookie')
    for (const cookie of cookies) {
      responseHeaders.append('set-cookie', cookie
        .replace(/;\s*Domain=[^;]*/gi, '')
        .replace(/;\s*SameSite=None/gi, '; SameSite=Lax'))
    }
  }
  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders })
}
