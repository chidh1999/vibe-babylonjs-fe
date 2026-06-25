import { HemisphericLight, Vector3 } from '@babylonjs/core'

/**
 * @param {import('@babylonjs/core').Scene} scene
 * @returns {HemisphericLight}
 */
export function createDefaultHemisphereLight(scene) {
  const light = new HemisphericLight('hemi', new Vector3(0.25, 1, 0.2), scene)
  light.intensity = 0.85
  return light
}
