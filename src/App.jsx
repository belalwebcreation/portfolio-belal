import { useEffect, useState } from 'react'
import { motion, MotionConfig } from 'framer-motion'
import {
  Moon, Sun, Menu, X, MapPin, MessageCircle, Download, ArrowRight, ArrowUpRight,
  ExternalLink, Mail, CheckCircle2, Globe, ShoppingCart, Newspaper, LayoutDashboard,
  Code2, Plane, Satellite, Layers, Workflow, Sparkles, BadgeCheck, Quote, BookOpen, Send, UserRound
} from 'lucide-react'
import { site, ui, highlights, about, services as seedServices, projects as seedProjects, demos as seedDemos, skills as seedSkills, timeline, blogPosts as seedBlog, testimonials as seedTestimonials } from './data/content.js'
import { apiFetch, hasApi } from './lib/api.js'

const t = (obj, lang) => obj?.[lang] ?? obj?.en ?? ''
const fade = (delay = 0) => ({
  initial: { opacity: 0, y: 28 }, whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-60px' },
  transition: { duration: .65, delay, ease: [0.22, 1, 0.36, 1] }
})
const serviceIcons = [Globe, ShoppingCart, Newspaper, LayoutDashboard, Code2, Plane, Satellite, Layers, Workflow, Sparkles]
const techStrip = ['MongoDB', 'Express.js', 'React.js', 'Node.js', 'Tailwind CSS', 'REST API', 'JWT Auth', 'Cloudinary', 'Framer Motion', 'Git & GitHub']

function Section({ id, eyebrow, title, sub, children, lang, tint }) {
  return (
    <section id={id} className={`relative overflow-hidden py-20 sm:py-24 lg:py-28 ${tint ? 'bg-white dark:bg-nightcard/50' : ''}`}>
      {tint && <div className="dot-grid pointer-events-none absolute right-0 top-0 h-64 w-64 opacity-60 [mask-image:radial-gradient(circle_at_top_right,black,transparent_70%)]" />}
      <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
        <motion.div {...fade()} className="max-w-3xl">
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

function ProjectArtwork({ project }) {
  const isNews = project.slug === 'royal-bangla'
  const isGps = project.slug === 'sojib-auto-gps'
  const Icon = isNews ? Newspaper : isGps ? Satellite : Plane
  const palette = isNews
    ? 'from-[#123B7A] via-[#0E5E6F] to-[#0B2A4A]'
    : isGps
      ? 'from-[#0B3B3B] via-[#0E7490] to-[#122A5E]'
      : 'from-[#2A2A72] via-[#155E75] to-[#0E1E3A]'

  return (
    <div aria-hidden="true" className={`relative h-52 overflow-hidden bg-gradient-to-br ${palette}`}>
      <div className="hero-grid absolute inset-0 opacity-75" />
      <div className="absolute -right-8 -top-10 h-40 w-40 rounded-full bg-white/10 blur-3xl" />
      <div className="absolute inset-x-7 bottom-5 top-5 rounded-2xl border border-white/15 bg-white/[.08] p-4 shadow-lift backdrop-blur-sm">
        <div className="flex items-center gap-2.5 border-b border-white/10 pb-3">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-white/10 text-teal-200"><Icon size={16} /></span>
          <div className="flex-1 space-y-1.5">
            <span className="block h-2 w-24 rounded-full bg-white/75" />
            <span className="block h-1.5 w-14 rounded-full bg-white/30" />
          </div>
          <span className="h-6 w-6 rounded-full border border-white/20 bg-white/10" />
        </div>
        <div className="mt-3 grid h-[calc(100%-3rem)] grid-cols-[1.2fr_.8fr] gap-3">
          <div className="relative overflow-hidden rounded-xl border border-white/10 bg-slate-950/20">
            {isGps ? (
              <>
                <div className="absolute inset-0 opacity-30 [background-image:linear-gradient(35deg,transparent_46%,rgba(255,255,255,.5)_47%,transparent_49%),linear-gradient(125deg,transparent_44%,rgba(255,255,255,.35)_45%,transparent_47%)]" />
                <div className="absolute left-[23%] top-[25%] h-2 w-2 rounded-full bg-teal-200 ring-4 ring-teal-300/20" />
                <div className="absolute bottom-[25%] right-[20%] h-2 w-2 rounded-full bg-sky-200 ring-4 ring-sky-300/20" />
                <svg className="absolute inset-0 h-full w-full" viewBox="0 0 120 80" fill="none">
                  <path d="M28 24C41 29 40 54 62 52C78 50 77 34 95 55" stroke="rgba(153,246,228,.9)" strokeWidth="2" strokeDasharray="4 4" />
                </svg>
              </>
            ) : isNews ? (
              <div className="absolute inset-3 flex flex-col gap-2">
                <div className="h-16 rounded-lg bg-gradient-to-br from-amber-200/50 to-rose-300/20" />
                <div className="h-2 w-4/5 rounded-full bg-white/65" />
                <div className="h-1.5 w-3/5 rounded-full bg-white/30" />
                <div className="mt-auto flex gap-1.5"><span className="h-5 flex-1 rounded bg-white/10" /><span className="h-5 flex-1 rounded bg-white/10" /></div>
              </div>
            ) : (
              <div className="absolute inset-3 flex flex-col justify-between">
                <div className="h-12 rounded-lg bg-gradient-to-br from-sky-200/50 to-indigo-300/20" />
                <div className="flex gap-1.5"><span className="h-7 flex-1 rounded bg-white/10" /><span className="h-7 flex-1 rounded bg-white/10" /></div>
              </div>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex-1 rounded-xl border border-white/10 bg-white/[.07] p-2.5">
              <span className="block h-1.5 w-8 rounded-full bg-teal-200/70" />
              <span className="mt-2 block h-3 w-12 rounded bg-white/70" />
              <span className="mt-1.5 block h-1.5 w-9 rounded bg-white/25" />
            </div>
            <div className="h-8 rounded-xl border border-white/10 bg-white/[.07]" />
          </div>
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const [lang, setLang] = useState(() => localStorage.getItem('lang') || 'bn')
  const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark')
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState('all')
  const [sent, setSent] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [form, setForm] = useState({ name: '', email: '', phone: '', company: '', service: '', budget: '', timeline: '', message: '' })
  // Live content from backend when configured; bundled real content is the fallback.
  const [services, setServices] = useState(seedServices); const [projects, setProjects] = useState(seedProjects)
  const [demos, setDemos] = useState(seedDemos); const [skills, setSkills] = useState(seedSkills)
  const [blogPosts, setBlogPosts] = useState(seedBlog); const [testimonials, setTestimonials] = useState(seedTestimonials)
  useEffect(() => {
    if (!hasApi) return; let live = true
    const get = (path, fn) => apiFetch(path).then(d => { if (live && Array.isArray(d)) fn(d) }).catch(() => {})
    get('/api/v1/public/services', d => setServices(d.map(x => ({ ...x, id: x._id }))))
    get('/api/v1/public/projects', d => setProjects(d.map(x => ({ ...x, live: x.liveUrl || null, tech: x.tech || [] }))))
    get('/api/v1/public/demos', d => setDemos(d.map(x => ({ ...x, live: x.liveUrl || null }))))
    get('/api/v1/public/blogs', setBlogPosts); get('/api/v1/public/testimonials', setTestimonials)
    get('/api/v1/public/skills', d => { const groups = {}; d.forEach(x => { const k = x.group?.en || 'Skills'; (groups[k] ??= { group: x.group, items: [] }).items.push(x.name) }); setSkills(Object.values(groups)) })
    apiFetch('/api/v1/public/analytics', { method: 'POST', body: { type: 'page_view', path: location.pathname, referrer: document.referrer } }).catch(() => {})
    return () => { live = false }
  }, [])
  useEffect(() => { localStorage.setItem('lang', lang); document.documentElement.lang = lang === 'bn' ? 'bn' : 'en' }, [lang])
  useEffect(() => { setFilter('all') }, [lang])
  useEffect(() => { localStorage.setItem('theme', dark ? 'dark' : 'light'); document.documentElement.classList.toggle('dark', dark) }, [dark])
  const L = lang
  const nav = [['home', ui.nav.home], ['about', ui.nav.about], ['services', ui.nav.services], ['projects', ui.nav.projects], ['demos', ui.nav.demos], ['skills', ui.nav.skills], ...(blogPosts.length ? [['blog', ui.nav.blog]] : []), ['contact', ui.nav.contact]]
  const cats = ['all', ...new Set(projects.map(p => t(p.category, L)))]
  const shown = filter === 'all' ? projects : projects.filter(p => t(p.category, L) === filter)
  const liveDemos = demos.filter(d => d.live)

  async function submit(e) {
    e.preventDefault()
    setSending(true); setSendError('')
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
    } catch { setSendError(L === 'bn' ? 'বার্তা পাঠানো যায়নি। নিচের ইমেইল বা WhatsApp দিয়ে যোগাযোগ করুন।' : 'Your message could not be sent. Please use the email or WhatsApp links.') }
    finally { setSending(false) }
  }

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen overflow-x-clip bg-[#F4F7FC] text-ink dark:bg-night dark:text-slate-100">
      <a href="#main-content" className="skip-link">{L === 'bn' ? 'মূল কনটেন্টে যান' : 'Skip to content'}</a>
      {/* ── Floating glass navigation ─────────────────────────────── */}
      <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5 sm:pt-4">
        <div className="glass-light mx-auto flex max-w-7xl items-center justify-between gap-3 rounded-2xl border border-white/60 px-4 py-3 shadow-premium dark:border-white/10 sm:rounded-full sm:px-6">
          <a href="#home" className="flex items-center gap-3">
            <span className="ring-conic grid h-10 w-10 shrink-0 place-items-center rounded-xl p-[2px]">
              <span className="grid h-full w-full place-items-center rounded-[10px] bg-primary font-display text-sm font-extrabold text-white">B</span>
            </span>
            <span className="leading-tight">
              <span className="block font-display text-[15px] font-extrabold tracking-tight text-primary dark:text-white sm:text-base">
                Belal<span className="text-teal-600 dark:text-accent">WebCreation</span>
              </span>
              <span className="hidden text-[11px] font-semibold uppercase tracking-[.18em] text-muted sm:block">MERN Stack Developer</span>
            </span>
          </a>
          <nav className="hidden items-center gap-7 text-sm font-semibold text-slate-700 dark:text-slate-200 xl:flex">
            {nav.map(([id, label]) => <a key={id} href={`#${id}`} className="link-line hover:text-primary dark:hover:text-white">{t(label, L)}</a>)}
          </nav>
          <div className="flex items-center gap-2">
            <button type="button" aria-label={L === 'bn' ? 'Switch language to English' : 'ভাষা বাংলায় পরিবর্তন করুন'} onClick={() => setLang(L === 'bn' ? 'en' : 'bn')}
              className="rounded-full border border-line bg-white/70 px-3.5 py-2 text-sm font-extrabold text-primary transition hover:border-accent dark:border-white/15 dark:bg-white/5 dark:text-white">
              {L === 'bn' ? 'EN' : 'বাংলা'}
            </button>
            <button type="button" aria-label={dark ? (L === 'bn' ? 'লাইট মোড চালু করুন' : 'Switch to light mode') : (L === 'bn' ? 'ডার্ক মোড চালু করুন' : 'Switch to dark mode')} onClick={() => setDark(!dark)}
              className="rounded-full border border-line bg-white/70 p-2.5 text-primary transition hover:border-accent dark:border-white/15 dark:bg-white/5 dark:text-white">
              {dark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <a href="/login" aria-label={L === 'bn' ? 'ক্লায়েন্ট ও কোওয়ার্কার অ্যাকাউন্ট' : 'Client and collaborator account'} className="grid h-10 w-10 place-items-center rounded-full border border-line bg-white/70 text-primary transition hover:border-accent dark:border-white/15 dark:bg-white/5 dark:text-white">
              <UserRound size={17} />
            </a>
            <a href="#contact" className="btn hidden !px-5 !py-2.5 bg-primary text-white shadow-premium hover:bg-secondary dark:bg-accent dark:text-deep lg:inline-flex">
              {t(ui.hire, L)}<ArrowUpRight size={16} />
            </a>
            <button type="button" aria-label={L === 'bn' ? 'নেভিগেশন মেনু' : 'Navigation menu'} aria-expanded={open} aria-controls="mobile-navigation" onClick={() => setOpen(!open)} className="rounded-full p-2 text-primary dark:text-white xl:hidden">
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
        {open && (
          <motion.nav initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
            id="mobile-navigation" className="glass-light mx-auto mt-2 grid max-w-7xl gap-1 rounded-3xl border border-white/60 p-3 shadow-premium dark:border-white/10 xl:hidden">
            {nav.map(([id, label]) => (
              <a key={id} onClick={() => setOpen(false)} href={`#${id}`}
                className="rounded-2xl px-4 py-3 font-semibold text-primary transition hover:bg-accent/10 dark:text-white">{t(label, L)}</a>
            ))}
            <div className="mt-1 grid gap-1 border-t border-line pt-2 dark:border-white/10">
              <a href="/login" className="rounded-2xl px-4 py-3 font-bold text-primary transition hover:bg-accent/10 dark:text-white">{L === 'bn' ? 'ক্লায়েন্ট সাইন ইন' : 'Client sign in'}</a>
              <a href="/coworker/apply" className="rounded-2xl px-4 py-3 font-bold text-teal-700 transition hover:bg-accent/10 dark:text-accent">{L === 'bn' ? 'কোওয়ার্কার হিসেবে আবেদন' : 'Apply as a collaborator'}</a>
            </div>
          </motion.nav>
        )}
      </header>

      <main id="main-content">
        {/* ── Cinematic hero ──────────────────────────────────────── */}
        <section id="home" className="relative overflow-hidden bg-deep text-white">
          <div className="absolute inset-0 bg-[radial-gradient(1100px_560px_at_85%_-10%,rgba(37,99,235,.5),transparent_60%),radial-gradient(900px_520px_at_-10%_110%,rgba(20,184,166,.38),transparent_60%),linear-gradient(160deg,#0B1D3D_0%,#081426_55%,#062A2E_130%)]" />
          <div className="hero-grid absolute inset-0" />
          <div className="animate-floatSlow absolute -right-24 top-32 h-80 w-80 rounded-full bg-secondary/25 blur-3xl" />
          <div className="animate-float absolute -left-24 bottom-10 h-72 w-72 rounded-full bg-accent/20 blur-3xl" />

          <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 pb-16 pt-36 sm:px-8 sm:pt-44 lg:grid-cols-[1.25fr_.85fr] lg:pb-24">
            <div>
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .6 }}
                className="glass inline-flex items-center gap-2.5 rounded-full px-4 py-2 text-[13px] font-semibold text-teal-100">
                <span className="animate-pulseDot h-2 w-2 rounded-full bg-emerald-400" />
                {L === 'bn' ? 'নতুন প্রজেক্ট নিয়ে আলোচনার জন্য উপলব্ধ' : 'Available to discuss new projects'}
                <span className="text-white/40">·</span>
                <span className="inline-flex items-center gap-1 text-slate-300"><MapPin size={13} />{t(site.location, L)}</span>
              </motion.div>

              <motion.h1 initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .7, delay: .14 }}
                className="mt-4 font-display text-[2.9rem] font-extrabold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl xl:text-[5.2rem]">
                Belal <span className="grad-text">Hossain</span>
              </motion.h1>
              <motion.div initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .7, delay: .22 }}>
                <p className="mt-5 font-display text-xl font-bold text-white sm:text-2xl">{t(ui.heroRole, L)}</p>
                <p className="mt-1.5 text-sm font-semibold text-teal-200">{t(ui.heroFounder, L)}</p>
                <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">{t(ui.heroIntro, L)}</p>
              </motion.div>

              <motion.div initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .7, delay: .3 }}
                className="mt-9 flex flex-wrap gap-3">
                <a href="#contact" className="btn bg-gradient-to-r from-secondary to-accent text-white shadow-glow hover:brightness-110">
                  {t(ui.hire, L)}<ArrowRight size={17} />
                </a>
                <a href="#projects" className="btn glass text-white hover:bg-white/15">{t(ui.viewProjects, L)}</a>
                <a href="/Belal-Hossain-CV.pdf" download className="btn px-3 text-slate-200 underline decoration-white/30 underline-offset-8 hover:text-white">
                  <Download size={17} />{t(ui.downloadCv, L)}
                </a>
              </motion.div>
            </div>

            {/* Compact portrait and credentials */}
            <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .8, delay: .2 }}
              className="relative mx-auto w-full max-w-sm">
              <div className="absolute inset-8 rounded-[2rem] bg-accent/15 blur-3xl" />
              <div className="glass relative mx-auto max-w-[22rem] rounded-[2rem] p-5 shadow-lift sm:p-6">
                <div className="flex items-center gap-4">
                  <img src="/profile.jpg" alt="Belal Hossain" width="150" height="150"
                    className="h-28 w-28 shrink-0 rounded-2xl border border-white/20 object-cover sm:h-36 sm:w-36" />
                  <div>
                    <p className="font-display text-lg font-extrabold text-white">Belal Hossain</p>
                    <p className="mt-1 text-sm leading-relaxed text-slate-300">{t(site.location, L)}</p>
                    <span className="mt-3 inline-flex items-center gap-2 rounded-full border border-teal-200/20 bg-teal-200/10 px-3 py-1.5 text-xs font-bold text-teal-100">
                      <BadgeCheck size={15} className="text-accent" />
                      {L === 'bn' ? 'নিবন্ধিত ফ্রিল্যান্সার' : 'Registered freelancer'}
                    </span>
                  </div>
                </div>
                <div className="mt-5 border-t border-white/10 pt-4">
                  <p className="text-[11px] font-bold uppercase tracking-[.2em] text-slate-400">MERN STACK</p>
                  <p className="mt-1.5 text-sm font-medium text-slate-200">MongoDB · Express · React · Node.js</p>
                </div>
              </div>
            </motion.div>
          </div>

          {/* Highlights strip */}
          <div className="relative border-t border-white/10 bg-white/[.03]">
            <div className="mx-auto grid max-w-7xl gap-x-8 gap-y-4 px-5 py-7 sm:grid-cols-2 sm:px-8 lg:grid-cols-4">
              {highlights.map((h, i) => (
                <motion.div key={i} {...fade(i * .07)} className="flex items-start gap-3 text-sm font-semibold text-slate-200">
                  <CheckCircle2 className="mt-0.5 shrink-0 text-accent" size={19} />{t(h, L)}
                </motion.div>
              ))}
            </div>
          </div>

          <div className="relative border-t border-white/10 py-5">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-5 gap-y-2 px-5 sm:px-8">
              <span className="mr-1 text-[11px] font-extrabold uppercase tracking-[.2em] text-slate-500">Core stack</span>
              {techStrip.slice(0, 7).map(x => <span key={x} className="rounded-full border border-white/10 bg-white/[.04] px-3 py-1.5 text-xs font-semibold text-slate-300">{x}</span>)}
            </div>
          </div>
        </section>

        {/* ── About ───────────────────────────────────────────────── */}
        <Section id="about" lang={L} eyebrow={L === 'bn' ? 'পরিচিতি' : 'Introduction'} title={about.title}>
          <div className="grid items-stretch gap-6 lg:grid-cols-[1.5fr_1fr]">
            <motion.div {...fade()} className="card card-hover relative overflow-hidden !p-8 sm:!p-10">
              <p className="relative text-lg leading-[1.9] text-slate-700 dark:text-slate-300 sm:text-xl sm:leading-[1.9]">{t(about.body, L)}</p>
              <div className="mt-8 flex flex-wrap gap-2">
                {['MongoDB', 'Express.js', 'React.js', 'Node.js'].map(x => <span key={x} className="rounded-full border border-line bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-600 dark:border-white/10 dark:bg-nightelev dark:text-slate-300">{x}</span>)}
              </div>
            </motion.div>
            <motion.div {...fade(.1)} className="relative overflow-hidden rounded-[1.6rem] bg-gradient-to-br from-primary via-[#123B7A] to-[#0B3B3B] p-8 text-white shadow-premium sm:p-10">
              <div className="hero-grid absolute inset-0 opacity-70" />
              <div className="relative">
                <p className="text-[11px] font-extrabold uppercase tracking-[.28em] text-gold">BelalWebCreation</p>
                <p className="mt-4 font-display text-2xl font-extrabold leading-snug">
                  {L === 'bn' ? 'ডাটাবেস থেকে গ্রাহকের স্ক্রিন — সম্পূর্ণ সিস্টেম এক হাতে।' : 'Database to customer screen — the complete system, end to end.'}
                </p>
                <ul className="mt-6 space-y-3 text-sm font-medium text-slate-200">
                  {(L === 'bn'
                    ? ['পাবলিক ওয়েবসাইট ও অ্যাডমিন প্যানেল', 'REST API ও সুরক্ষিত লগইন সিস্টেম', 'ডিপ্লয়মেন্ট ও সার্ভার ম্যানেজমেন্ট']
                    : ['Public website & admin panel', 'REST API & secure authentication', 'Deployment & server management']
                  ).map(x => <li key={x} className="flex gap-2.5"><CheckCircle2 size={18} className="mt-0.5 shrink-0 text-accent" />{x}</li>)}
                </ul>
                <a href="#services" className="btn glass mt-8 text-white hover:bg-white/15">
                  {t(ui.nav.services, L)}<ArrowRight size={16} />
                </a>
              </div>
            </motion.div>
          </div>
        </Section>

        {/* ── Services ────────────────────────────────────────────── */}
        <Section id="services" lang={L} tint eyebrow={L === 'bn' ? 'আমি যা তৈরি করি' : 'What I Build'}
          title={{ en: 'Services', bn: 'সেবাসমূহ' }}
          sub={{ en: 'Complete systems built around your business need — not fixed templates.', bn: 'আপনার ব্যবসার প্রয়োজন অনুযায়ী সম্পূর্ণ সিস্টেম — নির্দিষ্ট টেমপ্লেট নয়।' }}>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((s, i) => {
              const Icon = serviceIcons[i % serviceIcons.length]
              return (
                <motion.article key={s.id} {...fade((i % 3) * .08)}
                  className="card card-hover group relative overflow-hidden !p-7">
                  <div className="absolute inset-x-0 top-0 h-1 origin-left scale-x-0 bg-gradient-to-r from-secondary via-accent to-gold transition-transform duration-500 group-hover:scale-x-100" />
                  <div className="flex items-start justify-between">
                    <span className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-primary to-[#0E5E6F] text-white shadow-premium transition duration-300 group-hover:scale-105 dark:from-secondary dark:to-accent">
                      <Icon size={26} />
                    </span>
                    <span className="font-display text-4xl font-extrabold text-slate-100 transition group-hover:text-accent/25 dark:text-white/5">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                  </div>
                  <h3 className="mt-6 font-display text-lg font-bold leading-snug text-primary dark:text-white">{t(s.title, L)}</h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-muted dark:text-slate-400">{t(s.desc, L)}</p>
                </motion.article>
              )
            })}
          </div>
          <div className="mt-7 flex flex-col gap-4 rounded-3xl border border-line bg-white/75 p-5 dark:border-white/10 dark:bg-nightcard/70 sm:flex-row sm:items-center sm:justify-between sm:px-7">
            <p className="font-semibold text-primary dark:text-white">{L === 'bn' ? 'আপনার প্রয়োজনের সাথে মেলে এমন কাজ নিয়ে কথা বলি।' : 'Have a project in mind? Let’s talk through the right approach.'}</p>
            <a href="#contact" className="btn w-fit bg-primary text-white shadow-premium hover:bg-secondary dark:bg-accent dark:text-deep">
              {t(ui.discuss, L)}<ArrowRight size={16} />
            </a>
          </div>
        </Section>

        {/* ── Projects ────────────────────────────────────────────── */}
        <Section id="projects" lang={L} eyebrow={L === 'bn' ? 'বাস্তব কাজ' : 'Real Work'}
          title={{ en: 'Featured Projects', bn: 'নির্বাচিত প্রজেক্ট' }}
          sub={{ en: 'Live systems and platforms in development — proof over promises.', bn: 'লাইভ সিস্টেম ও ডেভেলপমেন্ট চলমান প্ল্যাটফর্ম — প্রতিশ্রুতির বদলে প্রমাণ।' }}>
          <div className="mb-9 flex flex-wrap gap-2.5">
            {cats.map(c => (
              <button type="button" key={c} aria-pressed={filter === c} onClick={() => setFilter(c)}
                className={`rounded-full px-5 py-2.5 text-sm font-bold transition duration-300 ${filter === c
                  ? 'bg-primary text-white shadow-premium dark:bg-accent dark:text-deep'
                  : 'border border-line bg-white text-slate-600 hover:border-accent hover:text-primary dark:border-white/10 dark:bg-nightcard dark:text-slate-300 dark:hover:text-white'}`}>
                {c === 'all' ? (L === 'bn' ? 'সব প্রজেক্ট' : 'All Projects') : c}
              </button>
            ))}
          </div>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {shown.map((p, i) => (
              <motion.article key={p.slug} {...fade((i % 3) * .08)}
                className="card card-hover group flex flex-col overflow-hidden !p-0">
                <div className="relative">
                  <ProjectArtwork project={p} />
                  <div className="absolute left-5 top-4 flex flex-wrap gap-2">
                    <span className="glass rounded-full px-3.5 py-1.5 text-xs font-extrabold text-white">{t(p.category, L)}</span>
                    {p.slug === 'sojib-auto-gps'
                      ? <span className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold text-sky-100">{L === 'bn' ? 'সুরক্ষিত অ্যাক্সেস' : 'Protected access'}</span>
                      : p.live
                        ? <span className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold text-emerald-200"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />{L === 'bn' ? 'লাইভ' : 'Live'}</span>
                        : <span className="glass rounded-full px-3 py-1.5 text-xs font-bold text-amber-100">{t(ui.inProgress, L)}</span>}
                  </div>
                </div>
                <div className="flex flex-1 flex-col p-7">
                  <h3 className="font-display text-lg font-bold leading-snug text-primary dark:text-white">{t(p.title, L)}</h3>
                  <p className="mt-2.5 flex-1 text-sm leading-relaxed text-muted dark:text-slate-400">{t(p.desc, L)}</p>
                  <div className="mt-5 flex flex-wrap gap-1.5">
                    {p.tech.map(x => <span key={x} className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600 dark:bg-nightelev dark:text-slate-300">{x}</span>)}
                  </div>
                  {p.slug === 'sojib-auto-gps'
                    ? <a href={`${site.whatsappLink}?text=${encodeURIComponent(L === 'bn' ? 'Sojib Auto GPS ড্যাশবোর্ডের একটি walkthrough দেখতে চাই।' : 'Could you show me a walkthrough of the Sojib Auto GPS dashboard?')}`} target="_blank" rel="noreferrer"
                        className="btn mt-6 w-fit bg-primary text-white shadow-premium hover:bg-secondary dark:bg-accent dark:text-deep">
                        <MessageCircle size={15} />{t(ui.requestDemo, L)}
                      </a>
                    : p.live
                      ? <a href={p.live} target="_blank" rel="noreferrer"
                        className="btn mt-6 w-fit bg-primary text-white shadow-premium hover:bg-secondary dark:bg-accent dark:text-deep">
                        {t(ui.liveDemo, L)}<ExternalLink size={15} />
                      </a>
                      : null}
                </div>
              </motion.article>
            ))}
          </div>
        </Section>

        {/* ── Demos ───────────────────────────────────────────────── */}
        <Section id="demos" lang={L} tint eyebrow={L === 'bn' ? 'দেখে সিদ্ধান্ত নিন' : 'See Before You Decide'}
          title={{ en: 'Demo Websites', bn: 'ডেমো ওয়েবসাইট' }}
          sub={{ en: 'Only verified live demos are linked. Other categories are available to discuss.', bn: 'শুধু যাচাই করা লাইভ ডেমোর লিংক দেওয়া আছে। বাকি ক্যাটাগরি নিয়ে আলোচনা করা যাবে।' }}>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {liveDemos.map((d, i) => (
              <motion.a key={d.live} {...fade(i * .06)} href={d.live} target="_blank" rel="noreferrer"
                aria-label={`${t(d.title, L)} — ${L === 'bn' ? 'লাইভ ডেমো খুলুন' : 'open live demo'}`}
                className="card card-hover group flex items-center justify-between gap-5 !p-6">
                <div className="flex items-center gap-4">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-secondary to-accent text-white shadow-premium">
                    <Globe size={22} />
                  </span>
                  <div>
                    <h3 className="font-display text-base font-bold leading-snug text-primary dark:text-white">{t(d.title, L)}</h3>
                    <span className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />{L === 'bn' ? 'যাচাই করা লাইভ ডেমো' : 'Verified live demo'}
                    </span>
                  </div>
                </div>
                <ArrowUpRight className="shrink-0 text-muted transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent" size={20} />
              </motion.a>
            ))}
          </div>
          <div className="mt-7 flex flex-col gap-4 rounded-3xl border border-line bg-white/75 p-5 dark:border-white/10 dark:bg-nightcard/70 sm:flex-row sm:items-center sm:justify-between sm:px-7">
            <p className="max-w-2xl text-sm leading-relaxed text-muted dark:text-slate-300">
              {L === 'bn' ? 'আপনার প্রজেক্টের ধরন এখানে না থাকলেও কাস্টম সমাধান নিয়ে আলোচনা করা যাবে।' : 'Have a different project in mind? Let’s discuss a solution shaped around your requirements.'}
            </p>
            <a href="#contact" className="btn w-fit bg-primary text-white shadow-premium hover:bg-secondary dark:bg-accent dark:text-deep">
              {t(ui.discuss, L)}<ArrowRight size={16} />
            </a>
          </div>
        </Section>

        {/* ── Skills ──────────────────────────────────────────────── */}
        <Section id="skills" lang={L} eyebrow={L === 'bn' ? 'কারিগরি ভিত্তি' : 'Technical Foundation'}
          title={{ en: 'Skills & Technical Expertise', bn: 'দক্ষতা ও কারিগরি অভিজ্ঞতা' }}>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {skills.map((g, i) => (
              <motion.div key={i} {...fade(i * .07)} className="card card-hover !p-7">
                <p className="font-display text-xs font-extrabold uppercase tracking-[.22em] text-teal-600 dark:text-accent">
                  {String(i + 1).padStart(2, '0')}
                </p>
                <h3 className="mt-2 font-display text-lg font-bold text-primary dark:text-white">{t(g.group, L)}</h3>
                <div className="mt-5 flex flex-wrap gap-2">
                  {g.items.map(x => (
                    <span key={x} className="rounded-full border border-line bg-slate-50 px-3.5 py-1.5 text-[13px] font-bold text-slate-700 transition hover:border-accent hover:text-primary dark:border-white/10 dark:bg-nightelev dark:text-slate-200 dark:hover:text-white">
                      {x}
                    </span>
                  ))}
                </div>
              </motion.div>
            ))}
          </div>
        </Section>

        {/* ── Timeline ────────────────────────────────────────────── */}
        <Section id="timeline" lang={L} tint eyebrow={L === 'bn' ? '২০১৬ থেকে আজ' : '2016 to Today'}
          title={{ en: 'Experience & Education', bn: 'অভিজ্ঞতা ও শিক্ষা' }}>
          <ol className="relative mx-auto max-w-4xl space-y-10 before:absolute before:bottom-2 before:left-[19px] before:top-2 before:w-px before:bg-gradient-to-b before:from-secondary before:via-accent before:to-gold md:before:left-1/2">
            {timeline.map((x, i) => (
              <motion.li key={i} {...fade()} className={`relative pl-14 md:w-1/2 md:pl-0 ${i % 2 ? 'md:ml-auto md:pl-14' : 'md:pr-14 md:text-right'}`}>
                <span className={`ring-conic absolute top-1 grid h-10 w-10 place-items-center rounded-full p-[2px] ${i % 2 ? 'left-0 md:-left-5' : 'left-0 md:-right-5 md:left-auto'}`}>
                  <span className="grid h-full w-full place-items-center rounded-full bg-white dark:bg-nightcard">
                    <span className="h-2.5 w-2.5 rounded-full bg-accent" />
                  </span>
                </span>
                <div className="card card-hover !p-6">
                  <p className="font-display text-sm font-extrabold tracking-wide text-secondary dark:text-accent">{x.year}</p>
                  <h3 className="mt-1.5 font-display font-bold leading-snug text-primary dark:text-white">{t(x.title, L)}</h3>
                  {t(x.desc, L) && <p className="mt-1.5 text-sm leading-relaxed text-muted dark:text-slate-400">{t(x.desc, L)}</p>}
                </div>
              </motion.li>
            ))}
          </ol>
        </Section>

        {/* ── Publish these sections when real content is available ── */}
        {(testimonials.length > 0 || blogPosts.length > 0) && (
          <section className="py-20 sm:py-24">
            <div className={`mx-auto grid max-w-7xl gap-6 px-5 sm:px-8 ${testimonials.length && blogPosts.length ? 'lg:grid-cols-2' : ''}`}>
              {testimonials.length > 0 && (
                <motion.div {...fade()} id="testimonials" className="card card-hover relative overflow-hidden !p-8 sm:!p-10">
                  <Quote className="text-accent" size={34} />
                  <h2 className="mt-5 font-display text-2xl font-extrabold text-primary dark:text-white">
                    {L === 'bn' ? 'ক্লায়েন্ট মতামত' : 'Client Reviews'}
                  </h2>
                  {testimonials.map((x, i) => <blockquote key={x._id || i} className="mt-4 border-l-2 border-accent pl-4 leading-relaxed text-slate-700 dark:text-slate-300">{t(x.content, L)}</blockquote>)}
                </motion.div>
              )}
              {blogPosts.length > 0 && (
                <motion.div {...fade(.1)} id="blog" className="card card-hover relative overflow-hidden !p-8 sm:!p-10">
                  <BookOpen className="text-accent" size={34} />
                  <h2 className="mt-5 font-display text-2xl font-extrabold text-primary dark:text-white">
                    {L === 'bn' ? 'ব্লগ ও জ্ঞান শেয়ারিং' : 'Blog & Knowledge Sharing'}
                  </h2>
                  {blogPosts.map(p => <article key={p.slug} className="mt-4 border-l-2 border-accent pl-4 font-semibold text-slate-700 dark:text-slate-300">{t(p.title, L)}</article>)}
                </motion.div>
              )}
            </div>
          </section>
        )}

        {/* ── Contact ─────────────────────────────────────────────── */}
        <Section id="contact" lang={L} eyebrow={L === 'bn' ? 'কথা বলুন' : 'Start a Conversation'}
          title={{ en: 'Contact', bn: 'যোগাযোগ' }}
          sub={{ en: 'Tell me about your project — I will reply on WhatsApp or email.', bn: 'আপনার প্রজেক্ট সম্পর্কে জানান — WhatsApp বা ইমেইলে উত্তর দেব।' }}>
          <div className="overflow-hidden rounded-[2rem] shadow-lift ring-1 ring-line dark:ring-white/10">
            <div className="grid lg:grid-cols-[.9fr_1.3fr]">
              <div className="relative overflow-hidden bg-gradient-to-br from-primary via-[#123B7A] to-[#0B3B3B] p-8 text-white sm:p-11">
                <div className="hero-grid absolute inset-0" />
                <div className="animate-float absolute -bottom-16 -right-16 h-56 w-56 rounded-full bg-accent/25 blur-3xl" />
                <div className="relative">
                  <img src="/profile.jpg" alt="Belal Hossain" className="h-20 w-20 rounded-3xl border-2 border-white/25 object-cover object-top" />
                  <p className="mt-6 font-display text-2xl font-extrabold">Belal Hossain</p>
                  <p className="mt-1 text-sm font-medium text-slate-300">{t(ui.heroRole, L)} · {t(ui.heroFounder, L)}</p>
                  <div className="mt-8 space-y-3.5 text-[15px] font-semibold">
                    <a className="glass flex items-center gap-3 rounded-2xl px-4 py-3.5 transition hover:bg-white/15" href={`mailto:${site.email}`}>
                      <Mail size={18} className="shrink-0 text-accent" /><span className="break-all">{site.email}</span>
                    </a>
                    <a className="glass flex items-center gap-3 rounded-2xl px-4 py-3.5 transition hover:bg-white/15" href={site.whatsappLink} target="_blank" rel="noreferrer">
                      <MessageCircle size={18} className="shrink-0 text-emerald-400" />{site.whatsapp}
                    </a>
                    <p className="glass flex items-center gap-3 rounded-2xl px-4 py-3.5">
                      <MapPin size={18} className="shrink-0 text-gold" />{t(site.location, L)}
                    </p>
                  </div>
                  <div className="mt-8 flex flex-wrap gap-2">
                    {site.socials.map(s => (
                      <a key={s.label} href={s.url} target="_blank" rel="noreferrer"
                        className="glass rounded-full px-4 py-2 text-[13px] font-bold transition hover:bg-white/20">{s.label}</a>
                    ))}
                  </div>
                </div>
              </div>

              <div className="bg-white p-8 dark:bg-nightcard sm:p-11">
                {sent
                  ? <div className="flex h-full min-h-72 flex-col items-center justify-center text-center">
                      <span className="grid h-20 w-20 place-items-center rounded-full bg-accent/15"><CheckCircle2 className="text-accent" size={42} /></span>
                      <p className="mt-6 max-w-sm font-display text-xl font-extrabold leading-relaxed text-primary dark:text-white">
                        {sent === 'delivered'
                          ? (L === 'bn' ? 'ধন্যবাদ! আপনার বার্তা পৌঁছেছে। দ্রুত উত্তর দেব ইনশাআল্লাহ।' : 'Thank you. Your message was delivered. I will reply soon.')
                          : (L === 'bn' ? 'এই preview-তে বার্তাটি শুধু আপনার ব্রাউজারে সংরক্ষিত হয়েছে, আমার কাছে পাঠানো হয়নি। ইমেইল বা WhatsApp-এ পাঠিয়ে দিন।' : 'This preview saved the message only in your browser; it was not sent to me. Please send it by email or WhatsApp.')}
                      </p>
                      {sent === 'local' && <div className="mt-5 flex flex-wrap justify-center gap-3">
                        <a className="btn bg-primary text-white dark:bg-accent dark:text-deep" href={`mailto:${site.email}`}><Mail size={16} />{site.email}</a>
                        <a className="btn bg-[#25D366] text-[#06351B]" href={site.whatsappLink} target="_blank" rel="noreferrer"><MessageCircle size={16} />WhatsApp</a>
                      </div>}
                    </div>
                  : <form onSubmit={submit} aria-busy={sending} className="grid gap-4 sm:grid-cols-2">
                      <input required name="name" autoComplete="name" aria-label={L === 'bn' ? 'আপনার নাম' : 'Full name'} className="input" placeholder={L === 'bn' ? 'আপনার নাম *' : 'Full name *'} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
                      <input required name="email" autoComplete="email" type="email" aria-label="Email" className="input" placeholder="Email *" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
                      <input name="phone" autoComplete="tel" type="tel" aria-label={L === 'bn' ? 'ফোন বা WhatsApp' : 'Phone or WhatsApp'} className="input" placeholder={L === 'bn' ? 'ফোন / WhatsApp' : 'Phone / WhatsApp'} value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} />
                      <input name="company" autoComplete="organization" aria-label={L === 'bn' ? 'কোম্পানি বা ব্যবসার নাম' : 'Company or business'} className="input" placeholder={L === 'bn' ? 'কোম্পানি / ব্যবসার নাম' : 'Company / business'} value={form.company} onChange={e => setForm({ ...form, company: e.target.value })} />
                      <select name="service" aria-label={L === 'bn' ? 'কোন সেবা প্রয়োজন' : 'Service interested in'} className="input" value={form.service} onChange={e => setForm({ ...form, service: e.target.value })}>
                        <option value="">{L === 'bn' ? 'কোন সেবা প্রয়োজন?' : 'Service interested in'}</option>
                        {services.map(s => <option key={s.id} value={s.title.en}>{t(s.title, L)}</option>)}
                      </select>
                      <input name="budget" aria-label={L === 'bn' ? 'বাজেট, ঐচ্ছিক' : 'Budget, optional'} className="input" placeholder={L === 'bn' ? 'বাজেট (ঐচ্ছিক)' : 'Budget (optional)'} value={form.budget} onChange={e => setForm({ ...form, budget: e.target.value })} />
                      <textarea required name="message" rows={5} aria-label={L === 'bn' ? 'আপনার প্রজেক্ট সম্পর্কে লিখুন' : 'Tell me about your project'} className="input resize-none sm:col-span-2" placeholder={L === 'bn' ? 'আপনার প্রজেক্ট সম্পর্কে লিখুন *' : 'Tell me about your project *'} value={form.message} onChange={e => setForm({ ...form, message: e.target.value })} />
                      {sendError && <p role="alert" className="text-sm font-semibold text-rose-600 dark:text-rose-300 sm:col-span-2">{sendError}</p>}
                      <button type="submit" disabled={sending} className="btn w-fit bg-gradient-to-r from-secondary to-accent !px-8 text-white shadow-glow hover:brightness-110 disabled:cursor-wait disabled:opacity-60">
                        {sending ? (L === 'bn' ? 'পাঠানো হচ্ছে…' : 'Sending…') : (L === 'bn' ? 'বার্তা পাঠান' : 'Send message')}<Send size={16} />
                      </button>
                    </form>}
              </div>
            </div>
          </div>
        </Section>
      </main>

      {/* ── Footer ────────────────────────────────────────────────── */}
      <footer className="relative overflow-hidden bg-deep text-slate-300">
        <div className="absolute inset-0 bg-[radial-gradient(800px_320px_at_50%_-20%,rgba(37,99,235,.35),transparent_65%)]" />
        <div className="relative mx-auto max-w-7xl px-5 pb-10 pt-16 sm:px-8">
          <div className="grid gap-12 md:grid-cols-[1.4fr_1fr_1fr]">
            <div>
              <p className="font-display text-2xl font-extrabold text-white">Belal<span className="text-accent">WebCreation</span></p>
              <p className="grad-text mt-3 font-display text-lg font-bold">Your Vision, Our Expertise.</p>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-400">
                {L === 'bn'
                  ? 'রাজশাহী থেকে MERN Stack দিয়ে ব্যবসার জন্য সম্পূর্ণ ডিজিটাল সমাধান।'
                  : 'Complete MERN Stack digital solutions for business, from Rajshahi, Bangladesh.'}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[.28em] text-gold">{L === 'bn' ? 'নেভিগেশন' : 'Navigation'}</p>
              <div className="mt-5 grid gap-2.5 text-sm font-semibold">
                {nav.slice(1).map(([id, label]) => <a key={id} href={`#${id}`} className="w-fit transition hover:text-white">{t(label, L)}</a>)}
              </div>
            </div>
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[.28em] text-gold">{L === 'bn' ? 'যোগাযোগ' : 'Connect'}</p>
              <div className="mt-5 grid gap-2.5 text-sm font-semibold">
                {site.socials.map(s => <a key={s.label} href={s.url} target="_blank" rel="noreferrer" className="w-fit transition hover:text-white">{s.label}</a>)}
                <a href="/login" className="w-fit transition hover:text-white">{L === 'bn' ? 'ক্লায়েন্ট পোর্টাল' : 'Client portal'}</a>
                <a href="/coworker/apply" className="w-fit transition hover:text-white">{L === 'bn' ? 'কোওয়ার্কার হিসেবে আবেদন' : 'Apply as a collaborator'}</a>
              </div>
            </div>
          </div>
          <div className="mt-14 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-7 text-sm text-slate-500 sm:flex-row">
            <p>© {new Date().getFullYear()} Belal Hossain · BelalWebCreation</p>
            <p className="inline-flex items-center gap-1.5"><MapPin size={14} />{t(site.location, L)}</p>
          </div>
        </div>
      </footer>

      <a href={site.whatsappLink} target="_blank" rel="noreferrer" aria-label="WhatsApp"
        className="fixed bottom-5 right-5 z-50 grid h-14 w-14 place-items-center rounded-full bg-[#25D366] text-[#06351B] shadow-lift transition hover:-translate-y-1 hover:brightness-105">
        <MessageCircle size={26} />
      </a>
    </div>
    </MotionConfig>
  )
}
