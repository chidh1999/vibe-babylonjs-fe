/**
 * Tracks which grid cells are occupied by editor objects (one occupant per cell).
 */
export class FootprintRegistry {
  constructor() {
    /** @type {Map<string, Set<string>>} */
    this._cellsByObject = new Map()
    /** @type {Map<string, string>} cellKey -> objectId */
    this._occupantByCell = new Map()
    /** @type {{ syncFrom: (registry: FootprintRegistry) => void } | null} */
    this._visual = null
  }

  /**
   * @param {{ syncFrom: (registry: FootprintRegistry) => void }} visual
   */
  setVisualizer(visual) {
    this._visual = visual
  }

  _notify() {
    this._visual?.syncFrom(this)
  }

  clear() {
    this._cellsByObject.clear()
    this._occupantByCell.clear()
    this._notify()
  }

  /** @returns {Set<string>} */
  getOccupiedCellKeys() {
    return new Set(this._occupantByCell.keys())
  }

  /**
   * @param {string[]} cellKeys
   * @param {string | null} [excludeObjectId]
   */
  canPlace(cellKeys, excludeObjectId = null) {
    for (const key of cellKeys) {
      const occ = this._occupantByCell.get(key)
      if (occ && occ !== excludeObjectId) return false
    }
    return true
  }

  /**
   * Register a new object; fails if any cell is taken.
   * @param {string} objectId
   * @param {string[]} cellKeys
   * @returns {boolean}
   */
  tryRegister(objectId, cellKeys) {
    if (!this.canPlace(cellKeys, null)) return false
    for (const key of cellKeys) {
      this._occupantByCell.set(key, objectId)
    }
    this._cellsByObject.set(objectId, new Set(cellKeys))
    this._notify()
    return true
  }

  /**
   * Load / reconcile: steals cells from other objects if needed (last writer wins per cell).
   * @param {string} objectId
   * @param {string[]} cellKeys
   */
  registerOrSteal(objectId, cellKeys) {
    this.unregister(objectId)
    const next = new Set(cellKeys)
    for (const key of cellKeys) {
      const prev = this._occupantByCell.get(key)
      if (prev && prev !== objectId) {
        const set = this._cellsByObject.get(prev)
        set?.delete(key)
      }
      this._occupantByCell.set(key, objectId)
    }
    this._cellsByObject.set(objectId, next)
    this._notify()
  }

  /**
   * @param {string} objectId
   */
  unregister(objectId) {
    const keys = this._cellsByObject.get(objectId)
    if (!keys) return
    for (const key of keys) {
      if (this._occupantByCell.get(key) === objectId) {
        this._occupantByCell.delete(key)
      }
    }
    this._cellsByObject.delete(objectId)
    this._notify()
  }

  /**
   * Move footprint: restores old cells if new placement conflicts.
   * @param {string} objectId
   * @param {string[]} newCellKeys
   * @returns {boolean}
   */
  tryReplace(objectId, newCellKeys) {
    const oldKeys = this._cellsByObject.get(objectId)
    if (!oldKeys) {
      return this.tryRegister(objectId, newCellKeys)
    }

    for (const key of oldKeys) {
      if (this._occupantByCell.get(key) === objectId) {
        this._occupantByCell.delete(key)
      }
    }

    for (const key of newCellKeys) {
      const occ = this._occupantByCell.get(key)
      if (occ && occ !== objectId) {
        for (const k of oldKeys) {
          this._occupantByCell.set(k, objectId)
        }
        this._notify()
        return false
      }
    }

    for (const key of newCellKeys) {
      this._occupantByCell.set(key, objectId)
    }
    this._cellsByObject.set(objectId, new Set(newCellKeys))
    this._notify()
    return true
  }
}
