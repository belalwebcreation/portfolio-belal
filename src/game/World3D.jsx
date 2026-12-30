import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, Float, RoundedBox, Sparkles } from '@react-three/drei'
import { useGameStore } from './store.js'

/*
 * Emerald island campus — procedural geometry only.
 * No GLB, no HDR, no external texture/font downloads (CSP/offline safe):
 * every label/screen is a locally generated CanvasTexture (system fonts),
 * the only loaded image is the same-origin /profile.jpg (with a canvas
 * fallback), plus project thumbnails / coworker avatars when the API
 * provides them (also with canvas fallbacks if they fail or are blocked).
 * drei Html and drei Text are intentionally NOT used (Text fetches a font).
 *
 * Default export is the full <Canvas> wrapper; the parent (GameHome) owns
 * the HUD, joystick UI and any WebGL error fallback. Touch joystick input
 * arrives as window CustomEvent 'game-joystick' with detail {x, y}
 * (x: -1 left .. 1 right, y: -1 up/forward .. 1 down/back).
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

function ZoneSign({ zone, lang, position, rotationY = 0 }) {
  const label = ZONE_LABELS[zone]
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.8, 0]}>
        <cylinderGeometry args={[0.07, 0.09, 1.6, 8]} />
        <meshStandardMaterial color={GOLD} roughness={0.45} metalness={0.55} />
      </mesh>
      <LabelPlane title={t(label, lang)} width={3.4} height={1.05} position={[0, 2.05, 0]} />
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
const TREE_GREENS = ['#1E5B40', '#27734F', '#174A34', '#2E7D52']

function Nature({ dark }) {
  return (
    <group>
      {TREES.map(([x, z, s], i) => (
        <group key={`tree-${i}`} position={[x, 0, z]} scale={s}>
          <mesh position={[0, 0.7, 0]} castShadow>
            <cylinderGeometry args={[0.16, 0.24, 1.4, 7]} />
            <meshStandardMaterial color="#5A4632" roughness={1} />
          </mesh>
          <mesh position={[0, 2.1, 0]} castShadow>
            <coneGeometry args={[1.25, 2.4, 8]} />
            <meshStandardMaterial color={TREE_GREENS[i % TREE_GREENS.length]} roughness={0.9} flatShading />
          </mesh>
          <mesh position={[0, 3.25, 0]} castShadow>
            <coneGeometry args={[0.85, 1.8, 8]} />
            <meshStandardMaterial color={TREE_GREENS[(i + 1) % TREE_GREENS.length]} roughness={0.9} flatShading />
          </mesh>
        </group>
      ))}
      {LAMPS.map(([x, z], i) => (
        <group key={`lamp-${i}`} position={[x, 0, z]}>
          <mesh position={[0, 1.3, 0]}>
            <cylinderGeometry args={[0.06, 0.08, 2.6, 6]} />
            <meshStandardMaterial color={DEEP} roughness={0.6} metalness={0.4} />
          </mesh>
          <mesh position={[0, 2.75, 0]}>
            <sphereGeometry args={[0.24, 14, 14]} />
            <meshStandardMaterial
              color={i % 2 ? GOLD : LIME}
              emissive={i % 2 ? GOLD : LIME}
              emissiveIntensity={dark ? 2.2 : 0.55}
            />
          </mesh>
          <mesh position={[0, 3.02, 0]}>
            <coneGeometry args={[0.42, 0.3, 8]} />
            <meshStandardMaterial color={EMERALD} roughness={0.7} />
          </mesh>
        </group>
      ))}
      {/* Floating satellite islets */}
      {[[-46, 2.5, 14, 1], [47, 4, 6, 1.25], [-42, 5, -24, 0.9], [44, 1.5, -28, 1.1], [0, 7, -52, 1.35]].map(([x, y, z, s], i) => (
        <Float key={`islet-${i}`} speed={1.1} rotationIntensity={0.08} floatIntensity={0.7}>
          <group position={[x, y, z]} scale={s}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[3.4, 24]} />
              <meshStandardMaterial color={dark ? '#1C4A38' : '#A9CFA9'} roughness={1} />
            </mesh>
            <mesh position={[0, -2.4, 0]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[3, 4.8, 9]} />
              <meshStandardMaterial color="#3E4A42" roughness={1} flatShading />
            </mesh>
            <mesh position={[0.6, 1.5, 0]}>
              <coneGeometry args={[1.1, 2.6, 8]} />
              <meshStandardMaterial color={TREE_GREENS[i % TREE_GREENS.length]} roughness={0.9} flatShading />
            </mesh>
            <mesh position={[-1.2, 0.45, 0.6]}>
              <sphereGeometry args={[0.3, 12, 12]} />
              <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={dark ? 1.8 : 0.4} />
            </mesh>
          </group>
        </Float>
      ))}
    </group>
  )
}

function Island({ dark }) {
  const paths = [
    [[0, 19], [0, -2]], [[0, 9], [-13, 10]], [[0, 9], [13, 10]],
    [[0, -2], [-13, -13]], [[0, -2], [13, -12]], [[-13, -15], [-10, -23]],
    [[13, -14], [10, -23]], [[-10, -25], [10, -25]],
  ]
  return (
    <group>
      {/* Void / sea disc far below */}
      <mesh position={[0, -9, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[110, 48]} />
        <meshStandardMaterial color={dark ? '#06231B' : '#9CC8AC'} roughness={1} />
      </mesh>
      {/* Floating island body: grass top, soil layer, rocky underside */}
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[ISLAND_R, 56]} />
        <meshStandardMaterial color={dark ? '#17402F' : '#8FC48F'} roughness={1} />
      </mesh>
      <mesh position={[0, -1.25, 0]}>
        <cylinderGeometry args={[ISLAND_R, 29, 2.5, 56]} />
        <meshStandardMaterial color={dark ? '#2C3A30' : '#6E7F68'} roughness={1} flatShading />
      </mesh>
      <mesh position={[0, -9.5, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[29, 14, 11]} />
        <meshStandardMaterial color={dark ? '#24332B' : '#5F7263'} roughness={1} flatShading />
      </mesh>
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
      <ZonePad center={ZONE_CENTERS.home} radius={8} dark={dark} />
      <ZonePad center={ZONE_CENTERS.projects} radius={10} scaleX={1.08} dark={dark} />
      <ZonePad center={ZONE_CENTERS.services} radius={9.5} scaleX={1.08} dark={dark} accent={GOLD} />
      <ZonePad center={ZONE_CENTERS.skills} radius={7.2} dark={dark} />
      <ZonePad center={ZONE_CENTERS.journey} radius={9.5} scaleX={1.15} dark={dark} accent={GOLD} />
      <ZonePad center={ZONE_CENTERS.team} radius={9} scaleX={1.1} dark={dark} />
      <ZonePad center={ZONE_CENTERS.blog} radius={6.2} dark={dark} accent={GOLD} />
      <ZonePad center={ZONE_CENTERS.contact} radius={6.2} dark={dark} />
      <Nature dark={dark} />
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

function HomeGate({ lang, dark }) {
  const portrait = usePortraitTexture()
  const gem = useRef(null)
  useFrame((_, dt) => { if (gem.current) gem.current.rotation.y += dt * 0.7 })
  return (
    <group position={[0, 0, 20]}>
      {/* BW monolith arch */}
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
      <pointLight position={[0, 5, 4]} intensity={dark ? 55 : 12} distance={24} color={LIME} />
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

function useMonitorTexture(item, lang) {
  const title = t(item.title, lang)
  const made = useMemo(() => {
    const m = makeCanvas(640, 512)
    drawMonitor(m.ctx, 640, 512, item, lang, null)
    m.texture.needsUpdate = true
    return m
  }, [item, lang, title])
  useEffect(() => {
    const src = item.thumbnail || item.thumbnailUrl || item.image
    if (!src) return undefined
    let alive = true
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      if (!alive) return
      drawMonitor(made.ctx, 640, 512, item, lang, img)
      made.texture.needsUpdate = true
    }
    img.onerror = () => { /* canvas fallback already drawn */ }
    img.src = src
    return () => { alive = false; img.onload = null; img.onerror = null }
  }, [made, item, lang])
  useEffect(() => () => made.texture.dispose(), [made])
  return made.texture
}

function Monitor({ item, lang, dark, matched, dimmed, position, rotationY, onSelect }) {
  const texture = useMonitorTexture(item, lang)
  const [hovered, setHovered] = useState(false)
  const ring = useRef(null)
  useFrame(({ clock }) => {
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
      <RoundedBox args={[1.5, 1.05, 0.9]} radius={0.08} position={[0, 0.52, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={EMERALD} roughness={0.6} metalness={0.2} />
      </RoundedBox>
      <mesh position={[0, 1.35, 0]}>
        <cylinderGeometry args={[0.09, 0.09, 0.7, 8]} />
        <meshStandardMaterial color={GOLD} roughness={0.4} metalness={0.6} />
      </mesh>
      <group
        position={[0, 2.75, 0]}
        scale={scale}
        onClick={(e) => { e.stopPropagation(); onSelect?.(item) }}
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
        <mesh position={[0, -1.48, 0.02]}>
          <boxGeometry args={[1.1, 0.09, 0.09]} />
          <meshStandardMaterial color={item.kind === 'demo' ? GOLD : LIME} emissive={item.kind === 'demo' ? GOLD : LIME} emissiveIntensity={dark ? 1.5 : 0.5} />
        </mesh>
      </group>
    </group>
  )
}

function ProjectsPlaza({ items, lang, dark, filter, onSelectProject }) {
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
            matched={Boolean(filtering && matched)}
            dimmed={Boolean(filtering && !matched)}
            position={layout[i].position}
            rotationY={layout[i].rotationY}
            onSelect={onSelectProject}
          />
        )
      })}
      {items.length === 0 && (
        <LabelPlane
          title={lang === 'bn' ? 'প্রজেক্ট আসছে শীঘ্রই' : 'Projects coming soon'}
          width={5} height={1.6} position={[-15, 2.6, 9]}
        />
      )}
      <pointLight position={[-15, 6, 14]} intensity={dark ? 40 : 8} distance={26} color={GOLD} />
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

function ServiceBay({ group, lang, dark, position }) {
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
    </group>
  )
}

function ServicesBays({ services, lang, dark }) {
  const grouped = useMemo(() => groupServices(services), [services])
  return (
    <group>
      {grouped.map((group, i) => (
        <ServiceBay key={group.key} group={group} lang={lang} dark={dark} position={[9.6 + i * 5.4, 0, 7.5]} />
      ))}
      <pointLight position={[15, 6, 13]} intensity={dark ? 36 : 8} distance={26} color={LIME} />
      <ZoneSign zone="services" lang={lang} position={[15, 0, 15.2]} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Skills reactor                                                      */
/* ------------------------------------------------------------------ */

function SkillNode({ name, angle, radius, baseY, index, dark, selected, onPick }) {
  const texture = useLabelTexture({ title: name, w: 512, h: 128 })
  const color = index % 3 === 1 ? GOLD : LIME
  const [hovered, setHovered] = useState(false)
  return (
    <group position={[Math.cos(angle) * radius, baseY, Math.sin(angle) * radius]}>
      <mesh
        scale={selected ? 1.45 : hovered ? 1.25 : 1}
        onClick={(e) => { e.stopPropagation(); onPick(name) }}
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
      <sprite position={[0, 0.95, 0]} scale={[2.5, 0.62, 1]}>
        <spriteMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  )
}

function SkillsReactor({ skills, lang, dark }) {
  const selectedSkill = useGameStore((s) => s.selectedSkill)
  const setSelectedSkill = useGameStore((s) => s.setSelectedSkill)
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
        <mesh ref={core} position={[0, 3.6, 0]} castShadow>
          <sphereGeometry args={[1.35, 28, 28]} />
          <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={dark ? 1.15 : 0.45} roughness={0.25} />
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
            selected={selectedSkill === name}
            onPick={setSelectedSkill}
          />
        ))}
      </group>
      {names.length === 0 && (
        <LabelPlane title={lang === 'bn' ? 'দক্ষতা শীঘ্রই' : 'Skills coming soon'} width={4.4} height={1.4} position={[0, 2.2, 3.4]} />
      )}
      <pointLight position={[0, 4.2, 0]} intensity={dark ? 65 : 14} distance={24} color={LIME} />
      <ZoneSign zone="skills" lang={lang} position={[0, 0, 6.4]} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Journey bridge pillars                                              */
/* ------------------------------------------------------------------ */

function JourneyBridge({ timeline, lang, dark }) {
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

function CoworkerOrb({ coworker, lang, dark, position, onSelect }) {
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
          onClick={(e) => { e.stopPropagation(); onSelect?.(coworker) }}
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

function TeamLounge({ coworkers, lang, dark, onSelectCoworker }) {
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

function ContactTower({ lang, dark }) {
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
      <LabelPlane
        title={t(ZONE_LABELS.contact, lang)}
        sub={lang === 'bn' ? 'আপনার আইডিয়া নিয়ে কথা বলি' : "Let's talk about your idea"}
        width={4.4} height={1.8} position={[0, 2.6, 2.35]}
      />
      <pointLight position={[0, 13, 2]} intensity={dark ? 45 : 10} distance={26} color={LIME} />
      <ZoneSign zone="contact" lang={lang} position={[0, 0, 5.6]} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Play-mode rover + camera rig                                        */
/* ------------------------------------------------------------------ */

function Rover({ items, shared }) {
  const playMode = useGameStore((s) => s.playMode)
  const group = useRef(null)
  const body = useRef(null)
  const wheels = useRef([])
  const keys = useRef(new Set())
  const joystick = useRef({ x: 0, y: 0 })
  const nearTimer = useRef(0)
  const speedRef = useRef(0)
  const layout = useMemo(() => monitorLayout(items.length), [items.length])

  useEffect(() => {
    if (!playMode) {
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
  }, [playMode])

  useFrame(({ clock }, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const pos = shared.roverPos
    if (playMode) {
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
    <group ref={group} visible={playMode}>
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
  const look = useRef(new THREE.Vector3(...ZONE_VIEWS.home.target))
  const desiredPos = useMemo(() => new THREE.Vector3(), [])
  const desiredLook = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera }, dtRaw) => {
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

function Scene({ projects, demos, services, skills, timeline, coworkers, lang, dark, filter, quality, onSelectProject, onSelectCoworker }) {
  const items = useMemo(() => projectItems(projects, demos), [projects, demos])
  // Mutable per-frame state shared by rover + camera (no React re-renders).
  const shared = useMemo(() => ({
    roverPos: new THREE.Vector3(0, 0, 24),
    heading: Math.PI, // facing -z, into the island
    camYaw: Math.PI,
  }), [])
  const sparkleCount = quality === 'high' ? 170 : quality === 'medium' ? 90 : 40
  return (
    <>
      <color attach="background" args={[dark ? '#071A13' : '#CDEBD2']} />
      <fog attach="fog" args={[dark ? '#071A13' : '#CDEBD2', 58, 135]} />
      <hemisphereLight args={[dark ? '#9FD8B4' : '#EFFFF2', dark ? '#0B241C' : '#7FAE86', dark ? 0.55 : 0.95]} />
      <ambientLight intensity={dark ? 0.28 : 0.5} />
      <directionalLight
        position={[20, 30, 16]}
        intensity={dark ? 1.35 : 2.4}
        color={dark ? '#FFE9BE' : '#FFF6E0'}
        castShadow={quality === 'high'}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-42}
        shadow-camera-right={42}
        shadow-camera-top={42}
        shadow-camera-bottom={-42}
        shadow-camera-far={90}
      />
      <Sparkles
        count={sparkleCount}
        scale={[76, 20, 76]}
        position={[0, 8, 0]}
        size={dark ? 3.2 : 2.2}
        speed={0.32}
        color={dark ? LIME : GOLD}
        opacity={dark ? 0.75 : 0.5}
      />
      <Island dark={dark} />
      <HomeGate lang={lang} dark={dark} />
      <ProjectsPlaza items={items} lang={lang} dark={dark} filter={filter} onSelectProject={onSelectProject} />
      <ServicesBays services={services} lang={lang} dark={dark} />
      <SkillsReactor skills={skills} lang={lang} dark={dark} />
      <JourneyBridge timeline={timeline} lang={lang} dark={dark} />
      <TeamLounge coworkers={coworkers} lang={lang} dark={dark} onSelectCoworker={onSelectCoworker} />
      <BlogKiosk lang={lang} dark={dark} />
      <ContactTower lang={lang} dark={dark} />
      <Rover items={items} shared={shared} />
      <CameraRig shared={shared} />
      {quality === 'high' && (
        <ContactShadows position={[0, 0.06, 0]} scale={78} far={16} blur={2.6} opacity={dark ? 0.42 : 0.3} resolution={512} color="#04150E" />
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
  onSelectProject,
  onSelectCoworker,
}) {
  const quality = useGameStore((s) => s.quality)
  return (
    <Canvas
      dpr={[1, quality === 'high' ? 1.75 : quality === 'medium' ? 1.5 : 1.25]}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ position: ZONE_VIEWS.home.pos, fov: 45, near: 0.1, far: 240 }}
      shadows={quality === 'high'}
      onCreated={({ gl }) => { gl.setClearColor(dark ? '#071A13' : '#CDEBD2') }}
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
          onSelectProject={onSelectProject}
          onSelectCoworker={onSelectCoworker}
        />
      </Suspense>
    </Canvas>
  )
}
