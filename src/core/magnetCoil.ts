// 場面A：磁石とコイル。コイル（半径 a、巻数 N）は原点、磁石（磁気双極子 m）は軸上の位置 X を動く。
// 正の向き n は +x。磁石の N極が +x 側のとき m > 0。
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
}

/** 磁石が動ける範囲（±）〔m〕 */
export const X_RANGE = 0.1

export const A_DEFAULT: AParams = { N: 100, a: 0.02, m: 1, v: 0.02, h0: 0.15, amp: 0.08, period: 2 }

/** 1巻きあたりの磁束〔Wb〕 */
export const phiA = (X: number, p: CoilParams) => (MU0 * p.m * p.a ** 2) / (2 * (p.a ** 2 + X ** 2) ** 1.5)

/** dΦ/dX〔Wb/m〕 */
export const dPhiDXA = (X: number, p: CoilParams) => (-1.5 * MU0 * p.m * p.a ** 2 * X) / (p.a ** 2 + X ** 2) ** 2.5

/** 起電力〔V〕：V = −N dΦ/dt = −N (dΦ/dX)·v */
export const emfA = (X: number, v: number, p: CoilParams) => -p.N * dPhiDXA(X, p) * v

/** 位置と速度の列から、Φ・dΦ/dt・V をそろえた記録を作る */
export function runFromMotionA(X: number[], v: number[], p: CoilParams, tMax: number, dur: number): Run {
  const phi = X.map((x) => phiA(x, p))
  const dphi = X.map((x, i) => dPhiDXA(x, p) * v[i])
  const V = dphi.map((d) => -p.N * d)
  return { tMax, dt: gridDt(tMax), dur, s: { X, v, phi, dphi, V } }
}

/** 自動で動かすときの記録 */
export function buildA(p: AParams, drive: Exclude<ADrive, 'hand'>): Run {
  if (drive === 'const') {
    const dur = Math.min(T_HAND, (2 * X_RANGE) / p.v)
    const X = sample(T_HAND, (t) => -X_RANGE + p.v * Math.min(t, dur))
    const v = sample(T_HAND, (t) => (t <= dur ? p.v : 0))
    return runFromMotionA(X, v, p, T_HAND, dur)
  }
  if (drive === 'fall') {
    // 軸を鉛直にし、磁石を高さ h0 から静かに放す（磁気ブレーキは無視）。下向きを +x とする
    const dur = Math.sqrt((2 * (p.h0 + X_RANGE)) / G)
    const tMax = Math.ceil(dur * 10 - 1e-9) / 10
    const X = sample(tMax, (t) => -p.h0 + 0.5 * G * Math.min(t, dur) ** 2)
    const v = sample(tMax, (t) => (t <= dur ? G * t : 0))
    return runFromMotionA(X, v, p, tMax, dur)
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
