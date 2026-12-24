// 場面B・E：レールと導体棒。磁場 B は紙面の表→裏の向きに一様。左端（x = 0）が閉じた回路。
// 正の向き n は B と同じ（表→裏）なので、回路の正の向きは見て時計回り。
// 棒が右へ動いて面積が増えると、V = −B l v は負になる。
import { H_RK4, SAMPLES, T_HAND } from './constants'
import { solve } from './integrate'
import { cumTrapz, deriv, gauss, gridDt, resample, sample, type Run } from './series'

export type RailShape = {
  /** 位置 x でのレールの間隔〔m〕 */
  width: (x: number) => number
  /** 0〜x の面積〔m²〕 */
  area: (x: number) => number
}

export const parallelRails = (l: number): RailShape => ({ width: () => l, area: (x) => l * x })

export type RailCircuit = {
  B: number
  /** 棒の質量〔kg〕 */
  mass: number
  shape: RailShape
  /** 回路の抵抗〔Ω〕（位置で変わってよい） */
  resistance: (x: number) => number
}

export type BDrive = 'hand' | 'const' | 'release' | 'pull'

export type BParams = {
  B: number
  l: number
  R: number
  mass: number
  /** 一定の速さ〔m/s〕・初速〔m/s〕・引く力〔N〕 */
  v: number
  v0: number
  F: number
}

export const B_DEFAULT: BParams = { B: 0.5, l: 0.2, R: 0.5, mass: 0.1, v: 0.5, v0: 1, F: 0.02 }
/** 棒のはじめの位置〔m〕 */
export const X0_RAIL = 0.5
/** 手で動かすときのレールの長さ〔m〕 */
export const HAND_RAIL = 3

export const circuitOf = (p: BParams): RailCircuit => ({ B: p.B, mass: p.mass, shape: parallelRails(p.l), resistance: () => p.R })

/** 位置・速度の列から、Φ・V・I・エネルギーをそろえた記録を作る。F は外から加える力の列 */
export function runFromMotionRails(x: number[], v: number[], F: number[], c: RailCircuit, tMax: number, dur: number): Run {
  const dt = gridDt(tMax)
  const l = x.map((xi) => c.shape.width(xi))
  const phi = x.map((xi) => c.B * c.shape.area(xi))
  const dphi = v.map((vi, i) => c.B * l[i] * vi)
  const V = dphi.map((d) => -d)
  const I = V.map((Vi, i) => Vi / c.resistance(x[i]))
  const KE = v.map((vi) => 0.5 * c.mass * vi * vi)
  const Q = cumTrapz(
    I.map((Ii, i) => Ii * Ii * c.resistance(x[i])),
    dt,
  )
  const W = cumTrapz(
    F.map((f, i) => f * v[i]),
    dt,
  )
  return { tMax, dt, dur, s: { x, v, l, phi, dphi, V, I, KE, Q, W, F } }
}

/** 運動方程式 m dv/dt = F − B² l(x)² v / R(x) を解く */
export function simulateRails(c: RailCircuit, x0: number, v0: number, F: number, tMax = T_HAND): Run {
  const f = (_t: number, s: [number, number]): [number, number] => {
    const l = c.shape.width(s[0])
    return [s[1], (F - (c.B * c.B * l * l * s[1]) / c.resistance(s[0])) / c.mass]
  }
  const states = solve(f, [x0, v0], tMax, gridDt(tMax), H_RK4)
  return runFromMotionRails(
    states.map((s) => s[0]),
    states.map((s) => s[1]),
    states.map(() => F),
    c,
    tMax,
    tMax,
  )
}

export function buildB(p: BParams, drive: Exclude<BDrive, 'hand'>): Run {
  const c = circuitOf(p)
  if (drive === 'const') {
    // 一定の速さを保つには、磁場から受ける力と同じ大きさの力で引きつづける
    const x = sample(T_HAND, (t) => X0_RAIL + p.v * t)
    const v = sample(T_HAND, () => p.v)
    const F = v.map((vi) => (p.B * p.B * p.l * p.l * vi) / p.R)
    return runFromMotionRails(x, v, F, c, T_HAND, T_HAND)
  }
  if (drive === 'release') return simulateRails(c, X0_RAIL, p.v0, 0)
  return simulateRails(c, X0_RAIL, 0, p.F)
}

/** 手で動かした記録から作る。外力は「運動方程式を満たす力」として逆算する */
export function handRails(raw: { t: number; x: number }[], c: RailCircuit, dur: number): Run {
  const tMax = T_HAND
  const dt = gridDt(tMax)
  const n = Math.min(SAMPLES, Math.round(dur / dt))
  const x = gauss(resample(raw, tMax, dur), 4, n)
  const v = gauss(deriv(x.slice(0, n + 1), dt), 4).concat(Array.from({ length: SAMPLES - n }, () => 0))
  for (let i = n + 1; i <= SAMPLES; i++) x[i] = x[n]
  const a = deriv(v, dt)
  const F = v.map((vi, i) => c.mass * a[i] + (c.B * c.B * c.shape.width(x[i]) ** 2 * vi) / c.resistance(x[i]))
  return runFromMotionRails(x, v, F, c, tMax, dur)
}
