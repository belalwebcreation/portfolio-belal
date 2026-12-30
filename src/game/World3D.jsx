import { Component, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import {
  CameraControls, ContactShadows, Environment, Float, Lightformer,
  RoundedBox, Sparkles, useGLTF,
} from '@react-three/drei'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { useGameStore } from './store.js'

/*
 * Emerald island campus — earth mode is THE mode (no dual mode, no Play
 * Mode toggle on home): a Google-Earth-style camera (left-drag pan,
 * right/ctrl-drag tilt+orbit, wheel/pinch zoom-to-cursor, touch pan +
 * two-finger dolly/tilt, click a landmark to fly to its zone,
 * double-click to fly to that point, parabolic fly-to arcs cancelled
 * instantly by grabbing the camera). The legacy zone-damped CameraRig +
 * rover code stays only as a harmless fallback if earthMode is ever
 * passed false; the rover is hidden and inert in earth mode.
 *
 * Rendering: ACES tone mapping (renderer, or the postprocessing
 * ToneMapping effect when the composer is on — never both), local
 * Lightformer Environment (no external HDR), quality-gated Bloom +
 * Vignette, GLSL waterfall + fresnel plasma reactor core, drifting mist,
 * sculpted displaced island rock, instanced trees/rocks/lanterns, and an
 * FPS governor that steps DPR down before frames drop. Point lights are
 * capped at 4 (high) / 2 (medium) / 1 (low); shadow maps run on high
 * only, ContactShadows grounds medium, low gets neither.
 *
 * GLB slots (docs/GLB-ASSETS.md): drop /models/{island-base,arch-gate,
 * monitor-pedestal,pine-tree,contact-tower}.glb into public/models/ and
 * each replaces its procedural fallback automatically; absent files keep
 * the procedural scene. No external downloads otherwise (CSP/offline
 * safe): labels/screens are locally generated CanvasTextures (system
 * fonts), the only loaded image is same-origin /profile.jpg (canvas
 * fallback), plus project thumbnails / coworker avatars when the API
 * provides them. drei Html and drei Text are intentionally NOT used
 * (Text fetches a font).
 *
 * Default export is the full <Canvas> wrapper; the parent owns the HUD
 * and any WebGL error fallback. Props: earthMode (default true),
 * onUserInteract (user grabbed/wheeled the earth camera), onZoneClick
 * (landmark click/double-click flew to that zone), onSelectProject /
 * onSelectCoworker (monitor / coworker click, unchanged). Fly-to can
 * also be driven from the HUD via useGameStore.requestFly(zone, point?)
 * — Reset is requestFly('home').
 */

const EMERALD = '#173B2F'
const DEEP = '#0B241C'
const LIME = '#D6F35B'
const GOLD = '#C9A86A'
const CREAM = '#F4EFE3'
const ISLAND_R = 36

export const GAME_ZONES = ['home', 'projects', 'services', 'skills', 'journey', 'team', 'blog', 'contact']

const ZONE_VIEWS = {
  home: { pos: [0, 7.5, 37], target: [0, 3.2, 19] },
  projects: { pos: [-15, 9.5, 27], target: [-15, 2, 7] },
  services: { pos: [15, 9.5, 26], target: [15, 2.6, 7] },
  skills: { pos: [0, 10, 17], target: [0, 3, -2] },
  journey: { pos: [-15, 9.5, 3], target: [-15, 2.4, -15] },
  team: { pos: [15, 9.5, 3], target: [15, 2, -14] },
  blog: { pos: [-10, 7.5, -11], target: [-10, 2, -25] },
  contact: { pos: [10, 9.5, -9], target: [10, 5, -25] },
}

const ZONE_CENTERS = {
  home: [0, 20], projects: [-15, 8], services: [15, 8], skills: [0, -2],
  journey: [-15, -15], team: [15, -14], blog: [-10, -25], contact: [10, -25],
}

const ZONE_LABELS = {
  home: { en: 'Home Gate', bn: 'হোম গেট' },
  projects: { en: 'Projects Plaza', bn: 'প্রজেক্ট প্লাজা' },
  services: { en: 'Services', bn: 'সেবাসমূহ' },
  skills: { en: 'Skills Reactor', bn: 'দক্ষতা রিঅ্যাক্টর' },
  journey: { en: 'Journey Bridge', bn: 'যাত্রার সেতু' },
  team: { en: 'Team Lounge', bn: 'টিম লাউঞ্জ' },
  blog: { en: 'Blog & Reviews', bn: 'ব্লগ ও রিভিউ' },
  contact: { en: 'Contact Tower', bn: 'যোগাযোগ টাওয়ার' },
}

// camera-controls ACTION bit flags (values from the library; spelled out
// here so we don't import the transitive dependency directly).
const ACTION = {
  ROTATE: 1, TRUCK: 2, DOLLY: 16,
  TOUCH_TRUCK: 128, TOUCH_DOLLY_ROTATE: 32768,
}

// Invisible earth-mode click targets per zone: a ground plane over the
// zone pad plus a vertical back plane behind the landmark, so clicking
// the landmark (or its pad) flies there from any orbit angle. Sizes are
// [width, depth, backPlaneHeight] in world units around ZONE_CENTERS.
const ZONE_HIT = {
  home: [17, 13, 9.5],
  projects: [19, 17, 6],
  services: [19, 14, 7.5],
  skills: [14, 14, 8.5],
  journey: [23, 9, 6.5],
  team: [19, 13, 6],
  blog: [13, 11, 7],
  contact: [11, 11, 14.5],
}

const smoothstep = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k) }

// True when a click ray also passes through a monitor / coworker / skill
// node (marked userData.interactive): those keep their own click and the
// zone hit plane behind/in front of them must not also fly.
function hitsInteractive(event) {
  return (event.intersections || []).some((hit) => {
    let object = hit.object
    while (object) {
      if (object.userData?.interactive) return true
      object = object.parent
    }
    return false
  })
}

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

const t = (value, lang) => {
  if (value == null) return ''
  if (typeof value === 'string') return value
  return value[lang] ?? value.en ?? value.bn ?? ''
}

const hostOf = (url) => {
  if (!url) return ''
  try { return new URL(url).hostname.replace(/^www\./, '') } catch { return String(url).replace(/^https?:\/\//, '').split('/')[0] }
}

const initialsOf = (name) => String(name || 'BW').trim().split(/\s+/).slice(0, 2)
  .map((p) => p[0]?.toUpperCase()).join('') || 'BW'

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

function dampAngle(current, target, lambda, dt) {
  let diff = (target - current) % (Math.PI * 2)
  if (diff > Math.PI) diff -= Math.PI * 2
  if (diff < -Math.PI) diff += Math.PI * 2
  return current + diff * (1 - Math.exp(-lambda * dt))
}

const setPointer = (on) => { document.body.style.cursor = on ? 'pointer' : '' }

// Deterministic 0..1 hash so sculpted/scattered geometry is stable per load.
const hash1 = (n) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return v - Math.floor(v)
}

/* ------------------------------------------------------------------ */
/* Canvas textures (all labels/screens; no font downloads)             */
/* ------------------------------------------------------------------ */

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return { canvas, ctx: canvas.getContext('2d'), texture }
}

/* Fake bloom: one shared radial-gradient sprite texture, additive blending.
 * Selective (lanterns, reactor, beacon, path nodes) instead of a full-screen
 * postprocessing pass, so low-end GPUs keep their frame rate. */
let glowTextureCache = null
function glowTexture() {
  if (glowTextureCache) return glowTextureCache
  const made = makeCanvas(128, 128)
  const grad = made.ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.25, 'rgba(255,255,255,0.55)')
  grad.addColorStop(0.6, 'rgba(255,255,255,0.16)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  made.ctx.fillStyle = grad
  made.ctx.fillRect(0, 0, 128, 128)
  made.texture.needsUpdate = true
  glowTextureCache = made.texture
  return glowTextureCache
}

let scanlineTextureCache = null
function scanlineTexture() {
  if (scanlineTextureCache) return scanlineTextureCache
  const made = makeCanvas(64, 64)
  made.ctx.clearRect(0, 0, 64, 64)
  made.ctx.fillStyle = 'rgba(214,243,91,0.55)'
  made.ctx.fillRect(0, 0, 64, 3)
  made.ctx.fillStyle = 'rgba(255,255,255,0.18)'
  made.ctx.fillRect(0, 30, 64, 2)
  made.texture.wrapS = THREE.RepeatWrapping
  made.texture.wrapT = THREE.RepeatWrapping
  made.texture.repeat.set(1, 5)
  made.texture.needsUpdate = true
  scanlineTextureCache = made.texture
  return scanlineTextureCache
}

function PulsingGlow({ position, color, scale, opacity, phase }) {
  const ref = useRef(null)
  useFrame(({ clock }) => {
    if (!ref.current) return
    const wave = Math.sin(clock.elapsedTime * 2.2 + phase)
    const size = scale * (1 + wave * 0.13)
    ref.current.scale.set(size, size, 1)
    ref.current.material.opacity = opacity * (0.85 + wave * 0.15)
  })
  return (
    <sprite ref={ref} position={position} scale={[scale, scale, 1]} raycast={() => null}>
      <spriteMaterial map={glowTexture()} color={color} transparent opacity={opacity}
        blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </sprite>
  )
}

// pulse=0 renders a static sprite with no per-frame callback at all.
function GlowSprite({ position = [0, 0, 0], color = LIME, scale = 2, opacity = 0.5, dark = true, pulse = 0 }) {
  const effective = opacity * (dark ? 1 : 0.3) // additive washes out in daylight
  if (pulse) return <PulsingGlow position={position} color={color} scale={scale} opacity={effective} phase={pulse} />
  return (
    <sprite position={position} scale={[scale, scale, 1]} raycast={() => null}>
      <spriteMaterial map={glowTexture()} color={color} transparent opacity={effective}
        blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </sprite>
  )
}

/* One draw call for a whole scatter (trees, rocks, lanterns, tufts).
 * items: [{ position, rotation?, scale (number|[x,y,z]), color? }] */
function InstancedMeshes({ items, castShadow = false, receiveShadow = false, children }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const matrix = new THREE.Matrix4()
    const quat = new THREE.Quaternion()
    const euler = new THREE.Euler()
    const pos = new THREE.Vector3()
    const scl = new THREE.Vector3()
    const col = new THREE.Color()
    items.forEach((item, i) => {
      const r = item.rotation || [0, 0, 0]
      euler.set(r[0], r[1], r[2])
      quat.setFromEuler(euler)
      pos.set(item.position[0], item.position[1], item.position[2])
      if (Array.isArray(item.scale)) scl.set(item.scale[0], item.scale[1], item.scale[2])
      else scl.set(item.scale, item.scale, item.scale)
      matrix.compose(pos, quat, scl)
      mesh.setMatrixAt(i, matrix)
      if (item.color) mesh.setColorAt(i, col.set(item.color))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [items])
  if (!items.length) return null
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]}
      castShadow={castShadow} receiveShadow={receiveShadow} frustumCulled={false}>
      {children}
    </instancedMesh>
  )
}

/* ------------------------------------------------------------------ */
/* GLB slots: optional same-origin models replacing procedural parts.   */
/* Each slot HEAD-probes /models/{name}.glb once (promise cached for    */
/* the page lifetime, shared by every instance). The SPA fallback       */
/* (_redirects /* -> index.html) answers 200 text/html for missing      */
/* files, so a probe only counts as present when the content type is   */
/* a binary model type — absent/corrupt models keep the procedural     */
/* fallback, never crash, and never retry in a loop. Draco decoding    */
/* is enabled only when a local /draco/ decoder exists (drei's default */
/* is a CDN path, which would be an external fetch); meshopt decoding  */
/* is bundled locally and always on. See docs/GLB-ASSETS.md.           */
/* ------------------------------------------------------------------ */

const glbProbeCache = new Map()
function probeAsset(url, binaryTypes) {
  if (!glbProbeCache.has(url)) {
    glbProbeCache.set(url, fetch(url, { method: 'HEAD' })
      .then((res) => {
        if (!res.ok) return false
        const type = (res.headers.get('content-type') || '').toLowerCase()
        return binaryTypes.some((t) => type.includes(t))
      })
      .catch(() => false))
  }
  return glbProbeCache.get(url)
}
const probeGlb = (name) => probeAsset(`/models/${name}.glb`, ['model/gltf-binary', 'application/octet-stream'])
const probeDraco = () => probeAsset('/draco/draco_decoder.wasm', ['application/wasm', 'application/octet-stream'])

// null = still probing, false = absent, { draco } = present.
function useGlbProbe(name) {
  const [state, setState] = useState(null)
  useEffect(() => {
    let alive = true
    probeGlb(name).then((present) => {
      if (!alive) return
      if (!present) { setState(false); return }
      probeDraco().then((draco) => { if (alive) setState({ draco }) })
    })
    return () => { alive = false }
  }, [name])
  return state
}

class GlbErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { failed: false } }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { /* corrupt model: procedural fallback stays */ }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

function GlbModel({ name, draco }) {
  const { scene } = useGLTF(`/models/${name}.glb`, draco ? '/draco/' : false, true)
  // Clone per instance (monitor pedestals x12, pines x18 share one load).
  const clone = useMemo(() => {
    const copy = scene.clone(true)
    copy.traverse((object) => {
      if (object.isMesh) { object.castShadow = true; object.receiveShadow = true }
    })
    return copy
  }, [scene])
  return <primitive object={clone} />
}

/* Renders the GLB when present, otherwise (and while probing/loading)
 * the procedural fallback children, so the scene never blanks. Extra
 * props go to the wrapping group (position/rotation/scale). */
function GlbSlot({ name, children, ...groupProps }) {
  const probe = useGlbProbe(name)
  if (!probe) return <group {...groupProps}>{children}</group>
  return (
    <group {...groupProps}>
      <GlbErrorBoundary fallback={children}>
        <Suspense fallback={children}>
          <GlbModel name={name} draco={probe.draco} />
        </Suspense>
      </GlbErrorBoundary>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* GLSL shader materials (waterfall foam + reactor plasma). Raw        */
/* ShaderMaterial: no tone-mapping chunk, so foam/plasma highlights    */
/* can exceed 1.0 and feed the Bloom luminance threshold.              */
/* ------------------------------------------------------------------ */

const NOISE_GLSL = `
  float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
               mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0; float a = 0.55;
    for (int i = 0; i < 3; i++) { v += a * vnoise(p); p = p * 2.03 + 11.7; a *= 0.5; }
    return v;
  }
`

function makeWaterfallMaterial({ opacity, additive }) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: opacity },
      uDeep: { value: new THREE.Color('#2E7D5B') },
      uFoam: { value: new THREE.Color('#EFFFF4') },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uDeep;
      uniform vec3 uFoam;
      varying vec2 vUv;
      ${NOISE_GLSL}
      void main() {
        // Streaks stretched vertically, scrolling down (uv.y 1 = top).
        float flow = fbm(vec2(vUv.x * 16.0, vUv.y * 2.4 + uTime * 1.35));
        float strands = fbm(vec2(vUv.x * 42.0, vUv.y * 1.2 + uTime * 2.1));
        float foam = smoothstep(0.52, 0.85, flow * 0.65 + strands * 0.45);
        // Fade side edges, keep the lip bright, dissolve at the plunge.
        float edge = smoothstep(0.0, 0.28, vUv.x) * (1.0 - smoothstep(0.72, 1.0, vUv.x));
        float vertical = smoothstep(0.0, 0.34, vUv.y) * (0.55 + 0.45 * vUv.y);
        float alpha = edge * vertical * (0.28 + 0.72 * foam) * uOpacity;
        vec3 color = mix(uDeep, uFoam, foam);
        color *= 0.85 + foam * 0.9; // foam highlights cross the bloom threshold
        gl_FragColor = vec4(color, alpha);
      }`,
  })
}

function makePlasmaMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1 },
      uDeep: { value: new THREE.Color('#0E4A32') },
      uMid: { value: new THREE.Color('#7ED957') },
      uHot: { value: new THREE.Color('#F4FFE0') },
      uRim: { value: new THREE.Color('#D6F35B') },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        vNormal = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uDeep;
      uniform vec3 uMid;
      uniform vec3 uHot;
      uniform vec3 uRim;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocal;
      ${NOISE_GLSL}
      void main() {
        vec3 n = normalize(vNormal);
        float fresnel = pow(1.0 - abs(dot(n, normalize(vViewDir))), 2.2);
        // Plasma churn sampled on the sphere surface, drifting over time.
        float churn = fbm(vLocal.xy * 2.6 + vec2(uTime * 0.22, -uTime * 0.31)
          + fbm(vLocal.zy * 2.2 - uTime * 0.18) * 1.6);
        float veins = smoothstep(0.55, 0.92, churn);
        vec3 color = mix(uDeep, uMid, smoothstep(0.25, 0.75, churn));
        color = mix(color, uHot, veins * 0.85);
        color += uRim * fresnel * 1.35; // fresnel shell feeds bloom
        gl_FragColor = vec4(color * uIntensity, 1.0);
      }`,
  })
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function wrapLines(ctx, text, maxWidth, maxLines) {
  const words = String(text || '').split(/\s+/).filter(Boolean)
  const lines = []
  let line = ''
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line)
      line = word
      if (lines.length === maxLines) break
    } else line = next
  }
  if (line && lines.length < maxLines) lines.push(line)
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/…?$/, '')}…`
  }
  return lines
}

const FONT = 'system-ui, "Segoe UI", Roboto, "Noto Sans Bengali", sans-serif'

function drawLabel(ctx, w, h, { title, sub, lines = [], accent = LIME }) {
  ctx.clearRect(0, 0, w, h)
  roundRect(ctx, 4, 4, w - 8, h - 8, Math.min(28, h * 0.18))
  ctx.fillStyle = 'rgba(9, 32, 24, 0.94)'
  ctx.fill()
  ctx.lineWidth = 4
  ctx.strokeStyle = GOLD
  ctx.stroke()
  ctx.textBaseline = 'top'
  // Compact layout for wide, short labels (beam sign, skill pills).
  if (h / w < 0.28) {
    let size = Math.round(h * (sub ? 0.4 : 0.46))
    ctx.font = `800 ${size}px ${FONT}`
    while (ctx.measureText(title).width > w - 64 && size > 20) {
      size -= 4
      ctx.font = `800 ${size}px ${FONT}`
    }
    ctx.fillStyle = CREAM
    if (sub) {
      ctx.textAlign = 'left'
      ctx.fillText(title, 32, h * 0.1)
      ctx.fillStyle = LIME
      ctx.font = `700 ${Math.round(h * 0.25)}px ${FONT}`
      ctx.fillText(wrapLines(ctx, sub, w - 64, 1)[0] || '', 32, h * 0.58)
    } else {
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(title, w / 2, h / 2 + 2)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
    }
    return
  }
  const basis = Math.min(h, w * 0.55)
  ctx.fillStyle = accent
  roundRect(ctx, 28, 24, 72, 10, 5)
  ctx.fill()
  let titleSize = Math.round(basis * 0.24)
  ctx.font = `800 ${titleSize}px ${FONT}`
  while (ctx.measureText(title).width > (w - 56) * 1.7 && titleSize > 30) {
    titleSize -= 4
    ctx.font = `800 ${titleSize}px ${FONT}`
  }
  ctx.fillStyle = CREAM
  let y = 48
  for (const line of wrapLines(ctx, title, w - 56, 2)) {
    ctx.fillText(line, 28, y)
    y += titleSize * 1.18
  }
  if (sub) {
    ctx.fillStyle = LIME
    ctx.font = `700 ${Math.round(basis * 0.15)}px ${FONT}`
    for (const line of wrapLines(ctx, sub, w - 56, 1)) { ctx.fillText(line, 28, y + 2); y += basis * 0.19 }
  }
  ctx.fillStyle = 'rgba(244,239,227,0.85)'
  ctx.font = `500 ${Math.round(basis * 0.105)}px ${FONT}`
  for (const item of lines.slice(0, 3)) {
    for (const line of wrapLines(ctx, `\u2022 ${item}`, w - 56, 2)) {
      if (y > h - basis * 0.16) return
      ctx.fillText(line, 28, y + 6)
      y += basis * 0.135
    }
  }
}

function useLabelTexture({ title, sub, lines, accent, w = 640, h = 320 }) {
  const key = [title, sub, (lines || []).join('|'), accent, w, h].join('::')
  const texture = useMemo(() => {
    const made = makeCanvas(w, h)
    drawLabel(made.ctx, w, h, { title, sub, lines, accent })
    made.texture.needsUpdate = true
    return made.texture
  }, [key])
  useEffect(() => () => texture.dispose(), [texture])
  return texture
}

function LabelPlane({ title, sub, lines, accent, width = 4, height = 2, position, rotation, opacity = 1 }) {
  const texture = useLabelTexture({ title, sub, lines, accent, w: 640, h: Math.round(640 * height / width) })
  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={texture} transparent opacity={opacity} toneMapped={false} />
    </mesh>
  )
}

// Sign heights stagger per zone so labels never line up/overlap at the
// initial framing; labels billboard around Y, shrink and fade with
// camera distance, and only the active (or nearest) zone is full
// opacity — distant signs stay as quiet wayfinding, not a wall of text.
const SIGN_HEIGHTS = {
  home: 1.9, projects: 2.35, services: 2.0, skills: 2.5,
  journey: 2.1, team: 2.4, blog: 1.95, contact: 2.3,
}

function ZoneSign({ zone, lang, position, rotationY = 0 }) {
  const label = ZONE_LABELS[zone]
  const activeZone = useGameStore((state) => state.zone)
  const groupRef = useRef(null)
  const boardRef = useRef(null)
  const materialRef = useRef(null)
  const worldPos = useMemo(() => new THREE.Vector3(), [])
  const texture = useLabelTexture({ title: t(label, lang), w: 640, h: 198 })
  const height = SIGN_HEIGHTS[zone] || 2.1
  useFrame(({ camera }) => {
    const group = groupRef.current
    const board = boardRef.current
    const material = materialRef.current
    if (!group || !board || !material) return
    group.getWorldPosition(worldPos)
    const dist = camera.position.distanceTo(worldPos)
    // Billboard around Y so a sign is never seen edge/back-on.
    board.rotation.y = Math.atan2(
      camera.position.x - worldPos.x, camera.position.z - worldPos.z,
    ) - group.rotation.y
    // Smaller with distance (never billboard-huge up close either).
    const scale = clamp(30 / Math.max(dist, 1), 0.55, 1)
    board.scale.setScalar(scale)
    // Fade far signs; active zone stays readable, others cap lower.
    const near = clamp((58 - dist) / 30, 0, 1) // 1 at <=28, 0 at >=58
    const cap = zone === activeZone ? 1 : 0.62
    material.opacity = 0.14 + near * (cap - 0.14)
  })
  return (
    <group ref={groupRef} position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, height / 2 - 0.25, 0]}>
        <cylinderGeometry args={[0.06, 0.08, height - 0.5, 8]} />
        <meshStandardMaterial color={GOLD} roughness={0.45} metalness={0.55} />
      </mesh>
      <mesh ref={boardRef} position={[0, height, 0]}>
        <planeGeometry args={[2.55, 0.79]} />
        <meshBasicMaterial ref={materialRef} map={texture} transparent
          opacity={0.6} toneMapped={false} depthWrite={false} />
      </mesh>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Island, paths, nature                                               */
/* ------------------------------------------------------------------ */

function PathStrip({ from, to, dark }) {
  const dx = to[0] - from[0]
  const dz = to[1] - from[1]
  const length = Math.hypot(dx, dz)
  const angle = Math.atan2(dx, dz)
  return (
    <group position={[(from[0] + to[0]) / 2, 0, (from[1] + to[1]) / 2]} rotation={[0, angle, 0]}>
      <mesh position={[0, 0.045, 0]} receiveShadow>
        <boxGeometry args={[2.3, 0.09, length]} />
        <meshStandardMaterial color={dark ? '#123528' : '#8FAE94'} roughness={0.95} />
      </mesh>
      {[-1.08, 1.08].map((x) => (
        <mesh key={x} position={[x, 0.1, 0]}>
          <boxGeometry args={[0.09, 0.05, length]} />
          <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={dark ? 0.85 : 0.25} />
        </mesh>
      ))}
    </group>
  )
}

function ZonePad({ center, radius, scaleX = 1, dark, accent = LIME }) {
  return (
    <group position={[center[0], 0, center[1]]} scale={[scaleX, 1, 1]}>
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[radius, 40]} />
        <meshStandardMaterial color={dark ? '#1C4A38' : '#A9CFA9'} roughness={1} />
      </mesh>
      <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[radius - 0.16, radius, 48]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={dark ? 0.7 : 0.2} transparent opacity={0.9} />
      </mesh>
    </group>
  )
}

const TREES = [
  [-27, 16, 1.15], [-8, 27, 0.95], [9, 28, 1.25], [27, 17, 1], [-29, -2, 1.3],
  [29, -3, 1.15], [-26, -22, 1], [26, -23, 1.25], [0, -33, 1.1], [-19, 25, 0.85],
  [20, 25, 0.9], [-33, 7, 0.95], [33, 8, 1.05], [-6, 12, 0.8], [7, -11, 0.85],
  [-7, -18, 0.8], [24, -31, 0.95], [-24, -31, 0.9],
]
const LAMPS = [
  [-2.2, 15], [2.2, 10], [-8, 12.5], [8, 12.5], [-2.2, 4], [2.2, -7],
  [-8, -8], [8, -8], [-5, -20], [5, -20], [-13, 17], [13, 17],
]
const TREE_GREENS = ['#1E5B40', '#27734F', '#174A34', '#2E7D52', '#35875A']
const ROCK_TONES = ['#5F7263', '#4C5D52', '#6E7F68', '#3E4A42', '#7A8A72']

/* Layered trees (trunk + 3 foliage tiers, varied lean/scale/colour) and
 * lanterns, all instanced: ~10 draw calls instead of ~90. Positions are
 * unchanged, so zone layout, click targets and rover movement are untouched. */
function Nature({ dark, quality }) {
  const high = quality === 'high'
  // pine-tree.glb (when dropped in) replaces the instanced procedural
  // trees with one clone per TREES entry; absent = instanced as before.
  const pineProbe = useGlbProbe('pine-tree')
  const treeParts = useMemo(() => {
    const trunks = []
    const tierLow = []
    const tierMid = []
    const tierTop = []
    TREES.forEach(([x, z, s], i) => {
      const rot = hash1(i * 3 + 1) * Math.PI * 2
      const lean = (hash1(i * 3 + 2) - 0.5) * 0.09
      const broad = i % 3 === 1 // every third tree reads as broadleaf
      const wobble = 0.9 + hash1(i * 5 + 3) * 0.25
      trunks.push({
        position: [x, 0.75 * s, z], rotation: [0, rot, lean],
        scale: [s, s * (0.95 + hash1(i + 40) * 0.35), s], color: i % 2 ? '#5A4632' : '#4A3A2A',
      })
      tierLow.push({
        position: [x, (broad ? 1.95 : 2.15) * s, z], rotation: [0, rot, lean],
        scale: [s * wobble * (broad ? 1.22 : 1), s * (broad ? 0.8 : 1.1), s * wobble * (broad ? 1.22 : 1)],
        color: TREE_GREENS[i % TREE_GREENS.length],
      })
      tierMid.push({
        position: [x + (hash1(i + 60) - 0.5) * 0.8 * s, 2.9 * s, z + (hash1(i + 70) - 0.5) * 0.8 * s],
        rotation: [hash1(i + 80) * 0.6, rot * 1.7, 0],
        scale: [1.02 * s * wobble, 0.82 * s, 1.02 * s * wobble],
        color: TREE_GREENS[(i + 2) % TREE_GREENS.length],
      })
      tierTop.push({
        position: [x, (broad ? 3.55 : 3.85) * s, z], rotation: [0, rot * 0.6, lean * 1.6],
        scale: [s * (broad ? 0.72 : 0.6), s * (broad ? 0.7 : 1), s * (broad ? 0.72 : 0.6)],
        color: TREE_GREENS[(i + 1) % TREE_GREENS.length],
      })
    })
    return { trunks, tierLow, tierMid, tierTop }
  }, [])

  const lampParts = useMemo(() => ({
    posts: LAMPS.map(([x, z]) => ({ position: [x, 1.3, z], scale: 1, color: DEEP })),
    cores: LAMPS.map(([x, z], i) => ({
      position: [x, 2.75, z], scale: 1, color: i % 2 ? '#E8C98A' : '#E4FF8A',
    })),
    caps: LAMPS.map(([x, z]) => ({ position: [x, 3.04, z], scale: 1, color: EMERALD })),
  }), [])

  // Grass tufts + flower dots clustered at tree bases (never on paths/pads).
  const groundCover = useMemo(() => {
    if (quality === 'low') return { tufts: [], flowers: [] }
    const perTree = quality === 'high' ? 6 : 3
    const tufts = []
    const flowers = []
    TREES.forEach(([x, z, s], i) => {
      for (let j = 0; j < perTree; j += 1) {
        const a = hash1(i * 17 + j * 7) * Math.PI * 2
        const r = (1.25 + hash1(i * 19 + j * 11) * 1.15) * s
        tufts.push({
          position: [x + Math.cos(a) * r, 0.24, z + Math.sin(a) * r],
          rotation: [(hash1(i + j) - 0.5) * 0.35, a, (hash1(i * 2 + j) - 0.5) * 0.35],
          scale: [1, 0.75 + hash1(i * 23 + j) * 0.9, 1],
          color: TREE_GREENS[(i + j) % TREE_GREENS.length],
        })
        if (quality === 'high' && j % 2 === 0) {
          flowers.push({
            position: [x + Math.cos(a + 0.7) * r * 0.92, 0.3, z + Math.sin(a + 0.7) * r * 0.92],
            scale: 0.75 + hash1(i * 29 + j) * 0.7,
            color: [GOLD, CREAM, LIME][(i + j) % 3],
          })
        }
      }
    })
    return { tufts, flowers }
  }, [quality])

  // Scattered rocks: a rocky rim ring plus a few inland boulders kept clear
  // of every zone centre so pads and the rover route stay clean.
  const rocks = useMemo(() => {
    const list = []
    const rimCount = quality === 'low' ? 20 : quality === 'medium' ? 30 : 40
    for (let i = 0; i < rimCount; i += 1) {
      const a = (i / rimCount) * Math.PI * 2 + hash1(i * 7 + 5) * 0.14
      const r = 33.6 + hash1(i * 11 + 6) * 1.9
      const sc = 0.35 + hash1(i * 13 + 7) * 0.85
      list.push({
        position: [Math.cos(a) * r, sc * 0.32, Math.sin(a) * r],
        rotation: [hash1(i + 90) * 3, hash1(i + 91) * 3, hash1(i + 92) * 3],
        scale: [sc, sc * (0.55 + hash1(i + 93) * 0.5), sc * (0.8 + hash1(i + 94) * 0.5)],
        color: ROCK_TONES[i % ROCK_TONES.length],
      })
    }
    if (quality !== 'low') {
      const centers = Object.values(ZONE_CENTERS)
      for (let i = 0; i < 26 && list.length < rimCount + 14; i += 1) {
        const a = hash1(i * 31 + 15) * Math.PI * 2
        const r = 23 + hash1(i * 37 + 16) * 8.5
        const x = Math.cos(a) * r
        const z = Math.sin(a) * r
        if (centers.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 9.5)) continue
        const sc = 0.4 + hash1(i * 41 + 17) * 0.75
        list.push({
          position: [x, sc * 0.3, z],
          rotation: [hash1(i + 120) * 3, hash1(i + 121) * 3, 0],
          scale: [sc, sc * 0.62, sc * 0.9],
          color: ROCK_TONES[(i + 2) % ROCK_TONES.length],
        })
      }
    }
    return list
  }, [quality])

  return (
    <group>
      {pineProbe ? TREES.map(([x, z, scale], i) => (
        <GlbSlot key={`pine-${i}`} name="pine-tree"
          position={[x, 0, z]} rotation={[0, hash1(i * 3 + 1) * Math.PI * 2, 0]}
          scale={scale}>
          {null}
        </GlbSlot>
      )) : (
        <>
          <InstancedMeshes items={treeParts.trunks} castShadow={high}>
            <cylinderGeometry args={[0.16, 0.26, 1.5, 7]} />
            <meshStandardMaterial roughness={1} />
          </InstancedMeshes>
          <InstancedMeshes items={treeParts.tierLow} castShadow={high}>
            <coneGeometry args={[1.3, 2.3, 9]} />
            <meshStandardMaterial roughness={0.92} flatShading />
          </InstancedMeshes>
          <InstancedMeshes items={treeParts.tierMid} castShadow={high}>
            <icosahedronGeometry args={[1.08, 0]} />
            <meshStandardMaterial roughness={0.92} flatShading />
          </InstancedMeshes>
          <InstancedMeshes items={treeParts.tierTop} castShadow={high}>
            <coneGeometry args={[0.95, 1.9, 8]} />
            <meshStandardMaterial roughness={0.92} flatShading />
          </InstancedMeshes>
        </>
      )}
      <InstancedMeshes items={rocks} castShadow={high} receiveShadow={high}>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial roughness={1} flatShading />
      </InstancedMeshes>
      <InstancedMeshes items={groundCover.tufts}>
        <coneGeometry args={[0.17, 0.55, 5]} />
        <meshStandardMaterial roughness={1} flatShading />
      </InstancedMeshes>
      <InstancedMeshes items={groundCover.flowers}>
        <sphereGeometry args={[0.1, 8, 8]} />
        <meshStandardMaterial roughness={0.7} emissive="#FFFFFF" emissiveIntensity={dark ? 0.14 : 0.03} />
      </InstancedMeshes>

      {/* Lanterns: instanced post/core/cap + fake-bloom glow sprite each.
       * Only ONE real point light for the whole lantern field (high only);
       * the rest of the scene budget is reactor + home + beacon = 4 total. */}
      <InstancedMeshes items={lampParts.posts}>
        <cylinderGeometry args={[0.06, 0.09, 2.6, 6]} />
        <meshStandardMaterial roughness={0.55} metalness={0.45} />
      </InstancedMeshes>
      <InstancedMeshes items={lampParts.cores}>
        <sphereGeometry args={[0.24, 14, 14]} />
        <meshBasicMaterial toneMapped={false} />
      </InstancedMeshes>
      <InstancedMeshes items={lampParts.caps}>
        <coneGeometry args={[0.44, 0.32, 8]} />
        <meshStandardMaterial roughness={0.65} metalness={0.25} />
      </InstancedMeshes>
      {quality !== 'low' && LAMPS.map(([x, z], i) => (
        <GlowSprite key={`lamp-glow-${i}`} position={[x, 2.75, z]}
          color={i % 2 ? GOLD : LIME} scale={dark ? 2.5 : 1.7}
          opacity={dark ? 0.55 : 0.4} dark={dark} />
      ))}
      {high && (
        <pointLight position={[0, 3.4, 7]} intensity={dark ? 34 : 7} distance={19} decay={2} color="#E9F7A8" />
      )}

      {/* Floating satellite islets */}
      {[[-46, 2.5, 14, 1], [47, 4, 6, 1.25], [-42, 5, -24, 0.9], [44, 1.5, -28, 1.1], [0, 7, -52, 1.35]].map(([x, y, z, s], i) => (
        <Float key={`islet-${i}`} speed={1.1} rotationIntensity={0.08} floatIntensity={0.7}>
          <group position={[x, y, z]} scale={s}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[3.4, 24]} />
              <meshStandardMaterial color={dark ? '#1C4A38' : '#A9CFA9'} roughness={1} />
            </mesh>
            <mesh position={[0, -2.4, 0]} rotation={[Math.PI, 0.4 * i, 0]}>
              <coneGeometry args={[3, 4.8, 14, 3]} />
              <meshStandardMaterial color="#3E4A42" roughness={1} flatShading />
            </mesh>
            <mesh position={[0.6, 0.7, 0]}>
              <cylinderGeometry args={[0.14, 0.2, 1.4, 7]} />
              <meshStandardMaterial color="#5A4632" roughness={1} />
            </mesh>
            <mesh position={[0.6, 2, 0]}>
              <coneGeometry args={[1.15, 2.5, 9]} />
              <meshStandardMaterial color={TREE_GREENS[i % TREE_GREENS.length]} roughness={0.92} flatShading />
            </mesh>
            <mesh position={[0.6, 3.15, 0]}>
              <icosahedronGeometry args={[0.72, 0]} />
              <meshStandardMaterial color={TREE_GREENS[(i + 2) % TREE_GREENS.length]} roughness={0.92} flatShading />
            </mesh>
            <mesh position={[-1.2, 0.45, 0.6]}>
              <sphereGeometry args={[0.3, 12, 12]} />
              <meshBasicMaterial color={LIME} toneMapped={false} />
            </mesh>
            {quality !== 'low' && (
              <GlowSprite position={[-1.2, 0.45, 0.6]} color={LIME} scale={2.2} opacity={0.5} dark={dark} />
            )}
          </group>
        </Float>
      ))}
    </group>
  )
}

/* Pulsing glow nodes at path junctions — one useFrame for all of them. */
const PATH_NODES = [
  [0, 19], [0, 9], [0, -2], [-13, 10], [13, 10],
  [-13, -13], [13, -12], [-10, -25], [10, -25], [0, -25],
]
function PathNodes({ dark, quality }) {
  const sprites = useRef([])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    sprites.current.forEach((sprite, i) => {
      if (!sprite) return
      const wave = Math.sin(t * 2.4 - i * 0.85) // pulse travels node to node
      const size = (dark ? 2.1 : 1.5) * (1 + wave * 0.22)
      sprite.scale.set(size, size, 1)
      sprite.material.opacity = (dark ? 0.5 : 0.16) * (0.78 + wave * 0.22)
    })
  })
  return (
    <group>
      {PATH_NODES.map(([x, z], i) => (
        <group key={`node-${i}`} position={[x, 0.24, z]}>
          <mesh>
            <sphereGeometry args={[0.17, 12, 12]} />
            <meshStandardMaterial color={i % 2 ? GOLD : LIME} emissive={i % 2 ? GOLD : LIME}
              emissiveIntensity={dark ? 2 : 0.65} roughness={0.35} />
          </mesh>
          {quality !== 'low' && (
            <sprite ref={(el) => { sprites.current[i] = el }} scale={[2.1, 2.1, 1]} raycast={() => null}>
              <spriteMaterial map={glowTexture()} color={i % 2 ? GOLD : LIME} transparent
                opacity={dark ? 0.5 : 0.16} blending={THREE.AdditiveBlending}
                depthWrite={false} toneMapped={false} />
            </sprite>
          )}
        </group>
      ))}
    </group>
  )
}

/* Animated waterfalls off the island rim + drifting mist. GLSL foam
 * shader (scrolling fbm streaks, faded edges) shared by every fall —
 * two materials (body + additive core), one useFrame drives shader
 * time, foam rings and mist drift. Low quality keeps 2 falls, no mist. */
const WATERFALL_ANGLES = [-0.92, 1.12, -2.35]
function Waterfalls({ dark, quality }) {
  const foam = useRef([])
  const mistSprites = useRef([])
  const materials = useMemo(() => ({
    body: makeWaterfallMaterial({ opacity: 0.85, additive: false }),
    core: makeWaterfallMaterial({ opacity: 0.55, additive: true }),
  }), [])
  useEffect(() => () => { materials.body.dispose(); materials.core.dispose() }, [materials])
  useEffect(() => {
    materials.body.uniforms.uOpacity.value = dark ? 0.8 : 0.92
    materials.core.uniforms.uOpacity.value = dark ? 0.5 : 0.62
  }, [materials, dark])

  const falls = quality === 'low' ? WATERFALL_ANGLES.slice(0, 2) : WATERFALL_ANGLES
  const mist = useMemo(() => {
    const count = quality === 'high' ? 11 : quality === 'medium' ? 6 : 0
    return Array.from({ length: count }, (_, i) => {
      const atFall = i < WATERFALL_ANGLES.length
      const a = atFall ? WATERFALL_ANGLES[i] : hash1(i * 13 + 21) * Math.PI * 2
      const r = atFall ? 37.5 : 30 + hash1(i * 17 + 22) * 9
      return {
        base: [Math.sin(a) * r, atFall ? -7.4 : 0.7 + hash1(i * 19 + 23) * 1.8, Math.cos(a) * r],
        scale: atFall ? 8.5 : 10 + hash1(i * 23 + 24) * 6,
        phase: hash1(i * 29 + 25) * Math.PI * 2,
        speed: 0.14 + hash1(i * 31 + 26) * 0.16,
      }
    })
  }, [quality])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    materials.body.uniforms.uTime.value = t
    materials.core.uniforms.uTime.value = t * 1.18 + 4.7
    foam.current.forEach((ring, i) => {
      if (!ring) return
      const wave = 0.5 + Math.sin(t * 1.7 + i * 2.1) * 0.5
      const size = 1 + wave * 0.3
      ring.scale.set(size, size, 1)
      ring.material.opacity = 0.16 + wave * 0.22
    })
    mistSprites.current.forEach((sprite, i) => {
      const item = mist[i]
      if (!sprite || !item) return
      sprite.position.x = item.base[0] + Math.sin(t * item.speed + item.phase) * 1.6
      sprite.position.z = item.base[2] + Math.cos(t * item.speed * 0.8 + item.phase) * 1.2
      sprite.material.opacity = (dark ? 0.1 : 0.15) * (0.75 + Math.sin(t * 0.35 + item.phase) * 0.25)
    })
  })

  return (
    <group>
      {falls.map((a, i) => (
        <group key={`fall-${i}`} position={[Math.sin(a) * 35.1, 0, Math.cos(a) * 35.1]} rotation={[0, a, 0]}>
          <mesh position={[0, -4.75, 0]} material={materials.body}>
            <planeGeometry args={[2.5, 9.6]} />
          </mesh>
          <mesh position={[0, -4.75, 0.22]} material={materials.core}>
            <planeGeometry args={[1.25, 9.6]} />
          </mesh>
          {/* Foam lip where the water leaves the rim */}
          <mesh position={[0, 0.06, 0.1]} scale={[1.35, 0.28, 0.75]}>
            <sphereGeometry args={[1, 14, 10]} />
            <meshStandardMaterial color="#DFF5E4" emissive="#BFE8CF"
              emissiveIntensity={dark ? 0.35 : 0.08} roughness={0.6} transparent opacity={0.92} />
          </mesh>
          <mesh ref={(el) => { foam.current[i] = el }}
            position={[0, -8.82, 1.3]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[1.25, 2.45, 32]} />
            <meshBasicMaterial color="#DFF5E4" transparent opacity={0.3}
              depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {mist.map((item, i) => (
        <sprite key={`mist-${i}`} ref={(el) => { mistSprites.current[i] = el }}
          position={item.base} scale={[item.scale, item.scale * 0.42, 1]} raycast={() => null}>
          <spriteMaterial map={glowTexture()} color={dark ? '#BFE8CF' : '#FFFFFF'}
            transparent opacity={dark ? 0.1 : 0.15} depthWrite={false} toneMapped={false} />
        </sprite>
      ))}
    </group>
  )
}

/* Sculpted island geometry: vertex-noise displacement + grayscale vertex
 * colours (multiplied by the day/night material tint). The playable top
 * stays flat at y=0 — only the rim ring, soil band and rocky underside are
 * displaced, so pads, paths and rover movement are exactly as before. */
function sculpt(geometry, { amp = 0, freq = 8, seed = 1, shade }) {
  const pos = geometry.attributes.position
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const angle = Math.atan2(z, x)
    const r = Math.hypot(x, z)
    const noise = Math.sin(angle * freq + seed) * 0.55
      + Math.sin(angle * freq * 2.7 + seed * 2.3 + y * 0.6) * 0.3
      + (hash1(i + seed * 101) - 0.5) * 0.55
    if (amp && r > 0.05) {
      const nr = r * (1 + noise * amp)
      pos.setX(i, Math.cos(angle) * nr)
      pos.setZ(i, Math.sin(angle) * nr)
    }
    const v = shade(x, y, z, r, noise)
    colors[i * 3] = v
    colors[i * 3 + 1] = v
    colors[i * 3 + 2] = v
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  pos.needsUpdate = true
  geometry.computeVertexNormals()
  return geometry
}

function Island({ dark, quality }) {
  const paths = [
    [[0, 19], [0, -2]], [[0, 9], [-13, 10]], [[0, 9], [13, 10]],
    [[0, -2], [-13, -13]], [[0, -2], [13, -12]], [[-13, -15], [-10, -23]],
    [[13, -14], [10, -23]], [[-10, -25], [10, -25]],
  ]
  const geo = useMemo(() => {
    // Grass disc: radial shade only (centre lighter, edge deeper).
    const top = sculpt(new THREE.CircleGeometry(ISLAND_R, 72), {
      shade: (x, y) => 1.04 - (Math.hypot(x, y) / ISLAND_R) * 0.22,
    })
    // Rim ring: gentle bumps at the very edge, flat where it meets the top.
    const rim = new THREE.RingGeometry(32.6, 36.2, 96, 3)
    {
      const pos = rim.attributes.position
      const colors = new Float32Array(pos.count * 3)
      for (let i = 0; i < pos.count; i += 1) {
        const x = pos.getX(i)
        const y = pos.getY(i)
        const r = Math.hypot(x, y)
        const edge = clamp((r - 32.6) / 3.6, 0, 1)
        const bump = (Math.sin(Math.atan2(y, x) * 14 + 2) * 0.6
          + Math.sin(Math.atan2(y, x) * 31) * 0.4) * 0.17 * edge
        pos.setZ(i, bump) // local +z becomes world +y after the flat rotation
        const v = 0.92 - edge * 0.24 + bump * 0.5
        colors[i * 3] = v; colors[i * 3 + 1] = v; colors[i * 3 + 2] = v
      }
      rim.setAttribute('color', new THREE.BufferAttribute(colors, 3))
      pos.needsUpdate = true
      rim.computeVertexNormals()
    }
    const soil = sculpt(new THREE.CylinderGeometry(ISLAND_R, 29, 2.5, 72, 3, true), {
      amp: 0.016, freq: 9, seed: 3,
      shade: (x, y, z, r, noise) => 0.78 + ((y + 1.25) / 2.5) * 0.3 + noise * 0.08,
    })
    const underside = sculpt(new THREE.ConeGeometry(29, 14, 72, 7, true), {
      amp: 0.055, freq: 7, seed: 8,
      shade: (x, y, z, r, noise) => {
        const strata = Math.sin(y * 1.9 + noise * 1.4) * 0.09
        return clamp(0.52 + ((y + 7) / 14) * 0.5 + strata + noise * 0.07, 0.34, 1.05)
      },
    })
    return { top, rim, soil, underside }
  }, [])
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo])

  return (
    <group>
      {/* Void / sea disc far below */}
      <mesh position={[0, -9, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[115, 48]} />
        <meshStandardMaterial color={dark ? '#0A3325' : '#9CC8AC'} roughness={0.32}
          metalness={0.12} emissive={dark ? '#06231B' : '#000000'} emissiveIntensity={0.55} />
      </mesh>
      {/* Floating island body: grass top, sculpted rim, soil, rocky
          underside. island-base.glb replaces exactly these four meshes;
          sea disc, gold rim, paths, pads, nature and waterfalls stay. */}
      <GlbSlot name="island-base">
        <mesh geometry={geo.top} position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <meshStandardMaterial color={dark ? '#1E5238' : '#8FC48F'} roughness={1} vertexColors />
        </mesh>
        <mesh geometry={geo.rim} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <meshStandardMaterial color={dark ? '#1E5238' : '#86BC86'} roughness={1} vertexColors flatShading />
        </mesh>
        <mesh geometry={geo.soil} position={[0, -1.25, 0]}>
          <meshStandardMaterial color={dark ? '#41503F' : '#6E7F68'} roughness={1} vertexColors flatShading />
        </mesh>
        <mesh geometry={geo.underside} position={[0, -9.5, 0]} rotation={[Math.PI, 0, 0]}>
          <meshStandardMaterial color={dark ? '#3A4A3E' : '#5F7263'} roughness={1} vertexColors flatShading />
        </mesh>
      </GlbSlot>
      <mesh position={[0, 0.08, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[ISLAND_R - 0.1, 0.16, 8, 72]} />
        <meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={dark ? 0.55 : 0.15} roughness={0.4} metalness={0.5} />
      </mesh>
      {/* Bridge planks on the north crossing between blog and contact */}
      {Array.from({ length: 9 }, (_, i) => (
        <mesh key={`plank-${i}`} position={[-8 + i * 2, 0.16, -25]} receiveShadow>
          <boxGeometry args={[1.5, 0.14, 2.6]} />
          <meshStandardMaterial color={i % 2 ? '#7A5F3D' : '#8A6C45'} roughness={0.95} />
        </mesh>
      ))}
      {paths.map(([from, to], i) => <PathStrip key={`path-${i}`} from={from} to={to} dark={dark} />)}
      <PathNodes dark={dark} quality={quality} />
      <ZonePad center={ZONE_CENTERS.home} radius={8} dark={dark} />
      <ZonePad center={ZONE_CENTERS.projects} radius={10} scaleX={1.08} dark={dark} />
      <ZonePad center={ZONE_CENTERS.services} radius={9.5} scaleX={1.08} dark={dark} accent={GOLD} />
      <ZonePad center={ZONE_CENTERS.skills} radius={7.2} dark={dark} />
      <ZonePad center={ZONE_CENTERS.journey} radius={9.5} scaleX={1.15} dark={dark} accent={GOLD} />
      <ZonePad center={ZONE_CENTERS.team} radius={9} scaleX={1.1} dark={dark} />
      <ZonePad center={ZONE_CENTERS.blog} radius={6.2} dark={dark} accent={GOLD} />
      <ZonePad center={ZONE_CENTERS.contact} radius={6.2} dark={dark} />
      <Nature dark={dark} quality={quality} />
      <Waterfalls dark={dark} quality={quality} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Home spawn gate + hologram portrait                                 */
/* ------------------------------------------------------------------ */

function usePortraitTexture() {
  const fallback = useMemo(() => {
    const made = makeCanvas(512, 640)
    const { ctx } = made
    const grad = ctx.createLinearGradient(0, 0, 512, 640)
    grad.addColorStop(0, EMERALD)
    grad.addColorStop(1, DEEP)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 512, 640)
    ctx.strokeStyle = LIME
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.arc(256, 270, 150, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = CREAM
    ctx.font = `800 150px ${FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('BW', 256, 278)
    ctx.fillStyle = LIME
    ctx.font = `700 40px ${FONT}`
    ctx.fillText('Belal Hossain', 256, 500)
    made.texture.needsUpdate = true
    return made.texture
  }, [])
  const [texture, setTexture] = useState(fallback)
  useEffect(() => {
    let alive = true
    let loaded = null
    new THREE.TextureLoader().load(
      '/profile.jpg',
      (tex) => {
        if (!alive) { tex.dispose(); return }
        tex.colorSpace = THREE.SRGBColorSpace
        tex.anisotropy = 4
        loaded = tex
        setTexture(tex)
      },
      undefined,
      () => { /* keep the canvas fallback portrait */ },
    )
    return () => { alive = false; if (loaded) loaded.dispose() }
  }, [])
  useEffect(() => () => fallback.dispose(), [fallback])
  return texture
}

function HomeGate({ lang, dark, quality }) {
  const portrait = usePortraitTexture()
  const gem = useRef(null)
  useFrame((_, dt) => { if (gem.current) gem.current.rotation.y += dt * 0.7 })
  return (
    <group position={[0, 0, 20]}>
      {/* BW monolith arch — arch-gate.glb replaces pillars + beam only;
          the sign label, gem, portrait and cubes stay procedural. */}
      <GlbSlot name="arch-gate">
      {[-3.4, 3.4].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <RoundedBox args={[1.3, 7.4, 1.3]} radius={0.12} position={[0, 3.7, 0]} castShadow>
            <meshStandardMaterial color={EMERALD} roughness={0.55} metalness={0.25} />
          </RoundedBox>
          <mesh position={[0, 3.7, 0.68]}>
            <boxGeometry args={[0.16, 6.4, 0.06]} />
            <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={dark ? 1.7 : 0.5} />
          </mesh>
          <mesh position={[0, 0.35, 0]}>
            <cylinderGeometry args={[1.15, 1.35, 0.7, 10]} />
            <meshStandardMaterial color={GOLD} roughness={0.4} metalness={0.55} />
          </mesh>
        </group>
      ))}
      <RoundedBox args={[8.4, 1.5, 1.4]} radius={0.14} position={[0, 7.9, 0]} castShadow>
        <meshStandardMaterial color={EMERALD} roughness={0.5} metalness={0.3} />
      </RoundedBox>
      </GlbSlot>
      <LabelPlane
        title="BelalWebCreation"
        sub={lang === 'bn' ? 'আপনার আইডিয়ার ডিজিটাল ঠিকানা' : 'Your Vision, Our Expertise.'}
        width={7.6} height={1.35} position={[0, 7.9, 0.74]}
      />
      <Float speed={1.6} rotationIntensity={0.15} floatIntensity={0.9}>
        <mesh ref={gem} position={[0, 4.6, 0]}>
          <octahedronGeometry args={[0.95, 0]} />
          <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={dark ? 0.9 : 0.35} wireframe />
        </mesh>
      </Float>
      {/* Hologram portrait */}
      <Float speed={1.2} rotationIntensity={0.05} floatIntensity={0.55}>
        <group position={[-6.4, 3.1, 1.6]} rotation={[0, 0.42, 0]}>
          <mesh position={[0, 0, -0.07]}>
            <planeGeometry args={[2.75, 3.45]} />
            <meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={dark ? 0.45 : 0.12} roughness={0.4} metalness={0.5} />
          </mesh>
          <mesh>
            <planeGeometry args={[2.55, 3.25]} />
            <meshBasicMaterial map={portrait} toneMapped={false} transparent opacity={0.97} />
          </mesh>
          <mesh position={[0, 0, 0.03]}>
            <planeGeometry args={[2.55, 3.25]} />
            <meshBasicMaterial color={LIME} transparent opacity={dark ? 0.09 : 0.04} depthWrite={false} />
          </mesh>
        </group>
      </Float>
      <mesh position={[-6.4, 0.12, 1.6]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.35, 1.6, 36]} />
        <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={dark ? 1.4 : 0.4} transparent opacity={0.9} />
      </mesh>
      {/* Floating cubes */}
      {[[6.2, 4.4, 1.2, 0.55, GOLD], [7.1, 2.6, 2.4, 0.38, LIME], [-7.6, 5.6, -0.6, 0.42, LIME]].map(([x, y, z, s, c], i) => (
        <Float key={`cube-${i}`} speed={1.4 + i * 0.3} rotationIntensity={0.7} floatIntensity={1.1}>
          <mesh position={[x, y, z]} castShadow>
            <boxGeometry args={[s, s, s]} />
            <meshStandardMaterial color={c} emissive={c} emissiveIntensity={dark ? 0.55 : 0.15} roughness={0.35} metalness={0.4} />
          </mesh>
        </Float>
      ))}
      {quality !== 'low' && <GlowSprite position={[0, 4.6, 0.4]} color={LIME} scale={4.6} opacity={0.5} dark={dark} pulse={1.3} />}
      {quality !== 'low' && (
        <pointLight position={[0, 5, 4]} intensity={dark ? 55 : 12} distance={24} decay={2} color={LIME} />
      )}
      <ZoneSign zone="home" lang={lang} position={[5.6, 0, 5.2]} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Projects plaza: monitor arc                                         */
/* ------------------------------------------------------------------ */

function projectItems(projects, demos) {
  const liveDemos = (demos || []).filter((d) => d?.liveUrl || d?.live)
    .map((d) => ({ ...d, kind: 'demo' }))
  const works = (projects || []).map((p) => ({ ...p, kind: 'project' }))
  const reserve = Math.min(4, liveDemos.length)
  const picked = [...works.slice(0, 12 - reserve), ...liveDemos.slice(0, reserve)]
  if (picked.length < 12) picked.push(...works.slice(12 - reserve, 12 - reserve + (12 - picked.length)))
  return picked.slice(0, 12)
}

function monitorLayout(count) {
  const cols = 4
  return Array.from({ length: count }, (_, i) => {
    const col = i % cols
    const row = Math.floor(i / cols)
    return {
      position: [-15 + (col - 1.5) * 4.1, 0, 13.5 - row * 4.4 + Math.abs(col - 1.5) * 0.55],
      rotationY: (1.5 - col) * 0.16,
    }
  })
}

function itemMatchesFilter(item, filter, lang) {
  if (!filter || filter === 'all') return true
  if (filter === 'belal') return !item.coworker
  if (filter === 'coworker') return Boolean(item.coworker)
  const category = item.category
  return t(category, lang) === filter || t(category, 'en') === filter
    || t(category, 'bn') === filter || category === filter
}

function drawMonitor(ctx, w, h, item, lang, image) {
  const grad = ctx.createLinearGradient(0, 0, 0, h)
  grad.addColorStop(0, '#1C4A38')
  grad.addColorStop(1, DEEP)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)
  const imgH = Math.round(h * 0.5)
  if (image) {
    const scale = Math.max(w / image.width, imgH / image.height)
    const dw = image.width * scale
    const dh = image.height * scale
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, w, imgH)
    ctx.clip()
    ctx.drawImage(image, (w - dw) / 2, (imgH - dh) / 2, dw, dh)
    ctx.restore()
  } else {
    ctx.fillStyle = 'rgba(214,243,91,0.14)'
    for (let i = 0; i < 5; i += 1) ctx.fillRect(36 + i * 26, imgH - 40 - (i % 3) * 34, 14, 40 + (i % 3) * 34)
    ctx.strokeStyle = 'rgba(201,168,106,0.75)'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.arc(w - 120, 105, 62, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = CREAM
    ctx.font = `800 74px ${FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(initialsOf(t(item.title, 'en') || t(item.title, lang)), w - 120, 110)
    ctx.textAlign = 'left'
  }
  ctx.fillStyle = LIME
  ctx.fillRect(0, imgH, w, 6)
  ctx.textBaseline = 'top'
  const category = t(item.category, lang) || (item.kind === 'demo' ? (lang === 'bn' ? 'লাইভ ডেমো' : 'Live demo') : '')
  ctx.fillStyle = LIME
  ctx.font = `800 27px ${FONT}`
  ctx.fillText(category.toUpperCase(), 34, imgH + 24)
  ctx.fillStyle = CREAM
  ctx.font = `800 42px ${FONT}`
  let y = imgH + 60
  for (const line of wrapLines(ctx, t(item.title, lang), w - 68, 2)) { ctx.fillText(line, 34, y); y += 48 }
  ctx.fillStyle = GOLD
  ctx.font = `600 30px ui-monospace, monospace`
  ctx.fillText(hostOf(item.liveUrl || item.live), 34, y + 2)
  const tech = Array.isArray(item.tech) ? item.tech.map((x) => (typeof x === 'string' ? x : x?.name)).filter(Boolean) : []
  ctx.fillStyle = 'rgba(244,239,227,0.85)'
  ctx.font = `500 26px ${FONT}`
  if (tech.length) ctx.fillText(wrapLines(ctx, tech.slice(0, 4).join(' · '), w - 230, 1)[0] || '', 34, h - 46)
  ctx.fillStyle = LIME
  ;[96, 64, 128].forEach((bw, i) => { roundRect(ctx, w - 34 - bw, h - 82 + i * 17, bw, 9, 4); ctx.fill() })
}

const PREVIEW_ART = [
  { needles: ['royal'], src: '/previews/royal-bangla.webp' },
  { needles: ['business-demo', 'sonar', 'সোনার বাংলা'], src: '/previews/business-demo.webp' },
  { needles: ['rajshahi', 'রাজশাহী বাজার'], src: '/previews/rajshahi-bazar.webp' },
  { needles: ['swad', 'স্বাদ ঘর'], src: '/previews/swad-ghor.webp' },
]
function previewArtFor(item) {
  if (!item) return null
  const hay = `${item.slug || ''} ${t(item.title, 'en')} ${t(item.title, 'bn')} ${item.liveUrl || item.live || ''}`.toLowerCase()
  return PREVIEW_ART.find((art) => art.needles.some((needle) => hay.includes(needle)))?.src || null
}

function useMonitorTexture(item, lang) {
  const title = t(item.title, lang)
  const made = useMemo(() => {
    const m = makeCanvas(640, 512)
    drawMonitor(m.ctx, 640, 512, item, lang, null)
    m.texture.needsUpdate = true
    return m
  }, [item, lang, title])
  useEffect(() => {
    // Same-origin preview art first, API thumbnail second, canvas art last.
    // Every failure just falls through — the canvas fallback is already drawn.
    const sources = [previewArtFor(item), item.thumbnail || item.thumbnailUrl || item.image]
      .filter(Boolean)
    if (!sources.length) return undefined
    let alive = true
    let img = null
    const tryNext = (index) => {
      if (!alive || index >= sources.length) return
      img = new Image()
      if (!sources[index].startsWith('/')) img.crossOrigin = 'anonymous'
      img.onload = () => {
        if (!alive) return
        drawMonitor(made.ctx, 640, 512, item, lang, img)
        made.texture.needsUpdate = true
      }
      img.onerror = () => tryNext(index + 1)
      img.src = sources[index]
    }
    tryNext(0)
    return () => {
      alive = false
      if (img) { img.onload = null; img.onerror = null }
    }
  }, [made, item, lang])
  useEffect(() => () => made.texture.dispose(), [made])
  return made.texture
}

function Monitor({ item, lang, dark, quality, matched, dimmed, position, rotationY, onSelect, onZoneClick }) {
  const texture = useMonitorTexture(item, lang)
  const [hovered, setHovered] = useState(false)
  const ring = useRef(null)
  useFrame(({ clock }) => {
    // Shared scanline texture: every monitor writing the same offset is a
    // no-op after the first, and the screens read as live displays.
    scanlineTexture().offset.y = -((clock.elapsedTime * 0.22) % 1)
    if (ring.current) {
      const s = 1 + Math.sin(clock.elapsedTime * 2.6) * 0.06
      ring.current.scale.set(s, s, 1)
    }
  })
  const scale = hovered ? 1.06 : 1
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {matched && (
        <mesh ref={ring} position={[0, 0.09, 0.4]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.75, 2.02, 40]} />
          <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={dark ? 1.9 : 0.7} transparent opacity={0.95} />
        </mesh>
      )}
      {/* monitor-pedestal.glb replaces pedestal + neck; screen stays. */}
      <GlbSlot name="monitor-pedestal">
        <RoundedBox args={[1.5, 1.05, 0.9]} radius={0.08} position={[0, 0.52, 0]} castShadow receiveShadow>
          <meshStandardMaterial color={EMERALD} roughness={0.6} metalness={0.2} />
        </RoundedBox>
        <mesh position={[0, 1.35, 0]}>
          <cylinderGeometry args={[0.09, 0.09, 0.7, 8]} />
          <meshStandardMaterial color={GOLD} roughness={0.4} metalness={0.6} />
        </mesh>
      </GlbSlot>
      <group
        position={[0, 2.75, 0]}
        scale={scale}
        userData={{ interactive: true }}
        onClick={(e) => {
          // In earth mode a drag that ends on a monitor is a camera
          // move, not a selection (e.delta = px travelled since down).
          if (useGameStore.getState().earthMode && e.delta > 6) return
          e.stopPropagation(); onSelect?.(item)
        }}
        onDoubleClick={(e) => {
          if (!useGameStore.getState().earthMode) return
          e.stopPropagation()
          useGameStore.getState().requestFly('projects', e.point.toArray())
          onZoneClick?.('projects')
        }}
        onPointerOver={(e) => { e.stopPropagation(); setHovered(true); setPointer(true) }}
        onPointerOut={() => { setHovered(false); setPointer(false) }}
      >
        <RoundedBox args={[3.3, 2.65, 0.16]} radius={0.07} castShadow>
          <meshStandardMaterial
            color={hovered ? '#245C46' : EMERALD}
            emissive={LIME}
            emissiveIntensity={hovered ? 0.22 : 0.04}
            roughness={0.45}
            metalness={0.3}
          />
        </RoundedBox>
        <mesh position={[0, 0, 0.1]}>
          <planeGeometry args={[3.05, 2.44]} />
          <meshBasicMaterial map={texture} toneMapped={false} transparent opacity={dimmed ? 0.42 : 1} />
        </mesh>
        <mesh position={[0, 0, 0.115]}>
          <planeGeometry args={[3.05, 2.44]} />
          <meshBasicMaterial map={scanlineTexture()} transparent opacity={dark ? 0.16 : 0.08}
            blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh position={[0, -1.48, 0.02]}>
          <boxGeometry args={[1.1, 0.09, 0.09]} />
          <meshStandardMaterial color={item.kind === 'demo' ? GOLD : LIME} emissive={item.kind === 'demo' ? GOLD : LIME} emissiveIntensity={dark ? 1.5 : 0.5} />
        </mesh>
        {quality === 'high' && (
          <GlowSprite position={[0, -1.48, 0.35]} color={item.kind === 'demo' ? GOLD : LIME}
            scale={2} opacity={0.4} dark={dark} />
        )}
      </group>
    </group>
  )
}

function ProjectsPlaza({ items, lang, dark, quality, filter, onSelectProject, onZoneClick }) {
  const layout = useMemo(() => monitorLayout(items.length), [items.length])
  const filtering = filter && filter !== 'all'
  return (
    <group>
      {items.map((item, i) => {
        const matched = itemMatchesFilter(item, filter, lang)
        return (
          <Monitor
            key={item.slug || item._id || item.id || `${t(item.title, 'en')}-${i}`}
            item={item}
            lang={lang}
            dark={dark}
            quality={quality}
            matched={Boolean(filtering && matched)}
            dimmed={Boolean(filtering && !matched)}
            position={layout[i].position}
            rotationY={layout[i].rotationY}
            onSelect={onSelectProject}
            onZoneClick={onZoneClick}
          />
        )
      })}
      {items.length === 0 && (
        <LabelPlane
          title={lang === 'bn' ? 'প্রজেক্ট আসছে শীঘ্রই' : 'Projects coming soon'}
          width={5} height={1.6} position={[-15, 2.6, 9]}
        />
      )}
      {quality !== 'low' && <GlowSprite position={[-15, 4.2, 8]} color={GOLD} scale={13} opacity={0.13} dark={dark} />}
      <ZoneSign zone="projects" lang={lang} position={[-15, 0, 18.6]} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Services: three glowing bays                                        */
/* ------------------------------------------------------------------ */

function groupServices(services) {
  const groups = [
    { key: 'websites', title: { en: 'Websites that bring customers', bn: 'গ্রাহক আনার ওয়েবসাইট' }, match: /website|e-commerce|news portal|redesign/i, accent: LIME },
    { key: 'systems', title: { en: 'Dashboards & business systems', bn: 'ড্যাশবোর্ড ও ব্যবসায়িক সিস্টেম' }, match: /dashboard|management|gps|travel/i, accent: GOLD },
    { key: 'apps', title: { en: 'Custom apps & APIs', bn: 'কাস্টম অ্যাপ ও API' }, match: /application|mern|api/i, accent: LIME },
  ]
  const used = new Set()
  const grouped = groups.map((group) => ({
    ...group,
    items: (services || []).filter((service) => {
      const hit = group.match.test(service?.title?.en || t(service?.title, 'en'))
      if (hit && !used.has(service)) { used.add(service); return true }
      return false
    }),
  }))
  const rest = (services || []).filter((service) => !used.has(service))
  if (rest.length) grouped[2].items.push(...rest)
  return grouped
}

function ServiceBay({ group, lang, dark, quality, position }) {
  const lines = group.items.slice(0, 4).map((s) => t(s.title, lang))
  return (
    <group position={position}>
      {[-2.1, 2.1].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <RoundedBox args={[0.55, 5.6, 0.55]} radius={0.08} position={[0, 2.8, 0]} castShadow>
            <meshStandardMaterial color={EMERALD} roughness={0.5} metalness={0.3} />
          </RoundedBox>
          <mesh position={[x > 0 ? -0.31 : 0.31, 2.8, 0]}>
            <boxGeometry args={[0.07, 4.9, 0.07]} />
            <meshStandardMaterial color={group.accent} emissive={group.accent} emissiveIntensity={dark ? 1.9 : 0.55} />
          </mesh>
        </group>
      ))}
      <RoundedBox args={[4.9, 0.6, 0.6]} radius={0.1} position={[0, 5.85, 0]} castShadow>
        <meshStandardMaterial color={EMERALD} roughness={0.5} metalness={0.3} />
      </RoundedBox>
      <mesh position={[0, 5.5, 0]}>
        <boxGeometry args={[4.3, 0.09, 0.09]} />
        <meshStandardMaterial color={group.accent} emissive={group.accent} emissiveIntensity={dark ? 2 : 0.6} />
      </mesh>
      {/* Glowing inner panel with the service list */}
      <mesh position={[0, 2.75, -0.55]}>
        <planeGeometry args={[3.9, 4.7]} />
        <meshStandardMaterial color={DEEP} emissive={group.accent} emissiveIntensity={dark ? 0.16 : 0.05} roughness={0.8} />
      </mesh>
      <LabelPlane
        title={t(group.title, lang)}
        lines={lines.length ? lines : [lang === 'bn' ? 'শীঘ্রই আসছে' : 'Coming soon']}
        accent={group.accent}
        width={3.8} height={3.5} position={[0, 3.05, -0.48]}
      />
      <mesh position={[0, 0.09, 0.9]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.7, 1.92, 36]} />
        <meshStandardMaterial color={group.accent} emissive={group.accent} emissiveIntensity={dark ? 1.2 : 0.35} transparent opacity={0.9} />
      </mesh>
      <Float speed={1.8} rotationIntensity={0.4} floatIntensity={0.8}>
        <mesh position={[0, 6.7, 0]}>
          <octahedronGeometry args={[0.34, 0]} />
          <meshStandardMaterial color={group.accent} emissive={group.accent} emissiveIntensity={dark ? 1.4 : 0.45} roughness={0.3} />
        </mesh>
      </Float>
      {quality !== 'low' && (
        <GlowSprite position={[0, 6.7, 0.3]} color={group.accent} scale={2.4} opacity={0.45} dark={dark} />
      )}
    </group>
  )
}

function ServicesBays({ services, lang, dark, quality }) {
  const grouped = useMemo(() => groupServices(services), [services])
  return (
    <group>
      {grouped.map((group, i) => (
        <ServiceBay key={group.key} group={group} lang={lang} dark={dark} quality={quality} position={[9.6 + i * 5.4, 0, 7.5]} />
      ))}
      {quality !== 'low' && <GlowSprite position={[15, 4.2, 8]} color={LIME} scale={13} opacity={0.12} dark={dark} />}
      <ZoneSign zone="services" lang={lang} position={[15, 0, 15.2]} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Skills reactor                                                      */
/* ------------------------------------------------------------------ */

function SkillNode({ name, angle, radius, baseY, index, dark, quality, selected, onPick }) {
  const texture = useLabelTexture({ title: name, w: 512, h: 128 })
  const color = index % 3 === 1 ? GOLD : LIME
  const [hovered, setHovered] = useState(false)
  return (
    <group position={[Math.cos(angle) * radius, baseY, Math.sin(angle) * radius]}>
      <mesh
        scale={selected ? 1.45 : hovered ? 1.25 : 1}
        userData={{ interactive: true }}
        onClick={(e) => {
          if (useGameStore.getState().earthMode && e.delta > 6) return
          e.stopPropagation(); onPick(name)
        }}
        onPointerOver={(e) => { e.stopPropagation(); setHovered(true); setPointer(true) }}
        onPointerOut={() => { setHovered(false); setPointer(false) }}
      >
        <sphereGeometry args={[0.42, 20, 20]} />
        <meshStandardMaterial
          color={selected ? CREAM : color}
          emissive={color}
          emissiveIntensity={selected ? 2.2 : dark ? 1.25 : 0.5}
          roughness={0.3}
        />
      </mesh>
      {selected && (
        <mesh rotation={[Math.PI / 2.4, 0, 0]}>
          <torusGeometry args={[0.72, 0.045, 8, 36]} />
          <meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={1.8} />
        </mesh>
      )}
      {quality === 'high' && (
        <GlowSprite position={[0, 0, 0.2]} color={color} scale={selected ? 3 : 1.9}
          opacity={selected ? 0.65 : 0.4} dark={dark} />
      )}
      <sprite position={[0, 0.95, 0]} scale={[2.5, 0.62, 1]}>
        <spriteMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  )
}

function SkillsReactor({ skills, lang, dark, quality }) {
  const selectedSkill = useGameStore((s) => s.selectedSkill)
  const setSelectedSkill = useGameStore((s) => s.setSelectedSkill)
  const plasma = useMemo(() => makePlasmaMaterial(), [])
  useEffect(() => () => plasma.dispose(), [plasma])
  useEffect(() => { plasma.uniforms.uIntensity.value = dark ? 1.15 : 0.8 }, [plasma, dark])
  const orbit = useRef(null)
  const ringA = useRef(null)
  const ringB = useRef(null)
  const core = useRef(null)
  const names = useMemo(() => {
    const flat = []
    for (const group of skills || []) {
      for (const item of group?.items || []) {
        const name = typeof item === 'string' ? item : item?.name
        if (name && !flat.includes(name)) flat.push(name)
      }
    }
    return flat.slice(0, 12)
  }, [skills])
  useFrame(({ clock }, dt) => {
    plasma.uniforms.uTime.value = clock.elapsedTime
    if (orbit.current) orbit.current.rotation.y += dt * 0.22
    if (ringA.current) { ringA.current.rotation.x += dt * 0.5; ringA.current.rotation.y += dt * 0.3 }
    if (ringB.current) { ringB.current.rotation.z += dt * 0.4; ringB.current.rotation.y -= dt * 0.25 }
    if (core.current) {
      const s = 1 + Math.sin(clock.elapsedTime * 2) * 0.05
      core.current.scale.set(s, s, s)
    }
  })
  return (
    <group position={[0, 0, -2]}>
      <mesh position={[0, 0.4, 0]} receiveShadow>
        <cylinderGeometry args={[2.1, 2.7, 0.8, 10]} />
        <meshStandardMaterial color={EMERALD} roughness={0.55} metalness={0.3} />
      </mesh>
      <mesh position={[0, 1.5, 0]}>
        <cylinderGeometry args={[0.28, 0.5, 1.5, 8]} />
        <meshStandardMaterial color={GOLD} roughness={0.4} metalness={0.6} />
      </mesh>
      <Float speed={1.5} rotationIntensity={0.1} floatIntensity={0.7}>
        {/* Fresnel plasma orb (GLSL churn + rim shell) */}
        <mesh ref={core} position={[0, 3.6, 0]} castShadow material={plasma}>
          <sphereGeometry args={[1.35, 40, 40]} />
        </mesh>
      </Float>
      <mesh ref={ringA} position={[0, 3.6, 0]}>
        <torusGeometry args={[2.15, 0.07, 10, 56]} />
        <meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={dark ? 1 : 0.35} roughness={0.35} metalness={0.6} />
      </mesh>
      <mesh ref={ringB} position={[0, 3.6, 0]} rotation={[Math.PI / 3, 0, 0]}>
        <torusGeometry args={[2.6, 0.055, 10, 56]} />
        <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={dark ? 1.1 : 0.35} roughness={0.35} />
      </mesh>
      <group ref={orbit} position={[0, 0, 0]}>
        {names.map((name, i) => (
          <SkillNode
            key={name}
            name={name}
            index={i}
            angle={(i / Math.max(names.length, 1)) * Math.PI * 2}
            radius={4.7}
            baseY={3.6 + Math.sin(i * 1.7) * 1.05}
            dark={dark}
            quality={quality}
            selected={selectedSkill === name}
            onPick={setSelectedSkill}
          />
        ))}
      </group>
      {names.length === 0 && (
        <LabelPlane title={lang === 'bn' ? 'দক্ষতা শীঘ্রই' : 'Skills coming soon'} width={4.4} height={1.4} position={[0, 2.2, 3.4]} />
      )}
      {quality !== 'low' && <GlowSprite position={[0, 3.6, 0.6]} color={LIME} scale={7.5} opacity={0.42} dark={dark} pulse={0.7} />}
      <pointLight position={[0, 4.2, 0]} intensity={dark ? 65 : 14} distance={24} decay={2} color={LIME} />
      <ZoneSign zone="skills" lang={lang} position={[0, 0, 6.4]} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Journey bridge pillars                                              */
/* ------------------------------------------------------------------ */

function JourneyBridge({ timeline, lang, dark, quality }) {
  const items = (timeline || []).slice(0, 7)
  return (
    <group>
      {/* Deck the pillars stand on */}
      <mesh position={[-15, 0.22, -15]} receiveShadow>
        <boxGeometry args={[21, 0.44, 3.4]} />
        <meshStandardMaterial color={dark ? '#123528' : '#8FAE94'} roughness={0.9} />
      </mesh>
      {[-1.62, 1.62].map((z) => (
        <mesh key={z} position={[-15, 0.52, -15 + z]}>
          <boxGeometry args={[21, 0.1, 0.1]} />
          <meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={dark ? 1.1 : 0.35} />
        </mesh>
      ))}
      {items.map((item, i) => {
        const x = -15 + (i - (items.length - 1) / 2) * 3.05
        const height = 2.6 + i * 0.42
        const accent = i % 2 ? GOLD : LIME
        return (
          <group key={`${item.year || i}-${i}`} position={[x, 0.44, -15]}>
            <RoundedBox args={[1.15, height, 1.15]} radius={0.08} position={[0, height / 2, 0]} castShadow>
              <meshStandardMaterial color={EMERALD} roughness={0.55} metalness={0.25} />
            </RoundedBox>
            <mesh position={[0, height + 0.28, 0]}>
              <sphereGeometry args={[0.3, 16, 16]} />
              <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={dark ? 1.9 : 0.6} />
            </mesh>
            {quality !== 'low' && (
              <GlowSprite position={[0, height + 0.28, 0.25]} color={accent} scale={1.9} opacity={0.42} dark={dark} />
            )}
            <LabelPlane
              title={String(item.year || '')}
              sub={t(item.title, lang)}
              accent={accent}
              width={2.55} height={1.25} position={[0, height - 0.45, 0.62]}
            />
          </group>
        )
      })}
      {items.length === 0 && (
        <LabelPlane title={lang === 'bn' ? 'যাত্রা শীঘ্রই' : 'Journey coming soon'} width={4.6} height={1.5} position={[-15, 2.6, -14]} />
      )}
      <ZoneSign zone="journey" lang={lang} position={[-15, 0, -10.2]} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Coworkers lounge                                                    */
/* ------------------------------------------------------------------ */

function useAvatarTexture(coworker) {
  const name = coworker?.name || 'Team'
  const made = useMemo(() => {
    const m = makeCanvas(384, 384)
    const { ctx } = m
    const drawBase = () => {
      ctx.clearRect(0, 0, 384, 384)
      ctx.beginPath()
      ctx.arc(192, 192, 184, 0, Math.PI * 2)
      ctx.fillStyle = EMERALD
      ctx.fill()
      ctx.lineWidth = 10
      ctx.strokeStyle = GOLD
      ctx.stroke()
      ctx.fillStyle = CREAM
      ctx.font = `800 140px ${FONT}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(initialsOf(name), 192, 200)
    }
    drawBase()
    m.texture.needsUpdate = true
    return { ...m, drawBase }
  }, [name])
  useEffect(() => {
    const src = coworker?.avatarUrl
    if (!src) return undefined
    let alive = true
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      if (!alive) return
      const { ctx } = made
      ctx.clearRect(0, 0, 384, 384)
      ctx.save()
      ctx.beginPath()
      ctx.arc(192, 192, 184, 0, Math.PI * 2)
      ctx.clip()
      const scale = Math.max(384 / img.width, 384 / img.height)
      ctx.drawImage(img, (384 - img.width * scale) / 2, (384 - img.height * scale) / 2, img.width * scale, img.height * scale)
      ctx.restore()
      ctx.beginPath()
      ctx.arc(192, 192, 182, 0, Math.PI * 2)
      ctx.lineWidth = 10
      ctx.strokeStyle = GOLD
      ctx.stroke()
      made.texture.needsUpdate = true
    }
    img.onerror = () => { /* initials fallback stays */ }
    img.src = src
    return () => { alive = false; img.onload = null; img.onerror = null }
  }, [made, coworker?.avatarUrl])
  useEffect(() => () => made.texture.dispose(), [made])
  return made.texture
}

function CoworkerOrb({ coworker, lang, dark, position, onSelect, onZoneClick }) {
  const texture = useAvatarTexture(coworker)
  const [hovered, setHovered] = useState(false)
  const role = t(coworker.role, lang) || coworker.specialty || ''
  const count = coworker.projectCount
  return (
    <group position={position}>
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.95, 1.2, 0.9, 10]} />
        <meshStandardMaterial color={EMERALD} roughness={0.55} metalness={0.25} />
      </mesh>
      <Float speed={1.5} rotationIntensity={0.06} floatIntensity={0.6}>
        <group
          position={[0, 2.35, 0]}
          scale={hovered ? 1.1 : 1}
          userData={{ interactive: true }}
          onClick={(e) => {
            if (useGameStore.getState().earthMode && e.delta > 6) return
            e.stopPropagation(); onSelect?.(coworker)
          }}
          onDoubleClick={(e) => {
            if (!useGameStore.getState().earthMode) return
            e.stopPropagation()
            useGameStore.getState().requestFly('team', e.point.toArray())
            onZoneClick?.('team')
          }}
          onPointerOver={(e) => { e.stopPropagation(); setHovered(true); setPointer(true) }}
          onPointerOut={() => { setHovered(false); setPointer(false) }}
        >
          <mesh position={[0, 0, -0.06]}>
            <circleGeometry args={[1.02, 36]} />
            <meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={dark ? 0.6 : 0.18} roughness={0.4} metalness={0.5} />
          </mesh>
          <mesh>
            <circleGeometry args={[0.95, 36]} />
            <meshBasicMaterial map={texture} transparent toneMapped={false} />
          </mesh>
        </group>
      </Float>
      <LabelPlane
        title={coworker.name || ''}
        sub={count != null ? `${role}${role ? ' · ' : ''}${count} ${lang === 'bn' ? 'প্রজেক্ট' : 'projects'}` : role}
        width={3.1} height={1.25} position={[0, 0.95, 1.05]}
      />
    </group>
  )
}

function TeamLounge({ coworkers, lang, dark, onSelectCoworker, onZoneClick }) {
  const people = (coworkers || []).slice(0, 8)
  return (
    <group>
      {/* Lounge rug + low benches */}
      <mesh position={[15, 0.14, -13.4]} receiveShadow>
        <cylinderGeometry args={[4.6, 4.6, 0.28, 28]} />
        <meshStandardMaterial color={dark ? '#1C4A38' : '#A9CFA9'} roughness={1} />
      </mesh>
      {[[-3.4, -10.8], [3.4, -10.8]].map(([dx, z], i) => (
        <RoundedBox key={`bench-${i}`} args={[3.2, 0.55, 1]} radius={0.14} position={[15 + dx, 0.55, z]} rotation={[0, dx > 0 ? -0.5 : 0.5, 0]} castShadow>
          <meshStandardMaterial color={GOLD} roughness={0.7} />
        </RoundedBox>
      ))}
      {people.map((coworker, i) => {
        const col = i % 4
        const row = Math.floor(i / 4)
        return (
          <CoworkerOrb
            key={coworker.slug || coworker._id || coworker.id || coworker.name || i}
            coworker={coworker}
            lang={lang}
            dark={dark}
            position={[15 + (col - 1.5) * 4.3, 0, -12.6 - row * 4.6]}
            onSelect={onSelectCoworker}
            onZoneClick={onZoneClick}
          />
        )
      })}
      {people.length === 0 && (
        <group position={[15, 0, -14]}>
          <Float speed={1.4} rotationIntensity={0.2} floatIntensity={0.8}>
            <mesh position={[0, 2.8, 0]}>
              <sphereGeometry args={[1.1, 24, 24]} />
              <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={dark ? 0.9 : 0.35} roughness={0.3} transparent opacity={0.9} />
            </mesh>
          </Float>
          <LabelPlane
            title={lang === 'bn' ? 'টিম শীঘ্রই আসছে' : 'Team coming soon'}
            sub={lang === 'bn' ? 'সহকর্মীদের প্রোফাইল এখানে থাকবে' : 'Coworker profiles will live here'}
            width={4.8} height={1.7} position={[0, 1.1, 1.4]}
          />
        </group>
      )}
      <ZoneSign zone="team" lang={lang} position={[15, 0, -8.6]} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Blog kiosk + contact tower                                          */
/* ------------------------------------------------------------------ */

function BlogKiosk({ lang, dark }) {
  return (
    <group position={[-10, 0, -25]}>
      <RoundedBox args={[4.6, 2.9, 3.2]} radius={0.12} position={[0, 1.45, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={EMERALD} roughness={0.6} metalness={0.2} />
      </RoundedBox>
      <mesh position={[0, 3.75, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[3.9, 1.7, 4]} />
        <meshStandardMaterial color={GOLD} roughness={0.55} metalness={0.35} flatShading />
      </mesh>
      <mesh position={[0, 1.15, 1.95]} castShadow>
        <boxGeometry args={[4.2, 0.22, 1]} />
        <meshStandardMaterial color="#7A5F3D" roughness={0.9} />
      </mesh>
      <LabelPlane
        title={t(ZONE_LABELS.blog, lang)}
        sub={lang === 'bn' ? 'লেখা ও ক্লায়েন্টের মতামত' : 'Notes & client words'}
        width={4.1} height={1.7} position={[0, 2.15, 1.64]}
      />
      {/* Floating article / review cards */}
      {[[-3.4, 3.4, 1.2, 0.4, LIME], [3.4, 3.1, 1.4, -0.4, GOLD], [0, 5.3, 0.6, 0, LIME]].map(([x, y, z, ry, c], i) => (
        <Float key={`card-${i}`} speed={1.5 + i * 0.25} rotationIntensity={0.18} floatIntensity={0.9}>
          <group position={[x, y, z]} rotation={[0, ry, 0]}>
            <RoundedBox args={[1.5, 1.9, 0.1]} radius={0.06} castShadow>
              <meshStandardMaterial color={CREAM} roughness={0.7} />
            </RoundedBox>
            {[0.55, 0.15, -0.25].map((dy, j) => (
              <mesh key={j} position={[0, dy, 0.07]}>
                <boxGeometry args={[1.05 - j * 0.22, 0.13, 0.03]} />
                <meshStandardMaterial color={j === 0 ? c : EMERALD} emissive={j === 0 ? c : EMERALD} emissiveIntensity={j === 0 && dark ? 0.8 : 0.1} />
              </mesh>
            ))}
          </group>
        </Float>
      ))}
      <ZoneSign zone="blog" lang={lang} position={[0, 0, 5.4]} />
    </group>
  )
}

function ContactTower({ lang, dark, quality }) {
  const beacon = useRef(null)
  const halo = useRef(null)
  useFrame(({ clock }) => {
    const pulse = 0.5 + Math.sin(clock.elapsedTime * 2.4) * 0.5
    if (beacon.current) beacon.current.material.emissiveIntensity = (dark ? 1.4 : 0.6) + pulse * 1.8
    if (halo.current) {
      const s = 1 + pulse * 0.35
      halo.current.scale.set(s, s, s)
      halo.current.material.opacity = 0.55 - pulse * 0.3
    }
  })
  return (
    <group position={[10, 0, -25]}>
      {/* contact-tower.glb replaces base/shaft/rings/windows/beacon;
          label, glow, point light and zone sign stay procedural. */}
      <GlbSlot name="contact-tower">
      <mesh position={[0, 0.5, 0]} receiveShadow>
        <cylinderGeometry args={[2.6, 3.3, 1, 12]} />
        <meshStandardMaterial color={EMERALD} roughness={0.6} metalness={0.25} />
      </mesh>
      <mesh position={[0, 6, 0]} castShadow>
        <cylinderGeometry args={[1.15, 2.05, 11, 12]} />
        <meshStandardMaterial color={EMERALD} roughness={0.5} metalness={0.3} flatShading />
      </mesh>
      {[3.2, 6.4, 9.4].map((y, i) => (
        <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.95 - i * 0.32, 0.09, 8, 36]} />
          <meshStandardMaterial color={i % 2 ? GOLD : LIME} emissive={i % 2 ? GOLD : LIME} emissiveIntensity={dark ? 1.3 : 0.4} roughness={0.4} metalness={0.5} />
        </mesh>
      ))}
      {/* Lit windows spiralling up */}
      {Array.from({ length: 10 }, (_, i) => {
        const a = i * 0.85
        const y = 1.8 + i * 0.95
        const r = 2.02 - i * 0.085
        return (
          <mesh key={`win-${i}`} position={[Math.sin(a) * r, y, Math.cos(a) * r]} rotation={[0, a, 0]}>
            <boxGeometry args={[0.42, 0.55, 0.08]} />
            <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={dark ? 1.7 : 0.5} />
          </mesh>
        )
      })}
      <mesh position={[0, 12.1, 0]}>
        <cylinderGeometry args={[0.07, 0.12, 1.6, 6]} />
        <meshStandardMaterial color={GOLD} roughness={0.4} metalness={0.6} />
      </mesh>
      <mesh ref={beacon} position={[0, 13.15, 0]}>
        <sphereGeometry args={[0.48, 18, 18]} />
        <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={2} />
      </mesh>
      <mesh ref={halo} position={[0, 13.15, 0]}>
        <sphereGeometry args={[0.85, 18, 18]} />
        <meshBasicMaterial color={LIME} transparent opacity={0.35} depthWrite={false} />
      </mesh>
      </GlbSlot>
      <LabelPlane
        title={t(ZONE_LABELS.contact, lang)}
        sub={lang === 'bn' ? 'আপনার আইডিয়া নিয়ে কথা বলি' : "Let's talk about your idea"}
        width={4.4} height={1.8} position={[0, 2.6, 2.35]}
      />
      {quality !== 'low' && <GlowSprite position={[0, 13.15, 0.4]} color={LIME} scale={4.4} opacity={0.55} dark={dark} pulse={2.1} />}
      {quality === 'high' && (
        <pointLight position={[0, 13, 2]} intensity={dark ? 45 : 10} distance={26} decay={2} color={LIME} />
      )}
      <ZoneSign zone="contact" lang={lang} position={[0, 0, 5.6]} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Play-mode rover + camera rig                                        */
/* ------------------------------------------------------------------ */

function Rover({ items, shared, dark, quality }) {
  const playMode = useGameStore((s) => s.playMode)
  const earthMode = useGameStore((s) => s.earthMode)
  const active = playMode && !earthMode // rover never shows in earth mode
  const group = useRef(null)
  const body = useRef(null)
  const wheels = useRef([])
  const keys = useRef(new Set())
  const joystick = useRef({ x: 0, y: 0 })
  const nearTimer = useRef(0)
  const speedRef = useRef(0)
  const layout = useMemo(() => monitorLayout(items.length), [items.length])

  useEffect(() => {
    if (!active) {
      keys.current.clear()
      joystick.current = { x: 0, y: 0 }
      useGameStore.getState().setNearProject(null)
      return undefined
    }
    const down = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault()
      keys.current.add(e.key.toLowerCase())
    }
    const up = (e) => keys.current.delete(e.key.toLowerCase())
    const blur = () => keys.current.clear()
    const joy = (e) => {
      const d = e.detail || {}
      joystick.current = { x: clamp(Number(d.x) || 0, -1, 1), y: clamp(Number(d.y) || 0, -1, 1) }
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    window.addEventListener('game-joystick', joy)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
      window.removeEventListener('game-joystick', joy)
      keys.current.clear()
      joystick.current = { x: 0, y: 0 }
      useGameStore.getState().setNearProject(null)
    }
  }, [active])

  useFrame(({ clock }, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const pos = shared.roverPos
    if (active) {
      const k = keys.current
      let ix = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0)
      let iz = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0)
      ix += joystick.current.x
      iz += -joystick.current.y
      const mag = Math.hypot(ix, iz)
      if (mag > 0.08) {
        const nx = ix / Math.max(mag, 1)
        const nz = iz / Math.max(mag, 1)
        // Camera-relative movement: forward/right from the smoothed camera yaw.
        const yaw = shared.camYaw
        const fx = Math.sin(yaw)
        const fz = Math.cos(yaw)
        const rx = -Math.cos(yaw)
        const rz = Math.sin(yaw)
        const mx = fx * nz + rx * nx
        const mz = fz * nz + rz * nx
        const speed = 9.5 * Math.min(mag, 1)
        pos.x += mx * speed * dt
        pos.z += mz * speed * dt
        const dist = Math.hypot(pos.x, pos.z)
        const maxR = ISLAND_R - 2.2
        if (dist > maxR) { pos.x *= maxR / dist; pos.z *= maxR / dist }
        shared.heading = dampAngle(shared.heading, Math.atan2(mx, mz), 7, dt)
        shared.camYaw = dampAngle(shared.camYaw, shared.heading, 1.35, dt)
        speedRef.current = speed
      } else speedRef.current = 0

      // Nearest project monitor (throttled; only writes on change).
      nearTimer.current += dt
      if (nearTimer.current > 0.15) {
        nearTimer.current = 0
        let best = null
        let bestDist = 4.6
        items.forEach((item, i) => {
          const [mx, , mz] = layout[i].position
          const d = Math.hypot(pos.x - mx, pos.z - mz)
          if (d < bestDist) { bestDist = d; best = item }
        })
        const store = useGameStore.getState()
        const currentKey = store.nearProject?.slug || store.nearProject?.title?.en || null
        const bestKey = best?.slug || best?.title?.en || null
        if (currentKey !== bestKey) store.setNearProject(best)
      }
    }
    if (group.current) {
      group.current.position.set(pos.x, 0, pos.z)
      group.current.rotation.y = shared.heading
    }
    if (body.current) {
      body.current.position.y = Math.sin(clock.elapsedTime * 3.2) * 0.05 + (speedRef.current ? 0.04 : 0)
      body.current.rotation.z = Math.sin(clock.elapsedTime * 2.1) * 0.02
    }
    for (const wheel of wheels.current) {
      if (wheel) wheel.rotation.x += speedRef.current * dt * 2.4
    }
  })

  return (
    <group ref={group} visible={active}>
      <group ref={body}>
        <RoundedBox args={[1.15, 0.55, 1.55]} radius={0.16} position={[0, 0.62, 0]} castShadow>
          <meshStandardMaterial color={EMERALD} roughness={0.4} metalness={0.35} />
        </RoundedBox>
        <mesh position={[0, 1.08, -0.08]} castShadow>
          <sphereGeometry args={[0.46, 20, 16]} />
          <meshStandardMaterial color={CREAM} roughness={0.35} />
        </mesh>
        {/* Visor + headlights face local +z (the heading direction) */}
        <RoundedBox args={[0.62, 0.26, 0.12]} radius={0.05} position={[0, 1.12, 0.34]}>
          <meshStandardMaterial color={DEEP} emissive={LIME} emissiveIntensity={0.85} roughness={0.3} />
        </RoundedBox>
        {[-0.36, 0.36].map((x) => (
          <mesh key={x} position={[x, 0.66, 0.8]}>
            <sphereGeometry args={[0.11, 12, 12]} />
            <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={2.2} />
          </mesh>
        ))}
        <mesh position={[0, 1.62, -0.3]}>
          <cylinderGeometry args={[0.03, 0.03, 0.55, 6]} />
          <meshStandardMaterial color={GOLD} roughness={0.4} metalness={0.6} />
        </mesh>
        <mesh position={[0, 1.95, -0.3]}>
          <sphereGeometry args={[0.1, 12, 12]} />
          <meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={1.8} />
        </mesh>
        <mesh position={[0, 0.34, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.95, 0.05, 8, 40]} />
          <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={1.5} />
        </mesh>
        {quality !== 'low' && (
          <>
            <GlowSprite position={[-0.36, 0.66, 0.95]} color={LIME} scale={0.85} opacity={0.6} dark={dark} />
            <GlowSprite position={[0.36, 0.66, 0.95]} color={LIME} scale={0.85} opacity={0.6} dark={dark} />
            <mesh position={[0, 0.07, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[2.7, 2.7]} />
              <meshBasicMaterial map={glowTexture()} color={LIME} transparent
                opacity={dark ? 0.34 : 0.12} blending={THREE.AdditiveBlending}
                depthWrite={false} toneMapped={false} />
            </mesh>
          </>
        )}
      </group>
      {[[-0.62, 0.52], [0.62, 0.52], [-0.62, -0.52], [0.62, -0.52]].map(([x, z], i) => (
        <mesh
          key={`wheel-${i}`}
          ref={(el) => { wheels.current[i] = el }}
          position={[x, 0.34, z]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
        >
          <cylinderGeometry args={[0.34, 0.34, 0.22, 16]} />
          <meshStandardMaterial color={DEEP} roughness={0.85} />
        </mesh>
      ))}
    </group>
  )
}

function CameraRig({ shared }) {
  const zone = useGameStore((s) => s.zone)
  const playMode = useGameStore((s) => s.playMode)
  const earthMode = useGameStore((s) => s.earthMode)
  const look = useRef(new THREE.Vector3(...ZONE_VIEWS.home.target))
  const desiredPos = useMemo(() => new THREE.Vector3(), [])
  const desiredLook = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera }, dtRaw) => {
    if (earthMode) return // EarthCamera owns the camera
    const dt = Math.min(dtRaw, 0.05)
    if (playMode) {
      const yaw = shared.camYaw
      const fx = Math.sin(yaw)
      const fz = Math.cos(yaw)
      desiredPos.set(shared.roverPos.x - fx * 10.5, 6.8, shared.roverPos.z - fz * 10.5)
      desiredLook.set(shared.roverPos.x + fx * 2.6, 1.4, shared.roverPos.z + fz * 2.6)
    } else {
      const view = ZONE_VIEWS[zone] || ZONE_VIEWS.home
      desiredPos.set(...view.pos)
      desiredLook.set(...view.target)
    }
    const lambda = playMode ? 3.2 : 2.1
    camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredPos.x, lambda, dt)
    camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredPos.y, lambda, dt)
    camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredPos.z, lambda, dt)
    look.current.x = THREE.MathUtils.damp(look.current.x, desiredLook.x, lambda, dt)
    look.current.y = THREE.MathUtils.damp(look.current.y, desiredLook.y, lambda, dt)
    look.current.z = THREE.MathUtils.damp(look.current.z, desiredLook.z, lambda, dt)
    camera.lookAt(look.current)
  })
  return null
}

/* ------------------------------------------------------------------ */
/* Scene + Canvas wrapper                                              */
/* ------------------------------------------------------------------ */

/* Gradient sky dome (vertex colours, fog-exempt) so the emerald fog has a
 * horizon to blend into instead of a flat clear colour. One draw call. */
function SkyDome({ dark }) {
  const geometry = useMemo(() => {
    const geo = new THREE.SphereGeometry(175, 28, 18)
    const pos = geo.attributes.position
    const colors = new Float32Array(pos.count * 3)
    const top = new THREE.Color(dark ? '#04150E' : '#8FD0AE')
    const horizon = new THREE.Color(dark ? '#14503A' : '#E4F6DC')
    const bottom = new THREE.Color(dark ? '#06231B' : '#9CC8AC')
    const mixed = new THREE.Color()
    for (let i = 0; i < pos.count; i += 1) {
      const y = pos.getY(i) / 175 // -1..1
      if (y >= 0) mixed.copy(horizon).lerp(top, Math.pow(y, 0.62))
      else mixed.copy(horizon).lerp(bottom, Math.pow(-y, 0.7))
      colors[i * 3] = mixed.r
      colors[i * 3 + 1] = mixed.g
      colors[i * 3 + 2] = mixed.b
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    return geo
  }, [dark])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh geometry={geometry} frustumCulled={false} renderOrder={-1}>
      <meshBasicMaterial vertexColors side={THREE.BackSide} fog={false}
        depthWrite={false} toneMapped={false} />
    </mesh>
  )
}

/* Explicit renderer setup (R3F defaults are close, but day/night exposure
 * and soft shadows need to follow the toggles, not just first mount). */
function RendererTuning({ dark, quality, effectsEnabled }) {
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  useEffect(() => {
    // With the composer on, ACES runs as its ToneMapping effect and the
    // renderer must stay NoToneMapping or the image tonemaps twice.
    gl.toneMapping = effectsEnabled ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping
    gl.toneMappingExposure = dark ? 1.14 : 1.02
    gl.outputColorSpace = THREE.SRGBColorSpace
    gl.setClearColor(dark ? '#0A2A1F' : '#CDEBD2')
  }, [gl, dark, effectsEnabled])
  useEffect(() => {
    gl.shadowMap.enabled = quality === 'high'
    gl.shadowMap.type = THREE.PCFSoftShadowMap
    // Toggling shadow maps at runtime only takes effect once materials
    // recompile; quality changes are rare, so invalidate them all here.
    scene.traverse((object) => {
      const materials = Array.isArray(object.material) ? object.material : [object.material]
      materials.forEach((material) => { if (material) material.needsUpdate = true })
    })
  }, [gl, scene, quality])
  return null
}

/* FPS governor: reports a 2-second average (first window skipped — shader
 * compile jank) so the wrapper can step DPR down/up within the quality cap. */
function FpsGovernor({ onFps }) {
  const acc = useRef({ frames: 0, time: 0, windows: 0 })
  useFrame((_, dt) => {
    if (dt > 0.25) return // tab switch / hitch, not a frame-rate signal
    const state = acc.current
    state.frames += 1
    state.time += dt
    if (state.time >= 2) {
      state.windows += 1
      if (state.windows > 1 && onFps) onFps(state.frames / state.time)
      state.frames = 0
      state.time = 0
    }
  })
  return null
}

/* ------------------------------------------------------------------ */
/* Earth camera: Google-Earth controls + parabolic fly-to.             */
/* Left-drag pan (truck), right-drag / ctrl+left-drag tilt+orbit,      */
/* wheel zoom-to-cursor, 1-finger pan, 2-finger pinch dolly +          */
/* tilt/orbit. Distance/polar clamped by the controls, target clamped  */
/* to the island in the frame loop. Fly-to arcs rise mid-flight        */
/* (parabola over smoothstep) in ~2.2s; grabbing the camera            */
/* (controlstart / pointer / wheel) cancels instantly.                 */
/* ------------------------------------------------------------------ */

const TARGET_BOX = { x: 34, yMin: 0, yMax: 16, z: 34 }

function EarthCamera({ onUserInteract }) {
  const controlsRef = useRef(null)
  const flight = useRef(null)
  const lastNonce = useRef(0)
  const lastNotify = useRef(0)
  const camera = useThree((state) => state.camera)
  const gl = useThree((state) => state.gl)
  const interactRef = useRef(onUserInteract)
  interactRef.current = onUserInteract

  const notifyInteract = useCallback((throttleMs = 0) => {
    const now = performance.now()
    if (throttleMs && now - lastNotify.current < throttleMs) return
    lastNotify.current = now
    interactRef.current?.()
  }, [])

  // Cancel a flight and hand the camera back to the user controls.
  // Only real canvas pointer/wheel input calls this — HUD pills and the
  // drawer opening must never cancel a flight they just started.
  const cancelFlight = useCallback((notify = true) => {
    if (!flight.current) return
    flight.current = null
    const controls = controlsRef.current
    if (controls) controls.enabled = true
    if (notify) notifyInteract()
  }, [notifyInteract])

  // Configure controls + cancel-on-grab listeners.
  useEffect(() => {
    const controls = controlsRef.current
    if (!controls) return undefined
    controls.mouseButtons.left = ACTION.TRUCK
    controls.mouseButtons.right = ACTION.ROTATE
    controls.mouseButtons.middle = ACTION.DOLLY
    controls.mouseButtons.wheel = ACTION.DOLLY
    controls.touches.one = ACTION.TOUCH_TRUCK
    controls.touches.two = ACTION.TOUCH_DOLLY_ROTATE
    controls.touches.three = ACTION.TOUCH_TRUCK
    controls.minDistance = 7
    controls.maxDistance = 90
    controls.minPolarAngle = 0.15
    controls.maxPolarAngle = 1.42 // ~81deg: never under the island
    controls.dollyToCursor = true
    controls.infinityDolly = false
    controls.truckSpeed = 2.2
    controls.rotateSpeed = 0.9
    // Start aimed at whatever the camera currently faces (home target on
    // first mount), so enabling earth mode never snaps the view.
    const forward = camera.getWorldDirection(new THREE.Vector3())
    const target = camera.position.clone().addScaledVector(forward, 18)
    target.x = clamp(target.x, -TARGET_BOX.x, TARGET_BOX.x)
    target.y = clamp(target.y, TARGET_BOX.yMin, TARGET_BOX.yMax)
    target.z = clamp(target.z, -TARGET_BOX.z, TARGET_BOX.z)
    controls.setTarget(target.x, target.y, target.z, false)

    const dom = gl.domElement
    // Cancel ONLY on real canvas input (target is the canvas itself).
    // HUD/drawer pointer events never reach these listeners, and the
    // controls are pinned to the canvas element below, so clicking a
    // pill cannot truck the camera or cancel its own flight.
    const onWheel = (event) => {
      if (event.target !== dom) return
      if (flight.current) cancelFlight()
      else notifyInteract(600)
    }
    dom.addEventListener('wheel', onWheel, { passive: true })
    const onPointerDown = (event) => {
      if (event.target === dom) cancelFlight()
    }
    dom.addEventListener('pointerdown', onPointerDown)
    // Ctrl/meta + left-drag = tilt+orbit (trackpads have no right-drag).
    // Capture on window so the remap lands before controls read the
    // button action on pointerdown; restored on pointerup.
    const onKeyPointerDown = (event) => {
      if (event.target === dom && event.button === 0 && (event.ctrlKey || event.metaKey)) {
        controls.mouseButtons.left = ACTION.ROTATE
      }
    }
    const onPointerUp = () => { controls.mouseButtons.left = ACTION.TRUCK }
    window.addEventListener('pointerdown', onKeyPointerDown, true)
    window.addEventListener('pointerup', onPointerUp)
    return () => {
      dom.removeEventListener('wheel', onWheel)
      dom.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointerdown', onKeyPointerDown, true)
      window.removeEventListener('pointerup', onPointerUp)
    }
  }, [camera, gl, notifyInteract, cancelFlight])

  // Consume fly requests (HUD pills, Reset, landmark click/double-click)
  // via a store subscription so a request can never be missed by effect
  // ordering, plus an initial check for a request made before mount.
  useEffect(() => {
    const startFlight = (request) => {
      const controls = controlsRef.current
      if (!controls || !request || request.nonce === lastNonce.current) return
      lastNonce.current = request.nonce
      const view = ZONE_VIEWS[request.zone] || ZONE_VIEWS.home
      const toTarget = new THREE.Vector3(...view.target)
      const toPos = new THREE.Vector3(...view.pos)
      if (request.point) {
        // Frame the double-clicked point from the current viewing side.
        toTarget.set(
          clamp(request.point[0], -TARGET_BOX.x, TARGET_BOX.x),
          clamp(request.point[1], 0.5, 14),
          clamp(request.point[2], -TARGET_BOX.z, TARGET_BOX.z),
        )
        const dir = camera.position.clone().sub(toTarget)
        dir.y = 0
        if (dir.lengthSq() < 0.01) dir.set(0, 0, 1)
        dir.normalize()
        const dist = clamp(camera.position.distanceTo(toTarget) * 0.55, 11, 20)
        toPos.copy(toTarget).addScaledVector(dir, dist)
        toPos.y = Math.min(toTarget.y + dist * 0.55, 30)
      }
      const fromPos = camera.position.clone()
      const fromTarget = controls.getTarget(new THREE.Vector3())
      const travel = fromPos.distanceTo(toPos)
      flight.current = {
        t: 0,
        duration: clamp(1.5 + travel * 0.018, 1.7, 2.3), // ~2.2s cross-island
        lift: clamp(travel * 0.35, 2.5, 16),
        fromPos, fromTarget, toPos, toTarget,
      }
      // User controls off during the flight: their damping/update can
      // never fight or snap back the arc. Canvas pointer/wheel still
      // cancels instantly via cancelFlight above.
      controls.enabled = false
    }
    startFlight(useGameStore.getState().flyRequest)
    return useGameStore.subscribe((state, prev) => {
      if (state.flyRequest && state.flyRequest !== prev.flyRequest) {
        startFlight(state.flyRequest)
      }
    })
  }, [camera])

  const scratch = useMemo(() => ({
    pos: new THREE.Vector3(), target: new THREE.Vector3(),
  }), [])
  // drei CameraControls updates at frame priority -1, so this runs after
  // it and can override with the flight arc / target clamp.
  useFrame((_, dtRaw) => {
    const controls = controlsRef.current
    if (!controls) return
    const dt = Math.min(dtRaw, 0.05)
    const active = flight.current
    if (active) {
      active.t += dt / active.duration
      const k = smoothstep(active.t)
      scratch.pos.lerpVectors(active.fromPos, active.toPos, k)
      scratch.pos.y += Math.sin(k * Math.PI) * active.lift // parabolic arc
      scratch.target.lerpVectors(active.fromTarget, active.toTarget, k)
      // Drive the camera directly (guaranteed to move), then sync the
      // controls' internal spherical/target so handing control back at
      // the end of the flight does not snap.
      camera.position.copy(scratch.pos)
      camera.lookAt(scratch.target)
      controls.setLookAt(
        scratch.pos.x, scratch.pos.y, scratch.pos.z,
        scratch.target.x, scratch.target.y, scratch.target.z, false,
      )
      controls.update(0)
      if (active.t >= 1) {
        flight.current = null
        controls.enabled = true
      }
      return
    }
    // Clamp the pan target to the island, shifting camera + target
    // together so the viewing offset (distance/tilt) is preserved.
    controls.getTarget(scratch.target)
    const cx = clamp(scratch.target.x, -TARGET_BOX.x, TARGET_BOX.x)
    const cy = clamp(scratch.target.y, TARGET_BOX.yMin, TARGET_BOX.yMax)
    const cz = clamp(scratch.target.z, -TARGET_BOX.z, TARGET_BOX.z)
    if (cx !== scratch.target.x || cy !== scratch.target.y || cz !== scratch.target.z) {
      controls.getPosition(scratch.pos)
      controls.setLookAt(
        scratch.pos.x + (cx - scratch.target.x),
        scratch.pos.y + (cy - scratch.target.y),
        scratch.pos.z + (cz - scratch.target.z),
        cx, cy, cz, false,
      )
    }
  })

  // domElement pinned to the canvas: HUD pills/drawer (siblings of the
  // canvas wrap) can never truck/orbit the camera or cancel a flight.
  return <CameraControls ref={controlsRef} makeDefault domElement={gl.domElement} />
}

/* Invisible per-zone click targets (earth mode only). Single click
 * flies to the zone view; double-click flies to the clicked point.
 * Drags (e.delta > 6px) and rays through monitors/coworkers/skills
 * are ignored so orbiting and selection keep working. */
function ZoneHitPlanes({ onZoneClick }) {
  const requestFly = useGameStore((state) => state.requestFly)
  const raycaster = useThree((state) => state.raycaster)
  // Hit planes live on layer 1: raycast-only, never rendered, and kept
  // out of the ContactShadows depth pass (its camera sees layer 0).
  useEffect(() => {
    raycaster.layers.enable(1)
    return () => raycaster.layers.disable(1)
  }, [raycaster])
  const handlers = (zone) => ({
    onClick: (event) => {
      if (event.delta > 6 || hitsInteractive(event)) return
      event.stopPropagation()
      requestFly(zone)
      onZoneClick?.(zone)
    },
    onDoubleClick: (event) => {
      if (hitsInteractive(event)) return
      event.stopPropagation()
      requestFly(zone, event.point.toArray())
      onZoneClick?.(zone)
    },
  })
  return (
    <group>
      {GAME_ZONES.map((zone) => {
        const [cx, cz] = ZONE_CENTERS[zone]
        const [width, depth, height] = ZONE_HIT[zone]
        const material = (
          <meshBasicMaterial transparent opacity={0} depthWrite={false}
            colorWrite={false} side={THREE.DoubleSide} />
        )
        return (
          <group key={zone} {...handlers(zone)}>
            <mesh ref={(mesh) => mesh?.layers.set(1)}
              position={[cx, 0.18, cz]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[width, depth]} />
              {material}
            </mesh>
            <mesh ref={(mesh) => mesh?.layers.set(1)}
              position={[cx, height / 2, cz - depth / 2 + 1]}>
              <planeGeometry args={[width, height]} />
              {material}
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

/* Cinematic post: HDR Bloom (emissive/plasma/foam highlights only,
 * luminanceThreshold 1) + ACES ToneMapping + Vignette. The composer
 * switches the renderer to NoToneMapping while mounted, so ACES runs
 * exactly once — here as an effect, in RendererTuning when off. */
function CinematicEffects({ quality, enabled }) {
  if (!enabled) return null
  return (
    <EffectComposer multisampling={quality === 'high' ? 4 : 0} enableNormalPass={false}>
      <Bloom mipmapBlur intensity={0.65} luminanceThreshold={1}
        luminanceSmoothing={0.2} radius={0.75} />
      {/* mode 6 = ToneMappingMode.ACES_FILMIC (default is AGX) */}
      <ToneMapping mode={6} />
      <Vignette offset={0.22} darkness={0.62} eskil={false} />
    </EffectComposer>
  )
}

/* Local image-based lighting: Lightformers baked into a tiny cubemap,
 * no external HDR fetch. Keyed by dark so the bake refreshes on toggle. */
function StudioEnvironment({ dark }) {
  return (
    <Environment key={dark ? 'dark' : 'light'} resolution={64} frames={1}
      environmentIntensity={dark ? 0.5 : 0.35}>
      <color attach="background" args={[dark ? '#0B241C' : '#DFF2DF']} />
      <Lightformer form="rect" intensity={dark ? 2.4 : 3.2} color="#FFF3D6"
        position={[0, 10, 2]} rotation={[Math.PI / 2, 0, 0]} scale={[12, 12, 1]} />
      <Lightformer form="rect" intensity={dark ? 1.8 : 1.1} color="#D6F35B"
        position={[-11, 4, 0]} rotation={[0, Math.PI / 2, 0]} scale={[9, 4, 1]} />
      <Lightformer form="rect" intensity={dark ? 1.4 : 1} color="#C9A86A"
        position={[11, 3, -5]} rotation={[0, -Math.PI / 2.4, 0]} scale={[9, 4, 1]} />
      <Lightformer form="circle" intensity={dark ? 1.2 : 0.8} color="#9FE870"
        position={[0, 6, -12]} scale={[6, 6, 1]} />
      <Lightformer form="rect" intensity={dark ? 0.7 : 1.4} color="#EFFFF2"
        position={[0, 2, 14]} rotation={[0, Math.PI, 0]} scale={[12, 5, 1]} />
    </Environment>
  )
}

function Scene({ projects, demos, services, skills, timeline, coworkers, lang, dark, filter, quality, earthMode, effectsEnabled, onSelectProject, onSelectCoworker, onZoneClick, onUserInteract, onFps }) {
  const items = useMemo(() => projectItems(projects, demos), [projects, demos])
  // Mutable per-frame state shared by rover + camera (no React re-renders).
  const shared = useMemo(() => ({
    roverPos: new THREE.Vector3(0, 0, 24),
    heading: Math.PI, // facing -z, into the island
    camYaw: Math.PI,
  }), [])
  const sparkleCount = quality === 'high' ? 150 : quality === 'medium' ? 85 : 36
  const goldCount = quality === 'high' ? 55 : quality === 'medium' ? 28 : 0
  return (
    <>
      <color attach="background" args={[dark ? '#0A2A1F' : '#CDEBD2']} />
      {/* Emerald fog: starts past the island edge so zones stay crisp,
       * satellite islets and the sea disc melt into the horizon. */}
      <fog attach="fog" args={[dark ? '#0A2A1F' : '#CDEBD2', 54, 128]} />
      <SkyDome dark={dark} />
      <RendererTuning dark={dark} quality={quality} effectsEnabled={effectsEnabled} />
      <StudioEnvironment dark={dark} />
      <FpsGovernor onFps={onFps} />
      <hemisphereLight args={[dark ? '#9FD8B4' : '#EFFFF2', dark ? '#0B241C' : '#7FAE86', dark ? 0.6 : 0.95]} />
      <ambientLight intensity={dark ? 0.16 : 0.34} />
      {/* Key light — the only shadow caster, high quality only, small map,
       * tight frustum; casters are the big forms (trees instanced, towers,
       * monitors, rover), never labels/glow/sprites. */}
      <directionalLight
        position={[24, 34, 18]}
        intensity={dark ? 1.65 : 2.6}
        color={dark ? '#FFE9BE' : '#FFF6E0'}
        castShadow={quality === 'high'}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-40}
        shadow-camera-right={40}
        shadow-camera-top={40}
        shadow-camera-bottom={-40}
        shadow-camera-near={6}
        shadow-camera-far={95}
        shadow-bias={-0.00035}
        shadow-normalBias={0.55}
      />
      {/* Rim/back light from the north-west so silhouettes separate from
       * the fog; no shadows, dropped entirely on low. */}
      {quality !== 'low' && (
        <directionalLight
          position={[-26, 15, -28]}
          intensity={dark ? 0.9 : 0.55}
          color={dark ? '#9FE870' : GOLD}
        />
      )}
      {/* Floating particles: fine lime motes + slower gold dust */}
      <Sparkles
        count={sparkleCount}
        scale={[76, 20, 76]}
        position={[0, 8, 0]}
        size={dark ? 3.2 : 2.2}
        speed={0.32}
        color={dark ? LIME : GOLD}
        opacity={dark ? 0.75 : 0.5}
      />
      {goldCount > 0 && (
        <Sparkles
          count={goldCount}
          scale={[62, 14, 62]}
          position={[0, 5.5, 0]}
          size={5.2}
          speed={0.16}
          color={GOLD}
          opacity={dark ? 0.5 : 0.35}
        />
      )}
      <Island dark={dark} quality={quality} />
      <HomeGate lang={lang} dark={dark} quality={quality} />
      <ProjectsPlaza items={items} lang={lang} dark={dark} quality={quality} filter={filter} onSelectProject={onSelectProject} onZoneClick={onZoneClick} />
      <ServicesBays services={services} lang={lang} dark={dark} quality={quality} />
      <SkillsReactor skills={skills} lang={lang} dark={dark} quality={quality} />
      <JourneyBridge timeline={timeline} lang={lang} dark={dark} quality={quality} />
      <TeamLounge coworkers={coworkers} lang={lang} dark={dark} onSelectCoworker={onSelectCoworker} onZoneClick={onZoneClick} />
      <BlogKiosk lang={lang} dark={dark} />
      <ContactTower lang={lang} dark={dark} quality={quality} />
      <Rover items={items} shared={shared} dark={dark} quality={quality} />
      {earthMode ? (
        <>
          <ZoneHitPlanes onZoneClick={onZoneClick} />
          <EarthCamera onUserInteract={onUserInteract} />
        </>
      ) : (
        <CameraRig shared={shared} />
      )}
      <CinematicEffects quality={quality} enabled={effectsEnabled} />
      {/* Medium has no shadow map, so a cheap 256px contact-shadow pass
       * grounds the rover/buildings; high uses real shadows, low neither. */}
      {quality === 'medium' && (
        <ContactShadows position={[0, 0.06, 0]} scale={78} far={16} blur={2.6} opacity={dark ? 0.36 : 0.26} resolution={256} color="#04150E" />
      )}
    </>
  )
}

export default function World3D({
  projects = [],
  demos = [],
  services = [],
  skills = [],
  timeline = [],
  coworkers = [],
  lang = 'en',
  dark = true,
  filter = 'all',
  earthMode = true,
  onSelectProject,
  onSelectCoworker,
  onZoneClick,
  onUserInteract,
}) {
  const quality = useGameStore((s) => s.quality)
  // Mirror earthMode into the store (scene components read it there) and
  // fly to the current zone whenever earth mode (re)activates.
  useEffect(() => {
    const store = useGameStore.getState()
    store.setEarthMode(earthMode)
    store.setExploring(earthMode)
    if (earthMode) store.requestFly(store.zone)
  }, [earthMode])
  // Postprocessing gate: high always, medium only on fine-pointer /
  // wider screens, low never.
  const [coarseMobile, setCoarseMobile] = useState(false)
  useEffect(() => {
    const check = () => setCoarseMobile(
      window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 820,
    )
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])
  const effectsEnabled = quality === 'high' || (quality === 'medium' && !coarseMobile)
  const dprCap = quality === 'high' ? 1.75 : quality === 'medium' ? 1.5 : 1.25
  const [dpr, setDpr] = useState(dprCap)
  const dprRef = useRef(dprCap)
  const fpsState = useRef({ low: 0, high: 0, lastChange: 0 })
  useEffect(() => {
    dprRef.current = dprCap
    setDpr(dprCap)
    fpsState.current = { low: 0, high: 0, lastChange: 0 }
  }, [dprCap])
  // Adaptive DPR: step down 0.25 after two slow 2s windows, step back up
  // only after three fast ones, never above the quality cap or below 1.
  const handleFps = useCallback((fps) => {
    const state = fpsState.current
    const now = performance.now()
    if (now - state.lastChange < 4000) return
    if (fps < 45) { state.low += 1; state.high = 0 } else if (fps > 58) { state.high += 1; state.low = 0 } else { state.low = 0; state.high = 0 }
    if (state.low >= 2 && dprRef.current > 1) {
      dprRef.current = Math.max(1, dprRef.current - 0.25)
      state.low = 0
      state.lastChange = now
      setDpr(dprRef.current)
    } else if (state.high >= 3 && dprRef.current < dprCap) {
      dprRef.current = Math.min(dprCap, dprRef.current + 0.25)
      state.high = 0
      state.lastChange = now
      setDpr(dprRef.current)
    }
  }, [dprCap])
  return (
    <Canvas
      dpr={dpr}
      gl={{
        antialias: true,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        outputColorSpace: THREE.SRGBColorSpace,
      }}
      camera={{ position: ZONE_VIEWS.home.pos, fov: 45, near: 0.1, far: 260 }}
      shadows={quality === 'high' ? 'soft' : false}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = dark ? 1.14 : 1.02
        gl.outputColorSpace = THREE.SRGBColorSpace
        gl.setClearColor(dark ? '#0A2A1F' : '#CDEBD2')
      }}
      style={{ width: '100%', height: '100%', touchAction: 'none' }}
    >
      <Suspense fallback={null}>
        <Scene
          projects={projects}
          demos={demos}
          services={services}
          skills={skills}
          timeline={timeline}
          coworkers={coworkers}
          lang={lang}
          dark={dark}
          filter={filter}
          quality={quality}
          earthMode={earthMode}
          effectsEnabled={effectsEnabled}
          onFps={handleFps}
          onSelectProject={onSelectProject}
          onSelectCoworker={onSelectCoworker}
          onZoneClick={onZoneClick}
          onUserInteract={onUserInteract}
        />
      </Suspense>
    </Canvas>
  )
}
