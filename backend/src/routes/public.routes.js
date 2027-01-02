import {Router} from 'express'
  import rateLimit from 'express-rate-limit'
import {Project,Service,Skill,Testimonial,BlogPost,DemoWebsite,GalleryImage,ContactMessage,SiteSetting,AnalyticsEvent,CoworkerProfile} from '../models/index.js'
import {publicCoworker} from '../utils/coworker.js'
import {asyncHandler} from '../utils/asyncHandler.js'
import {sendMail} from '../utils/mailer.js'
const r=Router()
const contactLimiter=rateLimit({windowMs:15*60*1000,limit:5,standardHeaders:'draft-7',legacyHeaders:false})
const PUBLIC_SETTING_KEYS=['whatsapp','email','slogan','maintenanceMode','showroomLayout']
r.get('/site-settings',asyncHandler(async(req,res)=>res.json(await SiteSetting.find({key:{$in:PUBLIC_SETTING_KEYS}}).select('key value -_id'))))
const withCoworker=(doc)=>{const o=doc.toObject(); o.coworker=publicCoworker(doc.coworker); return o}
r.get('/projects',asyncHandler(async(req,res)=>{
  const items=await Project.find({published:true,deletedAt:null}).populate('coworker').sort({order:1})
  res.json(items.map(withCoworker)) }))
r.get('/projects/:slug',asyncHandler(async(req,res)=>{
  const p=await Project.findOne({slug:req.params.slug,published:true,deletedAt:null}).populate('coworker')
  if(!p) return res.status(404).json({error:'Not found'})
  res.json(withCoworker(p)) }))
// Coworker showcase profiles (published only), with their project counts.
r.get('/coworkers',asyncHandler(async(req,res)=>{
  const [items,counts]=await Promise.all([
    CoworkerProfile.find({published:true}).sort({order:1,name:1}),
    Project.aggregate([{$match:{coworker:{$ne:null},published:true,deletedAt:null}},{$group:{_id:'$coworker',count:{$sum:1}}}])])
  const byId=new Map(counts.map(c=>[String(c._id),c.count]))
  res.json(items.map(x=>({...publicCoworker(x),projectCount:byId.get(String(x._id))||0}))) }))
r.get('/coworkers/:slug',asyncHandler(async(req,res)=>{
  const profile=await CoworkerProfile.findOne({slug:req.params.slug,published:true})
  if(!profile) return res.status(404).json({error:'Not found'})
  const projects=await Project.find({coworker:profile._id,published:true,deletedAt:null}).sort({order:1})
  res.json({...publicCoworker(profile),projectCount:projects.length,
    projects:projects.map(x=>{const o=x.toObject(); delete o.coworker; return o})}) }))
r.get('/services',asyncHandler(async(req,res)=>res.json(await Service.find({published:true}).sort({order:1}))))
r.get('/skills',asyncHandler(async(req,res)=>res.json(await Skill.find().sort({order:1}))))
r.get('/testimonials',asyncHandler(async(req,res)=>res.json(await Testimonial.find({approved:true,published:true}).sort({order:1}))))
r.get('/blogs',asyncHandler(async(req,res)=>res.json(await BlogPost.find({$or:[{status:'published'},{status:'scheduled',publishAt:{$lte:new Date()}}]}).sort({publishAt:-1,createdAt:-1}))))
r.get('/demos',asyncHandler(async(req,res)=>res.json(await DemoWebsite.find({published:true}).sort({order:1}))))
// Gallery images managed in admin; legacy rows without `published` stay visible.
r.get('/gallery',asyncHandler(async(req,res)=>res.json(await GalleryImage.find({published:{$ne:false}}).sort({order:1,createdAt:-1}))))
r.post('/contacts',contactLimiter,asyncHandler(async(req,res)=>{
  const body=req.body||{}
  const name=String(body.name||'').trim().slice(0,120)
  const email=String(body.email||'').trim().toLowerCase().slice(0,254)
  const message=String(body.message||'').trim().slice(0,5000)
  if(!name||!email||!message||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(422).json({error:'A valid name, email and message are required'})
  const doc=await ContactMessage.create({
    name,email,message,
    phone:String(body.phone||'').slice(0,80),company:String(body.company||'').slice(0,160),
    service:String(body.service||'').slice(0,160),budget:String(body.budget||'').slice(0,120),timeline:String(body.timeline||'').slice(0,120),
    reference:'INQ-'+Date.now(),
  })
  void sendMail({to:process.env.ADMIN_EMAIL,subject:`New website inquiry ${doc.reference}`,text:`${name} (${email}) sent a website inquiry.\n\n${message}\n\nService: ${doc.service||'Not specified'}\nCompany: ${doc.company||'Not specified'}`})
  res.status(201).json({ok:true,reference:doc.reference}) }))
export default r
r.post('/analytics',asyncHandler(async(req,res)=>{
  const {type,path,referrer}=req.body||{}
  if(!type) return res.status(422).json({error:'type required'})
  await AnalyticsEvent.create({type:String(type).slice(0,50),path:String(path||'/').slice(0,300),referrer:String(referrer||'').slice(0,300),
    device:/mobile/i.test(req.headers['user-agent']||'')?'mobile':'desktop'})
  res.status(201).json({ok:true}) }))
