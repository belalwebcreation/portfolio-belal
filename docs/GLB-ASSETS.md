# GLB asset slots — BelalWebCreation earth island

Drop a `.glb` into `public/models/` with the exact filename below, add its name (without `.glb`) to `public/models/manifest.json` (`{"models": ["pine-tree"], "draco": false}`; set `"draco": true` only when the local decoder is in `public/draco/`), and it
replaces its procedural counterpart automatically on next page load. No
code change, no registration. If the file is absent (or corrupt), the
procedural version renders exactly as today.

| File | Replaces | Instances | Size budget |
| --- | --- | --- | --- |
| `public/models/island-base.glb` | Island grass top + rim + soil band + rocky underside | 1 | 2.0–3.0 MB |
| `public/models/arch-gate.glb` | Home Gate pillars + beam (sign label, gem, portrait stay) | 1 | 0.6–1.0 MB |
| `public/models/monitor-pedestal.glb` | Project monitor pedestal + neck (screen stays) | 12 clones | 0.3–0.5 MB |
| `public/models/pine-tree.glb` | All 18 procedural trees | 18 clones | 0.4–0.7 MB |
| `public/models/contact-tower.glb` | Contact tower base/shaft/rings/windows/beacon (label + sign stay) | 1 | 0.8–1.2 MB |
| **Total** | | | **4–8 MB for all five** |

## Scene conventions (read this before modelling)

- 1 unit ≈ 1 m. **Y is up, island top surface is `y = 0`**, island
  radius is **36** (diameter 72). `+Z` is south (Home Gate, camera
  start), `-Z` north (Blog/Contact), `+X` east (Services/Team),
  `-X` west (Projects/Journey).
- **Front of every model faces `+Z`** in the scene. In Blender that
  means facing the viewer in Front view (`-Y`); the glTF exporter
  converts to Y-up / `+Z`-front automatically.
- Origin is at **ground centre** of the model (the point that sits on
  `y = 0`), except `island-base`, whose origin is the island centre at
  top-surface height. Apply all transforms (location/rotation/scale)
  before export; the loader adds no scale or rotation of its own
  (except per-tree scale 0.8–1.3 and yaw for `pine-tree`).
- Palette: emerald `#173B2F`, deep green `#0B241C`, lime `#D6F35B`
  (emissive accents), gold `#C9A86A` (metal trim), cream `#F4EFE3`.
  Style: stylized-realistic PBR, clean bevels, readable silhouette at
  20–90 units camera distance. **No text, logos, people, ground plane,
  backdrop or sky in any model** — all labels are procedural and stay.
- The loader forces `castShadow` + `receiveShadow` on every mesh.

## How the loader picks models up

`GlbSlot` in `src/game/World3D.jsx` HEAD-probes `/models/{name}.glb`
once per page load (promise cached, shared by all instances). Because
the SPA fallback (`public/_redirects`: `/* /index.html 200`) answers
200 `text/html` for missing files, a model only counts as present when
the response content type is `model/gltf-binary` or
`application/octet-stream` — make sure the host serves `.glb` with one
of those (Cloudflare Pages does). While probing/loading, and forever
if absent or corrupt (error boundary), the procedural fallback shows;
there is no retry loop. Scenes are cloned per instance, so pedestals
and pines share one download. After adding a file, hard-refresh once
(the probe result is cached for the page lifetime only).

Compression support:

- **Meshopt** (`EXT_meshopt_compression`): decoder is bundled locally,
  always works. **Preferred.**
- **Draco** (`KHR_draco_mesh_compression`): enabled only if a local
  decoder exists at `public/draco/draco_decoder.wasm` (the loader
  probes it; drei's default CDN decoder is deliberately not used — no
  external fetches). To enable, copy `draco_decoder.js`,
  `draco_decoder.wasm` and `draco_wasm_wrapper.js` from
  `node_modules/three/examples/jsm/libs/draco/gltf/` to `public/draco/`.
  A Draco model without the decoder fails to load and the procedural
  fallback stays.
- **Textures**: WebP (`EXT_texture_webp`) works. KTX2/Basis is **not**
  wired up (it needs transcoder files under `public/basis/` plus loader
  config) — do not ship KTX2 until that is added; use WebP.

## Export spec (all models)

- Format: glTF Binary (`.glb`), Y-up, no cameras/lights/animations.
- PBR maps: baseColor (sRGB), normal (tangent-space, OpenGL/+Y),
  metallicRoughness (roughness in G, metalness in B; occlusion may pack
  into R of the same texture), emissive (sRGB) where the model glows.
  For lime/gold glow to cross the Bloom threshold, export emissive
  strength 1.5–2.5 (`KHR_materials_emissive_strength`, Blender:
  Principled BSDF "Emission Strength") — plain emissive colour alone
  will look lit but not bloom.
- Texture size: island 2048, arch/tower 1024 (2048 only if budget
  allows), pedestal/pine 512–1024. One material/atlas per model where
  possible; merge static meshes into one (essential for pine/pedestal:
  18/12 clones × N meshes = draw calls).
- Optimize with gltf-transform (meshopt + WebP shown; swap
  `--compress draco` if you ship the decoder):

  ```bash
  npx @gltf-transform/cli optimize in.glb public/models/pine-tree.glb \
    --compress meshopt --texture-compress webp --texture-size 1024
  ```

- Tripo/Meshy settings: PBR textures on, highest texture resolution
  offered, then downscale in the optimize step. Remesh/decimate to the
  triangle target below. Symmetry ON for arch-gate, monitor-pedestal,
  contact-tower; OFF for island-base, pine-tree. Always finish in
  Blender: set exact dimensions/origin, flatten/clean, check front
  direction, apply transforms.

Negative prompt (all models, where supported):
`text, letters, logo, watermark, people, characters, ground plane,
backdrop, sky, blurry, noisy, cartoon, chibi, extra objects`

## Per-model briefs

### 1. `island-base.glb` — floating island body

- Scene placement: origin at island centre, top at `y = 0`, radius 36,
  underside tapering to about `y = -16.5`. Paths, zone pads, gold rim
  ring, trees, waterfalls and the sea disc are separate and stay — the
  model is only grass top + rim + soil band + rocky underside, so the
  **top must be a flat disc at y = 0** or pads/paths will float/sink.
- Tripo/Meshy prompt:
  > floating island diorama base, perfectly circular flat grassy top
  > plateau, sculpted rocky underside tapering to a soft point,
  > layered stone strata, emerald green grass, mossy rim rocks,
  > stylized realistic PBR game asset, clean silhouette, no buildings,
  > no trees, no text, centered, plain background
- Blender finish: scale to Ø72 × 16.5 high, flatten top vertices to
  `y = 0`, keep rim irregularity below the top edge. AI generators
  rarely produce a flat circular top — expect to rebuild the top disc
  and blend it into the generated underside.
- Budget: 40–60k triangles, 2048 textures, 2.0–3.0 MB.

### 2. `arch-gate.glb` — Home Gate arch

- Scene placement: group at `[0, 0, 20]`, front `+Z`. Procedural
  original: pillars 1.3×7.4×1.3 at `x = ±3.4`, beam 8.4×1.5×1.4
  centred `y = 7.9`, gold base cylinders Ø2.7×0.7, lime light strips
  on the pillar fronts. The "BelalWebCreation" sign plane stays at
  local `y = 7.9, z = 0.74` — keep the beam front face at `z ≤ 0.7`
  there so the sign does not z-fight or sink into the model. The
  floating gem at `y = 4.6` centre also stays: keep the arch opening
  clear.
- Tripo/Meshy prompt:
  > monumental gateway arch, two tall emerald stone pillars with gold
  > metal base rings, wide lintel beam, glowing lime green light
  > strips running up the front of each pillar, stylized realistic PBR
  > game asset, symmetrical, clean bevels, no text, no doors, centered,
  > plain background
- Budget: 8–15k triangles, 1024 textures, 0.6–1.0 MB. Overall size
  ≈ 8.4 wide × 8.65 high × 1.4 deep.

### 3. `monitor-pedestal.glb` — project monitor stand

- Scene placement: one clone under each of the 12 project monitors
  (plaza centred `[-15, 0, 9]`, each rotated to face south-ish). Screen
  (3.3×2.65, centre `y = 2.75`) stays procedural. Procedural original:
  pedestal box 1.5×1.05×0.9 at `y = 0.52`, gold neck cylinder Ø0.18
  up to `y = 1.7`. Model height must stay ≤ 1.7 and footprint
  ≤ 1.6×1.0 so it never clips the screen or neighbours.
- Tripo/Meshy prompt:
  > futuristic display pedestal stand, tapered emerald metal base,
  > slim gold neck post on top, subtle glowing lime accent line,
  > stylized realistic PBR game asset, symmetrical, no screen, no
  > monitor, no text, centered, plain background
- Budget: 2–4k triangles, **single merged mesh**, 512–1024 textures,
  0.3–0.5 MB (downloaded once, cloned 12×).

### 4. `pine-tree.glb` — island trees

- Scene placement: 18 clones at fixed tree positions, per-tree scale
  0.8–1.3 and random yaw. Model at scale 1 should be ≈ 4.8 high,
  canopy Ø ≈ 2.6, trunk visible below ~1.5. Solid sculpted foliage
  tiers match the scene; avoid alpha-card foliage (sorting/shadow
  artefacts at this scale).
- Tripo/Meshy prompt:
  > stylized realistic pine tree, layered dark emerald green foliage
  > tiers, straight brown trunk, dense sculpted canopy, PBR game
  > asset, single tree, no ground, no pot, no text, centered, plain
  > background
- Budget: 3–6k triangles, **single merged mesh**, 1024 textures,
  0.4–0.7 MB (downloaded once, cloned 18×).

### 5. `contact-tower.glb` — Contact Tower

- Scene placement: group at `[10, 0, -25]`, front `+Z`. Procedural
  original: base cylinder Ø6.6→5.2, height 1; tapered shaft Ø4.1→2.3,
  top at `y = 11.5`; glowing rings at `y = 3.2 / 6.4 / 9.4`; lit
  windows spiralling up; antenna + beacon sphere at `y = 13.15`. The
  label plane (4.4×1.8) stays at local `[0, 2.6, 2.35]` — keep the
  tower front below `y = 3.5` inside `z ≤ 2.2` so the label floats
  clear. Beacon pulse is procedural and is lost with a GLB (static
  emissive beacon instead — give it emissive strength ≥ 2 so it
  blooms).
- Tripo/Meshy prompt:
  > tapered emerald communications tower, gold and glowing lime rings
  > around the shaft, small lit windows spiralling upward, antenna
  > mast with glowing sphere beacon on top, stylized realistic PBR
  > game asset, symmetrical, no text, no ground, centered, plain
  > background
- Budget: 10–20k triangles, 1024–2048 textures, 0.8–1.2 MB. Overall
  ≈ Ø6.6 base × 13.6 high.

## Verify after dropping a file in

1. `npm run build && npm run preview` (or dev server), hard-refresh.
2. The procedural part is replaced; sign/labels/screens still align;
   front of the model faces south (`+Z`, toward Home Gate camera).
3. Orbit low and zoom close: no z-fighting with pads/labels, shadows
   land, emissive accents bloom on high quality.
4. Check the network tab: one `/models/{name}.glb` download, no
   external requests (no CDN decoder/textures).
