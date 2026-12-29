import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Moon, Sun, Menu, X, MapPin, MessageCircle, Download, ArrowRight, ArrowUpRight,
  ExternalLink, Mail, CheckCircle2, Globe, ShoppingCart, Newspaper, LayoutDashboard,
  Code2, Plane, Satellite, Layers, Workflow, Sparkles, BadgeCheck, Quote, BookOpen, Send, Users, Github, Linkedin, Facebook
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
const projectArt = [
  'from-[#123B7A] via-[#0E5E6F] to-[#0B2A4A]',
  'from-[#0B3B3B] via-[#0E7490] to-[#122A5E]',
  'from-[#2A2A72] via-[#155E75] to-[#0E1E3A]'
]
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

const initials = (name = '') => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?'
function CoworkerAvatar({ coworker, size = 'h-11 w-11 text-sm' }) {
  return coworker.avatarUrl
    ? <img src={coworker.avatarUrl} alt={coworker.name} loading="lazy" className={`${size} shrink-0 rounded-full object-cover ring-2 ring-accent/30`} />
    : <span className={`${size} grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-secondary to-accent font-display font-extrabold text-white ring-2 ring-accent/30`}>{initials(coworker.name)}</span>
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
        <div className={`relative h-36 bg-gradient-to-br from-[#123B7A] via-[#0E5E6F] to-[#0B2A4A] ${coworker.coverUrl ? '' : ''}`}>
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

export default function App() {
  const [lang, setLang] = useState(() => localStorage.getItem('lang') || 'bn')
  const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark')
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState('all')
  const [sent, setSent] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', phone: '', company: '', service: '', budget: '', timeline: '', message: '' })
  // Live content from backend when configured; bundled real content is the fallback.
  const [services, setServices] = useState(seedServices); const [projects, setProjects] = useState(seedProjects)
  const [demos, setDemos] = useState(seedDemos); const [skills, setSkills] = useState(seedSkills)
  const [blogPosts, setBlogPosts] = useState(seedBlog); const [testimonials, setTestimonials] = useState(seedTestimonials)
  const [coworkers, setCoworkers] = useState([]); const [owner, setOwner] = useState('all'); const [profile, setProfile] = useState(null)
  useEffect(() => {
    if (!hasApi) return; let live = true
    const get = (path, fn) => apiFetch(path).then(d => { if (live && Array.isArray(d) && d.length) fn(d) }).catch(() => {})
    get('/api/v1/public/services', d => setServices(d.map(x => ({ ...x, id: x._id }))))
    get('/api/v1/public/projects', d => setProjects(d.map(x => ({ ...x, live: x.liveUrl || null, tech: x.tech || [] }))))
    get('/api/v1/public/demos', d => setDemos(d.map(x => ({ ...x, live: x.liveUrl || null }))))
    get('/api/v1/public/blogs', setBlogPosts); get('/api/v1/public/testimonials', setTestimonials)
    get('/api/v1/public/coworkers', setCoworkers)
    get('/api/v1/public/skills', d => { const groups = {}; d.forEach(x => { const k = x.group?.en || 'Skills'; (groups[k] ??= { group: x.group, items: [] }).items.push(x.name) }); setSkills(Object.values(groups)) })
    apiFetch('/api/v1/public/analytics', { method: 'POST', body: { type: 'page_view', path: location.pathname, referrer: document.referrer } }).catch(() => {})
    return () => { live = false }
  }, [])
  useEffect(() => { localStorage.setItem('lang', lang); document.documentElement.lang = lang === 'bn' ? 'bn' : 'en' }, [lang])
  useEffect(() => { localStorage.setItem('theme', dark ? 'dark' : 'light'); document.documentElement.classList.toggle('dark', dark) }, [dark])
  const L = lang
  const nav = [['home', ui.nav.home], ['about', ui.nav.about], ['services', ui.nav.services], ['projects', ui.nav.projects], ['demos', ui.nav.demos], ['skills', ui.nav.skills], ['blog', ui.nav.blog], ['contact', ui.nav.contact]]
  const cats = ['all', ...new Set(projects.map(p => t(p.category, L)))]
  const hasCoworkerProjects = projects.some(p => p.coworker)
  const shown = projects.filter(p => (filter === 'all' || t(p.category, L) === filter)
    && (owner === 'all' || (owner === 'coworker' ? !!p.coworker : !p.coworker)))

  async function submit(e) {
    e.preventDefault()
    try {
      if (hasApi) await apiFetch('/api/v1/public/contacts', { method: 'POST', body: form })
      else { const saved = JSON.parse(localStorage.getItem('inquiries') || '[]'); saved.push({ ...form, at: new Date().toISOString() }); localStorage.setItem('inquiries', JSON.stringify(saved)) }
      setSent(true)
    } catch { alert(L === 'bn' ? 'বার্তা পাঠানো যায়নি, WhatsApp-এ যোগাযোগ করুন।' : 'Could not send — please contact on WhatsApp.') }
  }

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F4F7FC] text-ink dark:bg-night dark:text-slate-100">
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
            <button aria-label="Language" onClick={() => setLang(L === 'bn' ? 'en' : 'bn')}
              className="rounded-full border border-line bg-white/70 px-3.5 py-2 text-sm font-extrabold text-primary transition hover:border-accent dark:border-white/15 dark:bg-white/5 dark:text-white">
              {L === 'bn' ? 'EN' : 'বাংলা'}
            </button>
            <button aria-label="Theme" onClick={() => setDark(!dark)}
              className="rounded-full border border-line bg-white/70 p-2.5 text-primary transition hover:border-accent dark:border-white/15 dark:bg-white/5 dark:text-white">
              {dark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <a href="#contact" className="btn hidden !px-5 !py-2.5 bg-primary text-white shadow-premium hover:bg-secondary dark:bg-accent dark:text-deep lg:inline-flex">
              {t(ui.hire, L)}<ArrowUpRight size={16} />
            </a>
            <button aria-label="Menu" onClick={() => setOpen(!open)} className="rounded-full p-2 text-primary dark:text-white xl:hidden">
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
        {open && (
          <motion.nav initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
            className="glass-light mx-auto mt-2 grid max-w-7xl gap-1 rounded-3xl border border-white/60 p-3 shadow-premium dark:border-white/10 xl:hidden">
            {nav.map(([id, label]) => (
              <a key={id} onClick={() => setOpen(false)} href={`#${id}`}
                className="rounded-2xl px-4 py-3 font-semibold text-primary transition hover:bg-accent/10 dark:text-white">{t(label, L)}</a>
            ))}
          </motion.nav>
        )}
      </header>

      <main id="home">
        {/* ── Cinematic hero ──────────────────────────────────────── */}
        <section className="relative overflow-hidden bg-deep text-white">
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

              <motion.p initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .6, delay: .08 }}
                className="mt-8 font-display text-sm font-bold uppercase tracking-[.32em] text-gold">
                “Your Vision, Our Expertise.”
              </motion.p>
              <motion.h1 initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .7, delay: .14 }}
                className="mt-4 font-display text-[2.9rem] font-extrabold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl xl:text-[5.2rem]">
                Belal <span className="grad-text">Hossain</span>
              </motion.h1>
              <motion.div initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .7, delay: .22 }}>
                <p className="mt-5 font-display text-xl font-bold text-white sm:text-2xl">{t(ui.heroRole, L)}</p>
                <p className="mt-1.5 text-base font-medium text-slate-400">{t(ui.heroFounder, L)}</p>
                <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">{t(ui.heroIntro, L)}</p>
              </motion.div>

              <motion.div initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .7, delay: .3 }}
                className="mt-9 flex flex-wrap gap-3">
                <a href="#contact" className="btn bg-gradient-to-r from-secondary to-accent text-white shadow-glow hover:brightness-110">
                  {t(ui.hire, L)}<ArrowRight size={17} />
                </a>
                <a href="#projects" className="btn glass text-white hover:bg-white/15">{t(ui.viewProjects, L)}</a>
                <a href={site.whatsappLink} target="_blank" rel="noreferrer" className="btn bg-[#25D366] text-[#06351B] hover:brightness-105">
                  <MessageCircle size={17} />{t(ui.whatsappMe, L)}
                </a>
                <a href="/Belal-Hossain-CV.pdf" download className="btn text-slate-200 underline decoration-white/30 underline-offset-8 hover:text-white">
                  <Download size={17} />{t(ui.downloadCv, L)}
                </a>
              </motion.div>
            </div>

            {/* Portrait with floating proof cards */}
            <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .8, delay: .2 }}
              className="relative mx-auto w-full max-w-sm lg:max-w-none">
              <div className="ring-conic absolute -inset-2 rounded-t-[999px] rounded-b-[2.4rem] opacity-70 blur-[2px]" />
              <img src="/profile.jpg" alt="Belal Hossain"
                className="relative aspect-[4/5] w-full rounded-t-[999px] rounded-b-[2.2rem] border-4 border-white/15 object-cover object-top shadow-lift" />
              <div className="glass animate-float absolute -left-3 top-24 flex items-center gap-2.5 rounded-2xl px-4 py-3 shadow-lift sm:-left-8">
                <BadgeCheck className="text-accent" size={22} />
                <span className="text-[13px] font-bold leading-tight">
                  {L === 'bn' ? 'ICT Division' : 'ICT Division'}<br />
                  <span className="font-medium text-slate-300">{L === 'bn' ? 'নিবন্ধিত ফ্রিল্যান্সার' : 'Registered Freelancer'}</span>
                </span>
              </div>
              <div className="glass animate-floatSlow absolute -right-2 bottom-14 rounded-2xl px-4 py-3 shadow-lift sm:-right-5">
                <p className="font-display text-[13px] font-extrabold tracking-wide">MERN <span className="text-accent">STACK</span></p>
                <p className="mt-0.5 text-xs text-slate-300">MongoDB · Express · React · Node</p>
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

          {/* Tech marquee */}
          <div className="relative overflow-hidden border-t border-white/10 py-5 [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]">
            <div className="animate-marquee flex w-max items-center gap-10 pr-10">
              {[...techStrip, ...techStrip].map((x, i) => (
                <span key={i} className="flex items-center gap-10 whitespace-nowrap font-display text-sm font-bold uppercase tracking-[.22em] text-slate-500">
                  {x}<span className="h-1.5 w-1.5 rounded-full bg-accent/70" />
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* ── About ───────────────────────────────────────────────── */}
        <Section id="about" lang={L} eyebrow={L === 'bn' ? 'পরিচিতি' : 'Introduction'} title={about.title}>
          <div className="grid items-stretch gap-6 lg:grid-cols-[1.5fr_1fr]">
            <motion.div {...fade()} className="card card-hover relative overflow-hidden !p-8 sm:!p-10">
              <Quote className="absolute -right-4 -top-4 text-accent/10" size={130} />
              <p className="relative text-lg leading-[1.9] text-slate-700 dark:text-slate-300 sm:text-xl sm:leading-[1.9]">{t(about.body, L)}</p>
              <p className="grad-text-light mt-8 font-display text-lg font-extrabold">Your Vision, Our Expertise.</p>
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
                  <a href="#contact" className="mt-5 inline-flex items-center gap-1.5 text-sm font-extrabold text-secondary transition hover:gap-2.5 dark:text-accent">
                    {t(ui.discuss, L)}<ArrowRight size={16} />
                  </a>
                </motion.article>
              )
            })}
          </div>
        </Section>

        {/* ── Projects ────────────────────────────────────────────── */}
        <Section id="projects" lang={L} eyebrow={L === 'bn' ? 'বাস্তব কাজ' : 'Real Work'}
          title={{ en: 'Featured Projects', bn: 'নির্বাচিত প্রজেক্ট' }}
          sub={{ en: 'Live systems and platforms in development — proof over promises.', bn: 'লাইভ সিস্টেম ও ডেভেলপমেন্ট চলমান প্ল্যাটফর্ম — প্রতিশ্রুতির বদলে প্রমাণ।' }}>
          <div className="mb-9 flex flex-wrap gap-2.5">
            {cats.map(c => (
              <button key={c} onClick={() => setFilter(c)}
                className={`rounded-full px-5 py-2.5 text-sm font-bold transition duration-300 ${filter === c
                  ? 'bg-primary text-white shadow-premium dark:bg-accent dark:text-deep'
                  : 'border border-line bg-white text-slate-600 hover:border-accent hover:text-primary dark:border-white/10 dark:bg-nightcard dark:text-slate-300 dark:hover:text-white'}`}>
                {c === 'all' ? (L === 'bn' ? 'সব প্রজেক্ট' : 'All Projects') : c}
              </button>
            ))}
          </div>
          {hasCoworkerProjects && (
            <div className="mb-9 -mt-4 flex flex-wrap items-center gap-2.5">
              {[['all', L === 'bn' ? 'সবার কাজ' : 'All Work'],
                ['mine', L === 'bn' ? 'বেলালের প্রজেক্ট' : "Belal's Projects"],
                ['coworker', L === 'bn' ? 'সহযোগীদের প্রজেক্ট' : 'Coworker Projects']].map(([key, label]) => (
                <button key={key} onClick={() => setOwner(key)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold transition duration-300 ${owner === key
                    ? 'bg-secondary text-white shadow-premium'
                    : 'border border-line bg-white text-slate-600 hover:border-accent hover:text-primary dark:border-white/10 dark:bg-nightcard dark:text-slate-300 dark:hover:text-white'}`}>
                  {key === 'coworker' && <Users size={14} />}{label}</button>))}
            </div>
          )}
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {shown.map((p, i) => (
              <motion.article key={p.slug} {...fade((i % 3) * .08)}
                className="card card-hover group flex flex-col overflow-hidden !p-0">
                <div className={`relative h-44 overflow-hidden bg-gradient-to-br ${projectArt[i % projectArt.length]}`}>
                  <div className="hero-grid absolute inset-0" />
                  <div className="absolute -right-8 -top-8 h-36 w-36 rounded-full bg-white/10 blur-2xl transition duration-500 group-hover:scale-150" />
                  <div className="relative flex h-full flex-col justify-between p-6">
                    <div className="flex items-center justify-between">
                      <span className="glass rounded-full px-3.5 py-1.5 text-xs font-extrabold text-white">{t(p.category, L)}</span>
                      {p.coworker && <span className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold text-cyan-200">
                        <Users size={12} />{L === 'bn' ? 'সহযোগীর প্রজেক্ট' : 'Coworker Project'}</span>}
                      {p.live && (
                        <span className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold text-emerald-300">
                          <span className="animate-pulseDot h-1.5 w-1.5 rounded-full bg-emerald-400" />LIVE
                        </span>
                      )}
                    </div>
                    <p className="font-display text-5xl font-extrabold text-white/15">{String(i + 1).padStart(2, '0')}</p>
                  </div>
                </div>
                <div className="flex flex-1 flex-col p-7">
                  <h3 className="font-display text-lg font-bold leading-snug text-primary dark:text-white">{t(p.title, L)}</h3>
                  <p className="mt-2.5 flex-1 text-sm leading-relaxed text-muted dark:text-slate-400">{t(p.desc, L)}</p>
                  {p.coworker && (
                    <button onClick={() => setProfile(p.coworker)}
                      className="mt-5 flex w-full items-center gap-3 rounded-2xl border border-accent/25 bg-accent/[.06] p-3 text-left transition hover:border-accent/60 hover:bg-accent/10 dark:border-accent/20">
                      <CoworkerAvatar coworker={p.coworker} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-bold text-primary dark:text-white">{p.coworker.name}</span>
                        <span className="block truncate text-sm text-muted dark:text-slate-400">
                          {t(p.coworkerRole, L) || t(p.coworker.role, L) || t(p.coworker.specialty, L)}</span>
                      </span>
                      <span className="shrink-0 text-xs font-extrabold text-secondary dark:text-accent">
                        {L === 'bn' ? 'প্রোফাইল' : 'Profile'}<ArrowUpRight size={14} className="inline" /></span>
                    </button>
                  )}
                  <div className="mt-5 flex flex-wrap gap-1.5">
                    {p.tech.map(x => <span key={x} className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600 dark:bg-nightelev dark:text-slate-300">{x}</span>)}
                  </div>
                  {p.live
                    ? <a href={p.live} target="_blank" rel="noreferrer"
                        className="btn mt-6 w-fit bg-primary text-white shadow-premium hover:bg-secondary dark:bg-accent dark:text-deep">
                        {t(ui.liveDemo, L)}<ExternalLink size={15} />
                      </a>
                    : <p className="mt-6 inline-flex w-fit items-center gap-2 rounded-full bg-amber-50 px-4 py-2 text-sm font-bold text-amber-700 dark:bg-amber-400/10 dark:text-amber-300">
                        {t(ui.comingSoon, L)}
                      </p>}
                </div>
              </motion.article>
            ))}
          </div>
        </Section>

        {coworkers.length > 0 && (
          <Section id="team" lang={L} tint eyebrow={L === 'bn' ? 'একসাথে কাজ' : 'Working Together'}
            title={{ en: 'Meet the Coworkers', bn: 'সহযোগী টিমের সঙ্গে পরিচিত হোন' }}
            sub={{ en: 'Trusted collaborators whose projects are showcased here — open a profile to see their work.',
                   bn: 'বিশ্বস্ত সহযোগীরা, যাদের প্রজেক্ট এখানে প্রদর্শিত হচ্ছে — প্রোফাইল খুলে তাদের কাজ দেখুন।' }}>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {coworkers.map((c, i) => (
                <motion.button key={c.slug || c.id} {...fade((i % 3) * .08)} onClick={() => setProfile(c)}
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
        {profile && <CoworkerProfileModal coworker={profile} projects={projects} lang={L} onClose={() => setProfile(null)} />}

        {/* ── Demos ───────────────────────────────────────────────── */}
        <Section id="demos" lang={L} tint eyebrow={L === 'bn' ? 'দেখে সিদ্ধান্ত নিন' : 'See Before You Decide'}
          title={{ en: 'Demo Websites', bn: 'ডেমো ওয়েবসাইট' }}
          sub={{ en: 'Only verified live demos are linked. Other categories are available to discuss.', bn: 'শুধু যাচাই করা লাইভ ডেমোর লিংক দেওয়া আছে। বাকি ক্যাটাগরি নিয়ে আলোচনা করা যাবে।' }}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {demos.map((d, i) => (
              <motion.div key={i} {...fade((i % 3) * .05)}
                className={`group flex items-center justify-between gap-4 rounded-3xl border p-5 transition duration-300 hover:-translate-y-1 ${d.live
                  ? 'border-accent/30 bg-white shadow-premium hover:shadow-lift dark:border-accent/25 dark:bg-nightcard'
                  : 'border-line bg-white/60 dark:border-white/10 dark:bg-nightcard/60'}`}>
                <div className="flex items-center gap-4">
                  <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl font-display text-sm font-extrabold ${d.live
                    ? 'bg-gradient-to-br from-secondary to-accent text-white'
                    : 'bg-slate-100 text-slate-400 dark:bg-nightelev'}`}>
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <div>
                    <h3 className="font-display text-[15px] font-bold leading-snug text-primary dark:text-white">{t(d.title, L)}</h3>
                    {d.live
                      ? <span className="mt-1 inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                          <span className="animate-pulseDot h-1.5 w-1.5 rounded-full bg-emerald-500" />{L === 'bn' ? 'লাইভ আছে' : 'Live now'}
                        </span>
                      : <span className="mt-1 block text-xs font-semibold text-muted">{t(ui.comingSoon, L)}</span>}
                  </div>
                </div>
                {d.live && (
                  <a href={d.live} target="_blank" rel="noreferrer" aria-label={t(d.title, L)}
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line text-primary transition group-hover:border-accent group-hover:bg-accent group-hover:text-white dark:border-white/15 dark:text-white">
                    <ArrowUpRight size={18} />
                  </a>
                )}
              </motion.div>
            ))}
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

        {/* ── Testimonials + Blog (honest empty states) ───────────── */}
        <section className="py-20 sm:py-24">
          <div className="mx-auto grid max-w-7xl gap-6 px-5 sm:px-8 lg:grid-cols-2">
            <motion.div {...fade()} id="testimonials" className="card card-hover relative overflow-hidden !p-8 sm:!p-10">
              <Quote className="text-accent" size={34} />
              <h2 className="mt-5 font-display text-2xl font-extrabold text-primary dark:text-white">
                {L === 'bn' ? 'ক্লায়েন্ট মতামত' : 'Client Reviews'}
              </h2>
              {testimonials.length === 0
                ? <p className="mt-3 leading-relaxed text-muted dark:text-slate-400">
                    {L === 'bn' ? 'যাচাই করা ক্লায়েন্ট মতামত শীঘ্রই এখানে প্রকাশ করা হবে।' : 'Verified client reviews will be published here soon.'}
                  </p>
                : testimonials.map((x, i) => <blockquote key={i} className="mt-3 leading-relaxed">{t(x.content, L)}</blockquote>)}
            </motion.div>
            <motion.div {...fade(.1)} id="blog" className="card card-hover relative overflow-hidden !p-8 sm:!p-10">
              <BookOpen className="text-accent" size={34} />
              <h2 className="mt-5 font-display text-2xl font-extrabold text-primary dark:text-white">
                {L === 'bn' ? 'ব্লগ ও জ্ঞান শেয়ারিং' : 'Blog & Knowledge Sharing'}
              </h2>
              {blogPosts.length === 0
                ? <p className="mt-3 leading-relaxed text-muted dark:text-slate-400">
                    {L === 'bn' ? 'প্রথম ব্লগ পোস্ট শীঘ্রই আসছে।' : 'The first blog post is coming soon.'}
                  </p>
                : blogPosts.map(p => <article key={p.slug} className="mt-3 font-semibold">{t(p.title, L)}</article>)}
            </motion.div>
          </div>
        </section>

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
                        {L === 'bn' ? 'ধন্যবাদ! আপনার বার্তা পৌঁছেছে। দ্রুত উত্তর দেব ইনশাআল্লাহ।' : 'Thank you! Your message was received. I will reply soon.'}
                      </p>
                    </div>
                  : <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
                      <input required className="input" placeholder={L === 'bn' ? 'আপনার নাম *' : 'Full name *'} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
                      <input required type="email" className="input" placeholder="Email *" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
                      <input className="input" placeholder={L === 'bn' ? 'ফোন / WhatsApp' : 'Phone / WhatsApp'} value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} />
                      <input className="input" placeholder={L === 'bn' ? 'কোম্পানি / ব্যবসার নাম' : 'Company / business'} value={form.company} onChange={e => setForm({ ...form, company: e.target.value })} />
                      <select className="input" value={form.service} onChange={e => setForm({ ...form, service: e.target.value })}>
                        <option value="">{L === 'bn' ? 'কোন সেবা প্রয়োজন?' : 'Service interested in'}</option>
                        {services.map(s => <option key={s.id} value={s.title.en}>{t(s.title, L)}</option>)}
                      </select>
                      <input className="input" placeholder={L === 'bn' ? 'বাজেট (ঐচ্ছিক)' : 'Budget (optional)'} value={form.budget} onChange={e => setForm({ ...form, budget: e.target.value })} />
                      <textarea required rows={5} className="input resize-none sm:col-span-2" placeholder={L === 'bn' ? 'আপনার প্রজেক্ট সম্পর্কে লিখুন *' : 'Tell me about your project *'} value={form.message} onChange={e => setForm({ ...form, message: e.target.value })} />
                      <button className="btn w-fit bg-gradient-to-r from-secondary to-accent !px-8 text-white shadow-glow hover:brightness-110">
                        {L === 'bn' ? 'বার্তা পাঠান' : 'Send message'}<Send size={16} />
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
  )
}
