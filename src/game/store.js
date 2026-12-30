import { create } from 'zustand'

// Shared state for the hybrid dual-mode 3D portfolio home.
// HUD (outside the Canvas) and the 3D scene (inside it) both read/write here.
// Zones: 'home' | 'projects' | 'services' | 'skills' | 'journey' | 'team' | 'blog' | 'contact'
// Quality: 'high' | 'medium' | 'low'
export const useGameStore = create((set) => ({
  zone: 'home',
  setZone: (zone) => set({ zone }),
  playMode: false,
  setPlayMode: (playMode) => set({ playMode: Boolean(playMode) }),
  quality: 'high',
  setQuality: (quality) => set({ quality }),
  sound: false,
  setSound: (sound) => set({ sound: Boolean(sound) }),
  nearProject: null,
  setNearProject: (nearProject) => set({ nearProject }),
  selectedSkill: null,
  setSelectedSkill: (selectedSkill) => set({ selectedSkill }),
}))

export default useGameStore
