import express from 'express'; import mongoose from 'mongoose'; import cors from 'cors'; import helmet from 'helmet'; import rateLimit from 'express-rate-limit'
import authRoutes from './modules/auth.routes.js'; import publicRoutes from './routes/public.routes.js'; import assistantRoutes from './routes/assistant.routes.js'; import adminRoutes from './routes/admin.routes.js'; import portalRoutes from './routes/portal.routes.js'
const app=express()
app.use(helmet()); app.use(express.json({limit:'1mb'}))
// Trust exactly this many proxy hops for req.ip (rate-limit keys).
// Never `true`: that trusts a client-supplied X-Forwarded-For, letting
// anyone spoof IPs and bypass rate limits. Render direct = 1 hop. The
// Cloudflare Pages /api proxy adds another hop, but raising this to 2
// would also trust spoofed XFF from clients hitting Render directly, so
// only raise it if direct origin access is locked down first.
const proxyHops=String(process.env.TRUST_PROXY_HOPS||(process.env.RENDER?'1':'')).trim()
if(proxyHops){
  const count=Number(proxyHops)
  if(!Number.isInteger(count)||count<0) throw new Error('TRUST_PROXY_HOPS must be a non-negative integer')
  app.set('trust proxy',count)
}
app.use(cors({origin:(process.env.CORS_ORIGINS||'http://localhost:5173').split(',').map(origin=>origin.trim()),credentials:true,exposedHeaders:['Content-Disposition']}))
app.use('/api/v1',rateLimit({windowMs:15*60*1000,max:300}))
app.get('/health',(req,res)=>{const ok=mongoose.connection.readyState===1;res.status(ok?200:503).json({ok,db:ok?'connected':'unavailable'})})
app.use('/api/v1/auth',authRoutes); app.use('/api/v1/public',publicRoutes); app.use('/api/v1/assistant',assistantRoutes); app.use('/api/v1/admin',adminRoutes); app.use('/api/v1/portal',portalRoutes)
app.use('/api',(req,res)=>res.status(404).json({error:'API route not found'}))
app.use((err,req,res,next)=>{
  if(err?.code===11000){
    const field=Object.keys(err.keyPattern||err.keyValue||{})[0]||'value'
    return res.status(409).json({error:`A record with this ${field} already exists. Use a different ${field}.`})
  }
  if(err?.name==='ValidationError'){
    const messages=Object.values(err.errors||{}).map((x)=>x.message).filter(Boolean)
    return res.status(422).json({error:messages.join(' ')||'Please check the submitted data.'})
  }
  if(err?.name==='CastError') return res.status(400).json({error:`Invalid ${err.path||'id'} value.`})
  const status=Number(err.status)||500
  if(status>=500) console.error('API request failed:',err)
  res.status(status).json({error:status>=500?'Server error':err.message||'Request failed'})
})
export default app
