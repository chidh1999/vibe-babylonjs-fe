import { GRID_SIZE, MAP_SIZE } from '../constants/config.js'

export const MAP_WORLD = MAP_SIZE * GRID_SIZE

/**
 * Refreshes per-mesh bounds (with skeleton when present) then merges hierarchy
 * world AABB. Plain per-mesh minimumWorld/maximumWorld was wrong for skinned
 * GLTF (footprint offset / map-sized ghost occupancy).
 * @param {import('@babylonjs/core').TransformNode} root
 * @returns {{ minX: number, maxX: number, minZ: number, maxZ: number }}
 */
export function computeWorldXZBounds(root) {
  const scene = root.getScene()
  scene.incrementRenderId()
  root.computeWorldMatrix(true)

  const meshes = root.getChildMeshes(false)
  for (const mesh of meshes) {
    if (typeof mesh.refreshBoundingInfo !== 'function') continue
    mesh.computeWorldMatrix(true)
    mesh.refreshBoundingInfo(true, false)
  }

  const hb = root.getHierarchyBoundingVectors(true, (mesh) => {
    if (!mesh.getBoundingInfo) return false
    if (mesh.getTotalVertices() === 0) return false
    if (mesh.isVisible === false) return false
    return true
  })

  const minX = hb.min.x
  const maxX = hb.max.x
  const minZ = hb.min.z
  const maxZ = hb.max.z

  if (
    !Number.isFinite(minX) ||
    !Number.isFinite(maxX) ||
    minX > maxX ||
    hb.min.x > 1e20
  ) {
    const p = root.position
    const pad = GRID_SIZE * 0.25
    return {
      minX: p.x - pad,
      maxX: p.x + pad,
      minZ: p.z - pad,
      maxZ: p.z + pad
    }
  }

  return { minX, maxX, minZ, maxZ }
}

/**
 * True when the XZ AABB lies fully on the ground map [0, MAP_WORLD].
 * @param {number} minX
 * @param {number} maxX
 * @param {number} minZ
 * @param {number} maxZ
 */
export function boundsFullyInsideMap(minX, maxX, minZ, maxZ) {
  return (
    minX >= 0 && maxX <= MAP_WORLD && minZ >= 0 && maxZ <= MAP_WORLD
  )
}

/**
 * Grid cell keys "gx,gz" whose squares intersect the XZ AABB (clamped to map).
 * @param {number} minX
 * @param {number} maxX
 * @param {number} minZ
 * @param {number} maxZ
 * @returns {string[]}
 */
export function cellsCoveredByXZBounds(minX, maxX, minZ, maxZ) {
  const gx0 = Math.floor(minX / GRID_SIZE)
  const gx1 = Math.floor((maxX - 1e-6) / GRID_SIZE)
  const gz0 = Math.floor(minZ / GRID_SIZE)
  const gz1 = Math.floor((maxZ - 1e-6) / GRID_SIZE)
  const keys = []
  for (let gx = gx0; gx <= gx1; gx++) {
    for (let gz = gz0; gz <= gz1; gz++) {
      if (gx >= 0 && gx < MAP_SIZE && gz >= 0 && gz < MAP_SIZE) {
        keys.push(`${gx},${gz}`)
      }
    }
  }
  return keys
}

/**
 * Footprint cells + map validity for a placed root (position/rotation/scale applied).
 * @param {import('@babylonjs/core').TransformNode} root
 */
export function computeFootprintForRoot(root) {
  const { minX, maxX, minZ, maxZ } = computeWorldXZBounds(root)
  const insideMap = boundsFullyInsideMap(minX, maxX, minZ, maxZ)
  const cellKeys = cellsCoveredByXZBounds(minX, maxX, minZ, maxZ)
  return { minX, maxX, minZ, maxZ, insideMap, cellKeys }
}
