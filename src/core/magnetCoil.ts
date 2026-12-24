// 場面A：磁石とコイル。コイル（半径 a、巻数 N）は軸上に1〜5個並び、磁石（磁気双極子 m）は軸上の位置 X を動く。
// コイルが1個のときは原点に置く。正の向き n は +x。磁石の N極が +x 側のとき m > 0。
// コイルを複数にしたときの合計（s.phi・s.dphi・s.V）は、全部を同じ向きに直列につないだときの値。
import { G, MU0, SAMPLES, T_HAND } from './constants'
import { deriv, gauss, gridDt, resample, sample, type Run } from './series'

export type CoilParams = {
  /** 巻数 */
  N: number
  /** コイルの半径〔m〕 */
  a: number
  /** 磁気モーメント〔A·m²〕（N極が +x 側なら正） */
  m: number
}

export type ADrive = 'hand' | 'const' | 'fall' | 'spring'

export type AParams = CoilParams & {
  /** 一定の速さ〔m/s〕 */
  v: number
  /** 落下：はじめの高さ（コイルの中心から上へ）〔m〕 */
  h0: number
  /** ばね：振幅〔m〕・周期〔s〕 */
  amp: number
  period: number
  /** コイルの数（一定の速さ・落下のとき）と間隔〔m〕 */
  coils: number
  spacing: number
}

/** 磁石が動ける範囲（±）〔m〕 */
export const X_RANGE = 0.1

export const A_DEFAULT: AParams = { N: 100, a: 0.02, m: 1, v: 0.02, h0: 0.15, amp: 0.08, period: 2, coils: 1, spacing: 0.1 }
export const MAX_COILS = 5

/** 1巻きあたりの磁束〔Wb〕 */
export const phiA = (X: number, p: CoilParams) => (MU0 * p.m * p.a ** 2) / (2 * (p.a ** 2 + X ** 2) ** 1.5)

/** dΦ/dX〔Wb/m〕 */
export const dPhiDXA = (X: number, p: CoilParams) => (-1.5 * MU0 * p.m * p.a ** 2 * X) / (p.a ** 2 + X ** 2) ** 2.5

/** 起電力〔V〕：V = −N dΦ/dt = −N (dΦ/dX)·v */
export const emfA = (X: number, v: number, p: CoilParams) => -p.N * dPhiDXA(X, p) * v

/** コイルの中心の位置〔m〕。複数にできるのは一定の速さと落下だけ */
export function coilPositions(p: AParams, drive: ADrive): number[] {
  const n = drive === 'const' || drive === 'fall' ? Math.max(1, Math.min(MAX_COILS, Math.round(p.coils))) : 1
  if (n === 1) return [0]
  // 落下：1個目を原点に置き、下（+x）へ並べる。一定の速さ：原点を中心に並べる
  const shift = drive === 'fall' ? 0 : ((n - 1) * p.spacing) / 2
  return Array.from({ length: n }, (_, k) => k * p.spacing - shift)
}

/** 磁石が動く範囲〔m〕 */
export function travelA(p: AParams, drive: ADrive): { from: number; to: number } {
  const c = coilPositions(p, drive)
  const last = c[c.length - 1]
  if (drive === 'fall') return { from: -p.h0, to: last + X_RANGE }
  if (drive === 'spring') return { from: -p.amp, to: p.amp }
  return { from: c[0] - X_RANGE, to: last + X_RANGE }
}

/** 位置と速度の列から、Φ・dΦ/dt・V をそろえた記録を作る。コイルが複数なら、コイルごとの値（phi0, V0, …）も入れる */
export function runFromMotionA(X: number[], v: number[], p: CoilParams, tMax: number, dur: number, coils: number[] = [0]): Run {
  const s: Record<string, number[]> = { X, v }
  const phi = X.map(() => 0)
  const dphi = X.map(() => 0)
  coils.forEach((c, k) => {
    const pk = X.map((x) => phiA(x - c, p))
    const dk = X.map((x, i) => dPhiDXA(x - c, p) * v[i])
    pk.forEach((y, i) => (phi[i] += y))
    dk.forEach((y, i) => (dphi[i] += y))
    if (coils.length > 1) {
      s[`phi${k}`] = pk
      s[`dphi${k}`] = dk
      s[`V${k}`] = dk.map((d) => -p.N * d)
    }
  })
  s.phi = phi
  s.dphi = dphi
  s.V = dphi.map((d) => -p.N * d)
  return { tMax, dt: gridDt(tMax), dur, s }
}

/** 自動で動かすときの記録 */
export function buildA(p: AParams, drive: Exclude<ADrive, 'hand'>): Run {
  const coils = coilPositions(p, drive)
  const { from, to } = travelA(p, drive)
  if (drive === 'const') {
    // 10 s で通り抜けられないときは、時間軸を 5 s きざみでのばす
    const need = (to - from) / p.v
    const tMax = need <= T_HAND ? T_HAND : Math.ceil(need / 5 - 1e-9) * 5
    const dur = Math.min(tMax, need)
    const X = sample(tMax, (t) => from + p.v * Math.min(t, dur))
    const v = sample(tMax, (t) => (t <= dur ? p.v : 0))
    return runFromMotionA(X, v, p, tMax, dur, coils)
  }
  if (drive === 'fall') {
    // 軸を鉛直にし、磁石を高さ h0 から静かに放す（磁気ブレーキは無視）。下向きを +x とする
    const dur = Math.sqrt((2 * (to - from)) / G)
    const tMax = Math.ceil(dur * 10 - 1e-9) / 10
    const X = sample(tMax, (t) => from + 0.5 * G * Math.min(t, dur) ** 2)
    const v = sample(tMax, (t) => (t <= dur ? G * t : 0))
    return runFromMotionA(X, v, p, tMax, dur, coils)
  }
  // ばね：X = −A cos ωt（左端から静かに放す）
  const w = (2 * Math.PI) / p.period
  const X = sample(T_HAND, (t) => -p.amp * Math.cos(w * t))
  const v = sample(T_HAND, (t) => p.amp * w * Math.sin(w * t))
  return runFromMotionA(X, v, p, T_HAND, T_HAND)
}

/** 手で動かした記録（時刻は不ぞろい）から作る。位置をならしてから速度を求める */
export function handA(raw: { t: number; x: number }[], p: CoilParams, dur: number): Run {
  const tMax = T_HAND
  const dt = gridDt(tMax)
  const n = Math.min(SAMPLES, Math.round(dur / dt))
  const X = gauss(resample(raw, tMax, dur), 4, n)
  const v = gauss(deriv(X.slice(0, n + 1), dt), 4).concat(Array.from({ length: SAMPLES - n }, () => 0))
  for (let i = n + 1; i <= SAMPLES; i++) X[i] = X[n]
  return runFromMotionA(X, v, p, tMax, dur)
}
