import { Color3, Mesh, PointerEventTypes, Vector3 } from '@babylonjs/core'
import { GizmoManager } from '@babylonjs/core/Gizmos/gizmoManager'
import { HighlightLayer } from '@babylonjs/core/Layers/highlightLayer'
import { DEFAULT_MODEL_SCALE } from '../../constants/config.js'
import { computeFootprintForRoot } from '../footprintUtils.js'

function findPickableRoot(mesh) {
  let m = mesh
  while (m) {
    if (m.metadata?.editorObjectId) return m
    m = m.parent
  }
  return null
}

export class ObjectManager {
  /**
   * @param {import('@babylonjs/core').Scene} scene
   * @param {import('@babylonjs/core').ArcRotateCamera} camera
   * @param {import('../loaders/ModelLoader.js').ModelLoader} modelLoader
   * @param {typeof import('../../store/useEditorStore.js').useEditorStore} store
   * @param {import('./FootprintRegistry.js').FootprintRegistry} footprintRegistry
   */
  constructor(scene, camera, modelLoader, store, footprintRegistry) {
    this.scene = scene
    this.camera = camera
    this.modelLoader = modelLoader
    this.store = store
    this.footprintRegistry = footprintRegistry
    /** @type {Map<string, import('@babylonjs/core').TransformNode>} */
    this._roots = new Map()
    this._highlight = new HighlightLayer('objHL', scene)
    this._gizmo = new GizmoManager(scene)
    this._gizmo.usePointerToAttachGizmos = false
    this._gizmo.positionGizmoEnabled = true
    this._gizmo.rotationGizmoEnabled = true
    this._gizmo.scaleGizmoEnabled = true
    this._selectedId = null
    this._obsPick = null
    this._obsUp = null
    this._unsub = null
    this._syncing = false
  }

  start() {
    this._obsPick = this.scene.onPointerObservable.add((pi) => {
      if (pi.type !== PointerEventTypes.POINTERDOWN || pi.event.button !== 0)
        return
      if (this.store.getState().tool !== 'select') return

      const pick = this.scene.pick(
        this.scene.pointerX,
        this.scene.pointerY,
        (mesh) =>
          !!mesh.metadata?.editorObjectId && !mesh.metadata?.isGhost
      )
      if (pick?.hit && pick.pickedMesh) {
        const root = findPickableRoot(pick.pickedMesh)
        if (root?.metadata?.editorObjectId) {
          this.store
            .getState()
            .selectObject(root.metadata.editorObjectId)
          return
        }
      }
      this.store.getState().clearSelection()
    })

    this._obsUp = this.scene.onPointerObservable.add((pi) => {
      if (pi.type === PointerEventTypes.POINTERUP && this._selectedId) {
        this.flushTransformToStore(this._selectedId)
      }
    })

    this._unsub = this.store.subscribe(() => {
      const id = this.store.getState().selectedObjectId
      if (id === this._selectedId) return
      this._applySelection(id)
    })
  }

  dispose() {
    if (this._obsPick) this.scene.onPointerObservable.remove(this._obsPick)
    if (this._obsUp) this.scene.onPointerObservable.remove(this._obsUp)
    this._unsub?.()
    this._gizmo.dispose()
    this._highlight.dispose()
    for (const r of this._roots.values()) {
      r.dispose(false, true)
    }
    this._roots.clear()
  }

  clearSceneObjects() {
    for (const r of this._roots.values()) {
      r.dispose(false, true)
    }
    this._roots.clear()
    this.footprintRegistry.clear()
    this._gizmo.attachToMesh(null)
    this._selectedId = null
  }

  /**
   * @param {import('../../store/useEditorStore.js').EditorObject} record
   * @param {{ stealFootprint?: boolean }} [opts]
   */
  async instantiateFromRecord(record, opts = {}) {
    const gen = this.store.getState().loadGeneration
    const template = await this.modelLoader.getOrLoadTemplate(
      record.modelUrl,
      DEFAULT_MODEL_SCALE
    )
    if (gen !== this.store.getState().loadGeneration) return

    const root = this.modelLoader.cloneEnabledHierarchy(
      template,
      `obj_${record.id}`
    )
    root.metadata = { editorObjectId: record.id }
    root.getChildMeshes().forEach((m) => {
      m.isPickable = true
      m.metadata = { ...(m.metadata ?? {}), editorObjectId: record.id }
    })

    if (gen !== this.store.getState().loadGeneration) {
      root.dispose(false, true)
      return
    }

    this.applyTransformFromRecord(root, record)
    await this.modelLoader.applyMaterial(root, record.material ?? {})
    if (gen !== this.store.getState().loadGeneration) {
      root.dispose(false, true)
      return
    }
    this._roots.set(record.id, root)

    const fp = computeFootprintForRoot(root)
    if (opts.stealFootprint) {
      this.footprintRegistry.registerOrSteal(record.id, fp.cellKeys)
    } else if (!this.footprintRegistry.tryRegister(record.id, fp.cellKeys)) {
      root.dispose(false, true)
      this._roots.delete(record.id)
      this.store.getState().removeObject(record.id)
      return
    }

    if (this.store.getState().selectedObjectId === record.id) {
      this._attachGizmo(root)
    }
  }

  /**
   * @param {import('@babylonjs/core').TransformNode} root
   * @param {import('../../store/useEditorStore.js').EditorObject} record
   */
  applyTransformFromRecord(root, record) {
    this._syncing = true
    const p = record.position
    const r = record.rotation
    const s = record.scale
    root.position.set(p.x, p.y, p.z)
    root.rotation.set(r.x, r.y, r.z)
    root.scaling.set(
      DEFAULT_MODEL_SCALE * (s?.x ?? 1),
      DEFAULT_MODEL_SCALE * (s?.y ?? 1),
      DEFAULT_MODEL_SCALE * (s?.z ?? 1)
    )
    this._syncing = false
  }

  /** Re-apply material from store (Inspector edits). */
  async refreshObjectMaterial(id) {
    const root = this._roots.get(id)
    const rec = this.store.getState().objects.find((o) => o.id === id)
    if (!root || !rec) return
    await this.modelLoader.applyMaterial(root, rec.material ?? {})
  }

  /** Sync transforms from Zustand after Inspector edits (JSON is source of truth). */
  applyRecordFromStore(id) {
    const rec = this.store.getState().objects.find((o) => o.id === id)
    const root = this._roots.get(id)
    if (!rec || !root) return
    this.applyTransformFromRecord(root, rec)
  }

  flushTransformToStore(id) {
    if (this._syncing) return
    const root = this._roots.get(id)
    if (!root) return
    const rec = this.store.getState().objects.find((o) => o.id === id)
    if (!rec) return

    const fp = computeFootprintForRoot(root)
    if (
      !fp.insideMap ||
      fp.cellKeys.length === 0 ||
      !this.footprintRegistry.tryReplace(id, fp.cellKeys)
    ) {
      this.applyTransformFromRecord(root, rec)
      return
    }

    const rot = root.rotation
    const base = DEFAULT_MODEL_SCALE
    this.store.getState().patchObject(id, {
      position: {
        x: root.position.x,
        y: root.position.y,
        z: root.position.z
      },
      rotation: { x: rot.x, y: rot.y, z: rot.z },
      scale: {
        x: root.scaling.x / base,
        y: root.scaling.y / base,
        z: root.scaling.z / base
      }
    })
  }

  _applySelection(id) {
    this._highlight.removeAllMeshes()
    this._selectedId = id
    if (!id) {
      this._gizmo.attachToMesh(null)
      return
    }
    const root = this._roots.get(id)
    if (!root) {
      this._gizmo.attachToMesh(null)
      return
    }
    const meshes = root.getChildMeshes()
    for (const m of meshes) {
      if (m instanceof Mesh) {
        this._highlight.addMesh(m, Color3.Yellow())
      }
    }
    this._attachGizmo(root)
  }

  _attachGizmo(root) {
    this._gizmo.attachToNode(root)
  }
}
