import { PointLight, Vector3 } from '@babylonjs/core'

export class LightManager {
  /**
   * @param {import('@babylonjs/core').Scene} scene
   * @param {typeof import('../../store/useEditorStore.js').useEditorStore} store
   */
  constructor(scene, store) {
    this.scene = scene
    this.store = store
    /** @type {Map<string, PointLight>} */
    this._lights = new Map()
    this._unsub = null
  }

  start() {
    this._unsub = this.store.subscribe(() => {
      this.reconcile(this.store.getState().lights)
    })
    this.reconcile(this.store.getState().lights)
  }

  dispose() {
    this._unsub?.()
    for (const l of this._lights.values()) {
      l.dispose()
    }
    this._lights.clear()
  }

  /**
   * @param {import('../../store/useEditorStore.js').EditorLight[]} lights
   */
  reconcile(lights) {
    const next = new Set(lights.map((l) => l.id))

    for (const [id, bl] of this._lights) {
      if (!next.has(id)) {
        bl.dispose()
        this._lights.delete(id)
      }
    }

    for (const L of lights) {
      if (L.type !== 'point') continue
      let pl = this._lights.get(L.id)
      if (!pl) {
        pl = new PointLight(`pl_${L.id}`, Vector3.Zero(), this.scene)
        this._lights.set(L.id, pl)
      }
      const p = L.position
      pl.position.set(p.x, p.y, p.z)
      pl.intensity = L.intensity ?? 1
      pl.range = L.range ?? 30
    }
  }
}
