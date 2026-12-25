import 'dotenv/config'; import bcrypt from 'bcryptjs'
import {connectDB} from '../config/db.js'; import {Role,User} from '../models/index.js'
await connectDB(process.env.MONGODB_URI)
const role=await Role.findOneAndUpdate({name:'Super Admin'},{name:'Super Admin',permissions:['*']},{upsert:true,new:true})
for(const name of ['Admin','Content Manager','Support Manager']) await Role.findOneAndUpdate({name},{name,permissions:[]},{upsert:true})
if(!process.env.ADMIN_EMAIL||!process.env.ADMIN_PASSWORD) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in .env first')
await User.findOneAndUpdate({email:process.env.ADMIN_EMAIL.toLowerCase()},
 {name:'Belal Hossain',email:process.env.ADMIN_EMAIL.toLowerCase(),passwordHash:await bcrypt.hash(process.env.ADMIN_PASSWORD,12),role:role.id},{upsert:true})
console.log('Super Admin ready'); process.exit(0)
