import { Component, useState } from 'react'
import World3D from './World3D'

// Loaded lazily (React.lazy in GameHome) only when Play Mode is clicked, so
// three.js / R3F never download for the default 2.5D hero.
class CanvasBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { failed: false }
  }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch() {
    if (this.props.onFail) this.props.onFail()
  }

  render() {
    if (this.state.failed) return this.props.fallback
    return this.props.children
  }
}

export default function PlayWorld({ lang = 'bn', onExit, ...worldProps }) {
  const [contextLost, setContextLost] = useState(false)
  const bn = lang === 'bn'
  const fallback = (
    <div className="gw-play-fallback" role="alert">
      <p>
        {bn
          ? '3D Play Mode এই ডিভাইসে চালু করা যায়নি। 2.5D হিরোতেই সব কাজ দেখা যাবে।'
          : '3D Play Mode could not start on this device. Everything is still available in the 2.5D hero.'}
      </p>
      <button type="button" className="gw-button gw-button--lime" onClick={onExit}>
        {bn ? '2.5D হিরোতে ফিরুন' : 'Back to the 2.5D hero'}
      </button>
    </div>
  )
  if (contextLost) return fallback
  return (
    <CanvasBoundary fallback={fallback} onFail={() => setContextLost(true)}>
      <div
        className="gw-play-canvas"
        onContextLostCapture={(event) => {
          event.preventDefault()
          setContextLost(true)
        }}
      >
        <World3D lang={lang} {...worldProps} />
      </div>
    </CanvasBoundary>
  )
}
