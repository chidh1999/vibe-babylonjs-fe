import { Color4, Scene } from '@babylonjs/core'

/**
 * @param {import('@babylonjs/core').Engine} engine
 * @returns {Scene}
 */
export function createBabylonScene(engine) {
  const scene = new Scene(engine)
  scene.clearColor = new Color4(0.08, 0.09, 0.12, 1)
  return scene
}
