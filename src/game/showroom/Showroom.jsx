import { useEffect, useMemo, useRef, useState } from 'react'
import { useGameStore } from '../store.js'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Billboard, Float, RoundedBox } from '@react-three/drei'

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

function textTexture(draw, w = 1024, h = 512) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8
  return tex
}
function panelTexture(title, lines, accent) {
  return textTexture((x, w, h) => {
    x.fillStyle = 'rgba(5,16,28,0.92)'; x.fillRect(0, 0, w, h)
    x.strokeStyle = accent; x.lineWidth = 6; x.strokeRect(14, 14, w - 28, h - 28)
    x.fillStyle = WHITE; x.font = '700 64px system-ui,sans-serif'
    x.fillText(title, 56, 104)
    x.font = '500 40px system-ui,sans-serif'
    lines.slice(0, 7).forEach((line, i) => {
      x.fillStyle = accent; x.beginPath(); x.arc(76, 176 + i * 62, 11, 0, 7); x.fill()
      x.fillStyle = WHITE; x.fillText(String(line).slice(0, 34), 112, 190 + i * 62)
    })
  })
}
const brandTexture = () => textTexture((x, w, h) => {
  x.clearRect(0, 0, w, h); x.textBaseline = 'middle'
  x.font = '800 185px system-ui,sans-serif'
  const a = x.measureText('BelalWeb').width; const b = x.measureText('Creation').width
  const start = (w - a - b) / 2; x.textAlign = 'left'
  x.shadowColor = 'rgba(0,207,255,0.55)'; x.shadowBlur = 26
  x.fillStyle = WHITE; x.fillText('BelalWeb', start, 150)
  x.shadowColor = 'rgba(214,243,91,0.6)'
  x.fillStyle = LIME; x.fillText('Creation', start + a, 150)
  x.shadowBlur = 0; x.textAlign = 'center'
  x.font = '500 88px system-ui,sans-serif'; x.fillStyle = WHITE
  x.fillText('Your Vision, Our Expertise.', w / 2, 370)
}, 2048, 560)

function BEmblem() {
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
    const g = new THREE.ExtrudeGeometry(outer, { depth: 0.55, bevelEnabled: true, bevelThickness: 0.09, bevelSize: 0.09, bevelSegments: 2, curveSegments: 24 })
    g.center(); return g
  }, [])
  useDispose(geo)
  const ref = useRef()
  useFrame(({ clock }) => { if (ref.current) ref.current.rotation.y = Math.sin(clock.elapsedTime * 0.35) * 0.22 })
  return (
    <Float speed={1.4} floatIntensity={0.55} rotationIntensity={0.12}>
      <mesh ref={ref} geometry={geo} position={[0, 4.6, 0]} rotation={[0, 0, -0.06]} castShadow>
        <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={0.85} metalness={0.45} roughness={0.2} envMapIntensity={1.8} />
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
    x.fillStyle = WHITE; x.font = '800 58px system-ui,sans-serif'; x.textAlign = 'center'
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
  { zone: 'skills', at: [40, -24], r: 8 }, { zone: 'journey', at: [20, 22], r: 7 },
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
    x.clearRect(0, 0, w, h); x.font = '800 84px system-ui,sans-serif'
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
          <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.5} />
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
  const [hov, setHov] = useState(false)
  const setHoverZone = useGameStore((s) => s.setHoverZone)
  const tex = useMemo(() => panelTexture(title, lines, accent), [title, lines, accent])
  useDispose(tex)
  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={hov ? 1.04 : 1} onClick={(e) => { e.stopPropagation(); onClick?.() }} onPointerOver={(e) => { e.stopPropagation(); setHov(true); if (zone) setHoverZone(zone); document.body.style.cursor = 'pointer' }} onPointerOut={() => { setHov(false); setHoverZone(null); document.body.style.cursor = '' }}>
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
  const [hov, setHov] = useState(false)
  const tex = useMemo(() => textTexture((x, w, h) => {
    x.fillStyle = 'rgba(5,16,28,0.94)'; x.fillRect(0, 0, w, h)
    x.strokeStyle = CYAN; x.lineWidth = 5; x.strokeRect(10, 10, w - 20, h - 20)
    x.fillStyle = LIME; x.font = '800 54px system-ui,sans-serif'; x.fillText('◆', 42, 92)
    x.fillStyle = WHITE; x.font = '700 52px system-ui,sans-serif'
    const title = t(service.title, lang); x.fillText(title.slice(0, 30), 118, 92)
    x.font = '400 38px system-ui,sans-serif'; x.fillStyle = '#B9D2DE'
    x.fillText(t(service.description || service.summary, lang).slice(0, 52), 48, 168)
  }, 1024, 224), [service, lang])
  useDispose(tex)
  return (
    <mesh position={position} scale={hov ? 1.05 : 1} renderOrder={7}
      onClick={(e) => { e.stopPropagation(); onClick?.() }}
      onPointerOver={(e) => { e.stopPropagation(); setHov(true); document.body.style.cursor = 'pointer' }}
      onPointerOut={() => { setHov(false); document.body.style.cursor = '' }}>
      <planeGeometry args={[11.8, 2.58]} />
      <meshBasicMaterial map={tex} transparent toneMapped={false} depthWrite={false} />
    </mesh>
  )
}
function SkillLabel({ name, on }) {
  const tex = useMemo(() => textTexture((x, w, h) => {
    x.fillStyle = on ? 'rgba(214,243,91,0.95)' : 'rgba(4,16,30,0.88)'
    x.beginPath(); x.roundRect(6, 22, w - 12, h - 44, 42); x.fill()
    x.strokeStyle = on ? LIME : CYAN; x.lineWidth = 5; x.stroke()
    x.fillStyle = on ? '#0A1A08' : WHITE; x.textAlign = 'center'; x.textBaseline = 'middle'
    x.font = '800 64px system-ui,sans-serif'; x.fillText(String(name).slice(0, 18), w / 2, h / 2 + 2)
  }, 512, 128), [name, on])
  useDispose(tex)
  return (
    <Billboard position={[0, 1.15, 0]}>
      <mesh renderOrder={12}>
        <planeGeometry args={[3.7, 0.92]} />
        <meshBasicMaterial map={tex} transparent toneMapped={false} depthWrite={false} depthTest={false} />
      </mesh>
    </Billboard>
  )
}
/* Skills galaxy: spiral orbit rings + glowing labeled nodes around a
 * bright core, tilted toward the overview camera so it reads from
 * home (the old small panel hid behind the services frame). */
function SkillsGalaxy({ skills, lang, quality, onZoneClick }) {
  const setSelectedSkill = useGameStore((s) => s.setSelectedSkill)
  const selected = useGameStore((s) => s.selectedSkill)
  const spin = useRef(); const core = useRef()
  useFrame(({ clock }, dt) => {
    if (spin.current) spin.current.rotation.z += dt * 0.06
    if (core.current) { const s = 1 + Math.sin(clock.elapsedTime * 1.6) * 0.08; core.current.scale.setScalar(s) }
  })
  const list = (skills || []).slice(0, 14)
  const rings = [3.1, 5.0, 6.9]
  const nodes = list.map((sk, i) => {
    const ring = i % 3; const r = rings[ring]
    const a = (i / Math.max(list.length, 1)) * Math.PI * 2 * 1.7 + ring * 0.9
    return { sk, name: t(sk.name || sk.title, lang), x: Math.cos(a) * r, y: Math.sin(a) * r * 0.62, r, a }
  })
  const titleTex = useMemo(() => textTexture((x, w, h) => {
    x.clearRect(0, 0, w, h); x.font = '800 92px system-ui,sans-serif'; x.textAlign = 'center'
    x.fillStyle = CYAN; x.fillText('✦', w / 2 - 190, 104)
    x.fillStyle = WHITE; x.fillText(lang === 'bn' ? 'স্কিলস গ্যালাক্সি' : 'Skills Galaxy', w / 2 + 40, 104)
  }, 1024, 140), [lang])
  useDispose(titleTex)
  return (
    <group position={[40, 10.5, -24]} rotation={[-0.12, -0.42, 0]}>
      <mesh position={[0, 6.1, 0]} renderOrder={8}>
        <planeGeometry args={[9.5, 1.3]} />
        <meshBasicMaterial map={titleTex} transparent toneMapped={false} depthWrite={false} />
      </mesh>
      <group ref={spin}>
        {rings.map((r, i) => (
          <mesh key={r} scale={[1, 0.62, 1]} renderOrder={3}>
            <ringGeometry args={[r - 0.045, r + 0.045, 96]} />
            <meshBasicMaterial color={i === 1 ? LIME : CYAN} transparent opacity={0.55} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
        ))}
        {/* spiral arm */}
        {quality !== 'low' && Array.from({ length: 90 }).map((_, i) => {
          const a = i * 0.24; const r = 0.7 + i * 0.075
          return (
            <mesh key={i} position={[Math.cos(a) * r, Math.sin(a) * r * 0.62, -0.15]} renderOrder={3}>
              <circleGeometry args={[0.055 + (i % 5) * 0.016, 8]} />
              <meshBasicMaterial color={i % 4 ? CYAN : LIME} transparent opacity={0.8} depthWrite={false} blending={THREE.AdditiveBlending} />
            </mesh>
          )
        })}
        {nodes.map(({ name, x, y }, i) => {
          const on = selected === name
          return (
            <group key={name + i} position={[x, y, 0.25]}>
              {/* connecting line to core */}
              <mesh position={[-x / 2, -y / 2, -0.2]} rotation={[0, 0, Math.atan2(y, x)]} renderOrder={2}>
                <planeGeometry args={[Math.hypot(x, y), 0.035]} />
                <meshBasicMaterial color={CYAN} transparent opacity={0.28} depthWrite={false} blending={THREE.AdditiveBlending} />
              </mesh>
              <mesh scale={on ? 1.45 : 1}
                onClick={(e) => { e.stopPropagation(); setSelectedSkill(on ? null : name); onZoneClick?.('skills') }}
                onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer' }}
                onPointerOut={() => { document.body.style.cursor = '' }}>
                <icosahedronGeometry args={[0.52, 1]} />
                <meshStandardMaterial color={on ? LIME : CYAN} emissive={on ? LIME : CYAN} emissiveIntensity={on ? 1.9 : 1.15} metalness={0.35} roughness={0.2} />
              </mesh>
              <mesh renderOrder={3}>
                <circleGeometry args={[0.95, 24]} />
                <meshBasicMaterial color={on ? LIME : CYAN} transparent opacity={0.16} depthWrite={false} blending={THREE.AdditiveBlending} />
              </mesh>
              <SkillLabel name={name} on={on} />
            </group>
          )
        })}
      </group>
      {/* bright core (outside spin so label stays readable) */}
      <mesh ref={core} onClick={(e) => { e.stopPropagation(); onZoneClick?.('skills') }}
        onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer' }}
        onPointerOut={() => { document.body.style.cursor = '' }}>
        <icosahedronGeometry args={[1.05, 2]} />
        <meshStandardMaterial color={WHITE} emissive={CYAN} emissiveIntensity={1.7} metalness={0.3} roughness={0.15} />
      </mesh>
      <mesh renderOrder={3}>
        <circleGeometry args={[2.1, 32]} />
        <meshBasicMaterial color={CYAN} transparent opacity={0.14} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <pointLight intensity={26} color={CYAN} distance={30} decay={1.8} />
    </group>
  )
}

export default function Showroom({ lang, dark, quality, services = [], skills = [], timeline = [], onZoneClick }) {
  const brand = useMemo(brandTexture, [])
  useDispose(brand)
  const journeyLines = useMemo(() => (timeline || []).slice(0, 5)
    .map((e) => `${e.year || e.period || ''} ${t(e.title, lang)}`.trim()), [timeline, lang])
  const holo = useRef()
  useFrame(({ clock }) => { if (holo.current) holo.current.rotation.y = clock.elapsedTime * 0.07 })
  return (
    <group>
      {/* seamless dark reflective floor + fake reflection streaks */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 2]} receiveShadow>
        <circleGeometry args={[78, quality === 'low' ? 40 : 64]} />
        <meshStandardMaterial color={dark ? '#071120' : '#B9CBD8'} metalness={0.92} roughness={0.1} envMapIntensity={2.3} />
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
      <BEmblem />
      {/* transparent holographic cylinder + brand */}
      <group ref={holo} position={[0, 8.6, 0]}>
        <mesh renderOrder={4}>
          <cylinderGeometry args={[5.4, 5.4, 10.5, quality === 'low' ? 28 : 48, 1, true]} />
          <meshBasicMaterial color={CYAN} transparent opacity={dark ? 0.16 : 0.08} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
        {/* 24 holo lines as ONE instanced draw call (was 24 meshes) */}
        <instancedMesh key={quality} args={[undefined, undefined, quality === 'low' ? 12 : 24]}
          ref={(mesh) => {
            if (!mesh) return
            const m = new THREE.Matrix4(); const count = quality === 'low' ? 12 : 24
            for (let i = 0; i < count; i++) {
              const a = (i / count) * Math.PI * 2
              m.makeTranslation(Math.cos(a) * 5.4, 0, Math.sin(a) * 5.4)
              mesh.setMatrixAt(i, m)
            }
            mesh.instanceMatrix.needsUpdate = true
          }}>
          <boxGeometry args={[0.035, 10.5, 0.035]} />
          <meshBasicMaterial color={CYAN} transparent opacity={0.32} depthWrite={false} />
        </instancedMesh>
      </group>
      <mesh position={[0, 10.4, 5.55]} renderOrder={7} onClick={(e) => { e.stopPropagation(); onZoneClick?.('home') }}>
        <planeGeometry args={[12.4, 3.39]} />
        <meshBasicMaterial map={brand} transparent toneMapped={false} depthWrite={false} />
      </mesh>
      {/* ceiling light rings */}
      {[[10.5, 17.5, LIME], [8.2, 16.4, CYAN], [13.5, 18.6, GOLD]].map(([r, y, color]) => (
        <mesh key={r} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[r, 0.16, 12, 96]} />
          <meshStandardMaterial color="#1A2836" emissive={color} emissiveIntensity={dark ? 1.15 : 0.4} metalness={0.8} roughness={0.3} />
        </mesh>
      ))}
      {/* curved display frames: projects left (screens added by
          World3D ProjectsPlaza in front), services right with list */}
      <CurvedFrame position={[-30, 0, -6]} rotationY={0.38} accent={LIME} zone="projects" onClick={() => onZoneClick?.('projects')}
        title={lang === 'bn' ? 'আমাদের প্রজেক্ট' : 'Our Projects'} />
      <CurvedFrame position={[30, 0, -6]} rotationY={-0.38} accent={CYAN} zone="services" onClick={() => onZoneClick?.('services')}
        title={lang === 'bn' ? 'আমাদের সার্ভিস' : 'Our Services'}>
        {(services || []).slice(0, 3).map((sv, i) => (
          <ServiceCard key={sv._id || sv.id || i} service={sv} lang={lang}
            position={[-2.2, 8.1 - i * 2.95, 0.06]} onClick={() => onZoneClick?.('services')} />
        ))}
        <mesh position={[6.4, 5.1, 0.02]} renderOrder={7}>
          <planeGeometry args={[3.6, 8.6]} />
          <meshBasicMaterial color="#04101E" transparent opacity={0.88} depthWrite={false} />
        </mesh>
      </CurvedFrame>
      {/* skills galaxy rear-right, raised + tilted so it is visible
          in the home overview (old panel hid behind services frame) */}
      <SkillsGalaxy skills={skills} lang={lang} quality={quality} onZoneClick={onZoneClick} />
      {/* innovation + journey front installations */}
      <FrontPanel position={[-20, 0, 22]} rotationY={0.42} accent={LIME}
        zone="services" title={lang === 'bn' ? 'ইনোভেশন প্রদর্শনী' : 'Innovation Exhibition'}
        lines={[lang === 'bn' ? 'Explore • Learn • Innovate' : 'Explore • Learn • Innovate']} onClick={() => onZoneClick?.('services')} />
      <FrontPanel position={[20, 0, 22]} rotationY={-0.42} accent={CYAN}
        zone="journey" title={lang === 'bn' ? 'আমাদের যাত্রা' : 'Our Journey'}
        lines={journeyLines.length ? journeyLines : ['2016 Start', '2019 Growth', '2022 Expansion', '2025 Beyond']} onClick={() => onZoneClick?.('journey')} />
      {quality !== 'low' && <pointLight position={[0, 9, 7]} intensity={dark ? 55 : 18} color={CYAN} distance={42} decay={1.8} />}
      <pointLight position={[0, 5, 3]} intensity={dark ? 30 : 10} color={LIME} distance={26} decay={1.8} />
      {quality === 'high' && <LightLines />}
      {quality === 'high' && <SelectedHalo />}
      <color attach="background" args={[dark ? NAVY : '#DCE8F2']} />
    </group>
  )
}
