import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Moon, Sun, Menu, X, MapPin, MessageCircle, Download, ArrowRight, ExternalLink, Mail, CheckCircle2 } from 'lucide-react'
import { site, ui, highlights, about, services as seedServices, projects as seedProjects, demos as seedDemos, skills as seedSkills, timeline, blogPosts as seedBlog, testimonials as seedTestimonials } from './data/content.js'
import { apiFetch, hasApi } from './lib/api.js'

const t = (obj, lang) => obj?.[lang] ?? obj?.en ?? ''
const fade = { initial:{opacity:0,y:24}, whileInView:{opacity:1,y:0}, viewport:{once:true}, transition:{duration:.5} }

function Section({id,title,sub,children,lang}) {
  return <section id={id} className="mx-auto max-w-6xl px-5 py-16">
    <motion.div {...fade}><h2 className="text-3xl font-extrabold text-primary dark:text-white">{t(title,lang)}</h2>
    {sub && <p className="mt-2 text-muted dark:text-slate-400">{t(sub,lang)}</p>}
    <div className="mt-3 h-1 w-16 rounded bg-accent"/></motion.div>
    <div className="mt-8">{children}</div></section>
}

export default function App(){
  const [lang,setLang] = useState(()=>localStorage.getItem('lang')||'bn')
  const [dark,setDark] = useState(()=>localStorage.getItem('theme')==='dark')
  const [open,setOpen] = useState(false)
  const [filter,setFilter] = useState('all')
  const [sent,setSent] = useState(false)
  const [form,setForm] = useState({name:'',email:'',phone:'',company:'',service:'',budget:'',timeline:'',message:''})
  // Live content from backend when configured; bundled real content is the fallback.
  const [services,setServices]=useState(seedServices); const [projects,setProjects]=useState(seedProjects)
  const [demos,setDemos]=useState(seedDemos); const [skills,setSkills]=useState(seedSkills)
  const [blogPosts,setBlogPosts]=useState(seedBlog); const [testimonials,setTestimonials]=useState(seedTestimonials)
  useEffect(()=>{ if(!hasApi) return; let live=true
    const get=(path,fn)=>apiFetch(path).then(d=>{ if(live&&Array.isArray(d)&&d.length) fn(d) }).catch(()=>{})
    get('/api/v1/public/services',d=>setServices(d.map(x=>({...x,id:x._id}))))
    get('/api/v1/public/projects',d=>setProjects(d.map(x=>({...x,live:x.liveUrl||null,tech:x.tech||[]}))))
    get('/api/v1/public/demos',d=>setDemos(d.map(x=>({...x,live:x.liveUrl||null}))))
    get('/api/v1/public/blogs',setBlogPosts); get('/api/v1/public/testimonials',setTestimonials)
    get('/api/v1/public/skills',d=>{ const groups={}; d.forEach(x=>{ const k=x.group?.en||'Skills'; (groups[k]??={group:x.group,items:[]}).items.push(x.name) }); setSkills(Object.values(groups)) })
    apiFetch('/api/v1/public/analytics',{method:'POST',body:{type:'page_view',path:location.pathname,referrer:document.referrer}}).catch(()=>{})
    return ()=>{live=false} },[])
  useEffect(()=>{ localStorage.setItem('lang',lang); document.documentElement.lang = lang==='bn'?'bn':'en' },[lang])
  useEffect(()=>{ localStorage.setItem('theme',dark?'dark':'light'); document.documentElement.classList.toggle('dark',dark) },[dark])
  const L = lang
  const nav = [['home',ui.nav.home],['about',ui.nav.about],['services',ui.nav.services],['projects',ui.nav.projects],['demos',ui.nav.demos],['skills',ui.nav.skills],['blog',ui.nav.blog],['contact',ui.nav.contact]]
  const cats = ['all',...new Set(projects.map(p=>t(p.category,L)))]
  const shown = filter==='all'?projects:projects.filter(p=>t(p.category,L)===filter)

  async function submit(e){
    e.preventDefault()
    try{
      if(hasApi) await apiFetch('/api/v1/public/contacts',{method:'POST',body:form})
      else { const saved=JSON.parse(localStorage.getItem('inquiries')||'[]'); saved.push({...form,at:new Date().toISOString()}); localStorage.setItem('inquiries',JSON.stringify(saved)) }
      setSent(true)
    }catch{ alert(L==='bn'?'বার্তা পাঠানো যায়নি, WhatsApp-এ যোগাযোগ করুন।':'Could not send — please contact on WhatsApp.') }
  }

  return <div className="min-h-screen bg-[#F5F7FB] text-ink dark:bg-night dark:text-slate-100">
    <header className="sticky top-0 z-50 border-b border-line/70 bg-white/90 backdrop-blur dark:border-[#263449] dark:bg-night/90">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3">
        <a href="#home" className="text-lg font-extrabold text-primary dark:text-white">Belal<span className="text-accent">WebCreation</span></a>
        <nav className="hidden gap-5 text-sm font-medium lg:flex">{nav.map(([id,label])=><a key={id} href={`#${id}`} className="hover:text-secondary">{t(label,L)}</a>)}</nav>
        <div className="flex items-center gap-2">
          <button aria-label="Language" onClick={()=>setLang(L==='bn'?'en':'bn')} className="rounded-full border border-line px-3 py-1.5 text-sm font-bold dark:border-[#263449]">{L==='bn'?'EN':'বাংলা'}</button>
          <button aria-label="Theme" onClick={()=>setDark(!dark)} className="rounded-full border border-line p-2 dark:border-[#263449]">{dark?<Sun size={17}/>:<Moon size={17}/>}</button>
          <button aria-label="Menu" onClick={()=>setOpen(!open)} className="p-2 lg:hidden">{open?<X/>:<Menu/>}</button>
        </div>
      </div>
      {open && <nav className="grid gap-1 px-5 pb-4 lg:hidden">{nav.map(([id,label])=><a key={id} onClick={()=>setOpen(false)} href={`#${id}`} className="rounded-lg px-3 py-2 hover:bg-slate-100 dark:hover:bg-nightelev">{t(label,L)}</a>)}</nav>}
    </header>

    <main id="home">
      {/* HERO */}
      <section className="bg-gradient-to-br from-primary via-[#1B2F57] to-[#0E3A3A] text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-20 md:grid-cols-[1.4fr_1fr]">
          <motion.div initial={{opacity:0,y:24}} animate={{opacity:1,y:0}} transition={{duration:.6}}>
            <p className="font-semibold text-accent">“Your Vision, Our Expertise.”</p>
            <h1 className="mt-3 text-4xl font-extrabold leading-tight md:text-6xl">Belal Hossain</h1>
            <p className="mt-3 text-xl font-semibold">{t(ui.heroRole,L)}</p>
            <p className="text-slate-300">{t(ui.heroFounder,L)}</p>
            <p className="mt-5 max-w-xl text-slate-200">{t(ui.heroIntro,L)}</p>
            <p className="mt-4 flex items-center gap-2 text-sm text-slate-300"><MapPin size={16}/>{t(site.location,L)}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#contact" className="btn bg-accent text-primary hover:brightness-110">{t(ui.hire,L)}<ArrowRight size={17}/></a>
              <a href="#projects" className="btn border border-white/40 hover:bg-white/10">{t(ui.viewProjects,L)}</a>
              <a href={site.whatsappLink} target="_blank" rel="noreferrer" className="btn bg-[#25D366] text-[#06351B]"><MessageCircle size={17}/>{t(ui.whatsappMe,L)}</a>
              <a href="/Belal-Hossain-CV.pdf" download className="btn border border-white/40 hover:bg-white/10"><Download size={17}/>{t(ui.downloadCv,L)}</a>
            </div>
          </motion.div>
          <motion.img initial={{opacity:0,scale:.96}} animate={{opacity:1,scale:1}} transition={{duration:.6}} src="/profile.jpg" alt="Belal Hossain"
            className="mx-auto aspect-square w-64 rounded-3xl border-4 border-white/20 object-cover shadow-2xl md:w-80"/>
        </div>
        <div className="mx-auto grid max-w-6xl gap-3 px-5 pb-12 sm:grid-cols-2 lg:grid-cols-4">
          {highlights.map((h,i)=><div key={i} className="flex items-start gap-2 rounded-2xl bg-white/10 p-4 text-sm font-medium"><CheckCircle2 className="mt-0.5 shrink-0 text-accent" size={18}/>{t(h,L)}</div>)}
        </div>
      </section>

      <Section id="about" lang={L} title={about.title}>
        <motion.p {...fade} className="card max-w-3xl text-lg leading-relaxed">{t(about.body,L)}</motion.p>
      </Section>

      <Section id="services" lang={L} title={{en:'Services',bn:'সেবাসমূহ'}}>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {services.map(s=><motion.article key={s.id} {...fade} className="card">
            <h3 className="text-lg font-bold text-primary dark:text-white">{t(s.title,L)}</h3>
            <p className="mt-2 text-sm text-muted dark:text-slate-400">{t(s.desc,L)}</p>
            <a href="#contact" className="mt-4 inline-flex items-center gap-1 font-semibold text-secondary">{t(ui.discuss,L)}<ArrowRight size={16}/></a>
          </motion.article>)}
        </div>
      </Section>

      <Section id="projects" lang={L} title={{en:'Featured Projects',bn:'নির্বাচিত প্রজেক্ট'}}>
        <div className="mb-6 flex flex-wrap gap-2">{cats.map(c=><button key={c} onClick={()=>setFilter(c)}
          className={`rounded-full px-4 py-1.5 text-sm font-semibold ${filter===c?'bg-primary text-white dark:bg-accent dark:text-primary':'border border-line dark:border-[#263449]'}`}>{c==='all'?(L==='bn'?'সব':'All'):c}</button>)}</div>
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {shown.map(p=><motion.article key={p.slug} {...fade} className="card flex flex-col">
            <span className="w-fit rounded-full bg-accent/15 px-3 py-1 text-xs font-bold text-teal-700 dark:text-accent">{t(p.category,L)}</span>
            <h3 className="mt-3 text-lg font-bold text-primary dark:text-white">{t(p.title,L)}</h3>
            <p className="mt-2 flex-1 text-sm text-muted dark:text-slate-400">{t(p.desc,L)}</p>
            <div className="mt-4 flex flex-wrap gap-1.5">{p.tech.map(x=><span key={x} className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium dark:bg-nightelev">{x}</span>)}</div>
            {p.live
              ? <a href={p.live} target="_blank" rel="noreferrer" className="btn mt-5 w-fit bg-primary text-white dark:bg-accent dark:text-primary">{t(ui.liveDemo,L)}<ExternalLink size={16}/></a>
              : <p className="mt-5 text-sm font-medium text-muted">{t(ui.comingSoon,L)}</p>}
          </motion.article>)}
        </div>
      </Section>

      <Section id="demos" lang={L} title={{en:'Demo Websites',bn:'ডেমো ওয়েবসাইট'}}
        sub={{en:'Only verified live demos are linked. Other categories are available to discuss.',bn:'শুধু যাচাই করা লাইভ ডেমোর লিংক দেওয়া আছে। বাকি ক্যাটাগরি নিয়ে আলোচনা করা যাবে।'}}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {demos.map((d,i)=><div key={i} className="card !p-5">
            <h3 className="font-bold text-primary dark:text-white">{t(d.title,L)}</h3>
            {d.live
              ? <a href={d.live} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 font-semibold text-secondary">{t(ui.liveDemo,L)}<ExternalLink size={15}/></a>
              : <p className="mt-3 text-sm text-muted">{t(ui.comingSoon,L)}</p>}
          </div>)}
        </div>
      </Section>

      <Section id="skills" lang={L} title={{en:'Skills & Technical Expertise',bn:'দক্ষতা ও কারিগরি অভিজ্ঞতা'}}>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {skills.map((g,i)=><div key={i} className="card"><h3 className="font-bold text-primary dark:text-white">{t(g.group,L)}</h3>
            <ul className="mt-3 space-y-2 text-sm">{g.items.map(x=><li key={x} className="flex gap-2"><CheckCircle2 size={16} className="mt-0.5 text-accent"/>{x}</li>)}</ul></div>)}
        </div>
      </Section>

      <Section id="timeline" lang={L} title={{en:'Experience & Education',bn:'অভিজ্ঞতা ও শিক্ষা'}}>
        <ol className="relative ml-3 space-y-6 border-l-2 border-line dark:border-[#263449]">
          {timeline.map((x,i)=><li key={i} className="pl-6">
            <span className="absolute -left-[9px] mt-1 h-4 w-4 rounded-full bg-accent"/>
            <p className="text-sm font-bold text-secondary">{x.year}</p>
            <h3 className="font-bold text-primary dark:text-white">{t(x.title,L)}</h3>
            {t(x.desc,L) && <p className="text-sm text-muted dark:text-slate-400">{t(x.desc,L)}</p>}
          </li>)}
        </ol>
      </Section>

      <Section id="testimonials" lang={L} title={{en:'Client Reviews',bn:'ক্লায়েন্ট মতামত'}}>
        {testimonials.length===0
          ? <p className="card text-muted dark:text-slate-400">{L==='bn'?'যাচাই করা ক্লায়েন্ট মতামত শীঘ্রই এখানে প্রকাশ করা হবে।':'Verified client reviews will be published here soon.'}</p>
          : testimonials.map((x,i)=><blockquote key={i} className="card">{t(x.content,L)}</blockquote>)}
      </Section>

      <Section id="blog" lang={L} title={{en:'Blog & Knowledge Sharing',bn:'ব্লগ ও জ্ঞান শেয়ারিং'}}>
        {blogPosts.length===0
          ? <p className="card text-muted dark:text-slate-400">{L==='bn'?'প্রথম ব্লগ পোস্ট শীঘ্রই আসছে।':'The first blog post is coming soon.'}</p>
          : blogPosts.map(p=><article key={p.slug} className="card">{t(p.title,L)}</article>)}
      </Section>

      <Section id="contact" lang={L} title={{en:'Contact',bn:'যোগাযোগ'}}
        sub={{en:'Tell me about your project — I will reply on WhatsApp or email.',bn:'আপনার প্রজেক্ট সম্পর্কে জানান — WhatsApp বা ইমেইলে উত্তর দেব।'}}>
        <div className="grid gap-6 md:grid-cols-[1fr_1.4fr]">
          <div className="card space-y-3">
            <p className="font-bold text-primary dark:text-white">Belal Hossain</p>
            <a className="flex items-center gap-2 text-secondary" href={`mailto:${site.email}`}><Mail size={17}/>{site.email}</a>
            <a className="flex items-center gap-2 text-secondary" href={site.whatsappLink} target="_blank" rel="noreferrer"><MessageCircle size={17}/>{site.whatsapp}</a>
            <p className="flex items-center gap-2 text-muted"><MapPin size={17}/>{t(site.location,L)}</p>
            <div className="flex flex-wrap gap-2 pt-2">{site.socials.map(s=><a key={s.label} href={s.url} target="_blank" rel="noreferrer" className="rounded-full border border-line px-3 py-1 text-sm font-medium dark:border-[#263449]">{s.label}</a>)}</div>
          </div>
          {sent
            ? <div className="card flex items-center gap-3 text-lg font-semibold"><CheckCircle2 className="text-accent"/>{L==='bn'?'ধন্যবাদ! আপনার বার্তা পৌঁছেছে। দ্রুত উত্তর দেব ইনশাআল্লাহ।':'Thank you! Your message was received. I will reply soon.'}</div>
            : <form onSubmit={submit} className="card grid gap-4 sm:grid-cols-2">
                <input required className="input" placeholder={L==='bn'?'আপনার নাম *':'Full name *'} value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/>
                <input required type="email" className="input" placeholder="Email *" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/>
                <input className="input" placeholder={L==='bn'?'ফোন / WhatsApp':'Phone / WhatsApp'} value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/>
                <input className="input" placeholder={L==='bn'?'কোম্পানি / ব্যবসার নাম':'Company / business'} value={form.company} onChange={e=>setForm({...form,company:e.target.value})}/>
                <select className="input" value={form.service} onChange={e=>setForm({...form,service:e.target.value})}>
                  <option value="">{L==='bn'?'কোন সেবা প্রয়োজন?':'Service interested in'}</option>
                  {services.map(s=><option key={s.id} value={s.title.en}>{t(s.title,L)}</option>)}
                </select>
                <input className="input" placeholder={L==='bn'?'বাজেট (ঐচ্ছিক)':'Budget (optional)'} value={form.budget} onChange={e=>setForm({...form,budget:e.target.value})}/>
                <textarea required rows={4} className="input sm:col-span-2" placeholder={L==='bn'?'আপনার প্রজেক্ট সম্পর্কে লিখুন *':'Tell me about your project *'} value={form.message} onChange={e=>setForm({...form,message:e.target.value})}/>
                <button className="btn w-fit bg-primary text-white dark:bg-accent dark:text-primary">{L==='bn'?'বার্তা পাঠান':'Send message'}<ArrowRight size={17}/></button>
              </form>}
        </div>
      </Section>
    </main>

    <footer className="bg-primary text-slate-300">
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-12 md:grid-cols-3">
        <div><p className="text-lg font-extrabold text-white">Belal<span className="text-accent">WebCreation</span></p>
          <p className="mt-2 text-sm">Your Vision, Our Expertise.</p></div>
        <div className="grid gap-1.5 text-sm">{nav.slice(1).map(([id,label])=><a key={id} href={`#${id}`} className="hover:text-white">{t(label,L)}</a>)}</div>
        <div className="grid gap-1.5 text-sm">{site.socials.map(s=><a key={s.label} href={s.url} target="_blank" rel="noreferrer" className="hover:text-white">{s.label}</a>)}</div>
      </div>
      <p className="border-t border-white/10 py-4 text-center text-sm">© {new Date().getFullYear()} Belal Hossain · BelalWebCreation</p>
    </footer>
    <a href={site.whatsappLink} target="_blank" rel="noreferrer" aria-label="WhatsApp"
      className="fixed bottom-5 right-5 z-50 rounded-full bg-[#25D366] p-4 text-[#06351B] shadow-lg"><MessageCircle/></a>
  </div>
}
