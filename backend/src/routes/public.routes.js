import {Router} from 'express'
import {Project,Service,Skill,Testimonial,BlogPost,DemoWebsite,ContactMessage,SiteSetting,AnalyticsEvent} from '../models/index.js'
import {asyncHandler} from '../utils/asyncHandler.js'
const r=Router()
r.get('/site-settings',asyncHandler(async(req,res)=>res.json(await SiteSetting.find())))
r.get('/projects',asyncHandler(async(req,res)=>res.json(await Project.find({published:true,deletedAt:null}).sort({order:1}))))
r.get('/projects/:slug',asyncHandler(async(req,res)=>{const p=await Project.findOne({slug:req.params.slug,published:true}); if(!p) return res.status(404).json({error:'Not found'}); res.json(p)}))
r.get('/services',asyncHandler(async(req,res)=>res.json(await Service.find({published:true}).sort({order:1}))))
r.get('/skills',asyncHandler(async(req,res)=>res.json(await Skill.find().sort({order:1}))))
r.get('/testimonials',asyncHandler(async(req,res)=>res.json(await Testimonial.find({approved:true,published:true}).sort({order:1}))))
r.get('/blogs',asyncHandler(async(req,res)=>res.json(await BlogPost.find({status:'published'}).sort({createdAt:-1}))))
r.get('/demos',asyncHandler(async(req,res)=>res.json(await DemoWebsite.find({published:true}).sort({order:1}))))
r.post('/contacts',asyncHandler(async(req,res)=>{
  const {name,email,message}=req.body||{}
  if(!name||!email||!message) return res.status(422).json({error:'Name, email and message are required'})
  const doc=await ContactMessage.create({...req.body,reference:'INQ-'+Date.now()})
  res.status(201).json({ok:true,reference:doc.reference}) }))
export default r
r.post('/analytics',asyncHandler(async(req,res)=>{
  const {type,path,referrer}=req.body||{}
  if(!type) return res.status(422).json({error:'type required'})
  await AnalyticsEvent.create({type:String(type).slice(0,50),path:String(path||'/').slice(0,300),referrer:String(referrer||'').slice(0,300),
    device:/mobile/i.test(req.headers['user-agent']||'')?'mobile':'desktop'})
  res.status(201).json({ok:true}) }))
