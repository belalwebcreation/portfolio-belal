import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowRight, ChevronLeft, ChevronRight, ExternalLink, Facebook, Github, Globe,
  Linkedin, MapPin, Maximize, MessageCircle, Monitor, RefreshCw, Smartphone,
  Tablet, Users, X,
} from 'lucide-react'
import {
  site, services as seedServices, projects as seedProjects,
  demos as seedDemos, skills as seedSkills, timeline, blogPosts as seedBlog,
  testimonials as seedTestimonials,
} from './data/content.js'
import { apiFetch, clearSession, getToken, getUser, hasApi, restoreSession, setSession } from './lib/api.js'
import BelalWebAI from './components/BelalWebAI.jsx'
import { useDialogFocus } from './lib/useDialogFocus.js'
import ProjectSitePreview from './components/ProjectSitePreview.jsx'
import './styles/earth-world.css'

// Pure single-mode realistic 3D home: EarthHome (HUD + drawer) is lazy, and
// it lazy-loads World3D in turn, so three.js never blocks first paint.
// There is no classic/flat rendering and no Play Mode toggle.
const EarthHome = lazy(() => import('./game/EarthHome.jsx'))

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || ''
const SIGN_IN_PROMPT_KEY = 'portfolio-google-signin-dismissed'
const t = (value, lang) => value?.[lang] ?? value?.en ?? ''
const coworkerInitials = (name) => String(name || 'C').trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || 'C'

function GooglePromptButton({ lang, onSignedIn }) {
  const container = useRef(null)
  const signedInHandler = useRef(onSignedIn)
  const [csrfToken, setCsrfToken] = useState('')
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  signedInHandler.current = onSignedIn

  useEffect(() => {
    let active = true
    apiFetch('/api/v1/auth/csrf')
      .then((data) => { if (active) setCsrfToken(data.csrfToken) })
      .catch((requestError) => { if (active) setError(requestError.message || 'Could not prepare secure sign-in.') })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!csrfToken || !GOOGLE_CLIENT_ID) return undefined
    let active = true
    const renderGoogle = () => {
      if (!active || !container.current || !window.google?.accounts?.id) return
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        context: 'signin',
        ux_mode: 'popup',
        auto_select: false,
        callback: async ({ credential } = {}) => {
          if (!credential) {
            setError('Google sign-in was cancelled. Please try again.')
            return
          }
          setBusy(true)
          setError('')
          try {
            const data = await apiFetch('/api/v1/auth/oauth/google', { method: 'POST', body: { credential, csrfToken } })
            setSession(data.accessToken, data.user)
            signedInHandler.current?.(data.user)
          } catch (requestError) {
            setError(requestError.message || 'Google sign-in could not be completed.')
          } finally {
            setBusy(false)
          }
        },
      })
      container.current.innerHTML = ''
      window.google.accounts.id.renderButton(container.current, {
        theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with',
        width: Math.min(400, container.current.clientWidth || 280), locale: lang === 'bn' ? 'bn' : 'en',
      })
      setReady(true)
    }
    let script = document.getElementById('google-identity-services')
    if (window.google?.accounts?.id) renderGoogle()
    else {
      if (!script) {
        script = document.createElement('script')
        script.id = 'google-identity-services'
        script.src = 'https://accounts.google.com/gsi/client'
        script.async = true
        script.defer = true
        document.head.appendChild(script)
      }
      script.addEventListener('load', renderGoogle)
      script.addEventListener('error', () => { if (active) setError('Google sign-in could not load. Check the allowed website origin in Google Cloud.') }, { once: true })
    }
    return () => { active = false }
  }, [csrfToken, lang])

  return <>
    <div className="signin-prompt__google-wrap" aria-label={lang === 'bn' ? 'Google দিয়ে সাইন ইন' : 'Sign in with Google'} aria-busy={busy}>
      <div ref={container} className="signin-prompt__google" />
      {(!ready || busy) && <span className="signin-prompt__google-loading">{busy ? (lang === 'bn' ? 'সাইন ইন হচ্ছে…' : 'Signing in…') : error ? (lang === 'bn' ? 'সাইন-ইন এখন প্রস্তুত নয়' : 'Sign-in is temporarily unavailable') : (lang === 'bn' ? 'Google সাইন-ইন প্রস্তুত হচ্ছে…' : 'Preparing Google sign-in…')}</span>}
    </div>
    {error && <p className="signin-prompt__error" role="alert">{error}</p>}
  </>
}

function SignInPrompt({ lang, onDismiss, onSignedIn }) {
  return <aside className="signin-prompt" aria-label={lang === 'bn' ? 'Google দিয়ে সাইন ইন' : 'Sign in with Google'}>
    <button type="button" className="signin-prompt__close" aria-label={lang === 'bn' ? 'বার্তা বন্ধ করুন' : 'Dismiss sign-in suggestion'} onClick={onDismiss}><X size={15} /></button>
    <span className="signin-prompt__eyebrow">{lang === 'bn' ? 'আপনার ক্লায়েন্ট পোর্টাল' : 'YOUR CLIENT PORTAL'}</span>
    <p>{lang === 'bn' ? 'প্রজেক্টের আপডেট এক জায়গায় রাখুন।' : 'Keep your project updates in one place.'}</p>
    <GooglePromptButton lang={lang} onSignedIn={onSignedIn} />
    <a className="signin-prompt__fallback" href="/login" onClick={onDismiss}>{lang === 'bn' ? 'সব সাইন-ইন অপশন' : 'More sign-in options'}<ArrowRight size={14} /></a>
  </aside>
}


function ProjectPreviewDialog({ project, lang, onClose, onPrev, onNext }) {
  const [reloadKey, setReloadKey] = useState(0)
  const [viewport, setViewport] = useState(() => (typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches ? 'mobile' : 'desktop'))
  const windowRef = useDialogFocus(onClose)
  const live = project.liveUrl || project.live
  const title = t(project.title, lang) || 'Project preview'
  let host = ''
  try { host = new URL(live).hostname } catch { /* invalid URLs are handled by the preview fallback */ }

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    const onKey = (event) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'ArrowLeft') onPrev?.()
      if (event.key === 'ArrowRight') onNext?.()
    }
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    // Phone Back closes the preview instead of leaving the site.
    if (!window.history.state?.bwPreview) window.history.pushState({ bwPreview: true }, '')
    const onPop = () => onClose()
    window.addEventListener('popstate', onPop)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('popstate', onPop)
      if (window.history.state?.bwPreview) window.history.back()
    }
  }, [onClose, onPrev, onNext])

  const viewports = [
    ['desktop', Monitor, lang === 'bn' ? 'ডেস্কটপ' : 'Desktop'],
    ['tablet', Tablet, lang === 'bn' ? 'ট্যাবলেট' : 'Tablet'],
    ['mobile', Smartphone, lang === 'bn' ? 'মোবাইল' : 'Mobile'],
  ]

  return createPortal(<div className="project-preview-dialog" role="dialog" aria-modal="true" aria-label={lang === 'bn' ? `${title} প্রজেক্ট প্রিভিউ` : `${title} project preview`} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="project-preview-dialog__window" ref={windowRef}>
      <header className="project-preview-dialog__bar">
        <div className="project-preview-dialog__tab">
          <span className="project-preview-dialog__tab-mark">BW</span>
          <span className="project-preview-dialog__tab-copy"><strong>{title}</strong><small>{host || (lang === 'bn' ? 'প্রিভিউ লোড হচ্ছে' : 'Loading preview')}</small></span>
        </div>
        <div className="project-preview-dialog__viewports" role="group" aria-label={lang === 'bn' ? 'ভিউপোর্ট' : 'Viewport'}>
          {viewports.map(([key, Icon, label]) => <button type="button" key={key} aria-pressed={viewport === key} className={viewport === key ? 'is-selected' : ''} onClick={() => setViewport(key)}><Icon size={15} />{label}</button>)}
        </div>
        <div className="project-preview-dialog__actions">
          {onPrev && <button type="button" className="project-preview-dialog__step" onClick={onPrev} aria-label={lang === 'bn' ? 'আগের প্রজেক্ট' : 'Previous project'}><ChevronLeft size={16} /></button>}
          {onNext && <button type="button" className="project-preview-dialog__step" onClick={onNext} aria-label={lang === 'bn' ? 'পরের প্রজেক্ট' : 'Next project'}><ChevronRight size={16} /></button>}
          <button type="button" onClick={() => setReloadKey((value) => value + 1)} aria-label={lang === 'bn' ? 'প্রিভিউ রিফ্রেশ' : 'Refresh preview'}><RefreshCw size={16} />{lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</button>
          <button type="button" className="project-preview-dialog__fullscreen" onClick={() => windowRef.current?.requestFullscreen?.().catch(() => {})} aria-label={lang === 'bn' ? 'ফুলস্ক্রিন' : 'Fullscreen'}><Maximize size={16} /></button>
          <a href={live} target="_blank" rel="noreferrer" aria-label={lang === 'bn' ? 'নতুন ট্যাবে খুলুন' : 'Open site in a new tab'}><ExternalLink size={16} />{lang === 'bn' ? 'নতুন ট্যাব' : 'Open site'}</a>
          <button type="button" className="project-preview-dialog__close" onClick={onClose} aria-label={lang === 'bn' ? 'প্রিভিউ বন্ধ করুন' : 'Close preview'}><X size={17} /><span>{lang === 'bn' ? 'ফিরে যান' : 'Back'}</span></button>
        </div>
      </header>
      <div className="project-preview-dialog__body">
        <div className={`project-preview-dialog__frame project-preview-dialog__frame--${viewport}`}>
          <ProjectSitePreview key={`${live}-${reloadKey}`} className="project-preview-dialog__site" src={live} title={title} interactive loading="eager" />
        </div>
      </div>
      <footer className="project-preview-dialog__note"><p>{lang === 'bn' ? 'ওয়েবসাইটটি যদি embedded preview বন্ধ রাখে, নতুন ট্যাবে খুলে দেখুন।' : 'If this website blocks embedded previews, use “Open site” to view it in a new tab.'}</p><span>{lang === 'bn' ? 'Portfolio preview' : 'Portfolio preview'}</span></footer>
    </section>
  </div>, document.body)
}


function CoworkerAvatar({ coworker, size = 'h-11 w-11 text-sm' }) {
  const numeric = typeof size === 'number'
  const style = numeric ? { width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.36)) } : undefined
  const sizeClass = numeric ? '' : size
  return coworker.avatarUrl
    ? <img src={coworker.avatarUrl} alt={coworker.name} loading="lazy" style={style} className={`${sizeClass} shrink-0 rounded-full object-cover ring-2 ring-accent/30`} />
    : <span style={style} className={`${sizeClass} grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-secondary to-accent font-display font-extrabold text-white ring-2 ring-accent/30`}>{coworkerInitials(coworker.name)}</span>
}
function CoworkerProfileModal({ coworker, projects, lang, onClose }) {
  const dialogRef = useDialogFocus(onClose)
  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = '' }
  }, [])
  const links = [[coworker.githubUrl, Github, 'GitHub'], [coworker.linkedinUrl, Linkedin, 'LinkedIn'],
    [coworker.facebookUrl, Facebook, 'Facebook'], [coworker.websiteUrl, Globe, 'Website']].filter(([url]) => url)
  const own = projects.filter((x) => x.coworker && (x.coworker.id === coworker.id || x.coworker.slug === coworker.slug))
  return (
    <div ref={dialogRef} tabIndex={-1} className="fixed inset-0 z-[80] overflow-y-auto bg-black/60 p-3 backdrop-blur-sm sm:p-4" role="dialog" aria-modal="true" aria-label={coworker.name} onClick={onClose}>
      <div className="mx-auto my-4 max-w-2xl overflow-hidden rounded-[1.8rem] bg-white shadow-2xl dark:bg-nightcard sm:my-8" onClick={(e) => e.stopPropagation()}>
        <div className={`relative h-36 bg-gradient-to-br from-[#0B1D33] via-[#0E7490] to-[#050D18] ${coworker.coverUrl ? '' : ''}`}>
          {coworker.coverUrl && <img src={coworker.coverUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />}
          <div className="hero-grid absolute inset-0" />
          <button onClick={onClose} aria-label="Close" className="glass absolute right-4 top-4 z-10 grid h-11 w-11 place-items-center rounded-full text-white"><X size={18} /></button>
          <span className="glass absolute left-5 top-5 z-10 inline-flex max-w-[calc(100%-5.5rem)] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold leading-snug text-white">
            <Users size={13} />{lang === 'bn' ? 'সহযোগী টিম মেম্বার' : 'Coworker · Team Member'}</span>
        </div>
        <div className="relative px-5 pb-7 sm:px-8">
          <div className="relative z-10 -mt-12 flex items-start gap-4">
            <div className="shrink-0 rounded-full bg-white p-1 shadow-lg dark:bg-nightcard">
              <CoworkerAvatar coworker={coworker} size="h-20 w-20 text-xl sm:h-24 sm:w-24 sm:text-2xl" />
            </div>
            <div className="min-w-0 pt-14">
              <h3 className="break-words font-display text-xl font-extrabold leading-tight text-primary dark:text-white sm:text-2xl">{coworker.name}</h3>
              <p className="break-words font-semibold leading-snug text-secondary dark:text-accent">{t(coworker.role, lang) || t(coworker.specialty, lang)}</p>
              {coworker.location && <p className="mt-0.5 flex items-center gap-1 text-sm text-muted dark:text-slate-400"><MapPin size={14} />{coworker.location}</p>}
            </div>
          </div>
          {t(coworker.bio, lang) && <p className="mt-5 break-words leading-relaxed text-muted dark:text-slate-300">{t(coworker.bio, lang)}</p>}
          {coworker.skills?.length > 0 && <div className="mt-5 flex flex-wrap gap-1.5">
            {coworker.skills.map((x) => <span key={x} className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600 dark:bg-nightelev dark:text-slate-300">{x}</span>)}
          </div>}
          {links.length > 0 && <div className="mt-6 flex flex-wrap gap-2.5">
            {links.map(([url, Icon, label]) => (
              <a key={label} href={url} target="_blank" rel="noreferrer" className="btn border border-line !px-4 !py-2.5 text-sm dark:border-white/10">
                <Icon size={16} />{label}</a>))}
          </div>}
          <h4 className="mt-8 font-display text-lg font-bold text-primary dark:text-white">
            {lang === 'bn' ? `${coworker.name}-এর প্রজেক্ট` : `Projects by ${coworker.name}`}
            <span className="ml-2 rounded-full bg-accent/15 px-2.5 py-0.5 text-xs font-extrabold text-teal-700 dark:text-accent">{own.length}</span></h4>
          {own.length === 0
            ? <p className="mt-3 text-sm text-muted dark:text-slate-400">{lang === 'bn' ? 'এখনো কোনো প্রজেক্ট প্রকাশিত হয়নি।' : 'No published projects yet.'}</p>
            : <div className="mt-4 grid gap-3 sm:grid-cols-2">{own.map((x) => (
                <div key={x.slug} className="rounded-2xl border border-line p-4 dark:border-white/10">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-secondary dark:text-accent">{t(x.category, lang)}</p>
                  <p className="mt-1 break-words font-bold leading-snug text-primary dark:text-white">{t(x.title, lang)}</p>
                  {t(x.coworkerRole, lang) && <p className="mt-1 text-sm text-muted dark:text-slate-400">{t(x.coworkerRole, lang)}</p>}
                  {x.live && <a href={x.live} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-secondary dark:text-accent">
                    {lang === 'bn' ? 'লাইভ দেখুন' : 'View live'}<ExternalLink size={14} /></a>}
                </div>))}</div>}
        </div>
      </div>
    </div>
  )
}

function BlogPostModal({ post, lang, onClose }) {
  const dialogRef = useDialogFocus(onClose)
  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = '' }
  }, [])
  const body = t(post.body, lang) || t(post.desc, lang)
  return (
    <div ref={dialogRef} tabIndex={-1} className="fixed inset-0 z-[80] overflow-y-auto bg-black/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={t(post.title, lang)} onClick={onClose}>
      <article className="mx-auto my-8 max-w-2xl overflow-hidden rounded-[1.8rem] bg-white shadow-2xl dark:bg-nightcard" onClick={(e) => e.stopPropagation()}>
        {post.cover && <img src={post.cover} alt="" className="h-56 w-full object-cover" />}
        <div className="px-6 py-7 sm:px-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              {post.category && <p className="text-xs font-extrabold uppercase tracking-wider text-secondary dark:text-accent">{post.category}</p>}
              <h3 className="mt-1 font-display text-2xl font-extrabold text-primary dark:text-white">{t(post.title, lang)}</h3>
            </div>
            <button onClick={onClose} aria-label="Close" className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line dark:border-white/10"><X size={18} /></button>
          </div>
          {body
            ? body.split(/\n{2,}/).map((para, i) => <p key={i} className="mt-4 leading-relaxed text-muted dark:text-slate-300">{para}</p>)
            : <p className="mt-4 text-muted dark:text-slate-400">{lang === 'bn' ? 'বিস্তারিত শিগগিরই আসছে।' : 'Full text coming soon.'}</p>}
        </div>
      </article>
    </div>
  )
}

// Saved tech values sometimes lost their commas in admin
// ("MongoDBExpressReactNode.js"); split known joined strings so each
// technology renders as its own tag. Correct data passes through.
const JOINED_TECH = {
  MongoDBExpressReactNodejs: ['MongoDB', 'Express', 'React', 'Node.js'],
  'MongoDBExpressReactNode.js': ['MongoDB', 'Express', 'React', 'Node.js'],
  GoogleDrive: ['Google Drive'],
  TraccarJavaScriptLeafletCaddy: ['Traccar', 'JavaScript', 'Leaflet', 'Caddy'],
}
const normalizeTech = (tech) => (Array.isArray(tech) ? tech : [tech].filter(Boolean))
  .flatMap((item) => String(item).split(',').map((x) => x.trim()).filter(Boolean))
  .flatMap((item) => item.split('/').map((x) => x.trim()).filter(Boolean))
  .flatMap((item) => JOINED_TECH[item.replace(/\s/g, '')] || [item])

export default function App() {
  const [lang, setLang] = useState(() => localStorage.getItem('lang') || 'bn')
  const [dark, setDark] = useState(() => localStorage.getItem('theme') !== 'light') // dark emerald by default
  const [accountUser, setAccountUser] = useState(() => hasApi ? getUser() : (getToken() ? getUser() : null))
  const [accountReady, setAccountReady] = useState(() => !hasApi)
  const [showSignInPrompt, setShowSignInPrompt] = useState(false)
  const [previewProject, setPreviewProject] = useState(null)
  const [sent, setSent] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [form, setForm] = useState({ name: '', email: '', phone: '', company: '', service: '', budget: '', timeline: '', message: '' })
  const [services, setServices] = useState(seedServices)
  const [coworkers, setCoworkers] = useState([])
  const [profile, setProfile] = useState(null)
  const [projects, setProjects] = useState(seedProjects)
  const [demos, setDemos] = useState(seedDemos)
  const [skills, setSkills] = useState(seedSkills)
  const [blogPosts, setBlogPosts] = useState(seedBlog)
  const [testimonials, setTestimonials] = useState(seedTestimonials)
  const [siteInfo, setSiteInfo] = useState(site)
  const [openPost, setOpenPost] = useState(null)

  useEffect(() => {
    if (!hasApi) return undefined
    let active = true
    restoreSession().then((data) => { if (active) setAccountUser(data?.user || null) })
      .catch(() => { if (active) setAccountUser(null) })
      .finally(() => { if (active) setAccountReady(true) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!accountReady || accountUser || !hasApi || !GOOGLE_CLIENT_ID) { setShowSignInPrompt(false); return undefined }
    try { if (sessionStorage.getItem(SIGN_IN_PROMPT_KEY) === '1') return undefined } catch { /* show the prompt if browser storage is unavailable */ }
    return undefined // No auto prompt: account icon leads to /login on intent.
  }, [accountReady, accountUser])

  useEffect(() => {
    if (!hasApi) return
    let live = true
    const get = (path, update, map = (items) => items) => {
      // An empty API array must not wipe the verified seed content.
      apiFetch(path).then((items) => { if (live && Array.isArray(items) && items.length) update(map(items)) }).catch(() => {})
    }
    get('/api/v1/public/services', setServices, (items) => items.map((item) => ({ ...item, id: item._id || item.id })))
    get('/api/v1/public/projects', setProjects, (items) => items.map((item) => ({ ...item, live: item.liveUrl || item.live || null, tech: normalizeTech(item.tech), hidden: item.hidden ?? item.slug === 'travel-agency-platform' })))
    get('/api/v1/public/coworkers', setCoworkers, (items) => items.map((item) => ({ ...item, id: item._id || item.id })))
    get('/api/v1/public/demos', setDemos, (items) => items.map((item) => ({ ...item, live: item.liveUrl || item.live || null })))
    get('/api/v1/public/blogs', setBlogPosts)
    apiFetch('/api/v1/public/site-settings').then((items) => {
      if (!live || !Array.isArray(items)) return
      const map = Object.fromEntries(items.map((x) => [x.key, x.value]))
      const whatsapp = typeof map.whatsapp === 'string' && map.whatsapp.trim() ? map.whatsapp.trim() : site.whatsapp
      const email = typeof map.email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(map.email.trim()) ? map.email.trim() : site.email
      const slogan = typeof map.slogan === 'string' && map.slogan.trim() ? map.slogan.trim() : site.slogan
      const maintenanceMode = map.maintenanceMode === true || map.maintenanceMode === 'true'
      const showroomLayout = map.showroomLayout && typeof map.showroomLayout === 'object' ? map.showroomLayout : {}
      setSiteInfo({ ...site, whatsapp, email, slogan, maintenanceMode, showroomLayout, whatsappLink: 'https://wa.me/' + whatsapp.replace(/\D/g, '') })
    }).catch(() => {})
    get('/api/v1/public/testimonials', setTestimonials)
    get('/api/v1/public/skills', setSkills, (items) => {
      const groups = {}
      items.forEach((item) => {
        const key = item.group?.en || 'Skills'
        if (!groups[key]) groups[key] = { group: item.group, items: [] }
        groups[key].items.push(item.name)
      })
      return Object.values(groups)
    })
    apiFetch('/api/v1/public/analytics', { method: 'POST', body: { type: 'page_view', path: location.pathname, referrer: document.referrer } }).catch(() => {})
    return () => { live = false }
  }, [])
  useEffect(() => {
    localStorage.setItem('lang', lang)
    document.documentElement.lang = lang === 'bn' ? 'bn' : 'en'
  }, [lang])
  useEffect(() => {
    localStorage.setItem('theme', dark ? 'dark' : 'light')
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])

  const liveDemos = useMemo(() => demos.filter((demo) => demo.liveUrl || demo.live), [demos])
  // Full-screen modal dialogs only (preview / coworker / blog): while one
  // is open the 3D frameloop pauses behind it and Escape closes just the
  // dialog, not the drawer/account menu/AI panel underneath. Small
  // overlays (sign-in prompt, AI panel, drawer) keep the world running.
  const dialogOpen = Boolean(previewProject || profile || openPost)
  const L = lang
  const updateForm = (key, value) => { setSent(''); setForm((current) => ({ ...current, [key]: value })) }

  async function logoutAccount() {
    if (hasApi) await apiFetch('/api/v1/auth/logout', { method: 'POST' }).catch(() => {})
    clearSession()
    setAccountUser(null)
  }

  function dismissSignInPrompt() {
    try { sessionStorage.setItem(SIGN_IN_PROMPT_KEY, '1') } catch { /* dismissal still applies for this page view */ }
    setShowSignInPrompt(false)
  }

  function completePromptSignIn(user) {
    try { sessionStorage.setItem(SIGN_IN_PROMPT_KEY, '1') } catch { /* session is already stored by the sign-in flow */ }
    setAccountUser(user)
    setShowSignInPrompt(false)
    location.assign(user?.accountType === 'admin' ? '/admin' : user?.accountType === 'coworker' ? '/coworker' : '/client')
  }

  async function submit(event) {
    event.preventDefault()
    setSending(true)
    setSendError('')
    try {
      if (hasApi) {
        await apiFetch('/api/v1/public/contacts', { method: 'POST', body: form })
        setForm({ name: '', email: '', phone: '', company: '', service: '', budget: '', timeline: '', message: '' })
        setSent('delivered')
      } else {
        const saved = JSON.parse(localStorage.getItem('inquiries') || '[]')
        saved.push({ ...form, at: new Date().toISOString() })
        localStorage.setItem('inquiries', JSON.stringify(saved))
        setForm({ name: '', email: '', phone: '', company: '', service: '', budget: '', timeline: '', message: '' })
        setSent('local')
      }
    } catch {
      setSendError(L === 'bn' ? 'বার্তা পাঠানো যায়নি। ইমেইল বা WhatsApp-এ যোগাযোগ করুন।' : 'Your message could not be sent. Please use email or WhatsApp.')
    } finally { setSending(false) }
  }

  return (
    <div className={'portfolio-theme earth-mode' + (dark ? ' is-dark' : '')}>
      {/* Semantic summary for crawlers / no-3D contexts; the visible site is
          the 3D HUD, so this stays visually hidden and non-focusable. */}
      <section className="earth-sr-only">
        <h2>Belal Hossain — MERN Stack Full-Stack Developer, BelalWebCreation, Rajshahi, Bangladesh</h2>
        <p>
          Belal Hossain builds websites and web apps for businesses: business websites,
          e-commerce, news portals, admin dashboards, GPS tracking dashboards and custom
          MERN Stack applications. Building with technology since 2016, founder of
          BelalWebCreation since January 2025, ICT Division Registered Freelancer.
          Your Vision, Our Expertise.
        </p>
        <h3>Projects</h3>
        <ul>{projects.map((project, index) => <li key={project.slug || index}>{t(project.title, 'en')} — {t(project.desc, 'en')}</li>)}</ul>
        <h3>Services</h3>
        <ul>{services.map((service, index) => <li key={service.id || index}>{t(service.title, 'en')} — {t(service.desc, 'en')}</li>)}</ul>
        <h3>Contact</h3>
        <p>Email {siteInfo.email}. WhatsApp {siteInfo.whatsapp}. Rajshahi, Bangladesh.</p>
      </section>

      <Suspense fallback={(
        <div className={'earth-root' + (dark ? ' is-dark' : ' is-light')} role="status">
          <div className="earth-loading" aria-label={L === 'bn' ? 'লোড হচ্ছে…' : 'Loading…'}>
            <div className="earth-loading__logo" aria-hidden="true">
              <span className="earth-loading__mark">BW</span>
              <span className="earth-loading__brand">BelalWeb<em>Creation</em></span>
              <span className="earth-loading__slogan">{siteInfo.slogan || 'Your Vision, Our Expertise.'}</span>
            </div>
            <div className="earth-loading__bar" aria-hidden="true"><i className="is-indeterminate" /></div>
          </div>
        </div>
      )}>
        <EarthHome
          lang={L} dark={dark} setLang={setLang} setDark={setDark}
          projects={projects} demos={liveDemos} services={services} skills={skills}
          timeline={timeline} coworkers={coworkers} blogPosts={blogPosts}
          testimonials={testimonials} siteInfo={siteInfo}
          accountUser={accountUser} onLogout={logoutAccount}
          form={form} updateForm={updateForm} submit={submit}
          sent={sent} sending={sending} sendError={sendError} hasApi={hasApi}
          onPreview={setPreviewProject} onCoworker={setProfile} onBlog={setOpenPost}
          dialogOpen={dialogOpen}
        />
      </Suspense>

      {siteInfo.maintenanceMode && <p role="status" style={{ position: 'fixed', zIndex: 60, top: 0, left: 0, right: 0, margin: 0, padding: '8px 16px', textAlign: 'center', background: '#92400e', color: '#fff', fontSize: 13, fontWeight: 700 }}>{L === 'bn' ? 'সাইটে রক্ষণাবেক্ষণ চলছে — কিছু সেবা সাময়িকভাবে সীমিত থাকতে পারে।' : 'Scheduled maintenance is in progress — some services may be temporarily limited.'}</p>}
      <a className="earth-whatsapp-pill" href={siteInfo.whatsappLink} target="_blank" rel="noreferrer"
        aria-label={L === 'bn' ? 'WhatsApp-এ যোগাযোগ করুন' : 'Chat on WhatsApp'}>
        <MessageCircle size={19} /><span>WhatsApp</span>
      </a>
      <BelalWebAI lang={L} dialogOpen={dialogOpen} />
      {showSignInPrompt && <SignInPrompt lang={L} onDismiss={dismissSignInPrompt} onSignedIn={completePromptSignIn} />}
      {profile && <CoworkerProfileModal coworker={profile} projects={projects} lang={L} onClose={() => setProfile(null)} />}
      {openPost && <BlogPostModal post={openPost} lang={L} onClose={() => setOpenPost(null)} />}
      {previewProject && (() => {
        const previewList = [...projects, ...liveDemos].filter((item) => (item.liveUrl || item.live) && item.slug !== 'sojib-auto-gps')
        const idx = previewList.findIndex((item) => item === previewProject || (item.slug && item.slug === previewProject.slug) || ((item.liveUrl || item.live) === (previewProject.liveUrl || previewProject.live)))
        const step = (dir) => { if (previewList.length > 1 && idx >= 0) setPreviewProject(previewList[(idx + dir + previewList.length) % previewList.length]) }
        return <ProjectPreviewDialog project={previewProject} lang={L} onClose={() => setPreviewProject(null)} onPrev={() => step(-1)} onNext={() => step(1)} />
      })()}
    </div>
  )
}
