import {
  Component, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState,
} from 'react'
import {
  ArrowRight, ArrowUpRight, BadgeCheck, Briefcase, CheckCircle2, ChevronDown,
  ChevronUp, CodeXml, Download, ExternalLink, Eye, Gauge, House, LogOut, Mail,
  MapPin, Maximize, MessageCircle, Moon, Move, Newspaper, RefreshCw,
  RotateCcw, Route, Send, Sun, UserRound, Users, Volume2,
  VolumeX, Wrench, X, ZoomIn,
} from 'lucide-react'
import { useGameStore } from './store.js'
import { apiFetch } from '../lib/api.js'
import '../styles/earth-world.css'

/* Pure single-mode 3D home: the realistic World3D fills 100dvh, every piece
 * of content is reached through the HUD, the zone drawer and the modals App
 * renders. There is no flat/classic rendering and no Play Mode toggle.
 * World3D is lazy so three.js stays out of the HUD chunk. */

const t = (value, lang) => {
  if (value == null) return ''
  if (typeof value === 'string') return value
  return value[lang] ?? value.en ?? value.bn ?? ''
}

const ZONES = [
  { id: 'home', en: 'Home', bn: 'হোম', icon: House },
  { id: 'projects', en: 'Projects', bn: 'প্রজেক্ট', icon: Briefcase },
  { id: 'services', en: 'Services', bn: 'সেবা', icon: Wrench },
  { id: 'skills', en: 'Skills', bn: 'দক্ষতা', icon: CodeXml },
  { id: 'journey', en: 'Journey', bn: 'যাত্রাপথ', icon: Route },
  { id: 'team', en: 'Team', bn: 'টিম', icon: Users },
  { id: 'blog', en: 'Blog', bn: 'ব্লগ', icon: Newspaper },
  { id: 'contact', en: 'Contact', bn: 'যোগাযোগ', icon: Mail },
]
// Top pills per spec (blog is reached from the zone dots / drawer).
const PILL_ZONES = ZONES

const STR = {
  headline: {
    en: 'I build websites and web apps for businesses.',
    bn: 'ব্যবসার জন্য ওয়েবসাইট ও ওয়েব অ্যাপ তৈরি করি।',
  },
  role: { en: 'MERN Stack Full-Stack Developer', bn: 'MERN Stack Full-Stack Developer' },
  founder: { en: 'Founder of BelalWebCreation · Rajshahi', bn: 'BelalWebCreation-এর প্রতিষ্ঠাতা · রাজশাহী' },
  intro: {
    en: 'Drag to explore the digital showroom — every landmark opens real work, services and ways to reach me.',
    bn: 'ড্র্যাগ করে ডিজিটাল শোরুমটি ঘুরে দেখুন — প্রতিটি ল্যান্ডমার্কে আসল কাজ, সেবা ও যোগাযোগের উপায় খুলবে।',
  },
  viewWork: { en: 'View work', bn: 'কাজ দেখুন' },
  whatsapp: { en: 'WhatsApp', bn: 'WhatsApp' },
  cv: { en: 'CV', bn: 'CV' },
  hireMe: { en: 'Hire Me', bn: 'Hire Me' },
  expand: { en: 'Expand intro card', bn: 'পরিচিতি কার্ড বড় করুন' },
  minimize: { en: 'Minimize intro card', bn: 'পরিচিতি কার্ড ছোট করুন' },
  hint: { en: 'Drag to move · Right-drag or two fingers to rotate · Scroll or pinch to zoom', bn: 'ড্র্যাগে সরান · রাইট-ড্র্যাগ/দুই আঙুলে ঘোরান · স্ক্রল/পিঞ্চে জুম' },
  reset: { en: 'Reset view', bn: 'ভিউ রিসেট' },
  soundOn: { en: 'Turn sound on', bn: 'সাউন্ড চালু করুন' },
  soundOff: { en: 'Turn sound off', bn: 'সাউন্ড বন্ধ করুন' },
  quality: { en: '3D quality', bn: '3D কোয়ালিটি' },
  loading: { en: 'Loading the 3D studio…', bn: '3D স্টুডিও লোড হচ্ছে…' },
  fallbackTitle: { en: 'The 3D view could not start here', bn: 'এখানে 3D ভিউ চালু করা যায়নি' },
  fallbackBody: {
    en: 'Your browser or device could not initialise WebGL. Everything is still reachable from the menus above — or reach me directly:',
    bn: 'আপনার ব্রাউজার বা ডিভাইসে WebGL চালু করা যায়নি। উপরের মেনু থেকে সবকিছুই পাবেন — অথবা সরাসরি যোগাযোগ করুন:',
  },
  retry: { en: 'Retry 3D', bn: 'আবার 3D চেষ্টা করুন' },
  contactMe: { en: 'Contact form', bn: 'যোগাযোগ ফর্ম' },
  close: { en: 'Close panel', bn: 'প্যানেল বন্ধ করুন' },
  liveProject: { en: 'Live project', bn: 'লাইভ প্রজেক্ট' },
  privateWalkthrough: { en: 'Private walkthrough', bn: 'সুরক্ষিত ডেমো' },
  inProgress: { en: 'In development', bn: 'ডেভেলপমেন্ট চলছে' },
  viewProject: { en: 'View project', bn: 'প্রজেক্ট দেখুন' },
  requestWalkthrough: { en: 'Request walkthrough', bn: 'ডেমো চাই' },
  sourceCode: { en: 'Source code', bn: 'সোর্স কোড' },
  liveDemos: { en: 'Live demos', bn: 'লাইভ ডেমো' },
  preview: { en: 'Preview', bn: 'দেখুন' },
  allWork: { en: 'All work', bn: 'সব কাজ' },
  allContributors: { en: 'All contributors', bn: 'সবাই' },
  byBelal: { en: 'By Belal', bn: 'Belal-এর কাজ' },
  withCoworkers: { en: 'With coworkers', bn: 'সহকর্মীদের কাজ' },
  noProjects: { en: 'No projects match this filter yet.', bn: 'এই ফিল্টারে এখনো কোনো প্রজেক্ট নেই।' },
  discuss: { en: 'Discuss your project', bn: 'আপনার প্রজেক্ট নিয়ে আলোচনা করুন' },
  selectedSkill: { en: 'Selected in the 3D world', bn: '3D ওয়ার্ল্ডে নির্বাচিত' },
  tapSkill: { en: 'Tap a skill to highlight it in the 3D world.', bn: '3D ওয়ার্ল্ডে হাইলাইট করতে একটি স্কিলে ট্যাপ করুন।' },
  teamEmpty: {
    en: 'Belal leads every project end to end. Published coworker profiles will appear here as collaborators join.',
    bn: 'প্রতিটি প্রজেক্ট শুরু থেকে শেষ পর্যন্ত Belal নিজে পরিচালনা করেন। সহযোগীরা যোগ দিলে তাদের প্রোফাইল এখানে আসবে।',
  },
  viewProfile: { en: 'View profile', bn: 'প্রোফাইল দেখুন' },
  blogEmpty: { en: 'Notes and client stories will be published here soon.', bn: 'লেখা ও ক্লায়েন্ট অভিজ্ঞতা শিগগিরই এখানে প্রকাশিত হবে।' },
  testimonials: { en: 'Client notes', bn: 'ক্লায়েন্ট মতামত' },
  writing: { en: 'Notes from the work', bn: 'কাজের অভিজ্ঞতা থেকে লেখা' },
  email: { en: 'Email', bn: 'ইমেইল' },
  basedIn: { en: 'Based in', bn: 'অবস্থান' },
  name: { en: 'Name', bn: 'নাম' },
  yourName: { en: 'Your name', bn: 'আপনার নাম' },
  service: { en: 'Service', bn: 'কোন সেবা' },
  chooseService: { en: 'Choose a service', bn: 'সেবা বেছে নিন' },
  timelineLabel: { en: 'Timeline', bn: 'সময়সীমা' },
  notDecided: { en: 'Not decided yet', bn: 'এখনও ঠিক হয়নি' },
  aboutProject: { en: 'A little about the project', bn: 'প্রজেক্ট সম্পর্কে' },
  projectPlaceholder: { en: 'What are you looking to build?', bn: 'আপনি কী তৈরি করতে চান?' },
  sending: { en: 'Sending…', bn: 'পাঠানো হচ্ছে…' },
  sendDetails: { en: 'Send project details', bn: 'বার্তা পাঠান' },
  sentTitle: { en: 'Thanks, your message is in.', bn: 'ধন্যবাদ, বার্তা পেয়েছি।' },
  sentBody: { en: 'I’ll get back to you soon.', bn: 'শিগগিরই উত্তর দেব।' },
  sentLocalTitle: { en: 'This preview saved the message in your browser only.', bn: 'Preview-তে বার্তাটি শুধু আপনার ব্রাউজারে আছে।' },
  sentLocalBody: { en: 'Use email or WhatsApp to send it directly.', bn: 'সরাসরি পাঠাতে ইমেইল বা WhatsApp ব্যবহার করুন।' },
  previewNote: { en: 'Preview mode: this message stays in this browser.', bn: 'Preview mode: বার্তাটি শুধু এই ব্রাউজারে সংরক্ষিত হবে।' },
  accountMenu: { en: 'Account menu', bn: 'অ্যাকাউন্ট মেনু' },
  signOut: { en: 'Sign out', bn: 'সাইন আউট' },
  clientPortal: { en: 'Client portal', bn: 'ক্লায়েন্ট পোর্টাল' },
  adminDashboard: { en: 'Admin dashboard', bn: 'অ্যাডমিন ড্যাশবোর্ড' },
  collaboratorWorkspace: { en: 'Collaborator workspace', bn: 'কোলাবোরেটর ওয়ার্কস্পেস' },
  dayMode: { en: 'Switch to light mode', bn: 'লাইট মোডে যান' },
  nightMode: { en: 'Switch to dark mode', bn: 'ডার্ক মোডে যান' },
  mainNav: { en: 'Fly to a zone', bn: 'জোনে যান' },
  zoneDots: { en: 'Zones', bn: 'জোনসমূহ' },
}
const s = (key, lang) => STR[key]?.[lang] ?? STR[key]?.en ?? key

// Opt-in UI sound: tiny Web Audio beep, no files, muted by default.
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
    gain.gain.exponentialRampToValueAtTime(0.05, now + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1)
    osc.connect(gain).connect(audioContext.destination)
    osc.start(now)
    osc.stop(now + 0.11)
  } catch { /* sound is decorative only */ }
}

function detectWebGL() {
  try {
    const canvas = document.createElement('canvas')
    const ctx = window.WebGLRenderingContext
      && (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    // Release the probe context immediately: browsers cap live WebGL
    // contexts and the real Canvas needs its slot (mobile especially).
    ctx?.getExtension('WEBGL_lose_context')?.loseContext()
    return Boolean(ctx)
  } catch {
    return false
  }
}

class CanvasBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { failed: false }
  }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error) {
    // Log the real cause: this boundary also catches plain JS errors
    // (e.g. the 3d407f5 TDZ ReferenceError), not only WebGL failures,
    // and the fallback card alone cannot tell them apart.
    console.error('[World3D failed to start]', error)
    this.props.onError?.(error)
  }

  render() {
    if (this.state.failed) return null
    return this.props.children
  }
}

// Mounts only once the lazy World3D chunk has resolved (same Suspense
// boundary), signalling that the chunk-loading overlay can lift.
function ReadySignal({ onReady }) {
  useEffect(() => { onReady() }, [onReady])
  return null
}

const initialsOf = (user) => String(user?.name || user?.email || 'Client')
  .trim().split(/[\s@]+/).filter(Boolean).slice(0, 2)
  .map((part) => part[0]?.toUpperCase()).join('') || 'C'
const coworkerInitials = (name) => String(name || 'C').trim().split(/\s+/)
  .slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || 'C'


/* Single live iframe inside the active monitor's glass. World3D
 * flies the camera head-on to the monitor (framing the whole bezel
 * big) and writes the projected glass rect onto #live-monitor-panel
 * every frame; the panel is inset inside that rect, so the display
 * can never leave the monitor. The iframe lays out at 430px and is
 * scaled to fill the glass exactly, so touch drag scrolls directly. It
 * mounts only after the camera settles (phase 'live') and unmounts
 * on close / canvas drag / wheel / Esc. Toolbar sits below. */
function LiveMonitorPanel({ lang, onFullscreen, dialogOpen = false, onClosed }) {
  const liveMonitor = useGameStore((state) => state.liveMonitor)
  const clearLiveMonitor = useGameStore((state) => state.clearLiveMonitor)
  const requestFly = useGameStore((state) => state.requestFly)
  const [reloadKey, setReloadKey] = useState(0)
  const [blocked, setBlocked] = useState(false)
  const bn = lang === 'bn'
  const close = useCallback((flyBack = true) => {
    clearLiveMonitor()
    if (flyBack) { requestFly?.('projects'); onClosed?.() }
  }, [clearLiveMonitor, requestFly, onClosed])

  useEffect(() => { setBlocked(false) }, [liveMonitor?.key])
  useEffect(() => {
    if (!liveMonitor) return undefined
    // Modal dialog above the monitor owns Escape; close it first, alone.
    const onKey = (event) => { if (event.key === 'Escape' && !dialogOpen) close() }
    window.addEventListener('keydown', onKey)
    // Dragging / zooming the 3D canvas away removes the iframe at once.
    const canvas = document.querySelector('.earth-canvas canvas')
    if (!window.history.state?.bwLive) window.history.pushState({ bwLive: true }, '')
    const onPop = () => { if (!dialogOpen) close() }
    window.addEventListener('popstate', onPop)
    const onCanvasInput = () => close(false)
    canvas?.addEventListener('pointerdown', onCanvasInput)
    canvas?.addEventListener('wheel', onCanvasInput, { passive: true })
    return () => {
      window.removeEventListener('keydown', onKey)
      canvas?.removeEventListener('pointerdown', onCanvasInput)
      canvas?.removeEventListener('wheel', onCanvasInput)
      window.removeEventListener('popstate', onPop)
    }
  }, [liveMonitor, close, dialogOpen])
  // Safety: if the flight-end signal is ever missed, go live anyway.
  useEffect(() => {
    if (liveMonitor?.phase !== 'flying') return undefined
    const timer = setTimeout(() => {
      const store = useGameStore.getState()
      if (store.liveMonitor?.phase === 'flying') {
        store.setLiveMonitor({ ...store.liveMonitor, phase: 'live' })
      }
    }, 3200)
    return () => clearTimeout(timer)
  }, [liveMonitor])

  if (!liveMonitor) return null
  const { url, title, item, phase } = liveMonitor
  const sandbox = (() => {
    try {
      return new URL(url).origin !== window.location.origin
        ? 'allow-forms allow-scripts allow-same-origin' : 'allow-forms allow-scripts'
    } catch { return 'allow-forms allow-scripts' }
  })()
  return (
    <>
      <div id="live-monitor-panel" className="live-monitor-panel"
        style={{ visibility: phase === 'live' ? 'visible' : 'hidden' }}>
        {phase === 'live' && !blocked && (
          <iframe
            key={`${url}-${reloadKey}`}
            title={`${title} live website`}
            src={url}
            sandbox={sandbox}
            referrerPolicy="strict-origin-when-cross-origin"
            scrolling="auto"
            style={{
              // Size/scale come from earth-world.css (430px viewport
              // scaled to fill the glass); inline width/transform here
              // would override it and bring back the blank margins.
              position: 'absolute', left: 0, top: 0, margin: 0, padding: 0,
              border: 0, display: 'block', pointerEvents: 'auto',
              touchAction: 'pan-x pan-y', overscrollBehavior: 'contain',
            }}
            onLoad={(event) => {
              try {
                const href = event.currentTarget.contentWindow?.location?.href
                if (href === 'about:blank') setBlocked(true)
              } catch { /* cross-origin loaded fine */ }
            }}
            onError={() => setBlocked(true)}
          />
        )}
        {phase === 'live' && blocked && (
          <div className="live-monitor-panel__blocked">
            <strong>{title}</strong>
            <p>{bn ? 'এই ওয়েবসাইটটি monitor-এর ভিতরে embedded preview বন্ধ রেখেছে।'
              : 'This website blocks embedded previews inside the monitor.'}</p>
            <a href={url} target="_blank" rel="noreferrer">
              <ExternalLink size={16} />{bn ? 'লাইভ সাইট খুলুন' : 'Open live site'}
            </a>
          </div>
        )}
      </div>
      <div className="live-monitor-bar" role="toolbar"
        aria-label={bn ? 'লাইভ monitor নিয়ন্ত্রণ' : 'Live monitor controls'}>
        <span className="live-monitor-bar__title">
          <span className="live-monitor-bar__dot" aria-hidden="true" />
          {phase === 'flying'
            ? (bn ? 'Monitor-এর দিকে যাচ্ছে…' : 'Flying to the monitor…')
            : `${title} · ${bn ? 'লাইভ' : 'Live'}`}
        </span>
        <button type="button" onClick={() => { setBlocked(false); setReloadKey((v) => v + 1) }}
          aria-label={bn ? 'রিফ্রেশ' : 'Refresh'}><RefreshCw size={15} /></button>
        <button type="button" aria-label={bn ? 'ফুলস্ক্রিন প্রিভিউ' : 'Fullscreen preview'}
          onClick={() => { const it = item; clearLiveMonitor(); onFullscreen?.(it) }}>
          <Maximize size={15} />
        </button>
        <a href={url} target="_blank" rel="noreferrer"
          aria-label={bn ? 'নতুন ট্যাবে খুলুন' : 'Open in new tab'}>
          <ExternalLink size={15} /><span className="live-monitor-bar__label">{bn ? 'লাইভ সাইট' : 'Open site'}</span>
        </a>
        <button type="button" className="live-monitor-bar__close" onClick={() => close()}
          aria-label={bn ? 'বন্ধ করুন' : 'Close live monitor'}>
          <X size={16} /><span>{bn ? 'ফিরে যান' : 'Back'}</span>
        </button>
      </div>
    </>
  )
}

export default function EarthHome({
  lang = 'bn',
  dark = true,
  setLang,
  setDark,
  projects = [],
  demos = [],
  services = [],
  skills = [],
  timeline = [],
  coworkers = [],
  blogPosts = [],
  testimonials = [],
  siteInfo = {},
  accountUser = null,
  onLogout,
  form,
  updateForm,
  submit,
  sent,
  sending,
  sendError,
  hasApi = true,
  onPreview,
  onCoworker,
  onBlog,
  // True while an App-level modal dialog covers the world: pause the 3D
  // frameloop and let that dialog own Escape (see App.jsx).
  dialogOpen = false,
}) {
  const zone = useGameStore((state) => state.zone)
  const setZone = useGameStore((state) => state.setZone)
  const quality = useGameStore((state) => state.quality)
  const setQuality = useGameStore((state) => state.setQuality)
  const sound = useGameStore((state) => state.sound)
  const setSound = useGameStore((state) => state.setSound)
  const selectedSkill = useGameStore((state) => state.selectedSkill)
  const setSelectedSkill = useGameStore((state) => state.setSelectedSkill)
  // Added by the sibling store/World3D work; guarded so this HUD also runs
  // against the previous store shape.
  const requestFly = useGameStore((state) => state.requestFly)
  const requestLiveMonitor = useGameStore((state) => state.requestLiveMonitor)
  const liveMonitor = useGameStore((state) => state.liveMonitor)
  const [drawerZone, setDrawerZone] = useState(null) // closed by default
  const handlePreview = useCallback((item) => {
    const live = item?.liveUrl || item?.live
    const protectedItem = item?.slug === 'sojib-auto-gps'
      || /sojib/i.test(`${item?.slug || ''} ${item?.title?.en || ''} ${live || ''}`)
    if (!live || protectedItem) { onPreview?.(item); return }
    setDrawerZone(null)
    requestLiveMonitor(item.slug || item._id || item.id || item.title?.en)
  }, [onPreview, requestLiveMonitor])
  const layoutOffsets = useGameStore((state) => state.layoutOffsets)
  const setLayoutOffsets = useGameStore((state) => state.setLayoutOffsets)
  const editLayout = useGameStore((state) => state.editLayout)
  const setEditLayout = useGameStore((state) => state.setEditLayout)
  const draggingLayout = useGameStore((state) => state.draggingLayout)
  const selectedLayout = useGameStore((state) => state.selectedLayout)
  const setLayoutTransform = useGameStore((state) => state.setLayoutTransform)
  const [layoutStatus, setLayoutStatus] = useState('')
  const isAdmin = accountUser?.accountType === 'admin'
  // Saved admin layout arrives with public site-settings.
  useEffect(() => {
    if (siteInfo?.showroomLayout) setLayoutOffsets(siteInfo.showroomLayout)
  }, [siteInfo?.showroomLayout, setLayoutOffsets])
  // Auto-save on drop (debounced): visitors see the new positions.
  const layoutDirty = useRef(false)
  useEffect(() => { if (editLayout) layoutDirty.current = true }, [layoutOffsets, editLayout])
  useEffect(() => {
    if (!isAdmin || !editLayout || draggingLayout || !layoutDirty.current) return undefined
    const timer = window.setTimeout(async () => {
      try {
        await apiFetch('/api/v1/admin/settings/showroom-layout', {
          method: 'PUT', auth: true, body: { offsets: useGameStore.getState().layoutOffsets },
        })
        layoutDirty.current = false
        setLayoutStatus(lang === 'bn' ? 'সেভ হয়েছে ✓' : 'Saved ✓')
      } catch { setLayoutStatus(lang === 'bn' ? 'সেভ হয়নি — আবার চেষ্টা করুন' : 'Save failed — try again') }
    }, 600)
    return () => window.clearTimeout(timer)
  }, [isAdmin, editLayout, draggingLayout, layoutOffsets, lang])
  const exploringStore = useGameStore((state) => state.exploring)
  const setExploringStore = useGameStore((state) => state.setExploring)

  const [accountOpen, setAccountOpen] = useState(false)
  const [cardOverride, setCardOverride] = useState(null) // null = auto (exploring)
  const [localExploring, setLocalExploring] = useState(false)
  const [webglOk, setWebglOk] = useState(null) // null = checking
  const [worldFailed, setWorldFailed] = useState(false)
  const [contextLost, setContextLost] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [chunkReady, setChunkReady] = useState(false)
  const [intro, setIntro] = useState(false)
  const [drawerPaused, setDrawerPaused] = useState(false)
  const prevDialogRef = useRef(false)
  useEffect(() => {
    if (prevDialogRef.current && !dialogOpen && zone === 'projects') setDrawerZone('projects')
    prevDialogRef.current = dialogOpen
  }, [dialogOpen, zone])
  useEffect(() => {
    // Mobile drawer covers the scene: pause rendering once the fly-to
    // has settled (2.6s), saving battery/GPU behind the drawer.
    if (!drawerZone || window.innerWidth > 860 || selectedSkill) { setDrawerPaused(false); return undefined }
    const timer = window.setTimeout(() => setDrawerPaused(true), 2600)
    return () => window.clearTimeout(timer)
  }, [drawerZone, selectedSkill])
  // Cinematic blade close-up: selecting a skill glides to its sword,
  // switching goes straight to the other sword, deselecting returns to
  // the full Skills view. Long names ride the long (right) sword.
  const prevSkillRef = useRef(null)
  useEffect(() => {
    const prev = prevSkillRef.current; prevSkillRef.current = selectedSkill
    if (!requestFly || drawerZone !== 'skills') return
    if (selectedSkill) {
      const flat = (skills || []).flatMap((g) => g?.items || [])
      const sorted = [...flat].sort((a, b) => String(b).length - String(a).length)
      const long = sorted.slice(0, Math.ceil(sorted.length / 2)).includes(selectedSkill)
      requestFly('skills', null, long
        ? { pos: [3.5, 13.0, 34.0], target: [0.8, 9.2, 32.5], exact: true, closeup: true }
        : { pos: [-3.8, 9.2, 33.7], target: [-1.1, 8.1, 32.3], exact: true, closeup: true })
    } else if (prev) requestFly('skills')
  }, [selectedSkill, drawerZone, requestFly, skills])
  const [shortLandscape, setShortLandscape] = useState(false)
  const [pillsAtEnd, setPillsAtEnd] = useState(false)
  const [assetProgress, setAssetProgress] = useState(null)
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [ownerFilter, setOwnerFilter] = useState('all')
  const accountRef = useRef(null)
  const canvasWrapRef = useRef(null)
  const drawerHeadingRef = useRef(null)

  const bn = lang === 'bn'
  const exploring = exploringStore ?? localExploring
  // Short landscape phones: start minimized so the card never covers
  // the whole screen; the visitor can still expand it manually.
  const activeZone = ZONES.some((item) => item.id === zone) ? zone : 'home'
  // Intro flight sets the shared exploring flag; only the visitor's own
  // exploring (or leaving Home) should collapse the headline card.
  const cardCompact = cardOverride != null ? !cardOverride : Boolean(localExploring || activeZone !== 'home' || shortLandscape || (typeof window !== 'undefined' && window.innerWidth <= 640))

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
  const liveDemos = useMemo(
    () => (demos || []).filter((demo) => demo?.liveUrl || demo?.live),
    [demos],
  )

  // Projects flagged hidden (e.g. the unfinished Enterprise Travel Agency
  // platform) stay out of the public showroom; toggle in Admin > Projects.
  const publicProjects = useMemo(
    () => (projects || []).filter((project) => !project?.hidden),
    [projects],
  )

  // Fresh lazy component per attempt so Retry can recover a failed chunk.
  const World3D = useMemo(
    () => lazy(() => import('./World3D.jsx')),
    [attempt],
  )

  /* ------------------------------------------------------------ effects */

  // Single 100dvh screen: lock page scroll while the earth home is mounted.
  useEffect(() => {
    const prevBody = document.body.style.overflow
    const prevHtml = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevBody
      document.documentElement.style.overflow = prevHtml
    }
  }, [])

  useEffect(() => { setWebglOk(detectWebGL()) }, [attempt])

  // drei useProgress, imported dynamically so three/drei stay in the lazy
  // World3D chunk and the HUD paints immediately with an indeterminate bar.
  useEffect(() => {
    let unsubscribe = null
    let live = true
    import('@react-three/drei/core/Progress.js')
      .then(({ useProgress }) => {
        if (!live || !useProgress) return
        const apply = (state) => setAssetProgress({
          active: state.active,
          progress: Math.round(state.progress || 0),
          item: state.item ? String(state.item).split('/').pop() : '',
        })
        apply(useProgress.getState())
        unsubscribe = useProgress.subscribe(apply)
      })
      .catch(() => { /* indeterminate overlay still covers loading */ })
    return () => { live = false; unsubscribe?.() }
  }, [])

  // Context-loss recovery card.
  useEffect(() => {
    const wrap = canvasWrapRef.current
    if (!wrap) return undefined
    let canvas = null
    const onLost = (event) => { event.preventDefault(); setContextLost(true) }
    const attach = () => {
      const found = wrap.querySelector('canvas')
      if (found && found !== canvas) {
        canvas?.removeEventListener('webglcontextlost', onLost)
        canvas = found
        canvas.addEventListener('webglcontextlost', onLost)
      }
    }
    attach()
    const observer = new MutationObserver(attach)
    observer.observe(wrap, { childList: true, subtree: true })
    return () => {
      observer.disconnect()
      canvas?.removeEventListener('webglcontextlost', onLost)
    }
  }, [attempt, webglOk])

  useEffect(() => {
    if (!drawerZone && !accountOpen) return undefined
    const onKey = (event) => {
      // One layer per Escape, topmost first: a modal dialog or the live
      // monitor above the HUD owns the key; then the account menu; then
      // the drawer. Flying home is the next press (effect below).
      if (event.key !== 'Escape' || dialogOpen || liveMonitor) return
      if (accountOpen) setAccountOpen(false)
      else setDrawerZone(null)
    }
    const onPointer = (event) => {
      // Clicks on a covering modal must not also dismiss the menu under it.
      if (dialogOpen) return
      if (accountOpen && !accountRef.current?.contains(event.target)) setAccountOpen(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onPointer)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onPointer)
    }
  }, [drawerZone, accountOpen, dialogOpen, liveMonitor])

  // Keep the active zone pill visible in the horizontally scrolling
  // mobile nav instead of leaving it cut off at the edge.
  useEffect(() => {
    if (!window.matchMedia?.('(max-width: 640px)').matches) return
    document.querySelector('.earth-pills button.is-active')
      ?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [activeZone, drawerZone])

  useEffect(() => {
    const query = window.matchMedia?.('(max-height: 500px) and (orientation: landscape)')
    if (!query) return undefined
    const apply = () => setShortLandscape(query.matches)
    apply()
    query.addEventListener?.('change', apply)
    return () => query.removeEventListener?.('change', apply)
  }, [])

  useEffect(() => {
    if (drawerZone) drawerHeadingRef.current?.focus({ preventScroll: true })
    // No synthetic resize dispatch: the canvas is inset:0 and does not
    // resize with the drawer, and the nudge only made R3F/composer
    // re-run resize hooks (a visible hitch) on every toggle.
  }, [drawerZone])

  /* ------------------------------------------------------------- actions */

  const markExploring = useCallback((value) => {
    setLocalExploring(value)
    setExploringStore?.(value)
  }, [setExploringStore])

  const flyTo = useCallback((target, { openDrawer = true, point } = {}) => {
    beep(sound, target === 'home' ? 520 : 700)
    if (requestFly) requestFly(target, point)
    else setZone(target)
    if (target === 'home') {
      setDrawerZone(null)
      markExploring(false)
      setCardOverride(null)
    } else if (openDrawer) {
      setDrawerZone(target)
    }
  }, [requestFly, setZone, sound, markExploring])

  // Escape flies back home only when nothing above the world is open:
  // modal dialog, live monitor, account menu and drawer each consume
  // their own Escape first (one layer per press).
  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Escape' || dialogOpen || liveMonitor || accountOpen || drawerZone) return
      if (zone !== 'home') flyTo('home')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dialogOpen, liveMonitor, accountOpen, drawerZone, zone, flyTo])

  const handleZoneClick = useCallback((target) => {
    // Landmark clicked inside the 3D world: World3D already flew there, so
    // just open its drawer (a second requestFly would restart the flight).
    beep(sound, 700)
    if (target && target !== 'home') setDrawerZone(target)
    else { setDrawerZone(null); markExploring(false) }
  }, [sound, markExploring])

  // 2-3s camera intro once per session (Skip + reduced-motion safe):
  // start wide/high, glide to the home overview. Any canvas grab
  // cancels the flight in EarthCamera, which also ends the intro.
  useEffect(() => {
    if (!chunkReady || !requestFly) return undefined
    try {
      if (window.sessionStorage.getItem('bw-intro')
        || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        // No intro flight: still frame home with the portrait pullback
        // for this viewport, or reloads keep the raw camera framing.
        requestFly('home')
        return undefined
      }
      window.sessionStorage.setItem('bw-intro', '1')
    } catch { return undefined }
    setIntro(true)
    requestFly('home', null, { pos: [0, 30, 96], target: [0, 5, -2], instant: true })
    const glide = window.setTimeout(() => requestFly('home'), 60)
    const done = window.setTimeout(() => setIntro(false), 2900)
    return () => { window.clearTimeout(glide); window.clearTimeout(done) }
  }, [chunkReady, requestFly])
  // Reframe on rotate/resize across the portrait boundary: the
  // pullback is only computed during a flight.
  useEffect(() => {
    if (!chunkReady || !requestFly) return undefined
    let lastPortrait = window.innerHeight > window.innerWidth
    const onResize = () => {
      const portrait = window.innerHeight > window.innerWidth
      if (portrait === lastPortrait) return
      lastPortrait = portrait
      if (useGameStore.getState().liveMonitor) return
      requestFly(useGameStore.getState().zone || 'home')
    }
    window.addEventListener('orientationchange', onResize)
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('orientationchange', onResize)
      window.removeEventListener('resize', onResize)
    }
  }, [chunkReady, requestFly])
  const skipIntro = useCallback(() => {
    setIntro(false)
    requestFly?.('home')
  }, [requestFly])

  const handleUserInteract = useCallback(() => {
    setIntro(false)
    markExploring(true)
  }, [markExploring])

  const retryWorld = useCallback(() => {
    setWorldFailed(false)
    setContextLost(false)
    setChunkReady(false)
    setAttempt((value) => value + 1)
  }, [])

  const toggleSound = () => {
    const next = !sound
    setSound(next)
    if (next) beep(true, 880)
  }

  const worldUnavailable = webglOk === false || worldFailed || contextLost
  const showLoading = !worldUnavailable
    && (!chunkReady || webglOk === null || assetProgress?.active)

  /* -------------------------------------------------------------- derived */

  const categories = useMemo(() => {
    const seen = new Map()
    ;publicProjects.forEach((project) => {
      const key = t(project?.category, 'en') || t(project?.category, lang)
      if (key && !seen.has(key)) seen.set(key, t(project?.category, lang) || key)
    })
    return [...seen.entries()].map(([key, label]) => ({ key, label }))
  }, [publicProjects, lang])

  const visibleProjects = useMemo(() => publicProjects.filter((project) => {
    const key = t(project?.category, 'en') || t(project?.category, lang)
    const categoryOk = categoryFilter === 'all' || key === categoryFilter
    const ownerOk = ownerFilter === 'all'
      || (ownerFilter === 'coworker' ? Boolean(project?.coworker) : !project?.coworker)
    return categoryOk && ownerOk
  }), [publicProjects, categoryFilter, ownerFilter, lang])

  // One filter string for the 3D world, mirroring the previous home.
  const worldFilter = categoryFilter !== 'all'
    ? (categories.find((item) => item.key === categoryFilter)?.label || categoryFilter)
    : ownerFilter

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
        const hit = group.match.test(service.title?.en || '')
        if (hit && !used.has(service)) { used.add(service); return true }
        return false
      }),
    }))
    const rest = (services || []).filter((service) => !used.has(service))
    if (rest.length) grouped[2].items.push(...rest)
    return grouped.filter((group) => group.items.length)
  }, [services])

  const accountDestination = accountUser?.accountType === 'admin'
    ? ['/admin', s('adminDashboard', lang)]
    : accountUser?.accountType === 'coworker'
      ? ['/coworker', s('collaboratorWorkspace', lang)]
      : ['/client', s('clientPortal', lang)]

  /* -------------------------------------------------------- drawer bodies */

  const renderProjects = () => (
    <div className="earth-drawer__body">
      <div className="earth-filter-row" role="group" aria-label={bn ? 'প্রজেক্ট ফিল্টার' : 'Filter projects'}>
        <button type="button" aria-pressed={categoryFilter === 'all'}
          className={categoryFilter === 'all' ? 'is-selected' : ''}
          onClick={() => setCategoryFilter('all')}>{s('allWork', lang)}</button>
        {categories.map((category) => (
          <button type="button" key={category.key} aria-pressed={categoryFilter === category.key}
            className={categoryFilter === category.key ? 'is-selected' : ''}
            onClick={() => setCategoryFilter(category.key)}>{category.label}</button>
        ))}
      </div>
      {coworkers.length > 0 && (
        <div className="earth-filter-row" role="group" aria-label={bn ? 'অবদানকারী ফিল্টার' : 'Filter by contributor'}>
          {[['all', s('allContributors', lang)], ['belal', s('byBelal', lang)], ['coworker', s('withCoworkers', lang)]]
            .map(([value, label]) => (
              <button type="button" key={value} aria-pressed={ownerFilter === value}
                className={ownerFilter === value ? 'is-selected' : ''}
                onClick={() => setOwnerFilter(value)}>{label}</button>
            ))}
        </div>
      )}
      {visibleProjects.length === 0 && <p className="earth-empty">{s('noProjects', lang)}</p>}
      <ul className="earth-card-list">
        {visibleProjects.map((project, index) => {
          const live = project.liveUrl || project.live
          const protectedProject = project.slug === 'sojib-auto-gps'
          return (
            <li key={project.slug || project._id || index} className="earth-item">
              {project.thumbnail && <img className="earth-item__thumb" src={project.thumbnail} alt="" loading="lazy" />}
              <div className="earth-item__meta">
                <span>{t(project.category, lang)}</span>
                <span className="earth-status">
                  {protectedProject ? s('privateWalkthrough', lang)
                    : live ? s('liveProject', lang) : s('inProgress', lang)}
                </span>
              </div>
              <h3>{t(project.title, lang)}</h3>
              {t(project.desc, lang) && <p>{t(project.desc, lang)}</p>}
              {project.coworker && (
                <button type="button" className="earth-chip-button" onClick={() => onCoworker?.(project.coworker)}>
                  {project.coworker.name}
                  {project.coworkerRole ? ` · ${t(project.coworkerRole, lang)}` : ''}
                </button>
              )}
              {(project.tech || []).length > 0 && (
                <div className="earth-tags">{project.tech.map((item) => <span key={item}>{item}</span>)}</div>
              )}
              <div className="earth-item__actions">
                {protectedProject ? (
                  <a href={`${whatsappLink}?text=${encodeURIComponent(bn ? 'Sojib Auto GPS ড্যাশবোর্ডের walkthrough দেখতে চাই।' : 'Could you show me a walkthrough of the Sojib Auto GPS dashboard?')}`}
                    target="_blank" rel="noreferrer">
                    {s('requestWalkthrough', lang)}<ArrowUpRight size={15} />
                  </a>
                ) : live ? (
                  <button type="button" onClick={() => handlePreview(project)}>
                    <Eye size={15} />{s('viewProject', lang)}
                  </button>
                ) : null}
                {!protectedProject && project.githubUrl && (
                  <a href={project.githubUrl} target="_blank" rel="noreferrer">
                    {s('sourceCode', lang)}<ArrowUpRight size={15} />
                  </a>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {liveDemos.length > 0 && (
        <>
          <h3 className="earth-drawer__subhead">{s('liveDemos', lang)}</h3>
          <ul className="earth-card-list">
            {liveDemos.map((demo, index) => (
              <li key={demo.liveUrl || demo.live || demo._id || index} className="earth-item earth-item--compact">
                {demo.thumbnail && <img className="earth-item__thumb" src={demo.thumbnail} alt="" loading="lazy" />}
                <h3>{t(demo.title, lang)}</h3>
                {t(demo.desc, lang) && <p>{t(demo.desc, lang)}</p>}
                <div className="earth-item__actions">
                  <button type="button" onClick={() => handlePreview(demo)}>
                    <Eye size={15} />{s('preview', lang)}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )

  const renderServices = () => (
    <div className="earth-drawer__body">
      {serviceGroups.map((group) => (
        <section key={group.key} className="earth-group">
          <h3 className="earth-drawer__subhead">{t(group.title, lang)}</h3>
          <ul className="earth-card-list">
            {group.items.map((service, index) => (
              <li key={service.id || service._id || index} className="earth-item earth-item--compact">
                <h3>{t(service.title, lang)}</h3>
                {t(service.desc, lang) && <p>{t(service.desc, lang)}</p>}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <button type="button" className="earth-cta" onClick={() => flyTo('contact')}>
        {s('discuss', lang)}<ArrowRight size={16} />
      </button>
    </div>
  )

  const renderSkills = () => (
    <div className="earth-drawer__body">
      <p className="earth-drawer__note">
        {selectedSkill
          ? `${s('selectedSkill', lang)}: ${selectedSkill}`
          : s('tapSkill', lang)}
      </p>
      {(skills || []).map((group, index) => (
        <section key={index} className="earth-group">
          <h3 className="earth-drawer__subhead">{t(group.group, lang)}</h3>
          <div className="earth-skill-row">
            {(group.items || []).map((item) => (
              <button type="button" key={item} aria-pressed={selectedSkill === item}
                className={selectedSkill === item ? 'is-selected' : ''}
                onClick={() => setSelectedSkill(selectedSkill === item ? null : item)}>
                {item}
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  )

  const renderJourney = () => (
    <div className="earth-drawer__body">
      <ol className="earth-timeline">
        {(timeline || []).filter(Boolean).map((item, index) => (
          <li key={`${item.year}-${index}`}>
            <span className="earth-timeline__year">{item.year}</span>
            <span className="earth-timeline__dot" aria-hidden="true" />
            <div>
              <h3>{t(item.title, lang)}</h3>
              {t(item.desc, lang) && <p>{t(item.desc, lang)}</p>}
            </div>
          </li>
        ))}
      </ol>
      <p className="earth-credits">
        3D Credits: <a href="https://sketchfab.com/3d-models/monitoring-station-ff50a8fa75d248ad8580b5e895ecd3d5" target="_blank" rel="noreferrer">“Monitoring Station” by PolyPhantom</a>
        {' '}and <a href="https://sketchfab.com/3d-models/yinchuan-hudiejun-skill-demo-dc67834df7f64116a28ff8328a5c0a5b" target="_blank" rel="noreferrer">“YinChuan HuDieJun skill Demo” by ChamberSu1996</a>,
        {' '}licensed under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>.
        {' '}Both models were modified (resized, compressed and integrated into this showroom).
      </p>
    </div>
  )

  const renderTeam = () => (
    <div className="earth-drawer__body">
      {coworkers.length === 0 && <p className="earth-empty">{s('teamEmpty', lang)}</p>}
      <ul className="earth-card-list">
        {coworkers.map((coworker, index) => (
          <li key={coworker.slug || coworker.id || index} className="earth-item">
            <div className="earth-person">
              {coworker.avatarUrl
                ? <img src={coworker.avatarUrl} alt="" loading="lazy" />
                : <span aria-hidden="true">{coworkerInitials(coworker.name)}</span>}
              <div>
                <h3>{coworker.name}</h3>
                <p>{t(coworker.role, lang) || t(coworker.specialty, lang)}</p>
                {coworker.location && <p className="earth-person__loc"><MapPin size={13} />{coworker.location}</p>}
              </div>
            </div>
            {t(coworker.bio, lang) && <p>{t(coworker.bio, lang)}</p>}
            <div className="earth-item__actions">
              <span className="earth-status">
                {coworker.projectCount || 0} {bn ? 'টি প্রজেক্ট' : (coworker.projectCount === 1 ? 'project' : 'projects')}
              </span>
              <button type="button" onClick={() => onCoworker?.(coworker)}>
                {s('viewProfile', lang)}<ArrowRight size={15} />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )

  const renderBlog = () => (
    <div className="earth-drawer__body">
      {testimonials.length > 0 && (
        <>
          <h3 className="earth-drawer__subhead">{s('testimonials', lang)}</h3>
          {testimonials.map((item, index) => (
            <blockquote key={item._id || index} className="earth-quote">
              {t(item.content, lang)}
              {item.clientName && <cite>{item.clientName}</cite>}
            </blockquote>
          ))}
        </>
      )}
      {blogPosts.length > 0 && (
        <>
          <h3 className="earth-drawer__subhead">{s('writing', lang)}</h3>
          <ul className="earth-card-list">
            {blogPosts.map((post, index) => (
              <li key={post.slug || post._id || index} className="earth-item earth-item--compact">
                <button type="button" className="earth-blog-link" onClick={() => onBlog?.(post)}>
                  <span>{t(post.title, lang)}</span><ArrowUpRight size={16} />
                </button>
                {t(post.desc, lang) && <p>{t(post.desc, lang)}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
      {testimonials.length === 0 && blogPosts.length === 0 && (
        <p className="earth-empty">{s('blogEmpty', lang)}</p>
      )}
    </div>
  )

  const renderContact = () => (
    <div className="earth-drawer__body">
      <div className="earth-contact-links">
        <a href={`mailto:${email}`}>
          <Mail size={17} /><span><small>{s('email', lang)}</small><strong>{email}</strong></span>
          <ArrowUpRight size={15} />
        </a>
        <a href={whatsappLink} target="_blank" rel="noreferrer">
          <MessageCircle size={17} /><span><small>WhatsApp</small><strong>{whatsappLabel}</strong></span>
          <ArrowUpRight size={15} />
        </a>
        <div>
          <MapPin size={17} />
          <span><small>{s('basedIn', lang)}</small><strong>{t(siteInfo?.location, lang) || (bn ? 'রাজশাহী, বাংলাদেশ' : 'Rajshahi, Bangladesh')}</strong></span>
        </div>
      </div>
      {socials.length > 0 && (
        <div className="earth-socials">
          {socials.map((social) => (
            <a key={social.label} href={social.url} target="_blank" rel="noreferrer">
              {social.label}<ArrowUpRight size={13} />
            </a>
          ))}
        </div>
      )}
      {sent ? (
        <div className="earth-form-success" role="status">
          <CheckCircle2 size={30} />
          <h3>{sent === 'delivered' ? s('sentTitle', lang) : s('sentLocalTitle', lang)}</h3>
          <p>{sent === 'delivered' ? s('sentBody', lang) : s('sentLocalBody', lang)}</p>
          {sent === 'local' && <a href={`mailto:${email}`}>{email}</a>}
        </div>
      ) : (
        <form className="earth-form" onSubmit={submit} aria-busy={sending}>
          <div className="earth-form__row">
            <label>{s('name', lang)}
              <input required name="name" autoComplete="name" value={form?.name || ''}
                onChange={(event) => updateForm('name', event.target.value)}
                placeholder={s('yourName', lang)} />
            </label>
            <label>{s('email', lang)}
              <input required name="email" type="email" autoComplete="email" value={form?.email || ''}
                onChange={(event) => updateForm('email', event.target.value)}
                placeholder="you@example.com" />
            </label>
          </div>
          <div className="earth-form__row">
            <label>{bn ? 'ফোন (ঐচ্ছিক)' : 'Phone (optional)'}
              <input name="phone" type="tel" autoComplete="tel" value={form?.phone || ''}
                onChange={(event) => updateForm('phone', event.target.value)}
                placeholder="+880…" />
            </label>
            <label>{bn ? 'কোম্পানি (ঐচ্ছিক)' : 'Company (optional)'}
              <input name="company" autoComplete="organization" value={form?.company || ''}
                onChange={(event) => updateForm('company', event.target.value)}
                placeholder={bn ? 'আপনার প্রতিষ্ঠান' : 'Your organisation'} />
            </label>
          </div>
          <div className="earth-form__row">
            <label>{s('service', lang)}
              <select name="service" value={form?.service || ''}
                onChange={(event) => updateForm('service', event.target.value)}>
                <option value="">{s('chooseService', lang)}</option>
                {(services || []).map((service, index) => (
                  <option key={service.id || service._id || index} value={service.title?.en || ''}>
                    {t(service.title, lang)}
                  </option>
                ))}
              </select>
            </label>
            <label>{s('timelineLabel', lang)}
              <select name="timeline" value={form?.timeline || ''}
                onChange={(event) => updateForm('timeline', event.target.value)}>
                <option value="">{s('notDecided', lang)}</option>
                <option value="Within 1 month">{bn ? '১ মাসের মধ্যে' : 'Within 1 month'}</option>
                <option value="1-3 months">{bn ? '১–৩ মাস' : '1–3 months'}</option>
                <option value="Flexible">{bn ? 'নমনীয়' : 'Flexible'}</option>
              </select>
            </label>
          </div>
          <label>{bn ? 'বাজেট (ঐচ্ছিক)' : 'Budget (optional)'}
            <input name="budget" value={form?.budget || ''}
              onChange={(event) => updateForm('budget', event.target.value)}
              placeholder={bn ? 'যেমন: ৳৫০,০০০ – ৳১,০০,০০০' : 'e.g. BDT 50,000 – 100,000'} />
          </label>
          <label>{s('aboutProject', lang)}
            <textarea required name="message" rows={4} value={form?.message || ''}
              onChange={(event) => updateForm('message', event.target.value)}
              placeholder={s('projectPlaceholder', lang)} />
          </label>
          {sendError && <p className="earth-form__error" role="alert">{sendError}</p>}
          <button type="submit" className="earth-cta" disabled={sending}>
            {sending ? s('sending', lang) : s('sendDetails', lang)}<Send size={15} />
          </button>
          {!hasApi && <small className="earth-form__note">{s('previewNote', lang)}</small>}
        </form>
      )}
    </div>
  )

  const drawerBodies = {
    projects: renderProjects,
    services: renderServices,
    skills: renderSkills,
    journey: renderJourney,
    team: renderTeam,
    blog: renderBlog,
    contact: renderContact,
  }
  const drawerZoneMeta = ZONES.find((item) => item.id === drawerZone)

  /* ----------------------------------------------------------------- HUD */

  return (
    <div className={`earth-root${dark ? ' is-dark' : ' is-light'}${drawerZone ? ' has-drawer' : ''}${liveMonitor ? ' has-live-monitor' : ''}${selectedSkill && drawerZone === 'skills' ? ' has-skill-closeup' : ''}`}>
      <div className="earth-vignette" aria-hidden="true" />
      <div className="earth-canvas" ref={canvasWrapRef} aria-hidden={worldUnavailable || undefined}>
        {!worldUnavailable && webglOk && (
          <CanvasBoundary key={attempt} onError={() => setWorldFailed(true)}>
            <Suspense fallback={null}>
              <World3D
                earthMode
                paused={dialogOpen || drawerPaused}
                safeRenderer={attempt > 0}
                projects={publicProjects}
                demos={liveDemos}
                services={services}
                skills={skills}
                timeline={timeline}
                coworkers={coworkers}
                lang={lang}
                dark={dark}
                filter={worldFilter}
                onSelectProject={onPreview}
                onSelectCoworker={onCoworker}
                onZoneClick={handleZoneClick}
                onUserInteract={handleUserInteract}
              />
              <ReadySignal onReady={() => setChunkReady(true)} />
            </Suspense>
          </CanvasBoundary>
        )}
      </div>

      <LiveMonitorPanel lang={lang} onFullscreen={onPreview} dialogOpen={dialogOpen} onClosed={() => setDrawerZone('projects')} />
      {intro && (
        <button type="button" className="earth-skip-intro" onClick={skipIntro}>
          {bn ? 'ইন্ট্রো এড়িয়ে যান' : 'Skip intro'}
        </button>
      )}

      {showLoading && (
        <div className="earth-loading" role="status" aria-label={s('loading', lang)}>
          <div className="earth-loading__logo" aria-hidden="true">
            <span className="earth-loading__mark">BW</span>
            <span className="earth-loading__brand">BelalWeb<em>Creation</em></span>
            <span className="earth-loading__slogan">{siteInfo?.slogan || 'Your Vision, Our Expertise.'}</span>
           </div>
          <div className="earth-loading__bar" aria-hidden="true">
            <i style={assetProgress?.active
              ? { width: `${Math.max(4, Math.min(100, assetProgress.progress))}%` }
              : undefined}
              className={assetProgress?.active ? '' : 'is-indeterminate'} />
          </div>
        </div>
      )}

      {worldUnavailable && (
        <section className="earth-fallback" role="alert">
          <span className="earth-loading__mark" aria-hidden="true">BW</span>
          <h2>{s('fallbackTitle', lang)}</h2>
          <p>{s('fallbackBody', lang)}</p>
          <div className="earth-fallback__actions">
            <a className="earth-cta" href={whatsappLink} target="_blank" rel="noreferrer">
              <MessageCircle size={16} />WhatsApp
            </a>
            <button type="button" className="earth-ghost-button" onClick={() => flyTo('contact')}>
              <Mail size={16} />{s('contactMe', lang)}
            </button>
            <button type="button" className="earth-ghost-button" onClick={retryWorld}>
              <RotateCcw size={16} />{s('retry', lang)}
            </button>
          </div>
          <a className="earth-fallback__email" href={`mailto:${email}`}>{email}</a>
        </section>
      )}

      <header className="earth-topbar">
        <button type="button" className="earth-brand" onClick={() => flyTo('home')}
          aria-label="BelalWebCreation">
          <span className="earth-brand__mark" aria-hidden="true">BW</span>
          <span className="earth-brand__words">
            <strong>BelalWebCreation</strong>
            <small>{s('role', lang)}</small>
          </span>
        </button>

        <div className={`earth-pills-wrap${pillsAtEnd ? ' is-end' : ''}`}>
        <nav className="earth-pills" aria-label={s('mainNav', lang)}
          onScroll={(event) => {
            const el = event.currentTarget
            setPillsAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4)
          }}>
          {PILL_ZONES.map((item) => (
            <button type="button" key={item.id}
              aria-current={activeZone === item.id || drawerZone === item.id ? 'true' : undefined}
              className={activeZone === item.id || drawerZone === item.id ? 'is-active' : ''}
              onClick={() => flyTo(item.id)}>
              {bn ? item.bn : item.en}
            </button>
          ))}
        </nav>
        <span className="earth-pills-hint" aria-hidden="true">›</span>
        </div>

        <div className="earth-topbar__actions">
          <button type="button" className="earth-icon-button earth-lang-button"
            onClick={() => setLang?.(bn ? 'en' : 'bn')}
            aria-label={bn ? 'Switch to English' : 'বাংলায় যান'}>
            {bn ? 'EN' : 'বাংলা'}
          </button>
          <button type="button" className="earth-icon-button"
            onClick={() => setDark?.(!dark)}
            aria-label={dark ? s('dayMode', lang) : s('nightMode', lang)}>
            {dark ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          {accountUser ? (
            <div className="earth-account" ref={accountRef}>
              <button type="button" className="earth-icon-button earth-account__button"
                aria-label={s('accountMenu', lang)} aria-expanded={accountOpen}
                onClick={() => setAccountOpen((value) => !value)}>
                {accountUser.avatarUrl
                  ? <img src={accountUser.avatarUrl} alt="" />
                  : <span aria-hidden="true">{initialsOf(accountUser)}</span>}
              </button>
              {accountOpen && (
                <div className="earth-account__panel">
                  <strong>{accountUser.name || (bn ? 'ক্লায়েন্ট অ্যাকাউন্ট' : 'Client account')}</strong>
                  {accountUser.email && <small>{accountUser.email}</small>}
                  <a href={accountDestination[0]}>{accountDestination[1]}<ArrowRight size={15} /></a>
                  {accountUser?.accountType !== 'admin' && accountUser?.accountType !== 'coworker' && <a href="/client#my-projects">{bn ? 'আমার প্রজেক্ট' : 'My projects'}<ArrowRight size={15} /></a>}
                  <button type="button" onClick={() => { setAccountOpen(false); onLogout?.() }}>
                    <LogOut size={15} />{s('signOut', lang)}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <a className="earth-icon-button" href="/login" aria-label={s('clientPortal', lang)}>
              <UserRound size={18} />
            </a>
          )}
          <button type="button" className="earth-hire" onClick={() => flyTo('contact')}>
            {s('hireMe', lang)}<ArrowUpRight size={16} />
          </button>
        </div>
      </header>

      <section className={`earth-card${cardCompact ? ' is-compact' : ''}`}
        aria-label={bn ? 'পরিচিতি' : 'Introduction'}>
        {cardCompact ? (
          <div className="earth-card__compact">
            <div>
              <h1 className="earth-card__compact-name">Belal Hossain</h1>
              <small>{s('role', lang)}</small>
            </div>
            <button type="button" className="earth-icon-button" aria-label={s('expand', lang)}
              onClick={() => setCardOverride(true)}>
              <ChevronUp size={18} />
            </button>
          </div>
        ) : (
          <>
            <button type="button" className="earth-card__minimize" aria-label={s('minimize', lang)}
              onClick={() => setCardOverride(false)}>
              <ChevronDown size={16} />
            </button>
            <p className="earth-card__eyebrow"><BadgeCheck size={14} />{s('founder', lang)}</p>
            <h1>{s('headline', lang)}</h1>
            <p className="earth-card__intro">{s('intro', lang)}</p>
            <dl className="earth-stats">
              <div><dt>{publicProjects.length}</dt><dd>{bn ? 'প্রজেক্ট' : 'Projects'}</dd></div>
              <div><dt>{liveDemos.length}</dt><dd>{bn ? 'লাইভ ডেমো' : 'Live demos'}</dd></div>
              <div><dt>2016</dt><dd>{bn ? 'সাল থেকে প্রযুক্তিতে' : 'In tech since'}</dd></div>
              <div><dt>ICT</dt><dd>{bn ? 'Division নিবন্ধিত ফ্রিল্যান্সার' : 'Division Registered Freelancer'}</dd></div>
            </dl>
            <div className="earth-card__actions">
              <button type="button" className="earth-cta" onClick={() => flyTo('projects')}>
                {s('viewWork', lang)}<ArrowRight size={16} />
              </button>
              <a className="earth-ghost-button earth-card__whatsapp" href={whatsappLink} target="_blank" rel="noreferrer">
                <MessageCircle size={16} />{s('whatsapp', lang)}
              </a>
              <a className="earth-ghost-button" href="/Belal-Hossain-CV.pdf" download>
                <Download size={16} />{s('cv', lang)}
              </a>
            </div>
          </>
        )}
      </section>

      <div className="earth-controls">
        <p className="earth-hint"><Move size={14} />{editLayout
          ? (bn ? 'component টেনে সরান / tap করে ঘোরান ও size বদলান — auto-save হবে' : 'Drag to move, tap to rotate/resize — auto-saves')
          : s('hint', lang)}<ZoomIn size={14} />{layoutStatus && <strong>{layoutStatus}</strong>}</p>
        <div className="earth-controls__row">
          <button type="button" className="earth-ghost-button earth-reset" aria-label={s('reset', lang)} onClick={() => flyTo('home')}>
            <RotateCcw size={15} /><span className="earth-reset__label">{s('reset', lang)}</span>
          </button>
          {isAdmin && (
            <button type="button" className={`earth-ghost-button${editLayout ? ' is-active' : ''}`}
              aria-pressed={editLayout}
              onClick={() => { setEditLayout(!editLayout); setLayoutStatus('') }}>
              <Move size={15} /><span>{editLayout ? (bn ? 'সাজানো শেষ' : 'Done') : (bn ? 'সাজান' : 'Arrange')}</span>
            </button>
          )}
          {isAdmin && editLayout && (
            <button type="button" className="earth-ghost-button"
              onClick={() => setLayoutOffsets({})}>
              <span>{bn ? 'আগের জায়গায়' : 'Reset layout'}</span>
            </button>
          )}
          {isAdmin && editLayout && selectedLayout && (() => {
            const cur = layoutOffsets[selectedLayout] || [0, 0, 0, 1]
            const deg = Math.round(((cur[2] || 0) * 180) / Math.PI)
            const scl = cur[3] || 1
            return (
              <div className="earth-arrange-panel">
                <strong>{selectedLayout}</strong>
                <label>{bn ? 'ঘোরান' : 'Rotate'} {deg}°
                  <input type="range" min="-180" max="180" step="1" value={deg}
                    onChange={(e) => setLayoutTransform(selectedLayout, (Number(e.target.value) * Math.PI) / 180, scl)} />
                </label>
                <label>{bn ? 'Size' : 'Size'} {Math.round(scl * 100)}%
                  <input type="range" min="50" max="200" step="5" value={Math.round(scl * 100)}
                    onChange={(e) => setLayoutTransform(selectedLayout, cur[2] || 0, Number(e.target.value) / 100)} />
                </label>
                <button type="button" className="earth-ghost-button"
                  onClick={() => setLayoutTransform(selectedLayout, 0, 1)}>
                  <span>{bn ? 'Reset' : 'Reset'}</span>
                </button>
              </div>
            )
          })()}
          <button type="button" className="earth-icon-button" aria-pressed={sound}
            aria-label={sound ? s('soundOff', lang) : s('soundOn', lang)} onClick={toggleSound}>
            {sound ? <Volume2 size={17} /> : <VolumeX size={17} />}
          </button>
          <label className="earth-quality">
            <Gauge size={15} aria-hidden="true" />
            <span className="earth-sr-only">{s('quality', lang)}</span>
            <select aria-label={s('quality', lang)} value={quality}
              onChange={(event) => setQuality(event.target.value)}>
              <option value="high">{bn ? 'হাই' : 'High'}</option>
              <option value="medium">{bn ? 'মিডিয়াম' : 'Medium'}</option>
              <option value="low">{bn ? 'লো' : 'Low'}</option>
            </select>
          </label>
        </div>
      </div>

      <nav className="earth-dots" aria-label={s('zoneDots', lang)}>
        {ZONES.map((item) => (
          <button type="button" key={item.id}
            aria-label={bn ? item.bn : item.en}
            aria-current={activeZone === item.id || drawerZone === item.id ? 'true' : undefined}
            className={activeZone === item.id || drawerZone === item.id ? 'is-active' : ''}
            onClick={() => flyTo(item.id)}>
            <span aria-hidden="true" />
            <em aria-hidden="true">{bn ? item.bn : item.en}</em>
          </button>
        ))}
      </nav>

      {drawerZone && drawerZoneMeta && (
        <aside className="earth-drawer" aria-label={bn ? drawerZoneMeta.bn : drawerZoneMeta.en}>
          <div className="earth-drawer__head">
            <h2 tabIndex={-1} ref={drawerHeadingRef}>{bn ? drawerZoneMeta.bn : drawerZoneMeta.en}</h2>
            <button type="button" className="earth-icon-button" aria-label={s('close', lang)}
              onClick={() => { if (drawerZone === 'skills' && selectedSkill) { setSelectedSkill(null); requestFly?.('skills') } setDrawerZone(null) }}>
              <X size={18} />
            </button>
          </div>
          {drawerBodies[drawerZone]?.()}
        </aside>
      )}
    </div>
  )
}
