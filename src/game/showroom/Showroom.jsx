import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Float, RoundedBox } from '@react-three/drei'

/* Phase 1 futuristic sci-fi showroom foundation (Belal reference):
 * dark reflective floor, central holographic brand core with floating
 * extruded B emblem, ceiling light rings, curved display frames left
 * (projects) / right (services), innovation + journey front panels.
 * No buildings, trees, roads, island or campus. Dynamic content
 * (project screens, drawers, data) stays in World3D / EarthHome. */
const NAVY = '#050D18'; const CYAN = '#00CFFF'; const LIME = '#D6F35B'
const GOLD = '#C9A86A'; const WHITE = '#EAF3F8'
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
  x.clearRect(0, 0, w, h); x.textAlign = 'center'
  x.font = '800 92px system-ui,sans-serif'
  x.fillStyle = WHITE; x.fillText('BelalWeb', w / 2 - 118, 150)
  x.fillStyle = LIME; x.fillText('Creation', w / 2 + 252, 150)
  x.font = '500 46px system-ui,sans-serif'; x.fillStyle = WHITE
  x.fillText('Your Vision, Our Expertise.', w / 2, 228)
}, 1024, 288)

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
  const ref = useRef()
  useFrame(({ clock }) => { if (ref.current) ref.current.rotation.y = Math.sin(clock.elapsedTime * 0.35) * 0.22 })
  return (
    <Float speed={1.4} floatIntensity={0.55} rotationIntensity={0.12}>
      <mesh ref={ref} geometry={geo} position={[0, 4.6, 0]} rotation={[0, 0, -0.06]} castShadow>
        <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={0.55} metalness={0.35} roughness={0.28} />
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

function CurvedFrame({ position, rotationY, accent, title, children }) {
  const titleTex = useMemo(() => textTexture((x, w, h) => {
    x.clearRect(0, 0, w, h); x.font = '800 84px system-ui,sans-serif'
    x.fillStyle = accent; x.fillText('◆', 10, 96)
    x.fillStyle = WHITE; x.fillText(title, 110, 96)
  }, 1024, 140), [title, accent])
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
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

function FrontPanel({ position, rotationY, title, lines, accent }) {
  const tex = useMemo(() => panelTexture(title, lines, accent), [title, lines, accent])
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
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

export default function Showroom({ lang, dark, quality, services = [], skills = [], timeline = [] }) {
  const brand = useMemo(brandTexture, [])
  const serviceTex = useMemo(() => panelTexture(
    lang === 'bn' ? 'আমাদের সার্ভিস' : 'Our Services',
    (services.length ? services : []).map((s) => t(s.title, lang)),
    LIME,
  ), [services, lang])
  const skillLines = useMemo(() => (skills || []).slice(0, 6).map((s) => t(s.name || s.title, lang)), [skills])
  const journeyLines = useMemo(() => (timeline || []).slice(0, 5)
    .map((e) => `${e.year || e.period || ''} ${t(e.title, lang)}`.trim()), [timeline, lang])
  const holo = useRef()
  useFrame(({ clock }) => { if (holo.current) holo.current.rotation.y = clock.elapsedTime * 0.07 })
  return (
    <group>
      {/* seamless dark reflective floor + fake reflection streaks */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 2]} receiveShadow>
        <circleGeometry args={[78, 64]} />
        <meshStandardMaterial color={dark ? '#071120' : '#B9CBD8'} metalness={0.85} roughness={0.18} envMapIntensity={1.7} />
      </mesh>
      {[13, 24, 38, 54].map((r, i) => (
        <mesh key={r} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015 + i * 0.004, 0]}>
          <ringGeometry args={[r - 0.09, r + 0.09, 96]} />
          <meshStandardMaterial color={i % 2 ? GOLD : CYAN} emissive={i % 2 ? GOLD : CYAN} emissiveIntensity={dark ? 0.85 : 0.3} transparent opacity={0.75} />
        </mesh>
      ))}
      <Streak position={[0, 0.03, 9]} color={LIME} scale={[3.2, 17]} opacity={0.34} />
      <Streak position={[-20, 0.03, 7]} rotationY={0.38} color={CYAN} scale={[13, 15]} opacity={0.15} />
      <Streak position={[20, 0.03, 7]} rotationY={-0.38} color={LIME} scale={[13, 15]} opacity={0.13} />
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
          <cylinderGeometry args={[5.4, 5.4, 10.5, 48, 1, true]} />
          <meshBasicMaterial color={CYAN} transparent opacity={dark ? 0.1 : 0.06} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
        {Array.from({ length: 24 }, (_, i) => {
          const a = (i / 24) * Math.PI * 2
          return (
            <mesh key={i} position={[Math.cos(a) * 5.4, 0, Math.sin(a) * 5.4]}>
              <boxGeometry args={[0.035, 10.5, 0.035]} />
              <meshBasicMaterial color={CYAN} transparent opacity={0.32} depthWrite={false} />
            </mesh>
          )
        })}
      </group>
      <mesh position={[0, 10.6, 5.55]} renderOrder={7}>
        <planeGeometry args={[10.5, 2.95]} />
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
      <CurvedFrame position={[-23, 0, -4]} rotationY={0.38} accent={LIME}
        title={lang === 'bn' ? 'আমাদের প্রজেক্ট' : 'Our Projects'} />
      <CurvedFrame position={[23, 0, -4]} rotationY={-0.38} accent={CYAN}
        title={lang === 'bn' ? 'আমাদের সার্ভিস' : 'Our Services'}>
        <mesh position={[-2.2, 5.1, 0.02]} renderOrder={7}>
          <planeGeometry args={[12.6, 8.6]} />
          <meshBasicMaterial map={serviceTex} transparent toneMapped={false} depthWrite={false} />
        </mesh>
        <mesh position={[6.4, 5.1, 0.02]} renderOrder={7}>
          <planeGeometry args={[3.6, 8.6]} />
          <meshBasicMaterial color="#04101E" transparent opacity={0.88} depthWrite={false} />
        </mesh>
      </CurvedFrame>
      {/* skills rear-right floating nodes panel */}
      <FrontPanel position={[29, 0, -16]} rotationY={-0.55} accent={CYAN}
        title={lang === 'bn' ? 'স্কিলস' : 'Skills'}
        lines={skillLines.length ? skillLines : ['React', 'Node.js', 'MongoDB', 'Express']} />
      {/* innovation + journey front installations */}
      <FrontPanel position={[-16, 0, 18]} rotationY={0.42} accent={LIME}
        title={lang === 'bn' ? 'ইনোভেশন প্রদর্শনী' : 'Innovation Exhibition'}
        lines={[lang === 'bn' ? 'Explore • Learn • Innovate' : 'Explore • Learn • Innovate']} />
      <FrontPanel position={[16, 0, 18]} rotationY={-0.42} accent={CYAN}
        title={lang === 'bn' ? 'আমাদের যাত্রা' : 'Our Journey'}
        lines={journeyLines.length ? journeyLines : ['2016 Start', '2019 Growth', '2022 Expansion', '2025 Beyond']} />
      {quality !== 'low' && <pointLight position={[0, 9, 7]} intensity={dark ? 55 : 18} color={CYAN} distance={42} decay={1.8} />}
      <pointLight position={[0, 5, 3]} intensity={dark ? 30 : 10} color={LIME} distance={26} decay={1.8} />
      <color attach="background" args={[dark ? NAVY : '#DCE8F2']} />
    </group>
  )
}
