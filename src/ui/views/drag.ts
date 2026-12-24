// 図の上でのドラッグ：横方向の移動量を、図（viewBox）の座標で返す
import { useRef, type RefObject } from 'react'

export function useDrag(svg: RefObject<SVGSVGElement | null>, viewWidth: number, onDx: (dx: number) => void, onGrab: (() => void) | undefined, enabled: boolean) {
  const last = useRef<number | null>(null)
  const scale = () => {
    const el = svg.current
    return el ? viewWidth / Math.max(1, el.getBoundingClientRect().width) : 1
  }
  if (!enabled) return {}
  return {
    onPointerDown: (e: React.PointerEvent<SVGSVGElement>) => {
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      last.current = e.clientX
      onGrab?.()
    },
    onPointerMove: (e: React.PointerEvent<SVGSVGElement>) => {
      if (last.current === null) return
      const dx = (e.clientX - last.current) * scale()
      last.current = e.clientX
      if (dx !== 0) onDx(dx)
    },
    onPointerUp: () => {
      last.current = null
    },
    onPointerCancel: () => {
      last.current = null
    },
  }
}
