import { Component, useEffect, useMemo, useState } from 'react'
import {
  LayoutDashboard, FolderKanban, Wrench, Sparkles, Newspaper, Quote, MonitorSmartphone, ClipboardList, Activity, History,
  Images, Inbox, Settings, BarChart3, LogOut, Plus, Pencil, Trash2, X, Search,
  Moon, Sun, ExternalLink, AlertTriangle, CheckCircle2, UsersRound, UserCheck, XCircle, Download,
  Users, UserRoundPlus, Menu,
} from 'lucide-react'
import { apiDownload, apiFetch, hasApi, getToken, getUser, clearSession, localList, localSave, localId, restoreSession } from '../lib/api.js'
import { projects as seedProjects, services as seedServices, demos as seedDemos, skills as seedSkills, site } from '../data/content.js'
import { ActivityPage, ClientProjectsPage, CoworkerTasksPage } from './WorkflowPages.jsx'
import ProjectSitePreview from '../components/ProjectSitePreview.jsx'
import { toLocalInputValue, fromLocalInputValue } from '../lib/datetime.js'
import { useDialogFocus } from '../lib/useDialogFocus.js'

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
      { name: 'tech', label: 'Tech stack (comma separated)', type: 'csv' }, { name: 'liveUrl', label: 'Live project URL', type: 'url' }, { name: 'githubUrl', label: 'GitHub repository URL', type: 'url' },
      chk('featured', 'Featured'), chk('published', 'Published'), chk('hidden', 'Hidden from public site'), num('order', 'Display order'),
      { name: 'coworker', label: 'Project by (coworker)', type: 'coworkerSelect' },
      bi('coworkerRole', 'Coworker contribution (e.g. UI Design)'), txt('thumbnail', 'Thumbnail URL')] },
  { key: 'coworkers', label: 'Coworker profiles', icon: Users, titleOf: (x) => x.name || '(unnamed coworker)', seed: () => [],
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
    fields: [{ ...txt('slug', 'Slug (unique, required)'), required: true, pattern: '[a-z0-9]+(?:-[a-z0-9]+)*', hint: 'Lowercase letters, numbers and hyphens, e.g. my-first-post' }, bi('title', 'Title'), biArea('body', 'Body'), txt('category', 'Category'),
      { name: 'tags', label: 'Tags (comma separated)', type: 'csv' }, txt('cover', 'Cover image URL'),
      { name: 'status', label: 'Status', type: 'select', options: ['draft', 'published', 'scheduled'] },
      { name: 'publishAt', label: 'Publish at (for scheduled)', type: 'datetime' }] },
  { key: 'testimonials', label: 'Testimonials', icon: Quote, titleOf: (x) => x.clientName || '(unnamed)', seed: () => [],
    fields: [txt('clientName', 'Client name'), txt('designation', 'Designation'), txt('company', 'Company'), txt('photo', 'Photo URL'),
      biArea('content', 'Review'), num('rating', 'Rating (1-5)'), chk('approved', 'Approved'), chk('published', 'Published'), num('order', 'Display order')] },
  { key: 'demos', label: 'Demos', icon: MonitorSmartphone, titleOf: (x) => x.title?.en || '(untitled)',
    seed: () => seedDemos.map((d, i) => ({ _id: localId() + i, title: d.title, liveUrl: d.live || '', published: !!d.live, order: i })),
    fields: [bi('title', 'Title'), biArea('desc', 'Description'), txt('category', 'Category'), { name: 'liveUrl', label: 'Verified live URL (leave empty if none)', type: 'url' },
      { name: 'thumbnail', label: 'Thumbnail URL', type: 'url' }, chk('published', 'Published'), num('order', 'Display order')] },
  { key: 'gallery', label: 'Gallery', icon: Images, note: 'Admin only for now — gallery items are not shown on the public site yet.', titleOf: (x) => x.title?.en || x.url || '(image)', seed: () => [],
    fields: [{ name: 'url', label: 'Image URL', type: 'url' }, bi('title', 'Title'), bi('alt', 'Alt text'), txt('category', 'Category'), num('order', 'Display order')] },
  { key: 'settings', label: 'Settings', icon: Settings, titleOf: (x) => x.key || '(setting)',
    seed: () => [
      { _id: localId() + 'a', key: 'whatsapp', value: site.whatsapp },
      { _id: localId() + 'b', key: 'email', value: site.email },
      { _id: localId() + 'c', key: 'slogan', value: 'Your Vision, Our Expertise.' },
      { _id: localId() + 'd', key: 'maintenanceMode', value: false },
    ],
    note: 'whatsapp, email and slogan are shown publicly; maintenanceMode=true shows a maintenance banner.',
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
    return <div className="rounded-2xl border border-line p-4 dark:border-[#2A4034]">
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
  if (f.type === 'datetime') return <label className="text-sm">{f.label}
    <input type="datetime-local" className={cls} value={toLocalInputValue(value)} onChange={(e) => onChange(fromLocalInputValue(e.target.value))} /></label>
  if (f.type === 'url') return <label className="text-sm">{f.label}
    <input type="url" inputMode="url" autoComplete="url" placeholder="https://…" className={cls} value={value ?? ''} onChange={(e) => onChange(e.target.value)} /></label>
  return <label className="text-sm">{f.label}{f.required && <span aria-hidden="true" className="text-red-600"> *</span>}<input className={cls} required={!!f.required} pattern={f.pattern} title={f.hint} aria-required={!!f.required} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />{f.hint && <span className="mt-1 block text-xs text-muted">{f.hint}</span>}</label>
}

function CrudPage({ entity, notify }) {
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null) // null | {} new | item
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  useEffect(() => { const timer = setTimeout(() => setDebouncedQuery(query), 200); return () => clearTimeout(timer) }, [query])
  const [dialogError, setDialogError] = useState('')
  const dialogRef = useDialogFocus(() => setEditing(null), !!editing)
  const [busy, setBusy] = useState(false)
  const [coworkers, setCoworkers] = useState([])
  const needsCoworkers = entity.fields.some((f) => f.type === 'coworkerSelect')
  useEffect(() => { if (!needsCoworkers) return; (async () => {
    try {
      if (hasApi) setCoworkers(await apiFetch('/api/v1/admin/coworkers', { auth: true }))
      else setCoworkers(localList('coworkers', []))
    } catch { setCoworkers([]) }
  })() }, [entity.key])

  async function load() {
    setError('')
    try {
      if (hasApi) setItems(await apiFetch(`/api/v1/admin/${entity.key}`, { auth: true }))
      else setItems(localList(entity.key, entity.seed()))
    } catch (e) { setError(e.message); setItems([]) }
  }
  useEffect(() => { load() }, [entity.key])

  const shown = useMemo(() => (items || []).filter((x) =>
    JSON.stringify(x).toLowerCase().includes(debouncedQuery.toLowerCase())), [items, debouncedQuery])

  async function save(e) {
    e.preventDefault(); setBusy(true); setDialogError('')
    try {
      const payload = { ...editing }
      if (!payload.publishAt) delete payload.publishAt
      if (entity.key === 'settings' && typeof payload.value === 'string') {
        if (payload.value === 'true') payload.value = true
        else if (payload.value === 'false') payload.value = false
      }
      if (entity.key === 'blogs') {
        payload.slug = String(payload.slug || '').trim().toLowerCase()
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(payload.slug)) throw new Error('Blog slug is required — use lowercase letters, numbers and hyphens, for example my-first-post.')
        if (!payload.title?.en?.trim()) throw new Error('Add the English blog title before saving.')
      }
      if (entity.key === 'projects') {
        payload.slug = String(payload.slug || '').trim().toLowerCase()
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(payload.slug)) throw new Error('Use a unique URL-friendly slug, for example client-dashboard.')
        if (!payload.title?.en?.trim()) throw new Error('Add the English project title before saving.')
        for (const field of ['liveUrl', 'githubUrl']) {
          if (!payload[field]) continue
          try {
            const url = new URL(payload[field])
            if (!['http:', 'https:'].includes(url.protocol)) throw new Error()
          } catch { throw new Error(`Enter a valid https:// URL for ${field}.`) }
        }
      }
      if (hasApi) {
        const requestPayload = { ...payload }
        delete requestPayload._id
        delete requestPayload.__v
        delete requestPayload.createdAt
        delete requestPayload.updatedAt
        if (editing._id) await apiFetch(`/api/v1/admin/${entity.key}/${editing._id}`, { method: 'PATCH', body: requestPayload, auth: true })
        else await apiFetch(`/api/v1/admin/${entity.key}`, { method: 'POST', body: requestPayload, auth: true })
        await load()
      } else {
        const next = editing._id ? items.map((x) => (x._id === editing._id ? payload : x)) : [{ ...payload, _id: localId() }, ...items]
        localSave(entity.key, next); setItems(next)
      }
      setEditing(null); notify(`${entity.label}: saved`)
    } catch (err) { setDialogError(err.message); setError(err.message) } finally { setBusy(false) }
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
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-xs font-bold uppercase tracking-[.16em] text-secondary dark:text-accent">Portfolio content</p><h1 className="mt-1 text-3xl font-extrabold tracking-tight text-primary dark:text-white">{entity.label}</h1><p className="mt-1 text-sm text-muted">{entity.note || 'Create, edit, and control what visitors can see.'}</p></div>
      <button onClick={() => { setDialogError(''); setEditing(emptyFor(entity)) }} className="btn bg-primary !py-2.5 text-white dark:bg-accent dark:text-primary"><Plus size={16} />{entity.key === 'projects' ? 'Add project' : `Add ${entity.label.replace(/s$/, '').toLowerCase()}`}</button>
    </div>
    <div className="mt-4 flex flex-wrap items-end gap-3">
      <label className="relative block w-full max-w-sm">
        <Search size={16} className="absolute left-3 top-3.5 text-muted" />
        <input className="input !py-2.5 !pl-9" placeholder="Search…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      {hasApi && <button type="button" onClick={load} className="btn border border-line !py-2.5 dark:border-white/10">Reload list</button>}
    </div>
    {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}
    {items === null ? <p className="mt-8 text-muted">Loading…</p>
      : shown.length === 0 ? <p className="card mt-6 text-muted dark:text-slate-400">No records yet. Use “New” to add the first one.</p>
      : entity.key === 'projects' ? <div className="mt-6 grid gap-3">{shown.map((x) => <article key={x._id} className="card flex flex-wrap items-center gap-4 !p-4 sm:flex-nowrap">
          {x.thumbnail
            ? <img src={x.thumbnail} alt="" loading="lazy" className="h-14 w-20 shrink-0 rounded-xl object-cover" />
            : <span aria-hidden="true" className="grid h-14 w-20 shrink-0 place-items-center rounded-xl bg-slate-100 text-xs font-extrabold text-slate-500 dark:bg-nightelev dark:text-slate-400">{(x.title?.en || x.slug || 'BW').slice(0, 2).toUpperCase()}</span>}
          <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h2 className="truncate font-bold text-primary dark:text-white">{entity.titleOf(x)}</h2><span className={`rounded-full px-2.5 py-1 text-[13px] font-bold ${x.published ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300' : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300'}`}>{x.published ? 'Published' : 'Draft'}</span>{x.featured && <span className="rounded-full bg-teal-50 px-2.5 py-1 text-[13px] font-bold text-teal-700 dark:bg-teal-400/10 dark:text-teal-300">Featured</span>}</div><p className="mt-1 truncate text-sm text-muted">{x.category?.en || x.category?.bn || (typeof x.category === 'string' ? x.category : '') || 'No category'}{x.slug ? ` · /${x.slug}` : ''}</p></div>
          <div className="flex gap-2"><button aria-label={`Edit ${entity.titleOf(x)}`} onClick={() => { setDialogError(''); setEditing(JSON.parse(JSON.stringify(x))) }} className="rounded-lg border border-line p-2.5 dark:border-[#2A4034]"><Pencil size={15} /></button><button aria-label={`Delete ${entity.titleOf(x)}`} onClick={() => remove(x)} className="rounded-lg border border-line p-2.5 text-red-600 dark:border-[#2A4034]"><Trash2 size={15} /></button></div>
        </article>)}</div>
      : <div className="card mt-6 !p-0 overflow-x-auto"><table className="w-full text-left text-sm">
          <thead><tr className="border-b border-line dark:border-[#2A4034]"><th className="p-4">Title</th><th className="p-4">Status</th><th className="p-4 text-right">Actions</th></tr></thead>
          <tbody>{shown.map((x) => <tr key={x._id} className="border-b border-line/60 last:border-0 dark:border-[#2A4034]/60">
            <td className="p-4 font-medium">{entity.titleOf(x)}{x.liveUrl && <a href={x.liveUrl} target="_blank" rel="noreferrer" className="ml-2 inline-flex text-secondary"><ExternalLink size={14} /></a>}
              {entity.key === 'projects' && (x.coworker
                ? <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-700 dark:bg-teal-400/10 dark:text-teal-300"><Users size={12} />{typeof x.coworker === 'object' ? x.coworker.name : 'Coworker project'}</span>
                : <span className="ml-2 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-500 dark:bg-nightelev dark:text-slate-400">My project</span>)}
              {entity.key === 'coworkers' && x.projectCount !== undefined &&
                <span className="ml-2 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-500 dark:bg-nightelev dark:text-slate-400">{x.projectCount} project{x.projectCount === 1 ? '' : 's'}</span>}
              {entity.key === 'coworkers' && (x.user
                ? <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-700 dark:bg-teal-400/10 dark:text-teal-300"><Users size={12} />Account linked{typeof x.user === 'object' && x.user.email ? `: ${x.user.email}` : ''}</span>
                : <span className="ml-2 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-700 dark:bg-amber-400/10 dark:text-amber-300">No account linked</span>)}
            </td>
            <td className="p-4 text-muted">{x.status || (x.published === undefined ? '—' : x.published ? 'Published' : 'Draft')}{x.featured ? ' · Featured' : ''}</td>
            <td className="p-4"><div className="flex justify-end gap-2">
              <button aria-label="Edit" onClick={() => { setDialogError(''); setEditing(JSON.parse(JSON.stringify(x))) }} className="rounded-lg border border-line p-2 dark:border-[#2A4034]"><Pencil size={15} /></button>
              <button aria-label="Delete" onClick={() => remove(x)} className="rounded-lg border border-line p-2 text-red-600 dark:border-[#2A4034]"><Trash2 size={15} /></button>
            </div></td></tr>)}</tbody></table></div>}

    {editing && <div ref={dialogRef} tabIndex={-1} className="fixed inset-0 z-[60] overflow-y-auto bg-black/50 p-4" role="dialog" aria-modal="true" aria-label={`${editing._id ? 'Edit' : 'New'} ${entity.label}`}>
      <form onSubmit={save} className="mx-auto my-8 max-w-2xl rounded-2xl bg-white p-6 shadow-xl dark:bg-nightcard">
        {dialogError && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700 dark:bg-red-950 dark:text-red-300">{dialogError}</p>}
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-primary dark:text-white">{editing._id ? 'Edit' : 'New'} — {entity.label}</h2>
          <button type="button" aria-label="Close" onClick={() => setEditing(null)}><X /></button>
        </div>
        <div className="mt-5 grid gap-4">
          {entity.fields.map((f) => <Field key={f.name} f={f} value={editing[f.name]} coworkers={coworkers} onChange={(v) => setEditing({ ...editing, [f.name]: v })} />)}
        </div>
        {entity.key === 'projects' && <div className="mt-5 grid gap-4 rounded-2xl border border-line bg-slate-50 p-4 sm:grid-cols-[180px_1fr] dark:border-white/10 dark:bg-nightelev">
          <ProjectSitePreview src={editing.liveUrl} title={editing.title?.en || editing.slug} className="h-28 w-full rounded-xl" />
          <div className="self-center"><p className="text-xs font-bold uppercase tracking-wider text-muted">Live hero thumbnail</p><p className="mt-2 font-bold text-primary dark:text-white">{editing.title?.en || 'Project title'}</p><p className="mt-1 text-sm text-muted">{editing.category?.en || 'Project category'} · {(editing.tech || []).join(', ') || 'Add a tech stack'}</p><p className="mt-3 text-xs text-muted">The project URL supplies this preview automatically. No image upload is needed.</p></div>
        </div>}
        <div className="mt-6 flex gap-3">
          <button disabled={busy} className="btn bg-primary text-white disabled:opacity-60 dark:bg-accent dark:text-primary">{busy ? 'Saving…' : 'Save'}</button>
          <button type="button" onClick={() => setEditing(null)} className="btn border border-line dark:border-[#2A4034]">Cancel</button>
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
  useEffect(() => { load() }, [])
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
              <button key={s} onClick={() => update(x, { status: s })} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${x.status === s ? 'bg-primary text-white dark:bg-accent dark:text-primary' : 'border border-line dark:border-[#2A4034]'}`}>{s.replace('_', ' ')}</button>)}
            <a className="rounded-full border border-line px-3 py-1.5 text-sm font-semibold dark:border-[#2A4034]" href={`mailto:${x.email}`}>Reply by email</a>
          </div>
        </article>)}</div>}
  </div>
}

function CoworkerApplicationsPage({ notify }) {
  const [items, setItems] = useState(null)
  const [status, setStatus] = useState('pending')
  const [query, setQuery] = useState('')
  const [notes, setNotes] = useState({})
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  async function load() {
    setError('')
    try { setItems(await apiFetch(`/api/v1/admin/coworkers/applications?status=${status}&q=${encodeURIComponent(query)}`, { auth: true })) }
    catch (requestError) { setError(requestError.message); setItems([]) }
  }
  useEffect(() => { load() }, [status, query])
  async function downloadDocument(application, document) {
    try {
      const result = await apiDownload(`/api/v1/admin/coworkers/applications/${application.id}/documents/${document.id}`)
      const href = URL.createObjectURL(result.blob)
      const link = window.document.createElement('a')
      link.href = href; link.download = result.filename || document.filename; link.click()
      setTimeout(() => URL.revokeObjectURL(href), 30000)
    } catch (requestError) { setError(requestError.message) }
  }
  async function review(application, decision) {
    const reviewNote = (notes[application.id] || '').trim()
    if (decision === 'rejected' && reviewNote.length < 8) return setError('Add a short review note before rejecting an application.')
    setBusyId(application.id); setError('')
    try {
      const result = await apiFetch(`/api/v1/admin/coworkers/applications/${application.id}/review`, { method: 'PATCH', auth: true, body: { decision, reviewNote } })
      if (result.profileError) setError(result.profileError)
      notify(decision === 'approved'
        ? (result.coworkerProfile ? `Collaborator approved — showcase profile “${result.coworkerProfile.name}” created and linked` : 'Collaborator approved')
        : 'Application rejected')
      await load()
    } catch (requestError) { setError(requestError.message) }
    finally { setBusyId('') }
  }
  // Backfill for accounts approved before auto-profile creation existed.
  async function linkProfile(application) {
    if (!application.user?.id) return
    setBusyId(application.id); setError('')
    try {
      const result = await apiFetch(`/api/v1/admin/coworkers/members/${application.user.id}/profile`, { method: 'POST', auth: true })
      notify(result.created ? `Showcase profile “${result.profile.name}” created and linked to this account` : `Showcase profile “${result.profile.name}” is linked to this account`)
      await load()
    } catch (requestError) { setError(requestError.message) }
    finally { setBusyId('') }
  }
  return <div>
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-2xl font-extrabold text-primary dark:text-white">Collaborator applications</h1><p className="mt-1 text-sm text-muted">Review role, experience, CV and work evidence. Approval grants collaborator workspace access and automatically creates + links their public showcase profile.</p></div>
      <div className="flex flex-wrap gap-3"><label className="grid gap-1 text-xs font-bold text-muted">Search applicants<input className="input !py-2.5" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, email, skill" /></label><label className="grid gap-1 text-xs font-bold text-muted">Status<select className="input !py-2.5" value={status} onChange={(event) => setStatus(event.target.value)}><option value="pending">Pending review</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="all">All applications</option></select></label></div>
    </div>
    {!hasApi && <p className="mt-5 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">Connect the backend to review private applications and documents.</p>}
    {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}
    {items === null ? <p className="mt-8 text-muted">Loading applications…</p>
      : items.length === 0 ? <p className="card mt-6 text-muted">No applications in this view.</p>
      : <div className="mt-6 grid gap-5">{items.map((application) => <article key={application.id} className="card !p-5 sm:!p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div><p className="text-xs font-extrabold uppercase tracking-[.16em] text-teal-700 dark:text-accent">{application.customSpecialty || application.specialty}</p><h2 className="mt-1 font-display text-xl font-extrabold text-primary dark:text-white">{application.user?.name || 'Unknown applicant'}</h2><p className="mt-1 break-all text-sm text-muted">{application.user?.email}</p></div>
          <span className={`rounded-full px-3 py-1.5 text-xs font-extrabold ${application.status === 'pending' ? 'bg-amber-100 text-amber-800 dark:bg-amber-400/10 dark:text-amber-300' : application.status === 'approved' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-300' : 'bg-rose-100 text-rose-800 dark:bg-rose-400/10 dark:text-rose-300'}`}>{application.status}</span>
        </div>
        <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_auto]">
          <div><p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-300">{application.summary}</p>{application.availability && <p className="mt-3 text-sm"><b>Availability:</b> {application.availability}</p>}
            {application.portfolioUrl && <a href={application.portfolioUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-secondary dark:text-accent">Portfolio or profile<ExternalLink size={14} /></a>}
          </div>
          <div className="flex flex-wrap gap-2 lg:max-w-xs lg:justify-end">{application.documents.map((document) => <button key={document.id} type="button" onClick={() => downloadDocument(application, document)} className="btn border border-line !px-3 !py-2 text-sm dark:border-white/10"><Download size={15} />{document.kind === 'cv' ? 'CV' : 'Work sample'}<span className="max-w-32 truncate text-xs text-muted">{document.filename}</span></button>)}</div>
        </div>
        {application.status === 'pending' && <div className="mt-5 border-t border-line pt-5 dark:border-white/10">
          <label className="grid gap-2 text-sm font-semibold">Review note <span className="font-normal text-muted">Required when rejecting; shown to the applicant.</span><textarea rows={3} maxLength={1500} className="input resize-y" value={notes[application.id] ?? application.reviewNote ?? ''} onChange={(event) => setNotes({ ...notes, [application.id]: event.target.value })} placeholder="Feedback or onboarding note" /></label>
          <div className="mt-4 flex flex-wrap gap-3"><button type="button" disabled={busyId === application.id} onClick={() => review(application, 'approved')} className="btn bg-emerald-600 !px-4 text-white hover:bg-emerald-700 disabled:opacity-60"><UserCheck size={16} />Approve coworker</button><button type="button" disabled={busyId === application.id} onClick={() => review(application, 'rejected')} className="btn bg-rose-600 !px-4 text-white hover:bg-rose-700 disabled:opacity-60"><XCircle size={16} />Reject with note</button></div>
        </div>}
        {application.reviewNote && application.status !== 'pending' && <p className="mt-5 rounded-xl bg-slate-50 p-3 text-sm text-muted dark:bg-nightelev">Review note: {application.reviewNote}</p>}
        {application.status === 'approved' && <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-5 dark:border-white/10">
          {application.coworkerProfile
            ? <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-700 dark:bg-teal-400/10 dark:text-teal-300"><Users size={13} />Showcase profile linked: {application.coworkerProfile.name} (/{application.coworkerProfile.slug}){application.coworkerProfile.published ? '' : ' · draft'}</span>
            : <><span className="text-sm text-muted">No showcase profile linked to this account yet.</span>
              <button type="button" disabled={busyId === application.id} onClick={() => linkProfile(application)} className="btn bg-primary !px-4 !py-2.5 text-sm text-white disabled:opacity-60 dark:bg-accent dark:text-primary"><UserRoundPlus size={15} />{busyId === application.id ? 'Linking…' : 'Create/link coworker profile'}</button></>}
        </div>}
        <p className="mt-4 text-xs text-muted">Submitted {application.createdAt ? new Date(application.createdAt).toLocaleString() : ''}</p>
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
    ['Portfolio projects', data.projects ?? '—'], ['Client projects', data.clientProjects ?? '—'],
    ['Pending coworkers', data.pendingCoworkers ?? '—'], ['Active tasks', data.activeTasks ?? '—'],
    ['Blog posts', data.blogs ?? '—'], ['Testimonials', data.testimonials ?? '—'], ['Demos', data.demos ?? '—'],
    ['Coworker projects', data.coworkerProjects ?? '—'], ['Coworkers', data.coworkers ?? '—'],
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

class AdminPageBoundary extends Component {
  constructor(props) { super(props); this.state = { failed: false } }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error) { console.error('Admin page render failed:', error) }
  render() {
    if (this.state.failed) return <div role="alert" className="card border-rose-200 !p-7 dark:border-rose-900"><p className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-300">This section could not load</p><h2 className="mt-2 text-xl font-extrabold text-primary dark:text-white">Refresh the admin page</h2><p className="mt-2 text-sm text-muted">The rest of the admin workspace is still available. Reload this page to try again.</p><button type="button" onClick={() => location.reload()} className="btn mt-5 w-fit bg-primary !px-4 !py-2 text-white dark:bg-accent dark:text-primary">Reload admin</button></div>
    return this.props.children
  }
}

export default function AdminApp() {
  const [user, setUser] = useState(() => (getToken() ? getUser() : null))
  const [sessionReady, setSessionReady] = useState(() => !hasApi)
  const [page, setPage] = useState(() => location.hash.replace('#', '') || 'overview')
  const [dark, setDark] = useState(() => localStorage.getItem('theme') !== 'light') // dark by default, matching the public site
  const [toast, setToast] = useState('')
  const [drawerOpen, setDrawerOpen] = useState(false)
  useEffect(() => { document.title = 'Admin — BelalWebCreation' }, [])
  useEffect(() => {
    if (!hasApi) return undefined
    let active = true
    restoreSession().then((data) => {
      if (!active) return
      if (data?.user?.accountType === 'admin') setUser(data.user)
      // Never call /auth/logout on a failed restore: it deletes the server
      // session and turned a transient refresh failure into a sign-in loop.
      else { clearSession(); setUser(null) }
    }).catch(() => { if (active) { clearSession(); setUser(null) } }).finally(() => { if (active) setSessionReady(true) })
    return () => { active = false }
  }, [])
  useEffect(() => {
    if (!sessionReady || user?.accountType === 'admin') return
    const params = new URLSearchParams({ mode: 'admin', next: '/admin' })
    location.replace('/login?' + params.toString())
  }, [sessionReady, user])
  useEffect(() => { localStorage.setItem('theme', dark ? 'dark' : 'light'); document.documentElement.classList.toggle('dark', dark) }, [dark])
  const go = (p) => { setPage(p); location.hash = p; setDrawerOpen(false) }
  useEffect(() => {
    const onHashChange = () => setPage(location.hash.replace('#', '') || 'overview')
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])
  const notify = (msg) => { setToast(msg); setTimeout(() => setToast(''), 3000) }

  async function logout() {
    if (hasApi) await apiFetch('/api/v1/auth/logout', { method: 'POST' }).catch(() => {})
    clearSession(); setUser(null)
  }

  if (!sessionReady) return <div className="grid min-h-screen place-items-center bg-[#F7F9F7] px-5 dark:bg-night"><p className="text-sm font-semibold text-muted">Restoring secure admin session…</p></div>

  if (!user || user.accountType !== 'admin') return <div className="grid min-h-screen place-items-center bg-[#F7F9F7] px-5 dark:bg-night"><div className="card w-full max-w-md text-center"><p className="font-semibold text-primary dark:text-white">Opening the shared sign-in page…</p><a href="/login?mode=admin&amp;next=%2Fadmin" className="btn mt-4 bg-primary text-white dark:bg-accent dark:text-primary">Continue to sign in</a></div></div>

  const byKey = (key) => ENTITIES.find((x) => x.key === key)
  const navGroups = [
    { label: 'Content', labelBn: 'কনটেন্ট', items: [{ key: 'overview', label: 'Overview', icon: LayoutDashboard }, byKey('projects'), byKey('services'), byKey('skills'), byKey('blogs'), byKey('testimonials'), byKey('demos'), byKey('gallery')] },
    { label: 'Clients', labelBn: 'ক্লায়েন্ট', items: [{ key: 'client-projects', label: 'Client projects', icon: FolderKanban }, { key: 'contacts', label: 'Contacts', icon: Inbox }] },
    { label: 'Team', labelBn: 'টিম', items: [byKey('coworkers'), { key: 'coworker-workflow', label: 'Coworker workflow', icon: UserCheck }, { key: 'tasks', label: 'Task board', icon: ClipboardList }] },
    { label: 'Settings', labelBn: 'সেটিংস', items: [byKey('settings'), { key: 'analytics', label: 'Analytics', icon: BarChart3 }, { key: 'activity', label: 'Activity', icon: History }] },
  ]
  const nav = navGroups.flatMap((group) => group.items)
  const entity = ENTITIES.find((x) => x.key === page)

  const activeNav = nav.find((item) => item.key === page)
  return <div className="min-h-screen bg-[#F7F9F7] text-ink dark:bg-night dark:text-slate-100 lg:grid lg:grid-cols-[280px_minmax(0,1fr)]">
    {drawerOpen && <button type="button" aria-label="Close menu" onClick={() => setDrawerOpen(false)} className="fixed inset-0 z-40 bg-black/50 lg:hidden" />}
    <aside className={`fixed inset-y-0 left-0 z-50 w-72 overflow-y-auto border-r border-line bg-white p-4 transition-transform dark:border-[#2A4034] dark:bg-nightcard lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:w-auto lg:self-start lg:overscroll-contain lg:p-5 ${drawerOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}>
      <a href="/" className="text-lg font-extrabold text-primary dark:text-white">Belal<span className="text-accent">WebCreation</span></a>
      <p className="mt-1 truncate text-sm text-muted">{user.name} · {user.role || 'Admin'}</p>
      <nav aria-label="Admin sections" className="mt-5 grid gap-5">
        {navGroups.map((group) => <div key={group.label}>
          <p className="px-3 text-[13px] font-extrabold uppercase tracking-wider text-muted">{group.label} · {group.labelBn}</p>
          <div className="mt-1.5 grid gap-1">
            {group.items.map((n) => <button key={n.key} onClick={() => go(n.key)}
              aria-current={page === n.key ? 'page' : undefined}
              className={`flex min-h-10 w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors ${page === n.key ? 'bg-primary text-white shadow-sm dark:bg-lime dark:text-primary' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-nightelev'}`}>
              <n.icon size={17} />{n.label}</button>)}
          </div>
        </div>)}
      </nav>
      <div className="mt-4 flex gap-2 border-t border-line pt-4 dark:border-white/10 lg:mt-5">
        <button onClick={() => setDark(!dark)} className="btn border border-line !px-3 !py-2 dark:border-[#2A4034]" aria-label="Theme">{dark ? <Sun size={16} /> : <Moon size={16} />}</button>
        <a href="/" className="btn border border-line !px-3 !py-2 dark:border-[#2A4034]"><ExternalLink size={16} />Site</a>
        <button onClick={logout} className="btn border border-line !px-3 !py-2 text-red-600 dark:border-[#2A4034]"><LogOut size={16} />Logout</button>
      </div>
    </aside>
    <main className="min-w-0 p-5 md:p-8 xl:p-10">
      {!hasApi && <p className="mb-5 flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
        <AlertTriangle size={18} className="shrink-0" />Local preview mode — data is stored in this browser only. Connect the backend (VITE_API_URL) for real, shared data.</p>}
      <header className="mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-5 dark:border-white/10">
        <div className="flex items-center gap-3"><button type="button" aria-label="Open admin menu" aria-expanded={drawerOpen} onClick={() => setDrawerOpen(true)} className="btn border border-line !px-3 !py-2 dark:border-[#2A4034] lg:hidden"><Menu size={18} /></button><div><p className="text-[13px] font-extrabold uppercase tracking-[.18em] text-secondary dark:text-accent">Admin workspace</p><p className="mt-1 text-sm text-muted">Portfolio content, client requests, and team operations</p></div></div>
        <span className="rounded-full border border-line bg-white px-3 py-1.5 text-xs font-bold text-muted dark:border-white/10 dark:bg-nightcard">{activeNav?.label || 'Overview'}</span>
      </header>
      <div className="mx-auto w-full max-w-[1500px]">
      <AdminPageBoundary key={page}>{page === 'overview' || page === 'analytics' ? <Overview go={go} />
        : page === 'coworker-workflow' ? <CoworkerApplicationsPage notify={notify} />
        : page === 'client-projects' ? <ClientProjectsPage notify={notify} />
        : page === 'tasks' ? <CoworkerTasksPage notify={notify} />
        : page === 'activity' ? <ActivityPage />
        : page === 'contacts' ? <ContactsPage notify={notify} />
        : entity ? <CrudPage entity={entity} notify={notify} /> : <Overview go={go} />}</AdminPageBoundary>
      </div>
    </main>
    {toast && <p className="fixed bottom-5 right-5 z-[70] flex items-center gap-2 rounded-full bg-primary px-4 py-2.5 font-semibold text-white shadow-lg dark:bg-accent dark:text-primary">
      <CheckCircle2 size={17} />{toast}</p>}
  </div>
}
