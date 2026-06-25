import { useEffect, useState } from 'react'
import { useEditorStore } from '../store/useEditorStore.js'
import {
  fetchModelsList,
  modelUrlByMongoId,
  modelUrlByUploadFilename
} from '../services/modelService.js'

function formatApiError(e) {
  const d = e?.response?.data
  if (typeof d?.error === 'string') return d.error
  if (e?.response?.status === 404) {
    return 'Không tìm thấy map (404). Dán đúng _id MongoDB (chuỗi hex 24 ký tự).'
  }
  if (
    e?.code === 'ERR_NETWORK' ||
    (typeof e?.message === 'string' && e.message.includes('Network Error'))
  ) {
    return 'Không gọi được API: chạy backend (cd backend → npm start, port 5000) và frontend bằng npm run dev (proxy /api).'
  }
  return e?.message ?? String(e)
}

/**
 * @param {{ engineApi: { save?: () => Promise<unknown>, load?: (id: string) => Promise<unknown>, resetMap?: () => void } | null }} props
 */
export function Toolbar({ engineApi }) {
  const tool = useEditorStore((s) => s.tool)
  const paintType = useEditorStore((s) => s.paintType)
  const placementModelUrl = useEditorStore((s) => s.placementModelUrl)
  const mapName = useEditorStore((s) => s.mapName)
  const mapId = useEditorStore((s) => s.mapId)

  const setTool = useEditorStore((s) => s.setTool)
  const setPaintType = useEditorStore((s) => s.setPaintType)
  const setPlacementModelUrl = useEditorStore((s) => s.setPlacementModelUrl)
  const setMapName = useEditorStore((s) => s.setMapName)
  const addLight = useEditorStore((s) => s.addLight)

  const [loadId, setLoadId] = useState('')
  const [status, setStatus] = useState('')
  const [serverModels, setServerModels] = useState([])
  const [diskFilename, setDiskFilename] = useState('')

  useEffect(() => {
    if (tool !== 'place') return
    let cancelled = false
    ;(async () => {
      try {
        const list = await fetchModelsList()
        if (!cancelled) setServerModels(list)
      } catch {
        if (!cancelled) setServerModels([])
      }
    })()
    return () => {
      cancelled = true
    }
  }, [tool])

  const tools = [
    { id: 'select', label: 'Select' },
    { id: 'paint', label: 'Paint' },
    { id: 'place', label: 'Place' },
    { id: 'light', label: 'Light' }
  ]

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        padding: 12,
        background: '#1a1d24',
        color: '#e8eaef',
        borderBottom: '1px solid #2d3340',
        fontSize: 13
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <span style={{ opacity: 0.7 }}>Map</span>
        <input
          value={mapName}
          onChange={(e) => setMapName(e.target.value)}
          style={{ width: 140, padding: 4 }}
        />
        {mapId && (
          <span style={{ fontSize: 11, opacity: 0.6 }}>id: {mapId}</span>
        )}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {tools.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTool(t.id)}
            style={{
              padding: '6px 12px',
              borderRadius: 6,
              border: '1px solid #3d4555',
              background: tool === t.id ? '#3d5a99' : '#252a33',
              color: '#fff',
              cursor: 'pointer'
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tool === 'paint' && (
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <span style={{ opacity: 0.7 }}>Brush</span>
          {['grass', 'water', 'sand'].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPaintType(p)}
              style={{
                padding: '4px 10px',
                borderRadius: 4,
                border: '1px solid #3d4555',
                background: paintType === p ? '#2d6a4f' : '#252a33',
                color: '#fff',
                cursor: 'pointer',
                textTransform: 'capitalize'
              }}
            >
              {p}
            </button>
          ))}
        </div>
      )}

      {tool === 'place' && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            maxWidth: 560
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
              alignItems: 'center'
            }}
          >
            <span style={{ opacity: 0.7 }}>Model từ server</span>
            <button
              type="button"
              onClick={async () => {
                try {
                  const list = await fetchModelsList()
                  setServerModels(list)
                  setStatus(`Đã tải ${list.length} model (GET /api/models).`)
                } catch (e) {
                  setStatus(formatApiError(e))
                }
              }}
              style={{ ...btn, padding: '4px 10px' }}
            >
              Tải lại danh sách
            </button>
          </div>
          <select
            value={(() => {
              const urls = new Set(
                serverModels.map((m) =>
                  modelUrlByMongoId(m._id != null ? String(m._id) : '')
                )
              )
              return urls.has(placementModelUrl) ? placementModelUrl : ''
            })()}
            onChange={(e) => setPlacementModelUrl(e.target.value)}
            style={{ padding: 6 }}
          >
            <option value="">-- Chọn model (Mongo + file trên đĩa) --</option>
            {serverModels.map((m) => {
              const mid = m._id != null ? String(m._id) : ''
              if (!mid) return null
              return (
                <option key={mid} value={modelUrlByMongoId(mid)}>
                  {m.name ?? m.filename} ({m.filename})
                </option>
              )
            })}
          </select>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ opacity: 0.7 }}>
              Hoặc chỉ tên file trong uploads/models → GET /api/models/files/…
            </span>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <input
                value={diskFilename}
                onChange={(e) => setDiskFilename(e.target.value)}
                placeholder="1774891118208-protoceratops_andrewsi….glb"
                style={{ flex: 1, minWidth: 200, padding: 6 }}
              />
              <button
                type="button"
                onClick={() => {
                  const u = modelUrlByUploadFilename(diskFilename)
                  if (u) {
                    setPlacementModelUrl(u)
                    setStatus('Đã đặt URL theo tên file trên server.')
                  }
                }}
                style={{ ...btn, padding: '6px 12px' }}
              >
                Dùng file này
              </button>
            </div>
          </label>
          <input
            value={placementModelUrl}
            onChange={(e) => setPlacementModelUrl(e.target.value)}
            style={{ padding: 6, fontSize: 11 }}
            placeholder="URL tương đối: /api/models/…"
          />
          <div style={{ fontSize: 11, opacity: 0.55, wordBreak: 'break-all' }}>
            Babylon load qua cùng origin (proxy dev):{' '}
            {placementModelUrl || '(chưa chọn)'}
          </div>
        </div>
      )}

      {tool === 'light' && (
        <button
          type="button"
          onClick={() => {
            const w = 100 * 10
            addLight({
              id: crypto.randomUUID(),
              type: 'point',
              position: { x: w / 2, y: 25, z: w / 2 },
              intensity: 1.2,
              range: 40
            })
          }}
          style={{
            padding: '6px 12px',
            alignSelf: 'flex-start',
            borderRadius: 6,
            border: '1px solid #3d4555',
            background: '#252a33',
            color: '#fff',
            cursor: 'pointer'
          }}
        >
          Add point light
        </button>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <button
          type="button"
          onClick={async () => {
            if (!engineApi?.save) {
              setStatus('Scene 3D chưa sẵn sàng — đợi vài giây rồi thử Save lại.')
              return
            }
            try {
              setStatus('Saving…')
              const r = await engineApi.save()
              const id = r?._id != null ? String(r._id) : ''
              setStatus(id ? `Đã lưu. id: ${id}` : 'Đã lưu.')
            } catch (e) {
              setStatus(formatApiError(e))
            }
          }}
          style={btn}
        >
          Save
        </button>
        <input
          placeholder="Load map id"
          value={loadId}
          onChange={(e) => setLoadId(e.target.value)}
          style={{ padding: 4, width: 220 }}
        />
        <button
          type="button"
          onClick={async () => {
            const id = loadId.trim()
            if (!id) return
            if (!engineApi?.load) {
              setStatus(
                'Scene 3D chưa sẵn sàng — đợi canvas khởi tạo xong rồi bấm Load lại.'
              )
              return
            }
            try {
              setStatus('Đang tải map…')
              const data = await engineApi.load(id)
              if (data == null) {
                setStatus(
                  'Load không hoàn tất (có thể bạn bấm Load map khác quá nhanh). Thử lại.'
                )
                return
              }
              const nid =
                data._id != null ? String(data._id) : useEditorStore.getState().mapId
              if (nid) setLoadId(nid)
              setStatus(`Đã load map: ${data.name ?? nid ?? id}`)
            } catch (e) {
              setStatus(formatApiError(e))
            }
          }}
          style={btn}
        >
          Load
        </button>
        <button
          type="button"
          onClick={() => {
            if (!engineApi?.resetMap) {
              setStatus('Scene 3D chưa sẵn sàng.')
              return
            }
            engineApi.resetMap()
            setLoadId('')
            setStatus('Map mới (toàn cỏ).')
          }}
          style={btn}
        >
          New map
        </button>
      </div>
      {status && (
        <div style={{ fontSize: 12, opacity: 0.75 }}>{status}</div>
      )}
    </div>
  )
}

const btn = {
  padding: '6px 12px',
  borderRadius: 6,
  border: '1px solid #3d4555',
  background: '#252a33',
  color: '#fff',
  cursor: 'pointer'
}
