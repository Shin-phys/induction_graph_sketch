import { describe, expect, it } from 'vitest'
import { MU0, SAMPLES } from './constants'
import { A_DEFAULT, X_RANGE, buildA, coilPositions, dPhiDXA, emfA, handA, phiA } from './magnetCoil'
import { B_DEFAULT, X0_RAIL, buildB, circuitOf, handRails, simulateRails } from './rails'
import { cumTrapz, gauss, gridStep, niceLim, resample, timeTicks, valueAt } from './series'

const close = (a: number, b: number, rel = 1e-3) => expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.max(Math.abs(a), Math.abs(b), 1e-30))
const last = (y: number[]) => y[y.length - 1]

describe('series', () => {
  it('niceLim は 1・2・5 の系列で切り上げる', () => {
    expect(niceLim(0.8)).toBe(1)
    expect(niceLim(1.5)).toBe(2)
    expect(niceLim(3)).toBe(5)
    expect(niceLim(7)).toBe(10)
    expect(niceLim(0.012)).toBe(0.02)
    expect(niceLim(42)).toBe(50)
  })
  it('方眼と時間軸の目盛り', () => {
    expect(gridStep(1)).toBe(0.2)
    expect(gridStep(2)).toBe(0.5)
    expect(gridStep(50)).toBe(10)
    expect(timeTicks(10)).toEqual({ line: 1, label: 2 })
    expect(timeTicks(0.3)).toEqual({ line: 0.05, label: 0.1 })
  })
  it('valueAt は線形補間し、範囲外は端の値', () => {
    expect(valueAt([0, 10, 20], 0.5, 0.25)).toBe(5)
    expect(valueAt([0, 10, 20], 0.5, 5)).toBe(20)
  })
  it('gauss は定数を変えない', () => {
    const y = Array.from({ length: 50 }, () => 3)
    gauss(y, 4).forEach((v) => close(v, 3, 1e-12))
  })
  it('resample は終わりの値を保つ', () => {
    const y = resample(
      [
        { t: 0, x: 0 },
        { t: 1, x: 1 },
      ],
      10,
      1,
    )
    expect(y.length).toBe(SAMPLES + 1)
    close(valueAt(y, 0.01, 0.5), 0.5)
    expect(last(y)).toBe(1)
  })
})

describe('場面A：磁石とコイル', () => {
  const p = A_DEFAULT
  it('中心の磁束は μ0 m / (2a)', () => {
    close(phiA(0, p), (MU0 * p.m) / (2 * p.a), 1e-12)
  })
  it('既定値で Φ の最大は約 31 μWb、一定の速さでの V の最大は約 2.7 mV', () => {
    close(phiA(0, p) * 1e6, 31.4, 2e-3)
    close(Math.max(...buildA(p, 'const').s.V) * 1e3, 2.7, 5e-3)
  })
  it('dΦ/dX は数値微分と一致する', () => {
    for (const X of [-0.03, -0.01, 0.004, 0.02]) {
      const h = 1e-6
      close(dPhiDXA(X, p), (phiA(X + h, p) - phiA(X - h, p)) / (2 * h), 1e-6)
    }
  })
  it('起電力は中心で 0、X = ±a/2 で極値', () => {
    expect(emfA(0, 0.05, p)).toBe(0)
    const f = (X: number) => Math.abs(emfA(X, 0.05, p))
    const peak = p.a / 2
    expect(f(peak)).toBeGreaterThan(f(peak * 0.95))
    expect(f(peak)).toBeGreaterThan(f(peak * 1.05))
    close(f(peak), f(-peak), 1e-12)
  })
  it('右へ通過すると、中心の手前で V < 0、過ぎてから V > 0（N極が右）', () => {
    expect(emfA(-0.01, 0.05, p)).toBeLessThan(0)
    expect(emfA(0.01, 0.05, p)).toBeGreaterThan(0)
  })
  it('一定の速さで通過：V の積分は −N[Φ(終) − Φ(始)]、速さを変えても同じ', () => {
    for (const v of [0.05, 0.1]) {
      const run = buildA({ ...p, v }, 'const')
      const area = last(cumTrapz(run.s.V, run.dt))
      const expected = -p.N * (last(run.s.phi) - run.s.phi[0])
      expect(Math.abs(area - expected)).toBeLessThan(1e-3 * p.N * phiA(0, p))
    }
    // 片道の前半だけ：V の積分 = −N(Φ中心 − Φ始め)
    const run = buildA(p, 'const')
    const half = run.s.V.slice(0, Math.round(run.dur / 2 / run.dt) + 1)
    close(last(cumTrapz(half, run.dt)), -p.N * (phiA(0, p) - phiA(-X_RANGE, p)), 1e-3)
  })
  it('速さ2倍で、V の山は約2倍の高さ', () => {
    const a = buildA({ ...p, v: 0.05 }, 'const')
    const b = buildA({ ...p, v: 0.1 }, 'const')
    close(Math.max(...b.s.V) / Math.max(...a.s.V), 2, 2e-2)
  })
  it('落下：後半の山のほうが高い', () => {
    const run = buildA(p, 'fall')
    const neg = Math.min(...run.s.V)
    const pos = Math.max(...run.s.V)
    expect(pos).toBeGreaterThan(-neg)
    expect(run.tMax).toBeGreaterThanOrEqual(run.dur)
  })
  it('S極を右にすると符号が反転する', () => {
    close(emfA(0.01, 0.05, { ...p, m: -p.m }), -emfA(0.01, 0.05, p), 1e-12)
  })
  it('手で一定の速さで動かした記録は、解析式とほぼ一致する', () => {
    const raw = Array.from({ length: 1001 }, (_, k) => ({ t: k / 100, x: -X_RANGE + p.v * (k / 100) }))
    const run = handA(raw, p, 10)
    const ref = buildA(p, 'const')
    // 中央付近（端の平滑化の影響を除く）で比べる
    for (const t of [4, 4.6, 5.4, 6]) close(valueAt(run.s.V, run.dt, t), valueAt(ref.s.V, ref.dt, t), 0.05)
  })
})

describe('場面A：コイルを複数にする', () => {
  const p = { ...A_DEFAULT, coils: 3, spacing: 0.1 }
  const peaksOf = (run: ReturnType<typeof buildA>, k: number) => ({ max: Math.max(...run.s[`V${k}`]), min: Math.min(...run.s[`V${k}`]) })
  it('コイルの位置：一定の速さは原点を中心に、落下は原点から下へ並ぶ', () => {
    expect(coilPositions(p, 'const').map((c) => Number(c.toFixed(6)))).toEqual([-0.1, 0, 0.1])
    expect(coilPositions(p, 'fall').map((c) => Number(c.toFixed(6)))).toEqual([0, 0.1, 0.2])
    expect(coilPositions(p, 'spring')).toEqual([0])
    expect(coilPositions(p, 'hand')).toEqual([0])
  })
  it('合計は、コイルごとの値の和', () => {
    const run = buildA(p, 'fall')
    for (const i of [10, 400, 800]) {
      close(run.s.V[i], run.s.V0[i] + run.s.V1[i] + run.s.V2[i], 1e-9)
      close(run.s.phi[i], run.s.phi0[i] + run.s.phi1[i] + run.s.phi2[i], 1e-9)
    }
  })
  it('一定の速さ：時間軸がのび、3つの山は同じ高さで、等しい時間間隔で並ぶ', () => {
    const run = buildA(p, 'const')
    expect(run.tMax).toBe(20)
    close(run.dur, 0.4 / p.v, 1e-9)
    const h = [0, 1, 2].map((k) => peaksOf(run, k).max)
    close(h[0], h[1], 1e-3)
    close(h[1], h[2], 1e-3)
    // 中心を通る時刻（V の符号が変わる時刻）は 5 s ずつずれる
    const cross = [0, 1, 2].map((k) => {
      const V = run.s[`V${k}`]
      const i = V.findIndex((y, j) => j > 0 && V[j - 1] < 0 && y >= 0)
      return i * run.dt
    })
    close(cross[1] - cross[0], 0.1 / p.v, 1e-2)
    close(cross[2] - cross[1], 0.1 / p.v, 1e-2)
  })
  it('落下：下のコイルほど山が高く、間隔が短い', () => {
    const run = buildA(p, 'fall')
    const h = [0, 1, 2].map((k) => peaksOf(run, k).max)
    expect(h[1]).toBeGreaterThan(h[0])
    expect(h[2]).toBeGreaterThan(h[1])
    const tPeak = [0, 1, 2].map((k) => run.s[`V${k}`].indexOf(h[k]) * run.dt)
    expect(tPeak[2] - tPeak[1]).toBeLessThan(tPeak[1] - tPeak[0])
  })
})

describe('場面B：平行レールと導体棒', () => {
  const p = B_DEFAULT
  const tau = (p.mass * p.R) / (p.B * p.B * p.l * p.l)
  it('既定値で τ = 5 s', () => close(tau, 5, 1e-12))
  it('一定の速さで V = −Blv、Φ = Blx', () => {
    const run = buildB(p, 'const')
    run.s.V.forEach((V) => close(V, -p.B * p.l * p.v, 1e-12))
    close(run.s.phi[500], p.B * p.l * (X0_RAIL + p.v * 5), 1e-9)
  })
  it('初速で放す：数値解が v0 e^(−t/τ) と 1e-6 以内で一致', () => {
    const run = buildB(p, 'release')
    for (const i of [100, 300, 700, 1000]) close(run.s.v[i], p.v0 * Math.exp(-(i * run.dt) / tau), 1e-6)
    close(last(run.s.x), X0_RAIL + p.v0 * tau * (1 - Math.exp(-10 / tau)), 1e-6)
  })
  it('初速で放す：運動エネルギーの減少 = ジュール熱', () => {
    const run = buildB(p, 'release')
    close(run.s.KE[0] - last(run.s.KE), last(run.s.Q), 1e-3)
  })
  it('一定の力で引く：v は FR/(B²l²) に近づき、外力の仕事 = 運動エネルギー + ジュール熱', () => {
    const vt = (p.F * p.R) / (p.B * p.B * p.l * p.l)
    const run = simulateRails(circuitOf(p), X0_RAIL, 0, p.F, 60)
    close(last(run.s.v), vt, 1e-4)
    const run10 = buildB(p, 'pull')
    close(run10.s.v[1000], vt * (1 - Math.exp(-10 / tau)), 1e-6)
    close(last(run10.s.W), last(run10.s.KE) + last(run10.s.Q), 1e-3)
  })
  it('棒を右へ動かすと V < 0（正の向きは時計回り）、止まると V = 0', () => {
    const raw = [
      { t: 0, x: 0.5 },
      { t: 2, x: 1.5 },
      { t: 10, x: 1.5 },
    ]
    const run = handRails(raw, circuitOf(p), 10)
    expect(valueAt(run.s.V, run.dt, 1)).toBeLessThan(0)
    expect(Math.abs(valueAt(run.s.V, run.dt, 6))).toBeLessThan(1e-9)
    close(valueAt(run.s.phi, run.dt, 6), p.B * p.l * 1.5, 1e-6)
  })
})
