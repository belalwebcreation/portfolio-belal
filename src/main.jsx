import React, { Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import './index.css'
import PortalApp from './portal/PortalApp.jsx'
// /admin is code-split so public visitors never download the dashboard bundle.
const AdminApp = lazy(() => import('./admin/AdminApp.jsx'))
const path = location.pathname.replace(/\/$/, '') || '/'
// Friendly alias: /my-projects opens the client portal project list.
if (path === '/my-projects') location.replace('/client#my-projects')
const isAdmin = path === '/admin'
const isPortal = path === '/login' || path === '/signup' || path === '/client' || path.startsWith('/client/') || path === '/coworker' || path.startsWith('/coworker/')
const isHome = path === '/'
function NotFound() {
  return (
    <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', background: '#050D18', color: '#EAF3F8', fontFamily: 'system-ui,sans-serif', padding: 24, textAlign: 'center' }}>
      <div>
        <p style={{ color: '#D6F35B', fontWeight: 800, letterSpacing: '.14em' }}>404</p>
        <h1 style={{ margin: '8px 0' }}>Page not found · পেজটি পাওয়া যায়নি</h1>
        <p style={{ color: '#A8B8C8' }}>The address may be mistyped. · ঠিকানাটি ভুল হতে পারে।</p>
        <a href="/" style={{ color: '#050D18', background: '#D6F35B', padding: '12px 22px', borderRadius: 999, fontWeight: 800, textDecoration: 'none', display: 'inline-block', marginTop: 12 }}>Back to portfolio · হোমে ফিরুন</a>
      </div>
    </main>
  )
}
// Every other public path (including '/') is the single realistic 3D earth
// home. There is no classic/flat mode.
createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      {isAdmin
        ? <Suspense fallback={<p style={{ padding: 24, fontFamily: 'system-ui' }}>Loading admin…</p>}><AdminApp /></Suspense>
        : isPortal ? <PortalApp /> : isHome ? <App /> : <NotFound />}
    </ErrorBoundary>
  </React.StrictMode>)
