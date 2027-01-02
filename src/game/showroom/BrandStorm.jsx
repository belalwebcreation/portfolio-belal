import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'

/* BrandStorm: sky-to-logo lightning + fake-bloom layers for the brand
 * core. No EffectComposer, no extra lights, no downloads: one ribbon
 * draw call for every bolt, additive sprites for the glow.
 * `storm.flash` (0..1) is read by Showroom to pulse the emblem, the
 * ceiling rings and the existing cyan point light. */
export const storm = { flash: 0 }

const CYAN = new THREE.Color('#7FE6FF'); const LIME = new THREE.Color('#D6F35B')
// Segment counts are powers of two: midpoint displacement doubles them.
const MAIN = 32; const FORK = 8; const FORKS = 3
const SEGS = MAIN + FORK * FORKS
const TARGET = new THREE.Vector3(0, 15.0, 0.4)  // top of the enlarged B emblem
const SKY_Y = 40

// Mulberry32: tiny seeded RNG so a strike keeps one shape while it flickers.
const rng = (seed) => () => {
  seed |= 0; seed = (seed + 0x6D2B79F5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// Midpoint displacement: the classic way to get a natural bolt.
function boltPath(a, b, count, sway, rand) {
  let pts = [a.clone(), b.clone()]
  let amp = sway
  while (pts.length < count + 1) {
    const next = [pts[0]]
    for (let i = 1; i < pts.length; i++) {
      const mid = pts[i - 1].clone().lerp(pts[i], 0.5)
      mid.x += (rand() - 0.5) * amp; mid.z += (rand() - 0.5) * amp; mid.y += (rand() - 0.5) * amp * 0.25
      next.push(mid, pts[i])
    }
    pts = next; amp *= 0.55
  }
  return pts
}

const VERT = /* glsl */`
  attribute vec3 aNext; attribute float aSide; attribute float aWidth; attribute float aAlong;
  uniform float uWidth; varying float vSide; varying float vAlong;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vec4 mvNext = modelViewMatrix * vec4(aNext, 1.0);
    vec2 dir = normalize(mvNext.xy - mv.xy + vec2(1e-5));
    vec2 normal = vec2(-dir.y, dir.x);
    // Keep the bolt readable from far away: never thinner than ~2px worth.
    float w = aWidth * uWidth * max(1.0, -mv.z / 55.0);
    mv.xy += normal * aSide * w;
    vSide = aSide; vAlong = aAlong;
    gl_Position = projectionMatrix * mv;
  }`
const FRAG = /* glsl */`
  uniform float uFlash; uniform vec3 uColor; varying float vSide; varying float vAlong;
  void main() {
    float d = abs(vSide);
    float core = smoothstep(0.16, 0.02, d);
    float glow = pow(1.0 - d, 3.0) * 0.55;
    vec3 col = mix(uColor, vec3(1.0), core) * (core * 1.6 + glow) * (0.75 + vAlong * 0.45);
    gl_FragColor = vec4(col * uFlash, 1.0);
  }`

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.45)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = g; x.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

export default function BrandStorm({ quality = 'high', reducedMotion = false, dark = true }) {
  const forks = quality === 'low' ? 0 : quality === 'medium' ? 1 : FORKS
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry(); const v = SEGS * 4
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v * 3), 3))
    g.setAttribute('aNext', new THREE.BufferAttribute(new Float32Array(v * 3), 3))
    g.setAttribute('aSide', new THREE.BufferAttribute(new Float32Array(v), 1))
    g.setAttribute('aWidth', new THREE.BufferAttribute(new Float32Array(v), 1))
    g.setAttribute('aAlong', new THREE.BufferAttribute(new Float32Array(v), 1))
    const idx = []
    for (let s = 0; s < SEGS; s++) { const o = s * 4; idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3) }
    g.setIndex(idx)
    // Bolts move every strike; skip culling instead of recomputing bounds.
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 22, 0), 40)
    return g
  }, [])
  const mat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uFlash: { value: 0 }, uWidth: { value: 1 }, uColor: { value: CYAN.clone() } },
  }), [])
  const glow = useMemo(glowTexture, [])
  useEffect(() => () => { storm.flash = 0; geo.dispose(); mat.dispose(); glow.dispose() }, [geo, mat, glow])

  const impact = useRef(); const cloud = useRef(); const origin = useRef(new THREE.Vector3())
  const state = useRef({ next: 0.9, start: -10, seed: 7 })

  const build = (seed) => {
    const rand = rng(seed)
    const pos = geo.attributes.position.array; const nxt = geo.attributes.aNext.array
    const side = geo.attributes.aSide.array; const wid = geo.attributes.aWidth.array; const along = geo.attributes.aAlong.array
    let seg = 0
    const write = (pts, w0, w1) => {
      for (let i = 0; i < pts.length - 1; i++, seg++) {
        const a = pts[i]; const b = pts[i + 1]; const k = i / (pts.length - 1)
        const c = pts[Math.min(i + 2, pts.length - 1)]
        for (let q = 0; q < 4; q++) {
          const p = q < 2 ? a : b; const n = q < 2 ? b : (c === b ? b.clone().add(b).sub(a) : c); const o = (seg * 4 + q)
          pos[o * 3] = p.x; pos[o * 3 + 1] = p.y; pos[o * 3 + 2] = p.z
          nxt[o * 3] = n.x; nxt[o * 3 + 1] = n.y; nxt[o * 3 + 2] = n.z
          side[o] = q % 2 ? 1 : -1; wid[o] = THREE.MathUtils.lerp(w0, w1, k + (q < 2 ? 0 : 1 / pts.length)); along[o] = k
        }
      }
    }
    const from = new THREE.Vector3((rand() - 0.5) * 22, SKY_Y, -6 + (rand() - 0.5) * 10)
    origin.current.copy(from)
    const main = boltPath(from, TARGET, MAIN, 9, rand)
    write(main, 0.7, 0.42)
    for (let f = 0; f < FORKS; f++) {
      if (f >= forks) { // park unused fork segments as zero-area quads
        for (let i = 0; i < FORK; i++, seg++) for (let q = 0; q < 4; q++) wid[seg * 4 + q] = 0
        continue
      }
      const at = main[5 + Math.floor(rand() * (MAIN - 14))]
      const end = at.clone().add(new THREE.Vector3((rand() - 0.5) * 16, -(5 + rand() * 7), (rand() - 0.5) * 10))
      write(boltPath(at, end, FORK, 3.2, rand), 0.3, 0.04)
    }
    for (const k of Object.keys(geo.attributes)) geo.attributes[k].needsUpdate = true
  }

  useFrame(({ clock }) => {
    const t = clock.elapsedTime; const s = state.current
    if (reducedMotion) {
      storm.flash = 0; mat.uniforms.uFlash.value = 0
      if (impact.current) impact.current.material.opacity = 0
      if (cloud.current) cloud.current.material.opacity = 0
      return
    }
    if (t >= s.next) {
      s.start = t; s.seed = (s.seed * 16807 + 11) % 2147483647
      // 4.5 - 8.5 s between strikes: rare enough to feel like an event.
      s.next = t + 4.5 + (s.seed % 4000) / 1000
      build(s.seed)
      mat.uniforms.uColor.value.copy(s.seed % 5 === 0 ? LIME : CYAN)
    }
    // One strike = main flash + one softer return stroke (2 flashes,
    // under the 3-per-second photosensitivity limit), then afterglow.
    const e = t - s.start
    const flash = e < 0 ? 0 : Math.max(Math.exp(-e * 9), e > 0.16 ? 0.7 * Math.exp(-(e - 0.16) * 7) : 0)
    storm.flash = flash
    mat.uniforms.uFlash.value = flash * (dark ? 1 : 0.55)
    if (impact.current) { impact.current.material.opacity = flash * 0.75; impact.current.scale.setScalar(7 + flash * 7) }
    if (cloud.current) {
      cloud.current.position.copy(origin.current)
      cloud.current.material.opacity = flash * 0.35
    }
  })

  return (
    <group>
      <mesh geometry={geo} material={mat} frustumCulled={false} renderOrder={6} />
      <sprite ref={impact} position={TARGET} renderOrder={8}>
        <spriteMaterial map={glow} color="#BFF3FF" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <sprite ref={cloud} scale={[40, 17, 1]} renderOrder={1}>
        <spriteMaterial map={glow} color="#6FB8FF" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  )
}

/* Fake bloom for a horizontal light ring: a flat soft band, additive. */
export function RingGlow({ radius, y, color, spread = 1.5, strength = 0.5, segments = 96 }) {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(color) }, uR: { value: radius }, uSpread: { value: spread }, uStrength: { value: strength } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 uColor; uniform float uR; uniform float uSpread; uniform float uStrength; varying vec2 vP; void main(){ float d = abs(length(vP) - uR) / uSpread; float a = pow(max(0.0, 1.0 - d), 2.4); gl_FragColor = vec4(uColor * a * uStrength, 1.0); }',
  }), [color, radius, spread, strength])
  useEffect(() => () => mat.dispose(), [mat])
  const ref = useRef()
  useFrame(() => { mat.uniforms.uStrength.value = strength * (1 + storm.flash * 1.2) })
  return (
    <mesh ref={ref} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} material={mat} renderOrder={3}>
      <ringGeometry args={[radius - spread, radius + spread, segments]} />
    </mesh>
  )
}

/* Glass tube with a Fresnel edge + slow scan line instead of flat tint. */
export function HoloGlass({ radius = 5.4, height = 10.5, segments = 48, dark = true, reducedMotion = false }) {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uFlash: { value: 0 }, uGain: { value: dark ? 1 : 0.5 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vY; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vY = uv.y; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uTime; uniform float uFlash; uniform float uGain; varying vec3 vN; varying vec3 vV; varying float vY; void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2); float scan = smoothstep(0.03, 0.0, abs(fract(vY - uTime * 0.12) - 0.5)) * 0.35; float ends = smoothstep(0.0, 0.08, vY) * smoothstep(1.0, 0.92, vY); float rim = smoothstep(0.03, 0.0, vY) + smoothstep(0.97, 1.0, vY); vec3 c = vec3(0.0, 0.81, 1.0) * (0.05 + f * 0.55 + scan) * ends + vec3(0.6, 0.95, 1.0) * rim * 0.5; gl_FragColor = vec4(c * uGain * (1.0 + uFlash * 1.5), 1.0); }',
  }), [dark])
  useEffect(() => () => mat.dispose(), [mat])
  useFrame(({ clock }) => { if (!reducedMotion) mat.uniforms.uTime.value = clock.elapsedTime; mat.uniforms.uFlash.value = storm.flash * 0.55 })
  return (
    <mesh material={mat} renderOrder={4}>
      <cylinderGeometry args={[radius, radius, height, segments, 1, true]} />
    </mesh>
  )
}

/* Soft radial halo behind the emblem: one additive sprite, pulses
 * gently with each strike so the B reads as the light source. */
export function EmblemHalo({ dark = true, reducedMotion = false }) {
  const glow = useMemo(glowTexture, [])
  useEffect(() => () => glow.dispose(), [glow])
  const ref = useRef()
  useFrame(({ clock }) => {
    if (!ref.current) return
    const breathe = reducedMotion ? 0 : Math.sin(clock.elapsedTime * 0.8) * 0.03
    ref.current.material.opacity = (dark ? 0.34 : 0.14) + breathe + storm.flash * 0.3
    const sc = 23 + storm.flash * 3
    ref.current.scale.set(sc, sc, 1)
  })
  return (
    <sprite ref={ref} position={[0, 8.9, -2.2]} renderOrder={1}>
      <spriteMaterial map={glow} color="#9FE8FF" transparent opacity={0.34} depthWrite={false} blending={THREE.AdditiveBlending} />
    </sprite>
  )
}

/* Orbiting sparks around the emblem: one Points draw call, positions
 * precomputed once, whole cloud rotates; flash brightens via size. */
export function OrbitSparks({ quality = 'high', reducedMotion = false, dark = true }) {
  const count = quality === 'low' ? 0 : quality === 'medium' ? 48 : 96
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array(Math.max(count, 1) * 3)
    const rand = rng(12345)
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2
      const r = 6.4 + rand() * 2.6
      pos[i * 3] = Math.cos(a) * r
      pos[i * 3 + 1] = 8.9 + (rand() - 0.5) * 11
      pos[i * 3 + 2] = Math.sin(a) * r
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 8.9, 0), 16)
    return g
  }, [count])
  const glow = useMemo(glowTexture, [])
  useEffect(() => () => { geo.dispose(); glow.dispose() }, [geo, glow])
  const ref = useRef()
  useFrame(({ clock }) => {
    if (!ref.current) return
    if (!reducedMotion) ref.current.rotation.y = clock.elapsedTime * 0.12
    ref.current.material.size = 0.55 + storm.flash * 0.7
    ref.current.material.opacity = (dark ? 0.75 : 0.4) + storm.flash * 0.25
  })
  if (!count) return null
  return (
    <points ref={ref} geometry={geo} frustumCulled={false} renderOrder={5}>
      <pointsMaterial map={glow} color="#CFF6FF" size={0.55} sizeAttenuation transparent opacity={0.75}
        depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  )
}
