import React, { Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import './index.css'
import PortalApp from './portal/PortalApp.jsx'
// /admin is code-split so public visitors never download the dashboard bundle.
const AdminApp = lazy(() => import('./admin/AdminApp.jsx'))
const path = location.pathname.replace(/\/$/, '') || '/'
const isAdmin = path === '/admin'
const isPortal = path === '/login' || path === '/signup' || path === '/client' || path.startsWith('/client/') || path === '/coworker' || path.startsWith('/coworker/')
createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      {isAdmin
        ? <Suspense fallback={<p style={{ padding: 24, fontFamily: 'system-ui' }}>Loading admin…</p>}><AdminApp /></Suspense>
        : isPortal ? <PortalApp /> : <App />}
    </ErrorBoundary>
  </React.StrictMode>)
