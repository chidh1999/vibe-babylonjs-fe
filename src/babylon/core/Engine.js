import { Engine } from '@babylonjs/core'

/**
 * @param {HTMLCanvasElement} canvas
 * @returns {import('@babylonjs/core').Engine}
 */
export function createEngine(canvas) {
  return new Engine(canvas, true, {
    preserveDrawingBuffer: true,
    stencil: true,
    adaptToDeviceRatio: true
  })
}
