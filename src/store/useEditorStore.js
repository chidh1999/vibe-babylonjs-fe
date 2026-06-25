import { create } from 'zustand'
import { MAP_SIZE, TILE_TYPES } from '../constants/config.js'

/**
 * Luôn trả về grid MAP_SIZE × MAP_SIZE; ô không hợp lệ → grass.
 * Dùng cho map mới và sau khi load từ DB (tránh thiếu hàng/cột hoặc type lạ).
 */
export function normalizeGrid(grid) {
  const result = []
  for (let x = 0; x < MAP_SIZE; x++) {
    const row = []
    for (let z = 0; z < MAP_SIZE; z++) {
      const raw = grid?.[x]?.[z]
      let type = typeof raw === 'string' ? raw : raw?.type
      if (!TILE_TYPES.includes(type)) {
        type = 'grass'
      }
      row.push({ type })
    }
    result.push(row)
  }
  return result
}

/** Default single-layer map: MAP_SIZE² cells, all `{ type: 'grass' }`. */
export function createDefaultGrid() {
  return normalizeGrid(null)
}

/** @deprecated Use createDefaultGrid */
export const createEmptyGrid = createDefaultGrid

/**
 * @typedef {Object} EditorObject
 * @property {string} id
 * @property {string} modelUrl
 * @property {{x:number,y:number,z:number}} position
 * @property {{x:number,y:number,z:number}} rotation
 * @property {{x:number,y:number,z:number}} scale
 * @property {{ texture: string, emissive: number }} material
 */

/**
 * @typedef {Object} EditorLight
 * @property {string} id
 * @property {'point'} type
 * @property {{x:number,y:number,z:number}} position
 * @property {number} intensity
 * @property {number} range
 */

export const useEditorStore = create((set, get) => ({
  mapId: null,
  mapName: 'Untitled',
  grid: createDefaultGrid(),
  /** @type {EditorObject[]} */
  objects: [],
  /** @type {EditorLight[]} */
  lights: [],
  /** @type {'paint' | 'place' | 'select' | 'light'} */
  tool: 'select',
  paintType: 'grass',
  selectedObjectId: null,
  selectedLightId: null,
  /** URL tương đối từ API, ví dụ /api/models/<id>/file.glb hoặc /api/models/files/<filename> */
  placementModelUrl: '',
  loadGeneration: 0,

  setTool: (tool) => set({ tool }),
  setPaintType: (paintType) => set({ paintType }),
  setGridCell: (x, z, type) =>
    set((s) => {
      const grid = s.grid.map((row) => row.map((c) => ({ ...c })))
      grid[x][z] = { type }
      return { grid }
    }),
  replaceGrid: (grid) => set({ grid: normalizeGrid(grid) }),
  setObjects: (objects) => set({ objects }),
  addObject: (obj) => set((s) => ({ objects: [...s.objects, obj] })),
  removeObject: (id) =>
    set((s) => ({
      objects: s.objects.filter((o) => o.id !== id),
      selectedObjectId: s.selectedObjectId === id ? null : s.selectedObjectId
    })),
  patchObject: (id, partial) =>
    set((s) => ({
      objects: s.objects.map((o) => {
        if (o.id !== id) return o
        const baseMat = o.material ?? { texture: '', emissive: 0 }
        const next = { ...o, ...partial }
        if (partial.material) {
          next.material = { ...baseMat, ...partial.material }
        }
        return next
      })
    })),
  setLights: (lights) => set({ lights }),
  addLight: (light) => set((s) => ({ lights: [...s.lights, light] })),
  patchLight: (id, partial) =>
    set((s) => ({
      lights: s.lights.map((l) => (l.id === id ? { ...l, ...partial } : l))
    })),
  removeLight: (id) =>
    set((s) => ({
      lights: s.lights.filter((l) => l.id !== id),
      selectedLightId: s.selectedLightId === id ? null : s.selectedLightId
    })),
  selectObject: (id) => set({ selectedObjectId: id, selectedLightId: null }),
  selectLight: (id) => set({ selectedLightId: id, selectedObjectId: null }),
  clearSelection: () => set({ selectedObjectId: null, selectedLightId: null }),
  setPlacementModelUrl: (placementModelUrl) => set({ placementModelUrl }),
  setMapMeta: (mapId, mapName) => set({ mapId, mapName }),
  setMapName: (mapName) => set({ mapName }),
  bumpLoadGeneration: () =>
    set((s) => ({ loadGeneration: s.loadGeneration + 1 })),
  getLoadGeneration: () => get().loadGeneration,

  /** Atomic hydrate from GET /map/:id — grid từ server được chuẩn hóa; map mới không qua đây. */
  hydrateFromMapDocument: (data) =>
    set({
      grid: normalizeGrid(data?.grid),
      objects: structuredClone(data.objects ?? []),
      lights: structuredClone(data.lights ?? []),
      mapId: data._id != null ? String(data._id) : null,
      mapName: data.name ?? 'Untitled',
      selectedObjectId: null,
      selectedLightId: null
    }),

  /** Map trống mới: grass + bỏ mapId (dùng khi New map). */
  resetToNewGrassMap: () =>
    set({
      grid: createDefaultGrid(),
      mapId: null,
      mapName: 'Untitled',
      objects: [],
      lights: [],
      selectedObjectId: null,
      selectedLightId: null,
      paintType: 'grass'
    })
}))
