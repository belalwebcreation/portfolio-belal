import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { BUILDINGS, CAMPUS } from '../config/campusLayout.js'
import { MAT, PALETTE, interiorTexture } from '../config/campusMaterials.js'

/*
 * Full corporate campus buildings matching Belal's reference image:
 * Projects Pavilion (west, curved LED media wall), Development
 * Center (east), Team Collaboration (front-left), Innovation Lab
 * (front-right, glass dome), roundabout fountain with glowing B,
 * entrance gate, perimeter wall/fence, street lamps, low-poly cars.
 * Existing interactive zone objects (monitors with live bezel
 * iframe, service bays, skill nodes, coworker orbs) are relocated
 * in front of / inside these buildings by World3D — this file is
 * architecture only. 90/10 palette, lime/gold accents, no neon.
 */

export function signTexture(title, sub, accent = PALETTE.lime, icon = '') {
  const canvas = document.createElement('canvas')
  canvas.width = 1024; canvas.height = 384
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#101826'; ctx.fillRect(0, 0, 1024, 384)
  ctx.fillStyle = accent
  ctx.font = '700 150px system-ui, "Segoe UI", sans-serif'
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'
  if (icon) ctx.fillText(icon, 56, 150)
  ctx.fillStyle = '#F2F4EC'
  ctx.font = '700 92px system-ui, "Segoe UI", sans-serif'
  const words = title.split(' ')
  const lines = words.length > 1 && title.length > 14
    ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')]
    : [title]
  lines.forEach((line, i) => ctx.fillText(line, icon ? 300 : 64, 118 + i * 104))
  if (sub) {
    ctx.fillStyle = accent; ctx.font = '500 44px system-ui, sans-serif'
    ctx.fillText(sub, icon ? 304 : 68, 118 + lines.length * 104)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.anisotropy = 8; tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function ledWallTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024; canvas.height = 384
  const ctx = canvas.getContext('2d')
  const grad = ctx.createLinearGradient(0, 0, 1024, 384)
  grad.addColorStop(0, '#F4F9FF'); grad.addColorStop(1, '#CFE4F8')
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 1024, 384)
  const cards = [
    ['Royal Bangla', '#7A1F1F'], ['Rajshahi Bazar', '#1E5C3A'],
    ['Swad Ghor', '#8A4B12'], ['Pathshala CBS', '#1B2A3D'],
    ['Sojib Auto GPS', '#14424E'], ['Business Demo', '#3A3A6E'],
  ]
  cards.forEach(([name, color], i) => {
    const x = 28 + (i % 3) * 330; const y = 26 + Math.floor(i / 3) * 178
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x, y, 304, 152)
    ctx.fillStyle = color; ctx.fillRect(x, y, 304, 62)
    ctx.fillStyle = '#FFFFFF'; ctx.font = '700 30px system-ui, sans-serif'
    ctx.fillText(name, x + 18, y + 42)
    ctx.fillStyle = '#9AA39C'
    for (let r = 0; r < 3; r += 1) ctx.fillRect(x + 18, y + 84 + r * 22, 240 - r * 46, 10)
  })
  const tex = new THREE.CanvasTexture(canvas)
  tex.anisotropy = 8; tex.colorSpace = THREE.SRGBColorSpace
  return tex
}


/* Existing project preview images shown on the Projects LED wall
 * (same files the monitor screens use; live iframe unchanged). */
const LED_PREVIEWS = ['royal-bangla', 'rajshahi-bazar', 'swad-ghor', 'business-demo']
  .map((name) => {
    const tex = new THREE.TextureLoader().load(`/previews/${name}.webp`)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 8
    return tex
  })

/* Glass skybridge Main HQ <-> Development Center (reference). */
function Skybridge({ dark, quality }) {
  const high = quality === 'high'
  return (
    <group position={[17.8, 9.6, -17]} rotation={[0, -Math.atan2(6, 7.2), 0]}>
      <mesh castShadow={high}>
        <boxGeometry args={[10.4, 2.5, 2.6]} />
        <meshPhysicalMaterial {...MAT.smokedGlass(dark)} />
      </mesh>
      <mesh position={[0, 0, 1.24]}>
        <planeGeometry args={[9.8, 1.9]} />
        <meshBasicMaterial map={interiorTexture(2)} toneMapped={false}
          transparent opacity={dark ? 0.95 : 0.5} />
      </mesh>
      <mesh position={[0, 0, -1.24]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[9.8, 1.9]} />
        <meshBasicMaterial map={interiorTexture(3)} toneMapped={false}
          transparent opacity={dark ? 0.95 : 0.5} />
      </mesh>
      {[1.42, -1.42].map((y) => (
        <mesh key={`deck${y}`} position={[0, y, 0]} castShadow={high}>
          <boxGeometry args={[10.8, 0.34, 3]} />
          <meshStandardMaterial {...MAT.charcoalMetal} />
        </mesh>
      ))}
      {[-4.8, -2.4, 0, 2.4, 4.8].map((x) => (
        <mesh key={`post${x}`} position={[x, 0, 1.36]}>
          <boxGeometry args={[0.14, 2.5, 0.14]} />
          <meshStandardMaterial {...MAT.charcoalMetal} />
        </mesh>
      ))}
      {/* warm under-bridge wash */}
      <mesh position={[0, -1.62, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[10, 2.6]} />
        <meshBasicMaterial color={PALETTE.interiorWarm} transparent
          opacity={dark ? 0.28 : 0.08} depthWrite={false} />
      </mesh>
    </group>
  )
}

export function Instanced({ items, castShadow = false, receiveShadow = false, children }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const m = new THREE.Matrix4(); const q = new THREE.Quaternion(); const e = new THREE.Euler()
    items.forEach((item, i) => {
      e.set(item.rotation?.[0] || 0, item.rotation?.[1] || 0, item.rotation?.[2] || 0)
      q.setFromEuler(e)
      m.compose(new THREE.Vector3(...item.position), q,
        new THREE.Vector3(...(item.scale || [1, 1, 1])))
      mesh.setMatrixAt(i, m)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.count = items.length
  }, [items])
  if (!items.length) return null
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]}
      castShadow={castShadow} receiveShadow={receiveShadow} frustumCulled={false}>
      {children}
    </instancedMesh>
  )
}

/* Generic glass office block: concrete frame, smoked-glass curtain
 * with warm interior cards, mullion grid, sign panel, parapet,
 * rooftop solar/HVAC/green roof. Front faces +z (south). */
function GlassBuilding({ spec, sign, sub, icon, dark, quality, variant = 0, dome = false, ledWall = false, greenRoof = false, signY = null, signScale = 1 }) {
  const { position, width: W, depth: D, height: H, rotationY = 0 } = spec
  const high = quality === 'high'
  const floors = Math.max(2, Math.round(H / 3.1))
  const fh = H / floors
  const signTex = useMemo(() => signTexture(sign, sub, PALETTE.lime, icon), [sign, sub, icon])
  const ledTex = useMemo(() => (ledWall ? ledWallTexture() : null), [ledWall])
  const interiors = useMemo(() => [0, 1, 2].map((i) => interiorTexture(variant + i)), [variant])
  const mullions = useMemo(() => {
    const items = []
    for (let x = -W / 2; x <= W / 2 + 0.01; x += 1.55) {
      items.push({ position: [x, H / 2, D / 2 + 0.14], scale: [0.1, H, 0.1] })
      items.push({ position: [x, H / 2, -D / 2 - 0.14], scale: [0.1, H, 0.1] })
    }
    for (let f = 0; f <= floors; f += 1) {
      items.push({ position: [0, f * fh, D / 2 + 0.14], scale: [W, 0.16, 0.1] })
      items.push({ position: [0, f * fh, -D / 2 - 0.14], scale: [W, 0.16, 0.1] })
    }
    for (const side of [-1, 1]) {
      for (let z = -D / 2; z <= D / 2 + 0.01; z += 1.6) {
        items.push({ position: [side * (W / 2 + 0.14), H / 2, z], scale: [0.1, H, 0.1] })
      }
    }
    return items
  }, [W, D, H, floors, fh])

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.09, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <planeGeometry args={[W + 3.4, D + 3.4]} />
        <meshBasicMaterial color="#05090F" transparent opacity={dark ? 0.42 : 0.22} depthWrite={false} />
      </mesh>
      <mesh position={[0, H / 2, 0]} castShadow={high} receiveShadow>
        <boxGeometry args={[W, H, D]} />
        <meshStandardMaterial {...MAT.concrete([4, 2])} />
      </mesh>
      {[D / 2 + 0.07, -D / 2 - 0.07].map((z) => (
        <mesh key={`glass${z}`} position={[0, H / 2, z]}>
          <boxGeometry args={[W - 0.7, H - 0.5, 0.07]} />
          <meshPhysicalMaterial {...MAT.smokedGlass(dark)} />
        </mesh>
      ))}
      {[-1, 1].map((side) => (
        <mesh key={`side${side}`} position={[side * (W / 2 + 0.07), H / 2, 0]}>
          <boxGeometry args={[0.07, H - 0.5, D - 0.7]} />
          <meshPhysicalMaterial {...MAT.smokedGlass(dark)} />
        </mesh>
      ))}
      {/* Interior cards OUTSIDE the concrete core, behind glass
          (core face D/2, card D/2+0.02, glass D/2+0.07) on all
          four faces — inside the core they were hidden/black. */}
      {Array.from({ length: floors }, (_, f) => (
        <group key={`int${f}`}>
          <mesh position={[0, f * fh + fh / 2, D / 2 + 0.02]}>
            <planeGeometry args={[W - 1.6, fh - 0.55]} />
            <meshBasicMaterial map={interiors[f % 3]} toneMapped={false}
              transparent opacity={dark ? 0.98 : 0.55} />
          </mesh>
          <mesh position={[0, f * fh + fh / 2, -D / 2 - 0.02]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[W - 1.6, fh - 0.55]} />
            <meshBasicMaterial map={interiors[(f + 1) % 3]} toneMapped={false}
              transparent opacity={dark ? 0.98 : 0.55} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh key={`side-int${side}`}
              position={[side * (W / 2 + 0.02), f * fh + fh / 2, 0]}
              rotation={[0, side * Math.PI / 2, 0]}>
              <planeGeometry args={[D - 1.6, fh - 0.55]} />
              <meshBasicMaterial map={interiors[(f + 2) % 3]} toneMapped={false}
                transparent opacity={dark ? 0.98 : 0.55} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Warm uplights / column washes on the front corners */}
      {[-1, 1].map((side) => (
        <group key={`uplight${side}`}>
          <mesh position={[side * (W / 2 - 0.7), H / 2, D / 2 + 0.2]}>
            <planeGeometry args={[1.3, H]} />
            <meshBasicMaterial color={PALETTE.interiorWarm} transparent
              opacity={dark ? 0.34 : 0.08} depthWrite={false} />
          </mesh>
          <mesh position={[side * (W / 2 - 0.7), 0.22, D / 2 + 0.6]}>
            <boxGeometry args={[0.55, 0.22, 0.32]} />
            <meshStandardMaterial color={PALETTE.interiorWarm}
              emissive={PALETTE.interiorWarm} emissiveIntensity={dark ? 1.4 : 0.3} />
          </mesh>
        </group>
      ))}
      <Instanced items={mullions}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial {...MAT.charcoalMetal} />
      </Instanced>
      {/* Sign panel on the facade (architectural, not floating) */}
      <mesh position={[-W / 4, signY ?? H - 1.9, D / 2 + 0.24]}>
        <boxGeometry args={[(W / 2 - 0.6) * signScale, 3.1 * signScale, 0.18]} />
        <meshStandardMaterial {...MAT.charcoalMetal} />
      </mesh>
      <mesh position={[-W / 4, signY ?? H - 1.9, D / 2 + 0.35]}>
        <planeGeometry args={[(W / 2 - 1) * signScale, 2.9 * signScale]} />
        <meshBasicMaterial map={signTex} toneMapped={false} />
      </mesh>
      <mesh position={[0, H + 0.54, D / 2 + 0.28]}>
        <boxGeometry args={[W + 0.5, 0.09, 0.09]} />
        <meshStandardMaterial color={PALETTE.interiorWarm} emissive={PALETTE.interiorWarm}
          emissiveIntensity={dark ? 1.35 : 0.3} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={`edge${side}`} position={[side * (W / 2 + 0.16), H / 2, D / 2 + 0.16]}>
          <boxGeometry args={[0.09, H, 0.09]} />
          <meshStandardMaterial color={PALETTE.interiorWarm} emissive={PALETTE.interiorWarm}
            emissiveIntensity={dark ? 1.1 : 0.25} />
        </mesh>
      ))}
      {ledWall && (
        <group position={[W / 4 + 0.4, H - 3.4, D / 2 + 0.55 - 9.5]}>
          {/* Bright white-blue curved LED banner right of the sign.
              Cylinder theta 0 faces +z, so the segment is centred on
              -0.525..+0.525 (front); the old 0.82PI start faced the
              backing into the building. Centre sits 9.5 behind the
              facade so the arc surface lands at D/2 + 0.55. The
              clickable project screens (World3D ProjectsPlaza) sit
              in 2 rows on this banner. */}
          <mesh>
            <cylinderGeometry args={[9.5, 9.5, 3.6, 32, 1, true, -0.525, 1.05]} />
            <meshBasicMaterial map={ledTex} toneMapped={false} side={THREE.FrontSide} />
          </mesh>
          <mesh position={[0, 1.86, 0]}>
            <cylinderGeometry args={[9.56, 9.56, 0.12, 32, 1, true, -0.525, 1.05]} />
            <meshStandardMaterial color={PALETTE.gold} emissive={PALETTE.gold}
              emissiveIntensity={dark ? 1.1 : 0.3} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, -1.86, 0]}>
            <cylinderGeometry args={[9.56, 9.56, 0.12, 32, 1, true, -0.525, 1.05]} />
            <meshStandardMaterial color={PALETTE.gold} emissive={PALETTE.gold}
              emissiveIntensity={dark ? 1.1 : 0.3} side={THREE.DoubleSide} />
          </mesh>
        </group>
      )}
      {/* Entrance canopy + warm wash */}
      <mesh position={[0, 3.1, D / 2 + 1.1]} castShadow={high}>
        <boxGeometry args={[6.4, 0.26, 2.4]} />
        <meshStandardMaterial {...MAT.charcoalMetal} />
      </mesh>
      <mesh position={[0, 2.96, D / 2 + 1.1]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[6, 2.1]} />
        <meshBasicMaterial color={PALETTE.interiorWarm} transparent
          opacity={dark ? 0.3 : 0.08} depthWrite={false} />
      </mesh>
      {/* Parapet + roof: solar array, HVAC, optional green roof/dome */}
      <mesh position={[0, H + 0.26, 0]} castShadow={high}>
        <boxGeometry args={[W + 0.5, 0.52, D + 0.5]} />
        <meshStandardMaterial {...MAT.concrete([4, 1])} />
      </mesh>
      {greenRoof && (
        <mesh position={[0, H + 0.56, 0]} receiveShadow>
          <boxGeometry args={[W - 2, 0.14, D - 2]} />
          <meshStandardMaterial color="#33523C" roughness={1} />
        </mesh>
      )}
      {[-W / 4, 0, W / 4].map((x, i) => (
        <group key={`solar${i}`} position={[x, H + 0.95, -D / 4]} rotation={[-0.4, 0, 0]}>
          <mesh castShadow={high}>
            <boxGeometry args={[4.6, 0.09, 2.6]} />
            <meshStandardMaterial {...MAT.solarPanel} />
          </mesh>
        </group>
      ))}
      {[[-W / 3, D / 4], [W / 3, D / 4]].map(([x, z], i) => (
        <mesh key={`hvac${i}`} position={[x, H + 1, z]} castShadow={high}>
          <boxGeometry args={[2.4, 1.05, 1.8]} />
          <meshStandardMaterial {...MAT.hvac} />
        </mesh>
      ))}
      {dome && (
        <group position={[W / 5, H + 0.5, 0]}>
          <mesh castShadow={high}>
            <cylinderGeometry args={[3.9, 4.1, 0.7, 28]} />
            <meshStandardMaterial {...MAT.concrete([3, 1])} />
          </mesh>
          <mesh position={[0, 0.35, 0]}>
            <sphereGeometry args={[3.8, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshPhysicalMaterial color="#9FC8D8" roughness={0.08} metalness={0.1}
              transparent opacity={dark ? 0.42 : 0.32} envMapIntensity={1.6}
              side={THREE.DoubleSide} />
          </mesh>
          {[0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4].map((a) => (
            <mesh key={`rib${a}`} position={[0, 0.35, 0]} rotation={[0, a, 0]}>
              <torusGeometry args={[3.82, 0.06, 6, 28, Math.PI]} />
              <meshStandardMaterial {...MAT.charcoalMetal} />
            </mesh>
          ))}
          <mesh position={[0, 1.4, 0]}>
            <sphereGeometry args={[1.1, 18, 18]} />
            <meshStandardMaterial color={PALETTE.interiorWarm}
              emissive={PALETTE.interiorWarm} emissiveIntensity={dark ? 1.1 : 0.25}
              transparent opacity={0.75} />
          </mesh>
        </group>
      )}
    </group>
  )
}

/* Roundabout fountain with glowing B (reference centrepiece). */
function Fountain({ dark, quality }) {
  const [cx, cz] = CAMPUS.roundabout
  const bTex = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 256; canvas.height = 256
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, 256, 256)
    ctx.fillStyle = PALETTE.lime
    ctx.font = 'italic 700 190px Georgia, serif'
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.shadowColor = PALETTE.lime; ctx.shadowBlur = 34
    ctx.fillText('B', 128, 138)
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    return tex
  }, [])
  const jets = useRef(null)
  const ripples = useRef([])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (jets.current) jets.current.rotation.y = t * 0.35
    ripples.current.forEach((ring, i) => {
      if (!ring) return
      const phase = ((t * 0.45 + i / 3) % 1)
      const s = 0.4 + phase * 2.6
      ring.scale.set(s, s, 1)
      ring.material.opacity = (dark ? 0.55 : 0.35) * (1 - phase)
    })
  })
  return (
    <group position={[cx, 0, cz]}>
      {/* Stepped plaza rings down to the basin */}
      {[[7.4, 0.1], [6.6, 0.24], [5.9, 0.38]].map(([r, y]) => (
        <mesh key={`step-${r}`} position={[0, y, 0]} receiveShadow>
          <cylinderGeometry args={[r, r + 0.18, 0.2, 44]} />
          <meshStandardMaterial {...MAT.limestoneTrim} />
        </mesh>
      ))}
      <mesh position={[0, 0.52, 0]} receiveShadow>
        <cylinderGeometry args={[5.2, 5.5, 0.24, 44]} />
        <meshStandardMaterial color="#33523C" roughness={1} />
      </mesh>
      {/* Basin rim — torus must lie flat (rotation x = PI/2) */}
      <mesh position={[0, 0.72, 0]} rotation={[Math.PI / 2, 0, 0]}
        castShadow={quality === 'high'}>
        <torusGeometry args={[3.9, 0.32, 10, 44]} />
        <meshStandardMaterial {...MAT.limestoneTrim} />
      </mesh>
      {/* Warm rim light ring inside the basin edge */}
      <mesh position={[0, 0.78, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[3.62, 0.055, 8, 44]} />
        <meshStandardMaterial color={PALETTE.interiorWarm}
          emissive={PALETTE.interiorWarm} emissiveIntensity={dark ? 1.45 : 0.3} />
      </mesh>
      <mesh position={[0, 0.74, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[3.85, 40]} />
        <meshPhysicalMaterial color="#1B4A5E" roughness={0.06} metalness={0.1}
          envMapIntensity={1.7} transparent opacity={0.92} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh key={`ripple${i}`} ref={(el) => { ripples.current[i] = el }}
          position={[0, 0.79, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
          <ringGeometry args={[0.92, 1, 40]} />
          <meshBasicMaterial color="#CFEFFF" transparent opacity={0.4} depthWrite={false} />
        </mesh>
      ))}
      <mesh position={[0, 1, 0]}>
        <cylinderGeometry args={[0.32, 0.55, 1.1, 12]} />
        <meshStandardMaterial {...MAT.limestoneTrim} />
      </mesh>
      <group ref={jets}>
        {Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * Math.PI * 2
          return (
            <mesh key={`jet${i}`} position={[Math.cos(a) * 1.7, 1.35, Math.sin(a) * 1.7]}
              rotation={[Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7]}>
              <coneGeometry args={[0.09, 1.9, 6]} />
              <meshBasicMaterial color="#BFE4F2" transparent opacity={dark ? 0.5 : 0.35}
                depthWrite={false} />
            </mesh>
          )
        })}
      </group>
      {[0, Math.PI / 2].map((a) => (
        <mesh key={`b${a}`} position={[0, 2.7, 0]} rotation={[0, a, 0]}>
          <planeGeometry args={[1.9, 1.9]} />
          <meshBasicMaterial map={bTex} transparent toneMapped={false}
            side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      ))}
      {quality !== 'low' && (
        <pointLight position={[0, 3, 0]} intensity={dark ? 38 : 8} distance={22}
          decay={2} color={PALETTE.lime} />
      )}
    </group>
  )
}

/* Entrance gate arch + guard wings + Build/Innovate/Grow wall. */
function EntranceGate({ lang, dark, quality }) {
  const high = quality === 'high'
  const signTex = useMemo(() => signTexture('BelalWebCreation',
    lang === 'bn' ? 'আপনার আইডিয়ার ডিজিটাল ঠিকানা' : 'Your Vision, Our Expertise.'), [lang])
  const mottoTex = useMemo(() => signTexture('Build • Innovate • Grow', '', PALETTE.gold), [])
  const [gx, gz] = CAMPUS.gate
  return (
    <group position={[gx, 0, gz]}>
      {[-1, 1].map((side) => (
        <group key={`wing${side}`} position={[side * 6.4, 0, 0]}>
          <mesh position={[0, 2.6, 0]} castShadow={high} receiveShadow>
            <boxGeometry args={[3.6, 5.2, 3.2]} />
            <meshStandardMaterial {...MAT.concrete([2, 2])} />
          </mesh>
          <mesh position={[0, 2.6, 1.69]}>
            <boxGeometry args={[2.6, 4.2, 0.07]} />
            <meshPhysicalMaterial {...MAT.smokedGlass(dark)} />
          </mesh>
          <mesh position={[0, 2.6, 1.62]}>
            <planeGeometry args={[2.3, 3.9]} />
            <meshBasicMaterial map={interiorTexture(side > 0 ? 1 : 2)}
              toneMapped={false} transparent opacity={dark ? 0.9 : 0.45} />
          </mesh>
          <mesh position={[0, 5.45, 0]} castShadow={high}>
            <boxGeometry args={[4.1, 0.5, 3.7]} />
            <meshStandardMaterial {...MAT.charcoalMetal} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 5.9, 0]} castShadow={high}>
        <boxGeometry args={[16.4, 1.7, 3.4]} />
        <meshStandardMaterial {...MAT.charcoalMetal} />
      </mesh>
      <mesh position={[0, 5.9, 1.74]}>
        <planeGeometry args={[10.5, 1.55]} />
        <meshBasicMaterial map={signTex} toneMapped={false} />
      </mesh>
      <mesh position={[0, 5.9, -1.74]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[10.5, 1.55]} />
        <meshBasicMaterial map={signTex} toneMapped={false} />
      </mesh>
      {/* warm under-gate wash */}
      <mesh position={[0, 5.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[9, 3]} />
        <meshBasicMaterial color={PALETTE.interiorWarm} transparent
          opacity={dark ? 0.35 : 0.1} depthWrite={false} />
      </mesh>
      {/* motto wall east of gate, like the reference */}
      <group position={[15.5, 0, 2.5]} rotation={[0, -0.12, 0]}>
        <mesh position={[0, 1.25, 0]} castShadow={high}>
          <boxGeometry args={[11, 2.5, 0.7]} />
          <meshStandardMaterial {...MAT.charcoalMetal} />
        </mesh>
        <mesh position={[0, 1.25, 0.38]}>
          <planeGeometry args={[10.4, 1.7]} />
          <meshBasicMaterial map={mottoTex} toneMapped={false} />
        </mesh>
      </group>
    </group>
  )
}

/* Perimeter wall + fence posts + warm pier lights. */
function Perimeter({ dark, quality }) {
  const { x, zMin, zMax } = CAMPUS.perimeter
  const posts = useMemo(() => {
    const items = []
    for (let px = -x; px <= x; px += 4.6) {
      if (Math.abs(px) > 9) items.push({ position: [px, 1.15, zMax] })
      items.push({ position: [px, 1.15, zMin] })
    }
    for (let pz = zMin; pz <= zMax; pz += 4.6) {
      items.push({ position: [-x, 1.15, pz] })
      items.push({ position: [x, 1.15, pz] })
    }
    return items
  }, [x, zMin, zMax])
  const caps = useMemo(() => posts.map((p) => ({
    position: [p.position[0], 2.42, p.position[2]],
  })), [posts])
  const wallMat = <meshStandardMaterial {...MAT.concrete([10, 1])} />
  return (
    <group>
      <mesh position={[-27.5, 0.55, zMax]} receiveShadow><boxGeometry args={[37, 1.1, 0.4]} />{wallMat}</mesh>
      <mesh position={[27.5, 0.55, zMax]} receiveShadow><boxGeometry args={[37, 1.1, 0.4]} />{wallMat}</mesh>
      <mesh position={[0, 0.55, zMin]} receiveShadow><boxGeometry args={[x * 2, 1.1, 0.4]} />{wallMat}</mesh>
      <mesh position={[-x, 0.55, (zMin + zMax) / 2]} receiveShadow><boxGeometry args={[0.4, 1.1, zMax - zMin]} />{wallMat}</mesh>
      <mesh position={[x, 0.55, (zMin + zMax) / 2]} receiveShadow><boxGeometry args={[0.4, 1.1, zMax - zMin]} />{wallMat}</mesh>
      <Instanced items={posts} castShadow={quality === 'high'}>
        <boxGeometry args={[0.42, 2.3, 0.42]} />
        <meshStandardMaterial {...MAT.concrete([1, 1])} />
      </Instanced>
      <Instanced items={caps}>
        <boxGeometry args={[0.3, 0.16, 0.3]} />
        <meshStandardMaterial color={PALETTE.interiorWarm} emissive={PALETTE.interiorWarm}
          emissiveIntensity={dark ? 1.3 : 0.25} roughness={0.5} />
      </Instanced>
    </group>
  )
}

/* Street lamps (instanced poles/heads, emissive only) + cars. */
function StreetLamps({ dark, quality }) {
  const spots = useMemo(() => {
    const items = []
    for (let px = -42; px <= 42; px += 12) items.push([px, CAMPUS.roadZ - 5.4])
    for (let px = -36; px <= 36; px += 12) if (Math.abs(px) > 6) items.push([px, 24])
    items.push([-14, 6], [14, 6], [-14, -8], [14, -8])
    return items
  }, [])
  return (
    <group>
      <Instanced items={spots.map(([px, pz]) => ({ position: [px, 2.6, pz] }))}
        castShadow={quality === 'high'}>
        <cylinderGeometry args={[0.07, 0.1, 5.2, 8]} />
        <meshStandardMaterial {...MAT.charcoalMetal} />
      </Instanced>
      <Instanced items={spots.map(([px, pz]) => ({ position: [px, 5.3, pz] }))}>
        <sphereGeometry args={[0.24, 12, 12]} />
        <meshStandardMaterial color={PALETTE.interiorWarm} emissive={PALETTE.interiorWarm}
          emissiveIntensity={dark ? 1.45 : 0.3} roughness={0.4} />
      </Instanced>
    </group>
  )
}

const CAR_COLORS = ['#7A2020', '#1E3A5C', '#C8C8C2', '#22262A', '#3E5C4A']
function Cars({ dark }) {
  const refs = useRef([])
  const cars = useMemo(() => CAR_COLORS.map((color, i) => ({
    color, lane: i % 2 ? CAMPUS.roadZ + 2.6 : CAMPUS.roadZ - 2.6,
    dir: i % 2 ? -1 : 1, speed: 5.5 + i * 0.9, offset: i * 23,
  })), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    cars.forEach((car, i) => {
      const g = refs.current[i]
      if (!g) return
      const span = 130
      const x = ((car.offset + t * car.speed * car.dir) % span + span) % span - span / 2
      g.position.x = x
      g.rotation.y = car.dir > 0 ? Math.PI / 2 : -Math.PI / 2
    })
  })
  return (
    <group>
      {cars.map((car, i) => (
        <group key={`car${i}`} ref={(el) => { refs.current[i] = el }}
          position={[0, 0, car.lane]}>
          <mesh position={[0, 0.48, 0]} castShadow>
            <boxGeometry args={[1.75, 0.55, 4.1]} />
            <meshPhysicalMaterial color={car.color} roughness={0.25} metalness={0.4}
              envMapIntensity={1.3} />
          </mesh>
          <mesh position={[0, 0.95, -0.2]}>
            <boxGeometry args={[1.55, 0.5, 2.1]} />
            <meshPhysicalMaterial color="#10181E" roughness={0.1} metalness={0.2}
              envMapIntensity={1.5} />
          </mesh>
          {[[-0.8, 1.35], [0.8, 1.35], [-0.8, -1.35], [0.8, -1.35]].map(([wx, wz], wi) => (
            <mesh key={wi} position={[wx, 0.32, wz]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.32, 0.32, 0.22, 14]} />
              <meshStandardMaterial color="#14161A" roughness={0.9} />
            </mesh>
          ))}
          {[-0.58, 0.58].map((hx) => (
            <mesh key={`hl${hx}`} position={[hx, 0.52, 2.07]}>
              <boxGeometry args={[0.34, 0.16, 0.06]} />
              <meshStandardMaterial color="#FFF2CC" emissive="#FFE9B0"
                emissiveIntensity={dark ? 1.5 : 0.4} />
            </mesh>
          ))}
          {dark && (
            <group>
              <mesh position={[0, 0.5, 3.6]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
                <planeGeometry args={[1.9, 3.4]} />
                <meshBasicMaterial color="#FFE9B0" transparent opacity={0.22}
                  blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
              <mesh position={[0, 0.06, 0.4]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
                <planeGeometry args={[2.3, 6.5]} />
                <meshBasicMaterial color="#9FC8E8" transparent opacity={0.13}
                  blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            </group>
          )}
          {[-0.58, 0.58].map((hx) => (
            <mesh key={`tl${hx}`} position={[hx, 0.55, -2.07]}>
              <boxGeometry args={[0.34, 0.14, 0.06]} />
              <meshStandardMaterial color="#8A1616" emissive="#C02020"
                emissiveIntensity={dark ? 1.2 : 0.3} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

export default function CampusBuildings({ lang, dark, quality }) {
  const bn = lang === 'bn'
  return (
    <group>
      <GlassBuilding spec={BUILDINGS.projects} dark={dark} quality={quality} variant={0} ledWall
        sign={bn ? 'প্রজেক্ট প্যাভিলিয়ন' : 'Projects Pavilion'} icon="▣"
        signY={10.05} signScale={0.58} />
      <GlassBuilding spec={BUILDINGS.services} dark={dark} quality={quality} variant={1}
        sign={bn ? 'ডেভেলপমেন্ট সেন্টার' : 'Development Center'} icon="</>" />
      <GlassBuilding spec={BUILDINGS.team} dark={dark} quality={quality} variant={2} greenRoof
        sign={bn ? 'টিম কোলাবোরেশন' : 'Team Collaboration'} icon="◉" />
      <GlassBuilding spec={BUILDINGS.skills} dark={dark} quality={quality} variant={3} dome
        sign={bn ? 'ইনোভেশন ল্যাব' : 'Innovation Lab'} icon="✦" />
      <Skybridge dark={dark} quality={quality} />
      <Fountain dark={dark} quality={quality} />
      <EntranceGate lang={lang} dark={dark} quality={quality} />
      <Perimeter dark={dark} quality={quality} />
      <StreetLamps dark={dark} quality={quality} />
      <Cars dark={dark} />
    </group>
  )
}
