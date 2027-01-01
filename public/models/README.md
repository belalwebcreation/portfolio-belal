# GLB model slots

Drop a model here with one of these exact filenames, then add its
name (without `.glb`) to `manifest.json` in this folder — e.g.
`{"models": ["pine-tree"], "draco": false}` — and it replaces its
procedural counterpart automatically (see `docs/GLB-ASSETS.md`
for prompts, dimensions, budgets and export spec). Presence is read
from the manifest only, so absent models cause no failed requests:

- `island-base.glb` — island grass top / rim / soil / rocky underside
- `arch-gate.glb` — Home Gate pillars + beam
- `monitor-pedestal.glb` — project monitor pedestal + neck (×12)
- `pine-tree.glb` — island trees (×18)
- `contact-tower.glb` — Contact Tower body
- `monitoring-station.glb` — "Monitoring Station" by PolyPhantom (https://sketchfab.com/3d-models/monitoring-station-ff50a8fa75d248ad8580b5e895ecd3d5), CC BY 4.0 — credit PolyPhantom wherever the showroom is presented. Two consoles in front of the Our Projects wall. Web copy optimized from the 33.1 MB 4K source: textures WebP max 2048 + meshopt, 0.84 MB, listed in manifest.json. Visible credit in the HUD hint line.

Absent or corrupt files keep the procedural scene. Meshopt-compressed
models work out of the box; Draco models additionally need the decoder
in `public/draco/` and `"draco": true` in the manifest (see the docs).
Total budget for all five: 4–8 MB.
