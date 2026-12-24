// 4次のルンゲ＝クッタ法（状態は [x, v]）
export type State = [number, number]
export type Deriv = (t: number, s: State) => State

export function rk4Step(f: Deriv, t: number, s: State, h: number): State {
  const k1 = f(t, s)
  const k2 = f(t + h / 2, [s[0] + (h / 2) * k1[0], s[1] + (h / 2) * k1[1]])
  const k3 = f(t + h / 2, [s[0] + (h / 2) * k2[0], s[1] + (h / 2) * k2[1]])
  const k4 = f(t + h, [s[0] + h * k3[0], s[1] + h * k3[1]])
  return [s[0] + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]), s[1] + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])]
}

/** 0〜tMax を刻み h で解き、出力の刻み dtOut ごとに状態を返す（dtOut は h の整数倍とする） */
export function solve(f: Deriv, s0: State, tMax: number, dtOut: number, h: number): State[] {
  const per = Math.max(1, Math.round(dtOut / h))
  const hh = dtOut / per
  const out: State[] = [s0]
  let s = s0
  let t = 0
  const n = Math.round(tMax / dtOut)
  for (let i = 1; i <= n; i++) {
    for (let k = 0; k < per; k++) {
      s = rk4Step(f, t, s, hh)
      t += hh
    }
    out.push(s)
  }
  return out
}
