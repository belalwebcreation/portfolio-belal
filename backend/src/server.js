import 'dotenv/config'
import bcrypt from 'bcryptjs'
import app from './app.js'
import {connectDB} from './config/db.js'
import {Role,User} from './models/index.js'
const port=process.env.PORT||5000
async function seedAdmin(){
 if(!process.env.ADMIN_EMAIL||!process.env.ADMIN_PASSWORD) return
 const role=await Role.findOneAndUpdate({name:'Super Admin'},{name:'Super Admin',permissions:['*']},{upsert:true,new:true})
 for(const name of ['Admin','Content Manager','Support Manager']) await Role.findOneAndUpdate({name},{name,permissions:[]},{upsert:true})
 await User.findOneAndUpdate({email:process.env.ADMIN_EMAIL.toLowerCase()},
  {name:'Belal Hossain',email:process.env.ADMIN_EMAIL.toLowerCase(),passwordHash:await bcrypt.hash(process.env.ADMIN_PASSWORD,12),role:role.id},{upsert:true})
 console.log('Super Admin ready')
}
connectDB(process.env.MONGODB_URI).then(async()=>{await seedAdmin();app.listen(port,()=>console.log('API on '+port))}).catch(e=>{console.error(e.message);process.exit(1)})
