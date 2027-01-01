import { useEffect, useState } from 'react'
import { Activity, CalendarDays, Download, Plus, Send } from 'lucide-react'
import { apiFetch, hasApi } from '../lib/api.js'

const projectStatuses = ['requested', 'quoted', 'approved', 'in_progress', 'review', 'completed', 'declined']
const taskStatuses = ['assigned', 'in_progress', 'review', 'completed', 'blocked']
const dateInput = (value) => value ? new Date(value).toISOString().slice(0, 10) : ''
const csvCell = (value) => {
  const raw = String(value ?? '')
  const safe = /^[\t\r ]*[=+@-]/.test(raw) ? `'${raw}` : raw
  return `"${safe.replace(/"/g, '""')}"`
}
function downloadCsv(filename, rows) {
  const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url; link.download = filename; link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
const statusClass = (status) => status === 'completed' || status === 'approved' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-300' : status === 'declined' || status === 'blocked' ? 'bg-rose-100 text-rose-800 dark:bg-rose-400/10 dark:text-rose-300' : status === 'quoted' || status === 'review' ? 'bg-amber-100 text-amber-800 dark:bg-amber-400/10 dark:text-amber-300' : 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300'

export function ClientProjectsPage({ notify }) {
  const [items, setItems] = useState(null)
  const [status, setStatus] = useState('all')
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  useEffect(() => { const timer = setTimeout(() => setDebouncedQuery(query), 300); return () => clearTimeout(timer) }, [query])
  const [drafts, setDrafts] = useState({})
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  useEffect(() => {
    let active = true
    setItems(null)
    setError('')
    apiFetch(`/api/v1/admin/client-projects?status=${status}&q=${encodeURIComponent(debouncedQuery)}`, { auth: true })
      .then((data) => { if (active) setItems(data) })
      .catch((requestError) => { if (active) { setError(requestError.message); setItems([]) } })
    return () => { active = false }
  }, [status, debouncedQuery, reloadKey])
  const draftFor = (item) => drafts[item._id] || {
    status: item.status,
    quoteAmount: item.quoteAmount ?? '',
    quoteCurrency: item.quoteCurrency || 'USD',
    quoteNote: item.quoteNote || '',
    targetDate: dateInput(item.targetDate),
    adminNote: item.adminNote || '',
  }
  const edit = (item, key, value) => setDrafts((current) => ({ ...current, [item._id]: { ...draftFor(item), [key]: value } }))
  async function save(item) {
    const values = draftFor(item)
    if (values.status === 'quoted' && values.quoteAmount === '') return setError('Add a quote amount before sending the quote to the client.')
    setBusyId(item._id); setError('')
    try {
      const updated = await apiFetch(`/api/v1/admin/client-projects/${item._id}`, { method: 'PATCH', auth: true, body: { ...values, quoteAmount: values.quoteAmount === '' ? null : Number(values.quoteAmount), targetDate: values.targetDate || null } })
      setItems((current) => current.map((entry) => entry._id === updated._id ? updated : entry))
      setDrafts((current) => { const next = { ...current }; delete next[item._id]; return next })
      notify('Project workflow updated')
    } catch (requestError) { setError(requestError.message) }
    finally { setBusyId('') }
  }
  function exportItems() {
    downloadCsv('client-projects.csv', [['Reference', 'Client', 'Email', 'Title', 'Service', 'Status', 'Quote', 'Currency', 'Target date'], ...((items || []).map((item) => [item.reference, item.user?.name, item.user?.email, item.title, item.service, item.status, item.quoteAmount, item.quoteCurrency, item.targetDate]))])
  }
  return <div>
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-2xl font-extrabold text-primary dark:text-white">Client project workflow</h1><p className="mt-1 text-sm text-muted">Send quotes, set delivery targets, and move each project through its stages.</p></div>
      <button type="button" onClick={exportItems} disabled={!items?.length} className="btn border border-line !py-2.5 dark:border-white/10"><Download size={16} />Export CSV</button>
    </div>
    <div className="mt-5 flex flex-wrap gap-3"><label className="grid gap-1 text-xs font-bold text-muted">Search<input className="input !py-2.5" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Client, email, project" /></label><label className="grid gap-1 text-xs font-bold text-muted">Stage<select className="input !py-2.5" value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">All stages</option>{projectStatuses.map((value) => <option key={value} value={value}>{value.replace('_', ' ')}</option>)}</select></label></div>
    {!hasApi && <p className="mt-5 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Connect the backend to manage shared client projects.</p>}
    {error && <div role="alert" className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"><span>{error}</span><button type="button" onClick={() => setReloadKey((value) => value + 1)} className="font-bold underline underline-offset-2">Try again</button></div>}
    {items === null ? <p className="mt-8 text-muted">Loading projects…</p> : items.length === 0 ? <p className="card mt-6 text-muted">No client projects match this view.</p> : <div className="mt-6 grid gap-5">{items.map((item) => {
      const values = draftFor(item)
      return <article key={item._id} className="card !p-5 sm:!p-7">
        <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-extrabold uppercase tracking-wider text-secondary dark:text-accent">{item.reference} · {item.service || 'Project'}</p><h2 className="mt-1 font-display text-xl font-extrabold text-primary dark:text-white">{item.title}</h2><p className="mt-1 text-sm text-muted">{item.user?.name} · {item.user?.email}</p></div><span className={`rounded-full px-3 py-1.5 text-xs font-bold ${statusClass(item.status)}`}>{item.status.replace('_', ' ')}</span></div>
        <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-300">{item.brief}</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="grid gap-1 text-xs font-bold text-muted">Project stage<select className="input !py-2.5" value={values.status} onChange={(event) => edit(item, 'status', event.target.value)}>{projectStatuses.map((value) => <option key={value} value={value}>{value.replace('_', ' ')}</option>)}</select></label>
          <label className="grid gap-1 text-xs font-bold text-muted">Quote amount<input type="number" min="0" step="0.01" className="input !py-2.5" value={values.quoteAmount} onChange={(event) => edit(item, 'quoteAmount', event.target.value)} /></label>
          <label className="grid gap-1 text-xs font-bold text-muted">Currency<select className="input !py-2.5" value={values.quoteCurrency} onChange={(event) => edit(item, 'quoteCurrency', event.target.value)}><option>USD</option><option>BDT</option></select></label>
          <label className="grid gap-1 text-xs font-bold text-muted">Target delivery<input type="date" className="input !py-2.5" value={values.targetDate} onChange={(event) => edit(item, 'targetDate', event.target.value)} /></label>
          <label className="grid gap-1 text-xs font-bold text-muted sm:col-span-2">Quote details<textarea rows={2} maxLength={1500} className="input resize-y" value={values.quoteNote} onChange={(event) => edit(item, 'quoteNote', event.target.value)} placeholder="Scope, terms, or estimate details" /></label>
          <label className="grid gap-1 text-xs font-bold text-muted sm:col-span-2 lg:col-span-3">Client update<textarea rows={2} maxLength={2000} className="input resize-y" value={values.adminNote} onChange={(event) => edit(item, 'adminNote', event.target.value)} placeholder="Progress update visible to the client" /></label>
        </div>
        <button type="button" disabled={busyId === item._id} onClick={() => save(item)} className="btn mt-4 bg-primary !px-4 !py-2.5 text-sm text-white disabled:opacity-60 dark:bg-accent dark:text-deep">{busyId === item._id ? 'Saving…' : 'Save and notify client'}<Send size={15} /></button>
      </article>
    })}</div>}
  </div>
}

export function CoworkerTasksPage({ notify }) {
  const [tasks, setTasks] = useState(null)
  const [members, setMembers] = useState([])
  const [projects, setProjects] = useState([])
  const [status, setStatus] = useState('all')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ coworkerId: '', projectId: '', title: '', description: '', dueAt: '' })
  useEffect(() => {
    let active = true
    Promise.all([
      apiFetch(`/api/v1/admin/tasks?status=${status}`, { auth: true }),
      apiFetch('/api/v1/admin/coworkers/members', { auth: true }),
      apiFetch('/api/v1/admin/client-projects?status=all', { auth: true }),
    ]).then(([taskData, memberData, projectData]) => {
      if (active) { setTasks(taskData); setMembers(memberData); setProjects(projectData); setForm((current) => ({ ...current, coworkerId: current.coworkerId || memberData[0]?._id || '' })) }
    }).catch((requestError) => { if (active) { setError(requestError.message); setTasks([]) } })
    return () => { active = false }
  }, [status])
  async function assign(event) {
    event.preventDefault(); setBusy(true); setError('')
    try {
      const task = await apiFetch('/api/v1/admin/tasks', { method: 'POST', auth: true, body: { ...form, dueAt: form.dueAt || null, projectId: form.projectId || null } })
      setTasks((current) => [task, ...(current || [])]); setForm((current) => ({ ...current, title: '', description: '', dueAt: '' }))
      notify('Task assigned and coworker notified')
    } catch (requestError) { setError(requestError.message) }
    finally { setBusy(false) }
  }
  async function changeStatus(task, nextStatus) {
    setError('')
    try {
      const updated = await apiFetch(`/api/v1/admin/tasks/${task._id}`, { method: 'PATCH', auth: true, body: { status: nextStatus } })
      setTasks((current) => current.map((item) => item._id === updated._id ? updated : item))
    } catch (requestError) { setError(requestError.message) }
  }
  function exportTasks() { downloadCsv('coworker-tasks.csv', [['Task', 'Coworker', 'Email', 'Project', 'Status', 'Due date', 'Update', 'Deliverable'], ...((tasks || []).map((task) => [task.title, task.coworker?.name, task.coworker?.email, task.project?.reference, task.status, task.dueAt, task.coworkerNote, task.deliverableUrl]))]) }
  return <div>
    <div className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-2xl font-extrabold text-primary dark:text-white">Coworker task board</h1><p className="mt-1 text-sm text-muted">Assign work to approved collaborators and follow delivery progress.</p></div><button type="button" onClick={exportTasks} disabled={!tasks?.length} className="btn border border-line !py-2.5 dark:border-white/10"><Download size={16} />Export CSV</button></div>
    {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}
    <form onSubmit={assign} className="card mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <h2 className="font-display text-lg font-extrabold text-primary dark:text-white sm:col-span-2 lg:col-span-3">Assign a task</h2>
      <label className="grid gap-1 text-xs font-bold text-muted">Coworker<select required className="input" value={form.coworkerId} onChange={(event) => setForm({ ...form, coworkerId: event.target.value })}><option value="">Choose an approved coworker</option>{members.map((member) => <option key={member._id} value={member._id}>{member.name} · {member.coworkerSpecialty}</option>)}</select></label>
      <label className="grid gap-1 text-xs font-bold text-muted">Linked approved project<select className="input" value={form.projectId} onChange={(event) => setForm({ ...form, projectId: event.target.value })}><option value="">No linked project</option>{projects.filter((project) => ['approved', 'in_progress'].includes(project.status)).map((project) => <option key={project._id} value={project._id}>{project.reference} · {project.title}</option>)}</select></label>
      <label className="grid gap-1 text-xs font-bold text-muted">Due date<input type="date" className="input" value={form.dueAt} onChange={(event) => setForm({ ...form, dueAt: event.target.value })} /></label>
      <label className="grid gap-1 text-xs font-bold text-muted sm:col-span-2 lg:col-span-1">Task title<input required maxLength={160} className="input" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="Build the landing page" /></label>
      <label className="grid gap-1 text-xs font-bold text-muted sm:col-span-2 lg:col-span-2">Task brief<textarea required minLength={10} maxLength={4000} rows={3} className="input resize-y" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Scope, acceptance criteria, and handoff details" /></label>
      <button type="submit" disabled={busy || !members.length} className="btn w-fit bg-primary !px-4 text-sm text-white disabled:opacity-50 dark:bg-accent dark:text-deep"><Plus size={16} />{busy ? 'Assigning…' : 'Assign task'}</button>
      {!members.length && <p className="self-center text-xs text-muted">Approve a coworker application before assigning tasks.</p>}
    </form>
    <div className="mt-6 flex flex-wrap items-end gap-3"><label className="grid gap-1 text-xs font-bold text-muted">Status<select className="input !py-2.5" value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">All tasks</option>{taskStatuses.map((value) => <option key={value} value={value}>{value.replace('_', ' ')}</option>)}</select></label></div>
    {tasks === null ? <p className="mt-6 text-muted">Loading tasks…</p> : tasks.length === 0 ? <p className="card mt-5 text-muted">No tasks in this view.</p> : <div className="mt-5 grid gap-4">{tasks.map((task) => <article key={task._id} className="card !p-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-extrabold text-secondary dark:text-accent">{task.coworker?.name} · {task.coworker?.coworkerSpecialty}</p><h2 className="mt-1 font-bold text-primary dark:text-white">{task.title}</h2><p className="mt-1 text-xs text-muted">{task.project ? `${task.project.reference} · ${task.project.title}` : 'No linked project'}{task.dueAt ? ` · Due ${new Date(task.dueAt).toLocaleDateString()}` : ''}</p></div><select aria-label={`Status for ${task.title}`} className="input !w-auto !py-2" value={task.status} onChange={(event) => changeStatus(task, event.target.value)}>{taskStatuses.map((value) => <option key={value} value={value}>{value.replace('_', ' ')}</option>)}</select></div>
      <p className="mt-3 whitespace-pre-wrap text-sm text-muted">{task.description}</p>
      {task.coworkerNote && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm dark:bg-nightelev"><b>Progress:</b> {task.coworkerNote}</p>}
      {task.deliverableUrl && <a href={task.deliverableUrl} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm font-bold text-secondary dark:text-accent">Open deliverable</a>}
    </article>)}</div>}
  </div>
}

export function ActivityPage() {
  const [items, setItems] = useState(null)
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  useEffect(() => { const timer = setTimeout(() => setDebouncedQuery(query), 200); return () => clearTimeout(timer) }, [query])
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    apiFetch('/api/v1/admin/audit-log', { auth: true }).then((data) => { if (active) setItems(data) }).catch((requestError) => { if (active) { setError(requestError.message); setItems([]) } })
    return () => { active = false }
  }, [])
  const filtered = (items || []).filter((item) => [item.action, item.entity, item.actor?.name, item.actor?.email].some((value) => String(value || '').toLowerCase().includes(debouncedQuery.toLowerCase())))
  return <div>
    <div className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="flex items-center gap-2 text-2xl font-extrabold text-primary dark:text-white"><Activity size={21} />Activity log</h1><p className="mt-1 text-sm text-muted">Admin decisions, project changes, and coworker task updates.</p></div><button type="button" disabled={!filtered.length} onClick={() => downloadCsv('admin-activity.csv', [['Time', 'Actor', 'Email', 'Action', 'Entity', 'Entity ID'], ...filtered.map((item) => [item.createdAt, item.actor?.name, item.actor?.email, item.action, item.entity, item.entityId])])} className="btn border border-line !py-2.5 dark:border-white/10"><Download size={16} />Export CSV</button></div>
    <label className="mt-5 grid max-w-md gap-1 text-xs font-bold text-muted">Filter activity<input className="input" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Action, admin, entity" /></label>
    {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {items === null ? <p className="mt-6 text-muted">Loading activity…</p> : filtered.length === 0 ? <p className="card mt-5 text-muted">No matching activity yet.</p> : <div className="mt-5 overflow-hidden rounded-2xl border border-line bg-white dark:border-white/10 dark:bg-nightcard"><div className="divide-y divide-line dark:divide-white/10">{filtered.map((item) => <article key={item._id} className="grid gap-1 p-4 sm:grid-cols-[1fr_1.5fr_auto] sm:items-center"><div><p className="text-sm font-bold text-primary dark:text-white">{item.action}</p><p className="text-xs text-muted">{item.entity} · {item.entityId}</p></div><p className="text-sm text-muted">{item.actor?.name || 'System'}{item.actor?.email ? ` · ${item.actor.email}` : ''}</p><p className="text-xs text-muted"><CalendarDays size={13} className="mr-1 inline" />{new Date(item.createdAt).toLocaleString()}</p></article>)}</div></div>}
  </div>
}
