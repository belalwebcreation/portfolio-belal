import { Component } from 'react'

// Root-level safety net: a render crash must show a recoverable message,
// never a blank page. Inline styles so it renders even if CSS fails.
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { failed: false }
  }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error) {
    console.error('Page render failed:', error)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, fontFamily: 'system-ui, sans-serif', background: '#F5F7FB', color: '#0f172a' }}>
        <div style={{ maxWidth: 440, width: '100%', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 28, boxShadow: '0 10px 30px rgba(15,23,42,.08)' }}>
          <p style={{ margin: 0, fontSize: 12, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#e11d48' }}>Something went wrong</p>
          <h1 style={{ margin: '10px 0 0', fontSize: 22 }}>This page could not load</h1>
          <p style={{ margin: '10px 0 0', fontSize: 14, lineHeight: 1.6, color: '#64748b' }}>
            Reload the page to try again. If it keeps happening, sign in again from the website.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 20 }}>
            <button type="button" onClick={() => location.reload()}
              style={{ border: 0, borderRadius: 999, padding: '10px 18px', fontWeight: 700, cursor: 'pointer', background: '#0f2a43', color: '#fff' }}>
              Reload page
            </button>
            <a href="/" style={{ borderRadius: 999, padding: '10px 18px', fontWeight: 700, color: '#0f2a43', border: '1px solid #cbd5e1', textDecoration: 'none' }}>
              Back to website
            </a>
          </div>
        </div>
      </div>
    )
  }
}
