import mongoose from 'mongoose'
const {Schema}=mongoose
const bi={en:{type:String,default:''},bn:{type:String,default:''}}
const opts={timestamps:true}
export const Role=mongoose.model('Role',new Schema({name:{type:String,unique:true,required:true},permissions:[String]},opts))
const providerAccount=new Schema({provider:{type:String,enum:['google','facebook'],required:true},providerId:{type:String,required:true},key:{type:String,required:true},email:String,linkedAt:{type:Date,default:Date.now}},{_id:false})
const userSchema=new Schema({
  name:{type:String,trim:true,maxLength:120},
  email:{type:String,unique:true,required:true,lowercase:true,trim:true},
  avatarUrl:{type:String,default:''},
  passwordHash:{type:String,select:false},
  providerAccounts:{type:[providerAccount],default:[]},
  accountType:{type:String,enum:['client','coworker'],default:'client'},
  coworkerStatus:{type:String,enum:['not_applied','draft','pending','approved','rejected'],default:'not_applied'},
  coworkerSpecialty:{type:String,default:''},
  role:{type:Schema.Types.ObjectId,ref:'Role'},
  isActive:{type:Boolean,default:true},
  // Bumped on logout so already-issued access tokens die at once instead
  // of living out their 15 minutes (checked in authenticate()).
  tokenVersion:{type:Number,default:0},
},opts)
userSchema.index({'providerAccounts.key':1},{unique:true,sparse:true})
export const User=mongoose.model('User',userSchema)
const userSessionSchema=new Schema({user:{type:Schema.Types.ObjectId,ref:'User',index:true},refreshTokenHash:String,previousRefreshTokenHash:String,previousValidUntil:Date,expiresAt:{type:Date,required:true}},opts)
userSessionSchema.index({expiresAt:1},{expireAfterSeconds:0})
export const UserSession=mongoose.model('UserSession',userSessionSchema)
// Public showcase profile for a coworker/team member. Admin-managed; a
// project can be assigned to one coworker and their profile shows on the
// public showcase. `user` optionally links the profile to a login account.
const coworkerProfileSchema=new Schema({
  slug:{type:String,unique:true,required:true,index:true},
  name:{type:String,required:true,trim:true,maxLength:120},
  role:bi,specialty:bi,bio:bi,
  avatarUrl:{type:String,default:''},coverUrl:{type:String,default:''},
  location:{type:String,default:'',maxLength:120},
  skills:{type:[String],default:[]},
  githubUrl:{type:String,default:''},linkedinUrl:{type:String,default:''},
  facebookUrl:{type:String,default:''},websiteUrl:{type:String,default:''},
  user:{type:Schema.Types.ObjectId,ref:'User',default:null},
  published:{type:Boolean,default:false},order:{type:Number,default:0},
},opts)
// One showcase profile per login account; manually added profiles with
// no account (user: null) stay allowed. Explicit index name so it does
// not clash with the older non-unique user_1 index in production.
coworkerProfileSchema.index({user:1},{unique:true,name:'coworker_profile_user_unique',partialFilterExpression:{user:{$type:'objectId'}}})
export const CoworkerProfile=mongoose.model('CoworkerProfile',coworkerProfileSchema)
export const Project=mongoose.model('Project',new Schema({slug:{type:String,unique:true,required:true,trim:true},title:bi,desc:bi,category:bi,tech:[String],liveUrl:String,githubUrl:String,thumbnail:String,screenshots:[String],featured:Boolean,published:{type:Boolean,default:false},order:Number,deletedAt:Date,
  // Coworker showcase: null = Belal's own project.
  coworker:{type:Schema.Types.ObjectId,ref:'CoworkerProfile',default:null,index:true},
  coworkerRole:bi},opts))
export const Service=mongoose.model('Service',new Schema({title:bi,desc:bi,features:[bi],tech:[String],order:Number,published:{type:Boolean,default:true}},opts))
export const Skill=mongoose.model('Skill',new Schema({name:String,group:bi,icon:String,proficiency:String,order:Number,featured:Boolean},opts))
export const Testimonial=mongoose.model('Testimonial',new Schema({clientName:String,designation:String,company:String,photo:String,content:bi,rating:{type:Number,min:1,max:5},approved:{type:Boolean,default:false},published:{type:Boolean,default:false},order:Number},opts))
export const BlogPost=mongoose.model('BlogPost',new Schema({slug:{type:String,unique:true,required:true,trim:true},title:bi,body:bi,category:String,tags:[String],cover:String,status:{type:String,enum:['draft','published','scheduled'],default:'draft'},publishAt:Date},opts))
export const DemoWebsite=mongoose.model('DemoWebsite',new Schema({title:bi,desc:bi,category:String,liveUrl:String,thumbnail:String,published:{type:Boolean,default:false},order:Number},opts))
export const GalleryImage=mongoose.model('GalleryImage',new Schema({url:String,alt:bi,title:bi,category:String,published:{type:Boolean,default:true},order:Number},opts))
export const ContactMessage=mongoose.model('ContactMessage',new Schema({user:{type:Schema.Types.ObjectId,ref:'User',index:true},name:{type:String,required:true},email:{type:String,required:true},phone:String,company:String,service:String,budget:String,timeline:String,message:{type:String,required:true},status:{type:String,enum:['new','in_progress','replied','closed'],default:'new'},priority:{type:String,default:'normal'},notes:[String],reference:{type:String,unique:true}},opts))
export const ClientProject=mongoose.model('ClientProject',new Schema({
  user:{type:Schema.Types.ObjectId,ref:'User',required:true,index:true},
  reference:{type:String,required:true,unique:true},
  title:{type:String,required:true,trim:true,maxLength:160},
  service:{type:String,trim:true,maxLength:120,default:''},
  brief:{type:String,required:true,maxLength:5000},
  status:{type:String,enum:['requested','quoted','approved','in_progress','review','completed','declined'],default:'requested',index:true},
  quoteAmount:{type:Number,min:0,default:null},
  quoteCurrency:{type:String,enum:['USD','BDT'],default:'USD'},
  quoteNote:{type:String,maxLength:1500,default:''},
  targetDate:Date,
  adminNote:{type:String,maxLength:2000,default:''},
  approvedAt:Date,
},opts))
export const CoworkerTask=mongoose.model('CoworkerTask',new Schema({
  coworker:{type:Schema.Types.ObjectId,ref:'User',required:true,index:true},
  project:{type:Schema.Types.ObjectId,ref:'ClientProject',default:null,index:true},
  assignedBy:{type:Schema.Types.ObjectId,ref:'User',required:true},
  title:{type:String,required:true,trim:true,maxLength:160},
  description:{type:String,required:true,maxLength:4000},
  dueAt:Date,
  status:{type:String,enum:['assigned','in_progress','review','completed','blocked'],default:'assigned',index:true},
  coworkerNote:{type:String,maxLength:1500,default:''},
  deliverableUrl:{type:String,maxLength:500,default:''},
},opts))
export const CoworkerApplication=mongoose.model('CoworkerApplication',new Schema({
  user:{type:Schema.Types.ObjectId,ref:'User',required:true,index:true},
  specialty:{type:String,required:true,trim:true,maxLength:80},
  customSpecialty:{type:String,trim:true,maxLength:80,default:''},
  portfolioUrl:{type:String,trim:true,maxLength:500,default:''},
  summary:{type:String,required:true,maxLength:4000},
  availability:{type:String,trim:true,maxLength:120,default:''},
  status:{type:String,enum:['draft','pending','approved','rejected'],default:'draft',index:true},
  documents:[{kind:{type:String,enum:['cv','proof'],required:true},document:{type:Schema.Types.ObjectId,ref:'CoworkerDocument',required:true},filename:String,contentType:String,size:Number}],
  reviewer:{type:Schema.Types.ObjectId,ref:'User'},
  reviewNote:{type:String,maxLength:1500,default:''},
  reviewedAt:Date,
},opts))
export const CoworkerDocument=mongoose.model('CoworkerDocument',new Schema({
  application:{type:Schema.Types.ObjectId,ref:'CoworkerApplication',required:true,index:true},
  owner:{type:Schema.Types.ObjectId,ref:'User',required:true,index:true},
  kind:{type:String,enum:['cv','proof'],required:true},
  filename:{type:String,required:true,maxLength:180},
  contentType:{type:String,enum:['application/pdf','image/jpeg','image/png'],required:true},
  size:{type:Number,required:true,max:6*1024*1024},
  data:{type:Buffer,required:true,select:false},
},opts))
export const SiteSetting=mongoose.model('SiteSetting',new Schema({key:{type:String,unique:true},value:Schema.Types.Mixed},opts))
export const AnalyticsEvent=mongoose.model('AnalyticsEvent',new Schema({type:String,path:String,referrer:String,device:String,visitorHash:String},opts))
export const AuditLog=mongoose.model('AuditLog',new Schema({actor:{type:Schema.Types.ObjectId,ref:'User'},action:String,entity:String,entityId:String},opts))
