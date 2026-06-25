import {
  Color3,
  PointerEventTypes,
  StandardMaterial
} from '@babylonjs/core'
import { DEFAULT_MODEL_SCALE, GRID_SIZE } from '../../constants/config.js'
import { computeFootprintForRoot } from '../footprintUtils.js'

function snapXZ(x, z) {
  return {
    x: Math.round(x / GRID_SIZE) * GRID_SIZE,
    z: Math.round(z / GRID_SIZE) * GRID_SIZE
  }
}

function ensureGhostMaterials(root, valid) {
  const color = valid ? new Color3(0.2, 0.9, 0.3) : new Color3(0.95, 0.2, 0.2)
  for (const mesh of root.getChildMeshes()) {
    if (!mesh.material || !mesh.metadata?.isGhost) {
      const gm = new StandardMaterial(`ghost_${mesh.name}_${mesh.uniqueId}`, mesh.getScene())
      gm.diffuseColor = color.clone()
      gm.alpha = 0.45
      gm.specularColor = Color3.Black()
      mesh.material = gm
      mesh.metadata = { ...(mesh.metadata ?? {}), isGhost: true }
    } else {
      mesh.material.diffuseColor = color
    }
  }
}

export class PlacementManager {
  /**
   * @param {import('@babylonjs/core').Scene} scene
   * @param {import('@babylonjs/core').ArcRotateCamera} camera
   * @param {import('./GridManager.js').GridManager} gridManager
   * @param {import('../loaders/ModelLoader.js').ModelLoader} modelLoader
   * @param {typeof import('../../store/useEditorStore.js').useEditorStore} store
   * @param {import('./ObjectManager.js').ObjectManager} objectManager
   * @param {import('./FootprintRegistry.js').FootprintRegistry} footprintRegistry
   */
  constructor(
    scene,
    camera,
    gridManager,
    modelLoader,
    store,
    objectManager,
    footprintRegistry
  ) {
    this.scene = scene
    this.camera = camera
    this.gridManager = gridManager
    this.modelLoader = modelLoader
    this.store = store
    this.objectManager = objectManager
    this.footprintRegistry = footprintRegistry
    this._ghostRoot = null
    this._templateUrl = null
    this._obs = null
    /** @type {boolean | null} */
    this._ghostValid = null
    /** @type {Promise<void>} Serialized ghost creation — avoids duplicate clones while template loads. */
    this._ghostEnsureChain = Promise.resolve()
  }

  /**
   * @param {string} url
   */
  async ensureGhostForUrl(url) {
    if (!url || !String(url).trim()) return

    this._ghostEnsureChain = this._ghostEnsureChain
      .then(() => this._ensureGhostForUrlSerialized(url))
      .catch((err) => {
        console.error('PlacementManager: ensureGhostForUrl failed', err)
      })

    await this._ghostEnsureChain
  }

  /**
   * @param {string} url
   */
  async _ensureGhostForUrlSerialized(url) {
    if (this._templateUrl === url && this._ghostRoot) return
    this.disposeGhost()
    this._templateUrl = url
    try {
      const template = await this.modelLoader.getOrLoadTemplate(
        url,
        DEFAULT_MODEL_SCALE
      )
      if (this._templateUrl !== url) return
      this._ghostRoot = this.modelLoader.cloneEnabledHierarchy(
        template,
        'placementGhost'
      )
      this._ghostRoot.metadata = { isGhost: true }
      this._ghostRoot.getChildMeshes().forEach((m) => {
        m.isPickable = false
      })
      this._ghostValid = null
      ensureGhostMaterials(this._ghostRoot, true)
      this._ghostRoot.setEnabled(false)
    } catch (e) {
      if (this._templateUrl === url) this.disposeGhost()
      throw e
    }
  }

  disposeGhost() {
    this._ghostRoot?.dispose(false, true)
    this._ghostRoot = null
    this._templateUrl = null
    this._ghostValid = null
  }

  start() {
    this._obs = this.scene.onPointerObservable.add((pi) => {
      const tool = this.store.getState().tool
      if (tool !== 'place') {
        if (this._ghostRoot?.isEnabled()) this._ghostRoot.setEnabled(false)
        return
      }

      if (pi.type === PointerEventTypes.POINTERMOVE) {
        void this._updateGhostFromPointer()
      }

      if (pi.type === PointerEventTypes.POINTERDOWN && pi.event.button === 0) {
        void this._tryPlace()
      }
    })
  }

  dispose() {
    if (this._obs) {
      this.scene.onPointerObservable.remove(this._obs)
      this._obs = null
    }
    this.disposeGhost()
  }

  _pickGround(sceneX, sceneY) {
    const ray = this.scene.createPickingRay(
      sceneX,
      sceneY,
      null,
      this.camera
    )
    return this.scene.pickWithRay(ray, (mesh) => {
      if (!mesh.isPickable) return false
      if (mesh.metadata?.isGhost) return false
      return !!mesh.metadata?.editorGround
    })
  }

  async _updateGhostFromPointer() {
    const url = this.store.getState().placementModelUrl
    if (!url?.trim()) {
      this._ghostRoot?.setEnabled(false)
      return
    }
    try {
      await this.ensureGhostForUrl(url)
    } catch {
      return
    }
    if (!this._ghostRoot) return
    const x = this.scene.pointerX
    const y = this.scene.pointerY
    if (x == null || y == null) return

    const pick = this._pickGround(x, y)
    if (!pick?.hit || !pick.pickedPoint) {
      this._ghostRoot.setEnabled(false)
      this._ghostValid = null
      return
    }

    const p = pick.pickedPoint
    const snapped = snapXZ(p.x, p.z)

    this._ghostRoot.position.set(snapped.x, p.y + 0.5, snapped.z)
    this._ghostRoot.rotation.set(0, 0, 0)
    this._ghostRoot.setEnabled(true)

    const fp = computeFootprintForRoot(this._ghostRoot)
    const valid =
      fp.insideMap &&
      fp.cellKeys.length > 0 &&
      this.footprintRegistry.canPlace(fp.cellKeys, null)

    if (this._ghostValid !== valid) {
      this._ghostValid = valid
      ensureGhostMaterials(this._ghostRoot, valid)
    }
  }

  async _tryPlace() {
    if (this.store.getState().tool !== 'place') return
    const x = this.scene.pointerX
    const y = this.scene.pointerY
    if (x == null || y == null) return

    const pick = this._pickGround(x, y)
    if (!pick?.hit || !pick.pickedPoint) return

    const p = pick.pickedPoint
    const snapped = snapXZ(p.x, p.z)

    const url = this.store.getState().placementModelUrl?.trim()
    if (!url) return

    try {
      await this.ensureGhostForUrl(url)
    } catch {
      return
    }
    if (!this._ghostRoot) return

    this._ghostRoot.position.set(snapped.x, p.y + 0.5, snapped.z)
    this._ghostRoot.rotation.set(0, 0, 0)
    const fp = computeFootprintForRoot(this._ghostRoot)
    if (!fp.insideMap || fp.cellKeys.length === 0) return
    if (!this.footprintRegistry.canPlace(fp.cellKeys, null)) return

    const id = crypto.randomUUID()
    const record = {
      id,
      modelUrl: url,
      position: { x: snapped.x, y: p.y + 0.5, z: snapped.z },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
      material: { texture: '', emissive: 0 }
    }
    this.store.getState().addObject(record)
    await this.objectManager.instantiateFromRecord(record)
  }
}
