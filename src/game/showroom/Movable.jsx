import { useRef } from 'react'
import * as THREE from 'three'
import { useGameStore } from '../store.js'

/* Wraps one of the 8 showroom components. Saved admin layout =
 * [x,z,rotationY,scale]; rotation/scale pivot on the component centre.
 * Position = saved admin offset [x,z]. In admin edit mode an invisible hit box covers the
 * component: pointer down grabs it, dragging slides it along the
 * floor plane (mouse + touch via pointer events), drop auto-saves
 * (EarthHome watches layoutOffsets). Camera controls are disabled
 * while editing so drags never fight the camera. */
const FLOOR = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const clampOffset = ([x, z]) => {
  const r = Math.hypot(x, z)
  const max = 52
  return r > max ? [x * max / r, z * max / r] : [x, z]
}
export default function Movable({ id, size = [14, 10, 10], center = [0, 5, 0], children }) {
  const offset = useGameStore((s) => s.layoutOffsets[id]) || [0, 0, 0, 1]
  const rotation = offset[2] || 0
  const scale = offset[3] || 1
  const selected = useGameStore((s) => s.selectedLayout === id)
  const setSelectedLayout = useGameStore((s) => s.setSelectedLayout)
  const editLayout = useGameStore((s) => s.editLayout)
  const dragging = useGameStore((s) => s.draggingLayout === id)
  const setLayoutOffset = useGameStore((s) => s.setLayoutOffset)
  const setDraggingLayout = useGameStore((s) => s.setDraggingLayout)
  const grab = useRef(null)
  const hitPoint = (e) => {
    const p = new THREE.Vector3()
    return e.ray.intersectPlane(FLOOR, p) ? p : null
  }
  return (
    <group position={[offset[0], 0, offset[1]]}>
      <group position={[center[0], 0, center[2]]} rotation={[0, rotation, 0]} scale={scale}>
        <group position={[-center[0], 0, -center[2]]}>{children}</group>
      </group>
      {editLayout && (
        <>
          <mesh position={[center[0], 0.12, center[2]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={8}>
            <ringGeometry args={[Math.max(size[0], size[2]) * scale / 2, Math.max(size[0], size[2]) * scale / 2 + 0.35, 56]} />
            <meshBasicMaterial color={dragging || selected ? '#D6F35B' : '#00CFFF'} transparent opacity={0.9}
              toneMapped={false} depthWrite={false} />
          </mesh>
          <mesh position={center} rotation={[0, rotation, 0]} scale={scale}
            onPointerDown={(e) => {
              e.stopPropagation()
              const p = hitPoint(e)
              if (!p) return
              grab.current = { dx: offset[0] - p.x, dz: offset[1] - p.z }
              setSelectedLayout(id)
              setDraggingLayout(id)
              e.target.setPointerCapture?.(e.pointerId)
              document.body.style.cursor = 'grabbing'
            }}
            onPointerMove={(e) => {
              if (!grab.current) return
              e.stopPropagation()
              const p = hitPoint(e)
              if (p) setLayoutOffset(id, clampOffset([p.x + grab.current.dx, p.z + grab.current.dz]))
            }}
            onPointerUp={(e) => {
              if (!grab.current) return
              e.stopPropagation()
              grab.current = null
              setDraggingLayout(null)
              document.body.style.cursor = ''
            }}
            onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'grab' }}
            onPointerOut={() => { if (!grab.current) document.body.style.cursor = '' }}
            onClick={(e) => e.stopPropagation()}>
            <boxGeometry args={size} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
          </mesh>
        </>
      )}
    </group>
  )
}
