import { Color3, Mesh, Texture } from '@babylonjs/core'
import { SceneLoader } from '@babylonjs/core/Loading/sceneLoader.js'
import '@babylonjs/loaders/glTF'
import { DEFAULT_MODEL_SCALE } from '../../constants/config.js'

function splitAssetUrl(url) {
  const i = url.lastIndexOf('/') + 1
  return { rootUrl: url.slice(0, i), file: url.slice(i) }
}

/**
 * Loads a GLB/GLTF root hierarchy for editor objects.
 */
export class ModelLoader {
  /**
   * @param {import('@babylonjs/core').Scene} scene
   */
  constructor(scene) {
    this.scene = scene
    /** @type {Map<string, import('@babylonjs/core').TransformNode>} */
    this._templates = new Map()
  }

  /**
   * @param {string} url
   * @param {number} [scale]
   */
  async getOrLoadTemplate(url, scale) {
    if (!this._templates.has(url)) {
      const root = await this.loadRoot(url, scale)
      this._templates.set(url, root)
    }
    return this._templates.get(url)
  }

  disposeAllTemplates() {
    for (const root of this._templates.values()) {
      root.dispose(false, true)
    }
    this._templates.clear()
  }

  /**
   * @param {string} url
   * @param {number} [scale=DEFAULT_MODEL_SCALE]
   * @returns {Promise<import('@babylonjs/core').TransformNode>}
   */
  async loadRoot(url, scale = DEFAULT_MODEL_SCALE) {
    if (!url || !String(url).trim()) {
      throw new Error('ModelLoader: empty URL')
    }
    const { rootUrl, file } = splitAssetUrl(url.trim())
    const result = await SceneLoader.ImportMeshAsync('', rootUrl, file, this.scene)
    const root =
      result.meshes.find((m) => m.name === '__root__') ?? result.meshes[0]
    if (!root) {
      throw new Error(`ModelLoader: no mesh in ${url}`)
    }
    root.scaling.scaleInPlace(scale)
    root.setEnabled(false)
    return root
  }

  /**
   * @param {import('@babylonjs/core').TransformNode} templateRoot
   * @param {string} name
   */
  cloneEnabledHierarchy(templateRoot, name) {
    const clone = templateRoot.clone(name, null)
    if (!clone) {
      throw new Error('ModelLoader: clone failed')
    }
    clone.setEnabled(true)
    clone.getChildMeshes().forEach((m) => {
      m.isVisible = true
    })
    return clone
  }

  /**
   * @param {import('@babylonjs/core').TransformNode} root
   * @param {{ texture?: string, emissive?: number }} material
   */
  async applyMaterial(root, material) {
    const meshes = root.getChildMeshes ? root.getChildMeshes() : []
    const list =
      meshes.length > 0 ? meshes : root instanceof Mesh ? [root] : []
    const emissive = material.emissive ?? 0
    const emissiveColor = new Color3(emissive, emissive, emissive)

    for (const mesh of list) {
      if (!mesh.material) continue
      if (mesh.material.emissiveColor) {
        mesh.material.emissiveColor.copyFrom(emissiveColor)
      }
      if (material.texture && material.texture.trim()) {
        const tex = new Texture(material.texture, this.scene, false, true)
        if ('diffuseTexture' in mesh.material) {
          mesh.material.diffuseTexture = tex
        }
        if ('albedoTexture' in mesh.material) {
          mesh.material.albedoTexture = tex
        }
      }
    }
  }
}
