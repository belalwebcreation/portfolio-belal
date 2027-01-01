import jwt from 'jsonwebtoken'
import {User} from '../models/index.js'
export async function authenticate(req,res,next){
  try{ const token=(req.headers.authorization||'').replace('Bearer ','')
    if(!token) return res.status(401).json({error:'Login required'})
    const payload=jwt.verify(token,process.env.JWT_ACCESS_SECRET)
    req.user=await User.findById(payload.sub).populate('role')
    if(!req.user||!req.user.isActive) return res.status(401).json({error:'Account inactive'})
    if((payload.tv||0)!==(req.user.tokenVersion||0)) return res.status(401).json({error:'Session revoked'})
    next() }catch{ res.status(401).json({error:'Invalid or expired token'}) } }
export const authorize=(permission)=>(req,res,next)=>{
  const perms=req.user?.role?.permissions||[]
  if(perms.includes('*')||perms.includes(permission)) return next()
  res.status(403).json({error:'Permission denied: '+permission}) }
