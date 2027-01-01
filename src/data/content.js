// Real, verified content only. No invented clients, counts, testimonials or results.
// Structure mirrors the future API: every text field is { en, bn } so Admin CRUD
// Admin-managed API content uses the same bilingual { en, bn } shape.
export const site = {
  name: 'Belal Hossain',
  whatsapp: '+8801791453976',
  whatsappLink: 'https://wa.me/8801791453976',
  email: 'belalwebcreation@gmail.com',
  slogan: 'Your Vision, Our Expertise.',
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
    en:'I design and build practical web products for businesses — from public websites and dashboards to the APIs and admin tools behind them.',
    bn:'ব্যবসার জন্য ব্যবহারযোগ্য ওয়েব প্রোডাক্ট তৈরি করি — পাবলিক ওয়েবসাইট ও ড্যাশবোর্ড থেকে শুরু করে সেগুলোর পেছনের API এবং অ্যাডমিন টুল পর্যন্ত।' },
  hire:{en:'Hire Me',bn:'কাজের জন্য যোগাযোগ'}, viewProjects:{en:'View Projects',bn:'প্রজেক্ট দেখুন'},
  whatsappMe:{en:'WhatsApp Me',bn:'WhatsApp করুন'}, downloadCv:{en:'Download CV',bn:'CV ডাউনলোড'},
  discuss:{en:'Discuss Your Project',bn:'আপনার প্রজেক্ট নিয়ে আলোচনা করুন'},
  liveDemo:{en:'Live Demo',bn:'লাইভ ডেমো'}, caseStudy:{en:'Details',bn:'বিস্তারিত'},
  requestDemo:{en:'Request a demo',bn:'ডেমো দেখতে যোগাযোগ করুন'},
  inProgress:{en:'In development',bn:'ডেভেলপমেন্ট চলছে'},
}

export const highlights = [
  { en:'Building with technology since 2016', bn:'২০১৬ সাল থেকে প্রযুক্তি নিয়ে কাজ' },
  { en:'MERN Stack full-stack development', bn:'MERN Stack ফুল-স্ট্যাক ডেভেলপমেন্ট' },
  { en:'Custom solutions shaped around business needs', bn:'ব্যবসার প্রয়োজন অনুযায়ী কাস্টম সমাধান' },
  { en:'ICT Division Registered Freelancer', bn:'ICT Division নিবন্ধিত ফ্রিল্যান্সার' },
]

export const about = {
  title:{en:'About Me',bn:'আমার সম্পর্কে'},
  body:{
    en:'I started exploring technology in 2016, moving from video editing and VFX into web development. Since January 2025, I have run BelalWebCreation from Rajshahi, building MERN Stack applications across the full product: data, APIs, admin tools and the experience customers use.',
    bn:'২০১৬ সালে প্রযুক্তি নিয়ে আগ্রহ থেকে যাত্রা শুরু; ভিডিও এডিটিং ও VFX পেরিয়ে ওয়েব ডেভেলপমেন্টে এসেছি। জানুয়ারি ২০২৫ থেকে রাজশাহী থেকে BelalWebCreation পরিচালনা করছি। MERN Stack দিয়ে ডেটা, API, অ্যাডমিন টুল এবং গ্রাহকের ব্যবহারের অভিজ্ঞতা—পুরো প্রোডাক্ট নিয়ে কাজ করি।' },
}

export const services = [
  {
    title:{en:'Business Website Development',bn:'ব্যবসায়িক ওয়েবসাইট'},
    desc:{en:'Responsive company websites with clear service pages, useful content structure and direct contact paths.',bn:'পরিষ্কার সার্ভিস পেজ, সাজানো কনটেন্ট এবং সহজ যোগাযোগের ব্যবস্থা-সহ রেসপনসিভ ব্যবসায়িক ওয়েবসাইট।'},
  },
  {
    title:{en:'E-commerce Website Development',bn:'ই-কমার্স ওয়েবসাইট'},
    desc:{en:'Product catalogs and shopping flows designed around how your customers browse, compare and buy.',bn:'গ্রাহক কীভাবে পণ্য দেখেন, তুলনা করেন এবং কেনেন—সেই অভিজ্ঞতা ধরে পণ্য ক্যাটালগ ও কেনাকাটার ফ্লো।'},
  },
  {
    title:{en:'News Portal Development',bn:'নিউজ পোর্টাল'},
    desc:{en:'Editorial websites with category navigation, featured stories and flexible publishing tools.',bn:'ক্যাটাগরি নেভিগেশন, নির্বাচিত খবর এবং নমনীয় প্রকাশনা টুল-সহ সম্পাদকীয় ওয়েবসাইট।'},
  },
  {
    title:{en:'Admin Dashboards & Management Systems',bn:'অ্যাডমিন ড্যাশবোর্ড ও ম্যানেজমেন্ট সিস্টেম'},
    desc:{en:'Practical admin interfaces for managing content, users and day-to-day business workflows.',bn:'কনটেন্ট, ব্যবহারকারী এবং দৈনন্দিন ব্যবসায়িক কাজ পরিচালনার জন্য ব্যবহারযোগ্য অ্যাডমিন ইন্টারফেস।'},
  },
  {
    title:{en:'Custom Web Application Development',bn:'কাস্টম ওয়েব অ্যাপ্লিকেশন'},
    desc:{en:'Purpose-built applications shaped around your process, data model and customer journey.',bn:'আপনার কাজের ধারা, ডেটা মডেল এবং গ্রাহকের অভিজ্ঞতা অনুযায়ী তৈরি কাস্টম অ্যাপ্লিকেশন।'},
  },
  {
    title:{en:'Travel Agency Management Platforms',bn:'ট্রাভেল এজেন্সি ম্যানেজমেন্ট প্ল্যাটফর্ম'},
    desc:{en:'Booking and agent-management workflows for travel businesses serving customers and partners.',bn:'গ্রাহক ও পার্টনারদের সেবা দেওয়া ট্রাভেল ব্যবসার জন্য বুকিং এবং এজেন্ট ম্যানেজমেন্ট ফ্লো।'},
  },
  {
    title:{en:'GPS Tracking Dashboards',bn:'GPS ট্র্যাকিং ড্যাশবোর্ড'},
    desc:{en:'Branded tracking interfaces for device status, route playback and fleet reporting.',bn:'ডিভাইসের অবস্থা, রুট প্লেব্যাক এবং ফ্লিট রিপোর্ট দেখার জন্য ব্র্যান্ডেড ট্র্যাকিং ইন্টারফেস।'},
  },
  {
    title:{en:'MERN Stack Full-Stack Development',bn:'MERN Stack ফুল-স্ট্যাক ডেভেলপমেন্ট'},
    desc:{en:'Connected frontend, backend and database work for a maintainable web product.',bn:'রক্ষণাবেক্ষণযোগ্য ওয়েব প্রোডাক্টের জন্য সমন্বিত ফ্রন্টএন্ড, ব্যাকএন্ড এবং ডেটাবেস ডেভেলপমেন্ট।'},
  },
  {
    title:{en:'API Development & Integration',bn:'API ডেভেলপমেন্ট ও ইন্টিগ্রেশন'},
    desc:{en:'REST API design and third-party integrations that connect your product’s services and data.',bn:'প্রোডাক্টের সার্ভিস ও ডেটা যুক্ত করতে REST API তৈরি এবং থার্ড-পার্টি ইন্টিগ্রেশন।'},
  },
  {
    title:{en:'Website Redesign & Optimization',bn:'ওয়েবসাইট রিডিজাইন ও অপ্টিমাইজেশন'},
    desc:{en:'A clearer visual hierarchy and more usable responsive layouts for an existing website.',bn:'বিদ্যমান ওয়েবসাইটের জন্য আরও পরিষ্কার ভিজ্যুয়াল হায়ারার্কি এবং ব্যবহারযোগ্য রেসপনসিভ লেআউট।'},
  },
].map((service,i)=>({ id:i+1, ...service }))

export const projects = [
  { slug:'royal-bangla', featured:true, category:{en:'News Portal',bn:'নিউজ পোর্টাল'},
    title:{en:'Royal Bangla — Bangla News Portal',bn:'Royal Bangla — বাংলা নিউজ পোর্টাল'},
    desc:{en:'A live MERN Stack news portal featuring the latest and trending stories, category browsing and a video gallery. Launched September 2026.',
          bn:'সর্বশেষ ও ট্রেন্ডিং খবর, ক্যাটাগরি ব্রাউজিং এবং ভিডিও গ্যালারিসহ একটি লাইভ MERN Stack নিউজ পোর্টাল। চালু হয়েছে সেপ্টেম্বর ২০২৬-এ।'},
    tech:['MongoDB','Express','React','Node.js'], live:'https://www.royalbangla.com/news/', date:'2026-09' },
  { slug:'sojib-auto-gps', featured:true, category:{en:'GPS Dashboard',bn:'GPS ড্যাশবোর্ড'},
    title:{en:'Sojib Auto — GPS Tracking Dashboard',bn:'Sojib Auto — GPS ট্র্যাকিং ড্যাশবোর্ড'},
    desc:{en:'A branded dashboard built over an existing Traccar GPS system, with live tracking, route playback, device management and reports. Access is protected; request a walkthrough.',
          bn:'বিদ্যমান Traccar GPS সিস্টেমের উপর তৈরি ব্র্যান্ডেড ড্যাশবোর্ড—লাইভ ট্র্যাকিং, রুট প্লেব্যাক, ডিভাইস ম্যানেজমেন্ট ও রিপোর্টসহ। প্রবেশাধিকার সুরক্ষিত; ডেমো দেখতে যোগাযোগ করুন।'},
    tech:['Traccar','JavaScript','Leaflet','Caddy'], live:'https://sojibauto.duckdns.org/', date:'2026-12' },
  { slug:'travel-agency-platform', featured:false, hidden:true, category:{en:'Web Application',bn:'ওয়েব অ্যাপ্লিকেশন'},
    title:{en:'Enterprise Travel Agency Platform',bn:'এন্টারপ্রাইজ ট্রাভেল এজেন্সি প্ল্যাটফর্ম'},
    desc:{en:'A hybrid B2C booking and B2B agent-management platform in development, planned around five portals, booking workflows, agent wallets and payment integration.',
          bn:'ডেভেলপমেন্ট চলমান হাইব্রিড B2C বুকিং ও B2B এজেন্ট ম্যানেজমেন্ট প্ল্যাটফর্ম—পাঁচটি পোর্টাল, বুকিং ফ্লো, এজেন্ট ওয়ালেট এবং পেমেন্ট ইন্টিগ্রেশন নিয়ে তৈরি হচ্ছে।'},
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
