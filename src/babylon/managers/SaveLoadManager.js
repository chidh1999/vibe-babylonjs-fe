import { mapService } from '../../services/mapService.js'

export class SaveLoadManager {
  /**
   * @param {import('./GridManager.js').GridManager} gridManager
   * @param {import('./ObjectManager.js').ObjectManager} objectManager
   * @param {import('./LightManager.js').LightManager} lightManager
   * @param {import('../loaders/ModelLoader.js').ModelLoader} modelLoader
   * @param {typeof import('../../store/useEditorStore.js').useEditorStore} store
   */
  constructor(gridManager, objectManager, lightManager, modelLoader, store) {
    this.gridManager = gridManager
    this.objectManager = objectManager
    this.lightManager = lightManager
    this.modelLoader = modelLoader
    this.store = store
  }

  async save() {
    const {
      mapId,
      mapName,
      grid,
      objects,
      lights
    } = this.store.getState()
    const payload = {
      _id: mapId ?? undefined,
      name: mapName,
      grid: structuredClone(grid),
      objects: structuredClone(objects),
      lights: structuredClone(lights)
    }
    const saved = await mapService.saveMap(payload)
    const sid = saved._id != null ? String(saved._id) : null
    this.store.getState().setMapMeta(sid, saved.name ?? 'Untitled')
    return saved
  }

  /**
   * Loads map JSON and rebuilds Babylon state. Uses `loadGeneration` to drop stale async results.
   * @param {string} id
   */
  async load(id) {
    this.store.getState().bumpLoadGeneration()
    const gen = this.store.getState().loadGeneration

    const data = await mapService.getMap(id)
    if (gen !== this.store.getState().loadGeneration) return null

    this.objectManager.clearSceneObjects()
    this.modelLoader.disposeAllTemplates()

    this.store.getState().hydrateFromMapDocument(data)

    if (gen !== this.store.getState().loadGeneration) return null

    this.gridManager.rebuildFromData(this.store.getState().grid)

    const objs = this.store.getState().objects
    for (const rec of objs) {
      await this.objectManager.instantiateFromRecord(rec, { stealFootprint: true })
      if (gen !== this.store.getState().loadGeneration) return null
    }

    return data
  }
}
