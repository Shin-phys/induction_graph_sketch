// 時系列（等間隔の標本）の型と、補間・平滑化・微分・積分・目盛りの計算
import { SAMPLES } from './constants'

/**
 * 1回の運動の記録。標本は t = 0, dt, 2dt, …, tMax（SAMPLES + 1 個）。
 * dur より後ろは運動が終わっている（値は保つ）。値はすべて SI 単位。
 */
export type Run = {
  tMax: number
  dt: number
  dur: number
  s: Record<string, number[]>
}

export const gridDt = (tMax: number) => tMax / SAMPLES
export const timeAt = (run: Run, i: number) => i * run.dt

/** 時刻 t の値（線形補間） */
export function valueAt(y: number[], dt: number, t: number): number {
  if (!y.length) return 0
  const f = t / dt
  const i = Math.floor(f)
  if (i < 0) return y[0]
  if (i >= y.length - 1) return y[y.length - 1]
  return y[i] + (y[i + 1] - y[i]) * (f - i)
}

/** 標本を関数から作る */
export function sample(tMax: number, f: (t: number) => number): number[] {
  const dt = gridDt(tMax)
  return Array.from({ length: SAMPLES + 1 }, (_, i) => f(i * dt))
}

/** ガウス平滑化（標準偏差 sigma は標本の個数で）。0〜n の範囲だけを使い、端は折り返さずに重みを正規化する */
export function gauss(y: number[], sigma: number, n = y.length - 1): number[] {
  if (sigma <= 0) return y.slice()
  const r = Math.ceil(sigma * 3)
  const w = Array.from({ length: 2 * r + 1 }, (_, k) => Math.exp(-((k - r) ** 2) / (2 * sigma * sigma)))
  const out = y.slice()
  for (let i = 0; i <= n; i++) {
    let s = 0
    let ws = 0
    for (let k = -r; k <= r; k++) {
      const j = i + k
      if (j < 0 || j > n) continue
      s += y[j] * w[k + r]
      ws += w[k + r]
    }
    out[i] = s / ws
  }
  return out
}

/** 微分（中心差分、端は片側差分） */
export function deriv(y: number[], dt: number): number[] {
  const n = y.length
  if (n < 2) return y.map(() => 0)
  return y.map((_, i) => {
    if (i === 0) return (y[1] - y[0]) / dt
    if (i === n - 1) return (y[n - 1] - y[n - 2]) / dt
    return (y[i + 1] - y[i - 1]) / (2 * dt)
  })
}

/** 0 からの積分（台形公式） */
export function cumTrapz(y: number[], dt: number): number[] {
  const out = [0]
  for (let i = 1; i < y.length; i++) out.push(out[i - 1] + ((y[i - 1] + y[i]) / 2) * dt)
  return out
}

/** 記録（時刻は不ぞろい）を等間隔に取り直す。dur より後ろは終わりの値を保つ */
export function resample(raw: { t: number; x: number }[], tMax: number, dur: number): number[] {
  const dt = gridDt(tMax)
  if (!raw.length) return Array.from({ length: SAMPLES + 1 }, () => 0)
  let k = 0
  return Array.from({ length: SAMPLES + 1 }, (_, i) => {
    const t = Math.min(i * dt, dur)
    while (k + 1 < raw.length && raw[k + 1].t <= t) k++
    const a = raw[k]
    const b = raw[k + 1]
    if (t <= a.t || !b) return a.x
    return a.x + ((b.x - a.x) * (t - a.t)) / (b.t - a.t)
  })
}

export const maxAbs = (y: number[], n = y.length - 1) => {
  let m = 0
  for (let i = 0; i <= n && i < y.length; i++) m = Math.max(m, Math.abs(y[i]))
  return m
}

/** 値が収まる、1・2・5 の系列のきりのよい範囲 */
export function niceLim(need: number, min = 0): number {
  const v = Math.max(need * 1.04, min, 1e-12)
  const e = Math.floor(Math.log10(v))
  for (const m of [1, 2, 5, 10]) {
    const c = m * 10 ** e
    if (v <= c * (1 + 1e-9)) return Number(c.toPrecision(3))
  }
  return 10 ** (e + 1)
}

/** 範囲 lim に引く方眼の間隔 */
export function gridStep(lim: number): number {
  const e = Math.floor(Math.log10(lim) + 1e-9)
  const m = Math.round(lim / 10 ** e)
  const s = m === 1 ? 0.2 : m === 2 ? 0.5 : 1
  return Number((s * 10 ** e).toPrecision(3))
}

/** 時間軸の目盛り：線の間隔と、数字を書く間隔 */
export function timeTicks(tMax: number): { line: number; label: number } {
  const raw = tMax / 10
  const e = Math.floor(Math.log10(raw) + 1e-9)
  const m = raw / 10 ** e
  const line = (m <= 1 ? 1 : m <= 2 ? 2 : 5) * 10 ** e
  return { line: Number(line.toPrecision(3)), label: Number((line * 2).toPrecision(3)) }
}
