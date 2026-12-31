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
  concrete: '#C9C4B8',
  charcoal: '#1B2029',
  smokedGlass: '#112030',
  asphalt: '#1F2329',
  limestone: '#D8D4C9',
  interiorWarm: '#FFD8A0',
  lime: '#D6F35B',
  gold: '#C9A86A',
  shrub: '#2C4634',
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
  speckle(ctx, w, h, 5200, ['#B8B2A4', '#D8D4C9', '#C2BCAE', '#E2DED2'])
  /* formwork panel seams */
  ctx.strokeStyle = 'rgba(27,32,41,0.28)'
  ctx.lineWidth = 2
  ctx.strokeRect(1, 1, w - 2, h - 2)
  ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke()
}, [2, 2])

export const asphaltTexture = () => canvasTexture('campus-asphalt', 512, 512, (ctx, w, h) => {
  ctx.fillStyle = PALETTE.asphalt
  ctx.fillRect(0, 0, w, h)
  speckle(ctx, w, h, 9000, ['#2A2F36', '#171B21', '#333943', '#232830'], 13)
}, [10, 10])

export const paversTexture = () => canvasTexture('campus-pavers', 512, 512, (ctx, w, h) => {
  ctx.fillStyle = PALETTE.limestone
  ctx.fillRect(0, 0, w, h)
  speckle(ctx, w, h, 4200, ['#C4BFAF', '#E6E2D6', '#BDB7A6', '#DCD8CA'], 21)
  /* 2x2 large-format paver joints, soft contrast (no moire grout) */
  ctx.strokeStyle = 'rgba(90,88,80,0.35)'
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
    grad.addColorStop(0, '#FFE9C0')
    grad.addColorStop(0.5, '#FFD79A')
    grad.addColorStop(1, '#C98F52')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)
    let s = 31 + variant * 17
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
    /* ceiling light strips */
    for (let i = 0; i < 4; i += 1) {
      const x = 36 + i * 122 + rnd() * 18
      const glow = ctx.createRadialGradient(x + 40, 26, 2, x + 40, 26, 86)
      glow.addColorStop(0, 'rgba(255,240,210,0.95)')
      glow.addColorStop(1, 'rgba(255,216,160,0)')
      ctx.fillStyle = glow
      ctx.fillRect(x - 50, 0, 180, 120)
      ctx.fillStyle = '#FFE9C4'
      ctx.fillRect(x, 20, 80, 5)
    }
    /* room variation: some bays dark, some cool-white (reference) */
    for (let i = 0; i < 6; i += 1) {
      const r = rnd()
      if (r < 0.22) { ctx.fillStyle = 'rgba(24,34,48,0.88)'; ctx.fillRect(i * 86, 0, 82, h) }
      else if (r < 0.42) { ctx.fillStyle = 'rgba(214,232,248,0.55)'; ctx.fillRect(i * 86, 0, 82, h) }
      ctx.fillStyle = 'rgba(40,30,18,0.55)'; ctx.fillRect(i * 86 + 82, 0, 4, h)
    }
    /* desks + monitors */
    for (let i = 0; i < 5; i += 1) {
      const x = 24 + i * 100 + rnd() * 22
      const deskY = h - 58 - rnd() * 14
      ctx.fillStyle = 'rgba(20,14,8,0.9)'
      ctx.fillRect(x, deskY, 78, 7)
      ctx.fillRect(x + 6, deskY + 7, 6, h - deskY)
      ctx.fillRect(x + 66, deskY + 7, 6, h - deskY)
      ctx.fillStyle = rnd() > 0.35 ? 'rgba(190,218,240,0.9)' : 'rgba(255,216,160,0.85)'
      ctx.fillRect(x + 16, deskY - 34, 44, 28)
      ctx.fillStyle = 'rgba(17,32,48,0.85)'
      ctx.fillRect(x + 19, deskY - 31, 38, 22)
    }
    /* floor sheen */
    ctx.fillStyle = 'rgba(255,216,160,0.10)'
    ctx.fillRect(0, h - 26, w, 26)
  },
)



/* Soft layered leaf-cluster card (alpha) for tree canopies/shrubs —
 * replaces faceted icosahedron balls. Overlapping radial leaf blobs
 * with warm rim flecks; alphaTest keeps it flicker-free. */
export const leafClusterTexture = () => canvasTexture('campus-leaf-cluster', 256, 256, (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h)
  let s = 53
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
  const tones = ['#24402E', '#2E5238', '#3A6544', '#4A7A50', '#5E8A58']
  for (let i = 0; i < 260; i += 1) {
    const a = rnd() * Math.PI * 2
    const r = Math.pow(rnd(), 0.6) * 104
    const x = 128 + Math.cos(a) * r
    const y = 128 + Math.sin(a) * r * 0.92
    const rad = 9 + rnd() * 20
    const g = ctx.createRadialGradient(x, y, 1, x, y, rad)
    const tone = tones[Math.floor(rnd() * tones.length)]
    g.addColorStop(0, tone)
    g.addColorStop(1, 'rgba(36,64,46,0)')
    ctx.fillStyle = g
    ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill()
  }
  for (let i = 0; i < 90; i += 1) {
    const a = rnd() * Math.PI * 2
    const r = 40 + rnd() * 78
    ctx.fillStyle = rnd() > 0.6 ? 'rgba(255,216,160,0.5)' : 'rgba(160,200,150,0.55)'
    ctx.beginPath()
    ctx.ellipse(128 + Math.cos(a) * r, 128 + Math.sin(a) * r * 0.9, 3 + rnd() * 5, 2 + rnd() * 3, a, 0, Math.PI * 2)
    ctx.fill()
  }
})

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
  concrete: (repeat = [3, 2]) => pbrSet('concrete', repeat, concreteTexture, '#FFF3DF', 0.9),
  charcoalMetal: { color: PALETTE.charcoal, roughness: 0.42, metalness: 0.72 },
  smokedGlass: (dark) => ({
    color: '#1C364E',
    roughness: 0.06, metalness: 0.2,
    envMapIntensity: dark ? 2.4 : 1.4,
    transparent: true, opacity: dark ? 0.3 : 0.34,
  }),
  asphalt: (repeat = [14, 14]) => ({ ...pbrSet('asphalt', repeat, asphaltTexture, '#C7D2DE', 0.5), metalness: 0.08, envMapIntensity: 1.5 }),
  pavers: (repeat = [18, 18]) => pbrSet('pavers', repeat, paversTexture, '#FFFFFF', 0.88),
  limestoneTrim: { color: PALETTE.limestone, roughness: 0.8, metalness: 0.02 },
  goldTrim: { color: PALETTE.gold, roughness: 0.38, metalness: 0.8 },
  shrub: { color: PALETTE.shrub, roughness: 0.95, metalness: 0 },
  trunk: { color: PALETTE.trunk, roughness: 0.92, metalness: 0 },
  solarPanel: { color: '#16283C', roughness: 0.22, metalness: 0.55, envMapIntensity: 1.2 },
  hvac: { color: '#767C84', roughness: 0.6, metalness: 0.45 },
}
