import { ArcRotateCamera, KeyboardEventTypes, Vector3 } from '@babylonjs/core'
import { GRID_SIZE, MAP_SIZE } from '../../constants/config.js'

const _fwd = new Vector3()
const _right = new Vector3()
const _delta = new Vector3()

function isTypingInUi() {
  const el = document.activeElement
  if (!el) return false
  const tag = el.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  return el.isContentEditable === true
}

/**
 * @param {import('@babylonjs/core').Scene} scene
 * @param {HTMLCanvasElement} canvas
 */
export function createEditorCamera(scene, canvas) {
  const mapWorld = MAP_SIZE * GRID_SIZE
  const target = new Vector3(mapWorld / 2, 0, mapWorld / 2)
  const camera = new ArcRotateCamera(
    'editorCamera',
    -Math.PI / 2.4,
    Math.PI / 3.2,
    mapWorld * 0.75,
    target,
    scene
  )
  camera.attachControl(canvas, true)
  camera.lowerRadiusLimit = 25
  camera.upperRadiusLimit = mapWorld * 2.5
  camera.lowerBetaLimit = 0.12
  camera.upperBetaLimit = Math.PI / 2 - 0.05
  camera.panningSensibility = 40
  camera.wheelPrecision = 3
  camera.minZ = 0.5
  camera.maxZ = mapWorld * 4

  /** @type {{ w: boolean, a: boolean, s: boolean, d: boolean }} */
  const keys = { w: false, a: false, s: false, d: false }
  const moveSpeed = mapWorld * 0.45

  const kbObs = scene.onKeyboardObservable.add((info) => {
    const k = info.event.key.toLowerCase()
    if (k !== 'w' && k !== 'a' && k !== 's' && k !== 'd') return
    if (info.type === KeyboardEventTypes.KEYDOWN) {
      if (info.event.repeat) return
      keys[k] = true
    } else if (info.type === KeyboardEventTypes.KEYUP) {
      keys[k] = false
    }
  })

  const renderObs = scene.onBeforeRenderObservable.add(() => {
    if (isTypingInUi()) return
    if (!keys.w && !keys.a && !keys.s && !keys.d) return

    const dt = scene.getEngine().getDeltaTime() / 1000
    const step = moveSpeed * dt

    camera.target.subtractToRef(camera.position, _fwd)
    _fwd.y = 0
    if (_fwd.lengthSquared() > 1e-8) {
      _fwd.normalize()
    } else {
      _fwd.set(-Math.sin(camera.alpha), 0, -Math.cos(camera.alpha))
    }
    Vector3.CrossToRef(Vector3.Up(), _fwd, _right)
    _right.normalize()

    _delta.set(0, 0, 0)
    if (keys.w) _delta.addInPlace(_fwd.scale(step))
    if (keys.s) _delta.addInPlace(_fwd.scale(-step))
    if (keys.d) _delta.addInPlace(_right.scale(step))
    if (keys.a) _delta.addInPlace(_right.scale(-step))

    camera.target.addInPlace(_delta)
    camera.position.addInPlace(_delta)
  })

  scene.onDisposeObservable.addOnce(() => {
    scene.onKeyboardObservable.remove(kbObs)
    scene.onBeforeRenderObservable.remove(renderObs)
  })

  return camera
}
