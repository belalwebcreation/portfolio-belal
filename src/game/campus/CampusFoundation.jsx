import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { CAMPUS } from './config/campusLayout.js'
import { MAT, PALETTE } from './config/campusMaterials.js'

/*
 * Campus foundation (Phase 1): no floating island — a city-block
 * ground plane running to the horizon, a limestone campus slab the
 * zones stand on, an asphalt entrance drive, distant skyline
 * silhouette, and minimal landscaping (planter beds, trimmed shrubs,
 * warm bollards, a few clean trees). Everything repeated is
 * instanced; the whole foundation is ~12 draw calls.
 */

function Instanced({ items, castShadow = false, receiveShadow = false, children }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    items.forEach((item, i) => {
      e.set(item.rotation?.[0] || 0, item.rotation?.[1] || 0, item.rotation?.[2] || 0)
      q.setFromEuler(e)
      m.compose(
        new THREE.Vector3(...item.position),
        q,
        new THREE.Vector3(...(item.scale || [1, 1, 1])),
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
      receiveShadow={receiveShadow}
      frustumCulled={false}
    >
      {children}
    </instancedMesh>
  )
}

/* Deterministic skyline ring — dark silhouettes in the blue-hour fog. */
function skylineItems() {
  let s = 97
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
  const items = []
  for (let i = 0; i < 90; i += 1) {
    const angle = (i / 90) * Math.PI * 2 + rnd() * 0.05
    const radius = CAMPUS.skylineRadius[0] + rnd() * (CAMPUS.skylineRadius[1] - CAMPUS.skylineRadius[0])
    const height = 9 + rnd() * 30
    items.push({
      position: [Math.cos(angle) * radius, height / 2 - 0.5, Math.sin(angle) * radius],
      rotation: [0, -angle, 0],
      scale: [7 + rnd() * 9, height, 7 + rnd() * 9],
    })
  }
  return items
}

const PLANTERS = [
  [-13, 24], [13, 24], [-13, 2], [13, 2], [-24, -8], [24, -8],
]
const TREES = [
  [-19, 26, 1.1], [19, 26, 0.95], [-27, 12, 1.2], [27, 12, 1.05], [0, -33, 1.15],
]
const BOLLARDS = []
for (let x = -21; x <= 21; x += 6) {
  if (Math.abs(x) > 3) BOLLARDS.push([x, 25.6])
}

export default function CampusFoundation({ dark, quality }) {
  const skyline = useMemo(skylineItems, [])
  const shrubs = useMemo(() => PLANTERS.flatMap(([x, z]) => (
    [-1.7, 0, 1.7].map((dx) => ({
      position: [x + dx, 0.78, z],
      scale: [1.5, 0.85, 1.15],
    }))
  )), [])
  const bollards = useMemo(() => BOLLARDS.map(([x, z]) => ({ position: [x, 0.42, z] })), [])
  const bollardCaps = useMemo(() => BOLLARDS.map(([x, z]) => ({ position: [x, 0.88, z] })), [])
  const high = quality === 'high'

  return (
    <group>
      {/* City-block ground to the horizon */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.06, 0]} receiveShadow>
        <circleGeometry args={[240, 48]} />
        <meshStandardMaterial color={dark ? '#141A17' : '#5E6B60'} roughness={1} />
      </mesh>

      {/* Limestone campus slab — every zone stands on this */}
      <mesh position={[0, 0.01, -2]} receiveShadow>
        <boxGeometry args={[CAMPUS.slab, 0.08, CAMPUS.slab]} />
        <meshStandardMaterial {...MAT.pavers()} />
      </mesh>

      {/* Asphalt entrance drive (south) + drop-off apron in front of HQ */}
      <mesh position={[0, 0.07, CAMPUS.driveZ]} receiveShadow>
        <boxGeometry args={[CAMPUS.slab, 0.06, 9]} />
        <meshStandardMaterial {...MAT.asphalt()} />
      </mesh>
      <mesh position={[0, 0.07, 23.4]} receiveShadow>
        <boxGeometry args={[26, 0.06, 4.4]} />
        <meshStandardMaterial {...MAT.asphalt()} />
      </mesh>
      {/* Drive centre dashes — painted, not neon */}
      <Instanced
        items={Array.from({ length: 13 }, (_, i) => ({
          position: [-36 + i * 6, 0.115, CAMPUS.driveZ],
        }))}
      >
        <boxGeometry args={[2.2, 0.02, 0.22]} />
        <meshStandardMaterial color="#CFCFC2" roughness={0.9} />
      </Instanced>

      {/* Distant skyline silhouette */}
      <Instanced items={skyline}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={dark ? '#0D1B16' : '#7E9484'} roughness={1} />
      </Instanced>

      {/* Concrete planter beds + trimmed shrubs */}
      <Instanced
        items={PLANTERS.map(([x, z]) => ({ position: [x, 0.32, z] }))}
        castShadow={high}
        receiveShadow
      >
        <boxGeometry args={[6.4, 0.64, 1.9]} />
        <meshStandardMaterial {...MAT.concrete()} />
      </Instanced>
      <Instanced items={shrubs} castShadow={high}>
        <icosahedronGeometry args={[0.62, 1]} />
        <meshStandardMaterial {...MAT.shrub} />
      </Instanced>

      {/* Warm bollards along the plaza edge */}
      <Instanced items={bollards} castShadow={high}>
        <cylinderGeometry args={[0.09, 0.11, 0.84, 10]} />
        <meshStandardMaterial {...MAT.charcoalMetal} />
      </Instanced>
      <Instanced items={bollardCaps}>
        <cylinderGeometry args={[0.1, 0.1, 0.1, 10]} />
        <meshStandardMaterial
          color={PALETTE.interiorWarm}
          emissive={PALETTE.interiorWarm}
          emissiveIntensity={dark ? 1.25 : 0.25}
          roughness={0.5}
        />
      </Instanced>

      {/* Clean campus trees: trunk + two trimmed canopy blobs */}
      {TREES.map(([x, z, s], i) => (
        <group key={`tree-${i}`} position={[x, 0, z]} scale={s}>
          <mesh position={[0, 1.5, 0]} castShadow={high}>
            <cylinderGeometry args={[0.14, 0.2, 3, 8]} />
            <meshStandardMaterial {...MAT.trunk} />
          </mesh>
          <mesh position={[0, 3.9, 0]} castShadow={high}>
            <icosahedronGeometry args={[1.55, 1]} />
            <meshStandardMaterial {...MAT.shrub} />
          </mesh>
          <mesh position={[0.85, 3.15, 0.4]} castShadow={high}>
            <icosahedronGeometry args={[1.0, 1]} />
            <meshStandardMaterial color="#37573F" roughness={0.95} flatShading />
          </mesh>
          {/* planter ring */}
          <mesh position={[0, 0.14, 0]} receiveShadow>
            <cylinderGeometry args={[1.25, 1.35, 0.28, 20]} />
            <meshStandardMaterial {...MAT.limestoneTrim} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
