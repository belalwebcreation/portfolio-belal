import { create } from 'zustand'

// Shared state for the 3D portfolio home. Earth mode is THE mode: a
// Google-Earth-style camera (drag pan, right/ctrl-drag tilt+orbit, wheel /
// pinch zoom, parabolic fly-to) over the emerald island. The legacy
// zone-damped CameraRig + rover play mode remain in World3D only as a
// harmless fallback if earthMode is ever switched off; the home UI does
// not expose a mode toggle.
// HUD (outside the Canvas) and the 3D scene (inside it) both read/write here.
// Zones: 'home' | 'projects' | 'services' | 'skills' | 'journey' | 'team' | 'blog' | 'contact'
// Quality: 'high' | 'medium' | 'low'
// Auto initial quality: saved choice wins; otherwise data-saver / very
// weak hardware -> low, phones/tablets -> medium, desktop -> high.
// The FPS governor still steps integer DPR down if frames struggle.
function detectQuality() {
  try {
    const saved = window.localStorage.getItem('bw-quality')
    if (saved === 'high' || saved === 'medium' || saved === 'low') return saved
    const nav = window.navigator
    if (nav.connection?.saveData || /2g/.test(nav.connection?.effectiveType || '')) return 'low'
    if ((nav.deviceMemory && nav.deviceMemory <= 2) || (nav.hardwareConcurrency && nav.hardwareConcurrency <= 2)) return 'low'
    const coarse = window.matchMedia?.('(pointer: coarse)').matches
    if (coarse || Math.min(window.innerWidth, window.innerHeight) < 820) return 'medium'
  } catch { /* SSR / privacy mode: fall through */ }
  return 'high'
}

export const useGameStore = create((set) => ({
  zone: 'home',
  setZone: (zone) => set({ zone }),
  playMode: false,
  setPlayMode: (playMode) => set({ playMode: Boolean(playMode) }),
  quality: typeof window !== 'undefined' ? detectQuality() : 'high',
  setQuality: (quality) => { try { window.localStorage.setItem('bw-quality', quality) } catch { /* ignore */ } set({ quality }) },
  sound: false,
  setSound: (sound) => set({ sound: Boolean(sound) }),
  nearProject: null,
  setNearProject: (nearProject) => set({ nearProject }),
  hoverZone: null,
  setHoverZone: (hoverZone) => set({ hoverZone }),
  selectedSkill: null,
  setSelectedSkill: (selectedSkill) => set({ selectedSkill }),

  // Admin layout editing (Clash-of-Clans style): per-component floor
  // offsets [x,z] for the 8 showroom components. Visitors load the
  // saved offsets from public site-settings; only a logged-in admin
  // sees the edit toggle and drags components, auto-saved on drop.
  layoutOffsets: {},
  setLayoutOffsets: (layoutOffsets) => set({ layoutOffsets: layoutOffsets || {} }),
  setLayoutOffset: (id, offset) => set((state) => {
    const prev = state.layoutOffsets[id] || [0, 0, 0, 1]
    return { layoutOffsets: { ...state.layoutOffsets,
      [id]: [offset[0], offset[1], offset[2] ?? prev[2] ?? 0, offset[3] ?? prev[3] ?? 1] } }
  }),
  // Rotate (radians) + uniform scale for the selected component.
  setLayoutTransform: (id, rotation, scale) => set((state) => {
    const prev = state.layoutOffsets[id] || [0, 0, 0, 1]
    return { layoutOffsets: { ...state.layoutOffsets,
      [id]: [prev[0] || 0, prev[1] || 0, rotation, scale] } }
  }),
  selectedLayout: null,
  setSelectedLayout: (selectedLayout) => set({ selectedLayout }),
  editLayout: false,
  setEditLayout: (editLayout) => set({ editLayout: Boolean(editLayout), draggingLayout: null, selectedLayout: null }),
  draggingLayout: null,
  setDraggingLayout: (draggingLayout) => set({ draggingLayout }),

  // Earth camera. earthMode mirrors the World3D prop (default true);
  // exploring is true while the earth camera is active / a flight is
  // running, so the HUD can fade its panels back.
  earthMode: true,
  setEarthMode: (earthMode) => set({ earthMode: Boolean(earthMode) }),
  exploring: false,
  setExploring: (exploring) => set({ exploring: Boolean(exploring) }),
  // Fly-to request consumed by EarthCamera in World3D. `point` is an
  // optional [x, y, z] world point (double-clicked landmark) to frame
  // instead of the zone's preset view; nonce makes repeat requests to
  // the same zone (e.g. Reset -> requestFly('home')) re-trigger.
  flyRequest: null,
  requestFly: (zone, point, view) => set((state) => {
    const targetZone = zone || state.zone
    return {
      zone: targetZone,
      exploring: true,
      flyRequest: {
        zone: targetZone,
        point: Array.isArray(point) ? [point[0], point[1], point[2]] : null,
        view: view && Array.isArray(view.pos) && Array.isArray(view.target) ? view : null,
        nonce: (state.flyRequest?.nonce || 0) + 1,
      },
    }
  }),

  // Live monitor: ONE active in-bezel iframe. phase 'flying' while the
  // camera arcs to the monitor (no iframe yet), 'live' once settled.
  // liveRequest asks a Monitor (by key) to activate from the drawer.
  liveMonitor: null,
  setLiveMonitor: (liveMonitor) => set({ liveMonitor }),
  clearLiveMonitor: () => set({ liveMonitor: null }),
  liveRequest: null,
  requestLiveMonitor: (key) => set((state) => ({
    liveRequest: { key, nonce: (state.liveRequest?.nonce || 0) + 1 },
  })),
}))

export default useGameStore
