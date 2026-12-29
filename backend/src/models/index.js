import mongoose from 'mongoose'
const {Schema}=mongoose
const bi={en:{type:String,default:''},bn:{type:String,default:''}}
const opts={timestamps:true}
export const Role=mongoose.model('Role',new Schema({name:{type:String,unique:true,required:true},permissions:[String]},opts))
export const User=mongoose.model('User',new Schema({name:String,email:{type:String,unique:true,required:true,lowercase:true},passwordHash:{type:String,required:true,select:false},role:{type:Schema.Types.ObjectId,ref:'Role'},isActive:{type:Boolean,default:true}},opts))
export const UserSession=mongoose.model('UserSession',new Schema({user:{type:Schema.Types.ObjectId,ref:'User',index:true},refreshTokenHash:String,expiresAt:Date},opts))
// Public showcase profile for a coworker/team member. Admin-managed; a
// project can be assigned to one coworker and their profile shows on the
// public showcase. `user` optionally links the profile to a login account.
export const CoworkerProfile=mongoose.model('CoworkerProfile',new Schema({
  slug:{type:String,unique:true,required:true,index:true},
  name:{type:String,required:true,trim:true,maxLength:120},
  role:bi,specialty:bi,bio:bi,
  avatarUrl:{type:String,default:''},coverUrl:{type:String,default:''},
  location:{type:String,default:'',maxLength:120},
  skills:{type:[String],default:[]},
  githubUrl:{type:String,default:''},linkedinUrl:{type:String,default:''},
  facebookUrl:{type:String,default:''},websiteUrl:{type:String,default:''},
  user:{type:Schema.Types.ObjectId,ref:'User',default:null,index:true},
  published:{type:Boolean,default:true},order:{type:Number,default:0},
},opts))
export const Project=mongoose.model('Project',new Schema({slug:{type:String,unique:true},title:bi,desc:bi,category:bi,tech:[String],liveUrl:String,githubUrl:String,thumbnail:String,screenshots:[String],featured:Boolean,published:{type:Boolean,default:false},order:Number,deletedAt:Date,
  // Coworker showcase: null = Belal's own project.
  coworker:{type:Schema.Types.ObjectId,ref:'CoworkerProfile',default:null,index:true},
  coworkerRole:bi},opts))
export const Service=mongoose.model('Service',new Schema({title:bi,desc:bi,features:[bi],tech:[String],order:Number,published:{type:Boolean,default:true}},opts))
export const Skill=mongoose.model('Skill',new Schema({name:String,group:bi,icon:String,proficiency:String,order:Number,featured:Boolean},opts))
export const Testimonial=mongoose.model('Testimonial',new Schema({clientName:String,designation:String,company:String,photo:String,content:bi,rating:Number,approved:{type:Boolean,default:false},published:{type:Boolean,default:false},order:Number},opts))
export const BlogPost=mongoose.model('BlogPost',new Schema({slug:{type:String,unique:true},title:bi,body:bi,category:String,tags:[String],cover:String,status:{type:String,enum:['draft','published','scheduled'],default:'draft'},publishAt:Date},opts))
export const DemoWebsite=mongoose.model('DemoWebsite',new Schema({title:bi,desc:bi,category:String,liveUrl:String,thumbnail:String,published:{type:Boolean,default:false},order:Number},opts))
export const GalleryImage=mongoose.model('GalleryImage',new Schema({url:String,alt:bi,title:bi,category:String,order:Number},opts))
export const ContactMessage=mongoose.model('ContactMessage',new Schema({name:{type:String,required:true},email:{type:String,required:true},phone:String,company:String,service:String,budget:String,timeline:String,message:{type:String,required:true},status:{type:String,enum:['new','in_progress','replied','closed'],default:'new'},priority:{type:String,default:'normal'},notes:[String],reference:{type:String,unique:true}},opts))
export const SiteSetting=mongoose.model('SiteSetting',new Schema({key:{type:String,unique:true},value:Schema.Types.Mixed},opts))
export const AnalyticsEvent=mongoose.model('AnalyticsEvent',new Schema({type:String,path:String,referrer:String,device:String,visitorHash:String},opts))
export const AuditLog=mongoose.model('AuditLog',new Schema({actor:{type:Schema.Types.ObjectId,ref:'User'},action:String,entity:String,entityId:String},opts))
