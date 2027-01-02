import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, ArrowRight, BadgeCheck, Briefcase, CheckCircle2, Clock3,
  Facebook, FileText, Globe, LogOut, Moon, Send, ShieldCheck, Sun, Upload, UserRound,
} from 'lucide-react'
import {apiFetch, clearSession, getToken, getUser, hasApi, restoreSession, setSession, verifySession, API_URL} from '../lib/api.js'

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || ''
// Portal follows the public site's saved language (Bangla by default).
const PORTAL_LANG = (() => { try { return localStorage.getItem('lang') || 'bn' } catch { return 'bn' } })()
const pt = (en, bn) => (PORTAL_LANG === 'bn' ? bn : en)
const FACEBOOK_APP_ID = import.meta.env.VITE_FACEBOOK_APP_ID || ''
const FACEBOOK_GRAPH_VERSION = import.meta.env.VITE_FACEBOOK_GRAPH_VERSION || 'v24.0'
const roleLabel = (value) => ({
  'frontend-developer': 'Frontend developer',
  'video-editor': 'Video editor',
  other: 'Other specialty',
}[value] || value || 'Collaborator')

function useAccountSession() {
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(false)
  const [sessionError, setSessionError] = useState('')
  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const data = hasApi ? await restoreSession() : null
        if (active) setUser(data?.user || (!hasApi && getToken() ? getUser() : null))
      } catch (error) {
        if (active) setSessionError(error.message || 'Could not restore your session.')
      } finally {
        if (active) setReady(true)
      }
    })()
    return () => { active = false }
  }, [])
  return { user, setUser, ready, sessionError }
}

function PortalShell({ user, workspace = 'client', title, subtitle, children, onLogout }) {
  const [dark, setDark] = useState(() => localStorage.getItem('theme') !== 'light') // dark by default, matching the public site
  useEffect(() => {
    localStorage.setItem('theme', dark ? 'dark' : 'light')
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])
  return <div className="min-h-screen bg-[#F4F7FC] text-ink dark:bg-night dark:text-slate-100">
    <header className="border-b border-line bg-white/90 dark:border-white/10 dark:bg-nightcard/90">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <a href="/" className="min-w-0 truncate font-display text-base font-extrabold text-primary dark:text-white sm:text-lg">Belal<span className="text-accent">WebCreation</span></a>
        <div className="flex shrink-0 items-center gap-2">
          <a href="/" className="btn hidden border border-line !px-4 !py-2 dark:border-white/10 sm:inline-flex">← Website</a>
          <button type="button" onClick={() => setDark(!dark)} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} className="grid h-10 w-10 place-items-center rounded-full border border-line dark:border-white/10">
            {dark ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <a href={workspace === 'coworker' || user?.accountType === 'coworker' ? '/coworker' : '/client#my-projects'} className="btn hidden border border-line !px-4 !py-2 text-sm dark:border-white/10 md:inline-flex">{workspace === 'coworker' || user?.accountType === 'coworker' ? 'My workspace' : 'My projects'}</a>
          <button type="button" onClick={onLogout} aria-label="Sign out" className="btn shrink-0 border border-line !px-3 !py-2 text-sm dark:border-white/10 sm:!px-4"><LogOut size={16} /><span className="hidden min-[380px]:inline">Sign out</span></button>
        </div>
      </div>
    </header>
    <main className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-14">
      <div className="mb-8">
        <p className="eyebrow">{workspace === 'coworker' || user?.accountType === 'coworker' ? 'Collaborator workspace' : 'Client portal'}</p>
        <h1 className="mt-3 font-display text-3xl font-extrabold text-primary dark:text-white sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-3 max-w-3xl leading-relaxed text-muted dark:text-slate-400">{subtitle}</p>}
      </div>
      {children}
    </main>
  </div>
}

function LoadingPage({ message = 'Checking your account…' }) {
  return <div className="grid min-h-screen place-items-center bg-[#F4F7FC] px-5 dark:bg-night"><div className="card w-full max-w-md text-center"><div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-accent/20 border-t-accent" /><p className="mt-4 font-semibold text-muted dark:text-slate-300">{message}</p></div></div>
}

function LoginPage() {
  const googleContainer = useRef(null)
  const googleHandler = useRef(null)
  const [csrfToken, setCsrfToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [googleReady, setGoogleReady] = useState(false)
  const [facebookReady, setFacebookReady] = useState(false)
  const params = new URLSearchParams(location.search)
  const adminMode = params.get('mode') === 'admin'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const requestedNext = params.get('next') || (adminMode ? '/admin' : '/client')
  let safeNext = adminMode ? '/admin' : '/client'
  try {
    const candidate = new URL(requestedNext, location.origin)
    if (candidate.origin === location.origin && (adminMode || !candidate.pathname.startsWith('/admin'))) {
      safeNext = candidate.pathname + candidate.search + candidate.hash
    }
  } catch {}
  async function submitPassword(event) {
    event.preventDefault()
    if (!hasApi) return setError('Account sign-in is unavailable until the API is configured.')
    setBusy(true); setError('')
    try {
      const data = await apiFetch('/api/v1/auth/login', { method: 'POST', body: { email: email.trim(), password } })
      setSession(data.accessToken, data.user)
      const verifiedUser = await verifySession()
      if (!verifiedUser) throw new Error('Sign-in succeeded but the session could not be verified. Please try again.')
      if (adminMode && verifiedUser.accountType !== 'admin') throw new Error('This account does not have admin access.')
      location.assign(verifiedUser.accountType === 'admin' ? '/admin' : verifiedUser.accountType === 'coworker' ? '/coworker' : safeNext)
    } catch (requestError) {
      setError(requestError.message || 'Sign-in could not be completed.')
    } finally { setBusy(false) }
  }

  async function finishLogin(provider, body) {
    if (!hasApi) return setError('Account sign-in is unavailable until VITE_API_URL is configured in the frontend build.')
    if (!csrfToken) return setError('Secure sign-in is still preparing. Check the API connection and try again.')
    setBusy(true)
    setError('')
    try {
      const data = await apiFetch('/api/v1/auth/oauth/' + provider, { method: 'POST', body: { ...body, csrfToken } })
      setSession(data.accessToken, data.user)
      // Verify before navigating so a broken session surfaces a real error
      // here instead of silently looping back to the login page.
      const verifiedUser = await verifySession()
      if (!verifiedUser) throw new Error('Sign-in succeeded but the session could not be verified. Please try again.')
      const destination = verifiedUser.accountType === 'admin' ? '/admin' : verifiedUser.accountType === 'coworker' ? '/coworker' : safeNext
      location.assign(destination)
    } catch (requestError) {
      setError(requestError.message || 'Sign-in could not be completed.')
    } finally {
      setBusy(false)
    }
  }
  googleHandler.current = (credential) => finishLogin('google', { credential })

  useEffect(() => {
    if (!hasApi) return undefined
    let active = true
    const refreshCsrfToken = () => apiFetch('/api/v1/auth/csrf')
      .then((data) => { if (active) setCsrfToken(data.csrfToken) })
      .catch((requestError) => { if (active) setError('Could not connect to the API: ' + requestError.message) })
    refreshCsrfToken()
    const timer = window.setInterval(refreshCsrfToken, 7 * 60 * 1000)
    const onFocus = () => { if (document.visibilityState === 'visible') refreshCsrfToken() }
    window.addEventListener('focus', onFocus)
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', onFocus) }
  }, [])

  useEffect(() => {
    if (!hasApi || !GOOGLE_CLIENT_ID || !csrfToken) return undefined
    let active = true
    setGoogleReady(false)
    const renderGoogle = () => {
      if (!active || !googleContainer.current || !window.google?.accounts?.id) return
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (response) => googleHandler.current?.(response.credential),
        context: 'signin',
        ux_mode: 'popup',
        auto_select: false,
      })
      googleContainer.current.innerHTML = ''
      window.google.accounts.id.renderButton(googleContainer.current, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: Math.min(360, googleContainer.current.clientWidth || 360) })
      setGoogleReady(true)
    }
    const script = document.getElementById('google-identity-services')
    if (window.google?.accounts?.id) renderGoogle()
    else {
      let googleScript = script
      if (!googleScript) {
        googleScript = document.createElement('script')
        googleScript.id = 'google-identity-services'
        googleScript.src = 'https://accounts.google.com/gsi/client'
        googleScript.async = true
        googleScript.defer = true
        document.head.appendChild(googleScript)
      }
      googleScript.addEventListener('load', renderGoogle)
      googleScript.addEventListener('error', () => { if (active) setError('Google Identity Services failed to load. Check the allowed JavaScript origin for this OAuth client.') }, { once: true })
    }
    return () => { active = false }
  }, [csrfToken])

  useEffect(() => {
    if (!hasApi || !FACEBOOK_APP_ID) return undefined
    let active = true
    const initializeFacebook = () => {
      if (!active || !window.FB) return
      window.FB.init({ appId: FACEBOOK_APP_ID, cookie: true, xfbml: false, version: FACEBOOK_GRAPH_VERSION })
      setFacebookReady(true)
    }
    if (window.FB) initializeFacebook()
    else {
      window.fbAsyncInit = initializeFacebook
      if (!document.getElementById('facebook-jssdk')) {
        const script = document.createElement('script')
        script.id = 'facebook-jssdk'
        script.src = 'https://connect.facebook.net/en_US/sdk.js'
        script.async = true
        script.defer = true
        script.addEventListener('error', () => { if (active) setError('Facebook sign-in could not load. Check the Meta app domain and app ID.') }, { once: true })
        document.head.appendChild(script)
      }
    }
    return () => { active = false }
  }, [])

  async function signInWithFacebook() {
    if (!window.FB) return setError('Facebook sign-in is still loading. Please try again in a moment.')
    setBusy(true)
    setError('')
    window.FB.login((response) => {
      if (!response?.authResponse?.accessToken) {
        setBusy(false)
        return setError('Facebook sign-in was cancelled.')
      }
      finishLogin('facebook', { accessToken: response.authResponse.accessToken })
    }, { scope: 'email,public_profile', return_scopes: true })
  }

  return <div className="grid min-h-screen place-items-center bg-[#F4F7FC] bg-[image:radial-gradient(900px_500px_at_90%_5%,rgba(37,99,235,.13),transparent_65%)] px-5 py-10 dark:bg-[#060D1A] dark:bg-[image:radial-gradient(900px_500px_at_90%_5%,rgba(20,184,166,.12),transparent_65%)]">
    <div className="w-full max-w-5xl">
      <a href="/" className="mb-6 inline-flex items-center gap-2 text-sm font-bold text-primary dark:text-white"><ArrowLeft size={17} />{pt('Back to portfolio', 'পোর্টফোলিওতে ফিরুন')}</a>
      <section className="grid overflow-hidden rounded-[2rem] border border-line bg-white shadow-lift dark:border-white/10 dark:bg-nightcard lg:grid-cols-[.88fr_1.12fr]">
        <div className="relative hidden min-h-[570px] flex-col justify-between overflow-hidden bg-primary p-10 text-white dark:bg-[#0B2924] lg:flex">
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full border border-white/10" />
          <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full border border-white/10" />
          <div className="relative">
            <a href="/" className="inline-flex items-center gap-3 font-display text-lg font-extrabold text-white"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/10 text-xl">B</span>BelalWebCreation</a>
            <p className="mt-16 text-xs font-extrabold uppercase tracking-[.2em] text-accent">Your project workspace</p>
            <h2 className="mt-4 max-w-sm font-display text-4xl font-extrabold leading-tight">One account for every project.</h2>
            <p className="mt-5 max-w-sm leading-relaxed text-white/70">{pt('Follow project progress, share details, and keep important updates together in one secure place.','প্রজেক্টের অগ্রগতি দেখুন, তথ্য শেয়ার করুন, গুরুত্বপূর্ণ আপডেট এক নিরাপদ জায়গায় রাখুন।')}</p>
          </div>
          <div className="relative grid gap-3 text-sm font-semibold text-white/85">
            <span className="inline-flex items-center gap-3"><ShieldCheck size={18} className="text-accent" />{pt('Secure Google and Facebook sign-in','নিরাপদ Google ও Facebook সাইন-ইন')}</span>
            <span className="inline-flex items-center gap-3"><BadgeCheck size={18} className="text-accent" />{pt('Admin and collaborator access by account role','অ্যাকাউন্টের ভূমিকা অনুযায়ী অ্যাডমিন ও সহযোগী অ্যাক্সেস')}</span>
          </div>
        </div>
        <div className="p-7 sm:p-10 lg:p-12">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-primary text-white dark:bg-accent dark:text-deep"><UserRound size={23} /></div>
          <p className="mt-6 text-xs font-extrabold uppercase tracking-[.2em] text-teal-700 dark:text-accent">{adminMode ? pt('Admin sign-in', 'অ্যাডমিন সাইন-ইন') : pt('Client & collaborator portal', 'ক্লায়েন্ট ও সহযোগী পোর্টাল')}</p>
          <h1 className="mt-2 font-display text-3xl font-extrabold text-primary dark:text-white sm:text-4xl">{adminMode ? pt('Sign in to admin', 'অ্যাডমিনে সাইন ইন করুন') : pt('Welcome to your workspace', 'আপনার ওয়ার্কস্পেসে স্বাগতম')}</h1>
          <p className="mt-3 max-w-lg leading-relaxed text-muted dark:text-slate-400">{pt('Sign in or create an account to manage your projects. We’ll open the right workspace for your account automatically.', 'প্রজেক্ট পরিচালনার জন্য সাইন ইন করুন বা অ্যাকাউন্ট খুলুন। আপনার অ্যাকাউন্টের সঠিক ওয়ার্কস্পেস স্বয়ংক্রিয়ভাবে খুলে যাবে।')}</p>
        {!hasApi && <p role="status" className="mt-5 rounded-2xl bg-amber-50 p-4 text-sm font-medium text-amber-900 dark:bg-amber-950/50 dark:text-amber-100">{import.meta.env.DEV ? <>The API is not connected. Set <code>VITE_API_URL</code> in the frontend build environment.</> : pt('Sign-in is temporarily unavailable. Please try again later.', 'সাইন-ইন সাময়িকভাবে বন্ধ আছে। পরে আবার চেষ্টা করুন।')}</p>}
        {hasApi && !GOOGLE_CLIENT_ID && <p role="status" className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm font-medium text-amber-900 dark:bg-amber-950/50 dark:text-amber-100">{import.meta.env.DEV ? <>Google sign-in is missing <code>VITE_GOOGLE_CLIENT_ID</code> in this frontend build.</> : pt('Google sign-in is temporarily unavailable.', 'Google সাইন-ইন সাময়িকভাবে বন্ধ আছে।')}</p>}
        {error && <p role="alert" className="mt-4 rounded-2xl bg-rose-50 p-3 text-sm font-semibold text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">{error}</p>}
          {adminMode && <form onSubmit={submitPassword} className="mt-7 grid gap-3" aria-label="Admin email and password sign-in">
            <label className="grid gap-1.5 text-sm font-bold text-primary dark:text-slate-200">Email
              <input required type="email" autoComplete="username" className="input" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="admin@example.com" /></label>
            <label className="grid gap-1.5 text-sm font-bold text-primary dark:text-slate-200">Password
              <input required type="password" autoComplete="current-password" className="input" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Your password" /></label>
            <button type="submit" disabled={busy || !hasApi} className="btn w-full justify-center bg-primary !py-3 text-white disabled:opacity-60 dark:bg-accent dark:text-deep">{busy ? pt('Signing in…','সাইন ইন হচ্ছে…') : pt('Sign in with password','পাসওয়ার্ড দিয়ে সাইন ইন')}</button>
            <p className="text-center text-xs font-semibold text-muted dark:text-slate-500">{pt('or continue with a social account below','অথবা নিচে সোশ্যাল অ্যাকাউন্ট দিয়ে চালিয়ে যান')}</p>
          </form>}
          <div className="mt-7 grid gap-3">
            {hasApi && GOOGLE_CLIENT_ID ? <div className="relative min-h-12">
              <div ref={googleContainer} className="flex min-h-12 justify-center" />
              {!googleReady && <div className="pointer-events-none absolute inset-0 grid place-items-center rounded-full border border-line text-sm font-semibold text-muted dark:border-white/10 dark:text-slate-400">{csrfToken ? pt('Loading Google sign-in…','Google সাইন-ইন লোড হচ্ছে…') : pt('Preparing secure sign-in…','নিরাপদ সাইন-ইন প্রস্তুত হচ্ছে…')}</div>}
            </div> : <button type="button" disabled className="btn w-full justify-center border border-line !py-3 text-muted opacity-70 dark:border-white/10"><Globe size={18} />{pt('Google sign-in is unavailable', 'Google সাইন-ইন এখন পাওয়া যাচ্ছে না')}</button>}
            <button type="button" onClick={signInWithFacebook} disabled={!hasApi || !FACEBOOK_APP_ID || busy || !csrfToken || !facebookReady} className="btn w-full justify-center bg-[#1877F2] !py-3 text-white hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"><Facebook size={18} fill="currentColor" />{pt('Continue with Facebook', 'Facebook দিয়ে চালিয়ে যান')}</button>
          </div>
          <div className="mt-6 flex items-start gap-3 rounded-2xl bg-slate-50 p-4 text-sm leading-relaxed text-muted dark:bg-nightelev dark:text-slate-400"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-teal-700 dark:text-accent" /><p>{pt('Use your Google account to open the workspace linked to it. Admin access is assigned automatically to the configured admin email.','আপনার Google অ্যাকাউন্ট দিয়ে সংযুক্ত ওয়ার্কস্পেস খুলুন। নির্ধারিত অ্যাডমিন ইমেইলে অ্যাডমিন অ্যাক্সেস স্বয়ংক্রিয়ভাবে দেওয়া হয়।')}</p></div>
          <div className="mt-6 border-t border-line pt-5 text-sm leading-relaxed text-muted dark:border-white/10 dark:text-slate-500">{pt('Want to work with the studio? ','স্টুডিওর সঙ্গে কাজ করতে চান? ')}<a className="font-bold text-primary underline decoration-accent decoration-2 underline-offset-4 dark:text-white" href="/coworker/apply">{pt('Apply as a collaborator','সহযোগী হিসেবে আবেদন করুন')}</a>{pt('. CV and portfolio evidence are reviewed before access is approved.','। অ্যাক্সেস অনুমোদনের আগে CV ও পোর্টফোলিও যাচাই করা হয়।')}</div>
        </div>
      </section>
      <p className="mt-5 text-center text-xs text-muted dark:text-slate-500">{pt('Your account details are used to manage your project workspace.','আপনার অ্যাকাউন্টের তথ্য প্রজেক্ট ওয়ার্কস্পেস পরিচালনায় ব্যবহৃত হয়।')}</p>
    </div>
  </div>
}
function SignedOutNotice({ next }) {
  return <section className="card max-w-2xl !p-7 sm:!p-9">
    <div className="grid h-12 w-12 place-items-center rounded-2xl bg-accent/15 text-teal-700 dark:text-accent"><UserRound size={22} /></div>
    <h2 className="mt-5 font-display text-2xl font-extrabold text-primary dark:text-white">{pt('Sign in to continue','চালিয়ে যেতে সাইন ইন করুন')}</h2>
    <p className="mt-2 leading-relaxed text-muted dark:text-slate-400">{pt('Use Google or Facebook to open your client or collaborator account.','ক্লায়েন্ট বা সহযোগী অ্যাকাউন্ট খুলতে Google বা Facebook ব্যবহার করুন।')}</p>
    <a href={`/login?next=${encodeURIComponent(next)}`} className="btn mt-5 w-fit bg-primary text-white dark:bg-accent dark:text-deep">{pt('Go to sign in','সাইন ইনে যান')}<ArrowRight size={16} /></a>
  </section>
}

function ClientDashboard({ user, onLogout }) {
  const [projects, setProjects] = useState([])
  const [service, setService] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [decisionId, setDecisionId] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    apiFetch('/api/v1/portal/client/projects', { auth: true }).then((data) => { if (active) setProjects(data) }).catch((requestError) => { if (active) setError(requestError.message) })
    return () => { active = false }
  }, [])
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('')
    try {
      const item = await apiFetch('/api/v1/portal/client/projects', { method: 'POST', body: { service, brief: message }, auth: true })
      setProjects((current) => [item, ...current])
      setService(''); setMessage(''); setNotice('Your project request was sent to the site administrator.')
    } catch (requestError) { setError(requestError.message) }
    finally { setBusy(false) }
  }
  async function decideProject(project, decision) {
    setDecisionId(project._id); setError(''); setNotice('')
    try {
      const updated = await apiFetch(`/api/v1/portal/client/projects/${project._id}/decision`, { method: 'PATCH', body: { decision }, auth: true })
      setProjects((current) => current.map((item) => item._id === updated._id ? updated : item))
      setNotice(decision === 'approved' ? 'Quote approved. The admin has been notified.' : 'Quote declined. The admin has been notified.')
    } catch (requestError) { setError(requestError.message) }
    finally { setDecisionId('') }
  }
  const statusStyle = (status) => ['approved', 'completed'].includes(status) ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-300' : status === 'declined' ? 'bg-rose-100 text-rose-800 dark:bg-rose-400/10 dark:text-rose-300' : ['in_progress', 'review'].includes(status) ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-400/10 dark:text-amber-300'
  return <PortalShell user={user} title={`Welcome, ${user.name || 'there'}`} subtitle="Send a project brief and follow its progress from your account." onLogout={onLogout}>
    <div className="grid gap-6 lg:grid-cols-[1.15fr_.85fr]">
      <section className="card !p-6 sm:!p-8">
        <div className="flex items-start gap-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-secondary to-accent text-white"><Briefcase size={22} /></span>
          <div><h2 className="font-display text-xl font-extrabold text-primary dark:text-white">Start a project</h2><p className="mt-1 text-sm leading-relaxed text-muted dark:text-slate-400">Share your project brief. You can review the quote and follow progress here.</p></div>
        </div>
        <form onSubmit={submit} className="mt-6 grid gap-4">
          <label className="grid gap-2 text-sm font-bold text-primary dark:text-slate-200">Service
            <select className="input" value={service} onChange={(event) => setService(event.target.value)}>
              <option value="">Choose a service (optional)</option>
              <option>Business website</option><option>E-commerce website</option><option>News portal</option><option>Admin dashboard</option><option>Custom web application</option><option>Other</option>
            </select>
          </label>
          <label className="grid gap-2 text-sm font-bold text-primary dark:text-slate-200">Project brief
            <textarea required minLength={20} maxLength={5000} rows={6} className="input resize-y" placeholder="What would you like to build? Include your goals and key requirements." value={message} onChange={(event) => setMessage(event.target.value)} />
          </label>
          {error && <p role="alert" className="text-sm font-semibold text-rose-600 dark:text-rose-300">{error}</p>}
          {notice && <p role="status" className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">{notice}</p>}
          <button disabled={busy} className="btn w-fit bg-primary text-white dark:bg-accent dark:text-deep disabled:opacity-60">{busy ? 'Sending…' : 'Send project brief'}<Send size={16} /></button>
        </form>
      </section>
      <section id="my-projects" className="card scroll-mt-6 !p-6 sm:!p-8">
        <div className="flex items-center gap-3"><Clock3 size={20} className="text-accent" /><h2 className="font-display text-xl font-extrabold text-primary dark:text-white">Your projects</h2></div>
        {projects.length ? <div className="mt-5 grid gap-3">{projects.map((item) => <article key={item._id} className="rounded-2xl border border-line p-4 dark:border-white/10">
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-bold text-muted dark:text-slate-400">{item.reference} · {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : 'Just now'}</span><span className={`rounded-full px-3 py-1 text-xs font-extrabold ${statusStyle(item.status)}`}>{(item.status || 'requested').replace('_', ' ')}</span></div>
          <p className="mt-3 text-sm font-bold text-primary dark:text-white">{item.title}</p>{item.service && <p className="mt-1 text-xs text-muted">{item.service}</p>}<p className="mt-2 line-clamp-4 whitespace-pre-wrap text-sm leading-relaxed text-muted dark:text-slate-300">{item.brief}</p>
          {item.quoteAmount !== null && item.quoteAmount !== undefined && <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm dark:bg-nightelev"><b>Quote: {item.quoteCurrency} {Number(item.quoteAmount).toLocaleString()}</b>{item.quoteNote && <p className="mt-1 text-muted">{item.quoteNote}</p>}</div>}
          {item.targetDate && <p className="mt-2 text-xs text-muted">Target delivery: {new Date(item.targetDate).toLocaleDateString()}</p>}
          {item.adminNote && <p className="mt-2 text-xs text-muted">Update: {item.adminNote}</p>}
          {item.status === 'quoted' && <div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={decisionId === item._id} onClick={() => decideProject(item, 'approved')} className="rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-60">Approve quote</button><button type="button" disabled={decisionId === item._id} onClick={() => decideProject(item, 'declined')} className="rounded-full border border-line px-3 py-1.5 text-xs font-bold disabled:opacity-60 dark:border-white/10">Decline</button></div>}
        </article>)}</div> : <div className="mt-5 rounded-2xl bg-slate-50 p-5 text-sm leading-relaxed text-muted dark:bg-nightelev dark:text-slate-400">No project requests yet. Send a brief and it will show here.</div>}
        <a href="/coworker/apply" className="mt-6 inline-flex items-center gap-2 text-sm font-extrabold text-secondary dark:text-accent">Interested in joining as a collaborator?<ArrowRight size={16} /></a>
      </section>
    </div>
  </PortalShell>
}

function CoworkerApplicationForm({ application, onSubmitted }) {
  const [specialty, setSpecialty] = useState(application?.specialty || 'frontend-developer')
  const [customSpecialty, setCustomSpecialty] = useState(application?.customSpecialty || '')
  const [portfolioUrl, setPortfolioUrl] = useState(application?.portfolioUrl || '')
  const [summary, setSummary] = useState(application?.summary || '')
  const [availability, setAvailability] = useState(application?.availability || '')
  const [cvFile, setCvFile] = useState(null)
  const [proofFile, setProofFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const existingCv = application?.documents?.find((document) => document.kind === 'cv')
  const existingProof = application?.documents?.find((document) => document.kind === 'proof')

  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('')
    try {
      if (!cvFile && !existingCv) throw new Error('Add your CV as a PDF file.')
      if (!proofFile && !existingProof && !portfolioUrl.trim()) throw new Error('Add a portfolio URL or a PDF/JPG/PNG work sample.')
      const saved = await apiFetch('/api/v1/portal/coworker/applications', { method: 'POST', auth: true, body: { specialty, customSpecialty, portfolioUrl, summary, availability } })
      const applicationId = saved.application.id
      if (cvFile) await apiUpload(`/api/v1/portal/coworker/applications/${applicationId}/documents/cv`, cvFile)
      if (proofFile) await apiUpload(`/api/v1/portal/coworker/applications/${applicationId}/documents/proof`, proofFile)
      const result = await apiFetch(`/api/v1/portal/coworker/applications/${applicationId}/submit`, { method: 'POST', auth: true })
      onSubmitted(result.application)
    } catch (requestError) { setError(requestError.message || 'Could not submit your application.') }
    finally { setBusy(false) }
  }

  return <section className="card max-w-4xl !p-6 sm:!p-9">
    <div className="flex items-start gap-4"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary text-white dark:bg-accent dark:text-deep"><Briefcase size={22} /></span><div><h2 className="font-display text-xl font-extrabold text-primary dark:text-white">Collaborator application</h2><p className="mt-1 text-sm leading-relaxed text-muted dark:text-slate-400">Tell the admin what you do and attach a CV plus a portfolio link or a work sample. Your documents are visible only to you and authorized admins.</p></div></div>
    <form onSubmit={submit} className="mt-7 grid gap-5 sm:grid-cols-2">
      <label className="grid gap-2 text-sm font-bold text-primary dark:text-slate-200">Primary skill
        <select className="input" value={specialty} onChange={(event) => setSpecialty(event.target.value)}><option value="frontend-developer">Frontend developer</option><option value="video-editor">Video editor</option><option value="other">Other specialty</option></select>
      </label>
      {specialty === 'other' && <label className="grid gap-2 text-sm font-bold text-primary dark:text-slate-200">Describe your specialty<input required maxLength={80} className="input" value={customSpecialty} onChange={(event) => setCustomSpecialty(event.target.value)} placeholder="For example: motion designer" /></label>}
      <label className="grid gap-2 text-sm font-bold text-primary dark:text-slate-200">Portfolio or work profile URL <span className="font-normal text-muted">Optional if you upload a work sample</span><input type="url" inputMode="url" className="input" value={portfolioUrl} onChange={(event) => setPortfolioUrl(event.target.value)} placeholder="https://…" /></label>
      <label className="grid gap-2 text-sm font-bold text-primary dark:text-slate-200">Availability <span className="font-normal text-muted">Optional</span><input maxLength={120} className="input" value={availability} onChange={(event) => setAvailability(event.target.value)} placeholder="Hours per week or preferred schedule" /></label>
      <label className="grid gap-2 text-sm font-bold text-primary dark:text-slate-200 sm:col-span-2">Experience and what you can contribute
        <textarea required minLength={40} maxLength={4000} rows={6} className="input resize-y" value={summary} onChange={(event) => setSummary(event.target.value)} placeholder="Describe relevant experience, tools, and the kind of work you want to take on." />
      </label>
      <label className="grid gap-2 text-sm font-bold text-primary dark:text-slate-200">CV <span className="font-normal text-muted">PDF, up to 6 MB</span>
        <span className="flex min-h-12 items-center gap-3 rounded-2xl border border-line bg-slate-50 px-4 py-3 text-sm dark:border-white/10 dark:bg-nightelev"><Upload size={17} className="shrink-0 text-accent" /><input required={!existingCv} type="file" accept="application/pdf,.pdf" className="min-w-0 text-xs font-medium" onChange={(event) => setCvFile(event.target.files?.[0] || null)} /></span>
        {existingCv && <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Current file: {existingCv.filename}</span>}
      </label>
      <label className="grid gap-2 text-sm font-bold text-primary dark:text-slate-200">Work sample <span className="font-normal text-muted">PDF, JPG or PNG, up to 6 MB. Optional if you provide a portfolio URL.</span>
        <span className="flex min-h-12 items-center gap-3 rounded-2xl border border-line bg-slate-50 px-4 py-3 text-sm dark:border-white/10 dark:bg-nightelev"><FileText size={17} className="shrink-0 text-accent" /><input type="file" accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" className="min-w-0 text-xs font-medium" onChange={(event) => setProofFile(event.target.files?.[0] || null)} /></span>
        {existingProof && <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Current file: {existingProof.filename}</span>}
      </label>
      <div className="rounded-2xl bg-slate-50 p-4 text-xs leading-relaxed text-muted dark:bg-nightelev dark:text-slate-400 sm:col-span-2"><ShieldCheck size={16} className="mr-1 inline text-accent" />Applications are reviewed by the main admin. A coworker dashboard appears only after approval. Government ID documents are not requested.</div>
      {error && <p role="alert" className="text-sm font-semibold text-rose-600 dark:text-rose-300 sm:col-span-2">{error}</p>}
      <div className="flex flex-wrap gap-3 sm:col-span-2"><button disabled={busy} className="btn w-fit bg-primary text-white dark:bg-accent dark:text-deep disabled:opacity-60">{busy ? 'Submitting…' : 'Submit for review'}<Send size={16} /></button><a href="/coworker" className="btn w-fit border border-line dark:border-white/10">Cancel</a></div>
    </form>
  </section>
}

async function apiUpload(path, file) {
  if (!hasApi) throw new Error('Backend upload is not configured.')
  if (file.size > 6 * 1024 * 1024) throw new Error('Each document must be smaller than 6 MB.')
  if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type) || (path.endsWith('/cv') && file.type !== 'application/pdf')) throw new Error('Choose a PDF CV and a PDF/JPG/PNG work sample.')
  const send = () => fetch(`${API_URL}${path}`, { method: 'PUT', credentials: 'include', headers: { 'Content-Type': file.type, 'X-File-Name': encodeURIComponent(file.name), Authorization: `Bearer ${getToken()}` }, body: file })
  let response = await send()
  if (response.status === 401 && await restoreSession()) response = await send()
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || `Upload failed (${response.status}).`)
  return data
}

function CoworkerDashboard({ user, onLogout }) {
  const [application, setApplication] = useState(null)
  const [assignments, setAssignments] = useState([])
  const [taskEdits, setTaskEdits] = useState({})
  const [updatingTask, setUpdatingTask] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const data = await apiFetch('/api/v1/portal/coworker/applications/me', { auth: true })
        if (active) setApplication(data.application)
        if ((data.application?.status || user.coworkerStatus) === 'approved') {
          const dashboard = await apiFetch('/api/v1/portal/coworker/dashboard', { auth: true })
          if (active) setAssignments(dashboard.assignments || [])
        }
      } catch (requestError) { if (active) setError(requestError.message) }
      finally { if (active) setLoading(false) }
    })()
    return () => { active = false }
  }, [])
  const status = application?.status || user.coworkerStatus || 'not_applied'
  const approved = status === 'approved'
  async function updateTask(task) {
    const edit = taskEdits[task._id] || { status: task.status, coworkerNote: task.coworkerNote || '', deliverableUrl: task.deliverableUrl || '' }
    setUpdatingTask(task._id); setError('')
    try {
      const updated = await apiFetch(`/api/v1/portal/coworker/tasks/${task._id}`, { method: 'PATCH', body: edit, auth: true })
      setAssignments((current) => current.map((item) => item._id === updated._id ? { ...item, ...updated } : item))
      setTaskEdits((current) => ({ ...current, [task._id]: { status: updated.status, coworkerNote: updated.coworkerNote || '', deliverableUrl: updated.deliverableUrl || '' } }))
    } catch (requestError) { setError(requestError.message) }
    finally { setUpdatingTask('') }
  }
  if (loading) return <LoadingPage message="Loading your collaborator workspace…" />
  return <PortalShell user={user} workspace="coworker" title={approved ? 'Collaborator workspace' : 'Collaborator application'} subtitle={approved ? `Your approved specialty: ${user.coworkerSpecialty || roleLabel(application?.specialty)}.` : 'Track your application and complete the next step when you are ready.'} onLogout={onLogout}>
    {error && <p role="alert" className="mb-5 rounded-2xl bg-rose-50 p-4 text-sm font-semibold text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">{error}</p>}
    {approved ? <div className="grid gap-5 lg:grid-cols-3">
      <section className="card !p-6 lg:col-span-2 sm:!p-8"><div className="flex items-start gap-4"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300"><BadgeCheck size={23} /></span><div><p className="text-xs font-extrabold uppercase tracking-[.18em] text-emerald-700 dark:text-emerald-300">Approved collaborator</p><h2 className="mt-2 font-display text-2xl font-extrabold text-primary dark:text-white">Welcome to the team, {user.name}.</h2><p className="mt-3 max-w-2xl leading-relaxed text-muted dark:text-slate-400">Your access is active. The workspace is ready for your {user.coworkerSpecialty || 'specialty'} collaboration.</p></div></div>
        <div className="mt-7 grid gap-4 sm:grid-cols-2"><div className="rounded-2xl border border-line p-5 dark:border-white/10"><p className="text-xs font-bold uppercase tracking-wider text-muted">Role</p><p className="mt-2 font-display text-lg font-extrabold text-primary dark:text-white">{user.coworkerSpecialty || roleLabel(application?.specialty)}</p></div><div className="rounded-2xl border border-line p-5 dark:border-white/10"><p className="text-xs font-bold uppercase tracking-wider text-muted">Account</p><p className="mt-2 break-all font-semibold text-primary dark:text-white">{user.email}</p></div></div>
      </section>
      <section className="card !p-6 sm:!p-8"><div className="flex items-center gap-3"><Briefcase size={20} className="text-accent" /><h2 className="font-display text-lg font-extrabold text-primary dark:text-white">Work queue</h2></div>
        {assignments.length ? <div className="mt-5 grid gap-4">{assignments.map((task) => {
          const edit = taskEdits[task._id] || { status: task.status, coworkerNote: task.coworkerNote || '', deliverableUrl: task.deliverableUrl || '' }
          return <article key={task._id} className="rounded-2xl border border-line p-4 dark:border-white/10">
            <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-bold text-primary dark:text-white">{task.title}</h3>{task.project && <p className="mt-1 text-xs font-semibold text-secondary dark:text-accent">{task.project.reference} · {task.project.title}</p>}</div><span className="rounded-full bg-accent/15 px-3 py-1 text-xs font-bold">{task.status.replace('_', ' ')}</span></div>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-muted dark:text-slate-300">{task.description}</p>
            {task.dueAt && <p className="mt-2 text-xs font-semibold text-muted">Due {new Date(task.dueAt).toLocaleDateString()}</p>}
            <div className="mt-4 grid gap-3">
              <label className="grid gap-1 text-xs font-bold text-muted">Progress<select className="input !py-2.5" value={edit.status} onChange={(event) => setTaskEdits((current) => ({ ...current, [task._id]: { ...edit, status: event.target.value } }))}><option value="assigned">Assigned</option><option value="in_progress">In progress</option><option value="review">Ready for review</option><option value="completed">Completed</option><option value="blocked">Blocked</option></select></label>
              <label className="grid gap-1 text-xs font-bold text-muted">Update<textarea rows={2} maxLength={1500} className="input resize-y" value={edit.coworkerNote} onChange={(event) => setTaskEdits((current) => ({ ...current, [task._id]: { ...edit, coworkerNote: event.target.value } }))} placeholder="Progress note for the admin" /></label>
              <label className="grid gap-1 text-xs font-bold text-muted">Deliverable link<input type="url" className="input" value={edit.deliverableUrl} onChange={(event) => setTaskEdits((current) => ({ ...current, [task._id]: { ...edit, deliverableUrl: event.target.value } }))} placeholder="https://…" /></label>
              <button type="button" disabled={updatingTask === task._id} onClick={() => updateTask(task)} className="btn w-fit bg-primary !px-4 !py-2 text-sm text-white disabled:opacity-60 dark:bg-accent dark:text-deep">{updatingTask === task._id ? 'Saving…' : 'Save progress'}</button>
            </div>
          </article>
        })}</div> : <div className="mt-5 rounded-2xl bg-slate-50 p-5 text-sm leading-relaxed text-muted dark:bg-nightelev dark:text-slate-400">No tasks have been assigned yet. New work will appear here.</div>}
      </section>
    </div> : <section className="card max-w-3xl !p-6 sm:!p-9">
      <div className={`grid h-12 w-12 place-items-center rounded-2xl ${status === 'pending' ? 'bg-amber-100 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300' : status === 'rejected' ? 'bg-rose-100 text-rose-700 dark:bg-rose-400/10 dark:text-rose-300' : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300'}`}>{status === 'pending' ? <Clock3 size={22} /> : status === 'rejected' ? <UserRound size={22} /> : <Briefcase size={22} />}</div>
      <h2 className="mt-5 font-display text-2xl font-extrabold text-primary dark:text-white">{status === 'pending' ? 'Application under review' : status === 'rejected' ? 'Application needs another pass' : 'Become a collaborator'}</h2>
      <p className="mt-3 max-w-2xl leading-relaxed text-muted dark:text-slate-400">{status === 'pending' ? 'The main admin is reviewing your CV and work evidence. This page will show your collaborator dashboard after approval.' : status === 'rejected' ? (application?.reviewNote || 'Your application was not approved this time. Update your details and apply again when you are ready.') : 'Apply as a frontend developer, video editor, or another specialist. Your account remains a client account while the application is reviewed.'}</p>
      {application?.specialty && <p className="mt-4 text-sm font-bold text-primary dark:text-white">Applied role: {application.customSpecialty || roleLabel(application.specialty)}</p>}
      {status !== 'pending' && <a href="/coworker/apply" className="btn mt-6 w-fit bg-primary text-white dark:bg-accent dark:text-deep">{status === 'rejected' ? 'Update and apply again' : 'Start an application'}<ArrowRight size={16} /></a>}
    </section>}
  </PortalShell>
}

function CoworkerApplicationPage({ user, onLogout }) {
  const [application, setApplication] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    apiFetch('/api/v1/portal/coworker/applications/me', { auth: true }).then((data) => { if (active) setApplication(data.application) }).catch((requestError) => { if (active) setError(requestError.message) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  if (loading) return <LoadingPage message="Preparing your application…" />
  if (['pending', 'approved'].includes(application?.status || user.coworkerStatus)) return <CoworkerDashboard user={user} onLogout={onLogout} />
  return <PortalShell user={user} workspace="coworker" title="Apply to collaborate" subtitle="Submit your work profile for admin review. CV and portfolio evidence are required before you can join the collaborator workspace." onLogout={onLogout}>
    {error && <p role="alert" className="mb-5 rounded-2xl bg-rose-50 p-4 text-sm font-semibold text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">{error}</p>}
    <CoworkerApplicationForm application={application?.status === 'draft' ? application : null} onSubmitted={(next) => { setApplication(next); location.assign('/coworker') }} />
  </PortalShell>
}

export default function PortalApp() {
  const { user, setUser, ready, sessionError } = useAccountSession()
  const path = location.pathname.replace(/\/+$/, '') || '/login'
  useEffect(() => { document.documentElement.classList.toggle('dark', localStorage.getItem('theme') !== 'light') }, [])
  useEffect(() => {
    document.title = path === '/login' || path === '/signup' ? 'Sign in — BelalWebCreation' : path.startsWith('/coworker') ? 'Collaborator workspace — BelalWebCreation' : 'Client portal — BelalWebCreation'
  }, [path])
  async function logout() {
    if (hasApi) await apiFetch('/api/v1/auth/logout', { method: 'POST' }).catch(() => {})
    clearSession(); setUser(null); location.assign('/login')
  }
  if (!ready) return <LoadingPage />
  if (path === '/login' || path === '/signup') {
    if (user) {
      const destination = user.accountType === 'admin' ? '/admin' : user.accountType === 'coworker' || ['pending', 'approved'].includes(user.coworkerStatus) ? '/coworker' : '/client'
      location.replace(destination)
      return <LoadingPage message="Opening your account…" />
    }
    return <LoginPage />
  }
  if (!user) return <div className="min-h-screen bg-[#F4F7FC] px-5 py-12 dark:bg-night"><div className="mx-auto max-w-7xl"><a href="/" className="mb-7 inline-flex items-center gap-2 text-sm font-bold text-primary dark:text-white"><ArrowLeft size={17} />Back to portfolio</a>{sessionError && <p role="alert" className="mb-5 text-sm text-rose-600">{sessionError}</p>}<SignedOutNotice next={path} /></div></div>
  if (user.accountType === 'admin') { location.replace('/admin'); return <LoadingPage message="Opening admin dashboard…" /> }
  if (user.accountType === 'coworker' && path.startsWith('/client')) { location.replace('/coworker'); return <LoadingPage message="Opening your collaborator workspace…" /> }
  if (path === '/client' || path === '/client/dashboard') return <ClientDashboard user={user} onLogout={logout} />
  if (path === '/coworker/apply') return <CoworkerApplicationPage user={user} onLogout={logout} />
  if (path.startsWith('/coworker')) return <CoworkerDashboard user={user} onLogout={logout} />
  return <ClientDashboard user={user} onLogout={logout} />
}
