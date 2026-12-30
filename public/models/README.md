# GLB model slots

Drop a model here with one of these exact filenames and it replaces
its procedural counterpart automatically (see `docs/GLB-ASSETS.md`
for prompts, dimensions, budgets and export spec):

- `island-base.glb` — island grass top / rim / soil / rocky underside
- `arch-gate.glb` — Home Gate pillars + beam
- `monitor-pedestal.glb` — project monitor pedestal + neck (×12)
- `pine-tree.glb` — island trees (×18)
- `contact-tower.glb` — Contact Tower body

Absent or corrupt files keep the procedural scene. Meshopt-compressed
models work out of the box; Draco models additionally need the decoder
in `public/draco/` (see the docs). Total budget for all five: 4–8 MB.
