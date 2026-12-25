// Real, verified content only. No invented clients, counts, testimonials or results.
// Structure mirrors the future API: every text field is { en, bn } so Admin CRUD
// (Phase 4) can replace this file with /api/v1/public/* responses unchanged.
export const site = {
  name: 'Belal Hossain',
  whatsapp: '+8801791453976',
  whatsappLink: 'https://wa.me/8801791453976',
  email: 'belalwebcreation@gmail.com',
  location: { en: 'Rajshahi, Bangladesh', bn: 'রাজশাহী, বাংলাদেশ' },
  socials: [
    { label: 'Facebook', url: 'https://facebook.com/belalwebcreation' },
    { label: 'Facebook Page', url: 'https://www.facebook.com/belalwebcreationbd' },
    { label: 'Instagram', url: 'https://www.instagram.com/belal__s_s' },
    { label: 'LinkedIn', url: 'https://www.linkedin.com/in/belalwebcreation/' },
    { label: 'GitHub', url: 'https://github.com/belalwebcreation' },
    { label: 'YouTube', url: 'https://www.youtube.com/@BelalHossain-ms1kq' },
  ],
}

export const ui = {
  nav: { home:{en:'Home',bn:'হোম'}, about:{en:'About',bn:'সম্পর্কে'}, services:{en:'Services',bn:'সেবা'}, projects:{en:'Projects',bn:'প্রজেক্ট'}, demos:{en:'Demos',bn:'ডেমো'}, skills:{en:'Skills',bn:'দক্ষতা'}, blog:{en:'Blog',bn:'ব্লগ'}, contact:{en:'Contact',bn:'যোগাযোগ'} },
  heroRole: { en:'MERN Stack Full-Stack Developer', bn:'MERN Stack Full-Stack Developer' },
  heroFounder: { en:'Founder of BelalWebCreation', bn:'BelalWebCreation-এর প্রতিষ্ঠাতা' },
  heroIntro: {
    en:'I build complete digital solutions for real business problems — news portals, e-commerce, dashboards and custom web applications that your customers can actually use.',
    bn:'বাস্তব ব্যবসার সমস্যার জন্য সম্পূর্ণ ডিজিটাল সমাধান তৈরি করি — নিউজ পোর্টাল, ই-কমার্স, ড্যাশবোর্ড আর কাস্টম ওয়েব অ্যাপ্লিকেশন, যা আপনার গ্রাহক সত্যিই ব্যবহার করতে পারবেন।' },
  hire:{en:'Hire Me',bn:'কাজের জন্য যোগাযোগ'}, viewProjects:{en:'View Projects',bn:'প্রজেক্ট দেখুন'},
  whatsappMe:{en:'WhatsApp Me',bn:'WhatsApp করুন'}, downloadCv:{en:'Download CV',bn:'CV ডাউনলোড'},
  discuss:{en:'Discuss Your Project',bn:'আপনার প্রজেক্ট নিয়ে আলোচনা করুন'},
  liveDemo:{en:'Live Demo',bn:'লাইভ ডেমো'}, caseStudy:{en:'Details',bn:'বিস্তারিত'},
  comingSoon:{en:'Demo in preparation — ask to discuss',bn:'ডেমো প্রস্তুত হচ্ছে — আলোচনার জন্য যোগাযোগ করুন'},
}

export const highlights = [
  { en:'Professional journey since 2016', bn:'২০১৬ সাল থেকে পেশাদার যাত্রা' },
  { en:'MERN Stack full-stack development', bn:'MERN Stack ফুল-স্ট্যাক ডেভেলপমেন্ট' },
  { en:'Custom business solutions, not templates', bn:'টেমপ্লেট নয়, কাস্টম ব্যবসায়িক সমাধান' },
  { en:'ICT Division Registered Freelancer', bn:'ICT Division নিবন্ধিত ফ্রিল্যান্সার' },
]

export const about = {
  title:{en:'About Me',bn:'আমার সম্পর্কে'},
  body:{
    en:'My journey began in 2016 — first a dream sparked by hacker films, then video editing and VFX, until I found website development the most meaningful work: a website can solve real-life problems for real people. Since January 2025 I run BelalWebCreation from Rajshahi, building MERN Stack applications end to end — database, API, admin panel and the public website your customers see.',
    bn:'আমার যাত্রা শুরু ২০১৬ সালে — প্রথমে হ্যাকার সিনেমা দেখে স্বপ্ন, তারপর ভিডিও এডিটিং ও VFX, শেষে ওয়েবসাইট ডেভেলপমেন্টকেই সবচেয়ে অর্থবহ কাজ মনে হলো: একটি ওয়েবসাইট বাস্তব মানুষের বাস্তব সমস্যার সমাধান করতে পারে। ২০২৫ সালের জানুয়ারি থেকে রাজশাহী থেকে BelalWebCreation পরিচালনা করছি, MERN Stack দিয়ে শুরু থেকে শেষ পর্যন্ত অ্যাপ্লিকেশন তৈরি করি — ডাটাবেস, API, অ্যাডমিন প্যানেল আর গ্রাহকের দেখা ওয়েবসাইট।' },
}

export const services = [
  ['Business Website Development','ব্যবসায়িক ওয়েবসাইট'],['E-commerce Website Development','ই-কমার্স ওয়েবসাইট'],
  ['News Portal Development','নিউজ পোর্টাল'],['Admin Dashboard & Management Systems','অ্যাডমিন ড্যাশবোর্ড ও ম্যানেজমেন্ট সিস্টেম'],
  ['Custom Web Application Development','কাস্টম ওয়েব অ্যাপ্লিকেশন'],['Travel Agency Management Platform','ট্রাভেল এজেন্সি ম্যানেজমেন্ট প্ল্যাটফর্ম'],
  ['GPS Tracking Dashboard','GPS ট্র্যাকিং ড্যাশবোর্ড'],['MERN Stack Full-Stack Development','MERN Stack ফুল-স্ট্যাক ডেভেলপমেন্ট'],
  ['API Development & Integration','API ডেভেলপমেন্ট ও ইন্টিগ্রেশন'],['Website Redesign & Optimization','ওয়েবসাইট রিডিজাইন ও অপ্টিমাইজেশন'],
].map(([en,bn],i)=>({ id:i+1, title:{en,bn},
  desc:{ en:'Discuss your project for scope and pricing — built around your business need, not a fixed template.',
         bn:'কাজের পরিধি ও খরচ নিয়ে আলোচনা করুন — নির্দিষ্ট টেমপ্লেট নয়, আপনার ব্যবসার প্রয়োজন অনুযায়ী তৈরি।' } }))

export const projects = [
  { slug:'royal-bangla', featured:true, category:{en:'News Portal',bn:'নিউজ পোর্টাল'},
    title:{en:'Royal Bangla — Bangla News Portal',bn:'Royal Bangla — বাংলা নিউজ পোর্টাল'},
    desc:{en:'MERN Stack Bangla news portal with trending and latest news, categories and a video gallery. Launched September 2026.',
          bn:'MERN Stack বাংলা নিউজ পোর্টাল — ট্রেন্ডিং ও সর্বশেষ খবর, ক্যাটাগরি আর ভিডিও গ্যালারি। চালু হয়েছে সেপ্টেম্বর ২০২৬-এ।'},
    tech:['MongoDB','Express','React','Node.js'], live:'https://www.royalbangla.com/news/', date:'2026-09' },
  { slug:'sojib-auto-gps', featured:true, category:{en:'GPS Dashboard',bn:'GPS ড্যাশবোর্ড'},
    title:{en:'Sojib Auto — GPS Tracking Dashboard',bn:'Sojib Auto — GPS ট্র্যাকিং ড্যাশবোর্ড'},
    desc:{en:'Branded custom dashboard upgraded over an existing Traccar GPS system: live tracking, route play, device management and reports. Login required — demo on request.',
          bn:'বিদ্যমান Traccar GPS সিস্টেমের উপর ব্র্যান্ডেড কাস্টম ড্যাশবোর্ড: লাইভ ট্র্যাকিং, রুট প্লে, ডিভাইস ম্যানেজমেন্ট ও রিপোর্ট। লগইন প্রয়োজন — অনুরোধে ডেমো দেখানো যাবে।'},
    tech:['Traccar','JavaScript','Leaflet','Caddy'], live:'https://sojibauto.duckdns.org/', date:'2026-12' },
  { slug:'travel-agency-platform', featured:false, category:{en:'Web Application',bn:'ওয়েব অ্যাপ্লিকেশন'},
    title:{en:'Enterprise Travel Agency Platform',bn:'এন্টারপ্রাইজ ট্রাভেল এজেন্সি প্ল্যাটফর্ম'},
    desc:{en:'Hybrid B2C booking and B2B agent management platform in development: five portals, booking engine, agent wallets, credit wallet and payment integration. Live link will be published after hosting and testing.',
          bn:'ডেভেলপমেন্ট চলমান হাইব্রিড B2C বুকিং ও B2B এজেন্ট ম্যানেজমেন্ট প্ল্যাটফর্ম: পাঁচটি পোর্টাল, বুকিং ইঞ্জিন, এজেন্ট ওয়ালেট, ক্রেডিট ওয়ালেট ও পেমেন্ট ইন্টিগ্রেশন। হোস্টিং ও টেস্টিং শেষে লাইভ লিংক প্রকাশ করা হবে।'},
    tech:['MongoDB','Express','React','Node.js'], live:null, date:'2026-12' },
]

// Only demos with a verified live URL are shown as live. The rest are categories.
export const demos = [
  { title:{en:'Corporate Business Website',bn:'কর্পোরেট ব্যবসায়িক ওয়েবসাইট'}, live:'https://belalwebcreation-business-demo.pages.dev/' },
  { title:{en:'E-commerce Website — Rajshahi Bazar',bn:'ই-কমার্স ওয়েবসাইট — রাজশাহী বাজার'}, live:'https://rajshahi-bazar-demo.pages.dev/' },
  { title:{en:'Restaurant Website — Swad Ghor',bn:'রেস্টুরেন্ট ওয়েবসাইট — স্বাদ ঘর'}, live:'https://swad-ghor-restaurant-demo.pages.dev/' },
  ...['News Portal','Travel Agency Website','Real Estate Website','Education Management Website','Hospital Management Website','Portfolio Website','Hotel Booking Website','School Management Website','Inventory Management System','GPS Tracking Dashboard','CRM Dashboard','SaaS Web Application']
    .map(en=>({ title:{en, bn:en}, live:null })),
]

export const skills = [
  { group:{en:'Frontend',bn:'ফ্রন্টএন্ড'}, items:['HTML5','CSS3','JavaScript','React.js','Tailwind CSS','Framer Motion'] },
  { group:{en:'Backend',bn:'ব্যাকএন্ড'}, items:['Node.js','Express.js','REST API Development','Authentication & Authorization'] },
  { group:{en:'Database',bn:'ডাটাবেস'}, items:['MongoDB','Mongoose'] },
  { group:{en:'Tools & Deployment',bn:'টুলস ও ডিপ্লয়মেন্ট'}, items:['Git','GitHub','Postman','Cloudinary','Deployment & Server Management'] },
]

export const timeline = [
  { year:'2016', title:{en:'Journey begins',bn:'যাত্রা শুরু'}, desc:{en:'Started exploring technology — video editing, VFX, then web development.',bn:'প্রযুক্তি নিয়ে যাত্রা শুরু — ভিডিও এডিটিং, VFX, তারপর ওয়েব ডেভেলপমেন্ট।'} },
  { year:'2022', title:{en:'Full Stack Web Development training — Apna College',bn:'Full Stack Web Development প্রশিক্ষণ — Apna College'}, desc:{en:'',bn:''} },
  { year:'2023', title:{en:'BSS Degree completed',bn:'BSS ডিগ্রি সম্পন্ন'}, desc:{en:'Shah Neamatullah College, National University.',bn:'শাহ নেয়ামতউল্লাহ কলেজ, জাতীয় বিশ্ববিদ্যালয়।'} },
  { year:'Jan 2025', title:{en:'Founded BelalWebCreation',bn:'BelalWebCreation প্রতিষ্ঠা'}, desc:{en:'',bn:''} },
  { year:'Sep 2026', title:{en:'Royal Bangla launched',bn:'Royal Bangla চালু'}, desc:{en:'First real client project — MERN Bangla news portal.',bn:'প্রথম বাস্তব ক্লায়েন্ট প্রজেক্ট — MERN বাংলা নিউজ পোর্টাল।'} },
  { year:'Dec 2026', title:{en:'ICT Division Registered Freelancer',bn:'ICT Division নিবন্ধিত ফ্রিল্যান্সার'}, desc:{en:'',bn:''} },
  { year:'2026–27', title:{en:'Preliminary to Masters, Sociology — Rajshahi College',bn:'প্রিলিমিনারি টু মাস্টার্স, সমাজবিজ্ঞান — রাজশাহী কলেজ'}, desc:{en:'Currently studying alongside client work.',bn:'ক্লায়েন্ট কাজের পাশাপাশি পড়াশোনা চলছে।'} },
]

// Honest empty states until real content is added from Admin (Phase 4).
export const blogPosts = []
export const testimonials = []
