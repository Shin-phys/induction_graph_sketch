// 手で動かしているあいだの表示用：遅れの小さいならし方（位置は指数移動平均、速度は直近の差分をならしたもの）
const X_TAU = 0.05
const V_WINDOW = 0.1
const V_TAU = 0.12

export class LiveFilter {
  private x: number | null = null
  private v = 0
  private t = 0
  private hist: { t: number; x: number }[] = []

  push(t: number, raw: number): { x: number; v: number } {
    if (this.x === null) {
      this.x = raw
      this.t = t
      this.hist = [{ t, x: raw }]
      return { x: raw, v: 0 }
    }
    const dt = Math.max(1e-4, t - this.t)
    this.t = t
    this.x += (raw - this.x) * (1 - Math.exp(-dt / X_TAU))
    this.hist.push({ t, x: this.x })
    while (this.hist.length > 2 && this.hist[1].t <= t - V_WINDOW) this.hist.shift()
    const old = this.hist[0]
    const rawV = t - old.t > 1e-4 ? (this.x - old.x) / (t - old.t) : 0
    this.v += (rawV - this.v) * (1 - Math.exp(-dt / V_TAU))
    return { x: this.x, v: this.v }
  }
}
