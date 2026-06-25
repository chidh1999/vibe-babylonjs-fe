import axios from 'axios'
import { API_BASE } from '../constants/config.js'

const client = axios.create({
  baseURL: API_BASE,
  headers: { Accept: 'application/json' }
})

/**
 * Babylon SceneLoader path: rootUrl + fileName → full GLB URL on same origin.
 * @param {string} mongoId
 */
export function modelUrlByMongoId(mongoId) {
  const id = String(mongoId).trim()
  if (!id) return ''
  return `${API_BASE}/models/${encodeURIComponent(id)}/file.glb`
}

/**
 * File nằm trong backend/uploads/models (có hoặc không có bản ghi Mongo).
 * @param {string} filename ví dụ 1774891118208-protoceratops....glb
 */
export function modelUrlByUploadFilename(filename) {
  const base = String(filename).trim()
  if (!base) return ''
  return `${API_BASE}/models/files/${encodeURIComponent(base)}`
}

/**
 * @returns {Promise<Array<{ _id: string, name: string, filename: string, fileSize?: number }>>}
 */
export async function fetchModelsList() {
  const { data } = await client.get('/models')
  const list = data?.models ?? data ?? []
  return Array.isArray(list) ? list : []
}
