import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { MAIN_HQ } from '../config/campusLayout.js'
import { MAT, PALETTE, interiorTexture } from '../config/campusMaterials.js'

/*
 * Main HQ — 5-storey curved dark smoked-glass + concrete hero
 * building for the home + contact zones. Recessed entrance with
 * canopy, BelalWebCreation fascia sign (architectural signage, no
 * floating billboard), instanced mullions, warm lit interior room
 * cards behind the glass (parallax fake — no transmission), rooftop
 * HVAC + solar, and a glass client-reception wing on the east side.
 *
 * GlbSlot-ready: World3D wraps this in <GlbSlot name="main-hq">, so
 * a future baked main-hq.glb replaces it with no code change (add
 * "main-hq" to public/models/manifest.json when the file lands).
 */

function signTexture(text, sub) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 160
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = PALETTE.charcoal
  ctx.fillRect(0, 0, 1024, 160)
  ctx.fillStyle = PALETTE.lime
  ctx.font = '700 72px system-ui, "Segoe UI", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 512, sub ? 62 : 82)
  if (sub) {
    ctx.fillStyle = '#E8E6DA'
    ctx.font = '500 34px system-ui, "Segoe UI", sans-serif'
    ctx.fillText(sub, 512, 124)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.anisotropy = 8
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function InstancedBoxes({ items, castShadow = false, children }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const m = new THREE.Matrix4()
    items.forEach((item, i) => {
      m.compose(
        new THREE.Vector3(...item.position),
        new THREE.Quaternion(),
        new THREE.Vector3(...item.scale),
      )
      mesh.setMatrixAt(i, m)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.count = items.length
  }, [items])
  return (
    <instancedMesh
      ref={ref}
      args={[undefined, undefined, items.length]}
      castShadow={castShadow}
      frustumCulled={false}
    >
      {children}
    </instancedMesh>
  )
}

export default function MainHQ({ lang, dark, quality }) {
  const { width: W, depth: D, floors, floorHeight: FH } = MAIN_HQ
  const H = floors * FH
  const high = quality === 'high'
  const fascia = useMemo(
    () => signTexture('BelalWebCreation', lang === 'bn' ? 'আপনার আইডিয়ার ডিজিটাল ঠিকানা' : 'Your Vision, Our Expertise.'),
    [lang],
  )
  const receptionSign = useMemo(
    () => signTexture(lang === 'bn' ? 'ক্লায়েন্ট রিসেপশন' : 'Client Reception'),
    [lang],
  )
  const interiors = useMemo(
    () => [0, 1, 2, 3].map((i) => interiorTexture(i)),
    [],
  )

  /* Mullion grid: verticals every 1.5 across the front, horizontals
   * at each floor line — one instanced draw call. */
  const mullions = useMemo(() => {
    const items = []
    for (let x = -W / 2; x <= W / 2 + 0.01; x += 1.5) {
      items.push({ position: [x, H / 2, D / 2 + 0.13], scale: [0.09, H, 0.09] })
      items.push({ position: [x, H / 2, -D / 2 - 0.13], scale: [0.09, H, 0.09] })
    }
    for (let f = 0; f <= floors; f += 1) {
      items.push({ position: [0, f * FH, D / 2 + 0.13], scale: [W, 0.14, 0.09] })
      items.push({ position: [0, f * FH, -D / 2 - 0.13], scale: [W, 0.14, 0.09] })
    }
    for (const side of [-1, 1]) {
      for (let z = -D / 2; z <= D / 2 + 0.01; z += 1.6) {
        items.push({ position: [side * (W / 2 + 0.04), H / 2, z], scale: [0.09, H, 0.09] })
      }
    }
    return items
  }, [W, D, H, FH, floors])

  const r = MAIN_HQ.reception

  return (
    <group position={MAIN_HQ.position}>
      <mesh position={[0, 0.09, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <planeGeometry args={[W + 4, D + 4]} />
        <meshBasicMaterial color="#05090F" transparent opacity={dark ? 0.42 : 0.22} depthWrite={false} />
      </mesh>
      {/* Concrete core / frame */}
      <mesh position={[0, H / 2, 0]} castShadow={high} receiveShadow>
        <boxGeometry args={[W, H, D]} />
        <meshStandardMaterial {...MAT.concrete()} />
      </mesh>
      {/* Smoked-glass curtain walls, front and back */}
      {[D / 2 + 0.07, -D / 2 - 0.07].map((z) => (
        <mesh key={`glass-${z}`} position={[0, H / 2, z]}>
          <boxGeometry args={[W - 0.6, H - 0.4, 0.06]} />
          <meshPhysicalMaterial {...MAT.smokedGlass(dark)} />
        </mesh>
      ))}
      {/* Curved glass centre bay (reference HQ silhouette) */}
      <mesh position={[0, H / 2, D / 2 - 7.6]}>
        <cylinderGeometry args={[8.6, 8.6, H - 0.4, 36, 1, true, Math.PI * 0.32, Math.PI * 0.36]} />
        <meshPhysicalMaterial {...MAT.smokedGlass(dark)} side={THREE.DoubleSide} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={`wing${side}`} position={[side * (W / 2 - 1.6), H / 2 - 1.2, -0.6]}
          castShadow={high} receiveShadow>
          <boxGeometry args={[3.4, H - 2.4, D - 1.4]} />
          <meshStandardMaterial {...MAT.concrete([2, 3])} />
        </mesh>
      ))}
      {/* Warm lit interior room cards behind the front glass */}
      {/* Interior cards OUTSIDE the concrete core (D/2+0.02), glass
          in front of them (D/2+0.07) — inside the core they were
          hidden and the facade rendered black. */}
      {interiors.map((tex, f) => (
        <group key={`interior-${f}`}>
          <mesh position={[0, f * FH + FH / 2, D / 2 + 0.02]}>
            <planeGeometry args={[W - 1.4, FH - 0.5]} />
            <meshBasicMaterial map={tex} toneMapped={false} transparent
              opacity={dark ? 0.98 : 0.6} />
          </mesh>
          <mesh position={[0, f * FH + FH / 2, -D / 2 - 0.02]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[W - 1.4, FH - 0.5]} />
            <meshBasicMaterial map={tex} toneMapped={false} transparent
              opacity={dark ? 0.98 : 0.6} />
          </mesh>
        </group>
      ))}
      {/* Warm architectural uplights washing the corner fins */}
      {[-1, 1].map((side) => (
        <group key={`uplight-${side}`}>
          <mesh position={[side * (W / 2 + 0.18), H / 2, D / 2 + 0.22]}>
            <planeGeometry args={[1.1, H]} />
            <meshBasicMaterial color={PALETTE.interiorWarm} transparent
              opacity={dark ? 0.36 : 0.08} depthWrite={false} />
          </mesh>
          <mesh position={[side * (W / 2 + 0.18), 0.22, D / 2 + 0.55]}>
            <boxGeometry args={[0.5, 0.22, 0.3]} />
            <meshStandardMaterial color={PALETTE.interiorWarm}
              emissive={PALETTE.interiorWarm} emissiveIntensity={dark ? 1.4 : 0.3} />
          </mesh>
        </group>
      ))}
      <InstancedBoxes items={mullions}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial {...MAT.charcoalMetal} />
      </InstancedBoxes>

      {/* Corner concrete fins */}
      {[-1, 1].map((side) => (
        <mesh
          key={`fin-${side}`}
          position={[side * (W / 2 + 0.18), H / 2, D / 2 - 0.4]}
          castShadow={high}
        >
          <boxGeometry args={[0.5, H + 0.5, 1.1]} />
          <meshStandardMaterial {...MAT.concrete()} />
        </mesh>
      ))}

      {/* Fascia sign band + architectural signage */}
      <mesh position={[0, H + 0.55, D / 2 - 0.3]} castShadow={high}>
        <boxGeometry args={[W + 0.8, 1.5, 1.4]} />
        <meshStandardMaterial {...MAT.charcoalMetal} />
      </mesh>
      <mesh position={[0, H + 0.55, D / 2 + 0.42]}>
        <planeGeometry args={[W - 1, 1.35]} />
        <meshBasicMaterial map={fascia} toneMapped={false} />
      </mesh>

      {/* Recessed entrance: dark inset, glass doors, canopy */}
      <mesh position={[0, 1.55, D / 2 + 0.13]}>
        <boxGeometry args={[5.6, 3.1, 0.12]} />
        <meshStandardMaterial color="#0B1422" roughness={0.9} />
      </mesh>
      {[-1.35, 1.35].map((x) => (
        <mesh key={`door-${x}`} position={[x, 1.45, D / 2 + 0.2]}>
          <planeGeometry args={[2.4, 2.9]} />
          <meshPhysicalMaterial {...MAT.smokedGlass(dark)} opacity={0.3} />
        </mesh>
      ))}
      <mesh position={[0, 3.35, D / 2 + 1.15]} castShadow={high}>
        <boxGeometry args={[7.4, 0.28, 2.6]} />
        <meshStandardMaterial {...MAT.charcoalMetal} />
      </mesh>
      {/* Hairline gold canopy edge — the one accent line */}
      <mesh position={[0, 3.22, D / 2 + 2.42]}>
        <boxGeometry args={[7.4, 0.07, 0.07]} />
        <meshStandardMaterial {...MAT.goldTrim} />
      </mesh>
      {/* Warm entrance downlight wash */}
      <mesh position={[0, 3.18, D / 2 + 1.15]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[6.8, 2.2]} />
        <meshBasicMaterial
          color={PALETTE.interiorWarm}
          transparent
          opacity={dark ? 0.32 : 0.1}
          depthWrite={false}
        />
      </mesh>
      {quality !== 'low' && (
        <pointLight
          position={[0, 3.4, D / 2 + 2.4]}
          intensity={dark ? 42 : 10}
          distance={20}
          decay={2}
          color={PALETTE.interiorWarm}
        />
      )}

      {/* Entrance steps */}
      {[0, 1].map((i) => (
        <mesh key={`step-${i}`} position={[0, 0.09 + i * 0.14, D / 2 + 2.1 - i * 0.55]} receiveShadow>
          <boxGeometry args={[8.4 - i * 0.8, 0.18, 1.1]} />
          <meshStandardMaterial {...MAT.limestoneTrim} />
        </mesh>
      ))}

      {/* Rooftop: parapet, HVAC units, solar array */}
      <mesh position={[0, H + 0.28, 0]}>
        <boxGeometry args={[W + 0.4, 0.55, D + 0.4]} />
        <meshStandardMaterial {...MAT.concrete()} />
      </mesh>
      {[[-6, -1.6], [-2.4, -1.8], [5.8, -1.5]].map(([x, z], i) => (
        <mesh key={`hvac-${i}`} position={[x, H + 1.05, z]} castShadow={high}>
          <boxGeometry args={[2.2, 1.1, 1.7]} />
          <meshStandardMaterial {...MAT.hvac} />
        </mesh>
      ))}
      {[0.6, 3.1].map((x, i) => (
        <group key={`solar-${i}`} position={[x, H + 0.95, 1.7]} rotation={[-0.42, 0, 0]}>
          <mesh castShadow={high}>
            <boxGeometry args={[2.3, 0.08, 1.6]} />
            <meshStandardMaterial {...MAT.solarPanel} />
          </mesh>
          <mesh position={[0, -0.35, -0.5]}>
            <boxGeometry args={[0.12, 0.7, 0.12]} />
            <meshStandardMaterial {...MAT.charcoalMetal} />
          </mesh>
        </group>
      ))}

      {/* Client reception wing (contact) — single-storey glass pavilion */}
      <group position={[r.position[0], 0, r.position[2] - MAIN_HQ.position[2]]}>
        <mesh position={[0, r.height / 2, 0]} castShadow={high} receiveShadow>
          <boxGeometry args={[r.width, r.height, r.depth]} />
          <meshStandardMaterial {...MAT.concrete()} />
        </mesh>
        <mesh position={[0, r.height / 2, r.depth / 2 + 0.07]}>
          <boxGeometry args={[r.width - 0.5, r.height - 0.7, 0.06]} />
          <meshPhysicalMaterial {...MAT.smokedGlass(dark)} />
        </mesh>
        <mesh position={[0, r.height / 2, r.depth / 2 + 0.02]}>
          <planeGeometry args={[r.width - 1, r.height - 1]} />
          <meshBasicMaterial
            map={interiors[1]}
            toneMapped={false}
            transparent
            opacity={dark ? 0.95 : 0.55}
          />
        </mesh>
        <mesh position={[0, r.height + 0.22, 0]} castShadow={high}>
          <boxGeometry args={[r.width + 0.7, 0.42, r.depth + 0.7]} />
          <meshStandardMaterial {...MAT.charcoalMetal} />
        </mesh>
        <mesh position={[0, r.height - 0.32, r.depth / 2 + 0.14]}>
          <planeGeometry args={[r.width - 0.6, 0.62]} />
          <meshBasicMaterial map={receptionSign} toneMapped={false} />
        </mesh>
      </group>

      {/* Ground monolith pylon by the drive — wayfinding, not floating */}
      <group position={[-8.6, 0, 11.5]}>
        <mesh position={[0, 1.5, 0]} castShadow={high}>
          <boxGeometry args={[1.5, 3, 0.32]} />
          <meshStandardMaterial {...MAT.charcoalMetal} />
        </mesh>
        <mesh position={[0, 2.1, 0.18]}>
          <planeGeometry args={[1.34, 1.5]} />
          <meshBasicMaterial map={fascia} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0.12, 0]}>
          <boxGeometry args={[1.9, 0.24, 0.8]} />
          <meshStandardMaterial {...MAT.limestoneTrim} />
        </mesh>
      </group>
    </group>
  )
}
