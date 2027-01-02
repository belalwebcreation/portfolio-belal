import {Router} from 'express'
import mongoose from 'mongoose'
import {authenticate,authorize} from '../middlewares/auth.js'
import {Project,Service,Skill,Testimonial,BlogPost,DemoWebsite,GalleryImage,ContactMessage,SiteSetting,AnalyticsEvent,AuditLog,CoworkerProfile,ClientProject,CoworkerApplication,CoworkerDocument,CoworkerTask,Role,User} from '../models/index.js'
import {sanitizeCoworkerPayload,normalizeProjectCoworker,cleanCoworkerRole} from '../utils/coworker.js'
import {ensureCoworkerProfile} from '../utils/coworkerProfileLink.js'
import {asyncHandler} from '../utils/asyncHandler.js'
import {sendMail} from '../utils/mailer.js'
const r=Router(); r.use(authenticate)
// RFC 5987: ASCII fallback + filename* so Bangla names survive download.
export const contentDisposition=(rawName)=>{
  const unicodeName=String(rawName||'document').split(/[\\/]/).pop()
    .replace(/[^\p{L}\p{M}\p{N}._ -]/gu,'_').trim()||'document'
  const filename=unicodeName.replace(/[^A-Za-z0-9._-]/g,'_')
  return `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(unicodeName)}` }
const escapeRegExp=(value)=>String(value).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
// ?page=&limit= pagination; defaults preserve the previous list caps so
// existing admin screens keep working without a Load-more button.
const pageParams=(req,defaultLimit,maxLimit=500)=>{
  const page=Math.max(1,Number.parseInt(req.query.page,10)||1)
  const limit=Math.min(maxLimit,Math.max(1,Number.parseInt(req.query.limit,10)||defaultLimit))
  return {page,limit,skip:(page-1)*limit} }
const crud=(path,Model,perm)=>{
  r.get(path,authorize(perm+':read'),asyncHandler(async(req,res)=>res.json(await Model.find().sort({createdAt:-1}))))
  r.post(path,authorize(perm+':create'),asyncHandler(async(req,res)=>res.status(201).json(await Model.create(req.body))))
  r.patch(path+'/:id',authorize(perm+':update'),asyncHandler(async(req,res)=>{
    if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({error:'Record not found'})
    const payload={...(req.body||{})}; delete payload._id
    const item=await Model.findByIdAndUpdate(req.params.id,payload,{new:true,runValidators:true})
    if(!item) return res.status(404).json({error:'Record not found'})
    res.json(item) }))
  r.delete(path+'/:id',authorize(perm+':delete'),asyncHandler(async(req,res)=>{
    if(!mongoose.isValidObjectId(req.params.id)||!(await Model.findByIdAndDelete(req.params.id)))
      return res.status(404).json({error:'Record not found'})
    res.json({ok:true}) })) }
// ---- Coworker profiles + coworker project assignment ----
const coworkerSelect='name slug role specialty avatarUrl published order'
async function projectPayload(body){
  const payload={...body}; delete payload.coworkerId
  const norm=normalizeProjectCoworker(body)
  if(norm.error) return norm
  if('coworker' in norm){
    if(norm.coworker && !(await CoworkerProfile.exists({_id:norm.coworker})))
      return {error:'Selected coworker was not found — add the coworker first'}
    payload.coworker=norm.coworker
  }
  if('coworkerRole' in body) payload.coworkerRole=cleanCoworkerRole(body.coworkerRole)
  return {payload}
}
r.get('/projects',authorize('project:read'),asyncHandler(async(req,res)=>
  res.json(await Project.find().populate('coworker',coworkerSelect).sort({order:1,createdAt:-1}))))
r.post('/projects',authorize('project:create'),asyncHandler(async(req,res)=>{
  const {payload,error}=await projectPayload(req.body||{})
  if(error) return res.status(422).json({error})
  const item=await Project.create(payload)
  await AuditLog.create({actor:req.user.id,action:item.coworker?'coworker_project_created':'project_created',entity:'Project',entityId:item.id})
  res.status(201).json(await item.populate('coworker',coworkerSelect)) }))
r.patch('/projects/:id',authorize('project:update'),asyncHandler(async(req,res)=>{
  const {payload,error}=await projectPayload(req.body||{})
  if(error) return res.status(422).json({error})
  delete payload._id
  const item=await Project.findByIdAndUpdate(req.params.id,payload,{new:true,runValidators:true}).populate('coworker',coworkerSelect)
  if(!item) return res.status(404).json({error:'Project not found'})
  res.json(item) }))
r.delete('/projects/:id',authorize('project:delete'),asyncHandler(async(req,res)=>{
  if(!mongoose.isValidObjectId(req.params.id)||!(await Project.findByIdAndDelete(req.params.id)))
    return res.status(404).json({error:'Project not found'})
  res.json({ok:true}) }))
r.get('/coworkers',authorize('coworker:read'),asyncHandler(async(req,res)=>{
  const [items,counts]=await Promise.all([
    CoworkerProfile.find().populate('user','name email').sort({order:1,name:1}),
    Project.aggregate([{$match:{coworker:{$ne:null}}},{$group:{_id:'$coworker',count:{$sum:1}}}])])
  const byId=new Map(counts.map(c=>[String(c._id),c.count]))
  res.json(items.map(x=>({...x.toObject(),projectCount:byId.get(String(x._id))||0}))) }))
r.post('/coworkers',authorize('coworker:create'),asyncHandler(async(req,res)=>{
  const payload=sanitizeCoworkerPayload(req.body||{})
  if(!payload.name||!payload.slug) return res.status(422).json({error:'Coworker name is required'})
  if(await CoworkerProfile.exists({slug:payload.slug})) return res.status(409).json({error:'A coworker with this slug already exists'})
  const item=await CoworkerProfile.create(payload)
  await AuditLog.create({actor:req.user.id,action:'coworker_profile_created',entity:'CoworkerProfile',entityId:item.id})
  res.status(201).json(item) }))
r.patch('/coworkers/:id',authorize('coworker:update'),asyncHandler(async(req,res)=>{
  const current=await CoworkerProfile.findById(req.params.id)
  if(!current) return res.status(404).json({error:'Coworker not found'})
  const payload=sanitizeCoworkerPayload({...current.toObject(),...(req.body||{})})
  if(!payload.name||!payload.slug) return res.status(422).json({error:'Coworker name is required'})
  if(await CoworkerProfile.exists({slug:payload.slug,_id:{$ne:current._id}})) return res.status(409).json({error:'A coworker with this slug already exists'})
  Object.assign(current,payload); await current.save()
  res.json(current) }))
r.delete('/coworkers/:id',authorize('coworker:delete'),asyncHandler(async(req,res)=>{
  const item=await CoworkerProfile.findByIdAndDelete(req.params.id)
  if(!item) return res.status(404).json({error:'Coworker not found'})
  // Never leave a dangling profile on showcase projects.
  await Project.updateMany({coworker:item._id},{$set:{coworker:null}})
  await AuditLog.create({actor:req.user.id,action:'coworker_profile_deleted',entity:'CoworkerProfile',entityId:item.id})
  res.json({ok:true}) }))
crud('/services',Service,'service'); crud('/skills',Skill,'skill')
crud('/testimonials',Testimonial,'testimonial'); crud('/blogs',BlogPost,'blog'); crud('/demos',DemoWebsite,'demo')
crud('/gallery',GalleryImage,'gallery'); crud('/settings',SiteSetting,'settings')
// Admin drag-move showroom layout: 8 component floor offsets [x,z].
export const LAYOUT_IDS=['brand','projects','services','more','journey','skills','team','blog']
export const sanitizeShowroomLayout=(value)=>{
  const out={}
  for(const id of LAYOUT_IDS){
    const v=value?.[id]
    if(!Array.isArray(v)||v.length<2||v.length>4) continue
    const x=Number(v[0]),z=Number(v[1])
    if(!Number.isFinite(x)||!Number.isFinite(z)) continue
    const rot=Number.isFinite(Number(v[2]))?Math.max(-Math.PI,Math.min(Math.PI,Number(v[2]))):0
    const scale=Number.isFinite(Number(v[3]))?Math.max(0.5,Math.min(2,Number(v[3]))):1
    const r=Math.hypot(x,z),max=52,k=r>max?max/r:1
    out[id]=[Math.round(x*k*100)/100,Math.round(z*k*100)/100,Math.round(rot*1000)/1000,Math.round(scale*100)/100]
  }
  return out }
r.put('/settings/showroom-layout',authorize('settings:update'),asyncHandler(async(req,res)=>{
  const value=sanitizeShowroomLayout(req.body?.offsets)
  const item=await SiteSetting.findOneAndUpdate({key:'showroomLayout'},{key:'showroomLayout',value},{upsert:true,new:true})
  await AuditLog.create({actor:req.user.id,action:'showroom_layout_updated',entity:'SiteSetting',entityId:item.id})
  res.json({key:item.key,value:item.value}) }))
r.get('/contacts',authorize('contact:read'),asyncHandler(async(req,res)=>{
  const q=String(req.query.q||'').trim()
  const rx=q?new RegExp(escapeRegExp(q),'i'):null
  const filter=rx?{$or:[{name:rx},{email:rx},{phone:rx},{company:rx},{service:rx},{message:rx},{reference:rx}]}:{}
  const {limit,skip}=pageParams(req,100)
  res.json(await ContactMessage.find(filter).sort({createdAt:-1}).skip(skip).limit(limit)) }))
r.patch('/contacts/:id',authorize('contact:reply'),asyncHandler(async(req,res)=>{
  const update={}
  if(['new','in_progress','replied','closed'].includes(req.body?.status)) update.status=req.body.status
  if(['normal','high','urgent'].includes(req.body?.priority)) update.priority=req.body.priority
  if(Array.isArray(req.body?.notes)) update.notes=req.body.notes.map(note=>String(note).slice(0,1000)).slice(0,100)
  if(!Object.keys(update).length) return res.status(422).json({error:'No valid contact update provided'})
  const item=await ContactMessage.findByIdAndUpdate(req.params.id,update,{new:true,runValidators:true})
  if(!item) return res.status(404).json({error:'Contact not found'})
  res.json(item)
}))
r.get('/client-projects',authorize('project:read'),asyncHandler(async(req,res)=>{
  const status=String(req.query.status||'all')
  if(!['all','requested','quoted','approved','in_progress','review','completed','declined'].includes(status)) return res.status(422).json({error:'Invalid project status'})
  const filter=status==='all'?{}:{status}
  const q=String(req.query.q||'').trim()
  if(q){
    const rx=new RegExp(escapeRegExp(q),'i')
    const userIds=await User.find({$or:[{name:rx},{email:rx}]}).distinct('_id')
    filter.$or=[{title:rx},{reference:rx},{service:rx},{user:{$in:userIds}}]
  }
  const {limit,skip}=pageParams(req,300)
  res.json(await ClientProject.find(filter).populate('user','name email').sort({createdAt:-1}).skip(skip).limit(limit))
}))
r.patch('/client-projects/:id',authorize('project:update'),asyncHandler(async(req,res)=>{
  if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({error:'Project not found'})
  const item=await ClientProject.findById(req.params.id).populate('user','name email')
  if(!item) return res.status(404).json({error:'Project not found'})
  const before=JSON.stringify([item.status,item.quoteAmount,item.quoteCurrency,item.quoteNote,item.targetDate,item.adminNote])
  // Price lock: once the client approved, amount/currency can only change
  // together with a re-quote (status:'quoted') so they approve the new price.
  const locked=['approved','in_progress','review','completed'].includes(item.status)
  const rawAmount=req.body?.quoteAmount
  const amountChanged=rawAmount!==undefined&&(rawAmount===null||rawAmount==='' ? null : Number(rawAmount))!==item.quoteAmount
  const currencyChanged=req.body?.quoteCurrency!==undefined&&req.body.quoteCurrency!==item.quoteCurrency
  if(locked&&(amountChanged||currencyChanged)&&req.body?.status!=='quoted')
    return res.status(409).json({error:'This price was already approved by the client. Set the stage to quoted so the client can approve the new price.'})
  const status=String(req.body?.status||'')
  if(status&&!['requested','quoted','approved','in_progress','review','completed','declined'].includes(status)) return res.status(422).json({error:'Invalid project status'})
  if(status) item.status=status
  if(req.body?.quoteAmount!==undefined){
    if(req.body.quoteAmount===null||req.body.quoteAmount==='') item.quoteAmount=null
    else {
      const amount=Number(req.body.quoteAmount)
      if(!Number.isFinite(amount)||amount<0) return res.status(422).json({error:'Quote must be a non-negative amount'})
      item.quoteAmount=amount
    }
  }
  if(req.body?.quoteCurrency!==undefined){
    if(!['USD','BDT'].includes(req.body.quoteCurrency)) return res.status(422).json({error:'Choose USD or BDT'})
    item.quoteCurrency=req.body.quoteCurrency
  }
  if(req.body?.quoteNote!==undefined) item.quoteNote=String(req.body.quoteNote).trim().slice(0,1500)
  if(req.body?.adminNote!==undefined) item.adminNote=String(req.body.adminNote).trim().slice(0,2000)
  if(req.body?.targetDate!==undefined){
    const date=req.body.targetDate?new Date(req.body.targetDate):null
    if(date&&!Number.isFinite(date.getTime())) return res.status(422).json({error:'Enter a valid target date'})
    item.targetDate=date
  }
  if(item.status==='quoted'&&item.quoteAmount===null) return res.status(422).json({error:'Add a quote before sending it to the client'})
  const shouldNotifyClient=before!==JSON.stringify([item.status,item.quoteAmount,item.quoteCurrency,item.quoteNote,item.targetDate,item.adminNote])
  await item.save()
  await AuditLog.create({actor:req.user.id,action:`client_project_${item.status}`,entity:'ClientProject',entityId:item.id})
  if(item.user?.email&&shouldNotifyClient) void sendMail({to:item.user.email,subject:`Project update: ${item.reference}`,text:`Hello ${item.user.name||'there'},\n\nYour project “${item.title}” is now ${item.status}.${item.status==='quoted'?`\nQuote: ${item.quoteCurrency} ${item.quoteAmount}\n${item.quoteNote||''}\nPlease sign in to approve or decline the quote.`:''}\n\nSign in to your client portal to see the latest details.`})
  res.json(item)
}))
// Linked showcase profile per user account, for admin linked-state UI.
async function coworkerProfilesByUser(userIds){
  const ids=[...new Set(userIds.filter(Boolean).map(String))]
  if(!ids.length) return new Map()
  const profiles=await CoworkerProfile.find({user:{$in:ids}}).select('slug name published user')
  return new Map(profiles.map(p=>[String(p.user),{id:p.id,slug:p.slug,name:p.name,published:p.published===true}]))
}
r.get('/coworkers/members',authorize('coworker:review'),asyncHandler(async(req,res)=>{
  const items=await User.find({accountType:'coworker',coworkerStatus:'approved',isActive:true}).select('name email coworkerSpecialty createdAt').sort({name:1}).limit(500)
  const profiles=await coworkerProfilesByUser(items.map(item=>item.id))
  res.json(items.map(item=>({...item.toObject(),coworkerProfile:profiles.get(String(item.id))||null})))
}))
// Backfill: create/link the showcase profile for an already-approved
// coworker account (e.g. approved before auto-profile existed).
// Idempotent — repeat clicks return the same linked profile.
r.post('/coworkers/members/:id/profile',authorize('coworker:review'),asyncHandler(async(req,res)=>{
  if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({error:'Coworker account not found'})
  const user=await User.findOne({_id:req.params.id,accountType:'coworker',coworkerStatus:'approved',isActive:true})
  if(!user) return res.status(404).json({error:'Approved coworker account not found'})
  const application=await CoworkerApplication.findOne({user:user.id,status:'approved'}).sort({reviewedAt:-1,createdAt:-1})
  const result=await ensureCoworkerProfile({user,application,actorId:req.user.id,models:{CoworkerProfile,AuditLog}})
  res.status(result.created?201:200).json(result)
}))
r.get('/tasks',authorize('coworker:review'),asyncHandler(async(req,res)=>{
  const status=String(req.query.status||'all')
  if(!['all','assigned','in_progress','review','completed','blocked'].includes(status)) return res.status(422).json({error:'Invalid task status'})
  const items=await CoworkerTask.find(status==='all'?{}:{status}).populate('coworker','name email coworkerSpecialty').populate('project','reference title status').sort({updatedAt:-1}).limit(500)
  res.json(items)
}))
r.post('/tasks',authorize('coworker:review'),asyncHandler(async(req,res)=>{
  const coworkerId=String(req.body?.coworkerId||'')
  const title=String(req.body?.title||'').trim().slice(0,160)
  const description=String(req.body?.description||'').trim()
  const dueAt=req.body?.dueAt?new Date(req.body.dueAt):null
  if(!mongoose.isValidObjectId(coworkerId)||!title||description.length<10||description.length>4000||(dueAt&&!Number.isFinite(dueAt.getTime()))) return res.status(422).json({error:'Choose a coworker, add a title and at least 10 characters of task detail, and use a valid due date.'})
  const coworker=await User.findOne({_id:coworkerId,accountType:'coworker',coworkerStatus:'approved',isActive:true})
  if(!coworker) return res.status(404).json({error:'Approved coworker not found'})
  let project=null
  if(req.body?.projectId){
    if(!mongoose.isValidObjectId(req.body.projectId)) return res.status(422).json({error:'Invalid project'})
    project=await ClientProject.findById(req.body.projectId)
    if(!project) return res.status(404).json({error:'Project not found'})
    if(!['approved','in_progress'].includes(project.status)) return res.status(409).json({error:'Client approval is required before assigning project work'})
  }
  const task=await CoworkerTask.create({coworker:coworker.id,project:project?.id||null,assignedBy:req.user.id,title,description,dueAt})
  await AuditLog.create({actor:req.user.id,action:'coworker_task_assigned',entity:'CoworkerTask',entityId:task.id})
  void sendMail({to:coworker.email,subject:`New coworker task: ${title}`,text:`Hello ${coworker.name||'there'},\n\nA new task has been assigned to you: ${title}\n${description}${dueAt?`\nDue: ${dueAt.toLocaleDateString()}`:''}\n\nSign in to your collaborator workspace to update progress.`})
  res.status(201).json(await task.populate([{path:'coworker',select:'name email coworkerSpecialty'},{path:'project',select:'reference title status'}]))
}))
r.patch('/tasks/:id',authorize('coworker:review'),asyncHandler(async(req,res)=>{
  if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({error:'Task not found'})
  const task=await CoworkerTask.findById(req.params.id).populate('coworker','name email')
  if(!task) return res.status(404).json({error:'Task not found'})
  const before=JSON.stringify([task.status,task.dueAt,task.title,task.description])
  if(req.body?.status!==undefined){
    if(!['assigned','in_progress','review','completed','blocked'].includes(req.body.status)) return res.status(422).json({error:'Invalid task status'})
    task.status=req.body.status
  }
  if(req.body?.dueAt!==undefined){const date=req.body.dueAt?new Date(req.body.dueAt):null;if(date&&!Number.isFinite(date.getTime()))return res.status(422).json({error:'Invalid due date'});task.dueAt=date}
  if(req.body?.title!==undefined) task.title=String(req.body.title).trim().slice(0,160)
  if(req.body?.description!==undefined) task.description=String(req.body.description).trim().slice(0,4000)
  await task.save()
  await AuditLog.create({actor:req.user.id,action:`coworker_task_${task.status}`,entity:'CoworkerTask',entityId:task.id})
  if(task.coworker?.email&&before!==JSON.stringify([task.status,task.dueAt,task.title,task.description])) void sendMail({to:task.coworker.email,subject:`Task update: ${task.title}`,text:`Hello ${task.coworker.name||'there'},\n\nThe admin updated “${task.title}” (status: ${task.status}). Sign in to your collaborator workspace to see the task.`})
  res.json(await task.populate([{path:'coworker',select:'name email coworkerSpecialty'},{path:'project',select:'reference title status'}]))
}))
r.get('/audit-log',authorize('analytics:read'),asyncHandler(async(req,res)=>{
  const items=await AuditLog.find().populate('actor','name email').sort({createdAt:-1}).limit(300)
  res.json(items)
}))
r.get('/coworkers/applications',authorize('coworker:review'),asyncHandler(async(req,res)=>{
  const status=String(req.query.status||'pending')
  if(!['all','draft','pending','approved','rejected'].includes(status)) return res.status(422).json({error:'Invalid application status'})
  const filter=status==='all'?{}:{status}
  const q=String(req.query.q||'').trim()
  if(q){
    const rx=new RegExp(escapeRegExp(q),'i')
    const userIds=await User.find({$or:[{name:rx},{email:rx}]}).distinct('_id')
    filter.$or=[{specialty:rx},{customSpecialty:rx},{user:{$in:userIds}}]
  }
  const {limit,skip}=pageParams(req,200)
  const items=await CoworkerApplication.find(filter).populate('user','name email').populate('reviewer','name email').sort({createdAt:-1}).skip(skip).limit(limit)
  const profiles=await coworkerProfilesByUser(items.map(item=>item.user?.id))
  const result=items.map(item=>({
    id:item.id,user:item.user?{id:item.user.id,name:item.user.name,email:item.user.email}:null,
    coworkerProfile:item.user?profiles.get(String(item.user.id))||null:null,
    specialty:item.specialty,customSpecialty:item.customSpecialty,portfolioUrl:item.portfolioUrl,
    summary:item.summary,availability:item.availability,status:item.status,reviewNote:item.reviewNote,
    reviewer:item.reviewer?{name:item.reviewer.name,email:item.reviewer.email}:null,reviewedAt:item.reviewedAt,
    documents:item.documents.map(doc=>({id:doc.document,kind:doc.kind,filename:doc.filename,contentType:doc.contentType,size:doc.size})),
    createdAt:item.createdAt,updatedAt:item.updatedAt,
  }))
  res.json(result)
}))
r.get('/coworkers/applications/:id/documents/:documentId',authorize('coworker:review'),asyncHandler(async(req,res)=>{
  if(!mongoose.isValidObjectId(req.params.id)||!mongoose.isValidObjectId(req.params.documentId)) return res.status(404).json({error:'Document not found'})
  const application=await CoworkerApplication.findById(req.params.id)
  if(!application) return res.status(404).json({error:'Application not found'})
  const reference=application.documents.find(doc=>String(doc.document)===String(req.params.documentId))
  if(!reference) return res.status(404).json({error:'Document not found'})
  const document=await CoworkerDocument.findOne({_id:reference.document,application:application.id}).select('+data')
  if(!document) return res.status(404).json({error:'Document not found'})
  res.set('Content-Type',document.contentType)
  res.set('Content-Disposition',contentDisposition(document.filename))
  res.set('Cache-Control','private, no-store')
  res.set('X-Content-Type-Options','nosniff')
  res.send(document.data)
}))
r.patch('/coworkers/applications/:id/review',authorize('coworker:review'),asyncHandler(async(req,res)=>{
  if(!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({error:'Application not found'})
  const decision=String(req.body?.decision||'')
  const reviewNote=String(req.body?.reviewNote||'').trim().slice(0,1500)
  if(!['approved','rejected'].includes(decision)) return res.status(422).json({error:'Choose approve or reject'})
  if(decision==='rejected'&&reviewNote.length<8) return res.status(422).json({error:'Add a short review note before rejecting an application'})
  const application=await CoworkerApplication.findOne({_id:req.params.id,status:'pending'})
  if(!application) return res.status(404).json({error:'Pending application not found'})
  const user=await User.findById(application.user).populate('role')
  if(!user||!user.isActive) return res.status(409).json({error:'Applicant account is unavailable'})
  if(['Super Admin','Admin','Content Manager','Support Manager'].includes(user.role?.name))
    return res.status(409).json({error:'Administrator accounts cannot become coworkers.'})
  if(decision==='approved'){
    const role=await Role.findOneAndUpdate({name:'Coworker'},{$setOnInsert:{name:'Coworker',permissions:[]}},{upsert:true,new:true})
    user.accountType='coworker'; user.coworkerStatus='approved'; user.coworkerSpecialty=application.customSpecialty||application.specialty; user.role=role.id
  }else{
    user.accountType='client'; user.coworkerStatus='rejected'; user.coworkerSpecialty=''
    application.documents=[]
  }
  application.status=decision; application.reviewNote=reviewNote; application.reviewer=req.user.id; application.reviewedAt=new Date()
  await Promise.all([user.save(),application.save(),AuditLog.create({actor:req.user.id,action:`coworker_application_${decision}`,entity:'CoworkerApplication',entityId:application.id})])
  if(decision==='rejected') await CoworkerDocument.deleteMany({application:application.id})
  // Approving a coworker also creates + links their public showcase
  // profile. A profile failure must not undo the approval: it is
  // reported back and can be retried with the backfill button.
  let coworkerProfile=null,profileError=''
  if(decision==='approved'){
    try{
      const result=await ensureCoworkerProfile({user,application,actorId:req.user.id,models:{CoworkerProfile,AuditLog}})
      coworkerProfile=result.profile
    }catch(error){ profileError='Coworker approved, but the showcase profile could not be created automatically. Use “Create/link coworker profile” to retry.'; console.error('coworker profile auto-create failed',error?.message) }
  }
  void sendMail({to:user.email,subject:`Coworker application ${decision}`,text:`Hello ${user.name||'there'},\n\nYour application to join as ${application.customSpecialty||application.specialty} was ${decision}.${reviewNote?`\n\nAdmin note: ${reviewNote}`:''}\n\n${decision==='approved'?'Sign in to open your collaborator workspace.':'You can update your application and apply again from your account.'}`})
  res.json({id:application.id,status:application.status,reviewNote:application.reviewNote,reviewedAt:application.reviewedAt,coworkerProfile,...(profileError?{profileError}:{})})
}))
r.get('/analytics',authorize('analytics:read'),asyncHandler(async(req,res)=>{
  const days=Math.min(365,Math.max(1,Number(req.query.days)||30)), since=new Date(Date.now()-days*864e5)
  const [events,pageViews,messages,unread,projects,coworkerProjects,coworkers,blogs,testimonials,demos,clientProjects,pendingCoworkers,activeTasks,topPaths,recent]=await Promise.all([
    AnalyticsEvent.countDocuments({createdAt:{$gte:since}}),
    AnalyticsEvent.countDocuments({type:'page_view',createdAt:{$gte:since}}),
    ContactMessage.countDocuments(), ContactMessage.countDocuments({status:'new'}),
    Project.countDocuments(), Project.countDocuments({coworker:{$ne:null}}), CoworkerProfile.countDocuments({published:true}), BlogPost.countDocuments({status:'published'}),
    Testimonial.countDocuments({published:true}), DemoWebsite.countDocuments({published:true}),
    ClientProject.countDocuments({status:{$nin:['completed','declined']}}),
    CoworkerApplication.countDocuments({status:'pending'}),
    CoworkerTask.countDocuments({status:{$in:['assigned','in_progress','review','blocked']}}),
    AnalyticsEvent.aggregate([{$match:{type:'page_view',createdAt:{$gte:since}}},{$group:{_id:'$path',count:{$sum:1}}},{$sort:{count:-1}},{$limit:10}]),
    AnalyticsEvent.find().sort({createdAt:-1}).limit(10)])
  res.json({days,events,pageViews,messages,unread,projects,coworkerProjects,coworkers,blogs,testimonials,demos,clientProjects,pendingCoworkers,activeTasks,topPaths,recent}) }))
export default r
