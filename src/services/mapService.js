import axios from 'axios'
import { API_BASE } from '../constants/config.js'

const client = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' }
})

export const mapService = {
  /**
   * @param {{ _id?: string, name: string, grid: unknown, objects: unknown, lights: unknown }} payload
   */
  async saveMap(payload) {
    const { data } = await client.post('/map/save', payload)
    return data
  },

  /**
   * @param {string} id
   */
  async getMap(id) {
    const clean = String(id).trim()
    if (!clean) {
      throw new Error('Map id is empty')
    }
    const { data } = await client.get(
      `/map/${encodeURIComponent(clean)}`
    )
    return data
  }
}
