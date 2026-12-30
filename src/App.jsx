import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, MotionConfig } from 'framer-motion'
import {
  ArrowRight, ArrowUpRight, BadgeCheck, Check, CheckCircle2, Code2, Download,
  ExternalLink, Facebook, Github, Globe, Globe2, Layers3, Linkedin, LogOut, Mail, MapPin, Menu, MessageCircle, Moon, RefreshCw,
  Send, Users, Server, Sparkles, Sun, UserRound, Workflow, X, Monitor, Tablet, Smartphone, Maximize, ChevronLeft, ChevronRight,
} from 'lucide-react'
import {
  site, ui, highlights, about, services as seedServices, projects as seedProjects,
  demos as seedDemos, skills as seedSkills, timeline, blogPosts as seedBlog,
  testimonials as seedTestimonials,
} from './data/content.js'
import { apiFetch, clearSession, getToken, getUser, hasApi, restoreSession, setSession } from './lib/api.js'
import BelalWebAI from './components/BelalWebAI.jsx'
import ProjectSitePreview from './components/ProjectSitePreview.jsx'

// 3D Hybrid Dual-Mode home: lazy chunk, only loaded on the public home route.
const GameHome = lazy(() => import('./game/GameHome.jsx'))

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || ''
const SIGN_IN_PROMPT_KEY = 'portfolio-google-signin-dismissed'
const t = (value, lang) => value?.[lang] ?? value?.en ?? ''
const initials = (user) => String(user?.name || user?.email || 'Client').trim().split(/[\s@]+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || 'C'
const coworkerInitials = (name) => String(name || 'C').trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || 'C'
const enter = (delay = 0) => ({
  initial: { opacity: 0, y: 20 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-48px' },
  transition: { duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] },
})
const stack = ['MongoDB', 'Express.js', 'React.js', 'Node.js', 'REST APIs', 'Tailwind CSS', 'Git & GitHub']
const icons = [Globe2, Layers3, Workflow, Code2, Server, Sparkles]

function AccountAvatar({ user, small = false }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [user?.avatarUrl])
  return <span className={`account-avatar${small ? ' account-avatar--small' : ''}`}>
    {user?.avatarUrl && !failed ? <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} /> : <span aria-hidden="true">{initials(user)}</span>}
  </span>
}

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
        width: Math.min(280, container.current.clientWidth || 280), locale: lang === 'bn' ? 'bn' : 'en',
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

function SectionHeading({ kicker, title, desc, lang }) {
  return (
    <motion.div {...enter()} className="section-heading">
      <p className="eyebrow"><span />{kicker}</p>
      <div className="section-heading__row">
        <h2>{t(title, lang)}</h2>
        {desc && <p className="section-heading__desc">{t(desc, lang)}</p>}
      </div>
    </motion.div>
  )
}

function ProjectVisual({ project, lang }) {
  const slug = String(project.slug || '').toLowerCase()
  const kind = slug.includes('royal') ? 'news' : slug.includes('gps') ? 'gps' : 'platform'
  const brand = kind === 'news' ? 'ROYAL BANGLA' : kind === 'gps' ? 'SOJIB AUTO' : 'WEB PLATFORM'
  const live = project.liveUrl || project.live
  if (live && slug !== 'sojib-auto-gps') {
    let host = ''
    try { host = new URL(live).hostname.replace(/^www\./, '') } catch { /* invalid URL: placeholder still renders */ }
    // No background iframes: idle cards show a lightweight placeholder/thumbnail.
    // The single live iframe loads only inside the preview dialog.
    return <div className="project-visual project-visual--live" aria-hidden="true">
      <div className="project-browser">
        <div className="project-browser__bar"><span className="project-browser__dots"><i /><i /><i /></span><span className="project-browser__address">{host || 'Live project'}</span><span className="project-browser__secure" /></div>
        {project.thumbnail
          ? <img className="project-browser__screen project-browser__thumb" src={project.thumbnail} alt="" loading="lazy" />
          : <div className="project-browser__screen project-browser__placeholder"><strong>{t(project.title, lang)}</strong><span>{host}</span><i /><i /><i /></div>}
      </div>
      <span className="project-visual__badge"><i />{lang === 'bn' ? 'লাইভ প্রিভিউ' : 'Live preview'}</span>
    </div>
  }
  if (project.thumbnail) {
    return <img className="project-visual project-visual--image" src={project.thumbnail} alt={t(project.title, lang)} loading="lazy" />
  }
  return (
    <div className={'project-visual project-visual--' + kind} aria-hidden="true">
      <div className="project-window">
        <div className="project-window__bar">
          <span className="window-dots"><i /><i /><i /></span>
          <span>{brand}</span>
          <span className="window-menu">•••</span>
        </div>
        {kind === 'news' ? (
          <div className="news-preview">
            <div className="news-preview__mast"><strong>RB</strong><span>বাংলা সংবাদ</span><span className="news-preview__line" /></div>
            <div className="news-preview__body"><div className="news-preview__cover"><span>বিশ্ব</span></div><div className="news-preview__copy"><i /><i /><i /><b /></div></div>
            <div className="news-preview__tiles"><i /><i /><i /></div>
          </div>
        ) : kind === 'gps' ? (
          <div className="map-preview"><div className="map-preview__road map-preview__road--one" /><div className="map-preview__road map-preview__road--two" /><div className="map-preview__road map-preview__road--three" /><span className="map-pin map-pin--one" /><span className="map-pin map-pin--two" /><div className="map-preview__panel"><i /><i /><i /></div></div>
        ) : (
          <div className="platform-preview"><div className="platform-preview__side"><i /><i /><i /><i /></div><div className="platform-preview__main"><i /><i /><div /><div /><b /></div></div>
        )}
      </div>
      <span className="project-visual__index">BW / {kind === 'news' ? '01' : kind === 'gps' ? '02' : '03'}</span>
    </div>
  )
}

function ProjectCard({ project, index, lang, onPreview, onCoworker }) {
  const protectedProject = project.slug === 'sojib-auto-gps'
  const live = project.liveUrl || project.live
  return (
    <motion.article {...enter((index % 2) * 0.08)} className="project-card">
      {live && !protectedProject ? <button type="button" className="project-card__preview-trigger" onClick={() => onPreview(project)} aria-label={`${lang === 'bn' ? 'প্রজেক্ট দেখুন' : 'Preview project'}: ${t(project.title, lang)}`}><ProjectVisual project={project} lang={lang} /></button>
        : <ProjectVisual project={project} lang={lang} />}
      <div className="project-card__body">
        <div className="project-card__meta">
          <span>{t(project.category, lang)}</span>
          {protectedProject
            ? <span className="project-status"><i />{lang === 'bn' ? 'সুরক্ষিত ডেমো' : 'Private walkthrough'}</span>
            : live
              ? <span className="project-status"><i />{lang === 'bn' ? 'লাইভ প্রজেক্ট' : 'Live project'}</span>
              : <span className="project-status project-status--progress">{t(ui.inProgress, lang)}</span>}
        </div>
        <h3>{t(project.title, lang)}</h3>
        <p>{t(project.desc, lang)}</p>{project.coworker && <button type="button" className="coworker-chip" onClick={() => onCoworker(project.coworker)}><CoworkerAvatar coworker={project.coworker} size={28} /><span>{project.coworker.name}{project.coworkerRole ? ' - ' + t(project.coworkerRole, lang) : ''}</span></button>}
        <div className="project-card__bottom">
          <div className="tech-list">{(project.tech || []).map((item) => <span key={item}>{item}</span>)}</div>
          <div className="project-card__actions">
            {protectedProject ? (
              <a className="text-link" href={site.whatsappLink + '?text=' + encodeURIComponent(lang === 'bn' ? 'Sojib Auto GPS ড্যাশবোর্ডের walkthrough দেখতে চাই।' : 'Could you show me a walkthrough of the Sojib Auto GPS dashboard?')} target="_blank" rel="noreferrer">
                {lang === 'bn' ? 'ডেমো চাই' : 'Request walkthrough'}<ArrowUpRight size={16} />
              </a>
            ) : live ? (
              <button type="button" className="text-link project-preview-link" onClick={() => onPreview(project)}>{lang === 'bn' ? 'প্রজেক্ট দেখুন' : 'View project'}<ArrowRight size={16} /></button>
            ) : null}
            {!protectedProject && project.githubUrl && <a className="text-link" href={project.githubUrl} target="_blank" rel="noreferrer"><Github size={15} />{lang === 'bn' ? 'সোর্স কোড' : 'Source code'}<ArrowUpRight size={16} /></a>}
          </div>
        </div>
      </div>
    </motion.article>
  )
}

function DemoCard({ demo, index, lang, onPreview }) {
  const title = t(demo.title, lang) || 'Live website demo'
  const live = demo.liveUrl || demo.live
  return <motion.article {...enter((index % 3) * 0.06)} className="demo-card">
    <button type="button" className="demo-card__thumbnail-trigger" onClick={() => onPreview(demo)} aria-label={`${lang === 'bn' ? 'ডেমো দেখুন' : 'Preview demo'}: ${title}`}>
      {demo.thumbnail ? <img src={demo.thumbnail} alt="" loading="lazy" className="demo-card__thumbnail demo-card__thumb-img" />
        : <span className="demo-card__thumbnail demo-card__placeholder"><strong>{title}</strong><small>{(() => { try { return new URL(live).hostname.replace(/^www\./, '') } catch { return '' } })()}</small></span>}
      <span className="demo-card__badge">{lang === 'bn' ? 'লাইভ ডেমো' : 'Live demo'}</span>
    </button>
    <div className="demo-card__body">
      <div><p className="demo-card__category">{demo.category || (lang === 'bn' ? 'ওয়েবসাইট' : 'Website')}</p><h4>{title}</h4>{t(demo.desc, lang) && <p className="demo-card__description">{t(demo.desc, lang)}</p>}</div>
      <button type="button" className="text-link project-preview-link" onClick={() => onPreview(demo)}>{lang === 'bn' ? 'দেখুন' : 'Preview'}<ArrowRight size={16} /></button>
    </div>
  </motion.article>
}

function ProjectPreviewDialog({ project, lang, onClose, onPrev, onNext }) {
  const [reloadKey, setReloadKey] = useState(0)
  const [viewport, setViewport] = useState('desktop')
  const windowRef = useRef(null)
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
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKey)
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
          {onPrev && <button type="button" onClick={onPrev} aria-label={lang === 'bn' ? 'আগের প্রজেক্ট' : 'Previous project'}><ChevronLeft size={16} /></button>}
          {onNext && <button type="button" onClick={onNext} aria-label={lang === 'bn' ? 'পরের প্রজেক্ট' : 'Next project'}><ChevronRight size={16} /></button>}
          <button type="button" onClick={() => setReloadKey((value) => value + 1)} aria-label={lang === 'bn' ? 'প্রিভিউ রিফ্রেশ' : 'Refresh preview'}><RefreshCw size={16} />{lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</button>
          <button type="button" onClick={() => windowRef.current?.requestFullscreen?.().catch(() => {})} aria-label={lang === 'bn' ? 'ফুলস্ক্রিন' : 'Fullscreen'}><Maximize size={16} /></button>
          <a href={live} target="_blank" rel="noreferrer" aria-label={lang === 'bn' ? 'নতুন ট্যাবে খুলুন' : 'Open site in a new tab'}><ExternalLink size={16} />{lang === 'bn' ? 'নতুন ট্যাব' : 'Open site'}</a>
          <button type="button" onClick={onClose} aria-label={lang === 'bn' ? 'প্রিভিউ বন্ধ করুন' : 'Close preview'}><X size={17} /></button>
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

function Section({ id, eyebrow, title, sub, children, lang, tint }) {
  return (
    <section id={id} className={`relative overflow-hidden py-20 sm:py-24 lg:py-28 ${tint ? 'bg-white dark:bg-nightcard/50' : ''}`}>
      {tint && <div className="dot-grid pointer-events-none absolute right-0 top-0 h-64 w-64 opacity-60 [mask-image:radial-gradient(circle_at_top_right,black,transparent_70%)]" />}
      <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
        <motion.div {...enter()} className="max-w-3xl">
          <p className="eyebrow">{eyebrow}</p>
          <h2 className="mt-4 font-display text-3xl font-extrabold leading-[1.12] tracking-tight text-primary dark:text-white sm:text-4xl lg:text-[2.75rem]">
            {t(title, lang)}
          </h2>
          {sub && <p className="mt-4 text-base leading-relaxed text-muted dark:text-slate-400 sm:text-lg">{t(sub, lang)}</p>}
        </motion.div>
        <div className="mt-12">{children}</div>
      </div>
    </section>
  )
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
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = '' }
  }, [onClose])
  const links = [[coworker.githubUrl, Github, 'GitHub'], [coworker.linkedinUrl, Linkedin, 'LinkedIn'],
    [coworker.facebookUrl, Facebook, 'Facebook'], [coworker.websiteUrl, Globe, 'Website']].filter(([url]) => url)
  const own = projects.filter((x) => x.coworker && (x.coworker.id === coworker.id || x.coworker.slug === coworker.slug))
  return (
    <div className="fixed inset-0 z-[80] overflow-y-auto bg-black/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={coworker.name} onClick={onClose}>
      <div className="mx-auto my-8 max-w-2xl overflow-hidden rounded-[1.8rem] bg-white shadow-2xl dark:bg-nightcard" onClick={(e) => e.stopPropagation()}>
        <div className={`relative h-36 bg-gradient-to-br from-[#173B2F] via-[#2E6B52] to-[#0F2A21] ${coworker.coverUrl ? '' : ''}`}>
          {coworker.coverUrl && <img src={coworker.coverUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />}
          <div className="hero-grid absolute inset-0" />
          <button onClick={onClose} aria-label="Close" className="glass absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full text-white"><X size={18} /></button>
          <span className="glass absolute left-5 top-5 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold text-white">
            <Users size={13} />{lang === 'bn' ? 'সহযোগী টিম মেম্বার' : 'Coworker · Team Member'}</span>
        </div>
        <div className="px-6 pb-7 sm:px-8">
          <div className="-mt-12 flex items-end gap-4">
            <CoworkerAvatar coworker={coworker} size="h-24 w-24 text-2xl" />
            <div className="pb-1">
              <h3 className="font-display text-2xl font-extrabold text-primary dark:text-white">{coworker.name}</h3>
              <p className="font-semibold text-secondary dark:text-accent">{t(coworker.role, lang) || t(coworker.specialty, lang)}</p>
              {coworker.location && <p className="mt-0.5 flex items-center gap-1 text-sm text-muted dark:text-slate-400"><MapPin size={14} />{coworker.location}</p>}
            </div>
          </div>
          {t(coworker.bio, lang) && <p className="mt-5 leading-relaxed text-muted dark:text-slate-300">{t(coworker.bio, lang)}</p>}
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
                  <p className="mt-1 font-bold leading-snug text-primary dark:text-white">{t(x.title, lang)}</p>
                  {t(x.coworkerRole, lang) && <p className="mt-1 text-sm text-muted dark:text-slate-400">{t(x.coworkerRole, lang)}</p>}
                  {x.live && <a href={x.live} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-secondary dark:text-accent">
                    {lang === 'bn' ? 'লাইভ দেখুন' : 'View live'}<ExternalLink size={14} /></a>}
                </div>))}</div>}
        </div>
      </div>
    </div>
  )
}

function BlogPostModal({ post, lang, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = '' }
  }, [onClose])
  const body = t(post.body, lang) || t(post.desc, lang)
  return (
    <div className="fixed inset-0 z-[80] overflow-y-auto bg-black/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={t(post.title, lang)} onClick={onClose}>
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

export default function App() {
  const [lang, setLang] = useState(() => localStorage.getItem('lang') || 'bn')
  const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark')
  const [open, setOpen] = useState(false)
  const [accountUser, setAccountUser] = useState(() => hasApi ? getUser() : (getToken() ? getUser() : null))
  const [accountReady, setAccountReady] = useState(() => !hasApi)
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const [showSignInPrompt, setShowSignInPrompt] = useState(false)
  const accountMenuRef = useRef(null)
  const [filter, setFilter] = useState('all')
  const [previewProject, setPreviewProject] = useState(null)
  const [sent, setSent] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [form, setForm] = useState({ name: '', email: '', phone: '', company: '', service: '', budget: '', timeline: '', message: '' })
  const [services, setServices] = useState(seedServices)
  const [coworkers, setCoworkers] = useState([])
  const [owner, setOwner] = useState('all')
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
    const timer = window.setTimeout(() => setShowSignInPrompt(true), 4500)
    return () => window.clearTimeout(timer)
  }, [accountReady, accountUser])

  useEffect(() => {
    if (!accountMenuOpen) return undefined
    const closeOutside = (event) => { if (!accountMenuRef.current?.contains(event.target)) setAccountMenuOpen(false) }
    const closeOnEscape = (event) => { if (event.key === 'Escape') setAccountMenuOpen(false) }
    window.addEventListener('pointerdown', closeOutside)
    window.addEventListener('keydown', closeOnEscape)
    return () => { window.removeEventListener('pointerdown', closeOutside); window.removeEventListener('keydown', closeOnEscape) }
  }, [accountMenuOpen])

  useEffect(() => {
    if (!hasApi) return
    let live = true
    const get = (path, update, map = (items) => items) => {
      apiFetch(path).then((items) => { if (live && Array.isArray(items)) update(map(items)) }).catch(() => {})
    }
    get('/api/v1/public/services', setServices, (items) => items.map((item) => ({ ...item, id: item._id || item.id })))
    get('/api/v1/public/projects', setProjects, (items) => items.map((item) => ({ ...item, live: item.liveUrl || item.live || null, tech: item.tech || [] })))
get('/api/v1/public/coworkers', setCoworkers, (items) => items.map((item) => ({ ...item, id: item._id || item.id })))
    get('/api/v1/public/demos', setDemos, (items) => items.map((item) => ({ ...item, live: item.liveUrl || item.live || null })))
    get('/api/v1/public/blogs', setBlogPosts)
    apiFetch('/api/v1/public/site-settings').then((items) => {
      if (!live || !Array.isArray(items)) return
      const map = Object.fromEntries(items.map((x) => [x.key, x.value]))
      const whatsapp = typeof map.whatsapp === 'string' && map.whatsapp.trim() ? map.whatsapp.trim() : site.whatsapp
      const email = typeof map.email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(map.email.trim()) ? map.email.trim() : site.email
      setSiteInfo({ ...site, whatsapp, email, whatsappLink: 'https://wa.me/' + whatsapp.replace(/\D/g, '') })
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
    setFilter('all')
  }, [lang])
  useEffect(() => {
    localStorage.setItem('theme', dark ? 'dark' : 'light')
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])

  const nav = [
    ['projects', { en: 'Work', bn: 'কাজ' }],
    ['about', ui.nav.about], ...(coworkers.length ? [['team', { en: 'Team', bn: 'টিম' }]] : []),
    ['services', ui.nav.services],
    ['demos', { en: 'Live demos', bn: 'লাইভ ডেমো' }],
    ['skills', ui.nav.skills],
  ]
  const categories = ['all', ...new Set(projects.map((project) => t(project.category, lang)).filter(Boolean))]
  const visibleProjects = projects.filter((project) => (filter === 'all' || t(project.category, lang) === filter) && (owner === 'all' || (owner === 'coworker' ? !!project.coworker : !project.coworker)))
  const liveDemos = demos.filter((demo) => demo.liveUrl || demo.live)
  const L = lang
  const updateForm = (key, value) => setForm((current) => ({ ...current, [key]: value }))

  async function logoutAccount() {
    if (hasApi) await apiFetch('/api/v1/auth/logout', { method: 'POST' }).catch(() => {})
    clearSession()
    setAccountUser(null)
    setAccountMenuOpen(false)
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
        setSent('delivered')
      } else {
        const saved = JSON.parse(localStorage.getItem('inquiries') || '[]')
        saved.push({ ...form, at: new Date().toISOString() })
        localStorage.setItem('inquiries', JSON.stringify(saved))
        setSent('local')
      }
    } catch {
      setSendError(L === 'bn' ? 'বার্তা পাঠানো যায়নি। ইমেইল বা WhatsApp-এ যোগাযোগ করুন।' : 'Your message could not be sent. Please use email or WhatsApp.')
    } finally { setSending(false) }
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className={'portfolio-theme' + (dark ? ' is-dark' : '')}>
        <a href="#main-content" className="skip-link">{L === 'bn' ? 'মূল কনটেন্টে যান' : 'Skip to content'}</a>
        <header className="site-header">
          <div className="site-nav">
            <a href="#home" className="brand" aria-label="BelalWebCreation home">
              <span className="brand__mark">B<span>.</span></span>
              <span className="brand__words"><strong>BelalWebCreation</strong><small>Independent web studio</small></span>
            </a>
            <nav className="desktop-nav" aria-label={L === 'bn' ? 'প্রধান নেভিগেশন' : 'Main navigation'}>
              {nav.map(([id, label]) => <a key={id} href={'#' + id}>{t(label, L)}</a>)}
            </nav>
            <div className="nav-actions">
              {accountUser ? <div className="account-menu" ref={accountMenuRef}>
                <button type="button" className="nav-account nav-account--profile" aria-label={L === 'bn' ? `${accountUser.name || accountUser.email} অ্যাকাউন্ট মেনু` : `${accountUser.name || accountUser.email} account menu`} aria-expanded={accountMenuOpen} onClick={() => setAccountMenuOpen((value) => !value)}>
                  <AccountAvatar user={accountUser} /><span className="account-avatar__online" aria-hidden="true" />
                </button>
                {accountMenuOpen && <div className="account-menu__panel">
                  <div className="account-menu__identity"><AccountAvatar user={accountUser} small /><div><strong>{accountUser.name || 'Client account'}</strong><span>{accountUser.email}</span></div></div>
                  <a className="account-menu__destination" href={accountUser.accountType === 'admin' ? '/admin' : accountUser.accountType === 'coworker' ? '/coworker' : '/client'}>{accountUser.accountType === 'admin' ? (L === 'bn' ? 'অ্যাডমিন ড্যাশবোর্ড' : 'Admin dashboard') : accountUser.accountType === 'coworker' ? (L === 'bn' ? 'কোলাবোরেটর ওয়ার্কস্পেস' : 'Collaborator workspace') : (L === 'bn' ? 'ক্লায়েন্ট পোর্টাল' : 'Client portal')}<ArrowRight size={15} /></a>
                  <button type="button" className="account-menu__logout" onClick={logoutAccount}><LogOut size={15} />{L === 'bn' ? 'সাইন আউট' : 'Sign out'}</button>
                </div>}
              </div> : <a href="/login" className="nav-account" aria-label={L === 'bn' ? 'ক্লায়েন্ট পোর্টাল' : 'Client portal'}><UserRound size={18} /></a>}
              <button type="button" className="nav-language" onClick={() => setLang(L === 'bn' ? 'en' : 'bn')}>{L === 'bn' ? 'EN' : 'বাংলা'}</button>
              <button type="button" className="nav-theme" aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={() => setDark(!dark)}>{dark ? <Sun size={17} /> : <Moon size={17} />}</button>
              <a href="#contact" className="nav-cta">{L === 'bn' ? 'প্রজেক্ট নিয়ে কথা বলুন' : 'Start a project'}<ArrowUpRight size={16} /></a>
              <button type="button" className="nav-menu" aria-label={open ? 'Close navigation' : 'Open navigation'} aria-expanded={open} aria-controls="mobile-navigation" onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
            </div>
          </div>
          {open && <nav id="mobile-navigation" className="mobile-nav" aria-label={L === 'bn' ? 'মোবাইল নেভিগেশন' : 'Mobile navigation'}>
            {nav.map(([id, label]) => <a key={id} href={'#' + id} onClick={() => setOpen(false)}>{t(label, L)}<ArrowUpRight size={16} /></a>)}
            <a href="/login">{L === 'bn' ? 'ক্লায়েন্ট পোর্টাল' : 'Client portal'}<UserRound size={16} /></a>
            <a href="/coworker/apply">{L === 'bn' ? 'সহকর্মী হিসেবে আবেদন' : 'Apply to collaborate'}<ArrowUpRight size={16} /></a>
          </nav>}
        </header>

        <main id="main-content">
          <section id="home">
            <Suspense fallback={<div className="game-home-loading" role="status">{L === 'bn' ? '3D স্টুডিও লোড হচ্ছে…' : 'Loading the 3D studio…'}</div>}>
              <GameHome lang={L} dark={dark} setDark={setDark} setLang={setLang}
                projects={projects} demos={liveDemos} services={services} skills={skills}
                timeline={timeline} coworkers={coworkers} blogPosts={blogPosts}
                testimonials={testimonials} siteInfo={siteInfo}
                onPreview={setPreviewProject} onCoworker={setProfile} onBlog={setOpenPost}
                accountUser={accountUser}
                onOpenContact={() => document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' })} />
            </Suspense>
            <div className="hero-stack">
              <div className="page-width hero-stack__inner"><span>{L === 'bn' ? 'মূল টেকনোলজি' : 'CORE TECHNOLOGY'}</span>{stack.map((item) => <span className="stack-item" key={item}>{item}</span>)}</div>
            </div>
          </section>
          <section id="projects" className="content-section work-section">
            <div className="page-width">
              <SectionHeading lang={L} kicker={L === 'bn' ? 'নির্বাচিত কাজ' : 'Selected work'} title={{ en: 'Good work should speak for itself.', bn: 'কাজের মানই পরিচয় দিক।' }} desc={{ en: 'A closer look at live products and systems in progress.', bn: 'লাইভ প্রোডাক্ট ও চলমান সিস্টেমের কিছু কাজ।' }} />
              <div className="project-filters" role="group" aria-label={L === 'bn' ? 'প্রজেক্ট ফিল্টার' : 'Filter projects'}>
                {categories.map((category) => <button type="button" key={category} aria-pressed={filter === category} className={filter === category ? 'is-selected' : ''} onClick={() => setFilter(category)}>{category === 'all' ? (L === 'bn' ? 'সব কাজ' : 'All work') : category}</button>)}
              </div>
          {coworkers.length > 0 && <div className="project-filters owner-filters" role="group" aria-label="Filter by contributor">{[['all','All contributors'],['belal','By Belal'],['coworker','With coworkers']].map(([value,label]) => <button type="button" key={value} aria-pressed={owner === value} className={owner === value ? 'is-selected' : ''} onClick={() => setOwner(value)}>{label}</button>)}</div>}
              <div className="project-grid">{visibleProjects.map((project, index) => <ProjectCard key={project.slug || project._id || index} project={project} index={index} lang={L} onPreview={setPreviewProject} onCoworker={setProfile} />)}</div>
              <div id="demos" className="demo-strip">
                <div className="demo-strip__heading"><div><p className="eyebrow"><span />{L === 'bn' ? 'নিজে দেখে নিন' : 'See it in action'}</p><h3>{L === 'bn' ? 'লাইভ ডেমো' : 'Live demos'}</h3></div><p>{L === 'bn' ? 'প্রতিটি ডেমো এখানেই preview করে দেখুন।' : 'Preview each website here without leaving the portfolio.'}</p></div>
                <div className="demo-grid">{liveDemos.map((demo, index) => <DemoCard key={demo.liveUrl || demo.live || demo._id || index} demo={demo} index={index} lang={L} onPreview={setPreviewProject} />)}</div>
              </div>
            </div>
          </section>

                    <section id="services" className="content-section services-section">
            <div className="page-width">
              <SectionHeading lang={L} kicker={L === 'bn' ? 'যে কাজে সহায়তা করি' : 'Ways I can help'} title={{ en: 'From first sketch to a working product.', bn: 'প্রথম ধারণা থেকে কাজের প্রোডাক্ট।' }} desc={{ en: 'Practical web development, shaped around how your business and customers work.', bn: 'আপনার ব্যবসা ও গ্রাহকের কাজের ধরন ধরে ব্যবহারযোগ্য ওয়েব ডেভেলপমেন্ট।' }} />
              {(() => {
                const groups = [
                  { key: 'websites', title: { en: 'Websites that bring customers', bn: 'গ্রাহক আনার ওয়েবসাইট' }, match: /website|e-commerce|news portal|redesign/i },
                  { key: 'systems', title: { en: 'Dashboards & business systems', bn: 'ড্যাশবোর্ড ও ব্যবসায়িক সিস্টেম' }, match: /dashboard|management|gps|travel/i },
                  { key: 'apps', title: { en: 'Custom apps & APIs', bn: 'কাস্টম অ্যাপ ও API' }, match: /application|mern|api/i },
                ]
                const used = new Set()
                const grouped = groups.map((group) => ({ ...group, items: services.filter((service) => {
                  const hit = group.match.test(service.title?.en || '')
                  if (hit && !used.has(service)) { used.add(service); return true }
                  return false
                }) }))
                const rest = services.filter((service) => !used.has(service))
                if (rest.length) grouped[2].items.push(...rest)
                return <div className="service-groups">{grouped.filter((g) => g.items.length).map((group) => (
                  <div className="service-group" key={group.key}>
                    <h3 className="service-group__title">{t(group.title, L)}</h3>
                    <div className="service-grid">{group.items.map((service) => {
                      const index = services.indexOf(service)
                      const Icon = icons[index % icons.length]
                      return <motion.article {...enter((index % 3) * 0.05)} className="service-card" key={service.id || service._id || index}>
                        <div className="service-card__top"><span className="service-card__icon"><Icon size={19} /></span><span className="service-card__number">{String(index + 1).padStart(2, '0')}</span></div>
                        <h3>{t(service.title, L)}</h3><p>{t(service.desc, L)}</p>
                      </motion.article>
                    })}</div>
                  </div>
                ))}</div>
              })()}
              <div className="service-cta"><p>{L === 'bn' ? 'আপনার প্রজেক্টের ধরন আলাদা? আপনার লক্ষ্য নিয়ে কথা বলি।' : 'Have a different idea? Let’s talk about what you need.'}</p><a className="text-link" href="#contact">{t(ui.discuss, L)}<ArrowUpRight size={16} /></a></div>
            </div>
          </section>

<section id="about" className="content-section about-section">
            <div className="page-width about-layout">
              <div className="about-intro">
                <img className="about-photo" src="/profile.jpg" alt="Belal Hossain" width="800" height="1000" loading="lazy" />
                <p className="eyebrow"><span />{L === 'bn' ? 'আমার সম্পর্কে' : 'A little about me'}</p>
                <h2>{L === 'bn' ? <>শুধু স্ক্রিন নয়,<br /><em>পুরো সিস্টেম</em> তৈরি করি।</> : <>I build the whole product,<br /><em>not just the screen.</em></>}</h2>
              </div>
              <div className="about-detail">
                <p>{t(about.body, L)}</p>
                <a href="#services" className="text-link">{L === 'bn' ? 'আমি কীভাবে সাহায্য করি' : 'How I can help'}<ArrowRight size={16} /></a>
                <div className="fact-grid">{highlights.map((fact, index) => <div className="fact" key={index}><Check size={16} /><span>{t(fact, L)}</span></div>)}</div>
              </div>
            </div>
          </section>

          <section id="timeline" className="content-section journey-section">
            <div className="page-width">
              <SectionHeading lang={L} kicker={L === 'bn' ? 'যাত্রাপথ' : 'The journey'} title={{ en: 'A steady path into technology.', bn: 'প্রযুক্তির পথে ধারাবাহিক যাত্রা।' }} />
              <div className="timeline-list">{timeline.filter(Boolean).map((item, index) => <motion.article {...enter((index % 2) * 0.05)} className="timeline-item" key={item.year + index}><span className="timeline-year">{item.year}</span><span className="timeline-dot" /><div><h3>{t(item.title, L)}</h3>{t(item.desc, L) && <p>{t(item.desc, L)}</p>}</div></motion.article>)}</div>
            </div>
          </section>

        {coworkers.length > 0 && (
          <Section id="team" lang={L} tint eyebrow={L === 'bn' ? 'একসাথে কাজ' : 'Working Together'}
            title={{ en: 'Meet the Coworkers', bn: 'সহযোগী টিমের সঙ্গে পরিচিত হোন' }}
            sub={{ en: 'Trusted collaborators whose projects are showcased here — open a profile to see their work.',
                   bn: 'বিশ্বস্ত সহযোগীরা, যাদের প্রজেক্ট এখানে প্রদর্শিত হচ্ছে — প্রোফাইল খুলে তাদের কাজ দেখুন।' }}>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {coworkers.map((c, i) => (
                <motion.button key={c.slug || c.id} {...enter((i % 3) * .08)} onClick={() => setProfile(c)}
                  className="card card-hover group text-left">
                  <div className="flex items-center gap-4">
                    <CoworkerAvatar coworker={c} size="h-16 w-16 text-lg" />
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-lg font-bold text-primary dark:text-white">{c.name}</h3>
                      <p className="truncate font-semibold text-secondary dark:text-accent">{t(c.role, L) || t(c.specialty, L)}</p>
                      {c.location && <p className="mt-0.5 flex items-center gap-1 text-sm text-muted dark:text-slate-400"><MapPin size={13} />{c.location}</p>}
                    </div>
                  </div>
                  {t(c.bio, L) && <p className="mt-4 line-clamp-3 text-sm leading-relaxed text-muted dark:text-slate-400">{t(c.bio, L)}</p>}
                  <div className="mt-5 flex items-center justify-between">
                    <span className="rounded-full bg-accent/15 px-3 py-1 text-xs font-extrabold text-teal-700 dark:text-accent">
                      {c.projectCount || 0} {L === 'bn' ? 'টি প্রজেক্ট' : (c.projectCount === 1 ? 'project' : 'projects')}</span>
                    <span className="inline-flex items-center gap-1 text-sm font-bold text-secondary dark:text-accent">
                      {L === 'bn' ? 'প্রোফাইল দেখুন' : 'View profile'}<ArrowRight size={15} className="transition group-hover:translate-x-1" /></span>
                  </div>
                </motion.button>
              ))}
            </div>
          </Section>
        )}
          <section id="skills" className="content-section skills-section">
            <div className="page-width">
              <SectionHeading lang={L} kicker={L === 'bn' ? 'কারিগরি দক্ষতা' : 'How I work'} title={{ en: 'The tools behind the work.', bn: 'কাজের পেছনের টুলস।' }} desc={{ en: 'A focused toolkit for building and maintaining full-stack web products.', bn: 'ফুল-স্ট্যাক ওয়েব প্রোডাক্ট তৈরি ও রক্ষণাবেক্ষণের জন্য নির্দিষ্ট টুলস।' }} />
              <div className="skill-grid">{skills.map((group, index) => <motion.div {...enter(index * 0.06)} className="skill-card" key={index}><span>{String(index + 1).padStart(2, '0')}</span><h3>{t(group.group, L)}</h3><div>{group.items.map((item) => <span key={item}>{item}</span>)}</div></motion.div>)}</div>
            </div>
          </section>

          {(testimonials.length > 0 || blogPosts.length > 0) && <section className="content-section editorial-section"><div className="page-width editorial-grid">
            {testimonials.length > 0 && <article className="editorial-card"><p className="eyebrow"><span />{L === 'bn' ? 'ক্লায়েন্ট মতামত' : 'Client notes'}</p><h2>{L === 'bn' ? 'একসাথে কাজের অভিজ্ঞতা' : 'Working together'}</h2>{testimonials.map((item, index) => <blockquote key={item._id || index}>{t(item.content, L)}<cite>{item.clientName}</cite></blockquote>)}</article>}
            {blogPosts.length > 0 && <article id="blog" className="editorial-card"><p className="eyebrow"><span />{L === 'bn' ? 'লেখালেখি' : 'Writing'}</p><h2>{L === 'bn' ? 'ব্লগ ও জ্ঞান শেয়ারিং' : 'Notes from the work'}</h2>{blogPosts.map((post) => <button type="button" className="blog-link" key={post.slug} onClick={() => setOpenPost(post)}><span>{t(post.title, L)}</span><ArrowUpRight size={17} /></button>)}</article>}
          </div></section>}

          <section id="contact" className="contact-section">
            <div className="page-width">
              <div className="contact-heading"><p className="eyebrow"><span />{L === 'bn' ? 'পরের ধাপ' : 'The next step'}</p><h2>{L === 'bn' ? <>আপনার আইডিয়াটা<br /><em>বাস্তবে আনি।</em></> : <>Have a good idea?<br /><em>Let’s make it real.</em></>}</h2><p>{L === 'bn' ? 'প্রজেক্টের লক্ষ্য, সময় বা বাজেট—যা জানা আছে লিখুন। সেখান থেকেই আলোচনা শুরু হবে।' : 'Share the goal, timeline, or budget you have in mind. We can take it from there.'}</p></div>
              <div className="contact-layout">
                <div className="contact-details">
                  <a href={'mailto:' + siteInfo.email}><span className="contact-icon"><Mail size={18} /></span><span><small>{L === 'bn' ? 'ইমেইল' : 'Email'}</small><strong>{siteInfo.email}</strong></span><ArrowUpRight size={17} /></a>
                  <a href={siteInfo.whatsappLink} target="_blank" rel="noreferrer"><span className="contact-icon"><MessageCircle size={18} /></span><span><small>WhatsApp</small><strong>{siteInfo.whatsapp}</strong></span><ArrowUpRight size={17} /></a>
                  <div><span className="contact-icon"><MapPin size={18} /></span><span><small>{L === 'bn' ? 'অবস্থান' : 'Based in'}</small><strong>{t(site.location, L)}</strong></span></div>
                  <div className="social-links">{site.socials.map((social) => <a key={social.label} href={social.url} target="_blank" rel="noreferrer">{social.label}<ArrowUpRight size={14} /></a>)}</div>
                </div>
                <div className="contact-form-card">
                  {sent ? <div className="form-success" role="status"><span><CheckCircle2 size={30} /></span><h3>{sent === 'delivered' ? (L === 'bn' ? 'ধন্যবাদ, বার্তা পেয়েছি।' : 'Thanks, your message is in.') : (L === 'bn' ? 'Preview-তে বার্তাটি শুধু আপনার ব্রাউজারে আছে।' : 'This preview saved the message in your browser only.')}</h3><p>{sent === 'delivered' ? (L === 'bn' ? 'শিগগিরই উত্তর দেব।' : 'I’ll get back to you soon.') : (L === 'bn' ? 'সরাসরি পাঠাতে ইমেইল বা WhatsApp ব্যবহার করুন।' : 'Use email or WhatsApp to send it directly.')}</p>{sent === 'local' && <a className="text-link" href={'mailto:' + siteInfo.email}>{siteInfo.email}<ArrowUpRight size={16} /></a>}</div> :
                    <form onSubmit={submit} aria-busy={sending}>
                      <div className="form-row"><label>{L === 'bn' ? 'নাম' : 'Name'}<input required name="name" autoComplete="name" className="input" value={form.name} onChange={(event) => updateForm('name', event.target.value)} placeholder={L === 'bn' ? 'আপনার নাম' : 'Your name'} /></label><label>{L === 'bn' ? 'ইমেইল' : 'Email'}<input required name="email" type="email" autoComplete="email" className="input" value={form.email} onChange={(event) => updateForm('email', event.target.value)} placeholder="you@example.com" /></label></div>
                      <div className="form-row"><label>{L === 'bn' ? 'কোন সেবা' : 'Service'}<select name="service" className="input" value={form.service} onChange={(event) => updateForm('service', event.target.value)}><option value="">{L === 'bn' ? 'সেবা বেছে নিন' : 'Choose a service'}</option>{services.map((service, index) => <option key={service.id || service._id || index} value={service.title.en}>{t(service.title, L)}</option>)}</select></label><label>{L === 'bn' ? 'সময়সীমা' : 'Timeline'}<select name="timeline" className="input" value={form.timeline} onChange={(event) => updateForm('timeline', event.target.value)}><option value="">{L === 'bn' ? 'এখনও ঠিক হয়নি' : 'Not decided yet'}</option><option value="Within 1 month">{L === 'bn' ? '১ মাসের মধ্যে' : 'Within 1 month'}</option><option value="1-3 months">{L === 'bn' ? '১–৩ মাস' : '1–3 months'}</option><option value="Flexible">{L === 'bn' ? 'নমনীয়' : 'Flexible'}</option></select></label></div>
                      <label>{L === 'bn' ? 'প্রজেক্ট সম্পর্কে' : 'A little about the project'}<textarea required name="message" rows={4} className="input" value={form.message} onChange={(event) => updateForm('message', event.target.value)} placeholder={L === 'bn' ? 'আপনি কী তৈরি করতে চান?' : 'What are you looking to build?'} /></label>
                      {sendError && <p className="form-error" role="alert">{sendError}</p>}
                      <button className="button button--lime" type="submit" disabled={sending}>{sending ? (L === 'bn' ? 'পাঠানো হচ্ছে…' : 'Sending…') : (L === 'bn' ? 'বার্তা পাঠান' : 'Send project details')}<Send size={16} /></button>
                      {!hasApi && <small className="form-note">{L === 'bn' ? 'Preview mode: বার্তাটি শুধু এই ব্রাউজারে সংরক্ষিত হবে।' : 'Preview mode: this message stays in this browser.'}</small>}
                    </form>}
                </div>
              </div>
            </div>
          </section>
        </main>

        <footer className="site-footer">
          <div className="page-width">
            <div className="footer-main">
              <div className="footer-brand"><a href="#home" className="brand"><span className="brand__mark">B<span>.</span></span><span className="brand__words"><strong>BelalWebCreation</strong><small>Independent web studio</small></span></a><p>{L === 'bn' ? 'রাজশাহী থেকে ব্যবসার জন্য ওয়েব প্রোডাক্ট তৈরি করি।' : 'Building useful web products for businesses, from Rajshahi, Bangladesh.'}</p></div>
              <div className="footer-col"><small>{L === 'bn' ? 'নেভিগেশন' : 'Explore'}</small>{nav.map(([id, label]) => <a key={id} href={'#' + id}>{t(label, L)}</a>)}</div>
              <div className="footer-col"><small>{L === 'bn' ? 'অ্যাকাউন্ট' : 'Accounts'}</small><a href="/login">{L === 'bn' ? 'ক্লায়েন্ট পোর্টাল' : 'Client portal'}</a><a href="/coworker/apply">{L === 'bn' ? 'সহকর্মী হিসেবে আবেদন' : 'Apply to collaborate'}</a><a href="/admin">Admin</a></div>
            </div>
            <div className="footer-bottom"><span>© {new Date().getFullYear()} Belal Hossain · BelalWebCreation</span><span>{t(site.location, L)}</span><a href="#home">{L === 'bn' ? 'উপরে ফিরুন' : 'Back to top'}↑</a></div>
          </div>
        </footer>
        <a className="whatsapp-float" href={siteInfo.whatsappLink} target="_blank" rel="noreferrer" aria-label="Chat on WhatsApp"><MessageCircle size={20} /><span>WhatsApp</span></a>
        <BelalWebAI lang={L} />
        {showSignInPrompt && <SignInPrompt lang={L} onDismiss={dismissSignInPrompt} onSignedIn={completePromptSignIn} />}
        {profile && <CoworkerProfileModal coworker={profile} projects={projects} lang={L} onClose={() => setProfile(null)} />}{openPost && <BlogPostModal post={openPost} lang={L} onClose={() => setOpenPost(null)} />}{previewProject && (() => {
          const previewList = [...projects, ...liveDemos].filter((item) => (item.liveUrl || item.live) && item.slug !== 'sojib-auto-gps')
          const idx = previewList.findIndex((item) => item === previewProject || (item.slug && item.slug === previewProject.slug) || ((item.liveUrl || item.live) === (previewProject.liveUrl || previewProject.live)))
          const step = (dir) => { if (previewList.length > 1 && idx >= 0) setPreviewProject(previewList[(idx + dir + previewList.length) % previewList.length]) }
          return <ProjectPreviewDialog project={previewProject} lang={L} onClose={() => setPreviewProject(null)} onPrev={() => step(-1)} onNext={() => step(1)} />
        })()}
      </div>
    </MotionConfig>
  )
}
