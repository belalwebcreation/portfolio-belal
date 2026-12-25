import {Router} from 'express'
import {authenticate,authorize} from '../middlewares/auth.js'
import {Project,Service,Skill,Testimonial,BlogPost,DemoWebsite,GalleryImage,ContactMessage,SiteSetting,AnalyticsEvent} from '../models/index.js'
import {asyncHandler} from '../utils/asyncHandler.js'
const r=Router(); r.use(authenticate)
const crud=(path,Model,perm)=>{
  r.get(path,authorize(perm+':read'),asyncHandler(async(req,res)=>res.json(await Model.find().sort({createdAt:-1}))))
  r.post(path,authorize(perm+':create'),asyncHandler(async(req,res)=>res.status(201).json(await Model.create(req.body))))
  r.patch(path+'/:id',authorize(perm+':update'),asyncHandler(async(req,res)=>res.json(await Model.findByIdAndUpdate(req.params.id,req.body,{new:true}))))
  r.delete(path+'/:id',authorize(perm+':delete'),asyncHandler(async(req,res)=>{await Model.findByIdAndDelete(req.params.id);res.json({ok:true})})) }
crud('/projects',Project,'project'); crud('/services',Service,'service'); crud('/skills',Skill,'skill')
crud('/testimonials',Testimonial,'testimonial'); crud('/blogs',BlogPost,'blog'); crud('/demos',DemoWebsite,'demo')
crud('/gallery',GalleryImage,'gallery'); crud('/settings',SiteSetting,'settings')
r.get('/contacts',authorize('contact:read'),asyncHandler(async(req,res)=>res.json(await ContactMessage.find().sort({createdAt:-1}))))
r.patch('/contacts/:id',authorize('contact:reply'),asyncHandler(async(req,res)=>res.json(await ContactMessage.findByIdAndUpdate(req.params.id,req.body,{new:true}))))
r.get('/analytics',authorize('analytics:read'),asyncHandler(async(req,res)=>{
  const days=Math.min(365,Math.max(1,Number(req.query.days)||30)), since=new Date(Date.now()-days*864e5)
  const [events,pageViews,messages,unread,projects,blogs,testimonials,demos,topPaths,recent]=await Promise.all([
    AnalyticsEvent.countDocuments({createdAt:{$gte:since}}),
    AnalyticsEvent.countDocuments({type:'page_view',createdAt:{$gte:since}}),
    ContactMessage.countDocuments(), ContactMessage.countDocuments({status:'new'}),
    Project.countDocuments(), BlogPost.countDocuments({status:'published'}),
    Testimonial.countDocuments({published:true}), DemoWebsite.countDocuments({published:true}),
    AnalyticsEvent.aggregate([{$match:{type:'page_view',createdAt:{$gte:since}}},{$group:{_id:'$path',count:{$sum:1}}},{$sort:{count:-1}},{$limit:10}]),
    AnalyticsEvent.find().sort({createdAt:-1}).limit(10)])
  res.json({days,events,pageViews,messages,unread,projects,blogs,testimonials,demos,topPaths,recent}) }))
export default r
