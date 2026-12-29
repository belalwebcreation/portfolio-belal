import 'dotenv/config'; import bcrypt from 'bcryptjs'
import {connectDB} from '../config/db.js'; import {Role,User} from '../models/index.js'
const email=String(process.env.ADMIN_EMAIL||'').trim().toLowerCase()
const password=String(process.env.ADMIN_PASSWORD||'')
if(!email||!password) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in .env first')
if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('ADMIN_EMAIL must be a valid email address')
await connectDB(process.env.MONGODB_URI)
const role=await Role.findOneAndUpdate({name:'Super Admin'},{name:'Super Admin',permissions:['*']},{upsert:true,new:true})
for(const name of ['Admin','Content Manager','Support Manager','Client','Coworker']) await Role.findOneAndUpdate({name},{name,permissions:[]},{upsert:true})
await User.findOneAndUpdate({email},
 {name:'Belal Hossain',email,passwordHash:await bcrypt.hash(password,12),role:role.id},{upsert:true})
console.log('Super Admin ready'); process.exit(0)
