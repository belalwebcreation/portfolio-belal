/*
 * Corporate campus layout — single source of truth (full campus,
 * matching Belal's reference: curved HQ north-centre, Projects
 * Pavilion west, Development Center east, Team Collaboration
 * front-left, Innovation Lab front-right, roundabout fountain,
 * entrance gate + road south). +z = south / camera home side.
 * Zone IDs unchanged from store.js / EarthHome.jsx.
 */
export const CAMPUS_ZONES = [
  'home', 'projects', 'services', 'skills', 'journey', 'team', 'blog', 'contact',
]
export const CAMPUS_ZONE_CENTERS = {
  home: [0, -20], projects: [-29, -6], services: [29, -6], skills: [29, 18],
  journey: [38, 6], team: [-27, 21], blog: [-13, 29], contact: [19, -12],
}
export const CAMPUS_ZONE_VIEWS = {
  home: { pos: [0, 30, 84], target: [0, 5, -10] },
  projects: { pos: [-25, 8, 17], target: [-24.5, 6.6, -8] },
  services: { pos: [30, 10, 22], target: [30, 3.2, -8] },
  skills: { pos: [30, 9, 42], target: [30, 3.4, 17] },
  journey: { pos: [24, 8, 20], target: [38, 2.6, 6] },
  team: { pos: [-27, 9, 46], target: [-27, 3, 22] },
  blog: { pos: [-15, 7, 46], target: [-15, 2.2, 29] },
  contact: { pos: [19, 8, 10], target: [19, 3.6, -12] },
}
export const CAMPUS_ZONE_HIT = {
  home: [36, 24, 18], projects: [24, 20, 12], services: [24, 20, 12],
  skills: [22, 18, 12], journey: [10, 24, 8], team: [21, 18, 10],
  blog: [13, 11, 7], contact: [12, 14, 12],
}
export const MAIN_HQ = {
  position: [0, 0, -20], width: 32, depth: 13, floors: 5, floorHeight: 3.6,
  reception: { position: [19, 0, -12], width: 6, depth: 5, height: 3.6 },
}
export const BUILDINGS = {
  projects: { position: [-30, 0, -14], width: 22, depth: 11, height: 11, rotationY: 0.12 },
  services: { position: [30, 0, -14], width: 22, depth: 11, height: 10, rotationY: -0.12 },
  team: { position: [-27, 0, 23], width: 19, depth: 10, height: 7.5, rotationY: 0.08 },
  skills: { position: [30, 0, 20], width: 22, depth: 12, height: 7.5, rotationY: -0.08 },
}
export const CAMPUS = {
  slab: [98, 88], slabCenter: [0, 2], roundabout: [0, 6], roundaboutR: 12,
  gate: [0, 36], roadZ: 46, skylineRadius: [110, 150],
  perimeter: { x: 46, zMin: -32, zMax: 38 },
}
