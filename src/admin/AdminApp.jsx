import { useEffect, useMemo, useState } from 'react'
import {
  LayoutDashboard, FolderKanban, Wrench, Sparkles, Newspaper, Quote, MonitorSmartphone,
  Images, Inbox, Settings, BarChart3, LogOut, Plus, Pencil, Trash2, X, Search,
  Moon, Sun, ExternalLink, AlertTriangle, CheckCircle2, Users, UserRoundPlus,
} from 'lucide-react'
import { apiFetch, hasApi, getToken, getUser, setSession, clearSession, localList, localSave, localId } from '../lib/api.js'
import { projects as seedProjects, services as seedServices, demos as seedDemos, skills as seedSkills, site } from '../data/content.js'

// Field types: text | textarea | bi (bilingual en/bn) | biArea | check | number | select | csv
const bi = (name, label) => ({ name, label, type: 'bi' })
const biArea = (name, label) => ({ name, label, type: 'biArea' })
const txt = (name, label) => ({ name, label, type: 'text' })
const chk = (name, label) => ({ name, label, type: 'check' })
const num = (name, label) => ({ name, label, type: 'number' })

const ENTITIES = [
  { key: 'projects', label: 'Projects', icon: FolderKanban, titleOf: (x) => x.title?.en || x.slug || '(untitled)',
    seed: () => seedProjects.map((p, i) => ({ _id: localId() + i, slug: p.slug, title: p.title, desc: p.desc, category: p.category, tech: p.tech, liveUrl: p.live || '', featured: !!p.featured, published: true, order: i })),
    fields: [txt('slug', 'Slug (unique)'), bi('title', 'Title'), biArea('desc', 'Description'), bi('category', 'Category'),
      { name: 'coworker', label: 'Project by (coworker)', type: 'coworkerSelect' },
      bi('coworkerRole', 'Coworker contribution (e.g. UI Design)'),
      { name: 'tech', label: 'Tech stack (comma separated)', type: 'csv' }, txt('liveUrl', 'Live URL'), txt('githubUrl', 'GitHub URL'),
      txt('thumbnail', 'Thumbnail URL'), chk('featured', 'Featured'), chk('published', 'Published'), num('order', 'Display order')] },
  { key: 'coworkers', label: 'Coworkers', icon: Users, titleOf: (x) => x.name || '(unnamed coworker)', seed: () => [],
    fields: [txt('name', 'Full name'), txt('slug', 'Profile slug (auto from name if empty)'),
      bi('role', 'Role / title'), bi('specialty', 'Specialty'), biArea('bio', 'Bio'),
      txt('avatarUrl', 'Photo URL'), txt('coverUrl', 'Cover image URL'), txt('location', 'Location'),
      { name: 'skills', label: 'Skills (comma separated)', type: 'csv' },
      txt('githubUrl', 'GitHub URL'), txt('linkedinUrl', 'LinkedIn URL'),
      txt('facebookUrl', 'Facebook URL'), txt('websiteUrl', 'Website / portfolio URL'),
      chk('published', 'Published on showcase'), num('order', 'Display order')] },
  { key: 'services', label: 'Services', icon: Wrench, titleOf: (x) => x.title?.en || '(untitled)',
    seed: () => seedServices.map((s, i) => ({ _id: localId() + i, title: s.title, desc: s.desc, published: true, order: i })),
    fields: [bi('title', 'Title'), biArea('desc', 'Description'), { name: 'tech', label: 'Tech (comma separated)', type: 'csv' }, chk('published', 'Published'), num('order', 'Display order')] },
  { key: 'skills', label: 'Skills', icon: Sparkles, titleOf: (x) => x.name || '(untitled)',
    seed: () => seedSkills.flatMap((g, gi) => g.items.map((name, i) => ({ _id: localId() + gi + '-' + i, name, group: g.group, order: gi * 100 + i, featured: false }))),
    fields: [txt('name', 'Skill name'), bi('group', 'Group'), txt('icon', 'Icon name / URL'), txt('proficiency', 'Proficiency (e.g. Advanced)'), chk('featured', 'Featured'), num('order', 'Display order')] },
  { key: 'blogs', label: 'Blog', icon: Newspaper, titleOf: (x) => x.title?.en || x.slug || '(untitled)', seed: () => [],
    fields: [txt('slug', 'Slug (unique)'), bi('title', 'Title'), biArea('body', 'Body'), txt('category', 'Category'),
      { name: 'tags', label: 'Tags (comma separated)', type: 'csv' }, txt('cover', 'Cover image URL'),
      { name: 'status', label: 'Status', type: 'select', options: ['draft', 'published', 'scheduled'] }] },
  { key: 'testimonials', label: 'Testimonials', icon: Quote, titleOf: (x) => x.clientName || '(unnamed)', seed: () => [],
    fields: [txt('clientName', 'Client name'), txt('designation', 'Designation'), txt('company', 'Company'), txt('photo', 'Photo URL'),
      biArea('content', 'Review'), num('rating', 'Rating (1-5)'), chk('approved', 'Approved'), chk('published', 'Published'), num('order', 'Display order')] },
  { key: 'demos', label: 'Demos', icon: MonitorSmartphone, titleOf: (x) => x.title?.en || '(untitled)',
    seed: () => seedDemos.map((d, i) => ({ _id: localId() + i, title: d.title, liveUrl: d.live || '', published: !!d.live, order: i })),
    fields: [bi('title', 'Title'), biArea('desc', 'Description'), txt('category', 'Category'), txt('liveUrl', 'Verified live URL (leave empty if none)'),
      txt('thumbnail', 'Thumbnail URL'), chk('published', 'Published'), num('order', 'Display order')] },
  { key: 'gallery', label: 'Gallery', icon: Images, titleOf: (x) => x.title?.en || x.url || '(image)', seed: () => [],
    fields: [txt('url', 'Image URL'), bi('title', 'Title'), bi('alt', 'Alt text'), txt('category', 'Category'), num('order', 'Display order')] },
  { key: 'settings', label: 'Settings', icon: Settings, titleOf: (x) => x.key || '(setting)',
    seed: () => [
      { _id: localId() + 'a', key: 'whatsapp', value: site.whatsapp },
      { _id: localId() + 'b', key: 'email', value: site.email },
      { _id: localId() + 'c', key: 'slogan', value: 'Your Vision, Our Expertise.' },
      { _id: localId() + 'd', key: 'maintenanceMode', value: false },
    ],
    fields: [txt('key', 'Key (unique)'), { name: 'value', label: 'Value (text, or true/false)', type: 'text' }] },
]

const emptyFor = (entity) => Object.fromEntries(entity.fields.map((f) => [f.name,
  f.type === 'bi' || f.type === 'biArea' ? { en: '', bn: '' } : f.type === 'check' ? false : f.type === 'csv' ? [] : f.type === 'select' ? f.options[0] : '']))

function Field({ f, value, onChange, coworkers = [] }) {
  const cls = 'input !py-2.5'
  if (f.type === 'bi' || f.type === 'biArea') {
    const v = value || { en: '', bn: '' }
    const Tag = f.type === 'biArea' ? 'textarea' : 'input'
    return <div className="grid gap-2 sm:grid-cols-2">
      <label className="text-sm">{f.label} (English)<Tag rows={3} className={cls} value={v.en || ''} onChange={(e) => onChange({ ...v, en: e.target.value })} /></label>
      <label className="text-sm">{f.label} (বাংলা)<Tag rows={3} className={cls} value={v.bn || ''} onChange={(e) => onChange({ ...v, bn: e.target.value })} /></label>
    </div>
  }
  if (f.type === 'coworkerSelect') {
    const selectedId = value && typeof value === 'object' ? (value._id || value.id || '') : (value || '')
    const selected = coworkers.find((c) => String(c._id || c.id) === String(selectedId))
    return <div className="rounded-2xl border border-line p-4 dark:border-[#263449]">
      <label className="text-sm font-semibold">{f.label}
        <select className={cls} value={selectedId} onChange={(e) => onChange(e.target.value || null)}>
          <option value="">Belal Hossain — my own project</option>
          {coworkers.map((c) => <option key={c._id || c.id} value={c._id || c.id}>
            {c.name}{c.role?.en ? ` — ${c.role.en}` : ''}{c.published === false ? ' (draft profile)' : ''}</option>)}
        </select></label>
      {selected
        ? <div className="mt-3 flex items-center gap-3">
            {selected.avatarUrl
              ? <img src={selected.avatarUrl} alt="" className="h-11 w-11 rounded-full object-cover" />
              : <span className="grid h-11 w-11 place-items-center rounded-full bg-primary font-bold text-white dark:bg-accent dark:text-primary">{(selected.name || '?').slice(0, 1)}</span>}
            <div className="text-sm"><p className="font-bold text-primary dark:text-white">{selected.name}</p>
              <p className="text-muted">{selected.role?.en || selected.specialty?.en || 'Coworker'} · profile will show on the public showcase</p></div>
          </div>
        : <p className="mt-2 text-sm text-muted">Select a coworker to publish this as their project — their profile card will appear with it on the showcase.</p>}
      {coworkers.length === 0 && <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-secondary">
        <UserRoundPlus size={15} />No coworker yet — add one first from the “Coworkers” menu, then come back and select them here.</p>}
    </div>
  }
  if (f.type === 'check') return <label className="flex items-center gap-2 text-sm font-medium">
    <input type="checkbox" className="h-4 w-4 accent-teal-600" checked={!!value} onChange={(e) => onChange(e.target.checked)} />{f.label}</label>
  if (f.type === 'select') return <label className="text-sm">{f.label}
    <select className={cls} value={value || f.options[0]} onChange={(e) => onChange(e.target.value)}>{f.options.map((o) => <option key={o}>{o}</option>)}</select></label>
  if (f.type === 'csv') return <label className="text-sm">{f.label}
    <input className={cls} value={(value || []).join(', ')} onChange={(e) => onChange(e.target.value.split(',').map((s) => s.trim()).filter(Boolean))} /></label>
  if (f.type === 'number') return <label className="text-sm">{f.label}
    <input type="number" className={cls} value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} /></label>
  return <label className="text-sm">{f.label}<input className={cls} value={value ?? ''} onChange={(e) => onChange(e.target.value)} /></label>
}

function CrudPage({ entity, notify }) {
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null) // null | {} new | item
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [coworkers, setCoworkers] = useState([])
  const needsCoworkers = entity.fields.some((f) => f.type === 'coworkerSelect')
  useEffect(() => { if (!needsCoworkers) return; (async () => {
    try {
      if (hasApi) setCoworkers(await apiFetch('/api/v1/admin/coworkers', { auth: true }))
      else setCoworkers(localList('coworkers', []))
    } catch { setCoworkers([]) }
  })() }, [entity.key]) // eslint-disable-line

  async function load() {
    setError('')
    try {
      if (hasApi) setItems(await apiFetch(`/api/v1/admin/${entity.key}`, { auth: true }))
      else setItems(localList(entity.key, entity.seed()))
    } catch (e) { setError(e.message); setItems([]) }
  }
  useEffect(() => { load() }, [entity.key]) // eslint-disable-line

  const shown = useMemo(() => (items || []).filter((x) =>
    JSON.stringify(x).toLowerCase().includes(query.toLowerCase())), [items, query])

  async function save(e) {
    e.preventDefault(); setBusy(true)
    try {
      const payload = { ...editing }
      if (entity.key === 'settings' && typeof payload.value === 'string') {
        if (payload.value === 'true') payload.value = true
        else if (payload.value === 'false') payload.value = false
      }
      if (hasApi) {
        if (editing._id) await apiFetch(`/api/v1/admin/${entity.key}/${editing._id}`, { method: 'PATCH', body: payload, auth: true })
        else await apiFetch(`/api/v1/admin/${entity.key}`, { method: 'POST', body: payload, auth: true })
        await load()
      } else {
        const next = editing._id ? items.map((x) => (x._id === editing._id ? payload : x)) : [{ ...payload, _id: localId() }, ...items]
        localSave(entity.key, next); setItems(next)
      }
      setEditing(null); notify(`${entity.label}: saved`)
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  async function remove(item) {
    if (!confirm(`Delete “${entity.titleOf(item)}”?`)) return
    try {
      if (hasApi) { await apiFetch(`/api/v1/admin/${entity.key}/${item._id}`, { method: 'DELETE', auth: true }); await load() }
      else { const next = items.filter((x) => x._id !== item._id); localSave(entity.key, next); setItems(next) }
      notify(`${entity.label}: deleted`)
    } catch (err) { setError(err.message) }
  }

  return <div>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-extrabold text-primary dark:text-white">{entity.label}</h1>
      <button onClick={() => setEditing(emptyFor(entity))} className="btn bg-primary !py-2 text-white dark:bg-accent dark:text-primary"><Plus size={16} />New</button>
    </div>
    <label className="relative mt-4 block max-w-sm">
      <Search size={16} className="absolute left-3 top-3.5 text-muted" />
      <input className="input !py-2.5 !pl-9" placeholder="Search…" value={query} onChange={(e) => setQuery(e.target.value)} />
    </label>
    {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}
    {items === null ? <p className="mt-8 text-muted">Loading…</p>
      : shown.length === 0 ? <p className="card mt-6 text-muted dark:text-slate-400">No records yet. Use “New” to add the first one.</p>
      : <div className="card mt-6 !p-0 overflow-x-auto"><table className="w-full text-left text-sm">
          <thead><tr className="border-b border-line dark:border-[#263449]"><th className="p-4">Title</th><th className="p-4">Status</th><th className="p-4 text-right">Actions</th></tr></thead>
          <tbody>{shown.map((x) => <tr key={x._id} className="border-b border-line/60 last:border-0 dark:border-[#263449]/60">
            <td className="p-4 font-medium">{entity.titleOf(x)}{x.liveUrl && <a href={x.liveUrl} target="_blank" rel="noreferrer" className="ml-2 inline-flex text-secondary"><ExternalLink size={14} /></a>}
              {entity.key === 'projects' && (x.coworker
                ? <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-700 dark:bg-teal-400/10 dark:text-teal-300"><Users size={12} />{typeof x.coworker === 'object' ? x.coworker.name : 'Coworker project'}</span>
                : <span className="ml-2 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-500 dark:bg-nightelev dark:text-slate-400">My project</span>)}
              {entity.key === 'coworkers' && x.projectCount !== undefined &&
                <span className="ml-2 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-500 dark:bg-nightelev dark:text-slate-400">{x.projectCount} project{x.projectCount === 1 ? '' : 's'}</span>}
            </td>
            <td className="p-4 text-muted">{x.status || (x.published === undefined ? '—' : x.published ? 'Published' : 'Draft')}{x.featured ? ' · Featured' : ''}</td>
            <td className="p-4"><div className="flex justify-end gap-2">
              <button aria-label="Edit" onClick={() => setEditing(JSON.parse(JSON.stringify(x)))} className="rounded-lg border border-line p-2 dark:border-[#263449]"><Pencil size={15} /></button>
              <button aria-label="Delete" onClick={() => remove(x)} className="rounded-lg border border-line p-2 text-red-600 dark:border-[#263449]"><Trash2 size={15} /></button>
            </div></td></tr>)}</tbody></table></div>}

    {editing && <div className="fixed inset-0 z-[60] overflow-y-auto bg-black/50 p-4" role="dialog" aria-modal="true">
      <form onSubmit={save} className="mx-auto my-8 max-w-2xl rounded-2xl bg-white p-6 shadow-xl dark:bg-nightcard">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-primary dark:text-white">{editing._id ? 'Edit' : 'New'} — {entity.label}</h2>
          <button type="button" aria-label="Close" onClick={() => setEditing(null)}><X /></button>
        </div>
        <div className="mt-5 grid gap-4">
          {entity.fields.map((f) => <Field key={f.name} f={f} value={editing[f.name]} coworkers={coworkers} onChange={(v) => setEditing({ ...editing, [f.name]: v })} />)}
        </div>
        <div className="mt-6 flex gap-3">
          <button disabled={busy} className="btn bg-primary text-white disabled:opacity-60 dark:bg-accent dark:text-primary">{busy ? 'Saving…' : 'Save'}</button>
          <button type="button" onClick={() => setEditing(null)} className="btn border border-line dark:border-[#263449]">Cancel</button>
        </div>
      </form></div>}
  </div>
}

function ContactsPage({ notify }) {
  const [items, setItems] = useState(null); const [error, setError] = useState('')
  async function load() {
    try {
      if (hasApi) setItems(await apiFetch('/api/v1/admin/contacts', { auth: true }))
      else {
        const inquiries = JSON.parse(localStorage.getItem('inquiries') || '[]')
        setItems(localList('contacts', inquiries.map((q, i) => ({ _id: localId() + i, ...q, status: 'new', priority: 'normal', reference: 'LOCAL-' + (i + 1) }))))
      }
    } catch (e) { setError(e.message); setItems([]) }
  }
  useEffect(() => { load() }, []) // eslint-disable-line
  async function update(item, patch) {
    try {
      if (hasApi) await apiFetch(`/api/v1/admin/contacts/${item._id}`, { method: 'PATCH', body: patch, auth: true })
      const next = items.map((x) => (x._id === item._id ? { ...x, ...patch } : x))
      if (!hasApi) localSave('contacts', next)
      setItems(next); notify('Contact updated')
    } catch (e) { setError(e.message) }
  }
  return <div>
    <h1 className="text-2xl font-extrabold text-primary dark:text-white">Contact Inbox</h1>
    {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {items === null ? <p className="mt-8 text-muted">Loading…</p>
      : items.length === 0 ? <p className="card mt-6 text-muted">No inquiries yet.</p>
      : <div className="mt-6 grid gap-4">{items.map((x) => <article key={x._id} className="card">
          <div className="flex flex-wrap justify-between gap-2">
            <p className="font-bold text-primary dark:text-white">{x.name} <span className="text-sm font-normal text-muted">{x.email}{x.phone ? ` · ${x.phone}` : ''}</span></p>
            <span className="rounded-full bg-accent/15 px-3 py-1 text-xs font-bold">{x.reference || ''} · {x.status}</span>
          </div>
          <p className="mt-1 text-sm text-muted">{[x.company, x.service, x.budget].filter(Boolean).join(' · ')}</p>
          <p className="mt-3 whitespace-pre-wrap text-sm">{x.message}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {['new', 'in_progress', 'replied', 'closed'].map((s) =>
              <button key={s} onClick={() => update(x, { status: s })} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${x.status === s ? 'bg-primary text-white dark:bg-accent dark:text-primary' : 'border border-line dark:border-[#263449]'}`}>{s.replace('_', ' ')}</button>)}
            <a className="rounded-full border border-line px-3 py-1.5 text-sm font-semibold dark:border-[#263449]" href={`mailto:${x.email}`}>Reply by email</a>
          </div>
        </article>)}</div>}
  </div>
}

function Overview({ go }) {
  const [data, setData] = useState(null); const [error, setError] = useState('')
  useEffect(() => { (async () => {
    try {
      if (hasApi) setData(await apiFetch('/api/v1/admin/analytics', { auth: true }))
      else {
        const count = (k, seed) => localList(k, seed ? seed() : []).length
        const contacts = localList('contacts', JSON.parse(localStorage.getItem('inquiries') || '[]'))
        setData({ events: 0, pageViews: 0, messages: contacts.length, unread: contacts.filter((c) => !c.status || c.status === 'new').length,
          projects: count('projects', ENTITIES[0].seed), blogs: count('blogs'), testimonials: count('testimonials'), demos: count('demos', ENTITIES[6].seed), coworkers: count('coworkers'), coworkerProjects: localList('projects', []).filter((x) => x.coworker).length, recent: [], topPaths: [] })
      }
    } catch (e) { setError(e.message) }
  })() }, [])
  const cards = data ? [
    ['Page views', data.pageViews ?? data.events ?? 0], ['Analytics events', data.events ?? 0],
    ['Contact messages', data.messages ?? 0], ['Unread messages', data.unread ?? 0],
    ['Projects', data.projects ?? '—'], ['Coworker projects', data.coworkerProjects ?? '—'],
    ['Coworkers', data.coworkers ?? '—'], ['Blog posts', data.blogs ?? '—'],
    ['Testimonials', data.testimonials ?? '—'], ['Demos', data.demos ?? '—'],
  ] : []
  return <div>
    <h1 className="text-2xl font-extrabold text-primary dark:text-white">Dashboard</h1>
    <p className="mt-1 text-sm text-muted">Real recorded numbers only — a new installation honestly shows zeros.</p>
    {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {!data && !error ? <p className="mt-8 text-muted">Loading…</p> : <>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(([label, v]) => <div key={label} className="card"><p className="text-3xl font-extrabold text-primary dark:text-white">{v}</p><p className="mt-1 text-sm text-muted">{label}</p></div>)}
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="card"><h2 className="font-bold text-primary dark:text-white">Top pages</h2>
          {data?.topPaths?.length ? <ul className="mt-3 space-y-2 text-sm">{data.topPaths.map((p) => <li key={p._id} className="flex justify-between"><span>{p._id || '/'}</span><b>{p.count}</b></li>)}</ul>
            : <p className="mt-3 text-sm text-muted">No page views recorded yet.</p>}</div>
        <div className="card"><h2 className="font-bold text-primary dark:text-white">Recent activity</h2>
          {data?.recent?.length ? <ul className="mt-3 space-y-2 text-sm">{data.recent.map((e) => <li key={e._id}>{e.type} · {e.path} · {new Date(e.createdAt).toLocaleString()}</li>)}</ul>
            : <p className="mt-3 text-sm text-muted">No activity recorded yet.</p>}
          <button onClick={() => go('contacts')} className="btn mt-4 bg-primary !py-2 text-white dark:bg-accent dark:text-primary"><Inbox size={16} />Open inbox</button></div>
      </div></>}
  </div>
}

export default function AdminApp() {
  const [user, setUser] = useState(() => (getToken() ? getUser() : null))
  const [page, setPage] = useState(() => location.hash.replace('#', '') || 'overview')
  const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark')
  const [toast, setToast] = useState('')
  const [login, setLogin] = useState({ email: '', password: '' })
  const [loginError, setLoginError] = useState(''); const [busy, setBusy] = useState(false)

  useEffect(() => { document.title = 'Admin — BelalWebCreation' }, [])
  useEffect(() => { localStorage.setItem('theme', dark ? 'dark' : 'light'); document.documentElement.classList.toggle('dark', dark) }, [dark])
  const go = (p) => { setPage(p); location.hash = p }
  const notify = (msg) => { setToast(msg); setTimeout(() => setToast(''), 3000) }

  async function doLogin(e) {
    e.preventDefault(); setBusy(true); setLoginError('')
    try {
      if (hasApi) {
        const data = await apiFetch('/api/v1/auth/login', { method: 'POST', body: login })
        setSession(data.accessToken, data.user); setUser(data.user)
      } else {
        if (!login.email.includes('@') || login.password.length < 4) throw new Error('Enter an email and a password of at least 4 characters (local preview).')
        const u = { name: 'Belal Hossain', email: login.email, role: 'Local preview' }
        setSession('local-preview', u); setUser(u)
      }
    } catch (err) { setLoginError(err.message) } finally { setBusy(false) }
  }
  async function logout() {
    if (hasApi) await apiFetch('/api/v1/auth/logout', { method: 'POST' }).catch(() => {})
    clearSession(); setUser(null)
  }

  if (!user) return <div className="grid min-h-screen place-items-center bg-[#F5F7FB] px-5 dark:bg-night">
    <form onSubmit={doLogin} className="card w-full max-w-md">
      <p className="text-lg font-extrabold text-primary dark:text-white">Belal<span className="text-accent">WebCreation</span> Admin</p>
      <h1 className="mt-4 text-2xl font-extrabold text-primary dark:text-white">Login</h1>
      {!hasApi && <p className="mt-3 flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
        <AlertTriangle size={18} className="shrink-0" />Backend not configured (VITE_API_URL empty): local preview mode. Changes are saved in this browser only — set VITE_API_URL and run the backend for real login and data.</p>}
      {loginError && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{loginError}</p>}
      <div className="mt-5 grid gap-4">
        <input required type="email" className="input" placeholder="Admin email" value={login.email} onChange={(e) => setLogin({ ...login, email: e.target.value })} />
        <input required type="password" className="input" placeholder="Password" value={login.password} onChange={(e) => setLogin({ ...login, password: e.target.value })} />
        <button disabled={busy} className="btn justify-center bg-primary text-white disabled:opacity-60 dark:bg-accent dark:text-primary">{busy ? 'Logging in…' : 'Login'}</button>
        <a href="/" className="text-center text-sm font-semibold text-secondary">← Back to website</a>
      </div>
    </form></div>

  const nav = [{ key: 'overview', label: 'Overview', icon: LayoutDashboard }, ...ENTITIES.slice(0, 8),
    { key: 'contacts', label: 'Contacts', icon: Inbox }, ENTITIES[8], { key: 'analytics', label: 'Analytics', icon: BarChart3 }]
  const entity = ENTITIES.find((x) => x.key === page)

  return <div className="min-h-screen bg-[#F5F7FB] text-ink dark:bg-night dark:text-slate-100 lg:grid lg:grid-cols-[260px_1fr]">
    <aside className="border-b border-line bg-white p-4 dark:border-[#263449] dark:bg-nightcard lg:sticky lg:top-0 lg:h-screen lg:border-b-0 lg:border-r">
      <a href="/" className="text-lg font-extrabold text-primary dark:text-white">Belal<span className="text-accent">WebCreation</span></a>
      <p className="mt-1 text-sm text-muted">{user.name} · {user.role || 'Admin'}</p>
      <nav className="mt-5 flex gap-1 overflow-x-auto lg:grid">
        {nav.map((n) => <button key={n.key} onClick={() => go(n.key)}
          className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold ${page === n.key ? 'bg-primary text-white dark:bg-accent dark:text-primary' : 'hover:bg-slate-100 dark:hover:bg-nightelev'}`}>
          <n.icon size={17} />{n.label}</button>)}
      </nav>
      <div className="mt-5 flex gap-2">
        <button onClick={() => setDark(!dark)} className="btn border border-line !px-3 !py-2 dark:border-[#263449]" aria-label="Theme">{dark ? <Sun size={16} /> : <Moon size={16} />}</button>
        <a href="/" className="btn border border-line !px-3 !py-2 dark:border-[#263449]"><ExternalLink size={16} />Site</a>
        <button onClick={logout} className="btn border border-line !px-3 !py-2 text-red-600 dark:border-[#263449]"><LogOut size={16} />Logout</button>
      </div>
    </aside>
    <main className="p-5 md:p-8">
      {!hasApi && <p className="mb-5 flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
        <AlertTriangle size={18} className="shrink-0" />Local preview mode — data is stored in this browser only. Connect the backend (VITE_API_URL) for real, shared data.</p>}
      {page === 'overview' || page === 'analytics' ? <Overview go={go} />
        : page === 'contacts' ? <ContactsPage notify={notify} />
        : entity ? <CrudPage entity={entity} notify={notify} /> : <Overview go={go} />}
    </main>
    {toast && <p className="fixed bottom-5 right-5 z-[70] flex items-center gap-2 rounded-full bg-primary px-4 py-2.5 font-semibold text-white shadow-lg dark:bg-accent dark:text-primary">
      <CheckCircle2 size={17} />{toast}</p>}
  </div>
}
