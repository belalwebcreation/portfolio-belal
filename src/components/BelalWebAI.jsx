import { useEffect, useRef, useState } from 'react'
import { Bot, Send, Sparkles, X } from 'lucide-react'
import { site } from '../data/content.js'
import { apiFetch } from '../lib/api.js'

const makeId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const welcomeFor = (lang) => lang === 'bn'
  ? 'আসসালামু আলাইকুম! আমি BelalWeb AI। MERN Stack বা আপনার ওয়েব প্রজেক্ট নিয়ে প্রশ্ন করুন।'
  : 'Hi, I’m BelalWeb AI. Ask me about the MERN Stack or planning a web project.'

export default function BelalWebAI({ lang = 'en', dialogOpen = false }) {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState(() => [{ id: 'welcome', role: 'assistant', content: welcomeFor(lang) }])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const endRef = useRef(null)
  const isBangla = lang === 'bn'
  const suggestions = isBangla
    ? ['MERN Stack কী?', 'React আর Express-এর কাজ কী?', 'আমার ব্যবসার জন্য কোন ওয়েব অ্যাপ লাগবে?']
    : ['What is the MERN Stack?', 'What do React and Express do?', 'What web app could fit my business?']

  useEffect(() => {
    setMessages((current) => current.length === 1 && current[0].id === 'welcome'
      ? [{ id: 'welcome', role: 'assistant', content: welcomeFor(lang) }]
      : current)
  }, [lang])

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
  }, [messages, sending, open])

  useEffect(() => {
    // A modal dialog above the panel owns Escape (closes first, alone).
    if (!open || dialogOpen) return undefined
    const closeOnEscape = (event) => { if (event.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [open, dialogOpen])

  async function sendMessage(raw = input) {
    const content = String(raw || '').trim()
    if (!content || sending) return
    const userMessage = { id: makeId(), role: 'user', content }
    const history = [...messages.filter((message) => message.id !== 'welcome'), userMessage]
      .slice(-10)
      .map(({ role, content: text }) => ({ role, content: text }))
    setMessages((current) => [...current, userMessage])
    setInput('')
    setError('')
    setSending(true)
    try {
      const data = await apiFetch('/api/v1/assistant/chat', { method: 'POST', body: { messages: history } })
      if (!data.answer) throw new Error('No answer was returned.')
      setMessages((current) => [...current, { id: makeId(), role: 'assistant', content: data.answer }])
    } catch {
      setError(isBangla
        ? 'এই মুহূর্তে AI-তে সংযোগ করা যাচ্ছে না। WhatsApp-এ Belal-এর সঙ্গে কথা বলুন।'
        : 'BelalWeb AI is unavailable right now. You can contact Belal on WhatsApp instead.')
    } finally {
      setSending(false)
    }
  }

  return <div className="belal-ai">
    {open && <section className="belal-ai__panel" role="dialog" aria-modal="false" aria-label="BelalWeb AI chat">
      <header className="belal-ai__header">
        <span className="belal-ai__avatar"><Bot size={19} /></span>
        <div className="belal-ai__identity"><strong>BelalWeb AI</strong><span>{isBangla ? 'MERN ও প্রজেক্ট সহকারী' : 'MERN & project assistant'}</span></div>
        <button type="button" className="belal-ai__close" onClick={() => setOpen(false)} aria-label={isBangla ? 'চ্যাট বন্ধ করুন' : 'Close chat'}><X size={17} /></button>
      </header>
      <div className="belal-ai__messages" aria-live="polite" aria-relevant="additions text">
        {messages.map((message) => <article key={message.id} className={`belal-ai__message belal-ai__message--${message.role}`}>
          {message.role === 'assistant' && <span className="belal-ai__message-icon"><Sparkles size={13} /></span>}
          <p>{message.content}</p>
        </article>)}
        {messages.length === 1 && <div className="belal-ai__suggestions">{suggestions.map((question) => <button type="button" key={question} onClick={() => sendMessage(question)}>{question}</button>)}</div>}
        {sending && <div className="belal-ai__typing" role="status" aria-label={isBangla ? 'উত্তর তৈরি হচ্ছে' : 'Generating an answer'}><i /><i /><i /></div>}
        {error && <div className="belal-ai__error" role="alert"><p>{error}</p><a href={site.whatsappLink} target="_blank" rel="noreferrer">{isBangla ? 'WhatsApp-এ কথা বলুন' : 'Chat on WhatsApp'}</a></div>}
        <div ref={endRef} />
      </div>
      <form className="belal-ai__composer" onSubmit={(event) => { event.preventDefault(); sendMessage() }}>
        <input value={input} onChange={(event) => setInput(event.target.value)} maxLength={2000} placeholder={isBangla ? 'MERN নিয়ে কিছু জিজ্ঞাসা করুন…' : 'Ask anything about MERN…'} aria-label={isBangla ? 'আপনার প্রশ্ন' : 'Your question'} />
        <button type="submit" disabled={!input.trim() || sending} aria-label={isBangla ? 'প্রশ্ন পাঠান' : 'Send question'}><Send size={16} /></button>
      </form>
      <div className="belal-ai__footnote">
        <p>{isBangla ? <>BelalWeb AI ভুল করতে পারে। সঠিক তথ্যের জন্য <a href={site.whatsappLink} target="_blank" rel="noreferrer">BelalWebCreation-এর সঙ্গে সরাসরি যোগাযোগ করুন</a>।</> : <>BelalWeb AI may make mistakes. For accurate information, please <a href={site.whatsappLink} target="_blank" rel="noreferrer">contact BelalWebCreation directly</a>.</>}</p>
        <small>{isBangla ? 'বার্তা AI provider-এ যায়। পাসওয়ার্ড বা API key দেবেন না।' : 'Messages go to the AI provider. Don’t share passwords or API keys.'}</small>
      </div>
    </section>}
    <button type="button" className={'belal-ai__launcher' + (open ? ' is-open' : '')} onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-label={open ? (isBangla ? 'BelalWeb AI বন্ধ করুন' : 'Close BelalWeb AI') : (isBangla ? 'BelalWeb AI-কে প্রশ্ন করুন' : 'Ask BelalWeb AI')}>
      {open ? <X size={20} /> : <><Bot size={24} /><span className="belal-ai__launcher-badge">AI</span></>}
    </button>
  </div>
}
