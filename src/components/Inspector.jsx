import { useEditorStore } from '../store/useEditorStore.js'

function num(v, fallback = 0) {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

/**
 * @param {{ engineApi: { applyObjectFromStore?: (id: string) => void, refreshObjectMaterial?: (id: string) => Promise<void> } | null }} props
 */
export function Inspector({ engineApi }) {
  function syncObj(id) {
    queueMicrotask(() => engineApi?.applyObjectFromStore?.(id))
  }
  const selectedObjectId = useEditorStore((s) => s.selectedObjectId)
  const selectedLightId = useEditorStore((s) => s.selectedLightId)
  const objects = useEditorStore((s) => s.objects)
  const lights = useEditorStore((s) => s.lights)
  const patchObject = useEditorStore((s) => s.patchObject)
  const patchLight = useEditorStore((s) => s.patchLight)
  const selectLight = useEditorStore((s) => s.selectLight)

  const obj = objects.find((o) => o.id === selectedObjectId)
  const light = lights.find((l) => l.id === selectedLightId)

  if (obj) {
    const m = obj.material ?? { texture: '', emissive: 0 }
    return (
      <div style={panel}>
        <h3 style={h3}>Object</h3>
        <p style={muted}>id: {obj.id}</p>
        <Field label="Position X">
          <input
            type="number"
            step="0.1"
            value={obj.position.x}
            onChange={(e) => {
              patchObject(obj.id, {
                position: { ...obj.position, x: num(e.target.value) }
              })
              syncObj(obj.id)
            }}
          />
        </Field>
        <Field label="Position Y">
          <input
            type="number"
            step="0.1"
            value={obj.position.y}
            onChange={(e) => {
              patchObject(obj.id, {
                position: { ...obj.position, y: num(e.target.value) }
              })
              syncObj(obj.id)
            }}
          />
        </Field>
        <Field label="Position Z">
          <input
            type="number"
            step="0.1"
            value={obj.position.z}
            onChange={(e) => {
              patchObject(obj.id, {
                position: { ...obj.position, z: num(e.target.value) }
              })
              syncObj(obj.id)
            }}
          />
        </Field>
        <Field label="Rotation Y (rad)">
          <input
            type="number"
            step="0.05"
            value={obj.rotation.y}
            onChange={(e) => {
              patchObject(obj.id, {
                rotation: { ...obj.rotation, y: num(e.target.value) }
              })
              syncObj(obj.id)
            }}
          />
        </Field>
        <Field label="Scale (uniform)">
          <input
            type="number"
            step="0.05"
            min="0.05"
            value={obj.scale.x}
            onChange={(e) => {
              const s = num(e.target.value, 1)
              patchObject(obj.id, { scale: { x: s, y: s, z: s } })
              syncObj(obj.id)
            }}
          />
        </Field>
        <Field label="Texture URL">
          <input
            type="text"
            value={m.texture}
            onChange={(e) =>
              patchObject(obj.id, {
                material: { ...m, texture: e.target.value }
              })
            }
            onBlur={() =>
              void engineApi?.refreshObjectMaterial?.(obj.id)
            }
          />
        </Field>
        <Field label="Emissive">
          <input
            type="number"
            step="0.05"
            min="0"
            value={m.emissive}
            onChange={(e) =>
              patchObject(obj.id, {
                material: { ...m, emissive: num(e.target.value) }
              })
            }
            onBlur={() =>
              void engineApi?.refreshObjectMaterial?.(obj.id)
            }
          />
        </Field>
      </div>
    )
  }

  if (light) {
    return (
      <div style={panel}>
        <h3 style={h3}>Light</h3>
        <p style={muted}>id: {light.id}</p>
        <Field label="Intensity">
          <input
            type="number"
            step="0.1"
            min="0"
            value={light.intensity}
            onChange={(e) =>
              patchLight(light.id, { intensity: num(e.target.value) })
            }
          />
        </Field>
        <Field label="Range">
          <input
            type="number"
            step="1"
            min="0"
            value={light.range}
            onChange={(e) =>
              patchLight(light.id, { range: num(e.target.value) })
            }
          />
        </Field>
      </div>
    )
  }

  return (
    <div style={panel}>
      <h3 style={h3}>Inspector</h3>
      <p style={muted}>Select an object or a light from the list.</p>
      <div style={{ marginTop: 12 }}>
        <div style={{ fontSize: 12, opacity: 0.7, marginBottom: 6 }}>Lights</div>
        {lights.length === 0 && (
          <p style={{ ...muted, fontSize: 12 }}>No lights. Use Light tool → Add.</p>
        )}
        {lights.map((l) => (
          <button
            key={l.id}
            type="button"
            onClick={() => selectLight(l.id)}
            style={{
              display: 'block',
              width: '100%',
              textAlign: 'left',
              marginBottom: 4,
              padding: 6,
              background:
                l.id === selectedLightId ? '#2a3f6f' : '#252a33',
              color: '#fff',
              border: '1px solid #3d4555',
              borderRadius: 4,
              cursor: 'pointer',
              fontSize: 12
            }}
          >
            {l.id.slice(0, 8)}…
          </button>
        ))}
      </div>
    </div>
  )
}

function Field({ label, children }) {
  return (
    <label style={{ display: 'block', marginBottom: 10 }}>
      <span style={{ display: 'block', fontSize: 11, opacity: 0.65, marginBottom: 4 }}>
        {label}
      </span>
      {children}
    </label>
  )
}

const panel = {
  padding: 14,
  background: '#1a1d24',
  color: '#e8eaef',
  borderLeft: '1px solid #2d3340',
  height: '100%',
  overflow: 'auto',
  boxSizing: 'border-box'
}

const h3 = { margin: '0 0 12px', fontSize: 15, fontWeight: 600 }

const muted = { margin: 0, fontSize: 12, opacity: 0.65 }
