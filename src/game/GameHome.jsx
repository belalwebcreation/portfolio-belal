import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight, ArrowUpRight, Box, Briefcase, ChevronDown, ChevronUp, CodeXml,
  Download, Eye, Gamepad2, Gauge, House, Keyboard, Layers, Mail, MapPin,
  MessageCircle, Moon, Newspaper, Quote, Route, Sun, Users, Volume2, VolumeX,
  Wrench, X,
} from 'lucide-react'
import World3D from './World3D'
import { useGameStore } from './store'
import '../styles/game-world.css'

/* ------------------------------------------------------------------ helpers */

// Bilingual fields are { en, bn }; some fields (e.g. category) may be strings.
const t = (value, lang) => {
  if (value == null) return ''
  if (typeof value === 'string') return value
  return value[lang] ?? value.en ?? value.bn ?? ''
}

const ZONES = [
  { id: 'home', en: 'Home', bn: 'হোম', icon: House, anchor: '#home' },
  { id: 'projects', en: 'Projects', bn: 'প্রজেক্ট', icon: Briefcase, anchor: '#projects' },
  { id: 'services', en: 'Services', bn: 'সেবা', icon: Wrench, anchor: '#services' },
  { id: 'skills', en: 'Skills', bn: 'দক্ষতা', icon: CodeXml, anchor: '#skills' },
  { id: 'journey', en: 'Journey', bn: 'যাত্রাপথ', icon: Route, anchor: '#timeline' },
  { id: 'team', en: 'Team', bn: 'টিম', icon: Users, anchor: '#team' },
  { id: 'blog', en: 'Blog', bn: 'ব্লগ', icon: Newspaper, anchor: '#blog' },
  { id: 'contact', en: 'Contact', bn: 'যোগাযোগ', icon: Mail, anchor: '#contact' },
]

const HEADLINE = {
  en: 'I build websites and web apps for businesses.',
  bn: 'ব্যবসার জন্য ওয়েবসাইট ও ওয়েব অ্যাপ তৈরি করি।',
}

// Opt-in UI sound: a tiny Web Audio oscillator beep, no audio files, muted
// by default (the store's `sound` flag starts off and gates every call).
let audioContext = null
function beep(enabled, frequency = 660) {
  if (!enabled || typeof window === 'undefined') return
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    if (!audioContext) audioContext = new Ctx()
    if (audioContext.state === 'suspended') audioContext.resume()
    const osc = audioContext.createOscillator()
    const gain = audioContext.createGain()
    const now = audioContext.currentTime
    osc.type = 'sine'
    osc.frequency.setValueAtTime(frequency, now)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.055, now + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1)
    osc.connect(gain).connect(audioContext.destination)
    osc.start(now)
    osc.stop(now + 0.11)
  } catch {
    /* sound is decoration only — never let it break the UI */
  }
}

const isLowEndDevice = () => {
  if (typeof navigator === 'undefined') return false
  const cores = navigator.hardwareConcurrency
  const memory = navigator.deviceMemory
  return (typeof cores === 'number' && cores > 0 && cores <= 2)
    || (typeof memory === 'number' && memory > 0 && memory <= 2)
}

const isMobileLike = () => {
  if (typeof window === 'undefined') return false
  const coarse = typeof window.matchMedia === 'function'
    && window.matchMedia('(pointer: coarse)').matches
  return window.innerWidth < 760 || (coarse && window.innerWidth < 1024)
}

// Returns '' when 3D is fine, otherwise the reason lite mode should start on.
function detectLiteReason() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return ''
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
    if (!gl) return 'webgl'
    const lose = gl.getExtension('WEBGL_lose_context')
    if (lose) lose.loseContext()
  } catch {
    return 'webgl'
  }
  if (typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'motion'
  if (isLowEndDevice()) return 'low'
  return ''
}

const initials = (name) => String(name || 'C').trim().split(/\s+/)
  .slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || 'C'

const skillName = (item, lang) => (typeof item === 'string'
  ? item
  : t(item?.name ?? item?.title ?? item?.skill, lang))

/* ------------------------------------------------------- mobile joystick */

// Touch / pointer drag pad for play mode. Dispatches
// window 'game-joystick' CustomEvents with { detail: { x, y } } in
// screen space (x: -1 left … 1 right, y: -1 up … 1 down), and resets
// to { x: 0, y: 0 } on release, cancel and unmount.
function Joystick({ lang }) {
  const padRef = useRef(null)
  const pointerRef = useRef(null)
  const [knob, setKnob] = useState({ x: 0, y: 0 })

  const dispatch = useCallback((x, y) => {
    window.dispatchEvent(new CustomEvent('game-joystick', { detail: { x, y } }))
  }, [])

  const reset = useCallback(() => {
    pointerRef.current = null
    setKnob({ x: 0, y: 0 })
    dispatch(0, 0)
  }, [dispatch])

  useEffect(() => () => dispatch(0, 0), [dispatch])

  const updateFromEvent = (event) => {
    const pad = padRef.current
    if (!pad) return
    const rect = pad.getBoundingClientRect()
    const radius = rect.width / 2
    if (!radius) return
    let x = (event.clientX - (rect.left + radius)) / radius
    let y = (event.clientY - (rect.top + radius)) / radius
    const magnitude = Math.hypot(x, y)
    if (magnitude > 1) { x /= magnitude; y /= magnitude }
    setKnob({ x, y })
    dispatch(x, y)
  }

  return (
    <div
      ref={padRef}
      className="gw-joystick"
      role="application"
      aria-label={lang === 'bn'
        ? 'রোভার চালানোর জয়স্টিক — টেনে ধরুন'
        : 'Rover joystick — drag to drive'}
      onPointerDown={(event) => {
        pointerRef.current = event.pointerId
        event.currentTarget.setPointerCapture?.(event.pointerId)
        updateFromEvent(event)
      }}
      onPointerMove={(event) => {
        if (pointerRef.current === event.pointerId) updateFromEvent(event)
      }}
      onPointerUp={(event) => {
        if (pointerRef.current === event.pointerId) reset()
      }}
      onPointerCancel={reset}
      onContextMenu={(event) => event.preventDefault()}
    >
      <span className="gw-joystick-ring" aria-hidden="true" />
      <span
        className="gw-joystick-knob"
        aria-hidden="true"
        style={{ transform: `translate(${knob.x * 34}px, ${knob.y * 34}px)` }}
      />
    </div>
  )
}

/* ---------------------------------------------------------------- GameHome */

export default function GameHome({
  lang = 'bn',
  dark = false,
  setDark,
  setLang,
  projects = [],
  demos = [],
  services = [],
  skills = [],
  timeline = [],
  coworkers = [],
  blogPosts = [],
  testimonials = [],
  siteInfo = {},
  onPreview,
  onCoworker,
  onBlog,
  accountUser,
  onOpenContact,
}) {
  const zone = useGameStore((state) => state.zone)
  const setZone = useGameStore((state) => state.setZone)
  const playMode = useGameStore((state) => state.playMode)
  const setPlayMode = useGameStore((state) => state.setPlayMode)
  const quality = useGameStore((state) => state.quality)
  const setQuality = useGameStore((state) => state.setQuality)
  const sound = useGameStore((state) => state.sound)
  const setSound = useGameStore((state) => state.setSound)
  const nearProject = useGameStore((state) => state.nearProject)
  const selectedSkill = useGameStore((state) => state.selectedSkill)
  const setSelectedSkill = useGameStore((state) => state.setSelectedSkill)

  const [ownerFilter, setOwnerFilter] = useState('all') // all | belal | coworker
  const [categoryFilter, setCategoryFilter] = useState('all') // category en key
  const [panelOpen, setPanelOpen] = useState(true)
  const [liteReason] = useState(detectLiteReason)
  const [manualLite, setManualLite] = useState(false)
  const [force3D, setForce3D] = useState(false)

  const bn = lang === 'bn'
  const lite = manualLite || (Boolean(liteReason) && !force3D)
  const activeZone = ZONES.some((item) => item.id === zone) ? zone : 'home'

  const whatsappLink = siteInfo?.whatsappLink
    || (siteInfo?.whatsapp
      ? `https://wa.me/${String(siteInfo.whatsapp).replace(/\D/g, '')}`
      : 'https://wa.me/8801791453976')
  const whatsappLabel = siteInfo?.whatsapp || '+8801791453976'
  const email = siteInfo?.email || 'belalwebcreation@gmail.com'
  const socials = useMemo(() => {
    if (Array.isArray(siteInfo?.socials)) {
      return siteInfo.socials.filter((social) => social?.url && social?.label)
    }
    if (siteInfo?.socials && typeof siteInfo.socials === 'object') {
      return Object.entries(siteInfo.socials)
        .filter(([, url]) => typeof url === 'string' && url)
        .map(([label, url]) => ({ label, url }))
    }
    return []
  }, [siteInfo])

  /* ------------------------------------------------------------ derived */

  const categories = useMemo(() => {
    const seen = new Map()
    ;(projects || []).forEach((project) => {
      const key = t(project?.category, 'en') || t(project?.category, lang)
      if (key && !seen.has(key)) seen.set(key, t(project?.category, lang) || key)
    })
    return [...seen.entries()].map(([key, label]) => ({ key, label }))
  }, [projects, lang])

  // The 3D world takes one filter: the visible (localised) category label,
  // or the owner filter ('belal' / 'coworker') when no category is chosen.
  const filterProp = categoryFilter !== 'all'
    ? (categories.find((item) => item.key === categoryFilter)?.label || categoryFilter)
    : ownerFilter

  const visibleProjects = useMemo(() => (projects || []).filter((project) => {
    const key = t(project?.category, 'en') || t(project?.category, lang)
    const categoryOk = categoryFilter === 'all' || key === categoryFilter
    const ownerOk = ownerFilter === 'all'
      || (ownerFilter === 'coworker' ? Boolean(project?.coworker) : !project?.coworker)
    return categoryOk && ownerOk
  }), [projects, categoryFilter, ownerFilter, lang])

  const liveDemos = useMemo(
    () => (demos || []).filter((demo) => demo?.liveUrl || demo?.live),
    [demos],
  )

  const serviceGroups = useMemo(() => {
    const groups = [
      { key: 'websites', title: { en: 'Websites that bring customers', bn: 'গ্রাহক আনার ওয়েবসাইট' }, match: /website|e-commerce|news portal|redesign/i },
      { key: 'systems', title: { en: 'Dashboards & business systems', bn: 'ড্যাশবোর্ড ও ব্যবসায়িক সিস্টেম' }, match: /dashboard|management|gps|travel/i },
      { key: 'apps', title: { en: 'Custom apps & APIs', bn: 'কাস্টম অ্যাপ ও API' }, match: /application|mern|api/i },
    ]
    const used = new Set()
    const grouped = groups.map((group) => ({
      ...group,
      items: (services || []).filter((service) => {
        const hit = group.match.test(service?.title?.en || t(service?.title, 'en'))
        if (hit && !used.has(service)) { used.add(service); return true }
        return false
      }),
    }))
    const rest = (services || []).filter((service) => !used.has(service))
    if (rest.length) grouped[2].items.push(...rest)
    return grouped.filter((group) => group.items.length)
  }, [services])

  const skillCount = useMemo(
    () => (skills || []).reduce((sum, group) => sum + (group?.items?.length || 0), 0),
    [skills],
  )

  // nearProject may arrive as a project object or as a slug / id string.
  const near = useMemo(() => {
    if (!nearProject) return null
    if (typeof nearProject === 'object') return nearProject
    const needle = String(nearProject).toLowerCase()
    return [...(projects || []), ...(demos || [])].find((item) => (
      String(item?.slug || '').toLowerCase() === needle
      || String(item?.id || item?._id || '') === needle
      || t(item?.title, 'en').toLowerCase() === needle
    )) || null
  }, [nearProject, projects, demos])
  const nearIsProtected = near?.slug === 'sojib-auto-gps'

  const selectedSkillLabel = selectedSkill
    ? skillName(selectedSkill, lang)
      || t(selectedSkill?.name ?? selectedSkill?.title, lang)
    : ''
  const selectedSkillGroup = useMemo(() => {
    if (!selectedSkillLabel) return null
    return (skills || []).find((group) => (group?.items || [])
      .some((item) => skillName(item, lang) === selectedSkillLabel
        || skillName(item, 'en') === selectedSkillLabel)) || null
  }, [skills, selectedSkillLabel, lang])
  const selectedSkillProjects = useMemo(() => {
    if (!selectedSkillLabel) return []
    const needle = selectedSkillLabel.toLowerCase()
    return (projects || []).filter((project) => (project?.tech || []).some((tech) => {
      const value = String(tech).toLowerCase()
      return value.includes(needle) || needle.includes(value)
    }))
  }, [projects, selectedSkillLabel])

  /* -------------------------------------------------------------- effects */

  // Quality auto-detect, once: mobile / low-end starts low, else high.
  const qualitySetRef = useRef(false)
  useEffect(() => {
    if (qualitySetRef.current) return
    qualitySetRef.current = true
    setQuality(isMobileLike() || isLowEndDevice() ? 'low' : 'high')
  }, [setQuality])

  // Soft beep on zone change (only when sound is opted in).
  const soundRef = useRef(sound)
  soundRef.current = sound
  const previousZoneRef = useRef(zone)
  useEffect(() => {
    if (previousZoneRef.current === zone) return
    previousZoneRef.current = zone
    beep(soundRef.current, zone === 'home' ? 520 : 660)
  }, [zone])

  const openNear = useCallback(() => {
    if (!near) return
    beep(soundRef.current, 880)
    if (nearIsProtected) {
      const text = encodeURIComponent(bn
        ? 'Sojib Auto GPS ড্যাশবোর্ডের walkthrough দেখতে চাই।'
        : 'Could you show me a walkthrough of the Sojib Auto GPS dashboard?')
      window.open(`${whatsappLink}?text=${text}`, '_blank', 'noopener,noreferrer')
    } else if (onPreview) {
      onPreview(near)
    }
  }, [near, nearIsProtected, bn, whatsappLink, onPreview])

  // Play mode keys: E opens the nearby project, Esc leaves play mode.
  useEffect(() => {
    if (!playMode) return undefined
    const onKeyDown = (event) => {
      const target = event.target
      const typing = target && (target.tagName === 'INPUT'
        || target.tagName === 'TEXTAREA'
        || target.tagName === 'SELECT'
        || target.isContentEditable)
      if (typing || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key === 'Escape') {
        setPlayMode(false)
      } else if ((event.key === 'e' || event.key === 'E') && near) {
        event.preventDefault()
        openNear()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [playMode, near, openNear, setPlayMode])

  /* ------------------------------------------------------------- handlers */

  const goZone = (nextZone) => {
    if (nextZone === activeZone) beep(sound, 520)
    setZone(nextZone)
    if (!playMode) setPanelOpen(true)
  }

  const togglePlayMode = () => {
    const next = !playMode
    beep(sound, next ? 740 : 440)
    setPlayMode(next)
    if (next) setPanelOpen(false)
  }

  const openContactForm = () => {
    beep(sound, 880)
    if (onOpenContact) {
      onOpenContact()
    } else {
      document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' })
    }
  }

  const walkthroughHref = `${whatsappLink}?text=${encodeURIComponent(bn
    ? 'Sojib Auto GPS ড্যাশবোর্ডের walkthrough দেখতে চাই।'
    : 'Could you show me a walkthrough of the Sojib Auto GPS dashboard?')}`

  /* ---------------------------------------------------------- panel bodies */

  const renderProjectRow = (project, index) => {
    const protectedProject = project?.slug === 'sojib-auto-gps'
    const live = project?.liveUrl || project?.live
    const title = t(project?.title, lang)
    return (
      <article className="gw-row" key={project?.slug || project?.id || project?._id || index}>
        <div className="gw-row-main">
          <div className="gw-row-meta">
            {t(project?.category, lang) && <span>{t(project.category, lang)}</span>}
            <span className={`gw-status${live && !protectedProject ? ' gw-status--live' : ''}`}>
              <i aria-hidden="true" />
              {protectedProject
                ? (bn ? 'সুরক্ষিত ডেমো' : 'Private walkthrough')
                : live
                  ? (bn ? 'লাইভ প্রজেক্ট' : 'Live project')
                  : (bn ? 'ডেভেলপমেন্ট চলছে' : 'In development')}
            </span>
          </div>
          {protectedProject || !onPreview ? (
            <h3 className="gw-row-title">{title}</h3>
          ) : (
            <button
              type="button"
              className="gw-row-title gw-row-title--button"
              onClick={() => { beep(sound, 880); onPreview(project) }}
              aria-label={bn ? `প্রজেক্ট দেখুন: ${title}` : `View project: ${title}`}
            >
              {title}
            </button>
          )}
          {t(project?.desc, lang) && <p className="gw-row-desc">{t(project.desc, lang)}</p>}
          {(project?.tech || []).length > 0 && (
            <div className="gw-chips gw-chips--tech">
              {project.tech.map((tech) => <span key={tech}>{tech}</span>)}
            </div>
          )}
          {project?.coworker && onCoworker && (
            <button
              type="button"
              className="gw-coworker-chip"
              onClick={() => { beep(sound, 880); onCoworker(project.coworker) }}
            >
              <span className="gw-avatar gw-avatar--small" aria-hidden="true">
                {project.coworker.avatarUrl
                  ? <img src={project.coworker.avatarUrl} alt="" loading="lazy" />
                  : initials(project.coworker.name)}
              </span>
              <span>
                {project.coworker.name}
                {project.coworkerRole ? ` · ${t(project.coworkerRole, lang)}` : ''}
              </span>
            </button>
          )}
        </div>
        <div className="gw-row-action">
          {protectedProject ? (
            <a
              className="gw-action-link"
              href={walkthroughHref}
              target="_blank"
              rel="noreferrer"
              onClick={() => beep(sound, 880)}
            >
              <MessageCircle size={16} aria-hidden="true" />
              {bn ? 'Walkthrough চাই' : 'Request walkthrough'}
            </a>
          ) : onPreview && (
            <button
              type="button"
              className="gw-action-link"
              onClick={() => { beep(sound, 880); onPreview(project) }}
              aria-label={bn ? `প্রজেক্ট দেখুন: ${title}` : `View project: ${title}`}
            >
              <Eye size={16} aria-hidden="true" />
              {bn ? 'দেখুন' : 'View'}
            </button>
          )}
        </div>
      </article>
    )
  }

  const renderDemoRow = (demo, index) => {
    const title = t(demo?.title, lang) || (bn ? 'লাইভ ওয়েবসাইট ডেমো' : 'Live website demo')
    return (
      <button
        type="button"
        className="gw-demo-row"
        key={demo?.slug || demo?.id || demo?._id || demo?.liveUrl || demo?.live || index}
        onClick={() => { beep(sound, 880); if (onPreview) onPreview(demo) }}
        aria-label={bn ? `ডেমো দেখুন: ${title}` : `Preview demo: ${title}`}
      >
        <span className="gw-demo-copy">
          <strong>{title}</strong>
          <small>{t(demo?.category, lang) || (bn ? 'লাইভ ডেমো' : 'Live demo')}</small>
        </span>
        <span className="gw-status gw-status--live"><i aria-hidden="true" />{bn ? 'লাইভ' : 'Live'}</span>
        <ArrowUpRight size={17} aria-hidden="true" />
      </button>
    )
  }

  const emptyNote = (en, bnText) => <p className="gw-empty">{bn ? bnText : en}</p>

  const panelBodies = {
    home: (
      <>
        <div className="gw-stats" aria-label={bn ? 'সংক্ষেপে' : 'At a glance'}>
          <span><strong>{projects.length}</strong>{bn ? 'প্রজেক্ট' : 'Projects'}</span>
          <span><strong>{liveDemos.length}</strong>{bn ? 'লাইভ ডেমো' : 'Live demos'}</span>
          <span><strong>{services.length}</strong>{bn ? 'সেবা' : 'Services'}</span>
          <span><strong>{skillCount}</strong>{bn ? 'দক্ষতা' : 'Skills'}</span>
        </div>
        <p className="gw-panel-intro">
          {bn
            ? 'উপরের জোনগুলোতে ঘুরে কাজ, সেবা আর যাত্রাপথ দেখুন — অথবা Play Mode-এ রোভার চালিয়ে প্রজেক্টের কাছে যান।'
            : 'Jump between zones to see the work, services and journey — or switch on Play Mode and drive the rover up to a project.'}
        </p>
        {projects.length > 0 && (
          <>
            <h3 className="gw-subhead">{bn ? 'নির্বাচিত কাজ' : 'Featured work'}</h3>
            <div className="gw-list">
              {[...projects]
                .sort((a, b) => Number(Boolean(b?.featured)) - Number(Boolean(a?.featured)))
                .slice(0, 3)
                .map(renderProjectRow)}
            </div>
          </>
        )}
        {liveDemos.length > 0 && (
          <>
            <h3 className="gw-subhead">{bn ? 'নিজে দেখে নিন — লাইভ ডেমো' : 'See it in action — live demos'}</h3>
            <div className="gw-list">{liveDemos.slice(0, 3).map(renderDemoRow)}</div>
          </>
        )}
      </>
    ),

    projects: (
      <>
        <div className="gw-filter-group" role="group" aria-label={bn ? 'কার কাজ' : 'Filter by contributor'}>
          {[
            ['all', bn ? 'সব' : 'All'],
            ['belal', 'Belal'],
            ['coworker', bn ? 'সহযোগী' : 'Coworker'],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={`gw-chip${ownerFilter === value ? ' gw-chip--active' : ''}`}
              aria-pressed={ownerFilter === value}
              onClick={() => { beep(sound, 740); setOwnerFilter(value) }}
            >
              {label}
            </button>
          ))}
        </div>
        {categories.length > 0 && (
          <div className="gw-filter-group" role="group" aria-label={bn ? 'ক্যাটাগরি' : 'Filter by category'}>
            <button
              type="button"
              className={`gw-chip${categoryFilter === 'all' ? ' gw-chip--active' : ''}`}
              aria-pressed={categoryFilter === 'all'}
              onClick={() => { beep(sound, 740); setCategoryFilter('all') }}
            >
              {bn ? 'সব ক্যাটাগরি' : 'All categories'}
            </button>
            {categories.map((category) => (
              <button
                type="button"
                key={category.key}
                className={`gw-chip${categoryFilter === category.key ? ' gw-chip--active' : ''}`}
                aria-pressed={categoryFilter === category.key}
                onClick={() => { beep(sound, 740); setCategoryFilter(category.key) }}
              >
                {category.label}
              </button>
            ))}
          </div>
        )}
        <div className="gw-list">
          {visibleProjects.length
            ? visibleProjects.map(renderProjectRow)
            : emptyNote('No projects match this filter yet.', 'এই ফিল্টারে এখনো কোনো প্রজেক্ট নেই।')}
        </div>
        {liveDemos.length > 0 && (
          <>
            <h3 className="gw-subhead">{bn ? 'লাইভ ডেমো' : 'Live demos'}</h3>
            <div className="gw-list">{liveDemos.map(renderDemoRow)}</div>
          </>
        )}
      </>
    ),

    services: serviceGroups.length ? (
      <>
        <p className="gw-panel-intro">
          {bn
            ? 'ব্যবসার ধরন অনুযায়ী সাজানো সেবা — ওয়েবসাইট থেকে ড্যাশবোর্ড ও কাস্টম অ্যাপ পর্যন্ত।'
            : 'Services grouped around how your business works — from websites to dashboards and custom apps.'}
        </p>
        {serviceGroups.map((group) => (
          <div className="gw-group" key={group.key}>
            <h3 className="gw-subhead">{t(group.title, lang)}</h3>
            <div className="gw-list">
              {group.items.map((service, index) => (
                <article className="gw-row gw-row--plain" key={service?.id || service?._id || index}>
                  <div className="gw-row-main">
                    <h4 className="gw-row-title">{t(service?.title, lang)}</h4>
                    {t(service?.desc, lang) && <p className="gw-row-desc">{t(service.desc, lang)}</p>}
                  </div>
                </article>
              ))}
            </div>
          </div>
        ))}
        <button type="button" className="gw-action-link gw-action-link--block" onClick={() => goZone('contact')}>
          {bn ? 'আপনার প্রজেক্ট নিয়ে আলোচনা করুন' : 'Discuss your project'}
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      </>
    ) : emptyNote('Services will appear here soon.', 'সেবার তালিকা শিগগিরই আসছে।'),

    skills: (skills || []).length ? (
      <>
        {selectedSkillLabel && (
          <div className="gw-skill-detail" role="status">
            <div className="gw-skill-detail-head">
              <strong>{selectedSkillLabel}</strong>
              {selectedSkillGroup && (
                <span className="gw-status">{t(selectedSkillGroup.group, lang)}</span>
              )}
              <button
                type="button"
                className="gw-icon-button gw-icon-button--small"
                aria-label={bn ? 'নির্বাচন মুছুন' : 'Clear selected skill'}
                onClick={() => { beep(sound, 440); setSelectedSkill(null) }}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
            <p>
              {selectedSkillProjects.length
                ? (bn
                  ? 'এই দক্ষতা ব্যবহার হয়েছে এমন প্রজেক্ট:'
                  : 'Projects built with this skill:')
                : (bn
                  ? `${selectedSkillGroup ? t(selectedSkillGroup.group, lang) : ''} টুলকিটের অংশ — প্রতিদিনের কাজে ব্যবহৃত হয়।`
                  : `Part of the ${selectedSkillGroup ? t(selectedSkillGroup.group, lang) : ''} toolkit, used in day-to-day delivery.`)}
            </p>
            {selectedSkillProjects.length > 0 && (
              <div className="gw-list">{selectedSkillProjects.map(renderProjectRow)}</div>
            )}
          </div>
        )}
        {(skills || []).map((group, groupIndex) => (
          <div className="gw-group" key={t(group?.group, 'en') || groupIndex}>
            <h3 className="gw-subhead">{t(group?.group, lang)}</h3>
            <div className="gw-filter-group">
              {(group?.items || []).map((item) => {
                const name = skillName(item, lang)
                const active = name === selectedSkillLabel
                return (
                  <button
                    type="button"
                    key={name}
                    className={`gw-chip${active ? ' gw-chip--active' : ''}`}
                    aria-pressed={active}
                    onClick={() => { beep(sound, 740); setSelectedSkill(active ? null : name) }}
                  >
                    {name}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </>
    ) : emptyNote('Skills will appear here soon.', 'দক্ষতার তালিকা শিগগিরই আসছে।'),

    journey: (timeline || []).length ? (
      <ol className="gw-timeline">
        {timeline.map((item, index) => (
          <li key={`${item?.year || index}-${index}`}>
            <span className="gw-timeline-year">{item?.year}</span>
            <span className="gw-timeline-dot" aria-hidden="true" />
            <div>
              <h3 className="gw-row-title">{t(item?.title, lang)}</h3>
              {t(item?.desc, lang) && <p className="gw-row-desc">{t(item.desc, lang)}</p>}
            </div>
          </li>
        ))}
      </ol>
    ) : emptyNote('The journey will appear here soon.', 'যাত্রাপথ শিগগিরই আসছে।'),

    team: (coworkers || []).length ? (
      <div className="gw-list">
        {coworkers.map((coworker, index) => {
          const count = coworker?.projectCount ?? (projects || []).filter((project) => (
            project?.coworker
            && (project.coworker.id === coworker?.id
              || project.coworker.slug === coworker?.slug)
          )).length
          return (
            <button
              type="button"
              className="gw-team-card"
              key={coworker?.slug || coworker?.id || coworker?._id || index}
              onClick={() => { beep(sound, 880); if (onCoworker) onCoworker(coworker) }}
              aria-label={bn ? `${coworker?.name}-এর প্রোফাইল দেখুন` : `View ${coworker?.name}'s profile`}
            >
              <span className="gw-avatar" aria-hidden="true">
                {coworker?.avatarUrl
                  ? <img src={coworker.avatarUrl} alt="" loading="lazy" />
                  : initials(coworker?.name)}
              </span>
              <span className="gw-team-copy">
                <strong>{coworker?.name}</strong>
                <small>{t(coworker?.role, lang) || t(coworker?.specialty, lang)}</small>
                {coworker?.location && (
                  <small className="gw-team-location">
                    <MapPin size={13} aria-hidden="true" />{coworker.location}
                  </small>
                )}
                {(coworker?.skills || []).length > 0 && (
                  <span className="gw-chips gw-chips--tech">
                    {coworker.skills.slice(0, 5).map((item) => <span key={item}>{item}</span>)}
                  </span>
                )}
              </span>
              <span className="gw-status">
                {count} {bn ? 'টি প্রজেক্ট' : (count === 1 ? 'project' : 'projects')}
              </span>
            </button>
          )
        })}
      </div>
    ) : emptyNote(
      'Collaborator profiles will appear here as they are published.',
      'সহযোগীদের প্রোফাইল প্রকাশ হলেই এখানে দেখা যাবে।',
    ),

    blog: (
      <>
        {(blogPosts || []).length ? (
          <div className="gw-list">
            {blogPosts.map((post, index) => {
              const excerpt = t(post?.desc, lang) || t(post?.body, lang)
              return (
                <button
                  type="button"
                  className="gw-blog-row"
                  key={post?.slug || post?.id || post?._id || index}
                  onClick={() => { beep(sound, 880); if (onBlog) onBlog(post) }}
                  aria-label={bn ? `পড়ুন: ${t(post?.title, lang)}` : `Read: ${t(post?.title, lang)}`}
                >
                  <span className="gw-blog-copy">
                    {t(post?.category, lang) && <small>{t(post.category, lang)}</small>}
                    <strong>{t(post?.title, lang)}</strong>
                    {excerpt && (
                      <span>{excerpt.length > 140 ? `${excerpt.slice(0, 140)}…` : excerpt}</span>
                    )}
                  </span>
                  <ArrowUpRight size={17} aria-hidden="true" />
                </button>
              )
            })}
          </div>
        ) : emptyNote('Notes from the work are coming soon.', 'কাজের অভিজ্ঞতা নিয়ে লেখা শিগগিরই আসছে।')}
        {(testimonials || []).length > 0 && (
          <>
            <h3 className="gw-subhead">{bn ? 'ক্লায়েন্ট মতামত' : 'Client notes'}</h3>
            <div className="gw-list">
              {testimonials.map((item, index) => (
                <blockquote className="gw-quote" key={item?._id || item?.id || index}>
                  <Quote size={16} aria-hidden="true" />
                  <p>{t(item?.content ?? item?.quote ?? item?.text, lang)}</p>
                  <cite>
                    {item?.clientName || item?.name || item?.author || ''}
                    {(t(item?.role, lang) || item?.company)
                      ? ` · ${t(item?.role, lang) || item.company}`
                      : ''}
                  </cite>
                </blockquote>
              ))}
            </div>
          </>
        )}
      </>
    ),

    contact: (
      <>
        <p className="gw-panel-intro">
          {bn
            ? 'প্রজেক্টের লক্ষ্য, সময় বা বাজেট — যা জানা আছে জানান। সেখান থেকেই আলোচনা শুরু হবে।'
            : 'Share the goal, timeline or budget you have in mind. We can take it from there.'}
        </p>
        {accountUser && (
          <p className="gw-account-note">
            {bn ? 'সাইন ইন করা আছে: ' : 'Signed in as '}
            <strong>{accountUser.name || accountUser.fullName || accountUser.email}</strong>
            {' · '}
            <a href={accountUser.accountType === 'admin'
              ? '/admin'
              : accountUser.accountType === 'coworker' ? '/coworker' : '/client'}
            >
              {bn ? 'আপনার পোর্টাল' : 'Your portal'}
            </a>
          </p>
        )}
        <div className="gw-contact-list">
          <a href={`mailto:${email}`} onClick={() => beep(sound, 880)}>
            <span className="gw-contact-icon"><Mail size={17} aria-hidden="true" /></span>
            <span><small>{bn ? 'ইমেইল' : 'Email'}</small><strong>{email}</strong></span>
            <ArrowUpRight size={16} aria-hidden="true" />
          </a>
          <a href={whatsappLink} target="_blank" rel="noreferrer" onClick={() => beep(sound, 880)}>
            <span className="gw-contact-icon"><MessageCircle size={17} aria-hidden="true" /></span>
            <span><small>WhatsApp</small><strong>{whatsappLabel}</strong></span>
            <ArrowUpRight size={16} aria-hidden="true" />
          </a>
          {t(siteInfo?.location, lang) && (
            <div>
              <span className="gw-contact-icon"><MapPin size={17} aria-hidden="true" /></span>
              <span>
                <small>{bn ? 'অবস্থান' : 'Based in'}</small>
                <strong>{t(siteInfo.location, lang)}</strong>
              </span>
            </div>
          )}
        </div>
        {socials.length > 0 && (
          <div className="gw-filter-group" aria-label={bn ? 'সোশ্যাল প্রোফাইল' : 'Social profiles'}>
            {socials.map((social) => (
              <a
                key={social.label}
                className="gw-chip gw-chip--link"
                href={social.url}
                target="_blank"
                rel="noreferrer"
                onClick={() => beep(sound, 740)}
              >
                {social.label}<ArrowUpRight size={13} aria-hidden="true" />
              </a>
            ))}
          </div>
        )}
        <button type="button" className="gw-button gw-button--lime gw-button--block" onClick={openContactForm}>
          {bn ? 'নিচের ফর্মে বার্তা পাঠান' : 'Send a message with the form below'}
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      </>
    ),
  }

  const panelTitles = {
    home: bn ? 'ওয়ার্ল্ডটি ঘুরে দেখুন' : 'Explore the world',
    projects: bn ? 'প্রজেক্ট ও লাইভ ডেমো' : 'Projects & live demos',
    services: bn ? 'সেবা' : 'Services',
    skills: bn ? 'কারিগরি দক্ষতা' : 'Skills',
    journey: bn ? 'যাত্রাপথ' : 'The journey',
    team: bn ? 'সহযোগী টিম' : 'Meet the coworkers',
    blog: bn ? 'ব্লগ ও ক্লায়েন্ট মতামত' : 'Blog & client notes',
    contact: bn ? 'যোগাযোগ' : 'Contact',
  }

  /* --------------------------------------------------------------- controls */

  const renderControls = () => (
    <div className="gw-controls">
      <div className="gw-segmented" role="group" aria-label={bn ? 'ভাষা' : 'Language'}>
        <button
          type="button"
          className={lang === 'en' ? 'gw-segmented-active' : ''}
          aria-pressed={lang === 'en'}
          aria-label="English"
          onClick={() => { beep(sound, 740); if (setLang) setLang('en') }}
        >
          EN
        </button>
        <button
          type="button"
          className={lang === 'bn' ? 'gw-segmented-active' : ''}
          aria-pressed={lang === 'bn'}
          aria-label="বাংলা"
          onClick={() => { beep(sound, 740); if (setLang) setLang('bn') }}
        >
          বাংলা
        </button>
      </div>
      <button
        type="button"
        className="gw-icon-button"
        aria-pressed={dark}
        aria-label={dark
          ? (bn ? 'দিনের মোড' : 'Switch to day mode')
          : (bn ? 'রাতের মোড' : 'Switch to night mode')}
        title={dark ? (bn ? 'দিন' : 'Day') : (bn ? 'রাত' : 'Night')}
        onClick={() => { beep(sound, 740); if (setDark) setDark(!dark) }}
      >
        {dark ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
      </button>
      {!lite && (
        <>
          <button
            type="button"
            className="gw-icon-button"
            aria-pressed={sound}
            aria-label={sound
              ? (bn ? 'শব্দ বন্ধ করুন' : 'Turn sound off')
              : (bn ? 'শব্দ চালু করুন' : 'Turn sound on')}
            title={bn ? 'শব্দ' : 'Sound'}
            onClick={() => {
              const next = !sound
              setSound(next)
              beep(next, 880)
            }}
          >
            {sound
              ? <Volume2 size={17} aria-hidden="true" />
              : <VolumeX size={17} aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="gw-pill-button"
            aria-label={bn
              ? `গ্রাফিক্স কোয়ালিটি: ${quality === 'low' ? 'লো' : quality === 'medium' ? 'মিডিয়াম' : 'হাই'} — বদলাতে চাপুন`
              : `Graphics quality: ${quality === 'low' ? 'Low' : quality === 'medium' ? 'Medium' : 'High'} — tap to switch`}
            title={bn ? 'কোয়ালিটি' : 'Quality'}
            onClick={() => {
              beep(sound, 740)
              setQuality(quality === 'high' ? 'medium' : quality === 'medium' ? 'low' : 'high')
            }}
          >
            <Gauge size={15} aria-hidden="true" />
            {quality === 'low'
              ? (bn ? 'লো' : 'Low')
              : quality === 'medium'
                ? (bn ? 'মিডিয়াম' : 'Med')
                : (bn ? 'হাই' : 'High')}
          </button>
        </>
      )}
      {lite ? (
        <button
          type="button"
          className="gw-pill-button"
          aria-label={bn ? '3D মোড চালু করুন' : 'Switch to 3D mode'}
          onClick={() => { setManualLite(false); setForce3D(true) }}
        >
          <Box size={15} aria-hidden="true" />3D
        </button>
      ) : (
        <button
          type="button"
          className="gw-pill-button"
          aria-label={bn ? 'লাইট মোড চালু করুন' : 'Switch to lite mode'}
          onClick={() => { beep(sound, 440); setManualLite(true); setForce3D(false) }}
        >
          <Layers size={15} aria-hidden="true" />{bn ? 'লাইট' : 'Lite'}
        </button>
      )}
    </div>
  )

  const brandButtons = (viewWork) => (
    <div className="gw-brand-actions">
      {viewWork}
      <a
        className="gw-button gw-button--ghost"
        href={whatsappLink}
        target="_blank"
        rel="noreferrer"
        onClick={() => beep(sound, 880)}
      >
        <MessageCircle size={16} aria-hidden="true" />WhatsApp
      </a>
      <a className="gw-button gw-button--ghost" href="/Belal-Hossain-CV.pdf" download>
        <Download size={16} aria-hidden="true" />{bn ? 'CV ডাউনলোড' : 'Download CV'}
      </a>
    </div>
  )

  /* -------------------------------------------------------------- lite mode */

  if (lite) {
    const reasonNote = liteReason === 'webgl'
      ? (bn
        ? 'এই ব্রাউজারে WebGL পাওয়া যায়নি, তাই লাইট মোড দেখানো হচ্ছে।'
        : 'WebGL is not available in this browser, so lite mode is showing.')
      : liteReason === 'motion'
        ? (bn
          ? 'আপনার ডিভাইসে reduced motion চালু আছে, তাই শান্ত লাইট মোড দেখানো হচ্ছে।'
          : 'Reduced motion is on for this device, so a calmer lite mode is showing.')
        : liteReason === 'low'
          ? (bn
            ? 'দ্রুত লোডের জন্য এই ডিভাইসে লাইট মোড দেখানো হচ্ছে।'
            : 'Lite mode is showing for a faster load on this device.')
          : (bn ? 'লাইট মোড চালু আছে।' : 'Lite mode is on.')
    return (
      <section
        className={`gw-root gw-root--lite${dark ? ' gw-root--dark' : ''}`}
        aria-label={bn ? 'BelalWebCreation পরিচিতি' : 'BelalWebCreation introduction'}
      >
        {renderControls()}
        <div className="gw-lite-card">
          <p className="gw-eyebrow">
            <span aria-hidden="true" />
            {bn ? 'Belal Hossain · BelalWebCreation-এর প্রতিষ্ঠাতা' : 'Belal Hossain · Founder, BelalWebCreation'}
          </p>
          <h1 className="gw-headline">{bn ? HEADLINE.bn : HEADLINE.en}</h1>
          <p className="gw-brand-sub">
            {bn
              ? 'ওয়েবসাইট, ড্যাশবোর্ড এবং সেগুলোর পেছনের সিস্টেম — আপনার ব্যবসা ও গ্রাহকের কাজের ধরন ধরে তৈরি।'
              : 'Websites, dashboards and the systems behind them — shaped around how your business and customers work.'}
          </p>
          {brandButtons(
            <a className="gw-button gw-button--lime" href="#projects">
              {bn ? 'কাজ দেখুন' : 'View work'}<ArrowRight size={16} aria-hidden="true" />
            </a>,
          )}
          <nav className="gw-lite-zones" aria-label={bn ? 'বিভাগে যান' : 'Jump to a section'}>
            {ZONES.map((item) => (
              <a key={item.id} className="gw-chip gw-chip--link" href={item.anchor}>
                <item.icon size={14} aria-hidden="true" />
                {bn ? item.bn : item.en}
              </a>
            ))}
          </nav>
          <div className="gw-lite-foot">
            <p>{reasonNote}</p>
            <button
              type="button"
              className="gw-button gw-button--ghost"
              onClick={() => { setManualLite(false); setForce3D(true) }}
            >
              <Box size={16} aria-hidden="true" />
              {bn ? 'তবুও 3D দেখুন' : 'Try 3D anyway'}
            </button>
          </div>
        </div>
      </section>
    )
  }

  /* --------------------------------------------------------------- 3D mode */

  return (
    <section
      className={`gw-root${dark ? ' gw-root--dark' : ''}${playMode ? ' gw-root--play' : ''}`}
      aria-label={bn ? 'BelalWebCreation 3D ওয়ার্ল্ড' : 'BelalWebCreation 3D world'}
    >
      {/* Decorative 3D canvas; all real content lives in the HUD panels. */}
      <div className="gw-canvas" aria-hidden="true">
        <World3D
          projects={projects}
          demos={demos}
          services={services}
          skills={skills}
          timeline={timeline}
          coworkers={coworkers}
          lang={lang}
          dark={dark}
          filter={filterProp}
          onSelectProject={onPreview}
          onSelectCoworker={onCoworker}
        />
      </div>
      <div className="gw-vignette" aria-hidden="true" />

      <nav className="gw-nav" aria-label={bn ? 'ওয়ার্ল্ডের জোন' : 'World zones'}>
        {ZONES.map((item) => (
          <button
            type="button"
            key={item.id}
            className={`gw-nav-pill${activeZone === item.id ? ' gw-nav-pill--active' : ''}`}
            aria-current={activeZone === item.id ? 'true' : undefined}
            aria-label={bn ? `${item.bn} জোনে যান` : `Go to ${item.en} zone`}
            onClick={() => goZone(item.id)}
          >
            <item.icon size={15} aria-hidden="true" />
            <span>{bn ? item.bn : item.en}</span>
          </button>
        ))}
      </nav>

      {renderControls()}

      {activeZone === 'home' && !playMode ? (
        <div className="gw-brand">
          <p className="gw-eyebrow">
            <span aria-hidden="true" />
            {bn ? 'Belal Hossain · BelalWebCreation-এর প্রতিষ্ঠাতা' : 'Belal Hossain · Founder, BelalWebCreation'}
          </p>
          <h1 className="gw-headline">{bn ? HEADLINE.bn : HEADLINE.en}</h1>
          <p className="gw-brand-sub">
            {bn
              ? 'ওয়েবসাইট, ড্যাশবোর্ড এবং সেগুলোর পেছনের সিস্টেম — আপনার ব্যবসা ও গ্রাহকের কাজের ধরন ধরে তৈরি।'
              : 'Websites, dashboards and the systems behind them — shaped around how your business and customers work.'}
          </p>
          {brandButtons(
            <button
              type="button"
              className="gw-button gw-button--lime"
              onClick={() => goZone('projects')}
            >
              {bn ? 'কাজ দেখুন' : 'View work'}<ArrowRight size={16} aria-hidden="true" />
            </button>,
          )}
        </div>
      ) : (
        <h1 className="gw-sr-only">{bn ? HEADLINE.bn : HEADLINE.en}</h1>
      )}

      <div
        className={`gw-panel${panelOpen ? '' : ' gw-panel--collapsed'}`}
        role="region"
        aria-label={panelTitles[activeZone]}
      >
        <div className="gw-panel-head">
          <h2>{panelTitles[activeZone]}</h2>
          <button
            type="button"
            className="gw-icon-button gw-icon-button--small"
            aria-expanded={panelOpen}
            aria-label={panelOpen
              ? (bn ? 'প্যানেল গুটিয়ে রাখুন' : 'Collapse panel')
              : (bn ? 'প্যানেল খুলুন' : 'Expand panel')}
            onClick={() => { beep(sound, 520); setPanelOpen(!panelOpen) }}
          >
            {panelOpen
              ? <ChevronDown size={16} aria-hidden="true" />
              : <ChevronUp size={16} aria-hidden="true" />}
          </button>
        </div>
        {panelOpen && <div className="gw-panel-body">{panelBodies[activeZone]}</div>}
      </div>

      <div className="gw-play-cluster">
        <button
          type="button"
          className={`gw-button gw-play-button${playMode ? ' gw-play-button--active' : ''}`}
          aria-pressed={playMode}
          aria-label={playMode
            ? (bn ? 'Play Mode বন্ধ করুন' : 'Exit play mode')
            : (bn ? 'Play Mode চালু করুন — রোভার চালান' : 'Start play mode — drive the rover')}
          onClick={togglePlayMode}
        >
          <Gamepad2 size={17} aria-hidden="true" />
          {playMode ? (bn ? 'Play বন্ধ' : 'Exit play') : 'Play Mode'}
        </button>
        <span className="gw-play-hint">
          <Keyboard size={14} aria-hidden="true" />
          {playMode
            ? (bn ? 'WASD চালান · E দেখুন · Esc বের হন' : 'WASD drive · E view · Esc exit')
            : (bn ? 'WASD / জয়স্টিকে রোভার চালান' : 'Drive the rover with WASD / joystick')}
        </span>
      </div>

      <a
        className="gw-whatsapp-pill"
        href={whatsappLink}
        target="_blank"
        rel="noreferrer"
        aria-label={bn ? 'WhatsApp-এ বার্তা পাঠান' : 'Chat on WhatsApp'}
        onClick={() => beep(sound, 880)}
      >
        <MessageCircle size={18} aria-hidden="true" />
        <span>WhatsApp</span>
      </a>

      <div className="gw-rail" role="group" aria-label={bn ? 'জোন নির্দেশক' : 'Zone indicator'}>
        {ZONES.map((item) => (
          <button
            type="button"
            key={item.id}
            className={`gw-rail-dot${activeZone === item.id ? ' gw-rail-dot--active' : ''}`}
            aria-current={activeZone === item.id ? 'true' : undefined}
            aria-label={bn ? `${item.bn} জোনে যান` : `Go to ${item.en} zone`}
            title={bn ? item.bn : item.en}
            onClick={() => goZone(item.id)}
          >
            <span aria-hidden="true" />
          </button>
        ))}
      </div>

      {playMode && <Joystick lang={lang} />}

      {playMode && near && (
        <button
          type="button"
          className="gw-near-prompt"
          onClick={openNear}
          aria-label={nearIsProtected
            ? (bn
              ? `${t(near.title, lang)}-এর walkthrough WhatsApp-এ চান`
              : `Request a walkthrough of ${t(near.title, lang)} on WhatsApp`)
            : (bn
              ? `${t(near.title, lang)} দেখুন`
              : `View ${t(near.title, lang)}`)}
        >
          <span className="gw-near-key" aria-hidden="true">E</span>
          <span>
            {nearIsProtected
              ? (bn
                ? `E চাপুন / ট্যাপ করুন — ${t(near.title, lang)} walkthrough চান`
                : `Press E / Tap to request a walkthrough of ${t(near.title, lang)}`)
              : (bn
                ? `E চাপুন / ট্যাপ করুন — ${t(near.title, lang)} দেখুন`
                : `Press E / Tap to view ${t(near.title, lang)}`)}
          </span>
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      )}
    </section>
  )
}
