// グラフ1枚（Canvas）。曲線・時刻カーソル・接線・凡例を描き、ドラッグで時刻を動かす
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { gridStep, timeTicks, valueAt } from '../core/series'
import { digitsFor, fmt } from './common'

/** 表示する量：名前・単位・SI からの倍率・色 */
export type Quantity = { name: string; unit: string; scale: number; color: string }

export type Line = {
  /** SI の値の列（標本の刻みは dt） */
  y: number[]
  color: string
  width?: number
  dash?: number[]
  alpha?: number
  /** 時刻カーソルの位置に点を打ち、値を読み上げる */
  main?: boolean
}

export type PlotProps = {
  q: Quantity
  /** 縦軸の範囲（表示の単位） */
  lo: number
  hi: number
  tMax: number
  dt: number
  height: number
  lines: Line[]
  /** この時刻までを描く */
  to: number
  cursor: number | null
  /** 運動の長さ。これより後ろは網かけ */
  dur: number
  /** 主な線の接線（傾きは SI の値の列） */
  tangent?: { slope: number[] } | null
  /** 右上に足す文 */
  notes?: string[]
  legend?: { text: string; color: string; dash?: boolean }[]
  hidden?: string | null
  onScrub?: (t: number) => void
}

const FONT = '"BIZ UDPGothic", "Hiragino Sans", "Noto Sans JP", sans-serif'
const ML = 46
const MR = 12
const MT = 10
const MB = 20

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const tDigits = (tMax: number) => (tMax >= 5 ? 2 : 3)
const tickText = (v: number) => String(Number(v.toPrecision(6))).replace('-', '−')

export function PlotView(p: PlotProps) {
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const cache = useRef<{ key: string; el: HTMLCanvasElement } | null>(null)
  const scrubbing = useRef(false)
  const [w, setW] = useState(0)

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(Math.round(el.clientWidth)))
    ro.observe(el)
    setW(Math.round(el.clientWidth))
    return () => ro.disconnect()
  }, [])

  const h = p.height
  const px = (t: number) => ML + (t / p.tMax) * (w - ML - MR)
  const py = (v: number) => MT + ((p.hi - v) / (p.hi - p.lo)) * (h - MT - MB)
  const tFromPx = (cx: number) => clamp(((cx - ML) / Math.max(1, w - ML - MR)) * p.tMax, 0, p.tMax)

  useLayoutEffect(() => {
    const cv = canvas.current
    if (!cv || w <= 0) return
    const dpr = Math.min(3, window.devicePixelRatio || 1)
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr)
      cv.height = Math.round(h * dpr)
    }
    const ctx = cv.getContext('2d')
    if (!ctx) return

    // ---- 動かない層（方眼・軸）は別の Canvas に描いておく ----
    const key = `${w}x${h}x${dpr}:${p.q.name}:${p.q.unit}:${p.lo}:${p.hi}:${p.tMax}:${p.dur}`
    if (!cache.current || cache.current.key !== key) {
      const el = cache.current?.el ?? document.createElement('canvas')
      el.width = cv.width
      el.height = cv.height
      const g = el.getContext('2d')!
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.fillStyle = '#fff'
      g.fillRect(0, 0, w, h)
      g.font = `11px ${FONT}`
      g.textBaseline = 'middle'
      const tt = timeTicks(p.tMax)
      const nT = Math.round(p.tMax / tt.line)
      for (let k = 0; k <= nT; k++) {
        const t = k * tt.line
        const major = Math.abs(t / tt.label - Math.round(t / tt.label)) < 1e-6
        g.strokeStyle = major ? '#cbd5e1' : '#e8edf2'
        g.lineWidth = 1
        g.beginPath()
        g.moveTo(px(t) + 0.5, MT)
        g.lineTo(px(t) + 0.5, h - MB)
        g.stroke()
        if (major) {
          g.fillStyle = '#475569'
          g.textAlign = 'center'
          g.fillText(tickText(t), px(t), h - MB + 10)
        }
      }
      const step = gridStep(Math.max(Math.abs(p.lo), Math.abs(p.hi)))
      const k0 = Math.ceil(p.lo / step - 1e-9)
      const k1 = Math.floor(p.hi / step + 1e-9)
      // 数字を書く間隔：範囲の半分（1・2・5 系列の範囲なら、きりのよい数になる）。少なければ方眼ごと
      const lab = k1 - k0 > 6 ? Math.max(Math.abs(p.lo), Math.abs(p.hi)) / 2 : step
      for (let k = k0; k <= k1; k++) {
        const v = k * step
        g.strokeStyle = k === 0 ? '#64748b' : '#e8edf2'
        g.lineWidth = k === 0 ? 1.5 : 1
        g.beginPath()
        g.moveTo(ML, py(v) + 0.5)
        g.lineTo(w - MR, py(v) + 0.5)
        g.stroke()
        if (Math.abs(v / lab - Math.round(v / lab)) < 1e-6) {
          g.fillStyle = '#475569'
          g.textAlign = 'right'
          g.fillText(tickText(v), ML - 5, py(v))
        }
      }
      if (p.dur < p.tMax - 1e-9) {
        g.fillStyle = 'rgba(100,116,139,0.14)'
        g.fillRect(px(p.dur), MT, px(p.tMax) - px(p.dur), h - MT - MB)
      }
      g.strokeStyle = '#334155'
      g.lineWidth = 1
      g.strokeRect(ML + 0.5, MT + 0.5, w - ML - MR - 1, h - MT - MB - 1)
      g.fillStyle = p.q.color
      g.font = `bold 13px ${FONT}`
      g.textAlign = 'left'
      g.fillText(`${p.q.name}〔${p.q.unit}〕`, ML + 6, MT + 11)
      g.fillStyle = '#64748b'
      g.font = `11px ${FONT}`
      g.textAlign = 'right'
      g.fillText('t〔s〕', w - MR - 4, h - MB - 8)
      cache.current = { key, el }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(cache.current.el, 0, 0)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    if (p.hidden) {
      ctx.fillStyle = 'rgba(241,245,249,0.92)'
      ctx.fillRect(ML + 1, MT + 1, w - ML - MR - 2, h - MT - MB - 2)
      ctx.fillStyle = '#64748b'
      ctx.font = `bold 13px ${FONT}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(p.hidden, (ML + w - MR) / 2, (MT + h - MB) / 2)
      return
    }

    const sc = p.q.scale
    const to = clamp(p.to, 0, p.tMax)
    ctx.save()
    ctx.beginPath()
    ctx.rect(ML, MT, w - ML - MR, h - MT - MB)
    ctx.clip()

    // ---- 曲線 ----
    for (const L of p.lines) {
      const n = Math.min(L.y.length - 1, Math.floor(to / p.dt + 1e-9))
      if (n < 0) continue
      ctx.globalAlpha = L.alpha ?? 1
      ctx.strokeStyle = L.color
      ctx.lineWidth = L.width ?? 3
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      ctx.setLineDash(L.dash ?? [])
      ctx.beginPath()
      // 画面の1ピクセルあたり1点ほどに間引く
      const stride = Math.max(1, Math.floor(n / Math.max(1, w - ML - MR)))
      ctx.moveTo(px(0), py(L.y[0] * sc))
      for (let i = stride; i <= n; i += stride) ctx.lineTo(px(i * p.dt), py(L.y[i] * sc))
      ctx.lineTo(px(to), py(valueAt(L.y, p.dt, to) * sc))
      ctx.stroke()
      ctx.setLineDash([])
      ctx.globalAlpha = 1
    }

    // ---- 接線 ----
    const main = p.lines.find((L) => L.main)
    if (p.tangent && main && p.cursor !== null && p.cursor <= to + 1e-9) {
      const t = p.cursor
      const y = valueAt(main.y, p.dt, t) * sc
      const s = valueAt(p.tangent.slope, p.dt, t) * sc
      const half = p.tMax * 0.08
      ctx.strokeStyle = '#111827'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(px(t - half), py(y - half * s))
      ctx.lineTo(px(t + half), py(y + half * s))
      ctx.stroke()
    }
    ctx.restore()

    // ---- 時刻カーソル ----
    const dg = digitsFor(Math.max(Math.abs(p.lo), Math.abs(p.hi)))
    if (p.cursor !== null) {
      const cx = px(p.cursor)
      ctx.strokeStyle = '#111827'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(cx, MT)
      ctx.lineTo(cx, h - MB)
      ctx.stroke()
      if (main && p.cursor <= to + 1e-9) {
        const v = valueAt(main.y, p.dt, p.cursor) * sc
        ctx.fillStyle = main.color
        ctx.strokeStyle = '#fff'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(cx, py(clamp(v, p.lo, p.hi)), 5, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
      }
    }

    // ---- 読み取りの文字（右上） ----
    const notes: string[] = []
    if (p.cursor !== null && main && p.cursor <= to + 1e-9) {
      notes.push(`t = ${fmt(p.cursor, tDigits(p.tMax))} s　${p.q.name} = ${fmt(valueAt(main.y, p.dt, p.cursor) * sc, dg)} ${p.q.unit}`)
    }
    if (p.notes) notes.push(...p.notes)
    ctx.font = `bold 12px ${FONT}`
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    notes.forEach((text, k) => {
      const tw = ctx.measureText(text).width
      ctx.fillStyle = 'rgba(255,255,255,0.9)'
      ctx.fillRect(w - MR - tw - 10, MT + 3 + k * 17, tw + 8, 16)
      ctx.fillStyle = '#111827'
      ctx.fillText(text, w - MR - 6, MT + 11 + k * 17)
    })

    // ---- 凡例（左下） ----
    if (p.legend?.length) {
      let lx = ML + 8
      const ly = h - MB - 10
      ctx.font = `11px ${FONT}`
      ctx.textAlign = 'left'
      for (const it of p.legend) {
        const tw = ctx.measureText(it.text).width
        ctx.fillStyle = 'rgba(255,255,255,0.9)'
        ctx.fillRect(lx - 3, ly - 8, tw + 30, 16)
        ctx.strokeStyle = it.color
        ctx.lineWidth = 2.5
        ctx.setLineDash(it.dash ? [5, 4] : [])
        ctx.beginPath()
        ctx.moveTo(lx, ly)
        ctx.lineTo(lx + 20, ly)
        ctx.stroke()
        ctx.setLineDash([])
        ctx.fillStyle = '#334155'
        ctx.fillText(it.text, lx + 24, ly)
        lx += 34 + tw
      }
    }
  })

  const local = (e: React.PointerEvent) => e.clientX - canvas.current!.getBoundingClientRect().left
  const onDown = (e: React.PointerEvent) => {
    if (!p.onScrub || p.hidden) return
    e.currentTarget.setPointerCapture(e.pointerId)
    scrubbing.current = true
    p.onScrub(Math.min(tFromPx(local(e)), p.dur))
  }
  const onMove = (e: React.PointerEvent) => {
    if (!scrubbing.current || !p.onScrub) return
    p.onScrub(Math.min(tFromPx(local(e)), p.dur))
  }
  const onUp = () => {
    scrubbing.current = false
  }

  const label = `${p.q.name}-tグラフ`
  return (
    <div ref={wrap} className="w-full" data-plot={p.q.name}>
      <canvas
        ref={canvas}
        role="img"
        aria-label={p.hidden ? `${label}（${p.hidden}）` : label}
        style={{ width: '100%', height: h }}
        className={p.onScrub ? 'scrub-surface cursor-ew-resize' : ''}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      />
    </div>
  )
}
