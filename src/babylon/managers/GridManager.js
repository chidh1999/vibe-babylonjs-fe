import {
  Color3,
  Matrix,
  MeshBuilder,
  PointerEventTypes,
  StandardMaterial,
  Vector3
} from '@babylonjs/core'
import { GRID_SIZE, MAP_SIZE, TILE_TYPES } from '../../constants/config.js'

const TILE_HEIGHT = 0.25
const _matrixScratch = Matrix.Identity()

function cellKey(x, z) {
  return `${x},${z}`
}

/**
 * Single-layer tile map: one logical cell grid[x][z] = { type }.
 * GPU: one thin-instance mesh per terrain type (grass, sand, water).
 * CPU: typeBuckets track which cells use each type; dirtyTypes drive partial mesh rebuilds.
 */
export class GridManager {
  /**
   * @param {import('@babylonjs/core').Scene} scene
   * @param {typeof import('../../store/useEditorStore.js').useEditorStore} store
   */
  constructor(scene, store) {
    this.scene = scene
    this.store = store

    /** @type {Record<string, import('@babylonjs/core').Mesh>} */
    this._tileMeshes = {}

    /** Cell keys "x,z" per type — sole ground layer, mutually exclusive buckets. */
    this.typeBuckets = {
      grass: new Set(),
      sand: new Set(),
      water: new Set()
    }

    /** Tile types whose thin-instance buffers need a full buffer rebuild. */
    this.dirtyTypes = new Set()

    this._pickGround = null
    /** @type {import('@babylonjs/core').Observer<import('@babylonjs/core').PointerInfo> | null} */
    this._paintObs = null
  }

  start() {
    this._paintObs = this.scene.onPointerObservable.add((pi) => {
      if (this.store.getState().tool !== 'paint') return
      if (pi.type !== PointerEventTypes.POINTERDOWN || pi.event.button !== 0)
        return

      const pick = this.scene.pick(
        this.scene.pointerX,
        this.scene.pointerY,
        (mesh) =>
          !!mesh.metadata?.tileLayer || !!mesh.metadata?.editorGround
      )
      if (!pick?.hit) return

      const cell = this.pickToCell(pick)
      if (!cell) return

      this.paintTile(cell.gx, cell.gz, this.store.getState().paintType)
    })
  }

  init() {
    const boxOpts = {
      width: GRID_SIZE * 0.98,
      height: TILE_HEIGHT,
      depth: GRID_SIZE * 0.98
    }

    const colors = {
      grass: new Color3(0.2, 0.65, 0.25),
      sand: new Color3(0.85, 0.75, 0.45),
      water: new Color3(0.15, 0.45, 0.85)
    }

    for (const type of TILE_TYPES) {
      const mesh = MeshBuilder.CreateBox(`tiles_${type}`, boxOpts, this.scene)
      mesh.isPickable = true
      mesh.thinInstanceEnablePicking = true

      const mat = new StandardMaterial(`mat_${type}`, this.scene)
      mat.diffuseColor = colors[type].clone()
      mat.specularColor = Color3.Black()
      mat.backFaceCulling = false
      mesh.material = mat
      mesh.metadata = { tileLayer: type }

      this._tileMeshes[type] = mesh
    }

    const mapWorld = MAP_SIZE * GRID_SIZE
    this._pickGround = MeshBuilder.CreateGround(
      'editorGroundPick',
      { width: mapWorld, height: mapWorld, subdivisions: 2 },
      this.scene
    )
    this._pickGround.position = new Vector3(mapWorld / 2, 0.01, mapWorld / 2)
    const gm = new StandardMaterial('groundPickMat', this.scene)
    gm.alpha = 0.001
    gm.disableLighting = true
    this._pickGround.material = gm
    this._pickGround.isPickable = true
    this._pickGround.metadata = { editorGround: true }
  }

  dispose() {
    if (this._paintObs) {
      this.scene.onPointerObservable.remove(this._paintObs)
      this._paintObs = null
    }
    for (const m of Object.values(this._tileMeshes)) {
      m.dispose()
    }
    this._pickGround?.dispose()
  }

  /**
   * Rebuild thin-instance buffers for every type in dirtyTypes, then clear it.
   * Called synchronously after mutations (never tied to a per-frame loop).
   */
  flushDirtyMeshes() {
    if (this.dirtyTypes.size === 0) return
    for (const type of this.dirtyTypes) {
      this.rebuildMesh(type)
    }
    this.dirtyTypes.clear()
  }

  worldToGrid(worldX, worldZ) {
    const gx = Math.floor(worldX / GRID_SIZE)
    const gz = Math.floor(worldZ / GRID_SIZE)
    if (gx < 0 || gz < 0 || gx >= MAP_SIZE || gz >= MAP_SIZE) return null
    return { gx, gz }
  }

  /**
   * thinInstanceIndex matches sorted iteration order of typeBuckets[layer] (see rebuildMesh).
   * @param {import('@babylonjs/core').PickingInfo} pickInfo
   */
  pickToCell(pickInfo) {
    if (!pickInfo?.hit) return null
    const mesh = pickInfo.pickedMesh
    if (!mesh) return null

    if (mesh.metadata?.editorGround) {
      const p = pickInfo.pickedPoint
      if (!p) return null
      const g = this.worldToGrid(p.x, p.z)
      if (!g) return null
      return { gx: g.gx, gz: g.gz, type: 'ground' }
    }

    const layer = mesh.metadata?.tileLayer
    const bucket = layer ? this.typeBuckets[layer] : null
    if (!bucket) return null

    const ti = pickInfo.thinInstanceIndex
    if (ti == null || ti < 0) return null

    const ordered = [...bucket].sort()
    if (ti >= ordered.length) return null

    const key = ordered[ti]
    const [gx, gz] = key.split(',').map(Number)
    return { gx, gz, type: layer }
  }

  /**
   * Full CPU/GPU sync from grid JSON (load, reset). Rebuilds all type meshes once.
   * @param {Array<Array<{ type: string }>>} grid
   */
  rebuildFromData(grid) {
    this.dirtyTypes.clear()

    for (const t of TILE_TYPES) {
      this.typeBuckets[t].clear()
    }

    for (let x = 0; x < MAP_SIZE; x++) {
      for (let z = 0; z < MAP_SIZE; z++) {
        const raw = grid[x]?.[z]?.type
        const t = TILE_TYPES.includes(raw) ? raw : 'grass'
        this.typeBuckets[t].add(cellKey(x, z))
      }
    }

    for (const t of TILE_TYPES) {
      this.rebuildMesh(t)
    }
  }

  /**
   * Upload one type’s world matrices via thinInstanceSetBuffer (full buffer replace).
   * @param {string} type
   */
  rebuildMesh(type) {
    const mesh = this._tileMeshes[type]
    const bucket = this.typeBuckets[type]
    if (!mesh || !bucket) return

    const ordered = [...bucket].sort()
    const count = ordered.length
    const matrices = new Float32Array(count * 16)
    const tmp = _matrixScratch

    for (let i = 0; i < count; i++) {
      const [gx, gz] = ordered[i].split(',').map(Number)
      const cx = gx * GRID_SIZE + GRID_SIZE / 2
      const cy = TILE_HEIGHT / 2
      const cz = gz * GRID_SIZE + GRID_SIZE / 2
      Matrix.TranslationToRef(cx, cy, cz, tmp)
      tmp.copyToArray(matrices, i * 16)
    }

    mesh.thinInstanceSetBuffer('matrix', matrices, 16, false)
    mesh.thinInstanceCount = count
    mesh.thinInstanceRefreshBoundingInfo(true)
  }

  /**
   * Replace the single tile at (x,z); updates store, buckets, and only rebuilds old+new meshes.
   * @param {number} gx
   * @param {number} gz
   * @param {string} newType
   */
  paintTile(gx, gz, newType) {
    if (gx < 0 || gz < 0 || gx >= MAP_SIZE || gz >= MAP_SIZE) return

    const normalized = String(newType).toLowerCase().trim()
    if (!TILE_TYPES.includes(normalized)) return

    const grid = this.store.getState().grid
    const oldType = grid[gx][gz]?.type
    if (!TILE_TYPES.includes(oldType)) return
    if (oldType === normalized) return

    const key = cellKey(gx, gz)

    this.store.getState().setGridCell(gx, gz, normalized)

    this.typeBuckets[oldType].delete(key)
    this.typeBuckets[normalized].add(key)

    this.dirtyTypes.add(oldType)
    this.dirtyTypes.add(normalized)
    this.flushDirtyMeshes()
  }

  getGroundHitPoint(pickInfo) {
    if (!pickInfo?.hit || !pickInfo.pickedPoint) return null
    return pickInfo.pickedPoint.clone()
  }
}
