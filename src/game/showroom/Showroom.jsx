import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useGameStore } from '../store.js'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Billboard, Float, RoundedBox, useGLTF } from '@react-three/drei'
import { EmblemHalo, HoloGlass, OrbitSparks, RingGlow } from './BrandStorm.jsx'

/* Phase 1 futuristic sci-fi showroom foundation (Belal reference):
 * dark reflective floor, central holographic brand core with floating
 * extruded B emblem, ceiling light rings, curved display frames left
 * (projects) / right (services), innovation + journey front panels.
 * No buildings, trees, roads, island or campus. Dynamic content
 * (project screens, drawers, data) stays in World3D / EarthHome. */
const NAVY = '#050D18'; const CYAN = '#00CFFF'; const LIME = '#D6F35B'
const GOLD = '#C9A86A'; const WHITE = '#EAF3F8'
// Canvas textures / extruded geometry are GPU resources R3F does not
// free for us when created imperatively: dispose on unmount/replace.
const useDispose = (obj) => useEffect(() => () => obj?.dispose?.(), [obj])
const t = (v, lang) => (typeof v === 'string' ? v : v?.[lang] ?? v?.en ?? v?.bn ?? '')
const FONT = '"DM Sans","Hind Siliguri",system-ui,sans-serif'
const REDUCED_MOTION = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function textTexture(draw, w = 1024, h = 512) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8
  return tex
}
// Shrink canvas font until the text fits max width (no clipping).
const fitFont = (x, text, max, size, weight = 700, min = 26) => {
  do { x.font = `${weight} ${size}px ${FONT}`; size -= 2 }
  while (x.measureText(text).width > max && size >= min)
}
const wrapText = (x, text, maxWidth, maxLines) => {
  const words = String(text).split(/\s+/).filter(Boolean); const out = []; let line = ''
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (x.measureText(next).width <= maxWidth || !line) line = next
    else { out.push(line); line = word; if (out.length === maxLines) break }
  }
  if (out.length < maxLines && line) out.push(line)
  if (out.length === maxLines && words.join(' ') !== out.join(' ')) {
    let last = out[maxLines - 1]
    while (last && x.measureText(`${last}…`).width > maxWidth) last = last.replace(/\s+\S+$/, '')
    out[maxLines - 1] = `${last}…`
  }
  return out
}
function panelTexture(title, lines, accent) {
  return textTexture((x, w, h) => {
    x.fillStyle = 'rgba(5,16,28,0.92)'; x.fillRect(0, 0, w, h)
    x.strokeStyle = accent; x.lineWidth = 6; x.strokeRect(14, 14, w - 28, h - 28)
    x.fillStyle = WHITE; fitFont(x, title, w - 112, 64, 700, 40)
    x.fillText(title, 56, 104)
    x.font = `500 38px ${FONT}`
    lines.slice(0, 5).forEach((line, i) => {
      x.fillStyle = accent; x.beginPath(); x.arc(76, 168 + i * 66, 11, 0, 7); x.fill()
      x.fillStyle = WHITE; x.fillText(wrapText(x, line, w - 170, 1)[0] || '', 112, 182 + i * 66)
    })
  })
}
const brandTexture = (dark) => textTexture((x, w, h) => {
  x.clearRect(0, 0, w, h); x.textBaseline = 'middle'
  x.font = `800 185px ${FONT}`
  const a = x.measureText('BelalWeb').width; const b = x.measureText('Creation').width
  const start = (w - a - b) / 2; x.textAlign = 'left'
  x.shadowColor = 'rgba(0,207,255,0.55)'; x.shadowBlur = 26
  x.fillStyle = dark ? WHITE : '#14202E'; x.fillText('BelalWeb', start, 150)
  x.shadowColor = 'rgba(214,243,91,0.6)'
  x.fillStyle = dark ? LIME : '#3F6B00'; x.fillText('Creation', start + a, 150)
  x.shadowBlur = 0; x.textAlign = 'center'
  x.font = `500 88px ${FONT}`; x.fillStyle = dark ? WHITE : '#33475C'
  x.fillText('Your Vision, Our Expertise.', w / 2, 370)
}, 2048, 560)

function BEmblem({ quality }) {
  const geo = useMemo(() => {
    const s = new THREE.Shape()
    // Bold slanted B: stem + two bowls (holes), extruded.
    s.moveTo(-1.5, -2.2); s.lineTo(-0.55, -2.2); s.lineTo(-0.55, 2.2); s.lineTo(-1.5, 2.2)
    s.lineTo(-1.5, -2.2)
    const bowl = (y0, y1, r) => {
      const p = new THREE.Path()
      p.moveTo(-0.55, y0); p.lineTo(0.75, y0)
      p.absarc(0.75, (y0 + y1) / 2, r, -Math.PI / 2, Math.PI / 2, false)
      p.lineTo(-0.55, y1); p.lineTo(-0.55, y0)
      return p
    }
    const outer = new THREE.Shape()
    outer.moveTo(-1.6, -2.3); outer.lineTo(0.85, -2.3)
    outer.absarc(0.85, -1.15, 1.15, -Math.PI / 2, Math.PI / 2, false)
    outer.lineTo(0.7, 0); outer.absarc(0.7, 1.05, 1.05, -Math.PI / 2, Math.PI / 2, false)
    outer.lineTo(-1.6, 2.3); outer.lineTo(-1.6, -2.3)
    outer.holes.push(bowl(-1.75, -0.55, 0.6), bowl(0.5, 1.6, 0.55))
    void s
    const g = new THREE.ExtrudeGeometry(outer, { depth: 0.8, bevelEnabled: true, bevelThickness: 0.16, bevelSize: 0.13, bevelSegments: quality === 'low' ? 2 : quality === 'medium' ? 5 : 8, curveSegments: quality === 'low' ? 24 : quality === 'medium' ? 32 : 48 })
    g.center(); return g
  }, [quality])
  useDispose(geo)
  const ref = useRef(); const matRef = useRef()
  useFrame(({ clock }) => {
    if (ref.current && !REDUCED_MOTION) ref.current.rotation.y = Math.sin(clock.elapsedTime * 0.35) * 0.18
  })
  return (
    <Float speed={REDUCED_MOTION ? 0 : 1.1} floatIntensity={REDUCED_MOTION ? 0 : 0.3} rotationIntensity={REDUCED_MOTION ? 0 : 0.08}>
      <mesh ref={ref} geometry={geo} position={[0, 8.9, 0]} rotation={[0, 0, -0.06]} scale={2.6} castShadow>
        {quality === 'high'
          ? <meshPhysicalMaterial ref={matRef} color={LIME} emissive={LIME} emissiveIntensity={0.1} metalness={0.85} roughness={0.17}
              clearcoat={1} clearcoatRoughness={0.06} envMapIntensity={2.4} />
          : <meshStandardMaterial ref={matRef} color={LIME} emissive={LIME} emissiveIntensity={0.1}
              metalness={quality === 'low' ? 0.7 : 0.85} roughness={quality === 'low' ? 0.25 : 0.2} envMapIntensity={2} />}
      </mesh>
    </Float>
  )
}

function Streak({ position, rotationY = 0, color = CYAN, scale = [1, 1], opacity = 0.3 }) {
  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, rotationY]} renderOrder={2}>
      <planeGeometry args={[scale[0], scale[1]]} />
      <meshBasicMaterial color={color} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} />
    </mesh>
  )
}

function HoverOutline({ w, h, y, label }) {
  const tex = useMemo(() => textTexture((x, cw, ch) => {
    x.fillStyle = 'rgba(5,16,28,0.92)'; x.beginPath(); x.roundRect(6, 6, cw - 12, ch - 12, 42); x.fill()
    x.strokeStyle = LIME; x.lineWidth = 5; x.stroke()
    x.fillStyle = WHITE; x.font = `800 58px ${FONT}`; x.textAlign = 'center'
    x.fillText(label, cw / 2, ch / 2 + 20)
  }, 768, 128), [label])
  useDispose(tex)
  const t2 = 0.14
  return (<group>
    {[[0, y + h / 2, w, t2], [0, y - h / 2, w, t2]].map(([x, yy, ww, hh], i) => (
      <mesh key={i} position={[x, yy, 0.45]}><boxGeometry args={[ww, hh, 0.1]} />
        <meshBasicMaterial color={LIME} toneMapped={false} /></mesh>))}
    {[[-w / 2, y], [w / 2, y]].map(([x, yy], i) => (
      <mesh key={i} position={[x, yy, 0.45]}><boxGeometry args={[t2, h, 0.1]} />
        <meshBasicMaterial color={LIME} toneMapped={false} /></mesh>))}
    <mesh position={[0, y + h / 2 + 1.05, 0.5]} renderOrder={9}>
      <planeGeometry args={[7.2, 1.2]} />
      <meshBasicMaterial map={tex} transparent toneMapped={false} depthWrite={false} /></mesh>
  </group>)
}
const DISPLAYS = [
  { zone: 'projects', at: [-30, -6], r: 11 }, { zone: 'services', at: [30, -6], r: 11 },
  { zone: 'skills', at: [0, 30], r: 8.5 }, { zone: 'journey', at: [20, 22], r: 7 },
  { zone: 'team', at: [38, 16], r: 8 }, { zone: 'blog', at: [-38, 16], r: 7 },
]
function LightLines() {
  const pulses = useRef([])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    pulses.current.forEach((m, i) => {
      if (!m) return
      const k = ((t * 0.09 + i / DISPLAYS.length) % 1)
      const [x, z] = DISPLAYS[i].at
      m.position.set(x * k, 0.22, z * k)
      m.material.opacity = Math.sin(k * Math.PI) * 0.95
    })
  })
  return (<group>
    {DISPLAYS.map(({ zone, at: [x, z] }, i) => {
      const len = Math.hypot(x, z)
      return (<group key={zone}>
        <mesh position={[x / 2, 0.06, z / 2]} rotation={[-Math.PI / 2, 0, Math.atan2(x, z) + Math.PI / 2]}>
          <planeGeometry args={[len, 0.09]} />
          <meshBasicMaterial color={i % 2 ? CYAN : LIME} transparent opacity={0.22}
            blending={THREE.AdditiveBlending} depthWrite={false} /></mesh>
        <mesh ref={(m) => { pulses.current[i] = m }} position={[0, 0.22, 0]}>
          <sphereGeometry args={[0.22, 12, 12]} />
          <meshBasicMaterial color={LIME} transparent toneMapped={false} depthWrite={false} /></mesh>
      </group>)
    })}
  </group>)
}
function SelectedHalo() {
  const zone = useGameStore((s) => s.zone)
  const hover = useGameStore((s) => s.hoverZone)
  const ref = useRef()
  const d = DISPLAYS.find((i) => i.zone === (hover || zone))
  useFrame(({ clock }) => {
    if (ref.current) {
      const s = 1 + Math.sin(clock.elapsedTime * 1.6) * 0.03
      ref.current.scale.set(s, s, 1)
    }
  })
  if (!d) return null
  return (
    <mesh ref={ref} position={[d.at[0], 0.09, d.at[1]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
      <ringGeometry args={[d.r - 0.28, d.r, 72]} />
      <meshBasicMaterial color={LIME} transparent opacity={0.8} toneMapped={false} depthWrite={false} />
    </mesh>
  )
}

function CurvedFrame({ position, rotationY, accent, title, zone, onClick, children }) {
  const [hov, setHov] = useState(false)
  const setHoverZone = useGameStore((s) => s.setHoverZone)
  const titleTex = useMemo(() => textTexture((x, w, h) => {
    x.clearRect(0, 0, w, h); x.font = `800 84px ${FONT}`
    x.fillStyle = accent; x.fillText('◆', 10, 96)
    x.fillStyle = WHITE; x.fillText(title, 110, 96)
  }, 1024, 140), [title, accent])
  useDispose(titleTex)
  return (
    <group position={position} rotation={[0, rotationY, 0]}
      onPointerOver={(e) => { e.stopPropagation(); setHov(true); setHoverZone(zone); document.body.style.cursor = 'pointer' }}
      onPointerOut={() => { setHov(false); setHoverZone(null); document.body.style.cursor = '' }}
      onClick={(e) => { if (e.delta > 6) return; e.stopPropagation(); onClick?.() }}>
      {hov && <HoverOutline w={19.2} h={12.4} y={6} label={title} />}
      <RoundedBox args={[18.4, 11.6, 0.7]} radius={0.55} position={[0, 6, -0.55]} castShadow receiveShadow>
        <meshStandardMaterial color="#0A1622" metalness={0.72} roughness={0.32} envMapIntensity={1.5} />
      </RoundedBox>
      {/* curved metallic side cheeks */}
      {[-9.2, 9.2].map((x) => (
        <mesh key={x} position={[x, 6, 0.4]} castShadow>
          <cylinderGeometry args={[0.62, 0.62, 11.6, 20]} />
          <meshStandardMaterial color="#26343F" metalness={0.9} roughness={0.22} envMapIntensity={1.8} />
        </mesh>
      ))}
      {/* emissive trim top/bottom */}
      {[11.85, 0.15].map((y) => (
        <mesh key={y} position={[0, y, 0.25]}>
          <boxGeometry args={[18.6, 0.14, 0.14]} />
          <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.55} />
        </mesh>
      ))}
      <mesh position={[-4.6, 10.55, 0.02]} renderOrder={7}>
        <planeGeometry args={[8.4, 1.15]} />
        <meshBasicMaterial map={titleTex} transparent toneMapped={false} depthWrite={false} />
      </mesh>
      {children}
    </group>
  )
}

function FrontPanel({ position, rotationY, title, lines, accent, onClick, zone }) {
  const [hov, setHov] = useState(false); const groupRef = useRef()
  useEffect(() => () => { document.body.style.cursor = '' }, [])
  useFrame((_, dt) => { if (groupRef.current) { const k = 1 - Math.exp(-dt * 10); const cur = groupRef.current.scale.x; groupRef.current.scale.setScalar(cur + ((hov ? 1.04 : 1) - cur) * k) } })
  const setHoverZone = useGameStore((s) => s.setHoverZone)
  const tex = useMemo(() => panelTexture(title, lines, accent), [title, lines, accent])
  useDispose(tex)
  return (
    <group ref={groupRef} position={position} rotation={[0, rotationY, 0]} onClick={(e) => { if (e.delta > 6) return; e.stopPropagation(); onClick?.() }} onPointerOver={(e) => { e.stopPropagation(); setHov(true); if (zone) setHoverZone(zone); document.body.style.cursor = 'pointer' }} onPointerOut={() => { setHov(false); setHoverZone(null); document.body.style.cursor = '' }}>
      {hov && <HoverOutline w={11.2} h={4.4} y={1.9} label={title} />}
      <RoundedBox args={[10.5, 3.6, 0.55]} radius={0.28} position={[0, 1.9, 0]} rotation={[-0.1, 0, 0]} castShadow>
        <meshStandardMaterial color="#0A1A28" metalness={0.65} roughness={0.3} envMapIntensity={1.4} />
      </RoundedBox>
      <mesh position={[0, 1.95, 0.32]} rotation={[-0.1, 0, 0]} renderOrder={7}>
        <planeGeometry args={[10, 3.25]} />
        <meshBasicMaterial map={tex} transparent toneMapped={false} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.12, 0.7]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[4.6, 4.85, 48]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.2} transparent opacity={0.85} />
      </mesh>
    </group>
  )
}


function ServiceCard({ service, lang, position, onClick }) {
  const [hov, setHov] = useState(false); const meshRef = useRef()
  useEffect(() => () => { document.body.style.cursor = '' }, [])
  useFrame((_, dt) => { if (meshRef.current) { const k = 1 - Math.exp(-dt * 10); const cur = meshRef.current.scale.x; meshRef.current.scale.setScalar(cur + ((hov ? 1.05 : 1) - cur) * k) } })
  const tex = useMemo(() => textTexture((x, w, h) => {
    x.fillStyle = 'rgba(5,16,28,0.94)'; x.fillRect(0, 0, w, h)
    x.strokeStyle = CYAN; x.lineWidth = 5; x.strokeRect(10, 10, w - 20, h - 20)
    x.fillStyle = LIME; x.font = `800 54px ${FONT}`; x.fillText('◆', 42, 92)
    x.fillStyle = WHITE
    const title = t(service.title, lang); fitFont(x, title, w - 170, 52, 700, 34); x.fillText(title, 118, 92)
    x.font = `400 34px ${FONT}`; x.fillStyle = '#B9D2DE'
    const d = t(service.desc || service.description || service.summary, lang)
    wrapText(x, d, w - 96, 2).forEach((line, i) => x.fillText(line, 48, 152 + i * 42))
  }, 1024, 224), [service, lang])
  useDispose(tex)
  return (
    <mesh ref={meshRef} position={position} renderOrder={7}
      onClick={(e) => { if (e.delta > 6) return; e.stopPropagation(); onClick?.() }}
      onPointerOver={(e) => { e.stopPropagation(); setHov(true); document.body.style.cursor = 'pointer' }}
      onPointerOut={() => { setHov(false); document.body.style.cursor = '' }}>
      <planeGeometry args={[11.8, 2.58]} />
      <meshBasicMaterial map={tex} transparent toneMapped={false} depthWrite={false} />
    </mesh>
  )
}
/* Skill statue (Belal): "YinChuan HuDieJun skill Demo" by ChamberSu1996,
 * CC BY 4.0, replacing the Skills Reactor front-centre. Model bbox
 * x[-1.42,1.23] y[-0.32,2.29] z[-1.02,1.51], face toward +z; the two
 * hand blades curve from hands (~x±0.45,y1.25-1.45 in model space)
 * down/out to tips (left x-0.70,y0 / right x0.68,y0.48). Skill names
 * travel one after another along those blade edges. */
const BLADE_LEFT = [[-1.87, 7.7, 1.9], [-2.55, 6.4, 2.1], [-2.85, 5.0, 2.1], [-2.95, 3.6, 1.9], [-2.89, 2.6, 1.8]]
const BLADE_RIGHT = [[1.87, 8.5, 1.9], [2.55, 7.4, 2.1], [2.8, 6.2, 2.1], [2.85, 5.2, 1.9], [2.8, 4.55, 1.8]]
function BladeSkill({ name, curve, offset, side, on, onPick }) {
  const group = useRef(); const mat = useRef(); const [hovered, setHovered] = useState(false)
  const tex = useMemo(() => textTexture((x, w, h) => {
    x.fillStyle = on ? 'rgba(214,243,91,0.96)' : 'rgba(4,16,30,0.9)'
    x.beginPath(); x.roundRect(6, 18, w - 12, h - 36, 44); x.fill()
    x.strokeStyle = on ? LIME : CYAN; x.lineWidth = 5; x.stroke()
    x.fillStyle = on ? '#0A1A08' : WHITE; x.textAlign = 'center'; x.textBaseline = 'middle'
    fitFont(x, String(name), w - 56, 66, 800)
    x.fillText(String(name), w / 2, h / 2 + 2)
  }, 512, 128), [name, on])
  useDispose(tex)
  const pos = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ clock }) => {
    if (!group.current) return
    const u = REDUCED_MOTION ? offset : (offset + clock.elapsedTime * 0.045) % 1
    curve.getPoint(u, pos)
    group.current.position.set(pos.x + side * 1.55, pos.y, pos.z)
    const fade = Math.min(1, Math.min(u, 1 - u) * 7)
    if (mat.current) mat.current.opacity = 0.25 + fade * 0.75
    const sc = (hovered || on ? 1.12 : 1) * (0.82 + fade * 0.18)
    group.current.scale.setScalar(sc)
  })
  return (
    <Billboard ref={group}>
      <mesh renderOrder={9}
        onClick={(e) => { if (e.delta > 6) return; e.stopPropagation(); onPick() }}
        onPointerOver={(e) => { e.stopPropagation(); setHovered(true); document.body.style.cursor = 'pointer' }}
        onPointerOut={() => { setHovered(false); document.body.style.cursor = '' }}>
        <planeGeometry args={[3.1, 0.78]} />
        <meshBasicMaterial ref={mat} map={tex} transparent toneMapped={false} depthWrite={false} />
      </mesh>
    </Billboard>
  )
}
function StatueModel({ onZoneClick }) {
  const { scene } = useGLTF('/models/skill-statue.glb', false, true)
  const clone = useMemo(() => {
    const copy = scene.clone(true)
    copy.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
    return copy
  }, [scene])
  return <primitive object={clone} position={[0, 2.49, 0]} scale={3.6}
    onClick={(e) => { if (e.delta > 6) return; e.stopPropagation(); onZoneClick?.('skills') }}
    onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer' }}
    onPointerOut={() => { document.body.style.cursor = '' }} />
}
function SkillStatue({ skills, lang, dark, onZoneClick }) {
  const setSelectedSkill = useGameStore((s) => s.setSelectedSkill)
  const selected = useGameStore((s) => s.selectedSkill)
  const names = useMemo(() => {
    const flat = []
    for (const g of skills || []) {
      for (const item of g?.items || [g]) {
        const name = typeof item === 'string' ? item : t(item?.name || item?.title, lang)
        if (name && !flat.includes(name)) flat.push(name)
      }
    }
    return flat
  }, [skills, lang])
  const curves = useMemo(() => [BLADE_LEFT, BLADE_RIGHT].map((pts) =>
    new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)))), [])
  const titleTex = useMemo(() => textTexture((x, w, h) => {
    x.clearRect(0, 0, w, h); x.textAlign = 'center'
    x.fillStyle = 'rgba(5,16,28,0.94)'
    x.beginPath(); x.roundRect(90, 6, w - 180, h - 12, 40); x.fill()
    x.font = `800 78px ${FONT}`; x.fillStyle = WHITE
    x.fillText(lang === 'bn' ? '✦ স্কিলস' : '✦ Skills', w / 2, 98)
  }, 1024, 140), [lang])
  useDispose(titleTex)
  const sides = [names.filter((_, i) => i % 2 === 0), names.filter((_, i) => i % 2 === 1)]
  return (
    <group position={[0, 0, 30]}>
      {[6.4, 5.1, 3.9].map((r, i) => (
        <mesh key={r} position={[0, 0.3 + i * 0.44, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[r, r + 0.3, 0.6, 56]} />
          <meshStandardMaterial color="#0C1B2A" metalness={0.8} roughness={0.26} envMapIntensity={1.6} />
        </mesh>
      ))}
      {[6.45, 5.15].map((r, i) => (
        <mesh key={r} position={[0, 0.62 + i * 0.44, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[r, 0.07, 10, 72]} />
          <meshStandardMaterial color={i ? CYAN : LIME} emissive={i ? CYAN : LIME} emissiveIntensity={1.5} />
        </mesh>
      ))}
      <mesh position={[0, 1.95, 6.55]} renderOrder={8}>
        <planeGeometry args={[7.6, 1.04]} />
        <meshBasicMaterial map={titleTex} transparent toneMapped={false} depthWrite={false} />
      </mesh>
      <Suspense fallback={null}>
        <StatueModel onZoneClick={onZoneClick} />
      </Suspense>
      {/* glowing blade-edge trails the names travel along */}
      {curves.map((curve, i) => (
        <mesh key={i} renderOrder={4}>
          <tubeGeometry args={[curve, 40, 0.045, 6, false]} />
          <meshBasicMaterial color={i ? LIME : CYAN} transparent opacity={0.55}
            blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
      {sides.map((list, side) => list.map((name, i) => (
        <BladeSkill key={name} name={name} curve={curves[side]} side={side ? 1 : -1}
          offset={list.length ? i / list.length : 0} on={selected === name}
          onPick={() => { setSelectedSkill(selected === name ? null : name); onZoneClick?.('skills') }} />
      )))}
      <pointLight position={[0, 7, 4]} intensity={dark ? 70 : 18} distance={34} decay={1.8} color={CYAN} />
    </group>
  )
}
export default function Showroom({ lang, dark, quality, services = [], skills = [], timeline = [], onZoneClick }) {
  const brand = useMemo(() => brandTexture(dark), [dark])
  useDispose(brand)
  const journeyLines = useMemo(() => { const all = timeline || []; return (all.length > 5 ? [all[0], ...all.slice(-4)] : all)
    .map((e) => `${e.year || e.period || ''} ${t(e.title, lang)}`.trim()) }, [timeline, lang])
  const holo = useRef()
  const flashLight = useRef()
  useFrame(({ clock }) => {
    if (holo.current && !REDUCED_MOTION) holo.current.rotation.y = clock.elapsedTime * 0.07
  })
  return (
    <group>
      {/* seamless dark reflective floor + fake reflection streaks */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 2]} receiveShadow>
        <circleGeometry args={[78, quality === 'low' ? 40 : 64]} />
        <meshStandardMaterial color={dark ? '#071120' : '#B9CBD8'} metalness={0.65} roughness={0.28} envMapIntensity={1.15} />
      </mesh>
      {[13, 24, 38, 54].map((r, i) => (
        <mesh key={r} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015 + i * 0.004, 0]}>
          <ringGeometry args={[r - 0.09, r + 0.09, 96]} />
          <meshStandardMaterial color={i % 2 ? GOLD : CYAN} emissive={i % 2 ? GOLD : CYAN} emissiveIntensity={dark ? 0.85 : 0.3} transparent opacity={0.75} />
        </mesh>
      ))}
      <Streak position={[0, 0.03, 9]} color={LIME} scale={[3.2, 17]} opacity={0.5} />
      <Streak position={[-26, 0.03, 5]} rotationY={0.38} color={CYAN} scale={[13, 15]} opacity={0.15} />
      <Streak position={[26, 0.03, 5]} rotationY={-0.38} color={LIME} scale={[13, 15]} opacity={0.13} />
      {/* central circular platform */}
      {[8.6, 7.2, 5.7].map((r, i) => (
        <mesh key={r} position={[0, 0.28 + i * 0.42, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[r, r + 0.25, 0.55, 64]} />
          <meshStandardMaterial color="#0C1B2A" metalness={0.8} roughness={0.26} envMapIntensity={1.6} />
        </mesh>
      ))}
      {[8.65, 7.25].map((r, i) => (
        <mesh key={r} position={[0, 0.58 + i * 0.42, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[r, 0.07, 10, 80]} />
          <meshStandardMaterial color={i ? CYAN : LIME} emissive={i ? CYAN : LIME} emissiveIntensity={1.5} />
        </mesh>
      ))}
      <EmblemHalo dark={dark} reducedMotion={REDUCED_MOTION} />
      <BEmblem quality={quality} />
      <OrbitSparks quality={quality} reducedMotion={REDUCED_MOTION} dark={dark} />
      {/* transparent holographic cylinder + brand */}
      <group ref={holo} position={[0, 8.9, 0]}>
        <HoloGlass radius={7.3} height={14} segments={quality === 'low' ? 28 : quality === 'medium' ? 40 : 48} dark={dark} reducedMotion={REDUCED_MOTION} />
        {/* 24 holo lines as ONE instanced draw call (was 24 meshes) */}
        <instancedMesh key={quality} args={[undefined, undefined, quality === 'low' ? 12 : 24]}
          ref={(mesh) => {
            if (!mesh) return
            const m = new THREE.Matrix4(); const count = quality === 'low' ? 12 : 24
            for (let i = 0; i < count; i++) {
              const a = (i / count) * Math.PI * 2
              m.makeTranslation(Math.cos(a) * 7.3, 0, Math.sin(a) * 7.3)
              mesh.setMatrixAt(i, m)
            }
            mesh.instanceMatrix.needsUpdate = true
          }}>
          <boxGeometry args={[0.035, 14, 0.035]} />
          <meshBasicMaterial color={CYAN} transparent opacity={0.14} depthWrite={false} />
        </instancedMesh>
      </group>
      <mesh position={[0, 16.3, 3.5]} renderOrder={7} onClick={(e) => { if (e.delta > 6) return; e.stopPropagation(); onZoneClick?.('home') }}>
        <planeGeometry args={[11.5, 3.14]} />
        <meshBasicMaterial map={brand} transparent toneMapped={false} depthWrite={false} />
      </mesh>
      {/* ceiling light rings */}
      {[[10.5, 19.7, LIME], [8.2, 18.6, CYAN], [13.5, 20.8, GOLD]].map(([r, y, color]) => (
        <mesh key={r} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[r, 0.16, 12, 96]} />
          <meshStandardMaterial color="#1A2836" emissive={color} emissiveIntensity={dark ? 1.15 : 0.4} metalness={0.8} roughness={0.3} />
        </mesh>
      ))}
      {[[10.5, 19.7, LIME], [8.2, 18.6, CYAN], [13.5, 20.8, GOLD]].map(([r, y, color]) => (
        <RingGlow key={r} radius={r} y={y} color={color} strength={dark ? 0.5 : 0.18} segments={quality === 'low' ? 48 : quality === 'medium' ? 64 : 96} />
      ))}
      {/* curved display frames: projects left (screens added by
          World3D ProjectsPlaza in front), services right with list */}
      {/* Projects: single large Monitoring Station GLB (World3D ProjectsPlaza) replaces the curved frame/wall. */}
      <CurvedFrame position={[30, 0, -6]} rotationY={-0.38} accent={CYAN} zone="services" onClick={() => onZoneClick?.('services')}
        title={lang === 'bn' ? 'আমাদের সেবা' : 'Our Services'}>
        {(services || []).slice(0, 3).map((sv, i) => (
          <ServiceCard key={sv._id || sv.id || i} service={sv} lang={lang}
            position={[-2.2, 8.1 - i * 2.95, 0.06]} onClick={() => onZoneClick?.('services')} />
        ))}
      </CurvedFrame>
      {/* skill statue front-centre foreground, names travelling
          along its two blade edges */}
      <SkillStatue skills={skills} lang={lang} dark={dark} onZoneClick={onZoneClick} />
      {/* innovation + journey front installations */}
      <FrontPanel position={[-20, 0, 22]} rotationY={0.42} accent={LIME}
        zone="services" title={lang === 'bn' ? 'আরও সেবা' : 'More Services'}
        lines={(services || []).slice(3, 6).map((s) => t(s.title, lang))} onClick={() => onZoneClick?.('services')} />
      <FrontPanel position={[20, 0, 22]} rotationY={-0.42} accent={CYAN}
        zone="journey" title={lang === 'bn' ? 'আমাদের যাত্রা' : 'Our Journey'}
        lines={journeyLines.length ? journeyLines : [lang === 'bn' ? 'যাত্রার গল্প শীঘ্রই আসছে' : 'Journey story coming soon']} onClick={() => onZoneClick?.('journey')} />
      {quality !== 'low' && <pointLight ref={flashLight} position={[0, 9, 7]} intensity={dark ? 55 : 18} color={CYAN} distance={42} decay={1.8} />}
      <pointLight position={[0, 5, 3]} intensity={dark ? 30 : 10} color={LIME} distance={26} decay={1.8} />
      {quality === 'high' && <LightLines />}
      {quality === 'high' && <SelectedHalo />}
      <color attach="background" args={[dark ? NAVY : '#DCE8F2']} />
    </group>
  )
}
