import { Router, raw } from 'express'
import mongoose from 'mongoose'
import { randomBytes } from 'node:crypto'
import rateLimit from 'express-rate-limit'
import { authenticate } from '../middlewares/auth.js'
import { AuditLog, ClientProject, ContactMessage, CoworkerApplication, CoworkerDocument, CoworkerTask, User } from '../models/index.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { sendMail } from '../utils/mailer.js'

const r = Router()
r.use(authenticate)
const documentBody = raw({ type: '*/*', limit: '6mb' })
const documentUploadLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false })
const projectRequestLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: 'draft-7', legacyHeaders: false })
const allowedProofTypes = new Set(['application/pdf', 'image/jpeg', 'image/png'])
const fileTypeIsValid = (buffer, contentType) => {
  if (contentType === 'application/pdf') return buffer.subarray(0, 5).toString() === '%PDF-'
  if (contentType === 'image/png') return buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  if (contentType === 'image/jpeg') return buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
  return false
}
export const fileNameFromHeader = (value, kind) => {
  let name = String(value || `${kind}.pdf`)
  try { name = decodeURIComponent(name) } catch {}
  return name.split(/[\\/]/).pop().replace(/[^\p{L}\p{M}\p{N}._ -]/gu, '_').slice(0, 180) || `${kind}.pdf`
}
const safeApplication = (application) => ({
  id: application.id,
  specialty: application.specialty,
  customSpecialty: application.customSpecialty,
  portfolioUrl: application.portfolioUrl,
  summary: application.summary,
  availability: application.availability,
  status: application.status,
  reviewNote: application.reviewNote,
  documents: application.documents.map((document) => ({ id: document.document, kind: document.kind, filename: document.filename, contentType: document.contentType, size: document.size })),
  createdAt: application.createdAt,
  updatedAt: application.updatedAt,
})
const validUrl = (value) => {
  if (!value) return true
  try { return new URL(value).protocol === 'https:' } catch { return false }
}

r.get('/me', (req, res) => res.json({
  user: {
    id: req.user.id,
    name: req.user.name,
    email: req.user.email,
    accountType: req.user.accountType || 'client',
    coworkerStatus: req.user.coworkerStatus || 'not_applied',
    coworkerSpecialty: req.user.coworkerSpecialty || '',
  },
}))

r.get('/client/requests', asyncHandler(async (req, res) => {
  const items = await ContactMessage.find({ user: req.user.id }).select('name email service message status reference createdAt updatedAt').sort({ createdAt: -1 }).limit(100)
  res.json(items)
}))
r.post('/client/requests', asyncHandler(async (req, res) => {
  const service = String(req.body?.service || '').trim().slice(0, 120)
  const message = String(req.body?.message || '').trim()
  if (message.length < 20 || message.length > 5000) return res.status(422).json({ error: 'Project details must be between 20 and 5000 characters.' })
  const reference = `CL-${Date.now()}-${randomBytes(3).toString('hex').toUpperCase()}`
  const item = await ContactMessage.create({ user: req.user.id, name: req.user.name, email: req.user.email, service, message, reference })
  res.status(201).json({ id: item.id, reference: item.reference, status: item.status, createdAt: item.createdAt })
}))

r.get('/client/projects', asyncHandler(async (req, res) => {
  const projects = await ClientProject.find({ user: req.user.id }).sort({ createdAt: -1 }).limit(100)
  res.json(projects)
}))
r.post('/client/projects', projectRequestLimiter, asyncHandler(async (req, res) => {
  const service = String(req.body?.service || '').trim().slice(0, 120)
  const brief = String(req.body?.brief || '').trim()
  const title = String(req.body?.title || service || 'New project request').trim().slice(0, 160)
  if (brief.length < 20 || brief.length > 5000) return res.status(422).json({ error: 'Project details must be between 20 and 5000 characters.' })
  const reference = `PR-${Date.now()}-${randomBytes(3).toString('hex').toUpperCase()}`
  const project = await ClientProject.create({ user: req.user.id, reference, title, service, brief })
  void sendMail({ to: process.env.ADMIN_EMAIL, subject: `New project request ${reference}`, text: `${req.user.name} (${req.user.email}) submitted a project request.\n\n${title}\n${service}\n\n${brief}\n\nReview it in the admin Projects page.` })
  res.status(201).json(project)
}))
r.patch('/client/projects/:id/decision', asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Quoted project not found.' })
  const decision = String(req.body?.decision || '')
  if (!['approved', 'declined'].includes(decision)) return res.status(422).json({ error: 'Choose approve or decline.' })
  const project = await ClientProject.findOne({ _id: req.params.id, user: req.user.id, status: 'quoted' })
  if (!project) return res.status(404).json({ error: 'Quoted project not found.' })
  project.status = decision
  project.approvedAt = decision === 'approved' ? new Date() : undefined
  await project.save()
  await AuditLog.create({ actor: req.user.id, action: `client_project_${decision}`, entity: 'ClientProject', entityId: project.id })
  void sendMail({ to: process.env.ADMIN_EMAIL, subject: `Client ${decision}: ${project.reference}`, text: `${req.user.name} (${req.user.email}) ${decision} the quote for ${project.title} (${project.reference}).` })
  res.json(project)
}))

r.get('/coworker/applications/me', asyncHandler(async (req, res) => {
  const application = await CoworkerApplication.findOne({ user: req.user.id }).sort({ createdAt: -1 })
  res.json({ application: application ? safeApplication(application) : null })
}))
r.post('/coworker/applications', asyncHandler(async (req, res) => {
  if (['Super Admin', 'Admin', 'Content Manager', 'Support Manager'].includes(req.user.role?.name)) {
    return res.status(403).json({ error: 'Administrator accounts cannot apply as coworkers.' })
  }
  const specialty = String(req.body?.specialty || '').trim().slice(0, 80)
  const customSpecialty = specialty === 'other' ? String(req.body?.customSpecialty || '').trim().slice(0, 80) : ''
  const portfolioUrl = String(req.body?.portfolioUrl || '').trim().slice(0, 500)
  const summary = String(req.body?.summary || '').trim()
  const availability = String(req.body?.availability || '').trim().slice(0, 120)
  if (!['frontend-developer', 'video-editor', 'other'].includes(specialty) || summary.length < 40 || summary.length > 4000 || !validUrl(portfolioUrl)) {
    return res.status(422).json({ error: 'Choose a skill, write at least 40 characters about your experience, and use a valid HTTPS portfolio link.' })
  }
  if (specialty === 'other' && !customSpecialty) return res.status(422).json({ error: 'Describe your specialty.' })
  if (['pending', 'approved'].includes(req.user.coworkerStatus)) return res.status(409).json({ error: 'You already have a submitted coworker application.' })
  const draft = await CoworkerApplication.findOne({ user: req.user.id, status: 'draft' }).sort({ createdAt: -1 })
  const values = { specialty, customSpecialty, portfolioUrl, summary, availability, status: 'draft' }
  const application = draft ? Object.assign(draft, values) : await CoworkerApplication.create({ ...values, user: req.user.id })
  await application.save()
  await User.updateOne({ _id: req.user.id }, { $set: { coworkerStatus: 'draft' } })
  res.status(draft ? 200 : 201).json({ application: safeApplication(application) })
}))

r.put('/coworker/applications/:id/documents/:kind', documentUploadLimiter, documentBody, asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Application not found.' })
  const application = await CoworkerApplication.findOne({ _id: req.params.id, user: req.user.id, status: 'draft' })
  if (!application) return res.status(404).json({ error: 'Draft application not found.' })
  const kind = req.params.kind
  const contentType = String(req.headers['content-type'] || '').split(';')[0].toLowerCase()
  const data = req.body
  if (!['cv', 'proof'].includes(kind) || !Buffer.isBuffer(data) || data.length === 0 || data.length > 6 * 1024 * 1024) {
    return res.status(422).json({ error: 'Choose a valid document smaller than 6 MB.' })
  }
  if (!allowedProofTypes.has(contentType) || (kind === 'cv' && contentType !== 'application/pdf') || !fileTypeIsValid(data, contentType)) {
    return res.status(415).json({ error: kind === 'cv' ? 'CV must be a valid PDF file.' : 'Proof must be a valid PDF, JPG or PNG file.' })
  }
  const filename = fileNameFromHeader(req.headers['x-file-name'], kind)
  const previous = application.documents.find((item) => item.kind === kind)
  const document = await CoworkerDocument.create({ application: application.id, owner: req.user.id, kind, filename, contentType, size: data.length, data })
  application.documents = application.documents.filter((item) => item.kind !== kind)
  application.documents.push({ kind, document: document.id, filename, contentType, size: data.length })
  await application.save()
  if (previous) await CoworkerDocument.deleteOne({ _id: previous.document, owner: req.user.id })
  res.status(201).json({ document: { id: document.id, kind, filename, contentType, size: data.length } })
}))

r.post('/coworker/applications/:id/submit', asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Application not found.' })
  const application = await CoworkerApplication.findOne({ _id: req.params.id, user: req.user.id, status: 'draft' })
  if (!application) return res.status(404).json({ error: 'Draft application not found.' })
  const hasCv = application.documents.some((document) => document.kind === 'cv')
  const hasProof = application.documents.some((document) => document.kind === 'proof') || Boolean(application.portfolioUrl)
  if (!hasCv || !hasProof) return res.status(422).json({ error: 'Add a PDF CV and either a portfolio link or a work sample before submitting.' })
  application.status = 'pending'
  application.reviewNote = ''
  await application.save()
  await User.updateOne({ _id: req.user.id }, { $set: { coworkerStatus: 'pending' } })
  res.json({ application: safeApplication(application) })
}))

r.get('/coworker/dashboard', asyncHandler(async (req, res) => {
  if (req.user.accountType !== 'coworker' || req.user.coworkerStatus !== 'approved') return res.status(403).json({ error: 'Coworker application approval is required.' })
  const assignments = await CoworkerTask.find({ coworker: req.user.id }).populate('project', 'reference title status').sort({ createdAt: -1 }).limit(100)
  res.json({ specialty: req.user.coworkerSpecialty, memberSince: req.user.updatedAt, assignments })
}))
r.patch('/coworker/tasks/:id', asyncHandler(async (req, res) => {
  if (req.user.accountType !== 'coworker' || req.user.coworkerStatus !== 'approved') return res.status(403).json({ error: 'Approved coworker access is required.' })
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Task not found.' })
  const task = await CoworkerTask.findOne({ _id: req.params.id, coworker: req.user.id })
  if (!task) return res.status(404).json({ error: 'Task not found.' })
  const before = JSON.stringify([task.status, task.coworkerNote, task.deliverableUrl])
  const status = String(req.body?.status || '')
  if (!['assigned', 'in_progress', 'review', 'completed', 'blocked'].includes(status)) return res.status(422).json({ error: 'Choose a valid task status.' })
  if (status === 'completed' && task.status !== 'completed') {
    return res.status(403).json({ error: 'Send the task for review; the admin marks it completed.' })
  }
  const coworkerNote = String(req.body?.coworkerNote ?? task.coworkerNote).trim().slice(0, 1500)
  const deliverableUrl = String(req.body?.deliverableUrl ?? task.deliverableUrl).trim().slice(0, 500)
  if (deliverableUrl && !/^https:\/\//i.test(deliverableUrl)) return res.status(422).json({ error: 'Deliverable links must use HTTPS.' })
  task.status = status; task.coworkerNote = coworkerNote; task.deliverableUrl = deliverableUrl
  await task.save()
  await AuditLog.create({ actor: req.user.id, action: `coworker_task_${status}`, entity: 'CoworkerTask', entityId: task.id })
  const changed = before !== JSON.stringify([task.status, task.coworkerNote, task.deliverableUrl])
  if (changed) void sendMail({ to: process.env.ADMIN_EMAIL, subject: `Coworker task update: ${task.title}`, text: `${req.user.name} updated “${task.title}” to ${status}.\n${coworkerNote}\n${deliverableUrl}` })
  res.json(task)
}))

export default r
