import { useEffect, useState } from 'react'

function safePreviewUrl(value) {
  try {
    const url = new URL(value)
    return ['https:', 'http:'].includes(url.protocol) ? url.href : ''
  } catch { return '' }
}

export default function ProjectSitePreview({ src, title, interactive = false, className = '', loading = 'lazy' }) {
  const url = safePreviewUrl(src)
  // External sites need their own origin for client APIs; same-origin frames stay more restricted.
  const frameSandbox = url && new URL(url).origin !== window.location.origin
    ? 'allow-forms allow-scripts allow-same-origin'
    : 'allow-forms allow-scripts'
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [url])

  return <div className={`project-site-preview ${interactive ? 'project-site-preview--interactive' : ''} ${className}`}>
    <div className="project-site-preview__fallback" aria-hidden="true">
      <span className="project-site-preview__fallback-mark">BW</span>
      <span>{title || 'Project preview'}</span>
      <small>{url ? new URL(url).hostname : 'Add a live project URL'}</small>
    </div>
    {url && !failed && <iframe
      title={`${title || 'Project'} live website preview`}
      src={url}
      loading={loading}
      sandbox={frameSandbox}
      referrerPolicy="strict-origin-when-cross-origin"
      tabIndex={interactive ? 0 : -1}
      scrolling={interactive ? 'yes' : 'no'}
      onError={() => setFailed(true)}
    />}
    {failed && <div className="project-site-preview__blocked">This project site does not allow an embedded preview.</div>}
  </div>
}
