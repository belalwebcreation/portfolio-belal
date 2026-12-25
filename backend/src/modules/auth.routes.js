import {Router} from 'express'; import bcrypt from 'bcryptjs'; import jwt from 'jsonwebtoken'
import {User,UserSession} from '../models/index.js'; import {asyncHandler} from '../utils/asyncHandler.js'; import {authenticate} from '../middlewares/auth.js'
const r=Router()
r.post('/login',asyncHandler(async(req,res)=>{
  const {email,password}=req.body||{}
  const user=await User.findOne({email:String(email||'').toLowerCase()}).select('+passwordHash').populate('role')
  if(!user||!(await bcrypt.compare(String(password||''),user.passwordHash))) return res.status(401).json({error:'Invalid email or password'})
  const accessToken=jwt.sign({sub:user.id},process.env.JWT_ACCESS_SECRET,{expiresIn:'15m'})
  const refreshToken=jwt.sign({sub:user.id},process.env.JWT_REFRESH_SECRET,{expiresIn:'7d'})
  await UserSession.create({user:user.id,refreshTokenHash:await bcrypt.hash(refreshToken,10),expiresAt:new Date(Date.now()+7*864e5)})
  res.cookie('refreshToken',refreshToken,{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',maxAge:7*864e5})
  res.json({accessToken,user:{id:user.id,name:user.name,email:user.email,role:user.role?.name,permissions:user.role?.permissions||[]}}) }))
const cookie=(req,name)=>(req.headers.cookie||'').split(';').map(x=>x.trim().split('=')).find(([k])=>k===name)?.[1]
const publicUser=u=>({id:u.id,name:u.name,email:u.email,role:u.role?.name,permissions:u.role?.permissions||[]})
r.post('/refresh',asyncHandler(async(req,res)=>{
  const token=cookie(req,'refreshToken'); if(!token) return res.status(401).json({error:'No refresh token'})
  let payload; try{ payload=jwt.verify(token,process.env.JWT_REFRESH_SECRET) }catch{ return res.status(401).json({error:'Refresh token expired'}) }
  const sessions=await UserSession.find({user:payload.sub,expiresAt:{$gt:new Date()}})
  let matched=null; for(const s of sessions){ if(await bcrypt.compare(token,s.refreshTokenHash)){ matched=s; break } }
  if(!matched) return res.status(401).json({error:'Session revoked'})
  const user=await User.findById(payload.sub).populate('role')
  if(!user||!user.isActive) return res.status(401).json({error:'Account inactive'})
  // rotation: old session dies, new refresh token issued
  const refreshToken=jwt.sign({sub:user.id},process.env.JWT_REFRESH_SECRET,{expiresIn:'7d'})
  matched.refreshTokenHash=await bcrypt.hash(refreshToken,10); matched.expiresAt=new Date(Date.now()+7*864e5); await matched.save()
  res.cookie('refreshToken',refreshToken,{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',maxAge:7*864e5})
  res.json({accessToken:jwt.sign({sub:user.id},process.env.JWT_ACCESS_SECRET,{expiresIn:'15m'}),user:publicUser(user)}) }))
r.post('/logout',asyncHandler(async(req,res)=>{
  const token=cookie(req,'refreshToken')
  if(token){ try{ const p=jwt.verify(token,process.env.JWT_REFRESH_SECRET); await UserSession.deleteMany({user:p.sub}) }catch{} }
  res.clearCookie('refreshToken'); res.json({ok:true}) }))
r.get('/me',authenticate,(req,res)=>res.json({user:publicUser(req.user)}))
export default r
