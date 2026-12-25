import React, { Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './index.css'
// /admin is code-split so public visitors never download the dashboard bundle.
const AdminApp = lazy(() => import('./admin/AdminApp.jsx'))
const isAdmin = location.pathname.replace(/\/$/, '') === '/admin'
createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {isAdmin
      ? <Suspense fallback={<p style={{ padding: 24, fontFamily: 'system-ui' }}>Loading admin…</p>}><AdminApp /></Suspense>
      : <App />}
  </React.StrictMode>)
