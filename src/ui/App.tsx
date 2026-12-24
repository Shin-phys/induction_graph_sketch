import { useEffect, useMemo, useState } from 'react'
import { ExploreMode, type Scene } from './ExploreMode'
import { Home, type Mode } from './Home'

/** URL：?mode=explore　&scene=A|B　&big=1（投影） */
function readUrl(): { mode: Mode | null; scene: Scene | null; big: boolean } {
  const p = new URLSearchParams(location.search)
  const m = p.get('mode')
  const s = p.get('scene')
  return {
    mode: m === 'explore' ? m : null,
    scene: s === 'A' || s === 'B' ? s : null,
    big: p.get('big') === '1',
  }
}

export default function App() {
  const init = useMemo(readUrl, [])
  const [mode, setMode] = useState<Mode | null>(init.mode)
  const [visit, setVisit] = useState(0)

  useEffect(() => {
    document.documentElement.classList.toggle('big', init.big)
  }, [init.big])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [mode])

  const open = (m: Mode | null) => {
    setVisit((v) => v + 1)
    setMode(m)
  }
  const home = () => open(null)

  if (mode === 'explore') return <ExploreMode key={visit} initialScene={visit === 0 ? init.scene : null} onHome={home} />
  return <Home onMode={open} />
}
