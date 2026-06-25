import { useEffect, useRef } from 'react'
import { createEngine } from '../babylon/core/Engine.js'
import { createBabylonScene } from '../babylon/core/Scene.js'
import { createEditorCamera } from '../babylon/core/Camera.js'
import { createDefaultHemisphereLight } from '../babylon/core/Light.js'
import { GridManager } from '../babylon/managers/GridManager.js'
import { ModelLoader } from '../babylon/loaders/ModelLoader.js'
import { PlacementManager } from '../babylon/managers/PlacementManager.js'
import { ObjectManager } from '../babylon/managers/ObjectManager.js'
import { FootprintRegistry } from '../babylon/managers/FootprintRegistry.js'
import { FootprintVisualizer } from '../babylon/managers/FootprintVisualizer.js'
import { LightManager } from '../babylon/managers/LightManager.js'
import { SaveLoadManager } from '../babylon/managers/SaveLoadManager.js'
import { useEditorStore } from '../store/useEditorStore.js'

/**
 * @param {{ onReady?: (api: Record<string, unknown> | null) => void }} props
 */
export function Canvas3D({ onReady }) {
  const canvasRef = useRef(null)
  const onReadyRef = useRef(onReady)
  onReadyRef.current = onReady

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const engine = createEngine(canvas)
    const scene = createBabylonScene(engine)
    const camera = createEditorCamera(scene, canvas)
    scene.activeCamera = camera
    createDefaultHemisphereLight(scene)

    const store = useEditorStore
    const gridManager = new GridManager(scene, store)
    gridManager.init()
    gridManager.start()
    gridManager.rebuildFromData(store.getState().grid)

    const modelLoader = new ModelLoader(scene)
    const footprintRegistry = new FootprintRegistry()
    const footprintVisualizer = new FootprintVisualizer(scene)
    footprintRegistry.setVisualizer(footprintVisualizer)

    const objectManager = new ObjectManager(
      scene,
      camera,
      modelLoader,
      store,
      footprintRegistry
    )
    objectManager.start()

    const placementManager = new PlacementManager(
      scene,
      camera,
      gridManager,
      modelLoader,
      store,
      objectManager,
      footprintRegistry
    )
    placementManager.start()

    const lightManager = new LightManager(scene, store)
    lightManager.start()

    const saveLoadManager = new SaveLoadManager(
      gridManager,
      objectManager,
      lightManager,
      modelLoader,
      store
    )

    const api = {
      save: () => saveLoadManager.save(),
      load: (id) => saveLoadManager.load(id),
      refreshObjectMaterial: (id) => objectManager.refreshObjectMaterial(id),
      applyObjectFromStore: (id) => objectManager.applyRecordFromStore(id),
      resetMap: () => {
        store.getState().resetToNewGrassMap()
        gridManager.rebuildFromData(store.getState().grid)
        modelLoader.disposeAllTemplates()
        objectManager.clearSceneObjects()
        lightManager.reconcile([])
      }
    }
    onReadyRef.current?.(api)

    const doResize = () => {
      engine.resize()
    }
    window.addEventListener('resize', doResize)
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => doResize())
        : null
    resizeObserver?.observe(canvas)
    queueMicrotask(doResize)
    requestAnimationFrame(doResize)

    engine.runRenderLoop(() => {
      scene.render()
    })

    return () => {
      resizeObserver?.disconnect()
      window.removeEventListener('resize', doResize)
      onReadyRef.current?.(null)
      placementManager.dispose()
      objectManager.dispose()
      lightManager.dispose()
      gridManager.dispose()
      footprintVisualizer.dispose()
      engine.dispose()
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      style={{
        width: '100%',
        height: '100%',
        display: 'block',
        touchAction: 'none'
      }}
    />
  )
}
