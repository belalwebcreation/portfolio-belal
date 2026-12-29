import {Router} from 'express'
import {authenticate,authorize} from '../middlewares/auth.js'
import {Project,Service,Skill,Testimonial,BlogPost,DemoWebsite,GalleryImage,ContactMessage,SiteSetting,AnalyticsEvent,CoworkerProfile,AuditLog} from '../models/index.js'
import {sanitizeCoworkerPayload,normalizeProjectCoworker,cleanCoworkerRole} from '../utils/coworker.js'
import {asyncHandler} from '../utils/asyncHandler.js'
const r=Router(); r.use(authenticate)
const crud=(path,Model,perm)=>{
  r.get(path,authorize(perm+':read'),asyncHandler(async(req,res)=>res.json(await Model.find().sort({createdAt:-1}))))
  r.post(path,authorize(perm+':create'),asyncHandler(async(req,res)=>res.status(201).json(await Model.create(req.body))))
  r.patch(path+'/:id',authorize(perm+':update'),asyncHandler(async(req,res)=>res.json(await Model.findByIdAndUpdate(req.params.id,req.body,{new:true}))))
  r.delete(path+'/:id',authorize(perm+':delete'),asyncHandler(async(req,res)=>{await Model.findByIdAndDelete(req.params.id);res.json({ok:true})})) }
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
r.delete('/projects/:id',authorize('project:delete'),asyncHandler(async(req,res)=>{await Project.findByIdAndDelete(req.params.id);res.json({ok:true})}))
r.get('/coworkers',authorize('coworker:read'),asyncHandler(async(req,res)=>{
  const [items,counts]=await Promise.all([
    CoworkerProfile.find().sort({order:1,name:1}),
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
r.get('/contacts',authorize('contact:read'),asyncHandler(async(req,res)=>res.json(await ContactMessage.find().sort({createdAt:-1}))))
r.patch('/contacts/:id',authorize('contact:reply'),asyncHandler(async(req,res)=>res.json(await ContactMessage.findByIdAndUpdate(req.params.id,req.body,{new:true}))))
r.get('/analytics',authorize('analytics:read'),asyncHandler(async(req,res)=>{
  const days=Math.min(365,Math.max(1,Number(req.query.days)||30)), since=new Date(Date.now()-days*864e5)
  const [events,pageViews,messages,unread,projects,coworkerProjects,coworkers,blogs,testimonials,demos,topPaths,recent]=await Promise.all([
    AnalyticsEvent.countDocuments({createdAt:{$gte:since}}),
    AnalyticsEvent.countDocuments({type:'page_view',createdAt:{$gte:since}}),
    ContactMessage.countDocuments(), ContactMessage.countDocuments({status:'new'}),
    Project.countDocuments(), Project.countDocuments({coworker:{$ne:null}}), CoworkerProfile.countDocuments({published:true}), BlogPost.countDocuments({status:'published'}),
    Testimonial.countDocuments({published:true}), DemoWebsite.countDocuments({published:true}),
    AnalyticsEvent.aggregate([{$match:{type:'page_view',createdAt:{$gte:since}}},{$group:{_id:'$path',count:{$sum:1}}},{$sort:{count:-1}},{$limit:10}]),
    AnalyticsEvent.find().sort({createdAt:-1}).limit(10)])
  res.json({days,events,pageViews,messages,unread,projects,coworkerProjects,coworkers,blogs,testimonials,demos,topPaths,recent}) }))
export default r
