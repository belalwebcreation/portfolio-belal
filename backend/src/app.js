import express from 'express'; import cors from 'cors'; import helmet from 'helmet'; import rateLimit from 'express-rate-limit'
import authRoutes from './modules/auth.routes.js'; import publicRoutes from './routes/public.routes.js'; import adminRoutes from './routes/admin.routes.js'
const app=express()
app.use(helmet()); app.use(express.json({limit:'1mb'}))
app.use(cors({origin:(process.env.CORS_ORIGINS||'http://localhost:5173').split(','),credentials:true}))
app.use('/api/v1',rateLimit({windowMs:15*60*1000,max:300}))
app.get('/health',(req,res)=>res.json({ok:true}))
app.use('/api/v1/auth',authRoutes); app.use('/api/v1/public',publicRoutes); app.use('/api/v1/admin',adminRoutes)
app.use((err,req,res,next)=>res.status(err.status||500).json({error:err.message||'Server error'}))
export default app
