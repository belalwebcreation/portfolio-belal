import { Component, useState } from 'react'
import World3D from './World3D'

// Loaded lazily (React.lazy in GameHome) only when Play Mode is clicked, so
// three.js / R3F never download for the default 2.5D hero. Lite/2.5D stays
// the fallback for every failure path below.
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
  const [boundaryFailed, setBoundaryFailed] = useState(false)
  // Bumping the attempt remounts the boundary + canvas from scratch, which
  // is the reliable recovery after a lost WebGL context on mobile GPUs.
  const [attempt, setAttempt] = useState(0)
  const bn = lang === 'bn'
  const retry = () => {
    setContextLost(false)
    setBoundaryFailed(false)
    setAttempt((value) => value + 1)
  }
  const fallback = (
    <div className="gw-play-fallback" role="alert">
      <p>
        {bn
          ? '3D Play Mode এই ডিভাইসে চালু করা যায়নি। 2.5D হিরোতেই সব কাজ দেখা যাবে।'
          : '3D Play Mode could not start on this device. Everything is still available in the 2.5D hero.'}
      </p>
      <button type="button" className="gw-button gw-button--lime" onClick={retry}>
        {bn ? 'আবার চেষ্টা করুন' : 'Try again'}
      </button>
      <button type="button" className="gw-button gw-button--lime" onClick={onExit}>
        {bn ? '2.5D হিরোতে ফিরুন' : 'Back to the 2.5D hero'}
      </button>
    </div>
  )
  return (
    <>
      {/* Context lost but the boundary is fine: show the fallback while the
          canvas stays mounted (hidden) so a webglcontextrestored event can
          still arrive and bring Play Mode back without a remount. */}
      {contextLost && !boundaryFailed && fallback}
      <CanvasBoundary
        key={attempt}
        fallback={fallback}
        onFail={() => setBoundaryFailed(true)}
      >
        <div
          className="gw-play-canvas"
          style={contextLost ? { display: 'none' } : undefined}
          aria-hidden={contextLost || undefined}
          onContextLostCapture={(event) => {
            // preventDefault is what allows the browser to restore later.
            event.preventDefault()
            setContextLost(true)
          }}
          onContextRestoredCapture={() => setContextLost(false)}
        >
          <World3D lang={lang} {...worldProps} />
        </div>
      </CanvasBoundary>
    </>
  )
}
