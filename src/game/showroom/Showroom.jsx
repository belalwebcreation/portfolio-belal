import { useEffect, useMemo, useRef, useState } from 'react'
import { useGameStore } from '../store.js'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Billboard, Float, RoundedBox } from '@react-three/drei'
import BrandStorm, { EmblemHalo, HoloGlass, OrbitSparks, RingGlow, storm } from './BrandStorm.jsx'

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
    if (matRef.current) matRef.current.emissiveIntensity = 0.1 + storm.flash * 0.45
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
function SkillLabel({ name, on, hovered }) {
  // Bigger name plates on phones, where the reactor is far from camera.
  // Only front-half labels show (plus selected/hovered): 12 plates at
  // radius 6.3 overlap each other and the orbs when all are visible.
  const narrow = useThree((state) => state.size.width < 640)
  const plate = narrow ? [3.6, 0.9] : [2.9, 0.73]
  const group = useRef()
  const world = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera }) => {
    if (!group.current) return
    group.current.getWorldPosition(world)
    // Reactor centre is (0, 5.6, 30); show when this orb faces camera.
    const ox = world.x; const oz = world.z - 30
    const cx = camera.position.x; const cz = camera.position.z - 30
    group.current.visible = Boolean(on || hovered || (ox * cx + oz * cz) > 0)
  })
  const tex = useMemo(() => textTexture((x, w, h) => {
    x.fillStyle = on ? 'rgba(214,243,91,0.95)' : 'rgba(4,16,30,0.88)'
    x.beginPath(); x.roundRect(6, 22, w - 12, h - 44, 42); x.fill()
    x.strokeStyle = on ? LIME : CYAN; x.lineWidth = 5; x.stroke()
    x.fillStyle = on ? '#0A1A08' : WHITE; x.textAlign = 'center'; x.textBaseline = 'middle'
    fitFont(x, String(name), w - 60, 64, 800)
    x.fillText(String(name), w / 2, h / 2 + 2)
  }, 512, 128), [name, on])
  useDispose(tex)
  return (
    <Billboard ref={group} position={[0, 1.15, 0]}>
      <mesh renderOrder={8}>
        <planeGeometry args={plate} />
        <meshBasicMaterial map={tex} transparent toneMapped={false} depthWrite={false} />
      </mesh>
    </Billboard>
  )
}
/* Skills reactor (Belal's original): navy/cyan/lime plasma core on a tiered
 * pedestal, tilted orbit rings, glowing white orbs with name labels.
 * Front-centre foreground so it is the first thing seen, never
 * hidden behind the services frame. Skills data arrives grouped
 * ({items:[...]}), so flatten it — the old galaxy read group.name
 * and every label came out blank. */
function makePlasma() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vL;
      void main(){ vN=normalize(normalMatrix*normal); vL=position;
      vec4 mv=modelViewMatrix*vec4(position,1.0); vV=normalize(-mv.xyz);
      gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec3 vL;
      float hash(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
      float noise(vec3 p){ vec3 i=floor(p); vec3 f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
      void main(){
        float fres=pow(1.0-abs(dot(normalize(vN),normalize(vV))),2.2);
        float churn=noise(vL*2.4+vec3(uTime*0.25,-uTime*0.32,uTime*0.18))
                  +0.55*noise(vL*5.2-vec3(uTime*0.4));
        vec3 col=mix(vec3(0.01,0.08,0.20),vec3(0.0,0.65,0.95),smoothstep(0.35,1.05,churn));
        col=mix(col,vec3(0.84,0.95,0.36),smoothstep(0.95,1.35,churn)*0.8);
        col+=vec3(0.0,0.81,1.0)*fres*1.3;
        gl_FragColor=vec4(col*1.12,1.0); }`,
  })
}
function SkillsReactor({ skills, lang, quality, dark, onZoneClick }) {
  const setSelectedSkill = useGameStore((s) => s.setSelectedSkill)
  const selected = useGameStore((s) => s.selectedSkill)
  const orbit = useRef(); const ringA = useRef(); const ringB = useRef(); const core = useRef()
  const plasma = useMemo(makePlasma, [])
  useDispose(plasma)
  useFrame(({ clock }, dt) => {
    if (!REDUCED_MOTION) plasma.uniforms.uTime.value = clock.elapsedTime
    if (REDUCED_MOTION) return
    if (orbit.current) orbit.current.rotation.y += dt * 0.16
    if (ringA.current) { ringA.current.rotation.x += dt * 0.45; ringA.current.rotation.y += dt * 0.28 }
    if (ringB.current) { ringB.current.rotation.z += dt * 0.36; ringB.current.rotation.y -= dt * 0.22 }
    if (core.current) core.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 2) * 0.05)
  })
  const names = useMemo(() => {
    const flat = []
    for (const g of skills || []) {
      const items = g?.items || [g]
      for (const item of items) {
        const name = typeof item === 'string' ? item : t(item?.name || item?.title, lang)
        if (name && !flat.includes(name)) flat.push(name)
      }
    }
    const shown = flat.slice(0, 12)
    // A skill picked in the drawer beyond the first 12 must still
    // highlight in 3D: swap it into the last slot.
    if (selected && flat.includes(selected) && !shown.includes(selected)) shown[shown.length - 1] = selected
    return shown
  }, [skills, lang, selected])
  const titleTex = useMemo(() => textTexture((x, w, h) => {
    x.clearRect(0, 0, w, h); x.textAlign = 'center'
    x.fillStyle = 'rgba(5,16,28,0.94)'
    x.beginPath(); x.roundRect(90, 6, w - 180, h - 12, 40); x.fill()
    x.font = `800 78px ${FONT}`; x.fillStyle = WHITE
    x.fillText(lang === 'bn' ? '✦ স্কিলস রিঅ্যাক্টর' : '✦ Skills Reactor', w / 2, 98)
  }, 1024, 140), [lang])
  useDispose(titleTex)
  return (
    <group position={[0, 0, 30]}>
      {/* tiered pedestal like the original */}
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
      <mesh position={[0, 2.2, 0]} castShadow>
        <cylinderGeometry args={[0.42, 0.75, 1.9, 12]} />
        <meshStandardMaterial color={GOLD} metalness={0.85} roughness={0.3} emissive={GOLD} emissiveIntensity={0.25} />
      </mesh>
      {/* Title on the pedestal front, not above the core: at y=10.6 it
          sat on the same sightline as the brand sign behind it. */}
      <mesh position={[0, 1.95, 6.55]} renderOrder={8}>
        <planeGeometry args={[7.6, 1.04]} />
        <meshBasicMaterial map={titleTex} transparent toneMapped={false} depthWrite={false} />
      </mesh>
      {/* navy/cyan/lime plasma core */}
      <Float speed={REDUCED_MOTION ? 0 : 1.5} rotationIntensity={REDUCED_MOTION ? 0 : 0.1} floatIntensity={REDUCED_MOTION ? 0 : 0.6}>
        <mesh ref={core} position={[0, 5.6, 0]} material={plasma} castShadow
          onClick={(e) => { if (e.delta > 6) return; e.stopPropagation(); onZoneClick?.('skills') }}
          onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer' }}
          onPointerOut={() => { document.body.style.cursor = '' }}>
          <sphereGeometry args={[2.05, quality === 'low' ? 28 : 44, quality === 'low' ? 28 : 44]} />
        </mesh>
      </Float>
      <mesh ref={ringA} position={[0, 5.6, 0]}>
        <torusGeometry args={[3.25, 0.08, 10, 72]} />
        <meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={dark ? 1.1 : 0.4} metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh ref={ringB} position={[0, 5.6, 0]} rotation={[Math.PI / 3, 0, 0]}>
        <torusGeometry args={[3.95, 0.06, 10, 72]} />
        <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={dark ? 1.2 : 0.4} roughness={0.35} />
      </mesh>
      {/* orbiting glowing orbs, each with its skill name */}
      <group ref={orbit}>
        {names.map((name, i) => (
          <SkillOrb key={name} name={name} index={i} count={names.length}
            on={selected === name}
            onPick={() => { setSelectedSkill(selected === name ? null : name); onZoneClick?.('skills') }} />
        ))}
      </group>
      <pointLight position={[0, 6.2, 0]} intensity={dark ? 70 : 18} distance={34} decay={1.8} color={CYAN} />
    </group>
  )
}

function SkillOrb({ name, index, count, on, onPick }) {
  const [hovered, setHovered] = useState(false)
  const a = (index / Math.max(count, 1)) * Math.PI * 2
  return (
    <group position={[Math.cos(a) * 6.3, 5.6 + Math.sin(index * 1.7) * 1.35, Math.sin(a) * 6.3]}>
      <mesh scale={on ? 1.4 : hovered ? 1.18 : 1}
        onClick={(e) => { if (e.delta > 6) return; e.stopPropagation(); onPick() }}
        onPointerOver={(e) => { e.stopPropagation(); setHovered(true); document.body.style.cursor = 'pointer' }}
        onPointerOut={() => { setHovered(false); document.body.style.cursor = '' }}>
        <sphereGeometry args={[0.62, 24, 24]} />
        <meshStandardMaterial color={on ? LIME : WHITE} emissive={on ? LIME : CYAN}
          emissiveIntensity={on ? 1.9 : 1.25} metalness={0.2} roughness={0.2} />
      </mesh>
      <Billboard>
        <mesh renderOrder={3}>
          <circleGeometry args={[1.25, 24]} />
          <meshBasicMaterial color={CYAN} transparent opacity={0.15} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
      </Billboard>
      <SkillLabel name={name} on={on} hovered={hovered} />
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
    if (flashLight.current) flashLight.current.intensity = (dark ? 55 : 18) * (1 + storm.flash * 1.6)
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
      <BrandStorm quality={quality} reducedMotion={REDUCED_MOTION} dark={dark} />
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
      {/* skills reactor front-centre foreground (Belal's original),
          never behind the services frame */}
      <SkillsReactor skills={skills} lang={lang} quality={quality} dark={dark} onZoneClick={onZoneClick} />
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
