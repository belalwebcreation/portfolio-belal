import * as THREE from 'three'

/*
 * Campus materials — 90/10 colour rule.
 * 90% neutral architecture, 10% brand accent (lime/gold only on the
 * fascia logo, active/selected states and a hairline canopy edge).
 * No neon strips anywhere.
 *
 * Ground/architecture maps are real CC0 1K PBR sets (Poly Haven,
 * see docs/CAMPUS-ASSETS.md) in public/textures/{concrete,asphalt,
 * pavers}/ albedo+normal+roughness WebP, loaded same-origin. If a
 * file is missing the procedural canvas texture below is swapped in
 * on load error, so the campus never renders black.
 */

export const PALETTE = {
  concrete: '#8E948F',
  charcoal: '#1B2320',
  smokedGlass: '#10211C',
  asphalt: '#1F2422',
  limestone: '#B4B6AE',
  interiorWarm: '#FFD8A0',
  lime: '#D6F35B',
  gold: '#C9A86A',
  shrub: '#2E4A38',
  trunk: '#4A3B2E',
}

const cache = {}

function canvasTexture(key, w, h, draw, repeat = [1, 1]) {
  if (cache[key]) return cache[key]
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'), w, h)
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeat[0], repeat[1])
  tex.anisotropy = 8
  tex.colorSpace = THREE.SRGBColorSpace
  cache[key] = tex
  return tex
}

/* Deterministic speckle so textures are stable between loads. */
function speckle(ctx, w, h, count, tones, seed = 7) {
  let s = seed
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
  for (let i = 0; i < count; i += 1) {
    ctx.fillStyle = tones[Math.floor(rnd() * tones.length)]
    ctx.globalAlpha = 0.05 + rnd() * 0.12
    ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 3)
  }
  ctx.globalAlpha = 1
}

export const concreteTexture = () => canvasTexture('campus-concrete', 512, 512, (ctx, w, h) => {
  ctx.fillStyle = PALETTE.concrete
  ctx.fillRect(0, 0, w, h)
  speckle(ctx, w, h, 5200, ['#7C837E', '#9EA49E', '#868D87', '#A8AEA6'])
  /* formwork panel seams */
  ctx.strokeStyle = 'rgba(27,35,32,0.28)'
  ctx.lineWidth = 2
  ctx.strokeRect(1, 1, w - 2, h - 2)
  ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke()
}, [2, 2])

export const asphaltTexture = () => canvasTexture('campus-asphalt', 512, 512, (ctx, w, h) => {
  ctx.fillStyle = PALETTE.asphalt
  ctx.fillRect(0, 0, w, h)
  speckle(ctx, w, h, 9000, ['#2A302D', '#171C1A', '#333A36', '#232926'], 13)
}, [10, 10])

export const paversTexture = () => canvasTexture('campus-pavers', 512, 512, (ctx, w, h) => {
  ctx.fillStyle = PALETTE.limestone
  ctx.fillRect(0, 0, w, h)
  speckle(ctx, w, h, 4200, ['#A6A89E', '#C2C4BA', '#9FA196', '#BABCAE'], 21)
  /* 2x2 large-format paver joints, soft contrast (no moire grout) */
  ctx.strokeStyle = 'rgba(70,76,70,0.35)'
  ctx.lineWidth = 3
  ctx.strokeRect(1, 1, w - 2, h - 2)
  ctx.beginPath()
  ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h)
  ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2)
  ctx.stroke()
}, [16, 16])

/*
 * Warm lit office interior card — parallax fake behind the smoked
 * glass (no transmission, no shimmer): ceiling light strips, desk
 * silhouettes and monitor glows at 2700-3200K.
 */
export const interiorTexture = (variant = 0) => canvasTexture(
  `campus-interior-${variant}`, 512, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h)
    grad.addColorStop(0, '#3A2E20')
    grad.addColorStop(0.55, '#57432C')
    grad.addColorStop(1, '#2C2115')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)
    let s = 31 + variant * 17
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
    /* ceiling light strips */
    for (let i = 0; i < 4; i += 1) {
      const x = 36 + i * 122 + rnd() * 18
      const glow = ctx.createRadialGradient(x + 40, 26, 2, x + 40, 26, 86)
      glow.addColorStop(0, 'rgba(255,216,160,0.85)')
      glow.addColorStop(1, 'rgba(255,216,160,0)')
      ctx.fillStyle = glow
      ctx.fillRect(x - 50, 0, 180, 120)
      ctx.fillStyle = '#FFE9C4'
      ctx.fillRect(x, 20, 80, 5)
    }
    /* desks + monitors */
    for (let i = 0; i < 5; i += 1) {
      const x = 24 + i * 100 + rnd() * 22
      const deskY = h - 58 - rnd() * 14
      ctx.fillStyle = 'rgba(20,14,8,0.9)'
      ctx.fillRect(x, deskY, 78, 7)
      ctx.fillRect(x + 6, deskY + 7, 6, h - deskY)
      ctx.fillRect(x + 66, deskY + 7, 6, h - deskY)
      ctx.fillStyle = rnd() > 0.35 ? 'rgba(190,225,205,0.9)' : 'rgba(255,216,160,0.85)'
      ctx.fillRect(x + 16, deskY - 34, 44, 28)
      ctx.fillStyle = 'rgba(16,33,28,0.85)'
      ctx.fillRect(x + 19, deskY - 31, 38, 22)
    }
    /* floor sheen */
    ctx.fillStyle = 'rgba(255,216,160,0.10)'
    ctx.fillRect(0, h - 26, w, 26)
  },
)


/* CC0 PBR maps (docs/CAMPUS-ASSETS.md). Cloned per repeat scale;
 * image data is shared, so clones cost no extra download. */
const pbrCache = {}
function pbrTexture(set, kind, repeat, srgb, fallback) {
  const key = `${set}-${kind}-${repeat[0]}x${repeat[1]}`
  if (pbrCache[key]) return pbrCache[key]
  const tex = new THREE.TextureLoader().load(
    `/textures/${set}/${kind}.webp`,
    undefined,
    undefined,
    () => { // missing asset -> procedural fallback, never black
      const fb = fallback()
      tex.image = fb.image
      tex.needsUpdate = true
    },
  )
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeat[0], repeat[1])
  tex.anisotropy = 8
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace
  pbrCache[key] = tex
  return tex
}
function pbrSet(set, repeat, fallback, tint, roughness = 1) {
  return {
    map: pbrTexture(set, 'albedo', repeat, true, fallback),
    normalMap: pbrTexture(set, 'normal', repeat, false, fallback),
    roughnessMap: pbrTexture(set, 'roughness', repeat, false, fallback),
    color: tint, roughness, metalness: 0.02,
  }
}

/* Shared material props (spread onto meshStandard/PhysicalMaterial). */
export const MAT = {
  concrete: (repeat = [3, 2]) => pbrSet('concrete', repeat, concreteTexture, '#B9BEB6', 0.92),
  charcoalMetal: { color: PALETTE.charcoal, roughness: 0.42, metalness: 0.72 },
  smokedGlass: (dark) => ({
    color: PALETTE.smokedGlass,
    roughness: 0.1, metalness: 0.15,
    envMapIntensity: dark ? 1.5 : 1.1,
    transparent: true, opacity: dark ? 0.82 : 0.68,
  }),
  asphalt: (repeat = [14, 14]) => pbrSet('asphalt', repeat, asphaltTexture, '#8B938C', 0.98),
  pavers: (repeat = [18, 18]) => pbrSet('pavers', repeat, paversTexture, '#CFCFC2', 0.94),
  limestoneTrim: { color: PALETTE.limestone, roughness: 0.8, metalness: 0.02 },
  goldTrim: { color: PALETTE.gold, roughness: 0.38, metalness: 0.8 },
  shrub: { color: PALETTE.shrub, roughness: 0.95, metalness: 0, flatShading: true },
  trunk: { color: PALETTE.trunk, roughness: 0.92, metalness: 0 },
  solarPanel: { color: '#16262E', roughness: 0.22, metalness: 0.55, envMapIntensity: 1.2 },
  hvac: { color: '#6E7672', roughness: 0.6, metalness: 0.45 },
}
