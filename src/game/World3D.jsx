import { Component, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import {
  CameraControls, ContactShadows, Environment, Float, Lightformer,
  RoundedBox, Sparkles, useGLTF,
} from '@react-three/drei'
import { Bloom, EffectComposer, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { useGameStore } from './store.js'

/*
 * Emerald island campus — earth mode is THE mode (no dual mode, no Play
 * Mode toggle on home): a Google-Earth-style camera (left-drag pan,
 * right/ctrl-drag tilt+orbit, wheel/pinch zoom-to-cursor, touch pan +
 * two-finger dolly/tilt, click a landmark to fly to its zone,
 * double-click to fly to that point, parabolic fly-to arcs cancelled
 * instantly by grabbing the camera). The legacy zone-damped CameraRig +
 * rover code stays only as a harmless fallback if earthMode is ever
 * passed false; the rover is hidden and inert in earth mode.
 *
 * Rendering: ACES tone mapping (renderer, or the postprocessing
 * ToneMapping effect when the composer is on — never both), local
 * Lightformer Environment (no external HDR), quality-gated Bloom +
 * Vignette, GLSL waterfall + fresnel plasma reactor core, drifting mist,
 * sculpted displaced island rock, instanced trees/rocks/lanterns, and an
 * FPS governor that steps DPR down before frames drop. Point lights are
 * capped at 4 (high) / 2 (medium) / 1 (low); shadow maps run on high
 * only, ContactShadows grounds medium, low gets neither.
 *
 * GLB slots (docs/GLB-ASSETS.md): drop /models/{island-base,arch-gate,
 * monitor-pedestal,pine-tree,contact-tower}.glb into public/models/ and
 * each replaces its procedural fallback automatically; absent files keep
 * the procedural scene. No external downloads otherwise (CSP/offline
 * safe): labels/screens are locally generated CanvasTextures (system
 * fonts), the only loaded image is same-origin /profile.jpg (canvas
 * fallback), plus project thumbnails / coworker avatars when the API
 * provides them. drei Html and drei Text are intentionally NOT used
 * (Text fetches a font).
 *
 * Default export is the full <Canvas> wrapper; the parent owns the HUD
 * and any WebGL error fallback. Props: earthMode (default true),
 * onUserInteract (user grabbed/wheeled the earth camera), onZoneClick
 * (landmark click/double-click flew to that zone), onSelectProject /
 * onSelectCoworker (monitor / coworker click, unchanged). Fly-to can
 * also be driven from the HUD via useGameStore.requestFly(zone, point?)
 * — Reset is requestFly('home').
 */

const EMERALD = '#173B2F'
const DEEP = '#0B241C'
const LIME = '#D6F35B'
const GOLD = '#C9A86A'
const CREAM = '#F4EFE3'
const ISLAND_R = 36

export const GAME_ZONES = ['home', 'projects', 'services', 'skills', 'journey', 'team', 'blog', 'contact']

const ZONE_VIEWS = {
  home: { pos: [0, 7.5, 37], target: [0, 3.2, 19] },
  projects: { pos: [-15, 11.8, 30.5], target: [-15, 3.0, 9.0] },
  services: { pos: [15, 9.5, 26], target: [15, 2.6, 7] },
  skills: { pos: [0, 10, 17], target: [0, 3, -2] },
  journey: { pos: [-15, 9.5, 3], target: [-15, 2.4, -15] },
  team: { pos: [15, 9.5, 3], target: [15, 2, -14] },
  blog: { pos: [-10, 7.5, -11], target: [-10, 2, -25] },
  contact: { pos: [10, 9.5, -9], target: [10, 5, -25] },
}

const ZONE_CENTERS = {
  home: [0, 20], projects: [-15, 8], services: [15, 8], skills: [0, -2],
  journey: [-15, -15], team: [15, -14], blog: [-10, -25], contact: [10, -25],
}

const ZONE_LABELS = {
  home: { en: 'Home Gate', bn: 'হোম গেট' },
  projects: { en: 'Projects Plaza', bn: 'প্রজেক্ট প্লাজা' },
  services: { en: 'Services', bn: 'সেবাসমূহ' },
  skills: { en: 'Skills Reactor', bn: 'দক্ষতা রিঅ্যাক্টর' },
  journey: { en: 'Journey Bridge', bn: 'যাত্রার সেতু' },
  team: { en: 'Team Lounge', bn: 'টিম লাউঞ্জ' },
  blog: { en: 'Blog & Reviews', bn: 'ব্লগ ও রিভিউ' },
  contact: { en: 'Contact Tower', bn: 'যোগাযোগ টাওয়ার' },
}

// camera-controls ACTION bit flags (values from the library; spelled out
// here so we don't import the transitive dependency directly).
const ACTION = {
  ROTATE: 1, TRUCK: 2, DOLLY: 16,
  TOUCH_TRUCK: 128, TOUCH_DOLLY_ROTATE: 32768,
}

// Invisible earth-mode click targets per zone: a ground plane over the
// zone pad plus a vertical back plane behind the landmark, so clicking
// the landmark (or its pad) flies there from any orbit angle. Sizes are
// [width, depth, backPlaneHeight] in world units around ZONE_CENTERS.
const ZONE_HIT = {
  home: [17, 13, 9.5],
  projects: [19, 17, 6],
  services: [19, 14, 7.5],
  skills: [14, 14, 8.5],
  journey: [23, 9, 6.5],
  team: [19, 13, 6],
  blog: [13, 11, 7],
  contact: [11, 11, 14.5],
}

const smoothstep = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k) }

// True when a click ray also passes through a monitor / coworker / skill
// node (marked userData.interactive): those keep their own click and the
// zone hit plane behind/in front of them must not also fly.
function hitsInteractive(event) {
  return (event.intersections || []).some((hit) => {
    let object = hit.object
    while (object) {
      if (object.userData?.interactive) return true
      object = object.parent
    }
    return false
  })
}

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

const t = (value, lang) => {
  if (value == null) return ''
  if (typeof value === 'string') return value
  return value[lang] ?? value.en ?? value.bn ?? ''
}

const hostOf = (url) => {
  if (!url) return ''
  try { return new URL(url).hostname.replace(/^www\./, '') } catch { return String(url).replace(/^https?:\/\//, '').split('/')[0] }
}

const initialsOf = (name) => String(name || 'BW').trim().split(/\s+/).slice(0, 2)
  .map((p) => p[0]?.toUpperCase()).join('') || 'BW'

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

function dampAngle(current, target, lambda, dt) {
  let diff = (target - current) % (Math.PI * 2)
  if (diff > Math.PI) diff -= Math.PI * 2
  if (diff < -Math.PI) diff += Math.PI * 2
  return current + diff * (1 - Math.exp(-lambda * dt))
}

const setPointer = (on) => { document.body.style.cursor = on ? 'pointer' : '' }
// Wheel-zoom hover guard: zooming slides monitors under a stationary
// cursor (buttons === 0), firing hover over/out — ignore hover for
// 300ms after any wheel tick.
const wheelGuard = { at: 0 }
if (typeof window !== 'undefined') {
  window.addEventListener('wheel', () => { wheelGuard.at = performance.now() },
    { passive: true, capture: true })
}

// Deterministic 0..1 hash so sculpted/scattered geometry is stable per load.
const hash1 = (n) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return v - Math.floor(v)
}

/* ------------------------------------------------------------------ */
/* Canvas textures (all labels/screens; no font downloads)             */
/* ------------------------------------------------------------------ */

// GPU anisotropy cap, learned in Canvas onCreated; textures created
// before that get the safe default and are clamped on creation.
let maxAnisotropy = 8
const clampAnisotropy = (texture) => {
  texture.anisotropy = Math.min(8, maxAnisotropy)
  return texture
}

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  clampAnisotropy(texture)
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  return { canvas, ctx: canvas.getContext('2d'), texture }
}

/* Fake bloom: one shared radial-gradient sprite texture, additive blending.
 * Selective (lanterns, reactor, beacon, path nodes) instead of a full-screen
 * postprocessing pass, so low-end GPUs keep their frame rate. */
let glowTextureCache = null
function glowTexture() {
  if (glowTextureCache) return glowTextureCache
  const made = makeCanvas(128, 128)
  const grad = made.ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.25, 'rgba(255,255,255,0.55)')
  grad.addColorStop(0.6, 'rgba(255,255,255,0.16)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  made.ctx.fillStyle = grad
  made.ctx.fillRect(0, 0, 128, 128)
  made.texture.needsUpdate = true
  glowTextureCache = made.texture
  return glowTextureCache
}

let sheenTextureCache = null
// Soft diagonal glass sheen (no repeating lines): thin scanlines moire-
// blinked under perspective drag, a broad gradient cannot.
function sheenTexture() {
  if (sheenTextureCache) return sheenTextureCache
  const made = makeCanvas(256, 256)
  made.ctx.clearRect(0, 0, 256, 256)
  const grad = made.ctx.createLinearGradient(0, 256, 256, 0)
  grad.addColorStop(0, 'rgba(255,255,255,0)')
  grad.addColorStop(0.38, 'rgba(255,255,255,0.10)')
  grad.addColorStop(0.5, 'rgba(255,255,255,0.22)')
  grad.addColorStop(0.62, 'rgba(255,255,255,0.08)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  made.ctx.fillStyle = grad
  made.ctx.fillRect(0, 0, 256, 256)
  made.texture.needsUpdate = true
  sheenTextureCache = made.texture
  return sheenTextureCache
}


/* ---- Procedural nature textures (painted CanvasTextures, no downloads) ---- */
const texCache = {}
function cachedTex(key, w, h, draw, repeat) {
  if (texCache[key]) return texCache[key]
  const made = makeCanvas(w, h)
  draw(made.ctx, w, h)
  if (repeat) {
    made.texture.wrapS = THREE.RepeatWrapping
    made.texture.wrapT = THREE.RepeatWrapping
    made.texture.repeat.set(repeat, repeat)
  }
  clampAnisotropy(made.texture)
  made.texture.needsUpdate = true
  texCache[key] = made.texture
  return made.texture
}
// Deterministic value-noise FBM for geometry displacement.
function fbm3(x, y, z, seed = 0) {
  let v = 0; let amp = 0.55; let f = 1
  for (let o = 0; o < 4; o += 1) {
    v += amp * Math.sin(x * f * 2.1 + seed + o * 1.7) * Math.cos(y * f * 1.9 - seed)
      * Math.sin(z * f * 2.3 + o * 2.9)
    amp *= 0.5; f *= 2.15
  }
  return v
}
function displaced(geo, amp, freq, seed) {
  const pos = geo.attributes.position
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i)
    const n = fbm3(v.x * freq, v.y * freq, v.z * freq, seed)
    v.multiplyScalar(1 + n * amp)
    pos.setXYZ(i, v.x, v.y, v.z)
  }
  geo.computeVertexNormals()
  return geo
}
const pineNeedleTexture = () => cachedTex('pine', 256, 256, (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h)
  for (let i = 0; i < 650; i += 1) {
    const x = hash1(i * 3 + 1) * w; const y = hash1(i * 5 + 2) * h
    const len = 14 + hash1(i * 7) * 26; const droop = 0.5 + hash1(i * 11) * 0.8
    const g = 70 + Math.floor(hash1(i * 13) * 90)
    ctx.strokeStyle = `rgba(${g * 0.35},${g},${g * 0.55},0.9)`
    ctx.lineWidth = 2.6
    ctx.beginPath(); ctx.moveTo(x, y)
    ctx.quadraticCurveTo(x + len * 0.5, y + len * droop * 0.4, x + len, y + len * droop)
    ctx.stroke()
    ctx.beginPath(); ctx.moveTo(x, y)
    ctx.quadraticCurveTo(x - len * 0.5, y + len * droop * 0.4, x - len, y + len * droop)
    ctx.stroke()
  }
}, 3)
const leafTexture = () => cachedTex('leaf', 256, 256, (ctx, w, h) => {
  ctx.fillStyle = '#1d5236'; ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 1400; i += 1) {
    const x = hash1(i * 3 + 7) * w; const y = hash1(i * 5 + 8) * h
    const r = 3 + hash1(i * 7) * 7; const g = 80 + Math.floor(hash1(i * 11) * 110)
    ctx.fillStyle = `rgba(${g * 0.4},${g},${g * 0.55},0.9)`
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.55, hash1(i) * 3, 0, 7); ctx.fill()
  }
}, 2)
const leafBumpTexture = () => cachedTex('leafbump', 256, 256, (ctx, w, h) => {
  ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 1400; i += 1) {
    const x = hash1(i * 3 + 7) * w; const y = hash1(i * 5 + 8) * h
    const r = 3 + hash1(i * 7) * 7; const v = 108 + Math.floor(hash1(i * 11) * 44)
    ctx.fillStyle = `rgb(${v},${v},${v})`
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.55, hash1(i) * 3, 0, 7); ctx.fill()
  }
}, 2)
const mossTexture = () => cachedTex('moss', 512, 512, (ctx, w, h) => {
  ctx.fillStyle = '#265c3e'; ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 3200; i += 1) {
    const x = hash1(i * 3 + 21) * w; const y = hash1(i * 5 + 22) * h
    const g = 74 + Math.floor(hash1(i * 7 + 23) * 72)
    ctx.fillStyle = `rgba(${g * 0.38},${g},${g * 0.52},${0.16 + hash1(i) * 0.3})`
    ctx.beginPath()
    ctx.ellipse(x, y, 4 + hash1(i * 11) * 9, 3 + hash1(i * 13) * 6, hash1(i) * 3, 0, 7)
    ctx.fill()
  }
  for (let i = 0; i < 260; i += 1) { // damp darker patches (tile-safe-ish)
    const x = hash1(i * 17 + 31) * w; const y = hash1(i * 19 + 32) * h
    ctx.fillStyle = 'rgba(10,38,24,0.20)'
    ctx.beginPath(); ctx.arc(x, y, 8 + hash1(i) * 26, 0, 7); ctx.fill()
  }
}, 16)
const mossBumpTexture = () => cachedTex('mossbump', 512, 512, (ctx, w, h) => {
  ctx.fillStyle = '#7a7a7a'; ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 2400; i += 1) {
    const v = 104 + Math.floor(hash1(i * 7 + 23) * 52)
    ctx.fillStyle = `rgba(${v},${v},${v},0.55)`
    ctx.beginPath()
    ctx.ellipse(hash1(i * 3 + 21) * w, hash1(i * 5 + 22) * h,
      5 + hash1(i * 11) * 10, 4 + hash1(i * 13) * 7, hash1(i) * 3, 0, 7)
    ctx.fill()
  }
}, 16)
const barkTexture = () => cachedTex('bark', 128, 256, (ctx, w, h) => {
  ctx.fillStyle = '#4c3a28'; ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 220; i += 1) {
    const x = hash1(i * 3 + 41) * w
    ctx.strokeStyle = hash1(i) > 0.5 ? 'rgba(30,20,12,0.8)' : 'rgba(122,95,61,0.7)'
    ctx.lineWidth = 1 + hash1(i * 7) * 3
    ctx.beginPath(); ctx.moveTo(x, -6)
    ctx.bezierCurveTo(x + 6, h * 0.33, x - 6, h * 0.66, x + 3, h + 6); ctx.stroke()
  }
}, 2)
const grassBladeTexture = () => cachedTex('grass', 128, 128, (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h)
  for (let i = 0; i < 38; i += 1) {
    const x = 8 + hash1(i * 3 + 51) * (w - 16)
    const bend = (hash1(i * 5) - 0.5) * 46; const top = 6 + hash1(i * 7) * 44
    const g = 95 + Math.floor(hash1(i * 11) * 105)
    ctx.strokeStyle = `rgba(${g * 0.42},${g},${g * 0.5},0.98)`
    ctx.lineWidth = 3.6
    ctx.beginPath(); ctx.moveTo(x, h)
    ctx.quadraticCurveTo(x + bend * 0.3, h * 0.55, x + bend, top); ctx.stroke()
  }
})
const aoTexture = () => cachedTex('ao', 128, 128, (ctx, w, h) => {
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62)
  grad.addColorStop(0, 'rgba(2,14,8,0.85)')
  grad.addColorStop(0.6, 'rgba(2,14,8,0.42)')
  grad.addColorStop(1, 'rgba(2,14,8,0)')
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h)
})
/* Priority-3 PBR-ish procedural textures: rock strata, carved stone,
 * brushed gold, alpha leaf-cluster / fern cards. All painted locally. */
const rockStrataTexture = () => cachedTex('rockstrata', 512, 512, (ctx, w, h) => {
  ctx.fillStyle = '#77826F'; ctx.fillRect(0, 0, w, h)
  for (let band = 0; band < 26; band += 1) {
    const y = (band / 26) * h
    const v = 78 + Math.floor(hash1(band * 7 + 3) * 62)
    ctx.fillStyle = `rgba(${v * 0.82},${v},${v * 0.78},0.55)`
    ctx.beginPath(); ctx.moveTo(0, y)
    for (let x = 0; x <= w; x += 32) ctx.lineTo(x, y + Math.sin(x * 0.02 + band) * 7)
    ctx.lineTo(w, y + 22); ctx.lineTo(0, y + 22); ctx.closePath(); ctx.fill()
  }
  for (let i = 0; i < 2000; i += 1) {
    const v = 72 + Math.floor(hash1(i * 11 + 5) * 72)
    ctx.fillStyle = `rgba(${v * 0.8},${v},${v * 0.75},${0.12 + hash1(i) * 0.26})`
    ctx.beginPath()
    ctx.ellipse(hash1(i * 3 + 71) * w, hash1(i * 5 + 72) * h,
      5 + hash1(i * 7) * 11, 3 + hash1(i * 13) * 6, hash1(i) * 3, 0, 7)
    ctx.fill()
  }
  for (let i = 0; i < 130; i += 1) { // moss flecks in the strata
    ctx.fillStyle = 'rgba(52,110,66,0.35)'
    ctx.beginPath(); ctx.arc(hash1(i * 17 + 81) * w, hash1(i * 19 + 82) * h, 3 + hash1(i) * 11, 0, 7); ctx.fill()
  }
}, 6)
const rockBumpTexture = () => {
  const tex = cachedTex('rockbump', 512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, w, h)
    for (let band = 0; band < 26; band += 1) {
      const v = 104 + Math.floor(hash1(band * 7 + 3) * 52)
      ctx.fillStyle = `rgba(${v},${v},${v},0.6)`
      ctx.fillRect(0, (band / 26) * h, w, 9 + hash1(band) * 12)
    }
    for (let i = 0; i < 2000; i += 1) {
      const v = 100 + Math.floor(hash1(i * 11 + 5) * 58)
      ctx.fillStyle = `rgba(${v},${v},${v},0.5)`
      ctx.beginPath()
      ctx.ellipse(hash1(i * 3 + 71) * w, hash1(i * 5 + 72) * h,
        5 + hash1(i * 7) * 10, 3 + hash1(i * 13) * 6, hash1(i) * 3, 0, 7)
      ctx.fill()
    }
  }, 6)
  tex.colorSpace = THREE.NoColorSpace
  return tex
}
const rockRoughTexture = () => {
  const tex = cachedTex('rockrough', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#D8D8D8'; ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 900; i += 1) {
      const v = 150 + Math.floor(hash1(i * 7 + 91) * 95)
      ctx.fillStyle = `rgb(${v},${v},${v})`
      ctx.beginPath(); ctx.arc(hash1(i * 3 + 92) * w, hash1(i * 5 + 93) * h, 4 + hash1(i) * 20, 0, 7); ctx.fill()
    }
  }, 6)
  tex.colorSpace = THREE.NoColorSpace
  return tex
}
const stoneTexture = () => cachedTex('stone', 512, 512, (ctx, w, h) => {
  ctx.fillStyle = '#9DB3A2'; ctx.fillRect(0, 0, w, h)
  const rows = 6
  for (let r = 0; r < rows; r += 1) {
    const y = (r / rows) * h; const bh = h / rows
    const offset = r % 2 ? -64 : 0
    for (let x = offset; x < w; x += 128) {
      const v = 132 + Math.floor(hash1(r * 31 + x) * 52)
      ctx.fillStyle = `rgb(${v * 0.82},${v},${v * 0.86})`
      ctx.fillRect(x + 3, y + 3, 122, bh - 6)
      ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(x + 3, y + 3, 122, 5)
      ctx.fillStyle = 'rgba(8,30,20,0.28)'; ctx.fillRect(x + 3, y + bh - 9, 122, 6)
    }
  }
  for (let i = 0; i < 1100; i += 1) {
    const v = 100 + Math.floor(hash1(i * 11 + 101) * 62)
    ctx.fillStyle = `rgba(${v * 0.8},${v},${v * 0.85},0.18)`
    ctx.beginPath()
    ctx.ellipse(hash1(i * 3 + 102) * w, hash1(i * 5 + 103) * h,
      4 + hash1(i * 7) * 8, 3 + hash1(i * 13) * 5, hash1(i) * 3, 0, 7)
    ctx.fill()
  }
}, 2)
const stoneBumpTexture = () => {
  const tex = cachedTex('stonebump', 512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#6E6E6E'; ctx.fillRect(0, 0, w, h)
    const rows = 6
    for (let r = 0; r < rows; r += 1) {
      const y = (r / rows) * h; const bh = h / rows
      const offset = r % 2 ? -64 : 0
      for (let x = offset; x < w; x += 128) {
        const v = 122 + Math.floor(hash1(r * 31 + x) * 34)
        ctx.fillStyle = `rgb(${v},${v},${v})`
        ctx.fillRect(x + 3, y + 3, 122, bh - 6)
      }
    }
  }, 2)
  tex.colorSpace = THREE.NoColorSpace
  return tex
}
const brushedGoldTexture = () => cachedTex('goldbrush', 256, 256, (ctx, w, h) => {
  ctx.fillStyle = '#C9A86A'; ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 380; i += 1) {
    const y = hash1(i * 3 + 111) * h
    ctx.strokeStyle = hash1(i) > 0.5 ? 'rgba(255,232,178,0.18)' : 'rgba(120,88,38,0.16)'
    ctx.lineWidth = 2.4
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y + (hash1(i * 7) - 0.5) * 4); ctx.stroke()
  }
}, 2)
const goldRoughTexture = () => {
  const tex = cachedTex('goldrough', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#7A7A7A'; ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 240; i += 1) {
      const v = 98 + Math.floor(hash1(i * 7 + 121) * 48)
      ctx.strokeStyle = `rgba(${v},${v},${v},0.55)`
      ctx.lineWidth = 2.6
      const y = hash1(i * 3 + 122) * h
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke()
    }
  }, 2)
  tex.colorSpace = THREE.NoColorSpace
  return tex
}
const leafClusterTexture = () => cachedTex('leafcluster', 256, 256, (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h)
  for (let i = 0; i < 240; i += 1) {
    const a = hash1(i * 3 + 131) * Math.PI * 2
    const r = Math.sqrt(hash1(i * 5 + 132)) * 104
    const x = 128 + Math.cos(a) * r; const y = 128 + Math.sin(a) * r * 0.82
    const len = 15 + hash1(i * 7) * 24; const g = 78 + Math.floor(hash1(i * 11) * 112)
    ctx.save(); ctx.translate(x, y); ctx.rotate(a + 0.6)
    ctx.fillStyle = `rgba(${g * 0.38},${g},${g * 0.52},0.96)`
    ctx.beginPath(); ctx.ellipse(len / 2, 0, len / 2, len * 0.2, 0, 0, 7); ctx.fill()
    ctx.strokeStyle = 'rgba(214,243,91,0.25)'; ctx.lineWidth = 1.8
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len, 0); ctx.stroke()
    ctx.restore()
  }
})
const fernTexture = () => cachedTex('fern', 192, 192, (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h)
  for (let frond = 0; frond < 9; frond += 1) {
    const lean = (frond / 8 - 0.5) * 1.7
    const topX = 96 + Math.sin(lean) * 78; const topY = 14 + Math.abs(lean) * 42
    const g = 92 + Math.floor(hash1(frond * 13) * 80)
    ctx.strokeStyle = `rgba(${g * 0.4},${g},${g * 0.52},0.98)`
    ctx.lineWidth = 3
    ctx.beginPath(); ctx.moveTo(96, h)
    ctx.quadraticCurveTo(96 + Math.sin(lean) * 30, h * 0.55, topX, topY); ctx.stroke()
    for (let leaflet = 0; leaflet < 11; leaflet += 1) {
      const k = leaflet / 11
      const x = 96 + (topX - 96) * k * k; const y = h - (h - topY) * k
      const len = 26 * (1 - k * 0.75)
      ctx.lineWidth = 2.6
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - len, y - len * 0.42); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y - len * 0.42); ctx.stroke()
    }
  }
})

/* Shared architecture materials (stone / brushed gold / clearcoat glass).
 * Clearcoat physical material is quality-gated: low keeps standard. */
function StoneMat({ color = EMERALD, roughness = 0.82, metalness = 0.08 }) {
  return (
    <meshStandardMaterial map={stoneTexture()} bumpMap={stoneBumpTexture()}
      bumpScale={0.08} color={color} roughness={roughness} metalness={metalness} />
  )
}
function GoldMat({ color = GOLD, roughness = 0.42, emissiveIntensity = 0 }) {
  return (
    <meshStandardMaterial map={brushedGoldTexture()} roughnessMap={goldRoughTexture()}
      color={color} roughness={roughness} metalness={0.62}
      emissive={color} emissiveIntensity={emissiveIntensity} />
  )
}
function GlassMat({ quality, color, emissive, emissiveIntensity = 0, matRef }) {
  if (quality === 'low') {
    return <meshStandardMaterial ref={matRef} color={color} emissive={emissive}
      emissiveIntensity={emissiveIntensity} roughness={0.42} metalness={0.3} />
  }
  // Satin bezel finish: high clearcoat + low roughness strobed specular
  // flashes past the Bloom threshold while orbiting.
  return (
    <meshPhysicalMaterial ref={matRef} color={color} emissive={emissive}
      emissiveIntensity={emissiveIntensity} roughness={0.35} metalness={0.25}
      clearcoat={0.25} clearcoatRoughness={0.4} envMapIntensity={0.85} />
  )
}
/* Warm amber bounce at a landmark base: glow sprite + emissive ground
 * wash (no extra point light — the light budget stays capped). */
function WarmBounce({ position, dark, quality, scale = 5.2 }) {
  if (quality === 'low') return null
  return (
    <group position={position}>
      <mesh position={[0, 0.23, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <circleGeometry args={[scale * 0.52, 28]} />
        <meshBasicMaterial map={aoTexture()} color="#FFBA52" transparent
          opacity={dark ? 0.34 : 0.16} depthWrite={false}
          blending={THREE.AdditiveBlending}
          polygonOffset polygonOffsetFactor={-4} polygonOffsetUnits={-8} />
      </mesh>
      <GlowSprite position={[0, 0.8, 0.6]} color="#FFBA52" scale={scale}
        opacity={dark ? 0.34 : 0.18} dark={dark} />
    </group>
  )
}

// Crossed alpha cards (X shape) for grass tufts, origin at ground.
function crossedCardGeometry(w = 0.85, h = 0.62) {
  const planes = [0, Math.PI / 2].map((a) => {
    const g = new THREE.PlaneGeometry(w, h)
    g.translate(0, h / 2, 0); g.rotateY(a)
    return g
  })
  const pos = []; const norm = []; const uv = []; const idx = []
  planes.forEach((g, pi) => {
    const p = g.attributes.position; const n = g.attributes.normal; const u = g.attributes.uv
    for (let i = 0; i < p.count; i += 1) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i))
      norm.push(n.getX(i), n.getY(i), n.getZ(i))
      uv.push(u.getX(i), u.getY(i))
    }
    const ix = g.index.array
    for (let i = 0; i < ix.length; i += 1) idx.push(ix[i] + pi * p.count)
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  return geo
}

function PulsingGlow({ position, color, scale, opacity, phase }) {
  const ref = useRef(null)
  useFrame(({ clock }) => {
    if (!ref.current) return
    const wave = Math.sin(clock.elapsedTime * 2.2 + phase)
    const size = scale * (1 + wave * 0.13)
    ref.current.scale.set(size, size, 1)
    ref.current.material.opacity = opacity * (0.85 + wave * 0.15)
  })
  return (
    <sprite ref={ref} position={position} scale={[scale, scale, 1]} raycast={() => null} renderOrder={4}>
      <spriteMaterial map={glowTexture()} color={color} transparent opacity={opacity}
        blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </sprite>
  )
}

// pulse=0 renders a static sprite with no per-frame callback at all.
function GlowSprite({ position = [0, 0, 0], color = LIME, scale = 2, opacity = 0.5, dark = true, pulse = 0 }) {
  const effective = opacity * (dark ? 1 : 0.3) // additive washes out in daylight
  if (pulse) return <PulsingGlow position={position} color={color} scale={scale} opacity={effective} phase={pulse} />
  return (
    <sprite position={position} scale={[scale, scale, 1]} raycast={() => null} renderOrder={4}>
      <spriteMaterial map={glowTexture()} color={color} transparent opacity={effective}
        blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </sprite>
  )
}

/* One draw call for a whole scatter (trees, rocks, lanterns, tufts).
 * items: [{ position, rotation?, scale (number|[x,y,z]), color? }] */
function InstancedMeshes({ items, castShadow = false, receiveShadow = false, renderOrder, children }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const matrix = new THREE.Matrix4()
    const quat = new THREE.Quaternion()
    const euler = new THREE.Euler()
    const pos = new THREE.Vector3()
    const scl = new THREE.Vector3()
    const col = new THREE.Color()
    items.forEach((item, i) => {
      const r = item.rotation || [0, 0, 0]
      euler.set(r[0], r[1], r[2])
      quat.setFromEuler(euler)
      pos.set(item.position[0], item.position[1], item.position[2])
      if (Array.isArray(item.scale)) scl.set(item.scale[0], item.scale[1], item.scale[2])
      else scl.set(item.scale, item.scale, item.scale)
      matrix.compose(pos, quat, scl)
      mesh.setMatrixAt(i, matrix)
      if (item.color) mesh.setColorAt(i, col.set(item.color))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [items])
  if (!items.length) return null
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]}
      castShadow={castShadow} receiveShadow={receiveShadow} frustumCulled={false} renderOrder={renderOrder}>
      {children}
    </instancedMesh>
  )
}

/* ------------------------------------------------------------------ */
/* GLB slots: optional same-origin models replacing procedural parts.   */
/* Each slot HEAD-probes /models/{name}.glb once (promise cached for    */
/* the page lifetime, shared by every instance). The SPA fallback       */
/* (_redirects /* -> index.html) answers 200 text/html for missing      */
/* files, so a probe only counts as present when the content type is   */
/* a binary model type — absent/corrupt models keep the procedural     */
/* fallback, never crash, and never retry in a loop. Draco decoding    */
/* is enabled only when a local /draco/ decoder exists (drei's default */
/* is a CDN path, which would be an external fetch); meshopt decoding  */
/* is bundled locally and always on. See docs/GLB-ASSETS.md.           */
/* ------------------------------------------------------------------ */

const glbProbeCache = new Map()
function probeAsset(url, binaryTypes) {
  if (!glbProbeCache.has(url)) {
    glbProbeCache.set(url, fetch(url, { method: 'HEAD' })
      .then((res) => {
        if (!res.ok) return false
        const type = (res.headers.get('content-type') || '').toLowerCase()
        return binaryTypes.some((t) => type.includes(t))
      })
      .catch(() => false))
  }
  return glbProbeCache.get(url)
}
const probeGlb = (name) => probeAsset(`/models/${name}.glb`, ['model/gltf-binary', 'application/octet-stream'])
const probeDraco = () => probeAsset('/draco/draco_decoder.wasm', ['application/wasm', 'application/octet-stream'])

// null = still probing, false = absent, { draco } = present.
function useGlbProbe(name) {
  const [state, setState] = useState(null)
  useEffect(() => {
    let alive = true
    probeGlb(name).then((present) => {
      if (!alive) return
      if (!present) { setState(false); return }
      probeDraco().then((draco) => { if (alive) setState({ draco }) })
    })
    return () => { alive = false }
  }, [name])
  return state
}

class GlbErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { failed: false } }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { /* corrupt model: procedural fallback stays */ }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

function GlbModel({ name, draco }) {
  const { scene } = useGLTF(`/models/${name}.glb`, draco ? '/draco/' : false, true)
  // Clone per instance (monitor pedestals x12, pines x18 share one load).
  const clone = useMemo(() => {
    const copy = scene.clone(true)
    copy.traverse((object) => {
      if (object.isMesh) { object.castShadow = true; object.receiveShadow = true }
    })
    return copy
  }, [scene])
  return <primitive object={clone} />
}

/* Renders the GLB when present, otherwise (and while probing/loading)
 * the procedural fallback children, so the scene never blanks. Extra
 * props go to the wrapping group (position/rotation/scale). */
function GlbSlot({ name, children, ...groupProps }) {
  const probe = useGlbProbe(name)
  if (!probe) return <group {...groupProps}>{children}</group>
  return (
    <group {...groupProps}>
      <GlbErrorBoundary fallback={children}>
        <Suspense fallback={children}>
          <GlbModel name={name} draco={probe.draco} />
        </Suspense>
      </GlbErrorBoundary>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* GLSL shader materials (waterfall foam + reactor plasma). Raw        */
/* ShaderMaterial: no tone-mapping chunk, so foam/plasma highlights    */
/* can exceed 1.0 and feed the Bloom luminance threshold.              */
/* ------------------------------------------------------------------ */

const NOISE_GLSL = `
  float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
               mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0; float a = 0.55;
    for (int i = 0; i < 3; i++) { v += a * vnoise(p); p = p * 2.03 + 11.7; a *= 0.5; }
    return v;
  }
`

function makeWaterfallMaterial({ opacity, additive }) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: opacity },
      uDeep: { value: new THREE.Color('#2E7D5B') },
      uFoam: { value: new THREE.Color('#EFFFF4') },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uDeep;
      uniform vec3 uFoam;
      varying vec2 vUv;
      ${NOISE_GLSL}
      void main() {
        // Streaks stretched vertically, scrolling down (uv.y 1 = top).
        float flow = fbm(vec2(vUv.x * 16.0, vUv.y * 2.4 + uTime * 1.35));
        float strands = fbm(vec2(vUv.x * 24.0, vUv.y * 1.2 + uTime * 2.1));
        float foam = smoothstep(0.52, 0.85, flow * 0.65 + strands * 0.45);
        // Fade side edges, keep the lip bright, dissolve at the plunge.
        float edge = smoothstep(0.0, 0.28, vUv.x) * (1.0 - smoothstep(0.72, 1.0, vUv.x));
        float vertical = smoothstep(0.0, 0.34, vUv.y) * (0.55 + 0.45 * vUv.y);
        float alpha = edge * vertical * (0.28 + 0.72 * foam) * uOpacity;
        vec3 color = mix(uDeep, uFoam, foam);
        // Clamped under the Bloom threshold: unclamped foam strobed
        // across it on every sub-pixel move while zooming.
        color = min(color * (0.8 + foam * 0.45), vec3(1.25));
        gl_FragColor = vec4(color, alpha);
      }`,
  })
}

function makePlasmaMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1 },
      uDeep: { value: new THREE.Color('#0E4A32') },
      uMid: { value: new THREE.Color('#7ED957') },
      uHot: { value: new THREE.Color('#F4FFE0') },
      uRim: { value: new THREE.Color('#D6F35B') },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        vNormal = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uDeep;
      uniform vec3 uMid;
      uniform vec3 uHot;
      uniform vec3 uRim;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocal;
      ${NOISE_GLSL}
      void main() {
        vec3 n = normalize(vNormal);
        float fresnel = pow(1.0 - abs(dot(n, normalize(vViewDir))), 2.2);
        // Plasma churn sampled on the sphere surface, drifting over time.
        float churn = fbm(vLocal.xy * 2.6 + vec2(uTime * 0.22, -uTime * 0.31)
          + fbm(vLocal.zy * 2.2 - uTime * 0.18) * 1.6);
        float veins = smoothstep(0.55, 0.92, churn);
        vec3 color = mix(uDeep, uMid, smoothstep(0.25, 0.75, churn));
        color = mix(color, uHot, veins * 0.85);
        color += uRim * fresnel * 1.35; // fresnel shell feeds bloom
        gl_FragColor = vec4(color * uIntensity, 1.0);
      }`,
  })
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function wrapLines(ctx, text, maxWidth, maxLines) {
  const words = String(text || '').split(/\s+/).filter(Boolean)
  const lines = []
  let line = ''
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line)
      line = word
      if (lines.length === maxLines) break
    } else line = next
  }
  if (line && lines.length < maxLines) lines.push(line)
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/…?$/, '')}…`
  }
  return lines
}

const FONT = 'system-ui, "Segoe UI", Roboto, "Noto Sans Bengali", sans-serif'

function drawLabel(ctx, w, h, { title, sub, lines = [], accent = LIME }) {
  ctx.clearRect(0, 0, w, h)
  roundRect(ctx, 4, 4, w - 8, h - 8, Math.min(28, h * 0.18))
  ctx.fillStyle = 'rgba(9, 32, 24, 0.94)'
  ctx.fill()
  ctx.lineWidth = 4
  ctx.strokeStyle = GOLD
  ctx.stroke()
  ctx.textBaseline = 'top'
  // Compact layout for wide, short labels (beam sign, skill pills).
  if (h / w < 0.28) {
    let size = Math.round(h * (sub ? 0.4 : 0.46))
    ctx.font = `800 ${size}px ${FONT}`
    while (ctx.measureText(title).width > w - 64 && size > 20) {
      size -= 4
      ctx.font = `800 ${size}px ${FONT}`
    }
    ctx.fillStyle = CREAM
    if (sub) {
      ctx.textAlign = 'left'
      ctx.fillText(title, 32, h * 0.1)
      ctx.fillStyle = LIME
      ctx.font = `700 ${Math.round(h * 0.25)}px ${FONT}`
      ctx.fillText(wrapLines(ctx, sub, w - 64, 1)[0] || '', 32, h * 0.58)
    } else {
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(title, w / 2, h / 2 + 2)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
    }
    return
  }
  const basis = Math.min(h, w * 0.55)
  ctx.fillStyle = accent
  roundRect(ctx, 28, 24, 72, 10, 5)
  ctx.fill()
  let titleSize = Math.round(basis * 0.24)
  ctx.font = `800 ${titleSize}px ${FONT}`
  while (ctx.measureText(title).width > (w - 56) * 1.7 && titleSize > 30) {
    titleSize -= 4
    ctx.font = `800 ${titleSize}px ${FONT}`
  }
  ctx.fillStyle = CREAM
  let y = 48
  for (const line of wrapLines(ctx, title, w - 56, 2)) {
    ctx.fillText(line, 28, y)
    y += titleSize * 1.18
  }
  if (sub) {
    ctx.fillStyle = LIME
    ctx.font = `700 ${Math.round(basis * 0.15)}px ${FONT}`
    for (const line of wrapLines(ctx, sub, w - 56, 1)) { ctx.fillText(line, 28, y + 2); y += basis * 0.19 }
  }
  ctx.fillStyle = 'rgba(244,239,227,0.85)'
  ctx.font = `500 ${Math.round(basis * 0.105)}px ${FONT}`
  for (const item of lines.slice(0, 3)) {
    for (const line of wrapLines(ctx, `\u2022 ${item}`, w - 56, 2)) {
      if (y > h - basis * 0.16) return
      ctx.fillText(line, 28, y + 6)
      y += basis * 0.135
    }
  }
}

function useLabelTexture({ title, sub, lines, accent, w = 640, h = 320 }) {
  const key = [title, sub, (lines || []).join('|'), accent, w, h].join('::')
  const texture = useMemo(() => {
    const made = makeCanvas(w, h)
    drawLabel(made.ctx, w, h, { title, sub, lines, accent })
    made.texture.needsUpdate = true
    return made.texture
  }, [key])
  useEffect(() => () => texture.dispose(), [texture])
  return texture
}

function LabelPlane({ title, sub, lines, accent, width = 4, height = 2, position, rotation, opacity = 1 }) {
  const texture = useLabelTexture({ title, sub, lines, accent, w: 640, h: Math.round(640 * height / width) })
  return (
    <mesh position={position} rotation={rotation} renderOrder={7}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={texture} transparent opacity={opacity} toneMapped={false} depthWrite={false} />
    </mesh>
  )
}

// Sign heights stagger per zone so labels never line up/overlap at the
// initial framing; labels billboard around Y, shrink and fade with
// camera distance, and only the active (or nearest) zone is full
// opacity — distant signs stay as quiet wayfinding, not a wall of text.
const SIGN_HEIGHTS = {
  home: 1.9, projects: 2.35, services: 2.0, skills: 2.5,
  journey: 2.1, team: 2.4, blog: 1.95, contact: 2.3,
}

function ZoneSign({ zone, lang, position, rotationY = 0 }) {
  const label = ZONE_LABELS[zone]
  const activeZone = useGameStore((state) => state.zone)
  const groupRef = useRef(null)
  const boardRef = useRef(null)
  const materialRef = useRef(null)
  const worldPos = useMemo(() => new THREE.Vector3(), [])
  const texture = useLabelTexture({ title: t(label, lang), w: 640, h: 198 })
  const height = SIGN_HEIGHTS[zone] || 2.1
  useFrame(({ camera }) => {
    const group = groupRef.current
    const board = boardRef.current
    const material = materialRef.current
    if (!group || !board || !material) return
    group.getWorldPosition(worldPos)
    const dist = camera.position.distanceTo(worldPos)
    // Billboard around Y so a sign is never seen edge/back-on.
    board.rotation.y = Math.atan2(
      camera.position.x - worldPos.x, camera.position.z - worldPos.z,
    ) - group.rotation.y
    // Smaller with distance (never billboard-huge up close either).
    const scale = clamp(30 / Math.max(dist, 1), 0.55, 1)
    board.scale.setScalar(scale)
    // Fade far signs; active zone stays readable, others cap lower.
    const near = clamp((58 - dist) / 30, 0, 1) // 1 at <=28, 0 at >=58
    const cap = zone === activeZone ? 1 : 0.62
    material.opacity = 0.14 + near * (cap - 0.14)
  })
  return (
    <group ref={groupRef} position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, height / 2 - 0.25, 0]}>
        <cylinderGeometry args={[0.06, 0.08, height - 0.5, 8]} />
        <meshStandardMaterial color={GOLD} roughness={0.45} metalness={0.55} />
      </mesh>
      <mesh ref={boardRef} position={[0, height, 0]} renderOrder={7}>
        <planeGeometry args={[2.55, 0.79]} />
        <meshBasicMaterial ref={materialRef} map={texture} transparent
          opacity={0.6} toneMapped={false} depthWrite={false} />
      </mesh>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Island, paths, nature                                               */
/* ------------------------------------------------------------------ */

function PathStrip({ from, to, dark, lift = 0 }) {
  const dx = to[0] - from[0]
  const dz = to[1] - from[1]
  const length = Math.hypot(dx, dz)
  const angle = Math.atan2(dx, dz)
  return (
    <group position={[(from[0] + to[0]) / 2, lift, (from[1] + to[1]) / 2]} rotation={[0, angle, 0]}>
      {/* Layer stack: island top 0.00, pad 0.04, stream 0.08,
          path 0.10 (top 0.145), lime rail 0.17, zone ring 0.19 */}
      <mesh position={[0, 0.10, 0]} receiveShadow>
        <boxGeometry args={[2.3, 0.09, length]} />
        <meshStandardMaterial color={dark ? '#123528' : '#8FAE94'} roughness={0.95}
          polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-2} />
      </mesh>
      {[-1.08, 1.08].map((x) => (
        <mesh key={x} position={[x, 0.17, 0]}>
          <boxGeometry args={[0.09, 0.05, length]} />
          <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={dark ? 0.8 : 0.25} />
        </mesh>
      ))}
    </group>
  )
}

function ZonePad({ center, radius, scaleX = 1, dark, accent = LIME }) {
  return (
    <group position={[center[0], 0, center[1]]} scale={[scaleX, 1, 1]}>
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[radius, 40]} />
        <meshStandardMaterial color={dark ? '#1C4A38' : '#A9CFA9'} roughness={1}
          polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-4} />
      </mesh>
      <mesh position={[0, 0.19, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[radius - 0.16, radius, 48]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={dark ? 0.7 : 0.2} transparent opacity={0.9}
          polygonOffset polygonOffsetFactor={-3} polygonOffsetUnits={-6} />
      </mesh>
    </group>
  )
}

const TREES = [
  [-27, 16, 1.15], [-8, 27, 0.95], [9, 28, 1.25], [27, 17, 1], [-29, -2, 1.3],
  [29, -3, 1.15], [-26, -22, 1], [26, -23, 1.25], [0, -33, 1.1], [-19, 25, 0.85],
  [20, 25, 0.9], [-33, 7, 0.95], [33, 8, 1.05], [-6, 12, 0.8], [7, -11, 0.85],
  [-7, -18, 0.8], [24, -31, 0.95], [-24, -31, 0.9],
]
const LAMPS = [
  [-2.2, 15], [2.2, 10], [-8, 12.5], [8, 12.5], [-2.2, 4], [2.2, -7],
  [-8, -8], [8, -8], [-5, -20], [5, -20], [-13, 17], [13, 17],
]
const grassTime = { value: 0 }
const TREE_GREENS = ['#1E5B40', '#27734F', '#174A34', '#2E7D52', '#35875A']
const ROCK_TONES = ['#5F7263', '#4C5D52', '#6E7F68', '#3E4A42', '#7A8A72']

/* Layered trees (trunk + 3 foliage tiers, varied lean/scale/colour) and
 * lanterns, all instanced: ~10 draw calls instead of ~90. Positions are
 * unchanged, so zone layout, click targets and rover movement are untouched. */
/* Instanced GLB trees: one InstancedMesh per sub-mesh of pine-tree.glb
 * (2-3 draw calls for every tree), randomized scale/rotation per tree.
 * Falls back to the procedural forest while loading or on error. */
function GlbInstancedTrees({ draco, fallback, high = false }) {
  const { scene } = useGLTF('/models/pine-tree.glb', draco ? '/draco/' : false, true)
  const parts = useMemo(() => {
    scene.updateMatrixWorld(true)
    const list = []
    scene.traverse((object) => {
      if (object.isMesh) list.push({ geometry: object.geometry, material: object.material, matrix: object.matrixWorld.clone() })
    })
    return list
  }, [scene])
  const refs = useRef([])
  useLayoutEffect(() => {
    const treeM = new THREE.Matrix4(); const m = new THREE.Matrix4()
    const q = new THREE.Quaternion(); const e = new THREE.Euler()
    TREES.forEach(([x, z, sc], i) => {
      const s = sc * (0.88 + hash1(i * 7 + 3) * 0.34)
      e.set((hash1(i * 3 + 2) - 0.5) * 0.05, hash1(i * 3 + 1) * Math.PI * 2, (hash1(i * 5 + 4) - 0.5) * 0.05)
      q.setFromEuler(e)
      treeM.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s * (0.92 + hash1(i + 9) * 0.3), s))
      parts.forEach((part, pi) => {
        const mesh = refs.current[pi]
        if (!mesh) return
        m.multiplyMatrices(treeM, part.matrix)
        mesh.setMatrixAt(i, m)
        mesh.instanceMatrix.needsUpdate = true
      })
    })
  }, [parts])
  if (!parts.length) return fallback
  return (
    <group>
      {parts.map((part, pi) => (
        <instancedMesh key={pi} ref={(el) => { refs.current[pi] = el }}
          args={[part.geometry, part.material, TREES.length]}
          castShadow={high} receiveShadow frustumCulled={false} />
      ))}
    </group>
  )
}

/* Realistic procedural forest (Option B): pines = tapered bark trunk +
 * 6 drooping alphaTest needle-bough layers; broadleaf = curved TubeGeometry
 * trunk + angled branch tubes + FBM-displaced leaf-textured canopy blobs.
 * Moss ground, crossed grass cards with wind sway, mossy displaced rocks,
 * AO decals — everything instanced, a handful of draw calls. */
function Nature({ dark, quality }) {
  const high = quality === 'high'
  const pineProbe = useGlbProbe('pine-tree')
  const geo = useMemo(() => {
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.09, 0.7, 0.03),
      new THREE.Vector3(-0.05, 1.45, -0.04), new THREE.Vector3(0.12, 2.1, 0.05),
    ])
    const branchCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.45, 0.35, 0.05),
      new THREE.Vector3(0.95, 0.85, 0.1),
    ])
    const canopy = displaced(new THREE.IcosahedronGeometry(1.15, 2), 0.16, 1.15, 4)
    const rock = displaced(new THREE.IcosahedronGeometry(1, 2), 0.22, 1.5, 9)
    { // moss blending: upward faces green, sides wet stone (vertex colours)
      rock.computeVertexNormals()
      const pos = rock.attributes.position; const nor = rock.attributes.normal
      const colors = new Float32Array(pos.count * 3)
      const moss = new THREE.Color('#3F7A4C'); const stone = new THREE.Color('#8A968C')
      const c = new THREE.Color()
      for (let i = 0; i < pos.count; i += 1) {
        const up = clamp((nor.getY(i) - 0.25) / 0.6, 0, 1)
        c.copy(stone).lerp(moss, up * (0.55 + hash1(i) * 0.45))
        colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b
      }
      rock.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    }
    const bough = new THREE.ConeGeometry(1.45, 0.85, 12, 1, true)
    bough.translate(0, -0.18, 0) // drooping skirt
    return {
      pineTrunk: new THREE.CylinderGeometry(0.11, 0.3, 2.4, 9),
      bough,
      broadTrunk: new THREE.TubeGeometry(trunkCurve, 10, 0.17, 7),
      branch: new THREE.TubeGeometry(branchCurve, 7, 0.07, 6),
      canopy,
      rock,
      grassCard: crossedCardGeometry(),
      leafCard: new THREE.PlaneGeometry(1.7, 1.3),
      fernCard: crossedCardGeometry(1.05, 0.8),
      bush: displaced(new THREE.IcosahedronGeometry(0.72, 1), 0.2, 2.2, 14),
      aoDisc: new THREE.CircleGeometry(1, 20),
    }
  }, [])
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo])

  const forest = useMemo(() => {
    const pineTrunks = []; const boughLayers = [[], [], [], [], [], []]
    const broadTrunks = []; const branches = []; const canopies = []; const leafCards = []; const ao = []
    TREES.forEach(([x, z, s], i) => {
      const rot = hash1(i * 3 + 1) * Math.PI * 2
      const lean = (hash1(i * 3 + 2) - 0.5) * 0.07
      ao.push({ position: [x, 0.06, z], rotation: [-Math.PI / 2, 0, 0], scale: [2.1 * s, 2.1 * s, 1] })
      if (i % 3 === 1) { // broadleaf
        broadTrunks.push({ position: [x, 0, z], rotation: [0, rot, lean], scale: s })
        for (let b = 0; b < 4; b += 1) {
          branches.push({
            position: [x, (1.35 + b * 0.22) * s, z],
            rotation: [0, rot + b * 1.65 + hash1(i + b) * 0.5, 0],
            scale: s * (0.85 + hash1(i * 7 + b) * 0.4),
          })
        }
        // Layered alphaTest leaf-cluster cards around the canopy volume
        // so light reads through gaps instead of a solid blob.
        for (let c = 0; c < 16; c += 1) {
          const a = hash1(i * 23 + c * 7) * Math.PI * 2
          const rr = (0.55 + hash1(i * 29 + c) * 1.05) * s
          leafCards.push({
            position: [x + Math.cos(a) * rr, (2.55 + hash1(i * 31 + c) * 1.65) * s, z + Math.sin(a) * rr],
            rotation: [(hash1(i + c * 3) - 0.5) * 0.9, a + hash1(c) * 1.4, (hash1(i * 3 + c) - 0.5) * 0.7],
            scale: s * (0.85 + hash1(i * 37 + c) * 0.75),
            color: TREE_GREENS[(i + c) % TREE_GREENS.length],
          })
        }
        for (let c = 0; c < 3; c += 1) {
          canopies.push({
            position: [
              x + (hash1(i * 11 + c) - 0.5) * 1.5 * s,
              (2.75 + c * 0.55) * s,
              z + (hash1(i * 13 + c) - 0.5) * 1.5 * s,
            ],
            rotation: [hash1(i + c) * 3, rot + c, hash1(i * 3 + c) * 3],
            scale: [s * (0.86 - c * 0.14), s * (0.68 - c * 0.08), s * (0.86 - c * 0.14)],
            color: TREE_GREENS[(i + c) % TREE_GREENS.length],
          })
        }
      } else { // pine
        pineTrunks.push({ position: [x, 1.2 * s, z], rotation: [0, rot, lean], scale: s })
        for (let layer = 0; layer < 6; layer += 1) {
          const k = layer / 5
          boughLayers[layer].push({
            position: [x, (1.55 + layer * 0.52) * s, z],
            rotation: [0, rot + layer * 0.7, lean],
            scale: [s * (1.18 - k * 0.78), s * (1 - k * 0.25), s * (1.18 - k * 0.78)],
            color: TREE_GREENS[(i + layer) % TREE_GREENS.length],
          })
        }
      }
    })
    return { pineTrunks, boughLayers, broadTrunks, branches, canopies, leafCards, ao }
  }, [])

  const lampParts = useMemo(() => ({
    posts: LAMPS.map(([x, z]) => ({ position: [x, 1.3, z], scale: 1, color: DEEP })),
    cores: LAMPS.map(([x, z]) => ({ position: [x, 2.75, z], scale: 1, color: '#FFBA52' })),
    caps: LAMPS.map(([x, z]) => ({ position: [x, 3.04, z], scale: 1, color: EMERALD })),
  }), [])

  // Crossed grass-blade cards scattered over the island (off pads/paths),
  // wind sway in the vertex shader; count is quality-gated.
  const grass = useMemo(() => {
    const count = quality === 'high' ? 750 : quality === 'medium' ? 380 : 130
    const centers = Object.entries(ZONE_CENTERS)
    const list = []
    for (let i = 0; list.length < count && i < count * 4; i += 1) {
      const a = hash1(i * 3 + 61) * Math.PI * 2
      const r = 4 + Math.sqrt(hash1(i * 5 + 62)) * 30
      const x = Math.cos(a) * r; const z = Math.sin(a) * r
      if (centers.some(([, [cx, cz]]) => Math.hypot(x - cx, z - cz) < 7.2)) continue
      if (Math.abs(x) < 1.8 && z > -4 && z < 21) continue // main path
      list.push({
        position: [x, 0.02, z], rotation: [0, hash1(i * 7) * Math.PI, 0],
        scale: 0.7 + hash1(i * 11) * 0.9,
        color: TREE_GREENS[i % TREE_GREENS.length],
      })
    }
    return list
  }, [quality])
  const grassMaterial = useMemo(() => {
    const material = new THREE.MeshStandardMaterial({
      map: grassBladeTexture(), alphaTest: 0.32, side: THREE.DoubleSide, roughness: 1,
    })
    material.customProgramCacheKey = () => 'grass-sway-v1'
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = grassTime
      shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         #ifdef USE_INSTANCING
           float swayPhase = instanceMatrix[3][0] * 0.35 + instanceMatrix[3][2] * 0.28;
           transformed.x += sin(uTime * 1.7 + swayPhase) * uv.y * 0.09;
           transformed.z += cos(uTime * 1.3 + swayPhase) * uv.y * 0.05;
         #endif`,
      )
    }
    return material
  }, [])
  useEffect(() => () => grassMaterial.dispose(), [grassMaterial])
  useFrame(({ clock }) => { grassTime.value = clock.elapsedTime })

  const flowers = useMemo(() => {
    if (quality !== 'high') return []
    const list = []
    TREES.forEach(([x, z, s], i) => {
      for (let j = 0; j < 3; j += 1) {
        const a = hash1(i * 17 + j * 7) * Math.PI * 2
        const r = (1.5 + hash1(i * 19 + j * 11)) * s
        list.push({
          position: [x + Math.cos(a) * r, 0.32, z + Math.sin(a) * r],
          scale: 0.75 + hash1(i * 29 + j) * 0.7,
          color: [GOLD, CREAM, LIME][(i + j) % 3],
        })
      }
    })
    return list
  }, [quality])

  const rocks = useMemo(() => {
    const list = []
    const rimCount = quality === 'low' ? 20 : quality === 'medium' ? 30 : 40
    for (let i = 0; i < rimCount; i += 1) {
      const a = (i / rimCount) * Math.PI * 2 + hash1(i * 7 + 5) * 0.14
      const r = 33.6 + hash1(i * 11 + 6) * 1.9
      const sc = 0.35 + hash1(i * 13 + 7) * 0.85
      list.push({
        position: [Math.cos(a) * r, sc * 0.32, Math.sin(a) * r],
        rotation: [hash1(i + 90) * 3, hash1(i + 91) * 3, hash1(i + 92) * 3],
        scale: [sc, sc * (0.55 + hash1(i + 93) * 0.5), sc * (0.8 + hash1(i + 94) * 0.5)],
      })
    }
    if (quality !== 'low') {
      const centers = Object.values(ZONE_CENTERS)
      for (let i = 0; i < 26 && list.length < rimCount + 14; i += 1) {
        const a = hash1(i * 31 + 15) * Math.PI * 2
        const r = 23 + hash1(i * 37 + 16) * 8.5
        const x = Math.cos(a) * r; const z = Math.sin(a) * r
        if (centers.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 9.5)) continue
        const sc = 0.4 + hash1(i * 41 + 17) * 0.75
        list.push({
          position: [x, sc * 0.3, z],
          rotation: [hash1(i + 120) * 3, hash1(i + 121) * 3, 0],
          scale: [sc, sc * 0.62, sc * 0.9],
        })
      }
    }
    return list
  }, [quality])
  const rockAo = useMemo(() => rocks.map((rock) => ({
    position: [rock.position[0], 0.055, rock.position[2]],
    rotation: [-Math.PI / 2, 0, 0],
    scale: [rock.scale[0] * 1.7, rock.scale[0] * 1.7, 1],
  })), [rocks])

  // Bush + fern clusters filling gaps beside trees/rocks (instanced).
  const undergrowth = useMemo(() => {
    const bushCount = quality === 'high' ? 46 : quality === 'medium' ? 30 : 14
    const fernCount = quality === 'high' ? 70 : quality === 'medium' ? 42 : 18
    const centers = Object.values(ZONE_CENTERS)
    const scatter = (count, seed, minZone) => {
      const list = []
      for (let i = 0; list.length < count && i < count * 5; i += 1) {
        const tree = TREES[(i + seed) % TREES.length]
        const a = hash1(i * 41 + seed) * Math.PI * 2
        const r = (1.9 + hash1(i * 43 + seed) * 3.4) * tree[2]
        const x = tree[0] + Math.cos(a) * r; const z = tree[1] + Math.sin(a) * r
        if (Math.hypot(x, z) > 33.5) continue
        if (centers.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < minZone)) continue
        if (Math.abs(x) < 1.9 && z > -4 && z < 21) continue
        list.push({ x, z, i })
      }
      return list
    }
    const bushes = scatter(bushCount, 201, 7.6).map(({ x, z, i }) => ({
      position: [x, 0.34, z],
      rotation: [0, hash1(i * 47) * Math.PI * 2, 0],
      scale: [0.8 + hash1(i * 53) * 0.9, 0.55 + hash1(i * 59) * 0.5, 0.8 + hash1(i * 61) * 0.9],
      color: TREE_GREENS[i % TREE_GREENS.length],
    }))
    const ferns = scatter(fernCount, 307, 7.2).map(({ x, z, i }) => ({
      position: [x, 0.02, z],
      rotation: [0, hash1(i * 67) * Math.PI, 0],
      scale: 0.75 + hash1(i * 71) * 0.85,
      color: TREE_GREENS[(i + 2) % TREE_GREENS.length],
    }))
    return { bushes, ferns }
  }, [quality])

  const proceduralForest = (
    <>
      <InstancedMeshes items={forest.pineTrunks} castShadow={high}>
        <primitive object={geo.pineTrunk} attach="geometry" />
        <meshStandardMaterial map={barkTexture()} roughness={1} />
      </InstancedMeshes>
      {forest.boughLayers.map((layer, li) => (
        <InstancedMeshes key={`bough-${li}`} items={layer}>
          <primitive object={geo.bough} attach="geometry" />
          <meshStandardMaterial map={pineNeedleTexture()} alphaTest={0.35}
            side={THREE.DoubleSide} roughness={0.95} />
        </InstancedMeshes>
      ))}
      <InstancedMeshes items={forest.broadTrunks} castShadow={high}>
        <primitive object={geo.broadTrunk} attach="geometry" />
        <meshStandardMaterial map={barkTexture()} roughness={1} />
      </InstancedMeshes>
      <InstancedMeshes items={forest.branches} castShadow={high}>
        <primitive object={geo.branch} attach="geometry" />
        <meshStandardMaterial map={barkTexture()} roughness={1} />
      </InstancedMeshes>
      <InstancedMeshes items={forest.canopies} castShadow={high}>
        <primitive object={geo.canopy} attach="geometry" />
        <meshStandardMaterial map={leafTexture()} bumpMap={leafBumpTexture()}
          bumpScale={0.06} roughness={0.95} />
      </InstancedMeshes>
      <InstancedMeshes items={forest.leafCards}>
        <primitive object={geo.leafCard} attach="geometry" />
        <meshStandardMaterial map={leafClusterTexture()} alphaTest={0.35}
          side={THREE.DoubleSide} roughness={0.95} />
      </InstancedMeshes>
    </>
  )

  return (
    <group>
      {pineProbe ? (
        <GlbErrorBoundary fallback={proceduralForest}>
          <Suspense fallback={proceduralForest}>
            <GlbInstancedTrees draco={pineProbe.draco} fallback={proceduralForest} high={high} />
          </Suspense>
        </GlbErrorBoundary>
      ) : proceduralForest}
      <InstancedMeshes items={rocks} castShadow={high} receiveShadow={high}>
        <primitive object={geo.rock} attach="geometry" />
        <meshStandardMaterial vertexColors roughness={0.92} />
      </InstancedMeshes>
      {/* AO grounding decals under trees + rocks */}
      <InstancedMeshes items={[...forest.ao, ...rockAo]} renderOrder={1}>
        <primitive object={geo.aoDisc} attach="geometry" />
        <meshBasicMaterial map={aoTexture()} transparent depthWrite={false}
          polygonOffset polygonOffsetFactor={-4} polygonOffsetUnits={-8} />
      </InstancedMeshes>
      <instancedMesh args={[undefined, undefined, Math.max(grass.length, 1)]}
        ref={(mesh) => {
          if (!mesh || mesh.userData.filled === grass) return
          mesh.userData.filled = grass
          const m = new THREE.Matrix4(); const q = new THREE.Quaternion()
          const e = new THREE.Euler(); const c = new THREE.Color()
          grass.forEach((item, i) => {
            e.set(0, item.rotation[1], 0); q.setFromEuler(e)
            m.compose(new THREE.Vector3(...item.position), q,
              new THREE.Vector3(item.scale, item.scale, item.scale))
            mesh.setMatrixAt(i, m)
            mesh.setColorAt(i, c.set(item.color))
          })
          mesh.count = grass.length
          mesh.instanceMatrix.needsUpdate = true
          if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
        }}
        frustumCulled={false}>
        <primitive object={geo.grassCard} attach="geometry" />
        <primitive object={grassMaterial} attach="material" />
      </instancedMesh>
      <InstancedMeshes items={undergrowth.bushes} castShadow={high}>
        <primitive object={geo.bush} attach="geometry" />
        <meshStandardMaterial map={leafTexture()} bumpMap={leafBumpTexture()}
          bumpScale={0.05} roughness={0.95} />
      </InstancedMeshes>
      <InstancedMeshes items={undergrowth.ferns}>
        <primitive object={geo.fernCard} attach="geometry" />
        <meshStandardMaterial map={fernTexture()} alphaTest={0.32}
          side={THREE.DoubleSide} roughness={1} />
      </InstancedMeshes>
      <InstancedMeshes items={flowers}>
        <sphereGeometry args={[0.1, 8, 8]} />
        <meshStandardMaterial roughness={0.7} emissive="#FFFFFF" emissiveIntensity={dark ? 0.14 : 0.03} />
      </InstancedMeshes>

      {/* Lanterns: warm amber #FFBA52 against cool emerald shadow. */}
      <InstancedMeshes items={lampParts.posts}>
        <cylinderGeometry args={[0.06, 0.09, 2.6, 6]} />
        <meshStandardMaterial roughness={0.55} metalness={0.45} />
      </InstancedMeshes>
      <InstancedMeshes items={lampParts.cores}>
        <sphereGeometry args={[0.24, 14, 14]} />
        <meshBasicMaterial toneMapped={false} />
      </InstancedMeshes>
      <InstancedMeshes items={lampParts.caps}>
        <coneGeometry args={[0.44, 0.32, 8]} />
        <meshStandardMaterial roughness={0.65} metalness={0.25} />
      </InstancedMeshes>
      {quality !== 'low' && LAMPS.map(([x, z], i) => (
        <GlowSprite key={`lamp-glow-${i}`} position={[x, 2.75, z]}
          color="#FFBA52" scale={dark ? 2.5 : 1.7}
          opacity={dark ? 0.55 : 0.4} dark={dark} />
      ))}
      {high && (
        <pointLight position={[0, 3.4, 7]} intensity={dark ? 34 : 7} distance={19} decay={2} color="#FFBA52" />
      )}

      {/* Floating satellite islets */}
      {[[-46, 2.5, 14, 1], [47, 4, 6, 1.25], [-42, 5, -24, 0.9], [44, 1.5, -28, 1.1], [0, 7, -52, 1.35]].map(([x, y, z, s], i) => (
        <Float key={`islet-${i}`} speed={1.1} rotationIntensity={0.08} floatIntensity={0.7}>
          <group position={[x, y, z]} scale={s}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[3.4, 24]} />
              <meshStandardMaterial map={mossTexture()} roughness={1} />
            </mesh>
            <mesh position={[0, -2.4, 0]} rotation={[Math.PI, 0.4 * i, 0]}>
              <coneGeometry args={[3, 4.8, 14, 3]} />
              <meshStandardMaterial map={rockStrataTexture()} bumpMap={rockBumpTexture()}
                bumpScale={0.1} color="#7E937F" roughness={1} />
            </mesh>
            <mesh position={[0.6, 1.1, 0]}>
              <primitive object={geo.pineTrunk} attach="geometry" />
              <meshStandardMaterial map={barkTexture()} roughness={1} />
            </mesh>
            {[0, 1, 2, 3].map((layer) => (
              <mesh key={layer} position={[0.6, 1.9 + layer * 0.52, 0]}
                scale={[1.05 - layer * 0.22, 0.95, 1.05 - layer * 0.22]}>
                <primitive object={geo.bough} attach="geometry" />
                <meshStandardMaterial map={pineNeedleTexture()} alphaTest={0.35}
                  side={THREE.DoubleSide} color={TREE_GREENS[(i + layer) % TREE_GREENS.length]} roughness={0.95} />
              </mesh>
            ))}
            <mesh position={[-1.2, 0.45, 0.6]}>
              <sphereGeometry args={[0.3, 12, 12]} />
              <meshBasicMaterial color="#FFBA52" toneMapped={false} />
            </mesh>
            {quality !== 'low' && (
              <GlowSprite position={[-1.2, 0.45, 0.6]} color="#FFBA52" scale={2.2} opacity={0.5} dark={dark} />
            )}
          </group>
        </Float>
      ))}
    </group>
  )
}

/* Pulsing glow nodes at path junctions — one useFrame for all of them. */
const PATH_NODES = [
  [0, 19], [0, 9], [0, -2], [-8.5, 18.8], [13, 10],
  [-13, -13], [13, -12], [-10, -25], [10, -25], [0, -25],
]
function PathNodes({ dark, quality }) {
  const sprites = useRef([])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    sprites.current.forEach((sprite, i) => {
      if (!sprite) return
      const wave = Math.sin(t * 2.4 - i * 0.85) // pulse travels node to node
      const size = (dark ? 2.1 : 1.5) * (1 + wave * 0.22)
      sprite.scale.set(size, size, 1)
      sprite.material.opacity = (dark ? 0.5 : 0.16) * (0.78 + wave * 0.22)
    })
  })
  return (
    <group>
      {PATH_NODES.map(([x, z], i) => (
        <group key={`node-${i}`} position={[x, 0.34, z]}>
          <mesh>
            <sphereGeometry args={[0.17, 12, 12]} />
            <meshStandardMaterial color={i % 2 ? GOLD : LIME} emissive={i % 2 ? GOLD : LIME}
              emissiveIntensity={dark ? 1.45 : 0.65} roughness={0.35} />
          </mesh>
          {quality !== 'low' && (
            <sprite ref={(el) => { sprites.current[i] = el }} scale={[2.1, 2.1, 1]} raycast={() => null} renderOrder={4}>
              <spriteMaterial map={glowTexture()} color={i % 2 ? GOLD : LIME} transparent
                opacity={dark ? 0.5 : 0.16} blending={THREE.AdditiveBlending}
                depthWrite={false} toneMapped={false} />
            </sprite>
          )}
        </group>
      ))}
    </group>
  )
}

/* Animated waterfalls off the island rim + drifting mist. GLSL foam
 * shader (scrolling fbm streaks, faded edges) shared by every fall —
 * two materials (body + additive core), one useFrame drives shader
 * time, foam rings and mist drift. Low quality keeps 2 falls, no mist. */
const WATERFALL_ANGLES = [-0.92, 1.12, -2.35]
function Waterfalls({ dark, quality }) {
  const foam = useRef([])
  const mistSprites = useRef([])
  const rising = useRef([])
  const materials = useMemo(() => ({
    body: makeWaterfallMaterial({ opacity: 0.85, additive: false }),
    core: makeWaterfallMaterial({ opacity: 0.55, additive: true }),
  }), [])
  useEffect(() => () => { materials.body.dispose(); materials.core.dispose() }, [materials])
  useEffect(() => {
    materials.body.uniforms.uOpacity.value = dark ? 0.8 : 0.92
    materials.core.uniforms.uOpacity.value = dark ? 0.5 : 0.62
  }, [materials, dark])

  const falls = quality === 'low' ? WATERFALL_ANGLES.slice(0, 2) : WATERFALL_ANGLES
  const mist = useMemo(() => {
    const count = quality === 'high' ? 11 : quality === 'medium' ? 6 : 0
    return Array.from({ length: count }, (_, i) => {
      const atFall = i < WATERFALL_ANGLES.length
      const a = atFall ? WATERFALL_ANGLES[i] : hash1(i * 13 + 21) * Math.PI * 2
      const r = atFall ? 37.5 : 30 + hash1(i * 17 + 22) * 9
      return {
        base: [Math.sin(a) * r, atFall ? -7.4 : 0.7 + hash1(i * 19 + 23) * 1.8, Math.cos(a) * r],
        scale: atFall ? 8.5 : 10 + hash1(i * 23 + 24) * 6,
        phase: hash1(i * 29 + 25) * Math.PI * 2,
        speed: 0.14 + hash1(i * 31 + 26) * 0.16,
      }
    })
  }, [quality])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    materials.body.uniforms.uTime.value = t
    materials.core.uniforms.uTime.value = t * 1.18 + 4.7
    foam.current.forEach((ring, i) => {
      if (!ring) return
      const wave = 0.5 + Math.sin(t * 1.7 + i * 2.1) * 0.5
      const size = 1 + wave * 0.3
      ring.scale.set(size, size, 1)
      ring.material.opacity = 0.16 + wave * 0.22
    })
    rising.current.forEach((sprite, i) => {
      if (!sprite) return
      const a = falls[i % falls.length]
      const cycle = (t * 0.09 + i * 0.37) % 1 // slow rise from the foam
      sprite.position.set(
        Math.sin(a) * 36.4 + Math.sin(t * 0.4 + i) * 0.7,
        -8.4 + cycle * 6.5,
        Math.cos(a) * 36.4 + Math.cos(t * 0.33 + i) * 0.7,
      )
      const size = 2.2 + cycle * 4.6
      sprite.scale.set(size, size * 0.55, 1)
      sprite.material.opacity = (dark ? 0.16 : 0.2) * Math.sin(cycle * Math.PI)
    })
    mistSprites.current.forEach((sprite, i) => {
      const item = mist[i]
      if (!sprite || !item) return
      sprite.position.x = item.base[0] + Math.sin(t * item.speed + item.phase) * 1.6
      sprite.position.z = item.base[2] + Math.cos(t * item.speed * 0.8 + item.phase) * 1.2
      sprite.material.opacity = (dark ? 0.1 : 0.15) * (0.75 + Math.sin(t * 0.35 + item.phase) * 0.25)
    })
  })

  return (
    <group>
      {falls.map((a, i) => (
        <group key={`fall-${i}`} position={[Math.sin(a) * 35.1, 0, Math.cos(a) * 35.1]} rotation={[0, a, 0]}>
          <mesh position={[0, -4.75, 0]} material={materials.body} renderOrder={2}>
            <planeGeometry args={[2.5, 9.6]} />
          </mesh>
          <mesh position={[0, -4.75, 0.22]} material={materials.core} renderOrder={2}>
            <planeGeometry args={[1.25, 9.6]} />
          </mesh>
          {/* Foam lip where the water leaves the rim */}
          <mesh position={[0, 0.06, 0.1]} scale={[1.35, 0.28, 0.75]}>
            <sphereGeometry args={[1, 14, 10]} />
            <meshStandardMaterial color="#DFF5E4" emissive="#BFE8CF"
              emissiveIntensity={dark ? 0.35 : 0.08} roughness={0.6} transparent opacity={0.92} />
          </mesh>
          <mesh ref={(el) => { foam.current[i] = el }} renderOrder={2}
            position={[0, -8.82, 1.3]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[1.25, 2.45, 32]} />
            <meshBasicMaterial color="#DFF5E4" transparent opacity={0.3}
              depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {quality !== 'low' && falls.flatMap((a, fi) => [0, 1].map((k) => (
        <sprite key={`rising-${fi}-${k}`} ref={(el) => { rising.current[fi * 2 + k] = el }}
          renderOrder={3} raycast={() => null}>
          <spriteMaterial map={glowTexture()} color={dark ? '#A8E6D2' : '#FFFFFF'}
            transparent opacity={0.12} depthWrite={false} toneMapped={false} />
        </sprite>
      )))}
      {mist.map((item, i) => (
        <sprite key={`mist-${i}`} ref={(el) => { mistSprites.current[i] = el }} renderOrder={3}
          position={item.base} scale={[item.scale, item.scale * 0.42, 1]} raycast={() => null}>
          <spriteMaterial map={glowTexture()} color={dark ? '#8FD8C8' : '#FFFFFF'}
            transparent opacity={dark ? 0.1 : 0.15} depthWrite={false} toneMapped={false} />
        </sprite>
      ))}
    </group>
  )
}

/* Sculpted island geometry: vertex-noise displacement + grayscale vertex
 * colours (multiplied by the day/night material tint). The playable top
 * stays flat at y=0 — only the rim ring, soil band and rocky underside are
 * displaced, so pads, paths and rover movement are exactly as before. */
function sculpt(geometry, { amp = 0, freq = 8, seed = 1, shade }) {
  const pos = geometry.attributes.position
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const angle = Math.atan2(z, x)
    const r = Math.hypot(x, z)
    const noise = Math.sin(angle * freq + seed) * 0.55
      + Math.sin(angle * freq * 2.7 + seed * 2.3 + y * 0.6) * 0.3
      + (hash1(i + seed * 101) - 0.5) * 0.55
    if (amp && r > 0.05) {
      const nr = r * (1 + noise * amp)
      pos.setX(i, Math.cos(angle) * nr)
      pos.setZ(i, Math.sin(angle) * nr)
    }
    const v = shade(x, y, z, r, noise)
    colors[i * 3] = v
    colors[i * 3 + 1] = v
    colors[i * 3 + 2] = v
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  pos.needsUpdate = true
  geometry.computeVertexNormals()
  return geometry
}


/* Glowing emerald stream: pond under the north bridge, channel running
 * to the north-west waterfall lip so the fall has a visible source.
 * Scrolling-stripe shader, one draw call per strip. */
function Stream({ dark }) {
  const material = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uDark: { value: dark ? 1 : 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec2 vUv; uniform float uTime; uniform float uDark;
      void main(){
        float flow = sin((vUv.x * 14.0) - uTime * 2.6 + sin(vUv.y * 6.0) * 1.4) * 0.5 + 0.5;
        // Scrolling ripples, lower frequency + derivative fade so they
        // dissolve instead of shimmering when minified by zoom/pan.
        float ripple = sin(vUv.x * 28.0 - uTime * 3.4 + sin(vUv.y * 18.0 + uTime * 1.2) * 2.2);
        float aa = clamp(1.0 - fwidth(vUv.x * 28.0) * 1.5, 0.15, 1.0);
        ripple = smoothstep(0.72, 1.0, ripple) * 0.3 * aa;
        float edge = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.78, vUv.y);
        vec3 deep = mix(vec3(0.36,0.72,0.58), vec3(0.03,0.30,0.22), uDark);
        vec3 lite = mix(vec3(0.85,1.0,0.92), vec3(0.45,0.95,0.72), uDark);
        vec3 col = mix(deep, lite, flow * 0.55 + ripple);
        gl_FragColor = vec4(min(col * (0.85 + flow * 0.4), vec3(1.2)), edge * 0.88);
      }`,
  }), [])
  useEffect(() => { material.uniforms.uDark.value = dark ? 1 : 0 }, [material, dark])
  useEffect(() => () => material.dispose(), [material])
  useFrame(({ clock }) => { material.uniforms.uTime.value = clock.elapsedTime })
  // Channel from pond (-6,-25) to the -2.35rad fall lip (-24.6,-24.7).
  const channelAngle = Math.atan2(-24.7 - -25, -24.6 - -6)
  // Dark pebble banks edging pond + channel (one instanced draw call).
  const pebbles = useMemo(() => {
    const list = []
    const push = (x, z, i) => list.push({
      position: [x, 0.1, z],
      rotation: [hash1(i + 401) * 3, hash1(i + 402) * 3, 0],
      scale: [0.16 + hash1(i + 403) * 0.22, 0.1 + hash1(i + 404) * 0.1, 0.16 + hash1(i + 405) * 0.2],
      color: ['#33413A', '#46544A', '#2A3830', '#55645A'][i % 4],
    })
    for (let i = 0; i < 44; i += 1) { // pond rim
      const a = (i / 44) * Math.PI * 2 + hash1(i * 3 + 411) * 0.12
      push(Math.cos(a) * (4.75 + hash1(i + 412) * 0.5), -25 + Math.sin(a) * (2.05 + hash1(i + 413) * 0.4), i)
    }
    for (let i = 0; i < 40; i += 1) { // channel edges
      const k = i / 39
      const x = -6 + (-24.6 + 6) * k; const z = -25 + (-24.7 + 25) * k
      const side = i % 2 ? 1 : -1
      push(x + (hash1(i + 421) - 0.5) * 0.5, z + side * (1.25 + hash1(i + 422) * 0.45), 100 + i)
    }
    for (let i = 0; i < 30; i += 1) { // straight pond strip edges
      const x = -9 + (i / 29) * 18
      push(x, -25 + (i % 2 ? 1.72 : -1.72) + (hash1(i + 431) - 0.5) * 0.3, 200 + i)
    }
    return list
  }, [])
  return (
    <group>
      <mesh position={[0, 0.08, -25]} rotation={[-Math.PI / 2, 0, 0]}
        material={material} renderOrder={2}>
        <planeGeometry args={[19, 3.1]} />
      </mesh>
      <mesh position={[-15.3, 0.095, -24.85]} rotation={[-Math.PI / 2, 0, -channelAngle]}
        material={material} renderOrder={2}>
        <planeGeometry args={[19, 2.2]} />
      </mesh>
      <mesh position={[0, 0.055, -25]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        <circleGeometry args={[4.6, 28]} />
        <meshStandardMaterial color={dark ? '#0E4A38' : '#7FC8A8'} roughness={0.25}
          metalness={0.1} emissive={dark ? '#0A3D2C' : '#000000'} emissiveIntensity={0.7}
          transparent opacity={0.92}
          polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-4} />
      </mesh>
      <InstancedMeshes items={pebbles}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshStandardMaterial roughness={0.55} />
      </InstancedMeshes>
    </group>
  )
}

function Island({ dark, quality }) {
  const paths = [
    [[0, 19], [0, -2]], [[0, 9], [-8.5, 18.8]], [[0, 9], [13, 10]],
    [[0, -2], [-13, -13]], [[0, -2], [13, -12]], [[-13, -15], [-10, -23]],
    [[13, -14], [10, -23]], [[-10, -25], [10, -25]],
  ]
  const geo = useMemo(() => {
    // Grass disc: radial shade only (centre lighter, edge deeper).
    const top = sculpt(new THREE.CircleGeometry(ISLAND_R, 72), {
      shade: (x, y) => 1.04 - (Math.hypot(x, y) / ISLAND_R) * 0.22,
    })
    // Rim ring: gentle bumps at the very edge, flat where it meets the top.
    const rim = new THREE.RingGeometry(32.6, 36.2, 96, 3)
    {
      const pos = rim.attributes.position
      const colors = new Float32Array(pos.count * 3)
      for (let i = 0; i < pos.count; i += 1) {
        const x = pos.getX(i)
        const y = pos.getY(i)
        const r = Math.hypot(x, y)
        const edge = clamp((r - 32.6) / 3.6, 0, 1)
        const bump = (Math.sin(Math.atan2(y, x) * 14 + 2) * 0.6
          + Math.sin(Math.atan2(y, x) * 31) * 0.4) * 0.17 * edge
        pos.setZ(i, bump) // local +z becomes world +y after the flat rotation
        const v = 0.92 - edge * 0.24 + bump * 0.5
        colors[i * 3] = v; colors[i * 3 + 1] = v; colors[i * 3 + 2] = v
      }
      rim.setAttribute('color', new THREE.BufferAttribute(colors, 3))
      pos.needsUpdate = true
      rim.computeVertexNormals()
    }
    const soil = sculpt(new THREE.CylinderGeometry(ISLAND_R, 29, 2.5, 72, 3, true), {
      amp: 0.016, freq: 9, seed: 3,
      shade: (x, y, z, r, noise) => 0.78 + ((y + 1.25) / 2.5) * 0.3 + noise * 0.08,
    })
    const underside = sculpt(new THREE.ConeGeometry(29, 14, 72, 7, true), {
      amp: 0.055, freq: 7, seed: 8,
      shade: (x, y, z, r, noise) => {
        const strata = Math.sin(y * 1.9 + noise * 1.4) * 0.09
        return clamp(0.52 + ((y + 7) / 14) * 0.5 + strata + noise * 0.07, 0.34, 1.05)
      },
    })
    return { top, rim, soil, underside }
  }, [])
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo])

  return (
    <group>
      {/* Void / sea disc far below */}
      <mesh position={[0, -9, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[115, 48]} />
        <meshStandardMaterial color={dark ? '#0A3325' : '#9CC8AC'} roughness={0.32}
          metalness={0.12} emissive={dark ? '#06231B' : '#000000'} emissiveIntensity={0.55} />
      </mesh>
      {/* Floating island body: grass top, sculpted rim, soil, rocky
          underside. island-base.glb replaces exactly these four meshes;
          sea disc, gold rim, paths, pads, nature and waterfalls stay. */}
      <GlbSlot name="island-base">
        <mesh geometry={geo.top} position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <meshStandardMaterial map={mossTexture()} bumpMap={mossBumpTexture()} bumpScale={0.05}
            color={dark ? '#7FA88C' : '#C4E4C0'} roughness={1} vertexColors />
        </mesh>
        <mesh geometry={geo.rim} position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <meshStandardMaterial map={mossTexture()} color={dark ? '#6E9A7C' : '#B4D8B0'}
            roughness={1} vertexColors
            polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-2} />
        </mesh>
        <mesh geometry={geo.soil} position={[0, -1.25, 0]}>
          <meshStandardMaterial map={rockStrataTexture()} bumpMap={rockBumpTexture()}
            bumpScale={0.12} roughnessMap={rockRoughTexture()}
            color={dark ? '#8FA38C' : '#B9C8B0'} roughness={1} vertexColors />
        </mesh>
        <mesh geometry={geo.underside} position={[0, -9.5, 0]} rotation={[Math.PI, 0, 0]}>
          <meshStandardMaterial map={rockStrataTexture()} bumpMap={rockBumpTexture()}
            bumpScale={0.12} roughnessMap={rockRoughTexture()}
            color={dark ? '#7E937F' : '#A9BCA2'} roughness={1} vertexColors />
        </mesh>
      </GlbSlot>
      <mesh position={[0, 0.08, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[ISLAND_R - 0.1, 0.16, 8, 72]} />
        <meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={dark ? 0.55 : 0.15} roughness={0.4} metalness={0.5} />
      </mesh>
      {/* North bridge over the stream: arched plank deck, carved stone
          arch railing (posts + segmented top rail following the arc)
          and warm lanterns at the ends and crown. */}
      {Array.from({ length: 9 }, (_, i) => {
        const x = -8 + i * 2
        const arcY = 0.2 + Math.sin((i / 8) * Math.PI) * 0.42
        return (
          <mesh key={`plank-${i}`} position={[x, arcY, -25]}
            rotation={[0, 0, Math.cos((i / 8) * Math.PI) * 0.1]} receiveShadow>
            <boxGeometry args={[1.72, 0.14, 2.6]} />
            <meshStandardMaterial map={barkTexture()}
              color={i % 2 ? '#A98A5F' : '#B99A6E'} roughness={0.92} />
          </mesh>
        )
      })}
      {[-1.42, 1.42].map((dz) => (
        <group key={`rail-${dz}`}>
          {Array.from({ length: 9 }, (_, i) => {
            const x = -8 + i * 2
            const arcY = 0.2 + Math.sin((i / 8) * Math.PI) * 0.42
            return (
              <group key={`post-${i}`}>
                <mesh position={[x, arcY + 0.42, -25 + dz]} castShadow>
                  <cylinderGeometry args={[0.09, 0.12, 0.85, 8]} />
                  <StoneMat color={dark ? '#5E7A66' : '#8FAE94'} />
                </mesh>
                <mesh position={[x, arcY + 0.9, -25 + dz]}>
                  <sphereGeometry args={[0.13, 10, 10]} />
                  <GoldMat />
                </mesh>
                {i < 8 && (
                  <mesh position={[x + 1, arcY + 0.82 + Math.sin(((i + 0.5) / 8) * Math.PI) * 0.1, -25 + dz]}
                    rotation={[0, 0, Math.cos(((i + 0.5) / 8) * Math.PI) * 0.16]} castShadow>
                    <boxGeometry args={[2.08, 0.13, 0.2]} />
                    <StoneMat color={dark ? '#6E8A74' : '#9DBE9E'} />
                  </mesh>
                )}
                {/* small arch spandrel between posts */}
                {i < 8 && (
                  <mesh position={[x + 1, arcY + 0.34, -25 + dz]} rotation={[0, 0, Math.PI]}>
                    <torusGeometry args={[0.92, 0.07, 6, 14, Math.PI]} />
                    <StoneMat color={dark ? '#546E5C' : '#86A58A'} />
                  </mesh>
                )}
              </group>
            )
          })}
        </group>
      ))}
      {[-8.6, 0, 8.6].map((x, i) => (
        <group key={`bridge-lamp-${i}`} position={[x, x === 0 ? 1.55 : 0.95, -25]}>
          <mesh>
            <sphereGeometry args={[0.2, 12, 12]} />
            <meshBasicMaterial color="#FFBA52" toneMapped={false} />
          </mesh>
          <mesh position={[0, 0.26, 0]}>
            <coneGeometry args={[0.36, 0.26, 8]} />
            <GoldMat />
          </mesh>
          {quality !== 'low' && (
            <GlowSprite position={[0, 0, 0.3]} color="#FFBA52" scale={2}
              opacity={dark ? 0.5 : 0.3} dark={dark} />
          )}
        </group>
      ))}
      {/* Wet dark rock where each waterfall leaves the rim */}
      {WATERFALL_ANGLES.map((a, i) => (
        <group key={`wet-${i}`}
          position={[Math.sin(a) * 34.6, 0, Math.cos(a) * 34.6]} rotation={[0, a, 0]}>
          <mesh position={[0, 0.045, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
            <circleGeometry args={[2.5, 22]} />
            <meshStandardMaterial color="#1E332B" roughness={0.35} metalness={0.05}
              transparent opacity={0.62}
              polygonOffset polygonOffsetFactor={-3} polygonOffsetUnits={-6} />
          </mesh>
          <mesh position={[0, -1.35, 1.15]}>
            <planeGeometry args={[3.1, 2.7]} />
            <meshStandardMaterial color="#16281F" roughness={0.35} metalness={0.05}
              transparent opacity={0.55} depthWrite={false} />
          </mesh>
        </group>
      ))}
      {paths.map(([from, to], i) => <PathStrip key={`path-${i}`} from={from} to={to} dark={dark} lift={i * 0.002} />)}
      <PathNodes dark={dark} quality={quality} />
      <ZonePad center={ZONE_CENTERS.home} radius={8} dark={dark} />
      <ZonePad center={ZONE_CENTERS.projects} radius={10} scaleX={1.08} dark={dark} />
      <ZonePad center={ZONE_CENTERS.services} radius={9.5} scaleX={1.08} dark={dark} accent={GOLD} />
      <ZonePad center={ZONE_CENTERS.skills} radius={7.2} dark={dark} />
      <ZonePad center={ZONE_CENTERS.journey} radius={9.5} scaleX={1.15} dark={dark} accent={GOLD} />
      <ZonePad center={ZONE_CENTERS.team} radius={9} scaleX={1.1} dark={dark} />
      <ZonePad center={ZONE_CENTERS.blog} radius={6.2} dark={dark} accent={GOLD} />
      <ZonePad center={ZONE_CENTERS.contact} radius={6.2} dark={dark} />
      <Stream dark={dark} />
      <Nature dark={dark} quality={quality} />
      <Waterfalls dark={dark} quality={quality} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Home spawn gate + hologram portrait                                 */
/* ------------------------------------------------------------------ */

function usePortraitTexture() {
  const fallback = useMemo(() => {
    const made = makeCanvas(512, 640)
    const { ctx } = made
    const grad = ctx.createLinearGradient(0, 0, 512, 640)
    grad.addColorStop(0, EMERALD)
    grad.addColorStop(1, DEEP)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 512, 640)
    ctx.strokeStyle = LIME
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.arc(256, 270, 150, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = CREAM
    ctx.font = `800 150px ${FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('BW', 256, 278)
    ctx.fillStyle = LIME
    ctx.font = `700 40px ${FONT}`
    ctx.fillText('Belal Hossain', 256, 500)
    made.texture.needsUpdate = true
    return made.texture
  }, [])
  const [texture, setTexture] = useState(fallback)
  useEffect(() => {
    let alive = true
    let loaded = null
    new THREE.TextureLoader().load(
      '/profile.jpg',
      (tex) => {
        if (!alive) { tex.dispose(); return }
        tex.colorSpace = THREE.SRGBColorSpace
        tex.anisotropy = Math.min(4, maxAnisotropy)
        loaded = tex
        setTexture(tex)
      },
      undefined,
      () => { /* keep the canvas fallback portrait */ },
    )
    return () => { alive = false; if (loaded) loaded.dispose() }
  }, [])
  useEffect(() => () => fallback.dispose(), [fallback])
  return texture
}

function HomeGate({ lang, dark, quality }) {
  const portrait = usePortraitTexture()
  const gem = useRef(null)
  useFrame((_, dt) => { if (gem.current) gem.current.rotation.y += dt * 0.7 })
  return (
    <group position={[0, 0, 20]}>
      {/* BW monolith arch — arch-gate.glb replaces pillars + beam only;
          the sign label, gem, portrait and cubes stay procedural. */}
      <GlbSlot name="arch-gate">
      {[-3.4, 3.4].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <RoundedBox args={[1.3, 7.4, 1.3]} radius={0.12} position={[0, 3.7, 0]} castShadow>
            <StoneMat color="#4E7A5E" />
          </RoundedBox>
          {/* capital cornice */}
          <mesh position={[0, 7.18, 0]} castShadow>
            <boxGeometry args={[1.72, 0.34, 1.72]} />
            <GoldMat />
          </mesh>
          <mesh position={[0, 0.82, 0]}>
            <boxGeometry args={[1.62, 0.26, 1.62]} />
            <StoneMat color="#3E6350" />
          </mesh>
          <mesh position={[0, 3.7, 0.68]}>
            <boxGeometry args={[0.16, 6.4, 0.06]} />
            <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={dark ? 1.35 : 0.5} />
          </mesh>
          <mesh position={[0, 0.35, 0]}>
            <cylinderGeometry args={[1.15, 1.35, 0.7, 10]} />
            <GoldMat />
          </mesh>
        </group>
      ))}
      <RoundedBox args={[8.4, 1.5, 1.4]} radius={0.14} position={[0, 7.9, 0]} castShadow>
        <StoneMat color="#4E7A5E" />
      </RoundedBox>
      {/* beam cornice trim, top and bottom */}
      <mesh position={[0, 8.78, 0]} castShadow>
        <boxGeometry args={[8.85, 0.3, 1.75]} />
        <GoldMat />
      </mesh>
      <mesh position={[0, 7.06, 0]}>
        <boxGeometry args={[8.7, 0.2, 1.65]} />
        <StoneMat color="#3E6350" />
      </mesh>
      </GlbSlot>
      <LabelPlane
        title="BelalWebCreation"
        sub={lang === 'bn' ? 'আপনার আইডিয়ার ডিজিটাল ঠিকানা' : 'Your Vision, Our Expertise.'}
        width={7.6} height={1.35} position={[0, 7.9, 0.74]}
      />
      <Float speed={1.6} rotationIntensity={0.15} floatIntensity={0.9}>
        <mesh ref={gem} position={[0, 4.6, 0]}>
          <octahedronGeometry args={[0.95, 0]} />
          <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={dark ? 0.9 : 0.35} wireframe />
        </mesh>
      </Float>
      {/* Hologram portrait */}
      <Float speed={1.2} rotationIntensity={0.05} floatIntensity={0.55}>
        <group position={[-6.4, 3.1, 1.6]} rotation={[0, 0.42, 0]}>
          <mesh position={[0, 0, -0.07]}>
            <planeGeometry args={[2.75, 3.45]} />
            <GlassMat quality={quality} color={GOLD} emissive={GOLD}
              emissiveIntensity={dark ? 0.45 : 0.12} />
          </mesh>
          <mesh renderOrder={5}>
            <planeGeometry args={[2.55, 3.25]} />
            <meshBasicMaterial map={portrait} toneMapped={false} transparent opacity={0.97} depthWrite={false} />
          </mesh>
          <mesh position={[0, 0, 0.06]} renderOrder={6}>
            <planeGeometry args={[2.55, 3.25]} />
            <meshBasicMaterial color={LIME} transparent opacity={dark ? 0.09 : 0.04} depthWrite={false} />
          </mesh>
        </group>
      </Float>
      <mesh position={[-6.4, 0.22, 1.6]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.35, 1.6, 36]} />
        <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={dark ? 1.4 : 0.4} transparent opacity={0.9} />
      </mesh>
      {/* Floating cubes */}
      {[[6.2, 4.4, 1.2, 0.55, GOLD], [7.1, 2.6, 2.4, 0.38, LIME], [-7.6, 5.6, -0.6, 0.42, LIME]].map(([x, y, z, s, c], i) => (
        <Float key={`cube-${i}`} speed={1.4 + i * 0.3} rotationIntensity={0.7} floatIntensity={1.1}>
          <mesh position={[x, y, z]} castShadow>
            <boxGeometry args={[s, s, s]} />
            <meshStandardMaterial color={c} emissive={c} emissiveIntensity={dark ? 0.55 : 0.15} roughness={0.35} metalness={0.4} />
          </mesh>
        </Float>
      ))}
      {quality !== 'low' && <GlowSprite position={[0, 4.6, 0.4]} color={LIME} scale={4.6} opacity={0.5} dark={dark} pulse={1.3} />}
      {quality !== 'low' && (
        <pointLight position={[0, 5, 4]} intensity={dark ? 55 : 12} distance={24} decay={2} color={LIME} />
      )}
      <WarmBounce position={[0, 0, 1.2]} dark={dark} quality={quality} scale={7} />
      <ZoneSign zone="home" lang={lang} position={[5.6, 0, 5.2]} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Projects plaza: monitor arc                                         */
/* ------------------------------------------------------------------ */

function projectItems(projects, demos) {
  const liveDemos = (demos || []).filter((d) => d?.liveUrl || d?.live)
    .map((d) => ({ ...d, kind: 'demo' }))
  const works = (projects || []).map((p) => ({ ...p, kind: 'project' }))
  const reserve = Math.min(4, liveDemos.length)
  const picked = [...works.slice(0, 12 - reserve), ...liveDemos.slice(0, reserve)]
  if (picked.length < 12) picked.push(...works.slice(12 - reserve, 12 - reserve + (12 - picked.length)))
  return picked.slice(0, 12)
}

// Curved tiered amphitheater: rows are arcs around a focal point south
// of the plaza so every monitor faces the viewing side, back rows sit
// on raised terraces, and the middle row is half-column staggered
// (brick pattern) behind the front-row gaps — no monitor hides another.
// Row 0: y=0, R=9.2, 5.0 arc spacing, console tilt. Row 1: terrace
// y=2, R=12, staggered. Row 2: gallery y=4, R=14.6. Rows beyond 12
// items keep rising (y +2, R +2.6 per row) instead of breaking.
const PLAZA_FOCAL = [-15, 22.8]
const PLAZA_ROWS = [
  { y: 0, radius: 9.2, tilt: -0.1, angles: [-0.815, -0.272, 0.272, 0.815] },
  // Terrace radii leave a clean 0.2 gap between tiers (13.4 -> 13.6):
  // the old radius +/-1.6 tiers overlapped by 0.6 and z-fought.
  { y: 2, radius: 12, tilt: -0.04, terrace: [10.4, 13.4], angles: [-0.625, -0.208, 0.208, 0.625] },
  { y: 4, radius: 14.6, tilt: 0.05, terrace: [13.6, 16.8], angles: [-0.514, -0.171, 0.171, 0.514] },
]
function plazaRow(row) {
  if (PLAZA_ROWS[row]) return PLAZA_ROWS[row]
  const extra = row - 2
  const radius = 14.6 + extra * 3.4
  const step = 5 / radius
  return {
    y: 4 + extra * 2, radius, tilt: 0.05,
    terrace: [13.6 + extra * 3.4, 16.8 + extra * 3.4],
    angles: [-1.5, -0.5, 0.5, 1.5].map((k) => k * step),
  }
}
function monitorLayout(count) {
  const cols = 4
  return Array.from({ length: count }, (_, i) => {
    const col = i % cols
    const row = Math.floor(i / cols)
    const spec = plazaRow(row)
    const angle = spec.angles[col]
    return {
      position: [
        PLAZA_FOCAL[0] + Math.sin(angle) * spec.radius,
        spec.y,
        PLAZA_FOCAL[1] - Math.cos(angle) * spec.radius,
      ],
      rotationY: -angle,
      tilt: spec.tilt,
      row,
    }
  })
}

// Annular-sector prism (curved terrace step) around PLAZA_FOCAL:
// angle 0 points north (-z), positive angles swing west/east by sin.
function terraceGeometry(rInner, rOuter, height, a0, a1, segments = 28) {
  const pt = (r, a, y) => [PLAZA_FOCAL[0] + Math.sin(a) * r, y, PLAZA_FOCAL[1] - Math.cos(a) * r]
  const tris = []
  const uvs = []
  // Per-face UVs: top face maps (x, z); vertical walls map
  // (arcLength, y). The old (x, z)-only UV gave risers dy=0 — zero-area
  // stretched triangles whose degenerate bump derivatives shimmered.
  const quad = (p1, p2, p3, p4, u1, u2, u3, u4) => {
    tris.push(...p1, ...p2, ...p3, ...p1, ...p3, ...p4)
    uvs.push(...u1, ...u2, ...u3, ...u1, ...u3, ...u4)
  }
  const topUv = (p) => [p[0] * 0.22, p[2] * 0.22]
  const wallUv = (r, a, y) => [a * r * 0.22, y * 0.22]
  for (let i = 0; i < segments; i += 1) {
    const a = a0 + ((a1 - a0) * i) / segments
    const b = a0 + ((a1 - a0) * (i + 1)) / segments
    const t1 = pt(rInner, a, height); const t2 = pt(rInner, b, height)
    const t3 = pt(rOuter, b, height); const t4 = pt(rOuter, a, height)
    quad(t1, t2, t3, t4, topUv(t1), topUv(t2), topUv(t3), topUv(t4)) // top
    quad(pt(rInner, b, 0), pt(rInner, b, height), pt(rInner, a, height), pt(rInner, a, 0),
      wallUv(rInner, b, 0), wallUv(rInner, b, height), wallUv(rInner, a, height), wallUv(rInner, a, 0)) // front riser
    quad(pt(rOuter, a, 0), pt(rOuter, a, height), pt(rOuter, b, height), pt(rOuter, b, 0),
      wallUv(rOuter, a, 0), wallUv(rOuter, a, height), wallUv(rOuter, b, height), wallUv(rOuter, b, 0)) // back
  }
  // Side walls: u runs radially (r), v is height.
  quad(pt(rInner, a0, 0), pt(rInner, a0, height), pt(rOuter, a0, height), pt(rOuter, a0, 0),
    [rInner * 0.22, 0], [rInner * 0.22, height * 0.22], [rOuter * 0.22, height * 0.22], [rOuter * 0.22, 0])
  quad(pt(rOuter, a1, 0), pt(rOuter, a1, height), pt(rInner, a1, height), pt(rInner, a1, 0),
    [rOuter * 0.22, 0], [rOuter * 0.22, height * 0.22], [rInner * 0.22, height * 0.22], [rInner * 0.22, 0])
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.computeVertexNormals()
  return geo
}

function PlazaLantern({ position, dark, quality }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.55, 0]} castShadow={quality === 'high'}>
        <cylinderGeometry args={[0.045, 0.06, 1.1, 8]} />
        <GoldMat />
      </mesh>
      <mesh position={[0, 1.22, 0]}>
        <sphereGeometry args={[0.14, 12, 10]} />
        <meshStandardMaterial color="#FFBA52" emissive="#FFBA52"
          emissiveIntensity={dark ? 2.2 : 0.7} roughness={0.4} />
      </mesh>
      <mesh position={[0, 1.42, 0]}>
        <coneGeometry args={[0.24, 0.18, 10]} />
        <StoneMat color={EMERALD} />
      </mesh>
      {quality !== 'low' && (
        <GlowSprite position={[0, 1.22, 0]} color="#FFBA52" scale={1.7}
          opacity={0.5} dark={dark} />
      )}
    </group>
  )
}

// One curved terrace tier with gold strip edge, corner lanterns and
// side stone stairs down to the tier below.
function PlazaTerrace({ row, dark, quality }) {
  const spec = plazaRow(row)
  const [rInner, rOuter] = spec.terrace
  const baseY = plazaRow(row - 1).y // tier below: row 2 stairs land on row 1
  const geo = useMemo(
    () => terraceGeometry(rInner, rOuter, spec.y,
      Math.min(...spec.angles) - 0.2, Math.max(...spec.angles) + 0.2),
    [rInner, rOuter, spec],
  )
  useEffect(() => () => geo.dispose(), [geo])
  const edgePoints = useMemo(() => {
    const a0 = Math.min(...spec.angles) - 0.2
    const a1 = Math.max(...spec.angles) + 0.2
    return Array.from({ length: 25 }, (_, i) => {
      const a = a0 + ((a1 - a0) * i) / 24
      const r = rInner + 0.05
      return new THREE.Vector3(
        PLAZA_FOCAL[0] + Math.sin(a) * r, spec.y + 0.03, PLAZA_FOCAL[1] - Math.cos(a) * r,
      )
    })
  }, [rInner, spec])
  const edgeGeo = useMemo(
    () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edgePoints), 32, 0.09, 8),
    [edgePoints],
  )
  useEffect(() => () => edgeGeo.dispose(), [edgeGeo])
  const corner = (angle) => [
    PLAZA_FOCAL[0] + Math.sin(angle) * (rInner + 0.45),
    spec.y,
    PLAZA_FOCAL[1] - Math.cos(angle) * (rInner + 0.45),
  ]
  const a0 = Math.min(...spec.angles) - 0.14
  const a1 = Math.max(...spec.angles) + 0.14
  // Stairs descend tangentially along the front riser toward each end,
  // from this tier's top down to the tier below (row 2: y 4 -> 2, never
  // through terrace 1). Steps hug the riser so they clear every monitor.
  const stepH = (spec.y - baseY) / 4
  const stairs = (sign) => Array.from({ length: 4 }, (_, i) => {
    const angle = sign * (Math.max(...spec.angles.map(Math.abs)) - 0.125 + i * 0.12)
    const r = rInner - 0.25 + i * 0.1
    return (
      <mesh key={`${sign}-${i}`}
        position={[
          PLAZA_FOCAL[0] + Math.sin(angle) * r,
          spec.y - (i + 0.5) * stepH,
          PLAZA_FOCAL[1] - Math.cos(angle) * r,
        ]}
        rotation={[0, -angle, 0]} castShadow={quality === 'high'} receiveShadow>
        <boxGeometry args={[1.3, stepH, 0.72]} />
        <StoneMat color="#4E7A5E" />
      </mesh>
    )
  })
  return (
    <group>
      <mesh geometry={geo} receiveShadow castShadow={quality === 'high'}>
        <StoneMat color={dark ? '#245C46' : '#7FAE94'} />
      </mesh>
      <mesh geometry={edgeGeo}>
        <meshStandardMaterial color={GOLD} emissive={GOLD}
          emissiveIntensity={dark ? 0.9 : 0.35} roughness={0.4} metalness={0.5} />
      </mesh>
      <PlazaLantern position={corner(a0)} dark={dark} quality={quality} />
      <PlazaLantern position={corner(a1)} dark={dark} quality={quality} />
      {stairs(-1)}
      {stairs(1)}
    </group>
  )
}

function itemMatchesFilter(item, filter, lang) {
  if (!filter || filter === 'all') return true
  if (filter === 'belal') return !item.coworker
  if (filter === 'coworker') return Boolean(item.coworker)
  const category = item.category
  return t(category, lang) === filter || t(category, 'en') === filter
    || t(category, 'bn') === filter || category === filter
}

function drawMonitor(ctx, w, h, item, lang, image) {
  const grad = ctx.createLinearGradient(0, 0, 0, h)
  grad.addColorStop(0, '#1C4A38')
  grad.addColorStop(1, DEEP)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)
  const imgH = Math.round(h * 0.5)
  if (image) {
    const scale = Math.max(w / image.width, imgH / image.height)
    const dw = image.width * scale
    const dh = image.height * scale
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, w, imgH)
    ctx.clip()
    ctx.drawImage(image, (w - dw) / 2, (imgH - dh) / 2, dw, dh)
    ctx.restore()
  } else {
    ctx.fillStyle = 'rgba(214,243,91,0.14)'
    for (let i = 0; i < 5; i += 1) ctx.fillRect(36 + i * 26, imgH - 40 - (i % 3) * 34, 14, 40 + (i % 3) * 34)
    ctx.strokeStyle = 'rgba(201,168,106,0.75)'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.arc(w - 120, 105, 62, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = CREAM
    ctx.font = `800 74px ${FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(initialsOf(t(item.title, 'en') || t(item.title, lang)), w - 120, 110)
    ctx.textAlign = 'left'
  }
  ctx.fillStyle = LIME
  ctx.fillRect(0, imgH, w, 6)
  ctx.textBaseline = 'top'
  const category = t(item.category, lang) || (item.kind === 'demo' ? (lang === 'bn' ? 'লাইভ ডেমো' : 'Live demo') : '')
  ctx.fillStyle = LIME
  ctx.font = `800 27px ${FONT}`
  ctx.fillText(category.toUpperCase(), 34, imgH + 24)
  ctx.fillStyle = CREAM
  ctx.font = `800 42px ${FONT}`
  let y = imgH + 60
  for (const line of wrapLines(ctx, t(item.title, lang), w - 68, 2)) { ctx.fillText(line, 34, y); y += 48 }
  ctx.fillStyle = GOLD
  ctx.font = `600 30px ui-monospace, monospace`
  ctx.fillText(hostOf(item.liveUrl || item.live), 34, y + 2)
  const tech = Array.isArray(item.tech) ? item.tech.map((x) => (typeof x === 'string' ? x : x?.name)).filter(Boolean) : []
  ctx.fillStyle = 'rgba(244,239,227,0.85)'
  ctx.font = `500 26px ${FONT}`
  if (tech.length) ctx.fillText(wrapLines(ctx, tech.slice(0, 4).join(' · '), w - 230, 1)[0] || '', 34, h - 46)
  ctx.fillStyle = LIME
  ;[96, 64, 128].forEach((bw, i) => { roundRect(ctx, w - 34 - bw, h - 82 + i * 17, bw, 9, 4); ctx.fill() })
}

const PREVIEW_ART = [
  { needles: ['royal'], src: '/previews/royal-bangla.webp' },
  { needles: ['business-demo', 'sonar', 'সোনার বাংলা'], src: '/previews/business-demo.webp' },
  { needles: ['rajshahi', 'রাজশাহী বাজার'], src: '/previews/rajshahi-bazar.webp' },
  { needles: ['swad', 'স্বাদ ঘর'], src: '/previews/swad-ghor.webp' },
]
function previewArtFor(item) {
  if (!item) return null
  const hay = `${item.slug || ''} ${t(item.title, 'en')} ${t(item.title, 'bn')} ${item.liveUrl || item.live || ''}`.toLowerCase()
  return PREVIEW_ART.find((art) => art.needles.some((needle) => hay.includes(needle)))?.src || null
}

function useMonitorTexture(item, lang) {
  const title = t(item.title, lang)
  const made = useMemo(() => {
    const m = makeCanvas(640, 512)
    clampAnisotropy(m.texture)
    m.texture.minFilter = THREE.LinearMipmapLinearFilter
    drawMonitor(m.ctx, 640, 512, item, lang, null)
    m.texture.needsUpdate = true
    return m
  }, [item, lang, title])
  useEffect(() => {
    // Same-origin preview art first, API thumbnail second, canvas art last.
    // Every failure just falls through — the canvas fallback is already drawn.
    const sources = [previewArtFor(item), item.thumbnail || item.thumbnailUrl || item.image]
      .filter(Boolean)
    if (!sources.length) return undefined
    let alive = true
    let img = null
    const tryNext = (index) => {
      if (!alive || index >= sources.length) return
      img = new Image()
      if (!sources[index].startsWith('/')) img.crossOrigin = 'anonymous'
      img.onload = () => {
        if (!alive) return
        drawMonitor(made.ctx, 640, 512, item, lang, img)
        made.texture.needsUpdate = true
      }
      img.onerror = () => tryNext(index + 1)
      img.src = sources[index]
    }
    tryNext(0)
    return () => {
      alive = false
      if (img) { img.onload = null; img.onerror = null }
    }
  }, [made, item, lang])
  useEffect(() => () => made.texture.dispose(), [made])
  return made.texture
}

const monitorKeyOf = (item) => item.slug || item._id || item.id || t(item.title, 'en')
const isProtectedMonitor = (item) => item.slug === 'sojib-auto-gps'
  || /sojib/i.test(`${item.slug || ''} ${t(item.title, 'en')} ${item.liveUrl || item.live || ''}`)

// Project the 4 screen corners to a CSS matrix3d homography so the single
// live iframe panel (EarthHome) sits exactly inside this monitor's bezel,
// perspective included. Returns null when behind / facing away.
function screenHomography(corners, width, height) {
  const [tl, tr, br, bl] = corners
  // Solve H (3x3, h33=1) mapping (0,0)(w,0)(w,h)(0,h) -> corners.
  const src = [[0, 0], [width, 0], [width, height], [0, height]]
  const dst = [tl, tr, br, bl]
  const A = []; const b = []
  for (let i = 0; i < 4; i += 1) {
    const [x, y] = src[i]; const [u, v] = dst[i]
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u)
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v)
  }
  for (let col = 0; col < 8; col += 1) { // Gaussian elimination
    let piv = col
    for (let r = col + 1; r < 8; r += 1) if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r
    if (Math.abs(A[piv][col]) < 1e-9) return null
    ;[A[col], A[piv]] = [A[piv], A[col]]; [b[col], b[piv]] = [b[piv], b[col]]
    for (let r = 0; r < 8; r += 1) {
      if (r === col) continue
      const f = A[r][col] / A[col][col]
      for (let c = col; c < 8; c += 1) A[r][c] -= f * A[col][c]
      b[r] -= f * b[col]
    }
  }
  const h = b.map((v, i) => v / A[i][i])
  return `matrix3d(${h[0]},${h[3]},0,${h[6]},${h[1]},${h[4]},0,${h[7]},0,0,1,0,${h[2]},${h[5]},0,1)`
}

function Monitor({ item, lang, dark, quality, matched, dimmed, position, rotationY, tilt = 0, plaque, onSelect, onZoneClick }) {
  const texture = useMonitorTexture(item, lang)
  // Mutable ref, not React state: hover/zoom must never re-render.
  const hoveredRef = useRef(false)
  const ring = useRef(null)
  const groupRef = useRef(null)
  const headRef = useRef(null)
  const bezelMat = useRef(null)
  const sheenMat = useRef(null)
  const screenMat = useRef(null)
  const bezelTarget = useMemo(() => new THREE.Color(EMERALD), [])
  const plaqueTexture = useMemo(() => {
    if (!plaque) return null
    const made = makeCanvas(192, 104)
    const { ctx } = made
    ctx.fillStyle = '#173B2F'; ctx.fillRect(0, 0, 192, 104)
    ctx.strokeStyle = GOLD; ctx.lineWidth = 6; ctx.strokeRect(5, 5, 182, 94)
    ctx.fillStyle = GOLD
    ctx.font = `800 56px ${FONT}`
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText(plaque, 96, 56)
    made.texture.needsUpdate = true
    return made.texture
  }, [plaque])
  useEffect(() => () => plaqueTexture?.dispose(), [plaqueTexture])
  const key = monitorKeyOf(item)
  const live = item.liveUrl || item.live
  const isLive = useGameStore((state) => state.liveMonitor?.key === key)
  const scratch = useMemo(() => ({
    v: new THREE.Vector3(), normal: new THREE.Vector3(), toCam: new THREE.Vector3(),
  }), [])

  const activate = useCallback(() => {
    // Sojib (protected) and link-less monitors keep the modal/WhatsApp path.
    if (!live || isProtectedMonitor(item)) { onSelect?.(item); return }
    const store = useGameStore.getState()
    const aspect = window.innerWidth / Math.max(window.innerHeight, 1)
    const dist = aspect < 0.8 ? 11.5 : aspect < 1.25 ? 9 : 7.4
    const nx = Math.sin(rotationY); const nz = Math.cos(rotationY)
    const cosT = Math.cos(tilt); const sinT = Math.sin(tilt)
    // Screen centre in world: terrace height + head height + tilt offset.
    const center = [
      position[0] + nx * 0.21 * cosT,
      position[1] + 2.75 - 0.21 * sinT,
      position[2] + nz * 0.21 * cosT,
    ]
    const normal = [nx * cosT, -sinT, nz * cosT]
    store.setLiveMonitor({
      key, url: live, item, phase: 'flying',
      title: t(item.title, lang) || t(item.title, 'en'),
    })
    store.requestFly('projects', null, {
      pos: [
        center[0] + normal[0] * dist,
        center[1] + normal[1] * dist + 0.35,
        center[2] + normal[2] * dist,
      ],
      target: center,
    })
  }, [item, key, live, lang, onSelect, position, rotationY, tilt])

  // Drawer "Preview" requests this monitor by key.
  const liveRequest = useGameStore((state) => state.liveRequest)
  const handledNonce = useRef(0)
  useEffect(() => {
    if (liveRequest && liveRequest.key === key && liveRequest.nonce !== handledNonce.current) {
      handledNonce.current = liveRequest.nonce
      activate()
    }
  }, [liveRequest, key, activate])

  useFrame(({ clock, camera, gl }, delta) => {
    // Hover grow/glow damped in-frame: React state jumps blinked when
    // the cursor crossed monitors mid-drag.
    const dt = Math.min(delta, 0.05)
    const hoverTarget = hoveredRef.current && !isLive ? 1 : 0
    if (headRef.current) {
      const target = isLive ? 1 : 1 + hoverTarget * 0.06
      const next = THREE.MathUtils.damp(headRef.current.scale.x, target, 10, dt)
      headRef.current.scale.setScalar(next)
    }
    if (bezelMat.current) {
      bezelTarget.set(hoverTarget ? '#245C46' : EMERALD)
      bezelMat.current.color.lerp(bezelTarget, 1 - Math.exp(-10 * dt))
      bezelMat.current.emissiveIntensity = THREE.MathUtils.damp(
        bezelMat.current.emissiveIntensity, hoverTarget ? 0.22 : 0.04, 10, dt,
      )
    }
    if (ring.current) {
      const sc = 1 + Math.sin(clock.elapsedTime * 2.6) * 0.06
      ring.current.scale.set(sc, sc, 1)
    }
    const group = groupRef.current
    if (!group) return
    group.getWorldPosition(scratch.v)
    scratch.v.y += 2.75 // screen centre, not the pedestal foot
    const dist = camera.position.distanceTo(scratch.v)
    if (sheenMat.current) { // soft sheen fades out past ~22 units
      const fade = clamp((30 - dist) / 8, 0, 1)
      sheenMat.current.opacity = (dark ? 0.5 : 0.3) * fade * (isLive ? 0 : 1)
    }
    const restoreScreen = () => {
      // Panel hidden (facing away / too far / off-screen): bring the
      // fallback preview texture back so the bezel is never a hole.
      if (screenMat.current) screenMat.current.opacity = dimmed ? 0.42 : 1
    }
    if (!isLive) { restoreScreen(); return }
    const panel = document.getElementById('live-monitor-panel')
    if (!panel) { restoreScreen(); return }
    scratch.normal.set(
      Math.sin(rotationY) * Math.cos(tilt), -Math.sin(tilt), Math.cos(rotationY) * Math.cos(tilt),
    )
    scratch.toCam.copy(camera.position).sub(scratch.v).normalize()
    const facing = scratch.normal.dot(scratch.toCam)
    if (facing < 0.18 || dist > 30) {
      panel.style.visibility = 'hidden'; restoreScreen(); return
    }
    const rect = gl.domElement.getBoundingClientRect()
    // Screen corners in outer-group space, tilt applied (terrace height
    // rides in group.matrixWorld via position[1]).
    const cosT = Math.cos(tilt); const sinT = Math.sin(tilt)
    const corners = [[-1.525, 1.22], [1.525, 1.22], [1.525, -1.22], [-1.525, -1.22]]
      .map(([lx, ly]) => {
        scratch.v.set(lx, 2.75 + ly * cosT - 0.21 * sinT, ly * sinT + 0.21 * cosT)
          .applyMatrix4(group.matrixWorld).project(camera)
        return [
          rect.left + ((scratch.v.x + 1) / 2) * rect.width,
          rect.top + ((1 - scratch.v.y) / 2) * rect.height,
          scratch.v.z,
        ]
      })
    if (corners.some((c) => c[2] > 1 || c[2] < -1)) { panel.style.visibility = 'hidden'; restoreScreen(); return }
    const transform = screenHomography(corners, 960, 768)
    if (!transform) { panel.style.visibility = 'hidden'; restoreScreen(); return }
    panel.style.visibility = 'visible'
    panel.style.transform = transform
    if (screenMat.current) screenMat.current.opacity = 0
  })
  return (
    <group ref={groupRef} position={position} rotation={[0, rotationY, 0]}>
      {matched && (
        <mesh ref={ring} position={[0, 0.32, 0.4]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.75, 2.02, 40]} />
          <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={dark ? 1.45 : 0.7} transparent opacity={0.95}
            polygonOffset polygonOffsetFactor={-3} polygonOffsetUnits={-6} />
        </mesh>
      )}
      {/* monitor-pedestal.glb replaces pedestal + neck; screen stays. */}
      <GlbSlot name="monitor-pedestal">
        <RoundedBox args={[1.5, 1.05, 0.9]} radius={0.08} position={[0, 0.52, 0]} castShadow receiveShadow>
          <StoneMat color="#4E7A5E" />
        </RoundedBox>
        <mesh position={[0, 1.08, 0]}>
          <boxGeometry args={[1.66, 0.16, 1.04]} />
          <GoldMat />
        </mesh>
        <mesh position={[0, 1.35, 0]}>
          <cylinderGeometry args={[0.09, 0.09, 0.7, 8]} />
          <GoldMat />
        </mesh>
      </GlbSlot>
      {plaqueTexture && (
        <mesh position={[0, 0.55, 0.49]}>
          <planeGeometry args={[0.66, 0.36]} />
          <meshBasicMaterial map={plaqueTexture} />
        </mesh>
      )}
      <group
        ref={headRef}
        position={[0, 2.75, 0]}
        rotation={[tilt, 0, 0]}
        userData={{ interactive: true }}
        onClick={(e) => {
          if (useGameStore.getState().earthMode && e.delta > 6) return
          e.stopPropagation(); activate()
        }}
        onDoubleClick={(e) => {
          if (!useGameStore.getState().earthMode) return
          e.stopPropagation()
          activate()
        }}
        onPointerOver={(e) => {
          // Drag + wheel guard: crossing monitors with the button held,
          // or sliding under the cursor while wheel-zooming, must not
          // fire hover grow/glow (that read as blink while orbiting).
          if (e.buttons !== 0) return
          if (performance.now() - wheelGuard.at < 300) return
          e.stopPropagation(); hoveredRef.current = true; setPointer(true)
        }}
        onPointerOut={() => { hoveredRef.current = false; setPointer(false) }}
      >
        <RoundedBox args={[3.3, 2.65, 0.16]} radius={0.07} castShadow>
          <GlassMat quality={quality} matRef={bezelMat}
            color={EMERALD} emissive={LIME} emissiveIntensity={0.04} />
        </RoundedBox>
        {/* Screen opaque unless dimmed/live (always-transparent sorted
            against glow/sheen and shimmered); toneMapped softens whites
            under the Bloom threshold. Bezel front z=0.08, screen 0.14. */}
        <mesh position={[0, 0, 0.14]}>
          <planeGeometry args={[3.05, 2.44]} />
          <meshBasicMaterial ref={screenMat} map={texture} toneMapped
            transparent={dimmed || isLive} opacity={dimmed ? 0.42 : 1} />
        </mesh>
        <mesh position={[0, 0, 0.2]} renderOrder={5}>
          <planeGeometry args={[3.05, 2.44]} />
          <meshBasicMaterial ref={sheenMat} map={sheenTexture()} transparent
            opacity={dark ? 0.5 : 0.3}
            blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh position={[0, -1.48, 0.02]}>
          <boxGeometry args={[1.1, 0.13, 0.13]} />
          <meshStandardMaterial color={item.kind === 'demo' ? GOLD : LIME} emissive={item.kind === 'demo' ? GOLD : LIME} emissiveIntensity={dark ? 0.95 : 0.5} />
        </mesh>
        {quality === 'high' && (
          <GlowSprite position={[0, -1.48, 0.35]} color={item.kind === 'demo' ? GOLD : LIME}
            scale={2} opacity={0.4} dark={dark} />
        )}
      </group>
    </group>
  )
}

function ProjectsPlaza({ items, lang, dark, quality, filter, onSelectProject, onZoneClick }) {
  const layout = useMemo(() => monitorLayout(items.length), [items.length])
  const filtering = filter && filter !== 'all'
  const terraceRows = useMemo(
    () => [...new Set(layout.map((slot) => slot.row))].filter((row) => row >= 1),
    [layout],
  )
  return (
    <group>
      {terraceRows.map((row) => (
        <PlazaTerrace key={`terrace-${row}`} row={row} dark={dark} quality={quality} />
      ))}
      {items.map((item, i) => {
        const matched = itemMatchesFilter(item, filter, lang)
        return (
          <Monitor
            key={item.slug || item._id || item.id || `${t(item.title, 'en')}-${i}`}
            item={item}
            lang={lang}
            dark={dark}
            quality={quality}
            matched={Boolean(filtering && matched)}
            dimmed={Boolean(filtering && !matched)}
            position={layout[i].position}
            rotationY={layout[i].rotationY}
            tilt={layout[i].tilt}
            plaque={i < 4 ? `0${i + 1}` : undefined}
            onSelect={onSelectProject}
            onZoneClick={onZoneClick}
          />
        )
      })}
      {items.length === 0 && (
        <LabelPlane
          title={lang === 'bn' ? 'প্রজেক্ট আসছে শীঘ্রই' : 'Projects coming soon'}
          width={5} height={1.6} position={[-15, 2.6, 9]}
        />
      )}
      {/* Ground-level warm bounce wash instead of the giant mid-air
          glow sprite that sorted against the monitor screens. */}
      <WarmBounce position={[-15, 0, 12.5]} dark={dark} quality={quality} scale={9} />
      <ZoneSign zone="projects" lang={lang} position={[-25.5, 0, 19.2]} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Services: three glowing bays                                        */
/* ------------------------------------------------------------------ */

function groupServices(services) {
  const groups = [
    { key: 'websites', title: { en: 'Websites that bring customers', bn: 'গ্রাহক আনার ওয়েবসাইট' }, match: /website|e-commerce|news portal|redesign/i, accent: LIME },
    { key: 'systems', title: { en: 'Dashboards & business systems', bn: 'ড্যাশবোর্ড ও ব্যবসায়িক সিস্টেম' }, match: /dashboard|management|gps|travel/i, accent: GOLD },
    { key: 'apps', title: { en: 'Custom apps & APIs', bn: 'কাস্টম অ্যাপ ও API' }, match: /application|mern|api/i, accent: LIME },
  ]
  const used = new Set()
  const grouped = groups.map((group) => ({
    ...group,
    items: (services || []).filter((service) => {
      const hit = group.match.test(service?.title?.en || t(service?.title, 'en'))
      if (hit && !used.has(service)) { used.add(service); return true }
      return false
    }),
  }))
  const rest = (services || []).filter((service) => !used.has(service))
  if (rest.length) grouped[2].items.push(...rest)
  return grouped
}

function ServiceBay({ group, lang, dark, quality, position }) {
  const lines = group.items.slice(0, 4).map((s) => t(s.title, lang))
  return (
    <group position={position}>
      {[-2.1, 2.1].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <RoundedBox args={[0.55, 5.6, 0.55]} radius={0.08} position={[0, 2.8, 0]} castShadow>
            <StoneMat color="#4E7A5E" />
          </RoundedBox>
          <mesh position={[0, 5.42, 0]}>
            <boxGeometry args={[0.78, 0.24, 0.78]} />
            <GoldMat />
          </mesh>
          <mesh position={[0, 0.18, 0]}>
            <boxGeometry args={[0.8, 0.36, 0.8]} />
            <StoneMat color="#3E6350" />
          </mesh>
          <mesh position={[x > 0 ? -0.31 : 0.31, 2.8, 0]}>
            <boxGeometry args={[0.07, 4.9, 0.07]} />
            <meshStandardMaterial color={group.accent} emissive={group.accent} emissiveIntensity={dark ? 1.45 : 0.55} />
          </mesh>
        </group>
      ))}
      <RoundedBox args={[4.9, 0.6, 0.6]} radius={0.1} position={[0, 5.85, 0]} castShadow>
        <StoneMat color="#4E7A5E" />
      </RoundedBox>
      <mesh position={[0, 6.24, 0]} castShadow>
        <boxGeometry args={[5.2, 0.2, 0.85]} />
        <GoldMat />
      </mesh>
      <mesh position={[0, 5.5, 0]}>
        <boxGeometry args={[4.3, 0.09, 0.09]} />
        <meshStandardMaterial color={group.accent} emissive={group.accent} emissiveIntensity={dark ? 2 : 0.6} />
      </mesh>
      {/* Glowing inner panel with the service list */}
      <mesh position={[0, 2.75, -0.55]}>
        <planeGeometry args={[3.9, 4.7]} />
        <meshStandardMaterial color={DEEP} emissive={group.accent} emissiveIntensity={dark ? 0.16 : 0.05} roughness={0.8} />
      </mesh>
      <LabelPlane
        title={t(group.title, lang)}
        lines={lines.length ? lines : [lang === 'bn' ? 'শীঘ্রই আসছে' : 'Coming soon']}
        accent={group.accent}
        width={3.8} height={3.5} position={[0, 3.05, -0.48]}
      />
      <mesh position={[0, 0.32, 0.9]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.7, 1.92, 36]} />
        <meshStandardMaterial color={group.accent} emissive={group.accent} emissiveIntensity={dark ? 1.2 : 0.35} transparent opacity={0.9} />
      </mesh>
      <Float speed={1.8} rotationIntensity={0.4} floatIntensity={0.8}>
        <mesh position={[0, 6.7, 0]}>
          <octahedronGeometry args={[0.34, 0]} />
          <meshStandardMaterial color={group.accent} emissive={group.accent} emissiveIntensity={dark ? 1.4 : 0.45} roughness={0.3} />
        </mesh>
      </Float>
      {quality !== 'low' && (
        <GlowSprite position={[0, 6.7, 0.3]} color={group.accent} scale={2.4} opacity={0.45} dark={dark} />
      )}
    </group>
  )
}

function ServicesBays({ services, lang, dark, quality }) {
  const grouped = useMemo(() => groupServices(services), [services])
  return (
    <group>
      {grouped.map((group, i) => (
        <ServiceBay key={group.key} group={group} lang={lang} dark={dark} quality={quality} position={[9.6 + i * 5.4, 0, 7.5]} />
      ))}
      <WarmBounce position={[15, 0, 11]} dark={dark} quality={quality} scale={9} />
      <ZoneSign zone="services" lang={lang} position={[15, 0, 15.2]} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Skills reactor                                                      */
/* ------------------------------------------------------------------ */

function SkillNode({ name, angle, radius, baseY, index, dark, quality, selected, onPick }) {
  const texture = useLabelTexture({ title: name, w: 512, h: 128 })
  const color = index % 3 === 1 ? GOLD : LIME
  const [hovered, setHovered] = useState(false)
  return (
    <group position={[Math.cos(angle) * radius, baseY, Math.sin(angle) * radius]}>
      <mesh
        scale={selected ? 1.45 : hovered ? 1.25 : 1}
        userData={{ interactive: true }}
        onClick={(e) => {
          if (useGameStore.getState().earthMode && e.delta > 6) return
          e.stopPropagation(); onPick(name)
        }}
        onPointerOver={(e) => { e.stopPropagation(); setHovered(true); setPointer(true) }}
        onPointerOut={() => { setHovered(false); setPointer(false) }}
      >
        <sphereGeometry args={[0.42, 20, 20]} />
        <meshStandardMaterial
          color={selected ? CREAM : color}
          emissive={color}
          emissiveIntensity={selected ? 2.2 : dark ? 1.25 : 0.5}
          roughness={0.3}
        />
      </mesh>
      {selected && (
        <mesh rotation={[Math.PI / 2.4, 0, 0]}>
          <torusGeometry args={[0.72, 0.045, 8, 36]} />
          <meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={1.4} />
        </mesh>
      )}
      {quality === 'high' && (
        <GlowSprite position={[0, 0, 0.2]} color={color} scale={selected ? 3 : 1.9}
          opacity={selected ? 0.65 : 0.4} dark={dark} />
      )}
      <sprite position={[0, 0.95, 0]} scale={[2.5, 0.62, 1]}>
        <spriteMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  )
}

function SkillsReactor({ skills, lang, dark, quality }) {
  const selectedSkill = useGameStore((s) => s.selectedSkill)
  const setSelectedSkill = useGameStore((s) => s.setSelectedSkill)
  const plasma = useMemo(() => makePlasmaMaterial(), [])
  useEffect(() => () => plasma.dispose(), [plasma])
  useEffect(() => { plasma.uniforms.uIntensity.value = dark ? 1.15 : 0.8 }, [plasma, dark])
  const orbit = useRef(null)
  const ringA = useRef(null)
  const ringB = useRef(null)
  const core = useRef(null)
  const names = useMemo(() => {
    const flat = []
    for (const group of skills || []) {
      for (const item of group?.items || []) {
        const name = typeof item === 'string' ? item : item?.name
        if (name && !flat.includes(name)) flat.push(name)
      }
    }
    return flat.slice(0, 12)
  }, [skills])
  useFrame(({ clock }, dt) => {
    plasma.uniforms.uTime.value = clock.elapsedTime
    if (orbit.current) orbit.current.rotation.y += dt * 0.22
    if (ringA.current) { ringA.current.rotation.x += dt * 0.5; ringA.current.rotation.y += dt * 0.3 }
    if (ringB.current) { ringB.current.rotation.z += dt * 0.4; ringB.current.rotation.y -= dt * 0.25 }
    if (core.current) {
      const s = 1 + Math.sin(clock.elapsedTime * 2) * 0.05
      core.current.scale.set(s, s, s)
    }
  })
  return (
    <group position={[0, 0, -2]}>
      <mesh position={[0, 0.4, 0]} receiveShadow>
        <cylinderGeometry args={[2.1, 2.7, 0.8, 10]} />
        <StoneMat color="#4E7A5E" />
      </mesh>
      <mesh position={[0, 0.86, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.18, 0.09, 8, 40]} />
        <GoldMat />
      </mesh>
      <mesh position={[0, 1.5, 0]}>
        <cylinderGeometry args={[0.28, 0.5, 1.5, 8]} />
        <GoldMat />
      </mesh>
      {/* Subtle volumetric god-ray shafts behind the reactor core */}
      {quality !== 'low' && [-0.5, 0, 0.5].map((tilt, i) => (
        <mesh key={`ray-${i}`} position={[tilt * 3.4, 6.4, -2.6]}
          rotation={[0.32, 0, tilt]} renderOrder={3} raycast={() => null}>
          <coneGeometry args={[1.5 + i * 0.35, 11, 18, 1, true]} />
          <meshBasicMaterial color={dark ? '#BFE8CF' : '#FFF3D6'} transparent
            opacity={dark ? 0.045 : 0.03} blending={THREE.AdditiveBlending}
            depthWrite={false} side={THREE.DoubleSide} fog={false} toneMapped={false} />
        </mesh>
      ))}
      <Float speed={1.5} rotationIntensity={0.1} floatIntensity={0.7}>
        {/* Fresnel plasma orb (GLSL churn + rim shell) */}
        <mesh ref={core} position={[0, 3.6, 0]} castShadow material={plasma}>
          <sphereGeometry args={[1.35, 40, 40]} />
        </mesh>
      </Float>
      <mesh ref={ringA} position={[0, 3.6, 0]}>
        <torusGeometry args={[2.15, 0.07, 10, 56]} />
        <meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={dark ? 1 : 0.35} roughness={0.35} metalness={0.6} />
      </mesh>
      <mesh ref={ringB} position={[0, 3.6, 0]} rotation={[Math.PI / 3, 0, 0]}>
        <torusGeometry args={[2.6, 0.055, 10, 56]} />
        <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={dark ? 1.1 : 0.35} roughness={0.35} />
      </mesh>
      <group ref={orbit} position={[0, 0, 0]}>
        {names.map((name, i) => (
          <SkillNode
            key={name}
            name={name}
            index={i}
            angle={(i / Math.max(names.length, 1)) * Math.PI * 2}
            radius={4.7}
            baseY={3.6 + Math.sin(i * 1.7) * 1.05}
            dark={dark}
            quality={quality}
            selected={selectedSkill === name}
            onPick={setSelectedSkill}
          />
        ))}
      </group>
      {names.length === 0 && (
        <LabelPlane title={lang === 'bn' ? 'দক্ষতা শীঘ্রই' : 'Skills coming soon'} width={4.4} height={1.4} position={[0, 2.2, 3.4]} />
      )}
      {quality !== 'low' && <GlowSprite position={[0, 3.6, 0.6]} color={LIME} scale={7.5} opacity={0.42} dark={dark} pulse={0.7} />}
      <pointLight position={[0, 4.2, 0]} intensity={dark ? 65 : 14} distance={24} decay={2} color={LIME} />
      <ZoneSign zone="skills" lang={lang} position={[0, 0, 6.4]} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Journey bridge pillars                                              */
/* ------------------------------------------------------------------ */

function JourneyBridge({ timeline, lang, dark, quality }) {
  const items = (timeline || []).slice(0, 7)
  return (
    <group>
      {/* Deck the pillars stand on */}
      <mesh position={[-15, 0.22, -15]} receiveShadow>
        <boxGeometry args={[21, 0.44, 3.4]} />
        <StoneMat color={dark ? '#3E6350' : '#7FA386'} />
      </mesh>
      {[-1.62, 1.62].map((z) => (
        <mesh key={z} position={[-15, 0.52, -15 + z]}>
          <boxGeometry args={[21, 0.1, 0.1]} />
          <meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={dark ? 1.1 : 0.35} />
        </mesh>
      ))}
      {items.map((item, i) => {
        const x = -15 + (i - (items.length - 1) / 2) * 3.05
        const height = 2.6 + i * 0.42
        const accent = i % 2 ? GOLD : LIME
        return (
          <group key={`${item.year || i}-${i}`} position={[x, 0.44, -15]}>
            <RoundedBox args={[1.15, height, 1.15]} radius={0.08} position={[0, height / 2, 0]} castShadow>
              <StoneMat color="#4E7A5E" />
            </RoundedBox>
            <mesh position={[0, height + 0.02, 0]}>
              <boxGeometry args={[1.42, 0.2, 1.42]} />
              <GoldMat />
            </mesh>
            <mesh position={[0, height + 0.28, 0]}>
              <sphereGeometry args={[0.3, 16, 16]} />
              <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={dark ? 1.45 : 0.6} />
            </mesh>
            {quality !== 'low' && (
              <GlowSprite position={[0, height + 0.28, 0.25]} color={accent} scale={1.9} opacity={0.42} dark={dark} />
            )}
            <LabelPlane
              title={String(item.year || '')}
              sub={t(item.title, lang)}
              accent={accent}
              width={2.55} height={1.25} position={[0, height - 0.45, 0.62]}
            />
          </group>
        )
      })}
      {items.length === 0 && (
        <LabelPlane title={lang === 'bn' ? 'যাত্রা শীঘ্রই' : 'Journey coming soon'} width={4.6} height={1.5} position={[-15, 2.6, -14]} />
      )}
      <ZoneSign zone="journey" lang={lang} position={[-15, 0, -10.2]} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Coworkers lounge                                                    */
/* ------------------------------------------------------------------ */

function useAvatarTexture(coworker) {
  const name = coworker?.name || 'Team'
  const made = useMemo(() => {
    const m = makeCanvas(384, 384)
    const { ctx } = m
    const drawBase = () => {
      ctx.clearRect(0, 0, 384, 384)
      ctx.beginPath()
      ctx.arc(192, 192, 184, 0, Math.PI * 2)
      ctx.fillStyle = EMERALD
      ctx.fill()
      ctx.lineWidth = 10
      ctx.strokeStyle = GOLD
      ctx.stroke()
      ctx.fillStyle = CREAM
      ctx.font = `800 140px ${FONT}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(initialsOf(name), 192, 200)
    }
    drawBase()
    m.texture.needsUpdate = true
    return { ...m, drawBase }
  }, [name])
  useEffect(() => {
    const src = coworker?.avatarUrl
    if (!src) return undefined
    let alive = true
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      if (!alive) return
      const { ctx } = made
      ctx.clearRect(0, 0, 384, 384)
      ctx.save()
      ctx.beginPath()
      ctx.arc(192, 192, 184, 0, Math.PI * 2)
      ctx.clip()
      const scale = Math.max(384 / img.width, 384 / img.height)
      ctx.drawImage(img, (384 - img.width * scale) / 2, (384 - img.height * scale) / 2, img.width * scale, img.height * scale)
      ctx.restore()
      ctx.beginPath()
      ctx.arc(192, 192, 182, 0, Math.PI * 2)
      ctx.lineWidth = 10
      ctx.strokeStyle = GOLD
      ctx.stroke()
      made.texture.needsUpdate = true
    }
    img.onerror = () => { /* initials fallback stays */ }
    img.src = src
    return () => { alive = false; img.onload = null; img.onerror = null }
  }, [made, coworker?.avatarUrl])
  useEffect(() => () => made.texture.dispose(), [made])
  return made.texture
}

function CoworkerOrb({ coworker, lang, dark, position, onSelect, onZoneClick }) {
  const texture = useAvatarTexture(coworker)
  const [hovered, setHovered] = useState(false)
  const role = t(coworker.role, lang) || coworker.specialty || ''
  const count = coworker.projectCount
  return (
    <group position={position}>
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.95, 1.2, 0.9, 10]} />
        <StoneMat color="#4E7A5E" />
      </mesh>
      <Float speed={1.5} rotationIntensity={0.06} floatIntensity={0.6}>
        <group
          position={[0, 2.35, 0]}
          scale={hovered ? 1.1 : 1}
          userData={{ interactive: true }}
          onClick={(e) => {
            if (useGameStore.getState().earthMode && e.delta > 6) return
            e.stopPropagation(); onSelect?.(coworker)
          }}
          onDoubleClick={(e) => {
            if (!useGameStore.getState().earthMode) return
            e.stopPropagation()
            useGameStore.getState().requestFly('team', e.point.toArray())
            onZoneClick?.('team')
          }}
          onPointerOver={(e) => { e.stopPropagation(); setHovered(true); setPointer(true) }}
          onPointerOut={() => { setHovered(false); setPointer(false) }}
        >
          <mesh position={[0, 0, -0.06]}>
            <circleGeometry args={[1.02, 36]} />
            <meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={dark ? 0.6 : 0.18} roughness={0.4} metalness={0.5} />
          </mesh>
          <mesh>
            <circleGeometry args={[0.95, 36]} />
            <meshBasicMaterial map={texture} transparent toneMapped={false} />
          </mesh>
        </group>
      </Float>
      <LabelPlane
        title={coworker.name || ''}
        sub={count != null ? `${role}${role ? ' · ' : ''}${count} ${lang === 'bn' ? 'প্রজেক্ট' : 'projects'}` : role}
        width={3.1} height={1.25} position={[0, 0.95, 1.05]}
      />
    </group>
  )
}

function TeamLounge({ coworkers, lang, dark, onSelectCoworker, onZoneClick }) {
  const people = (coworkers || []).slice(0, 8)
  return (
    <group>
      {/* Lounge rug + low benches */}
      <mesh position={[15, 0.14, -13.4]} receiveShadow>
        <cylinderGeometry args={[4.6, 4.6, 0.28, 28]} />
        <meshStandardMaterial color={dark ? '#1C4A38' : '#A9CFA9'} roughness={1} />
      </mesh>
      {[[-3.4, -10.8], [3.4, -10.8]].map(([dx, z], i) => (
        <RoundedBox key={`bench-${i}`} args={[3.2, 0.55, 1]} radius={0.14} position={[15 + dx, 0.55, z]} rotation={[0, dx > 0 ? -0.5 : 0.5, 0]} castShadow>
          <GoldMat roughness={0.55} />
        </RoundedBox>
      ))}
      {people.map((coworker, i) => {
        const col = i % 4
        const row = Math.floor(i / 4)
        return (
          <CoworkerOrb
            key={coworker.slug || coworker._id || coworker.id || coworker.name || i}
            coworker={coworker}
            lang={lang}
            dark={dark}
            position={[15 + (col - 1.5) * 4.3, 0, -12.6 - row * 4.6]}
            onSelect={onSelectCoworker}
            onZoneClick={onZoneClick}
          />
        )
      })}
      {people.length === 0 && (
        <group position={[15, 0, -14]}>
          <Float speed={1.4} rotationIntensity={0.2} floatIntensity={0.8}>
            <mesh position={[0, 2.8, 0]}>
              <sphereGeometry args={[1.1, 24, 24]} />
              <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={dark ? 0.9 : 0.35} roughness={0.3} transparent opacity={0.9} />
            </mesh>
          </Float>
          <LabelPlane
            title={lang === 'bn' ? 'টিম শীঘ্রই আসছে' : 'Team coming soon'}
            sub={lang === 'bn' ? 'সহকর্মীদের প্রোফাইল এখানে থাকবে' : 'Coworker profiles will live here'}
            width={4.8} height={1.7} position={[0, 1.1, 1.4]}
          />
        </group>
      )}
      <ZoneSign zone="team" lang={lang} position={[15, 0, -8.6]} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Blog kiosk + contact tower                                          */
/* ------------------------------------------------------------------ */

function BlogKiosk({ lang, dark, quality }) {
  return (
    <group position={[-10, 0, -25]}>
      <RoundedBox args={[4.6, 2.9, 3.2]} radius={0.12} position={[0, 1.45, 0]} castShadow receiveShadow>
        <StoneMat color="#4E7A5E" />
      </RoundedBox>
      <mesh position={[0, 2.98, 0]} castShadow>
        <boxGeometry args={[5.05, 0.24, 3.65]} />
        <GoldMat />
      </mesh>
      <mesh position={[0, 3.75, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[3.9, 1.7, 4]} />
        <GoldMat roughness={0.5} />
      </mesh>
      <mesh position={[0, 1.15, 1.95]} castShadow>
        <boxGeometry args={[4.2, 0.22, 1]} />
        <meshStandardMaterial color="#7A5F3D" roughness={0.9} />
      </mesh>
      <LabelPlane
        title={t(ZONE_LABELS.blog, lang)}
        sub={lang === 'bn' ? 'লেখা ও ক্লায়েন্টের মতামত' : 'Notes & client words'}
        width={4.1} height={1.7} position={[0, 2.15, 1.64]}
      />
      {/* Floating article / review cards */}
      {[[-3.4, 3.4, 1.2, 0.4, LIME], [3.4, 3.1, 1.4, -0.4, GOLD], [0, 5.3, 0.6, 0, LIME]].map(([x, y, z, ry, c], i) => (
        <Float key={`card-${i}`} speed={1.5 + i * 0.25} rotationIntensity={0.18} floatIntensity={0.9}>
          <group position={[x, y, z]} rotation={[0, ry, 0]}>
            <RoundedBox args={[1.5, 1.9, 0.1]} radius={0.06} castShadow>
              <meshStandardMaterial color={CREAM} roughness={0.7} />
            </RoundedBox>
            {[0.55, 0.15, -0.25].map((dy, j) => (
              <mesh key={j} position={[0, dy, 0.07]}>
                <boxGeometry args={[1.05 - j * 0.22, 0.13, 0.03]} />
                <meshStandardMaterial color={j === 0 ? c : EMERALD} emissive={j === 0 ? c : EMERALD} emissiveIntensity={j === 0 && dark ? 0.8 : 0.1} />
              </mesh>
            ))}
          </group>
        </Float>
      ))}
      <ZoneSign zone="blog" lang={lang} position={[0, 0, 5.4]} />
    </group>
  )
}

function ContactTower({ lang, dark, quality }) {
  const beacon = useRef(null)
  const halo = useRef(null)
  useFrame(({ clock }) => {
    const pulse = 0.5 + Math.sin(clock.elapsedTime * 2.4) * 0.5
    if (beacon.current) beacon.current.material.emissiveIntensity = (dark ? 1.4 : 0.6) + pulse * 1.8
    if (halo.current) {
      const s = 1 + pulse * 0.35
      halo.current.scale.set(s, s, s)
      halo.current.material.opacity = 0.55 - pulse * 0.3
    }
  })
  return (
    <group position={[10, 0, -25]}>
      {/* contact-tower.glb replaces base/shaft/rings/windows/beacon;
          label, glow, point light and zone sign stay procedural. */}
      <GlbSlot name="contact-tower">
      <mesh position={[0, 0.5, 0]} receiveShadow>
        <cylinderGeometry args={[2.6, 3.3, 1, 12]} />
        <StoneMat color="#4E7A5E" />
      </mesh>
      <mesh position={[0, 1.06, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.62, 0.11, 8, 40]} />
        <GoldMat />
      </mesh>
      <mesh position={[0, 6, 0]} castShadow>
        <cylinderGeometry args={[1.15, 2.05, 11, 24]} />
        <StoneMat color="#4E7A5E" roughness={0.72} />
      </mesh>
      {[3.2, 6.4, 9.4].map((y, i) => (
        <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.95 - i * 0.32, 0.09, 8, 36]} />
          <meshStandardMaterial color={i % 2 ? GOLD : LIME} emissive={i % 2 ? GOLD : LIME} emissiveIntensity={dark ? 1.3 : 0.4} roughness={0.4} metalness={0.5} />
        </mesh>
      ))}
      {/* Lit windows spiralling up */}
      {Array.from({ length: 10 }, (_, i) => {
        const a = i * 0.85
        const y = 1.8 + i * 0.95
        const r = 2.02 - i * 0.085
        return (
          <mesh key={`win-${i}`} position={[Math.sin(a) * r, y, Math.cos(a) * r]} rotation={[0, a, 0]}>
            <boxGeometry args={[0.42, 0.55, 0.08]} />
            <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={dark ? 1.35 : 0.5} />
          </mesh>
        )
      })}
      <mesh position={[0, 12.1, 0]}>
        <cylinderGeometry args={[0.07, 0.12, 1.6, 6]} />
        <meshStandardMaterial color={GOLD} roughness={0.4} metalness={0.6} />
      </mesh>
      <mesh ref={beacon} position={[0, 13.15, 0]}>
        <sphereGeometry args={[0.48, 18, 18]} />
        <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={1.45} />
      </mesh>
      <mesh ref={halo} position={[0, 13.15, 0]}>
        <sphereGeometry args={[0.85, 18, 18]} />
        <meshBasicMaterial color={LIME} transparent opacity={0.35} depthWrite={false} />
      </mesh>
      </GlbSlot>
      <LabelPlane
        title={t(ZONE_LABELS.contact, lang)}
        sub={lang === 'bn' ? 'আপনার আইডিয়া নিয়ে কথা বলি' : "Let's talk about your idea"}
        width={4.4} height={1.8} position={[0, 2.6, 2.35]}
      />
      {quality !== 'low' && <GlowSprite position={[0, 13.15, 0.4]} color={LIME} scale={4.4} opacity={0.55} dark={dark} pulse={2.1} />}
      {quality === 'high' && (
        <pointLight position={[0, 13, 2]} intensity={dark ? 45 : 10} distance={26} decay={2} color={LIME} />
      )}
      <WarmBounce position={[0, 0, 1.4]} dark={dark} quality={quality} scale={6} />
      <ZoneSign zone="contact" lang={lang} position={[0, 0, 5.6]} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Play-mode rover + camera rig                                        */
/* ------------------------------------------------------------------ */

function Rover({ items, shared, dark, quality }) {
  const playMode = useGameStore((s) => s.playMode)
  const earthMode = useGameStore((s) => s.earthMode)
  const active = playMode && !earthMode // rover never shows in earth mode
  const group = useRef(null)
  const body = useRef(null)
  const wheels = useRef([])
  const keys = useRef(new Set())
  const joystick = useRef({ x: 0, y: 0 })
  const nearTimer = useRef(0)
  const speedRef = useRef(0)
  const layout = useMemo(() => monitorLayout(items.length), [items.length])

  useEffect(() => {
    if (!active) {
      keys.current.clear()
      joystick.current = { x: 0, y: 0 }
      useGameStore.getState().setNearProject(null)
      return undefined
    }
    const down = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault()
      keys.current.add(e.key.toLowerCase())
    }
    const up = (e) => keys.current.delete(e.key.toLowerCase())
    const blur = () => keys.current.clear()
    const joy = (e) => {
      const d = e.detail || {}
      joystick.current = { x: clamp(Number(d.x) || 0, -1, 1), y: clamp(Number(d.y) || 0, -1, 1) }
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    window.addEventListener('game-joystick', joy)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
      window.removeEventListener('game-joystick', joy)
      keys.current.clear()
      joystick.current = { x: 0, y: 0 }
      useGameStore.getState().setNearProject(null)
    }
  }, [active])

  useFrame(({ clock }, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const pos = shared.roverPos
    if (active) {
      const k = keys.current
      let ix = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0)
      let iz = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0)
      ix += joystick.current.x
      iz += -joystick.current.y
      const mag = Math.hypot(ix, iz)
      if (mag > 0.08) {
        const nx = ix / Math.max(mag, 1)
        const nz = iz / Math.max(mag, 1)
        // Camera-relative movement: forward/right from the smoothed camera yaw.
        const yaw = shared.camYaw
        const fx = Math.sin(yaw)
        const fz = Math.cos(yaw)
        const rx = -Math.cos(yaw)
        const rz = Math.sin(yaw)
        const mx = fx * nz + rx * nx
        const mz = fz * nz + rz * nx
        const speed = 9.5 * Math.min(mag, 1)
        pos.x += mx * speed * dt
        pos.z += mz * speed * dt
        const dist = Math.hypot(pos.x, pos.z)
        const maxR = ISLAND_R - 2.2
        if (dist > maxR) { pos.x *= maxR / dist; pos.z *= maxR / dist }
        shared.heading = dampAngle(shared.heading, Math.atan2(mx, mz), 7, dt)
        shared.camYaw = dampAngle(shared.camYaw, shared.heading, 1.35, dt)
        speedRef.current = speed
      } else speedRef.current = 0

      // Nearest project monitor (throttled; only writes on change).
      nearTimer.current += dt
      if (nearTimer.current > 0.15) {
        nearTimer.current = 0
        let best = null
        let bestDist = 4.6
        items.forEach((item, i) => {
          const [mx, , mz] = layout[i].position
          const d = Math.hypot(pos.x - mx, pos.z - mz)
          if (d < bestDist) { bestDist = d; best = item }
        })
        const store = useGameStore.getState()
        const currentKey = store.nearProject?.slug || store.nearProject?.title?.en || null
        const bestKey = best?.slug || best?.title?.en || null
        if (currentKey !== bestKey) store.setNearProject(best)
      }
    }
    if (group.current) {
      group.current.position.set(pos.x, 0, pos.z)
      group.current.rotation.y = shared.heading
    }
    if (body.current) {
      body.current.position.y = Math.sin(clock.elapsedTime * 3.2) * 0.05 + (speedRef.current ? 0.04 : 0)
      body.current.rotation.z = Math.sin(clock.elapsedTime * 2.1) * 0.02
    }
    for (const wheel of wheels.current) {
      if (wheel) wheel.rotation.x += speedRef.current * dt * 2.4
    }
  })

  return (
    <group ref={group} visible={active}>
      <group ref={body}>
        <RoundedBox args={[1.15, 0.55, 1.55]} radius={0.16} position={[0, 0.62, 0]} castShadow>
          <meshStandardMaterial color={EMERALD} roughness={0.4} metalness={0.35} />
        </RoundedBox>
        <mesh position={[0, 1.08, -0.08]} castShadow>
          <sphereGeometry args={[0.46, 20, 16]} />
          <meshStandardMaterial color={CREAM} roughness={0.35} />
        </mesh>
        {/* Visor + headlights face local +z (the heading direction) */}
        <RoundedBox args={[0.62, 0.26, 0.12]} radius={0.05} position={[0, 1.12, 0.34]}>
          <meshStandardMaterial color={DEEP} emissive={LIME} emissiveIntensity={0.85} roughness={0.3} />
        </RoundedBox>
        {[-0.36, 0.36].map((x) => (
          <mesh key={x} position={[x, 0.66, 0.8]}>
            <sphereGeometry args={[0.11, 12, 12]} />
            <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={1.5} />
          </mesh>
        ))}
        <mesh position={[0, 1.62, -0.3]}>
          <cylinderGeometry args={[0.03, 0.03, 0.55, 6]} />
          <meshStandardMaterial color={GOLD} roughness={0.4} metalness={0.6} />
        </mesh>
        <mesh position={[0, 1.95, -0.3]}>
          <sphereGeometry args={[0.1, 12, 12]} />
          <meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={1.4} />
        </mesh>
        <mesh position={[0, 0.34, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.95, 0.05, 8, 40]} />
          <meshStandardMaterial color={LIME} emissive={LIME} emissiveIntensity={1.5} />
        </mesh>
        {quality !== 'low' && (
          <>
            <GlowSprite position={[-0.36, 0.66, 0.95]} color={LIME} scale={0.85} opacity={0.6} dark={dark} />
            <GlowSprite position={[0.36, 0.66, 0.95]} color={LIME} scale={0.85} opacity={0.6} dark={dark} />
            <mesh position={[0, 0.07, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[2.7, 2.7]} />
              <meshBasicMaterial map={glowTexture()} color={LIME} transparent
                opacity={dark ? 0.34 : 0.12} blending={THREE.AdditiveBlending}
                depthWrite={false} toneMapped={false} />
            </mesh>
          </>
        )}
      </group>
      {[[-0.62, 0.52], [0.62, 0.52], [-0.62, -0.52], [0.62, -0.52]].map(([x, z], i) => (
        <mesh
          key={`wheel-${i}`}
          ref={(el) => { wheels.current[i] = el }}
          position={[x, 0.34, z]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
        >
          <cylinderGeometry args={[0.34, 0.34, 0.22, 16]} />
          <meshStandardMaterial color={DEEP} roughness={0.85} />
        </mesh>
      ))}
    </group>
  )
}

function CameraRig({ shared }) {
  const zone = useGameStore((s) => s.zone)
  const playMode = useGameStore((s) => s.playMode)
  const earthMode = useGameStore((s) => s.earthMode)
  const look = useRef(new THREE.Vector3(...ZONE_VIEWS.home.target))
  const desiredPos = useMemo(() => new THREE.Vector3(), [])
  const desiredLook = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera }, dtRaw) => {
    if (earthMode) return // EarthCamera owns the camera
    const dt = Math.min(dtRaw, 0.05)
    if (playMode) {
      const yaw = shared.camYaw
      const fx = Math.sin(yaw)
      const fz = Math.cos(yaw)
      desiredPos.set(shared.roverPos.x - fx * 10.5, 6.8, shared.roverPos.z - fz * 10.5)
      desiredLook.set(shared.roverPos.x + fx * 2.6, 1.4, shared.roverPos.z + fz * 2.6)
    } else {
      const view = ZONE_VIEWS[zone] || ZONE_VIEWS.home
      desiredPos.set(...view.pos)
      desiredLook.set(...view.target)
    }
    const lambda = playMode ? 3.2 : 2.1
    camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredPos.x, lambda, dt)
    camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredPos.y, lambda, dt)
    camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredPos.z, lambda, dt)
    look.current.x = THREE.MathUtils.damp(look.current.x, desiredLook.x, lambda, dt)
    look.current.y = THREE.MathUtils.damp(look.current.y, desiredLook.y, lambda, dt)
    look.current.z = THREE.MathUtils.damp(look.current.z, desiredLook.z, lambda, dt)
    camera.lookAt(look.current)
  })
  return null
}

/* ------------------------------------------------------------------ */
/* Scene + Canvas wrapper                                              */
/* ------------------------------------------------------------------ */

/* Cinematic sky dome: gradient + hash starfield + soft moon glow +
 * emerald nebula drift (GLSL, fog-exempt, one draw call). Low quality
 * keeps the gradient + moon only (uDetail 0 skips stars/nebula). */
function SkyDome({ dark, quality }) {
  const material = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTime: { value: 0 },
      uDark: { value: dark ? 1 : 0 },
      uDetail: { value: quality === 'low' ? 0 : 1 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform float uTime; uniform float uDark; uniform float uDetail;
      float hash(vec3 p) {
        p = fract(p * 0.3183099 + vec3(0.1, 0.17, 0.13));
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      void main() {
        float y = vDir.y;
        vec3 top = mix(vec3(0.56, 0.82, 0.68), vec3(0.016, 0.082, 0.055), uDark);
        vec3 horizon = mix(vec3(0.89, 0.96, 0.86), vec3(0.078, 0.31, 0.23), uDark);
        vec3 bottom = mix(vec3(0.61, 0.78, 0.66), vec3(0.024, 0.14, 0.106), uDark);
        vec3 col = y >= 0.0
          ? mix(horizon, top, pow(y, 0.62))
          : mix(horizon, bottom, pow(-y, 0.7));
        // Soft moon glow (north-west, matching the rim light)
        vec3 moonDir = normalize(vec3(-0.45, 0.55, -0.7));
        float moonDot = max(dot(vDir, moonDir), 0.0);
        col += vec3(0.92, 0.98, 0.88) * pow(moonDot, 220.0) * mix(0.25, 0.9, uDark);
        col += vec3(0.55, 0.85, 0.68) * pow(moonDot, 10.0) * mix(0.05, 0.16, uDark);
        if (uDetail > 0.5) {
          // Emerald nebula drift, strongest overhead at night
          float neb = sin(vDir.x * 4.2 + uTime * 0.014)
            * sin(vDir.z * 3.6 - uTime * 0.011)
            * sin((vDir.x + vDir.z) * 2.4 + 1.7);
          neb = smoothstep(0.25, 0.95, neb) * smoothstep(0.02, 0.45, y);
          col += vec3(0.05, 0.32, 0.2) * neb * mix(0.05, 0.34, uDark);
          col += vec3(0.35, 0.5, 0.18) * neb * neb * mix(0.0, 0.12, uDark);
          // Soft radial stars: jittered point per cell with smooth
          // falloff (hard step() cells popped/blinked while orbiting).
          vec3 sp = vDir * 70.0;
          vec3 cell = floor(sp);
          vec3 jitter = vec3(hash(cell + 1.0), hash(cell + 2.0), hash(cell + 3.0)) - 0.5;
          float starDist = length(fract(sp) - 0.5 - jitter * 0.55);
          float star = smoothstep(0.22, 0.0, starDist) * step(0.992, hash(cell));
          float twinkle = 0.8 + 0.2 * sin(uTime * 1.6 + hash(cell + 7.0) * 40.0);
          col += vec3(0.9, 1.0, 0.94) * star * twinkle
            * smoothstep(0.04, 0.35, y) * mix(0.06, 0.85, uDark);
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  }), [])
  useEffect(() => {
    material.uniforms.uDark.value = dark ? 1 : 0
    material.uniforms.uDetail.value = quality === 'low' ? 0 : 1
  }, [material, dark, quality])
  useEffect(() => () => material.dispose(), [material])
  useFrame(({ clock }) => { material.uniforms.uTime.value = clock.elapsedTime })
  return (
    <mesh material={material} frustumCulled={false} renderOrder={-10} raycast={() => null}>
      <sphereGeometry args={[175, 32, 20]} />
    </mesh>
  )
}

/* Explicit renderer setup (R3F defaults are close, but day/night exposure
 * and soft shadows need to follow the toggles, not just first mount). */
function RendererTuning({ dark, quality, effectsEnabled }) {
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  useEffect(() => {
    // With the composer on, ACES runs as its ToneMapping effect and the
    // renderer must stay NoToneMapping or the image tonemaps twice.
    gl.toneMapping = effectsEnabled ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping
    gl.toneMappingExposure = dark ? 1.14 : 1.02
    gl.outputColorSpace = THREE.SRGBColorSpace
    gl.setClearColor(dark ? '#0A2A1F' : '#CDEBD2')
  }, [gl, dark, effectsEnabled])
  const shadowOn = useRef(null)
  useEffect(() => {
    const enabled = quality === 'high'
    gl.shadowMap.type = THREE.PCFSoftShadowMap
    // Only a real shadow on/off flip needs material recompiles;
    // medium<->low quality changes must not blink the whole scene.
    if (shadowOn.current === enabled) return
    const first = shadowOn.current === null
    shadowOn.current = enabled
    gl.shadowMap.enabled = enabled
    if (first) return // set before first frame via Canvas shadows prop
    scene.traverse((object) => {
      const materials = Array.isArray(object.material) ? object.material : [object.material]
      materials.forEach((material) => { if (material) material.needsUpdate = true })
    })
  }, [gl, scene, quality])
  return null
}

/* FPS governor: reports a 2-second average (first window skipped — shader
 * compile jank) so the wrapper can step DPR down/up within the quality cap. */
function FpsGovernor({ onFps }) {
  const acc = useRef({ frames: 0, time: 0, windows: 0 })
  useFrame((_, dt) => {
    if (dt > 0.25) return // tab switch / hitch, not a frame-rate signal
    const state = acc.current
    state.frames += 1
    state.time += dt
    if (state.time >= 2) {
      state.windows += 1
      if (state.windows > 1 && onFps) onFps(state.frames / state.time)
      state.frames = 0
      state.time = 0
    }
  })
  return null
}

/* ------------------------------------------------------------------ */
/* Earth camera: Google-Earth controls + parabolic fly-to.             */
/* Left-drag pan (truck), right-drag / ctrl+left-drag tilt+orbit,      */
/* wheel zoom-to-cursor, 1-finger pan, 2-finger pinch dolly +          */
/* tilt/orbit. Distance/polar clamped by the controls, target clamped  */
/* to the island in the frame loop. Fly-to arcs rise mid-flight        */
/* (parabola over smoothstep) in ~2.2s; grabbing the camera            */
/* (controlstart / pointer / wheel) cancels instantly.                 */
/* ------------------------------------------------------------------ */

const TARGET_BOX = { x: 34, yMin: 0, yMax: 16, z: 34 }

function EarthCamera({ onUserInteract }) {
  const controlsRef = useRef(null)
  const flight = useRef(null)
  const lastNonce = useRef(0)
  const lastNotify = useRef(0)
  const camera = useThree((state) => state.camera)
  const gl = useThree((state) => state.gl)
  const interactRef = useRef(onUserInteract)
  interactRef.current = onUserInteract

  const notifyInteract = useCallback((throttleMs = 0) => {
    const now = performance.now()
    if (throttleMs && now - lastNotify.current < throttleMs) return
    lastNotify.current = now
    interactRef.current?.()
  }, [])

  // Cancel a flight and hand the camera back to the user controls.
  // Only real canvas pointer/wheel input calls this — HUD pills and the
  // drawer opening must never cancel a flight they just started.
  const cancelFlight = useCallback((notify = true) => {
    if (!flight.current) return
    flight.current = null
    const store = useGameStore.getState()
    if (store.liveMonitor?.phase === 'flying') store.clearLiveMonitor()
    const controls = controlsRef.current
    if (controls) controls.enabled = true
    if (notify) notifyInteract()
  }, [notifyInteract])

  // Configure controls + cancel-on-grab listeners.
  useEffect(() => {
    const controls = controlsRef.current
    if (!controls) return undefined
    controls.mouseButtons.left = ACTION.TRUCK
    controls.mouseButtons.right = ACTION.ROTATE
    controls.mouseButtons.middle = ACTION.DOLLY
    controls.mouseButtons.wheel = ACTION.DOLLY
    controls.touches.one = ACTION.TOUCH_TRUCK
    controls.touches.two = ACTION.TOUCH_DOLLY_ROTATE
    controls.touches.three = ACTION.TOUCH_TRUCK
    controls.minDistance = 7
    controls.maxDistance = 90
    controls.minPolarAngle = 0.15
    controls.maxPolarAngle = 1.42 // ~81deg: never under the island
    // Library boundary clamp (no per-frame setLookAt fighting damping).
    controls.setBoundary(new THREE.Box3(
      new THREE.Vector3(-TARGET_BOX.x, TARGET_BOX.yMin, -TARGET_BOX.z),
      new THREE.Vector3(TARGET_BOX.x, TARGET_BOX.yMax, TARGET_BOX.z),
    ))
    controls.dollyToCursor = true
    controls.infinityDolly = false
    controls.truckSpeed = 2.2
    controls.rotateSpeed = 0.9
    // Start aimed at whatever the camera currently faces (home target on
    // first mount), so enabling earth mode never snaps the view.
    const forward = camera.getWorldDirection(new THREE.Vector3())
    const target = camera.position.clone().addScaledVector(forward, 18)
    target.x = clamp(target.x, -TARGET_BOX.x, TARGET_BOX.x)
    target.y = clamp(target.y, TARGET_BOX.yMin, TARGET_BOX.yMax)
    target.z = clamp(target.z, -TARGET_BOX.z, TARGET_BOX.z)
    controls.setTarget(target.x, target.y, target.z, false)

    const dom = gl.domElement
    // Cancel ONLY on real canvas input (target is the canvas itself).
    // HUD/drawer pointer events never reach these listeners, and the
    // controls are pinned to the canvas element below, so clicking a
    // pill cannot truck the camera or cancel its own flight.
    const onWheel = (event) => {
      if (event.target !== dom) return
      if (flight.current) cancelFlight()
      else notifyInteract(600)
    }
    dom.addEventListener('wheel', onWheel, { passive: true })
    const onPointerDown = (event) => {
      if (event.target === dom) cancelFlight()
    }
    dom.addEventListener('pointerdown', onPointerDown)
    // Ctrl/meta + left-drag = tilt+orbit (trackpads have no right-drag).
    // Capture on window so the remap lands before controls read the
    // button action on pointerdown; restored on pointerup.
    const onKeyPointerDown = (event) => {
      if (event.target === dom && event.button === 0 && (event.ctrlKey || event.metaKey)) {
        controls.mouseButtons.left = ACTION.ROTATE
      }
    }
    const onPointerUp = () => { controls.mouseButtons.left = ACTION.TRUCK }
    window.addEventListener('pointerdown', onKeyPointerDown, true)
    window.addEventListener('pointerup', onPointerUp)
    return () => {
      dom.removeEventListener('wheel', onWheel)
      dom.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointerdown', onKeyPointerDown, true)
      window.removeEventListener('pointerup', onPointerUp)
    }
  }, [camera, gl, notifyInteract, cancelFlight])

  // Consume fly requests (HUD pills, Reset, landmark click/double-click)
  // via a store subscription so a request can never be missed by effect
  // ordering, plus an initial check for a request made before mount.
  useEffect(() => {
    const startFlight = (request) => {
      const controls = controlsRef.current
      if (!controls || !request || request.nonce === lastNonce.current) return
      lastNonce.current = request.nonce
      const view = request.view || ZONE_VIEWS[request.zone] || ZONE_VIEWS.home
      const toTarget = new THREE.Vector3(...view.target)
      const toPos = new THREE.Vector3(...view.pos)
      if (request.point) {
        // Frame the double-clicked point from the current viewing side.
        toTarget.set(
          clamp(request.point[0], -TARGET_BOX.x, TARGET_BOX.x),
          clamp(request.point[1], 0.5, 14),
          clamp(request.point[2], -TARGET_BOX.z, TARGET_BOX.z),
        )
        const dir = camera.position.clone().sub(toTarget)
        dir.y = 0
        if (dir.lengthSq() < 0.01) dir.set(0, 0, 1)
        dir.normalize()
        const dist = clamp(camera.position.distanceTo(toTarget) * 0.55, 11, 20)
        toPos.copy(toTarget).addScaledVector(dir, dist)
        toPos.y = Math.min(toTarget.y + dist * 0.55, 30)
      }
      const fromPos = camera.position.clone()
      const fromTarget = controls.getTarget(new THREE.Vector3())
      const travel = fromPos.distanceTo(toPos)
      flight.current = {
        t: 0,
        duration: clamp(1.5 + travel * 0.018, 1.7, 2.3), // ~2.2s cross-island
        lift: clamp(travel * 0.35, 2.5, 16),
        fromPos, fromTarget, toPos, toTarget,
      }
      // User controls off during the flight: their damping/update can
      // never fight or snap back the arc. Canvas pointer/wheel still
      // cancels instantly via cancelFlight above.
      controls.enabled = false
    }
    startFlight(useGameStore.getState().flyRequest)
    return useGameStore.subscribe((state, prev) => {
      if (state.flyRequest && state.flyRequest !== prev.flyRequest) {
        startFlight(state.flyRequest)
      }
    })
  }, [camera])

  const scratch = useMemo(() => ({
    pos: new THREE.Vector3(), target: new THREE.Vector3(),
  }), [])
  // drei CameraControls updates at frame priority -1, so this runs after
  // it and can override with the flight arc / target clamp.
  useFrame((_, dtRaw) => {
    const controls = controlsRef.current
    if (!controls) return
    const dt = Math.min(dtRaw, 0.05)
    const active = flight.current
    if (active) {
      active.t += dt / active.duration
      const k = smoothstep(active.t)
      scratch.pos.lerpVectors(active.fromPos, active.toPos, k)
      scratch.pos.y += Math.sin(k * Math.PI) * active.lift // parabolic arc
      scratch.target.lerpVectors(active.fromTarget, active.toTarget, k)
      // Drive the camera directly (guaranteed to move), then sync the
      // controls' internal spherical/target so handing control back at
      // the end of the flight does not snap.
      camera.position.copy(scratch.pos)
      camera.lookAt(scratch.target)
      controls.setLookAt(
        scratch.pos.x, scratch.pos.y, scratch.pos.z,
        scratch.target.x, scratch.target.y, scratch.target.z, false,
      )
      controls.update(0)
      if (active.t >= 1) {
        flight.current = null
        controls.enabled = true
        // Camera settled on a monitor: now (and only now) mount its iframe.
        const store = useGameStore.getState()
        if (store.liveMonitor?.phase === 'flying') {
          store.setLiveMonitor({ ...store.liveMonitor, phase: 'live' })
        }
      }
      return
    }
    // Target clamping is the controls' own setBoundary (configured above);
    // no per-frame setLookAt here — that fought damping and jittered.
  })

  // domElement pinned to the canvas: HUD pills/drawer (siblings of the
  // canvas wrap) can never truck/orbit the camera or cancel a flight.
  return <CameraControls ref={controlsRef} makeDefault domElement={gl.domElement} />
}

/* Invisible per-zone click targets (earth mode only). Single click
 * flies to the zone view; double-click flies to the clicked point.
 * Drags (e.delta > 6px) and rays through monitors/coworkers/skills
 * are ignored so orbiting and selection keep working. */
function ZoneHitPlanes({ onZoneClick }) {
  const requestFly = useGameStore((state) => state.requestFly)
  const raycaster = useThree((state) => state.raycaster)
  // Hit planes live on layer 1: raycast-only, never rendered, and kept
  // out of the ContactShadows depth pass (its camera sees layer 0).
  useEffect(() => {
    raycaster.layers.enable(1)
    return () => raycaster.layers.disable(1)
  }, [raycaster])
  const handlers = (zone) => ({
    onClick: (event) => {
      if (event.delta > 6 || hitsInteractive(event)) return
      event.stopPropagation()
      requestFly(zone)
      onZoneClick?.(zone)
    },
    onDoubleClick: (event) => {
      if (hitsInteractive(event)) return
      event.stopPropagation()
      requestFly(zone, event.point.toArray())
      onZoneClick?.(zone)
    },
  })
  return (
    <group>
      {GAME_ZONES.map((zone) => {
        const [cx, cz] = ZONE_CENTERS[zone]
        const [width, depth, height] = ZONE_HIT[zone]
        const material = (
          <meshBasicMaterial transparent opacity={0} depthWrite={false}
            colorWrite={false} side={THREE.DoubleSide} />
        )
        return (
          <group key={zone} {...handlers(zone)}>
            <mesh ref={(mesh) => mesh?.layers.set(1)}
              position={[cx, 0.18, cz]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[width, depth]} />
              {material}
            </mesh>
            <mesh ref={(mesh) => mesh?.layers.set(1)}
              position={[cx, height / 2, cz - depth / 2 + 1]}>
              <planeGeometry args={[width, height]} />
              {material}
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

/* Cinematic post, pass order SMAA -> Bloom -> Vignette -> ToneMapping
 * (ACES last, so SMAA/Vignette never work on LDR-clamped data and
 * highlight edges stop shimmering). multisampling 0 — MSAA in the
 * composer blinked on some Windows/Intel drivers; SMAA restores edge
 * AA. HalfFloat buffer is explicit: HDR values above 1.0 must survive
 * to the Bloom threshold (an 8-bit buffer would clamp them away).
 * Renderer stays NoToneMapping while the composer is mounted, so ACES
 * runs exactly once — here as an effect, in RendererTuning when off. */
function CinematicEffects({ quality, enabled }) {
  if (!enabled) return null
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}
      frameBufferType={THREE.HalfFloatType}>
      <SMAA />
      <Bloom mipmapBlur intensity={0.5} luminanceThreshold={1.6}
        luminanceSmoothing={0.45} radius={0.75} />
      <Vignette offset={0.22} darkness={0.62} eskil={false} />
      {/* mode 6 = ToneMappingMode.ACES_FILMIC (default is AGX) */}
      <ToneMapping mode={6} />
    </EffectComposer>
  )
}

/* Local image-based lighting: Lightformers baked into a tiny cubemap,
 * no external HDR fetch. Keyed by dark so the bake refreshes on toggle. */
function StudioEnvironment({ dark }) {
  return (
    <Environment key={dark ? 'dark' : 'light'} resolution={128} frames={1}
      environmentIntensity={dark ? 0.5 : 0.35}>
      <color attach="background" args={[dark ? '#0B241C' : '#DFF2DF']} />
      <Lightformer form="rect" intensity={dark ? 1.7 : 2.2} color="#FFF3D6"
        position={[0, 10, 2]} rotation={[Math.PI / 2, 0, 0]} scale={[12, 12, 1]} />
      <Lightformer form="rect" intensity={dark ? 1.3 : 0.9} color="#D6F35B"
        position={[-11, 4, 0]} rotation={[0, Math.PI / 2, 0]} scale={[9, 4, 1]} />
      <Lightformer form="rect" intensity={dark ? 1.05 : 0.8} color="#C9A86A"
        position={[11, 3, -5]} rotation={[0, -Math.PI / 2.4, 0]} scale={[9, 4, 1]} />
      <Lightformer form="circle" intensity={dark ? 0.9 : 0.65} color="#9FE870"
        position={[0, 6, -12]} scale={[6, 6, 1]} />
      <Lightformer form="rect" intensity={dark ? 0.55 : 1.0} color="#EFFFF2"
        position={[0, 2, 14]} rotation={[0, Math.PI, 0]} scale={[12, 5, 1]} />
    </Environment>
  )
}

function Scene({ projects, demos, services, skills, timeline, coworkers, lang, dark, filter, quality, earthMode, effectsEnabled, onSelectProject, onSelectCoworker, onZoneClick, onUserInteract, onFps }) {
  const items = useMemo(() => projectItems(projects, demos), [projects, demos])
  // Mutable per-frame state shared by rover + camera (no React re-renders).
  const shared = useMemo(() => ({
    roverPos: new THREE.Vector3(0, 0, 24),
    heading: Math.PI, // facing -z, into the island
    camYaw: Math.PI,
  }), [])
  const sparkleCount = quality === 'high' ? 150 : quality === 'medium' ? 85 : 36
  const goldCount = quality === 'high' ? 55 : quality === 'medium' ? 28 : 0
  return (
    <>
      <color attach="background" args={[dark ? '#0A2A1F' : '#CDEBD2']} />
      {/* Emerald fog: starts past the island edge so zones stay crisp,
       * satellite islets and the sea disc melt into the horizon. */}
      <fog attach="fog" args={[dark ? '#0A2A1F' : '#CDEBD2', 54, 128]} />
      <SkyDome dark={dark} quality={quality} />
      <RendererTuning dark={dark} quality={quality} effectsEnabled={effectsEnabled} />
      <StudioEnvironment dark={dark} />
      <FpsGovernor onFps={onFps} />
      <hemisphereLight args={[dark ? '#9FD8B4' : '#EFFFF2', dark ? '#0D2C20' : '#7FAE86', dark ? 0.6 : 0.95]} />
      <ambientLight intensity={dark ? 0.16 : 0.34} />
      {/* Key light — the only shadow caster, high quality only, small map,
       * tight frustum; casters are the big forms (trees instanced, towers,
       * monitors, rover), never labels/glow/sprites. */}
      <directionalLight
        position={[24, 34, 18]}
        intensity={dark ? 1.65 : 2.6}
        color={dark ? '#FFE9BE' : '#FFF6E0'}
        castShadow={quality === 'high'}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-36}
        shadow-camera-right={36}
        shadow-camera-top={36}
        shadow-camera-bottom={-36}
        shadow-camera-near={6}
        shadow-camera-far={95}
        shadow-bias={-0.0002}
        shadow-normalBias={0.06}
      />
      {/* Rim/back light from the north-west so silhouettes separate from
       * the fog; no shadows, dropped entirely on low. */}
      {quality !== 'low' && (
        <directionalLight
          position={[-26, 15, -28]}
          intensity={dark ? 0.9 : 0.55}
          color={dark ? '#9FE870' : GOLD}
        />
      )}
      {/* Floating particles: fine lime motes + slower gold dust */}
      <Sparkles
        renderOrder={6}
        count={sparkleCount}
        scale={[76, 20, 76]}
        position={[0, 8, 0]}
        size={dark ? 3.2 : 2.2}
        speed={0.32}
        color={dark ? LIME : GOLD}
        opacity={dark ? 0.75 : 0.5}
      />
      {goldCount > 0 && (
        <Sparkles
          renderOrder={6}
          count={goldCount}
          scale={[62, 14, 62]}
          position={[0, 5.5, 0]}
          size={5.2}
          speed={0.16}
          color={GOLD}
          opacity={dark ? 0.5 : 0.35}
        />
      )}
      <Island dark={dark} quality={quality} />
      <HomeGate lang={lang} dark={dark} quality={quality} />
      <ProjectsPlaza items={items} lang={lang} dark={dark} quality={quality} filter={filter} onSelectProject={onSelectProject} onZoneClick={onZoneClick} />
      <ServicesBays services={services} lang={lang} dark={dark} quality={quality} />
      <SkillsReactor skills={skills} lang={lang} dark={dark} quality={quality} />
      <JourneyBridge timeline={timeline} lang={lang} dark={dark} quality={quality} />
      <TeamLounge coworkers={coworkers} lang={lang} dark={dark} onSelectCoworker={onSelectCoworker} onZoneClick={onZoneClick} />
      <BlogKiosk lang={lang} dark={dark} quality={quality} />
      <ContactTower lang={lang} dark={dark} quality={quality} />
      <Rover items={items} shared={shared} dark={dark} quality={quality} />
      {earthMode ? (
        <>
          <ZoneHitPlanes onZoneClick={onZoneClick} />
          <EarthCamera onUserInteract={onUserInteract} />
        </>
      ) : (
        <CameraRig shared={shared} />
      )}
      <CinematicEffects quality={quality} enabled={effectsEnabled} />
      {/* Medium has no shadow map, so a cheap 256px contact-shadow pass
       * grounds the rover/buildings; high uses real shadows, low neither. */}
      {quality === 'medium' && (
        <ContactShadows key={dark ? 'dark' : 'light'} frames={1} position={[0, 0.025, 0]} scale={78} far={16} blur={2.6} opacity={dark ? 0.36 : 0.26} resolution={256} color="#04150E" />
      )}
    </>
  )
}

export default function World3D({
  projects = [],
  demos = [],
  services = [],
  skills = [],
  timeline = [],
  coworkers = [],
  lang = 'en',
  dark = true,
  filter = 'all',
  earthMode = true,
  onSelectProject,
  onSelectCoworker,
  onZoneClick,
  onUserInteract,
}) {
  const quality = useGameStore((s) => s.quality)
  // Mirror earthMode into the store (scene components read it there) and
  // fly to the current zone whenever earth mode (re)activates.
  useEffect(() => {
    const store = useGameStore.getState()
    store.setEarthMode(earthMode)
    store.setExploring(earthMode)
    if (earthMode) store.requestFly(store.zone)
  }, [earthMode])
  // Postprocessing gate: high always, medium only on fine-pointer /
  // wider screens, low never.
  // Synchronous first value so effectsEnabled (and therefore the
  // Canvas antialias/toneMapping creation flags) is right frame 1.
  const [coarseMobile, setCoarseMobile] = useState(() => (
    typeof window !== 'undefined'
    && (window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 820)
  ))
  useEffect(() => {
    const check = () => setCoarseMobile(
      window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 820,
    )
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])
  const effectsEnabled = quality === 'high' || (quality === 'medium' && !coarseMobile)
  const dprCap = quality === 'high' ? 1.75 : quality === 'medium' ? 1.5 : 1.25
  const [dpr, setDpr] = useState(dprCap)
  const dprRef = useRef(dprCap)
  const fpsState = useRef({ low: 0, high: 0, lastChange: 0 })
  useEffect(() => {
    dprRef.current = dprCap
    setDpr(dprCap)
    fpsState.current = { low: 0, high: 0, lastChange: 0 }
  }, [dprCap])
  // Adaptive DPR: step down 0.25 after two slow 2s windows, step back up
  // only after three fast ones, never above the quality cap or below 1.
  const lastInteract = useRef(0)
  const wrapRef = useRef(null)
  useEffect(() => {
    const wrap = wrapRef.current
    if (!wrap) return undefined
    let dragging = false
    const mark = () => { lastInteract.current = performance.now() }
    const down = () => { dragging = true; mark() }
    const move = () => { if (dragging) mark() }
    const up = () => { dragging = false; mark() }
    wrap.addEventListener('pointerdown', down)
    wrap.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    wrap.addEventListener('wheel', mark, { passive: true })
    const unsub = useGameStore.subscribe((state, prev) => {
      if (state.flyRequest && state.flyRequest !== prev.flyRequest) {
        lastInteract.current = performance.now() + 2600 // whole flight + settle
      }
    })
    return () => {
      wrap.removeEventListener('pointerdown', down)
      wrap.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      wrap.removeEventListener('wheel', mark)
      unsub()
    }
  }, [])
  const handleFps = useCallback((fps) => {
    const state = fpsState.current
    const now = performance.now()
    // Never resize the WebGL buffer mid-drag/flight (visible blink):
    // DPR steps only after 2.5s of camera idle.
    if (now - lastInteract.current < 2500) return
    if (now - state.lastChange < 4000) return
    if (fps < 45) { state.low += 1; state.high = 0 } else if (fps > 58) { state.high += 1; state.low = 0 } else { state.low = 0; state.high = 0 }
    if (state.low >= 2 && dprRef.current > 1) {
      dprRef.current = Math.max(1, dprRef.current - 0.25)
      state.low = 0
      state.lastChange = now
      setDpr(dprRef.current)
    } else if (state.high >= 3 && dprRef.current < dprCap) {
      dprRef.current = Math.min(dprCap, dprRef.current + 0.25)
      state.high = 0
      state.lastChange = now
      setDpr(dprRef.current)
    }
  }, [dprCap])
  return (
    <div ref={wrapRef} style={{ width: '100%', height: '100%' }}>
    <Canvas
      dpr={dpr}
      gl={{
        // Canvas MSAA only helps when the composer is off (SMAA covers
        // edges when it is on); both together flickered on some
        // Windows/Intel drivers. Tone mapping likewise starts in its
        // final mode — no frame-1 double-tonemap switch.
        antialias: !effectsEnabled,
        powerPreference: 'high-performance',
        toneMapping: effectsEnabled ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping,
        outputColorSpace: THREE.SRGBColorSpace,
      }}
      camera={{ position: ZONE_VIEWS.home.pos, fov: 45, near: 0.7, far: 240 }}
      shadows={quality === 'high' ? 'soft' : false}
      onCreated={({ gl }) => {
        maxAnisotropy = gl.capabilities.getMaxAnisotropy()
        gl.toneMapping = effectsEnabled ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = dark ? 1.14 : 1.02
        gl.outputColorSpace = THREE.SRGBColorSpace
        gl.setClearColor(dark ? '#0A2A1F' : '#CDEBD2')
      }}
      style={{ width: '100%', height: '100%', touchAction: 'none' }}
    >
      <Suspense fallback={null}>
        <Scene
          projects={projects}
          demos={demos}
          services={services}
          skills={skills}
          timeline={timeline}
          coworkers={coworkers}
          lang={lang}
          dark={dark}
          filter={filter}
          quality={quality}
          earthMode={earthMode}
          effectsEnabled={effectsEnabled}
          onFps={handleFps}
          onSelectProject={onSelectProject}
          onSelectCoworker={onSelectCoworker}
          onZoneClick={onZoneClick}
          onUserInteract={onUserInteract}
        />
      </Suspense>
    </Canvas>
    </div>
  )
}
