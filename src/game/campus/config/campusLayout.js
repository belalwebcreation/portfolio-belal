/*
 * Corporate campus layout — single source of truth for building
 * positions, camera views and click hitboxes.
 *
 * Phase 1: CampusFoundation + MainHQ are live in the scene; the other
 * zone objects still stand on the campus ground at their existing
 * centres until their pavilion/wing phases land. Zone IDs are
 * unchanged from store.js / EarthHome.jsx — data and routes do not
 * move when a zone gets its building.
 *
 * Campus plan (world units, +z = south / camera home side):
 *   Main HQ            centre-north of the entrance plaza (home+contact)
 *   Projects Pavilion  west wing            (projects)   — Phase 2
 *   Innovation Wing    east wing            (services+skills) — Phase 3
 *   Courtyard          south promenade      (team+journey+blog) — Phase 3
 */

export const CAMPUS_ZONES = [
  'home', 'projects', 'services', 'skills', 'journey', 'team', 'blog', 'contact',
]

/* Existing zone centres [x, z] — kept identical to World3D so every
 * drawer, pill and fly-to keeps landing where it does today. */
export const CAMPUS_ZONE_CENTERS = {
  home: [0, 20], projects: [-15, 8], services: [15, 8], skills: [0, -2],
  journey: [-15, -15], team: [15, -14], blog: [-10, -25], contact: [10, -25],
}

/* Camera views per zone. Home is reframed for the HQ facade (street
 * level, looking slightly up at the fascia); the rest match the
 * current earth-mode views until their buildings land. */
export const CAMPUS_ZONE_VIEWS = {
  home: { pos: [0, 8.5, 44], target: [0, 5.2, 13] },
  projects: { pos: [-15, 11.8, 30.5], target: [-15, 3.0, 9.0] },
  services: { pos: [15, 9.5, 26], target: [15, 2.6, 7] },
  skills: { pos: [0, 10, 17], target: [0, 3, -2] },
  journey: { pos: [-15, 9.5, 3], target: [-15, 2.4, -15] },
  team: { pos: [15, 9.5, 3], target: [15, 2, -14] },
  blog: { pos: [-10, 7.5, -11], target: [-10, 2, -25] },
  contact: { pos: [10, 9.5, -9], target: [10, 5, -25] },
}

/* Click hitboxes [width, depth, backPlaneHeight] around zone centres.
 * Home grows to cover the HQ facade + entrance plaza. */
export const CAMPUS_ZONE_HIT = {
  home: [24, 16, 14],
  projects: [19, 17, 6],
  services: [19, 14, 7.5],
  skills: [14, 14, 8.5],
  journey: [23, 9, 6.5],
  team: [19, 13, 6],
  blog: [13, 11, 7],
  contact: [11, 11, 14.5],
}

export const MAIN_HQ = {
  position: [0, 0, 13],          // centre of footprint; front face z=17
  width: 18, depth: 8, floors: 4, floorHeight: 3.1,
  reception: { position: [11.6, 0, 15.2], width: 5.2, depth: 4.6, height: 3.4 },
}

export const CAMPUS = {
  slab: 80,                      // limestone campus slab, square
  driveZ: 30,                    // asphalt drive centreline (south)
  skylineRadius: [96, 132],
}
