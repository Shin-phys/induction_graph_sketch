import { useCallback, useEffect, useRef, useState } from 'react'

/** 再生の時計。t は 0〜dur */
export function usePlayer(dur: number) {
  const [t, setTState] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const tRef = useRef(0)
  const setT = useCallback((v: number) => {
    tRef.current = v
    setTState(v)
  }, [])

  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      // タブを離れていた間のぶんは進めない
      const d = Math.min(0.1, (now - last) / 1000) * speed
      last = now
      const n = tRef.current + d
      if (n >= dur) {
        setT(dur)
        setPlaying(false)
        return
      }
      setT(n)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, speed, dur, setT])

  const play = useCallback(() => {
    if (tRef.current >= dur - 1e-9) setT(0)
    setPlaying(true)
  }, [dur, setT])
  const pause = useCallback(() => setPlaying(false), [])
  const reset = useCallback(() => {
    setPlaying(false)
    setT(0)
  }, [setT])
  const scrub = useCallback(
    (v: number) => {
      setPlaying(false)
      setT(Math.min(dur, Math.max(0, v)))
    },
    [dur, setT],
  )
  return { t, playing, speed, setSpeed, play, pause, reset, scrub, setT, setPlaying, tRef }
}

export type Player = ReturnType<typeof usePlayer>

/** 画面が広い（Chromebook・投影）か */
export function useWide(): boolean {
  const query = '(min-width: 1024px)'
  const [wide, setWide] = useState(() => typeof matchMedia === 'function' && matchMedia(query).matches)
  useEffect(() => {
    const m = matchMedia(query)
    const on = () => setWide(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return wide
}

/** パソコンのキー操作。入力欄・つまみの上では、矢印キーなどを奪わない */
export function useKeys(map: Record<string, () => void>) {
  const ref = useRef(map)
  ref.current = map
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const el = e.target as HTMLElement | null
      const tag = el?.tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || el?.isContentEditable) return
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
      const f = ref.current[key === ' ' ? 'Space' : key]
      if (!f) return
      // ボタンにフォーカスがあるときの Space は、ボタンを押す動作と重ならないようにする
      e.preventDefault()
      f()
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])
}
