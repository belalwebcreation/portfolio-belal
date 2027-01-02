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
- `skill-statue.glb` — "YinChuan HuDieJun skill Demo" by ChamberSu1996 (https://sketchfab.com/3d-models/yinchuan-hudiejun-skill-demo-dc67834df7f64116a28ff8328a5c0a5b), CC BY 4.0 — credit ChamberSu1996 wherever the showroom is presented. Replaces the Skills Reactor front-centre; skill names travel along its two blade edges. Original 57 MB GLB compressed to ~4.3 MB (meshopt + WebP 1024 textures + simplify 0.2) for the Cloudflare Pages 25 MB file cap. Credit recorded here per CC BY 4.0.
- `hologram-planet-projector.glb` — owner-supplied hologram planet projector (649 KB, uncompressed) replacing the curved Services frame; services slide one by one on a holographic tab above its earth, swipe/arrow manual slide, click opens the services drawer. Stays inside the admin Movable layout system.
- `monitoring-station.glb` — "Monitoring Station" by PolyPhantom (https://sketchfab.com/3d-models/monitoring-station-ff50a8fa75d248ad8580b5e895ecd3d5), CC BY 4.0 — credit PolyPhantom wherever the showroom is presented. ONE large station replacing the project monitor wall, project screens flush on its hologram glass. Original uncompressed 33.1 MB 4K-texture GLB as supplied (no compression, per owner instruction), listed in manifest.json. Credit recorded here per CC BY 4.0.

Absent or corrupt files keep the procedural scene. Meshopt-compressed
models work out of the box; Draco models additionally need the decoder
in `public/draco/` and `"draco": true` in the manifest (see the docs).
Total budget for all five: 4–8 MB.
