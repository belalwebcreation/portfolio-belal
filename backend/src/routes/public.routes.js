import {Router} from 'express'
import rateLimit from 'express-rate-limit'
import {Project,Service,Skill,Testimonial,BlogPost,DemoWebsite,ContactMessage,SiteSetting,AnalyticsEvent} from '../models/index.js'
import {asyncHandler} from '../utils/asyncHandler.js'
import {sendMail} from '../utils/mailer.js'
const r=Router()
const contactLimiter=rateLimit({windowMs:15*60*1000,limit:5,standardHeaders:'draft-7',legacyHeaders:false})
r.get('/site-settings',asyncHandler(async(req,res)=>res.json(await SiteSetting.find())))
r.get('/projects',asyncHandler(async(req,res)=>res.json(await Project.find({published:true,deletedAt:null}).sort({order:1}))))
r.get('/projects/:slug',asyncHandler(async(req,res)=>{const p=await Project.findOne({slug:req.params.slug,published:true}); if(!p) return res.status(404).json({error:'Not found'}); res.json(p)}))
r.get('/services',asyncHandler(async(req,res)=>res.json(await Service.find({published:true}).sort({order:1}))))
r.get('/skills',asyncHandler(async(req,res)=>res.json(await Skill.find().sort({order:1}))))
r.get('/testimonials',asyncHandler(async(req,res)=>res.json(await Testimonial.find({approved:true,published:true}).sort({order:1}))))
r.get('/blogs',asyncHandler(async(req,res)=>res.json(await BlogPost.find({status:'published'}).sort({createdAt:-1}))))
r.get('/demos',asyncHandler(async(req,res)=>res.json(await DemoWebsite.find({published:true}).sort({order:1}))))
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
  await sendMail({to:process.env.ADMIN_EMAIL,subject:`New website inquiry ${doc.reference}`,text:`${name} (${email}) sent a website inquiry.\n\n${message}\n\nService: ${doc.service||'Not specified'}\nCompany: ${doc.company||'Not specified'}`})
  res.status(201).json({ok:true,reference:doc.reference}) }))
export default r
r.post('/analytics',asyncHandler(async(req,res)=>{
  const {type,path,referrer}=req.body||{}
  if(!type) return res.status(422).json({error:'type required'})
  await AnalyticsEvent.create({type:String(type).slice(0,50),path:String(path||'/').slice(0,300),referrer:String(referrer||'').slice(0,300),
    device:/mobile/i.test(req.headers['user-agent']||'')?'mobile':'desktop'})
  res.status(201).json({ok:true}) }))
