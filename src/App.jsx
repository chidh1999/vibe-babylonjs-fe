import { useState } from 'react'
import { Canvas3D } from './components/Canvas3D.jsx'
import { Inspector } from './components/Inspector.jsx'
import { Toolbar } from './components/Toolbar.jsx'

export default function App() {
  const [engineApi, setEngineApi] = useState(null)

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: '1fr 300px',
        gridTemplateRows: 'auto 1fr',
        width: '100%',
        height: '100vh',
        background: '#0f1115'
      }}
    >
      <div style={{ gridColumn: '1 / -1' }}>
        <Toolbar engineApi={engineApi} />
      </div>
      <div
        style={{
          position: 'relative',
          minHeight: 0,
          height: '100%',
          width: '100%',
          overflow: 'hidden'
        }}
      >
        <Canvas3D onReady={setEngineApi} />
      </div>
      <Inspector engineApi={engineApi} />
    </div>
  )
}
