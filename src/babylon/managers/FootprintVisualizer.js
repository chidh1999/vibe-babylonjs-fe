import { Color3, Matrix, MeshBuilder, StandardMaterial } from '@babylonjs/core'
import { GRID_SIZE } from '../../constants/config.js'

const TILE_SURFACE_Y = 0.25
const MARKER_Y = TILE_SURFACE_Y + 0.06

const _matrixScratch = Matrix.Identity()

/**
 * Semi-transparent markers on occupied grid cells (thin instances).
 */
export class FootprintVisualizer {
  /**
   * @param {import('@babylonjs/core').Scene} scene
   */
  constructor(scene) {
    this.scene = scene
    this._mesh = MeshBuilder.CreateBox(
      'footprintMarkers',
      {
        width: GRID_SIZE * 0.92,
        height: 0.08,
        depth: GRID_SIZE * 0.92
      },
      scene
    )
    const mat = new StandardMaterial('footprintMarkerMat', scene)
    mat.diffuseColor = new Color3(0.95, 0.55, 0.12)
    mat.alpha = 0.42
    mat.specularColor = Color3.Black()
    mat.backFaceCulling = false
    this._mesh.material = mat
    this._mesh.isPickable = false
    this._mesh.thinInstanceEnablePicking = false
    this._mesh.thinInstanceCount = 0
  }

  dispose() {
    this._mesh.dispose()
  }

  /**
   * @param {Iterable<string>} cellKeys "gx,gz"
   */
  setCells(cellKeys) {
    const ordered = [...cellKeys].sort()
    const count = ordered.length
    if (count === 0) {
      this._mesh.thinInstanceCount = 0
      return
    }
    const matrices = new Float32Array(count * 16)
    const tmp = _matrixScratch
    for (let i = 0; i < count; i++) {
      const [gx, gz] = ordered[i].split(',').map(Number)
      const cx = gx * GRID_SIZE + GRID_SIZE / 2
      const cz = gz * GRID_SIZE + GRID_SIZE / 2
      Matrix.TranslationToRef(cx, MARKER_Y, cz, tmp)
      tmp.copyToArray(matrices, i * 16)
    }
    this._mesh.thinInstanceSetBuffer('matrix', matrices, 16, false)
    this._mesh.thinInstanceCount = count
    this._mesh.thinInstanceRefreshBoundingInfo(true)
  }

  /**
   * @param {import('./FootprintRegistry.js').FootprintRegistry} registry
   */
  syncFrom(registry) {
    this.setCells(registry.getOccupiedCellKeys())
  }
}
