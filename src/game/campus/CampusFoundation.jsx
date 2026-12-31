import { useMemo } from 'react'
import * as THREE from 'three'
import { CAMPUS } from './config/campusLayout.js'
import { MAT, PALETTE } from './config/campusMaterials.js'
import { Instanced } from './buildings/CampusBuildings.jsx'

/*
 * Campus foundation (full campus): city-block ground to horizon,
 * limestone plaza slab, asphalt roundabout + entrance drive + main
 * road with lane markings and crosswalks, distant skyline with lit
 * windows, trees/hedges/planters/bollards. CC0 PBR maps via MAT.
 * Repeated elements instanced (~16 draw calls).
 */

function skylineItems() {
  let s = 97
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
  const items = []
  for (let i = 0; i < 110; i += 1) {
    const angle = (i / 110) * Math.PI * 2 + rnd() * 0.05
    const radius = CAMPUS.skylineRadius[0] + rnd() * (CAMPUS.skylineRadius[1] - CAMPUS.skylineRadius[0])
    const height = 10 + rnd() * 34
    items.push({
      position: [Math.cos(angle) * radius, height / 2 - 0.5, Math.sin(angle) * radius],
      rotation: [0, -angle, 0],
      scale: [8 + rnd() * 10, height, 8 + rnd() * 10],
    })
  }
  return items
}

function skylineTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 256; canvas.height = 512
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#0D1512'; ctx.fillRect(0, 0, 256, 512)
  let s = 41
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
  for (let y = 14; y < 500; y += 22) {
    for (let x = 12; x < 244; x += 20) {
      if (rnd() > 0.45) {
        ctx.fillStyle = rnd() > 0.3 ? 'rgba(255,216,160,0.9)' : 'rgba(190,225,205,0.8)'
        ctx.fillRect(x, y, 10, 13)
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

const TREES = [
  [-40, 30], [-38, 8], [-40, -22], [40, 30], [40, -22], [-18, 32], [20, 32],
  [-18, -28], [18, -28], [-42, 42], [42, 42], [-24, 42], [26, 42],
  [-14, 16], [14, 16], [-14, -4], [14, -4],
]
const HEDGES = []
for (let x = -42; x <= 42; x += 6) { if (Math.abs(x) > 10) HEDGES.push([x, 34.5]) }
for (let z = -26; z <= 28; z += 6) { HEDGES.push([-43.5, z]); HEDGES.push([43.5, z]) }
const PLANTERS = [[-13, 24], [13, 24], [-13, -12], [13, -12], [-40, 14], [40, 14]]

export default function CampusFoundation({ dark, quality }) {
  const high = quality === 'high'
  const skyline = useMemo(skylineItems, [])
  const skyTex = useMemo(skylineTexture, [])
  const [rbx, rbz] = CAMPUS.roundabout
  const dashes = useMemo(() => {
    const items = []
    for (let x = -60; x <= 60; x += 6) items.push({ position: [x, 0.14, CAMPUS.roadZ] })
    for (let z = 20; z <= 40; z += 5) items.push({ position: [0, 0.14, z], rotation: [0, Math.PI / 2, 0] })
    return items
  }, [])
  const crosswalk = useMemo(() => Array.from({ length: 7 }, (_, i) => ({
    position: [-4.2 + i * 1.4, 0.145, CAMPUS.roadZ - 6.4],
  })), [])
  const shrubs = useMemo(() => PLANTERS.flatMap(([x, z]) => (
    [-1.7, 0, 1.7].map((dx) => ({ position: [x + dx, 0.78, z], scale: [1.5, 0.85, 1.15] }))
  )), [])
  const bollards = useMemo(() => {
    const items = []
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2
      items.push({ position: [rbx + Math.cos(a) * 12.6, 0.42, rbz + Math.sin(a) * 12.6] })
    }
    return items
  }, [rbx, rbz])

  return (
    <group>
      {/* City-block ground + tree canopy mass to horizon */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.08, 0]} receiveShadow>
        <circleGeometry args={[280, 48]} />
        <meshStandardMaterial color={dark ? '#101711' : '#4E624F'} roughness={1} />
      </mesh>
      {/* Limestone campus slab */}
      <mesh position={[CAMPUS.slabCenter[0], 0.01, CAMPUS.slabCenter[1]]} receiveShadow>
        <boxGeometry args={[CAMPUS.slab[0], 0.08, CAMPUS.slab[1]]} />
        <meshStandardMaterial {...MAT.pavers([22, 20])} />
      </mesh>
      {/* Lawn panels between buildings */}
      {[[-30, 6], [30, 6], [0, -29], [-30, 31], [30, 31]].map(([x, z], i) => (
        <mesh key={`lawn${i}`} position={[x, 0.07, z]} receiveShadow>
          <boxGeometry args={[20, 0.06, 7]} />
          <meshStandardMaterial color={dark ? '#1C3325' : '#5E8A5E'} roughness={1} />
        </mesh>
      ))}
      {/* Roundabout asphalt + entrance drive + main road */}
      <mesh position={[rbx, 0.08, rbz]} receiveShadow>
        <cylinderGeometry args={[CAMPUS.roundaboutR, CAMPUS.roundaboutR, 0.07, 48]} />
        <meshStandardMaterial {...MAT.asphalt([8, 8])} />
      </mesh>
      <mesh position={[rbx, 0.1, rbz]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[11.2, 11.55, 48]} />
        <meshStandardMaterial color="#CFCFC2" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.08, 27]} receiveShadow>
        <boxGeometry args={[10, 0.07, 30]} />
        <meshStandardMaterial {...MAT.asphalt([3, 10])} />
      </mesh>
      <mesh position={[0, 0.08, CAMPUS.roadZ]} receiveShadow>
        <boxGeometry args={[170, 0.07, 11]} />
        <meshStandardMaterial {...MAT.asphalt([30, 3])} />
      </mesh>
      {/* Sidewalks */}
      {[CAMPUS.roadZ - 6.2, CAMPUS.roadZ + 6.2].map((z) => (
        <mesh key={`walk${z}`} position={[0, 0.09, z]} receiveShadow>
          <boxGeometry args={[170, 0.09, 1.6]} />
          <meshStandardMaterial {...MAT.pavers([40, 1])} />
        </mesh>
      ))}
      <Instanced items={dashes}>
        <boxGeometry args={[2.4, 0.02, 0.24]} />
        <meshStandardMaterial color="#D8D8C8" roughness={0.9} />
      </Instanced>
      <Instanced items={crosswalk}>
        <boxGeometry args={[0.8, 0.02, 3.4]} />
        <meshStandardMaterial color="#E4E4D8" roughness={0.9} />
      </Instanced>
      {/* Distant skyline with lit windows */}
      <Instanced items={skyline}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial map={skyTex} toneMapped={false}
          color={dark ? '#8FA398' : '#B9C9BC'} fog />
      </Instanced>
      {/* Planters + shrubs + hedges */}
      <Instanced items={PLANTERS.map(([x, z]) => ({ position: [x, 0.32, z] }))}
        castShadow={high} receiveShadow>
        <boxGeometry args={[6.4, 0.64, 1.9]} />
        <meshStandardMaterial {...MAT.concrete([3, 1])} />
      </Instanced>
      <Instanced items={shrubs} castShadow={high}>
        <icosahedronGeometry args={[0.62, 1]} />
        <meshStandardMaterial {...MAT.shrub} />
      </Instanced>
      <Instanced items={HEDGES.map(([x, z]) => ({ position: [x, 0.55, z] }))} castShadow={high}>
        <boxGeometry args={[4.6, 1.1, 1.1]} />
        <meshStandardMaterial color="#23402E" roughness={1} flatShading />
      </Instanced>
      {/* Roundabout bollards */}
      <Instanced items={bollards} castShadow={high}>
        <cylinderGeometry args={[0.09, 0.11, 0.84, 10]} />
        <meshStandardMaterial {...MAT.charcoalMetal} />
      </Instanced>
      <Instanced items={bollards.map((b) => ({ position: [b.position[0], 0.9, b.position[2]] }))}>
        <cylinderGeometry args={[0.1, 0.1, 0.1, 10]} />
        <meshStandardMaterial color={PALETTE.interiorWarm} emissive={PALETTE.interiorWarm}
          emissiveIntensity={dark ? 1.25 : 0.25} roughness={0.5} />
      </Instanced>
      {/* Trees: instanced trunks + canopies */}
      <Instanced items={TREES.map(([x, z]) => ({ position: [x, 1.6, z] }))} castShadow={high}>
        <cylinderGeometry args={[0.15, 0.22, 3.2, 8]} />
        <meshStandardMaterial {...MAT.trunk} />
      </Instanced>
      <Instanced items={TREES.map(([x, z], i) => ({
        position: [x, 4.1, z], scale: [1 + (i % 3) * 0.18, 1.15, 1 + (i % 2) * 0.2],
      }))} castShadow={high}>
        <icosahedronGeometry args={[1.7, 1]} />
        <meshStandardMaterial color="#2A4A34" roughness={0.95} flatShading />
      </Instanced>
      <Instanced items={TREES.map(([x, z]) => ({ position: [x + 0.9, 3.3, z + 0.4] }))} castShadow={high}>
        <icosahedronGeometry args={[1.05, 1]} />
        <meshStandardMaterial color="#37573F" roughness={0.95} flatShading />
      </Instanced>
    </group>
  )
}
