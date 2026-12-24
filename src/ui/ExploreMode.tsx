// 「動かして見る」：磁石や棒を動かし、x-t（X-t）・Φ-t・V-t を同じ時刻カーソルで見る
import { useEffect, useMemo, useRef, useState } from 'react'
import { SAMPLES, T_HAND } from '../core/constants'
import { LiveFilter } from '../core/live'
import { A_DEFAULT, MAX_COILS, X_RANGE, buildA, coilPositions, dPhiDXA, handA, phiA, travelA, type ADrive, type AParams, type CoilParams } from '../core/magnetCoil'
import { B_DEFAULT, HAND_RAIL, X0_RAIL, buildB, circuitOf, handRails, type BDrive, type BParams } from '../core/rails'
import { gridDt, maxAbs, niceLim, valueAt, type Run } from '../core/series'
import { PlotView, type Line, type Quantity } from './PlotView'
import { Transport, stepOf } from './Transport'
import { Btn, Card, Header, Segmented, Slider, Toggle, digitsFor, fmt, signed } from './common'
import { usePlayer, useWide, useKeys } from './hooks'
import { MagnetCoilView, type Footprint } from './views/MagnetCoilView'
import { RailsView } from './views/RailsView'

export type Scene = 'A' | 'B' | 'C' | 'D' | 'E'
type Phase = 'idle' | 'armed' | 'rec' | 'done'

const C_POS = '#0072b2'
const C_VEL = '#e69f00'
const C_PHI = '#009e73'
const C_EMF = '#d55e00'
/** コイルごとに表示するときの色 */
const COIL_COLORS = ['#d55e00', '#0072b2', '#009e73', '#cc79a7', '#e69f00']

const Q: Record<string, Quantity> = {
  X: { name: 'X', unit: 'cm', scale: 100, color: C_POS },
  phiA: { name: 'Φ', unit: 'μWb', scale: 1e6, color: C_PHI },
  VA: { name: 'V', unit: 'mV', scale: 1e3, color: C_EMF },
  x: { name: 'x', unit: 'm', scale: 1, color: C_POS },
  v: { name: 'v', unit: 'm/s', scale: 1, color: C_VEL },
  phiB: { name: 'Φ', unit: 'Wb', scale: 1, color: C_PHI },
  VB: { name: 'V', unit: 'V', scale: 1, color: C_EMF },
}

const SCENES: [Scene, string, boolean?][] = [
  ['A', 'A 磁石とコイル'],
  ['B', 'B 平行レール'],
  ['C', 'C 回転コイル', true],
  ['D', 'D 電磁石', true],
  ['E', 'E 幅が変わるレール', true],
]

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** 値の範囲に合わせた縦軸（片側だけの値なら 0 から） */
function rangeOf(mn: number, mx: number, floor: number): [number, number] {
  const eps = 1e-9 * Math.max(Math.abs(mn), Math.abs(mx), floor)
  if (mn >= -eps && mx > eps) return [0, niceLim(mx, floor)]
  if (mx <= eps && mn < -eps) return [-niceLim(-mn, floor), 0]
  const L = niceLim(Math.max(Math.abs(mn), Math.abs(mx)), floor)
  return [-L, L]
}
const extent = (y: number[], sc: number, n = y.length - 1): [number, number] => {
  let mn = Infinity
  let mx = -Infinity
  for (let i = 0; i <= n && i < y.length; i++) {
    mn = Math.min(mn, y[i] * sc)
    mx = Math.max(mx, y[i] * sc)
  }
  return mn === Infinity ? [0, 0] : [mn, mx]
}

function blankRun(keys: string[]): Run {
  const s: Record<string, number[]> = {}
  for (const k of keys) s[k] = Array.from({ length: SAMPLES + 1 }, () => 0)
  return { tMax: T_HAND, dt: gridDt(T_HAND), dur: T_HAND, s }
}

export function ExploreMode({ initialScene, onHome }: { initialScene: Scene | null; onHome: () => void }) {
  const wide = useWide()
  const [scene, setScene] = useState<Scene>(initialScene === 'B' ? 'B' : 'A')
  const [driveA, setDriveA] = useState<ADrive>('const')
  const [driveB, setDriveB] = useState<BDrive>('const')
  const [pA, setPA] = useState<AParams>(A_DEFAULT)
  const [northRight, setNorthRight] = useState(true)
  const [pB, setPB] = useState<BParams>(B_DEFAULT)
  const [flip, setFlip] = useState(false)
  const [magOnly, setMagOnly] = useState(false)
  const [tangent, setTangent] = useState(true)
  const [overlay, setOverlay] = useState(false)
  const [strobe, setStrobe] = useState(false)
  const [topB, setTopB] = useState<'x' | 'v'>('x')
  const [perCoil, setPerCoil] = useState(false)
  const [condOpen, setCondOpen] = useState(false)

  const [phase, setPhase] = useState<Phase>('idle')
  const [handRun, setHandRun] = useState<Run | null>(null)
  const [pos, setPos] = useState(-0.12)
  const posRef = useRef(-0.12)
  const live = useRef<{ run: Run; last: number; vNow: number }>({
    run: blankRun([]),
    last: -1,
    vNow: 0,
  })
  const raf = useRef(0)
  const stopReq = useRef(false)
  const [revealed, setRevealed] = useState(0)

  const isA = scene === 'A'
  const hand = isA ? driveA === 'hand' : driveB === 'hand'
  const coil: CoilParams = useMemo(() => ({ N: pA.N, a: pA.a, m: northRight ? pA.m : -pA.m }), [pA.N, pA.a, pA.m, northRight])
  const coilPos = isA ? coilPositions(pA, driveA) : [0]
  const multi = coilPos.length > 1
  const each = multi && perCoil
  const autoRun = useMemo<Run | null>(() => {
    if (isA) return driveA === 'hand' ? null : buildA({ ...pA, m: coil.m }, driveA)
    return driveB === 'hand' ? null : buildB(pB, driveB)
  }, [isA, driveA, driveB, pA, pB, coil.m])

  const run: Run | null = hand ? (phase === 'done' ? handRun : phase === 'rec' ? live.current.run : null) : autoRun
  const dur = run?.dur ?? T_HAND
  const tMax = run?.tMax ?? T_HAND
  const player = usePlayer(dur)
  const t = player.t

  // ---- 条件を変えたら、記録を消してはじめから ----
  const startPos = isA ? -0.12 : X0_RAIL
  const resetAll = () => {
    cancelAnimationFrame(raf.current)
    setPhase('idle')
    setHandRun(null)
    player.reset()
    setRevealed(0)
    posRef.current = startPos
    setPos(startPos)
  }
  useEffect(() => {
    resetAll()
    // 落下は一瞬なので、ゆっくり再生を既定にする
    player.setSpeed(autoRun && autoRun.tMax < 1 ? 0.05 : 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, driveA, driveB, autoRun, coil, pB])
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  useEffect(() => {
    if (phase !== 'rec') setRevealed((r) => Math.max(r, t))
  }, [t, phase])

  // ---- 手で動かす：記録 ----
  const derive = (x: number, v: number): Record<string, number> => {
    if (isA) {
      const dphi = dPhiDXA(x, coil) * v
      return { X: x, v, phi: phiA(x, coil), dphi, V: -coil.N * dphi }
    }
    const dphi = pB.B * pB.l * v
    return { x, v, phi: pB.B * pB.l * x, dphi, V: -dphi, I: -dphi / pB.R }
  }
  const startRec = () => {
    const keys = Object.keys(derive(0, 0))
    const L = { run: blankRun(keys), last: -1, vNow: 0 }
    live.current = L
    const raw: { t: number; x: number }[] = []
    const filter = new LiveFilter()
    const t0 = performance.now()
    stopReq.current = false
    setPhase('rec')
    const loop = (now: number) => {
      const tt = Math.min((now - t0) / 1000, T_HAND)
      raw.push({ t: tt, x: posRef.current })
      const f = filter.push(tt, posRef.current)
      const d = derive(f.x, f.v)
      const i = Math.min(SAMPLES, Math.floor(tt / L.run.dt + 1e-9))
      for (let j = L.last + 1; j <= i; j++) for (const k of keys) L.run.s[k][j] = d[k]
      L.last = Math.max(L.last, i)
      L.vNow = f.v
      player.setT(tt)
      if (tt < T_HAND && !stopReq.current) {
        raf.current = requestAnimationFrame(loop)
        return
      }
      const d2 = Math.max(0.2, tt)
      const res = isA ? handA(raw, coil, d2) : handRails(raw, circuitOf(pB), d2)
      setHandRun(res)
      setPhase('done')
      setRevealed(d2)
      player.setT(d2)
    }
    raf.current = requestAnimationFrame(loop)
  }
  const onGrab = () => {
    if (phase === 'armed') startRec()
  }
  const onDrag = (dx: number) => {
    if (phase === 'done') return
    const lim: [number, number] = isA ? [-X_RANGE, X_RANGE] : [0.05, HAND_RAIL - 0.05]
    posRef.current = clamp(posRef.current + dx, lim[0], lim[1])
    setPos(posRef.current)
  }

  // ---- いまの時刻の値 ----
  const recNow = phase === 'rec'
  const val = (k: string): number => {
    if (!run) return 0
    if (recNow) return run.s[k][Math.max(0, live.current.last)] ?? 0
    return valueAt(run.s[k], run.dt, t)
  }
  const objPos = hand && phase !== 'done' ? pos : run ? val(isA ? 'X' : 'x') : 0
  const sgn = flip ? -1 : 1
  const phiNow = run ? val('phi') : isA ? phiA(objPos, coil) : pB.B * pB.l * objPos
  const Vnow = run ? val('V') : 0

  // ---- 縦軸 ----
  const qTop = isA ? Q.X : topB === 'x' ? Q.x : Q.v
  const sum = multi && !each
  const qPhi = isA ? (sum ? { ...Q.phiA, name: 'Φ合計' } : Q.phiA) : Q.phiB
  const qV0 = isA ? (sum ? { ...Q.VA, name: 'V直列' } : Q.VA) : Q.VB
  const qV: Quantity = magOnly ? { ...qV0, name: `|${qV0.name}|` } : qV0
  const nShown = run ? (recNow ? Math.max(0, live.current.last) : SAMPLES) : 0
  const trv = travelA(pA, driveA)
  const topRange: [number, number] = isA
    ? hand
      ? [-10, 10]
      : [Math.floor((trv.from * 100) / 5 + 1e-9) * 5, Math.ceil((trv.to * 100) / 5 - 1e-9) * 5]
    : run
      ? rangeOf(...extent(run.s[topB], 1, hand ? SAMPLES : nShown), topB === 'x' ? 1 : 0.2)
      : topB === 'x'
        ? [0, 5]
        : [-1, 1]
  const phiMax = isA ? (run && !hand ? maxAbs(run.s.phi) : phiA(0, coil)) : pB.B * pB.l * (hand ? HAND_RAIL : Math.max(...(run?.s.x ?? [HAND_RAIL])))
  const phiRange: [number, number] = isA
    ? rangeOf(Math.min(0, sgn * phiMax * qPhi.scale), Math.max(0, sgn * phiMax * qPhi.scale), 1e-9)
    : rangeOf(Math.min(0, sgn * phiMax), Math.max(0, sgn * phiMax), 0.05)
  const vFloor = isA ? 5 : 0.05
  const vMax = run ? (each ? Math.max(...coilPos.map((_, k) => maxAbs(run.s[`V${k}`]))) : maxAbs(run.s.V, nShown)) * qV.scale : 0
  const vLim = niceLim(vMax, recNow || hand ? vFloor * 2 : vFloor)
  const vRange: [number, number] = magOnly ? [0, vLim] : [-vLim, vLim]

  // ---- グラフの線 ----
  const to = recNow ? t : revealed
  const cursor = run ? t : null
  const mul = (y: number[], k: number) => y.map((v) => v * k)
  const lines = useMemo(() => {
    if (!run) return null
    const N = isA ? coil.N : 1
    const fix = (y: number[]) => (sgn === 1 ? y : mul(y, -1))
    if (each) {
      return {
        top: [{ y: run.s.X, color: qTop.color, main: true }] as Line[],
        phi: coilPos.map((_, k) => ({
          y: fix(run.s[`phi${k}`]),
          color: COIL_COLORS[k],
          width: 2.5,
        })) as Line[],
        dphi: fix(run.s.dphi),
        V: coilPos.map((_, k) => ({
          y: magOnly ? run.s[`V${k}`].map(Math.abs) : fix(run.s[`V${k}`]),
          color: COIL_COLORS[k],
          width: 2.5,
        })) as Line[],
      }
    }
    return {
      top: [{ y: run.s[isA ? 'X' : topB], color: qTop.color, main: true }] as Line[],
      phi: [
        {
          y: sgn === 1 ? run.s.phi : mul(run.s.phi, -1),
          color: C_PHI,
          main: true,
        },
      ] as Line[],
      dphi: sgn === 1 ? run.s.dphi : mul(run.s.dphi, -1),
      V: [
        ...(overlay && !magOnly && !each
          ? [
              {
                y: mul(run.s.dphi, sgn * N),
                color: '#64748b',
                width: 2,
                dash: [6, 5],
              },
            ]
          : []),
        {
          y: magOnly ? run.s.V.map(Math.abs) : sgn === 1 ? run.s.V : mul(run.s.V, -1),
          color: C_EMF,
          main: true,
        },
      ] as Line[],
    }
    // 記録中は run.s の配列に書き足されていくので、毎回つくり直す
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, isA, topB, sgn, overlay, magOnly, coil.N, each, coilPos.length, recNow ? t : -1])

  const dgPhi = digitsFor(Math.max(Math.abs(phiRange[0]), Math.abs(phiRange[1])))
  const dgV = digitsFor(vLim)
  const slopeNow = run && tangent && !each && t <= to + 1e-9 ? sgn * val('dphi') : null
  const phiNotes = slopeNow !== null ? [`接線の傾き = ${signed(slopeNow * qPhi.scale, dgPhi)} ${qPhi.unit}/s`] : []
  const vNotes = slopeNow !== null && !magOnly ? [`${isA ? '−N×傾き' : '−傾き'} = ${signed(-(isA ? coil.N : 1) * slopeNow * qV.scale, dgV)} ${qV.unit}`] : []

  // ---- 足あと ----
  const marks: Footprint[] | null = (() => {
    if (!strobe || !run) return null
    const step = run.tMax / 20
    const upto = Math.min(recNow ? t : Math.min(t, to), run.dur)
    const out: Footprint[] = []
    const key = isA ? 'X' : 'x'
    for (let k = 0; k * step <= upto + 1e-9; k++) {
      const tk = k * step
      const p = recNow ? run.s[key][Math.min(live.current.last, Math.round(tk / run.dt))] : valueAt(run.s[key], run.dt, tk)
      out.push({
        pos: p,
        label: k % 2 === 0 ? `${fmt(tk, run.tMax < 1 ? 2 : 0)}` : '',
      })
    }
    return out
  })()

  // ---- 操作 ----
  const busy = phase === 'rec' || phase === 'armed'
  const fullReset = () => {
    if (hand) resetAll()
    else {
      player.reset()
      setRevealed(0)
    }
  }
  const keys: Record<string, () => void> = {
    Space: () => {
      if (!run || recNow) return
      if (player.playing) player.pause()
      else player.play()
    },
    ArrowLeft: () => run && !recNow && player.scrub(Math.max(0, Math.ceil(t / stepOf(tMax) - 1e-6) * stepOf(tMax) - stepOf(tMax))),
    ArrowRight: () => run && !recNow && player.scrub(Math.min(dur, Math.floor(t / stepOf(tMax) + 1e-6) * stepOf(tMax) + stepOf(tMax))),
    r: fullReset,
    '1': () => !busy && setScene('A'),
    '2': () => !busy && setScene('B'),
    t: () => setTangent((v) => !v),
    f: () => setStrobe((v) => !v),
    d: () => setOverlay((v) => !v),
  }
  useKeys(keys)

  const setA = (patch: Partial<AParams>) => setPA((p) => ({ ...p, ...patch }))
  const setB = (patch: Partial<BParams>) => setPB((p) => ({ ...p, ...patch }))
  const tau = (pB.mass * pB.R) / (pB.B * pB.B * pB.l * pB.l)

  const status = (() => {
    if (!hand) return run ? `「▶ 再生」で動かします。グラフの上をドラッグすると、その時刻の様子が見られます。` : ''
    if (phase === 'idle') return `「● 記録」を押してから${isA ? '磁石' : '棒'}をつかむと、記録が始まります（最長 ${T_HAND} 秒）。`
    if (phase === 'armed') return `${isA ? '磁石' : '棒'}をつかむと記録が始まります。`
    if (phase === 'rec') return `記録中　残り ${Math.max(0, Math.ceil(T_HAND - t))} 秒`
    return '記録しました。「▶ 再生」で見直せます。'
  })()

  const condSummary = isA
    ? [
        `N = ${pA.N} 回`,
        `a = ${fmt(pA.a * 100, 1)} cm`,
        `m = ${fmt(pA.m, 1)} A·m²`,
        ...(driveA === 'const'
          ? [`v = ${fmt(pA.v * 100, 0)} cm/s`]
          : driveA === 'fall'
            ? [`高さ ${fmt(pA.h0 * 100, 0)} cm`]
            : driveA === 'spring'
              ? [`振幅 ${fmt(pA.amp * 100, 0)} cm`, `周期 ${fmt(pA.period, 1)} s`]
              : []),
        ...(driveA === 'const' || driveA === 'fall' ? [`コイル ${pA.coils} 個${pA.coils > 1 ? `（間隔 ${fmt(pA.spacing * 100, 0)} cm）` : ''}`] : []),
        northRight ? '右が N極' : '右が S極',
      ].join('・')
    : [
        `B = ${fmt(pB.B, 1)} T`,
        `l = ${fmt(pB.l, 2)} m`,
        `R = ${fmt(pB.R, 1)} Ω`,
        ...(driveB === 'release' || driveB === 'pull' ? [`m = ${fmt(pB.mass, 2)} kg`] : []),
        ...(driveB === 'const' ? [`v = ${fmt(pB.v, 1)} m/s`] : driveB === 'release' ? [`v₀ = ${fmt(pB.v0, 1)} m/s`] : driveB === 'pull' ? [`F = ${fmt(pB.F, 3)} N`] : []),
      ].join('・')

  const plotH = wide ? { top: 150, phi: 175, V: 175 } : { top: 125, phi: 125, V: 125 }
  const showArrowMin = 0.03 * (vLim / qV.scale)

  const view = isA ? (
    <MagnetCoilView
      X={objPos}
      a={pA.a}
      northRight={northRight}
      flip={flip}
      coils={coilPos}
      emfs={coilPos.map((_, k) => (each ? val(`V${k}`) : Vnow))}
      emfMin={showArrowMin}
      lo={hand ? -X_RANGE - 0.03 : trv.from - 0.03}
      hi={hand ? X_RANGE + 0.03 : trv.to + 0.03}
      coilColors={each ? COIL_COLORS : null}
      marks={marks}
      onDrag={hand && phase !== 'done' ? onDrag : undefined}
      onGrab={onGrab}
    />
  ) : (
    <RailsView
      x={objPos}
      xMax={hand ? HAND_RAIL : Math.max(2, Math.ceil(Math.max(...(run?.s.x ?? [2])) * 1.1 * 2) / 2)}
      l={pB.l}
      v={recNow ? live.current.vNow : run ? val('v') : 0}
      current={Vnow / pB.R}
      currentMin={showArrowMin / pB.R}
      flip={flip}
      marks={marks}
      onDrag={hand && phase !== 'done' ? onDrag : undefined}
      onGrab={onGrab}
    />
  )

  const readout = isA
    ? each
      ? coilPos.map((_, k) => `V${'₁₂₃₄₅'[k]} = ${fmt(sgn * val(`V${k}`) * 1e3, dgV)} mV`)
      : [`Φ${multi ? '（合計）' : ''} = ${fmt(sgn * phiNow * 1e6, 1)} μWb`, ...(run ? [`V${multi ? '（直列）' : ''} = ${fmt(sgn * Vnow * 1e3, dgV)} mV`] : [])]
    : [`Φ = ${fmt(sgn * phiNow, 3)} Wb`, ...(run ? [`V = ${fmt(sgn * Vnow, 3)} V`, `I = ${fmt(sgn * (Vnow / pB.R), 3)} A`] : [])]
  const viewNote = isA
    ? (driveA === 'fall' ? '実際は軸が鉛直で、右が下（重力の向き）。磁気ブレーキは考えない。' : 'コイルを横から見た図。右半分が手前。') +
      (multi ? (each ? '各コイルは別々の回路。' : 'コイルは同じ向きに直列につないである。') : '')
    : '上から見た図。磁場 B は紙面の表→裏（×）。縦と横の縮尺は同じではありません。'

  const plots = (
    <div className="flex min-w-0 flex-col gap-2">
      {!isA && (
        <div className="flex items-center gap-2 text-sm text-slate-600">
          上のグラフ
          <Segmented
            label="上のグラフ"
            value={topB}
            options={[
              ['x', 'x-t'],
              ['v', 'v-t'],
            ]}
            onChange={setTopB}
          />
        </div>
      )}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <PlotView
          q={qTop}
          lo={topRange[0]}
          hi={topRange[1]}
          tMax={tMax}
          dt={run?.dt ?? gridDt(tMax)}
          height={plotH.top}
          lines={lines?.top ?? []}
          to={to}
          cursor={cursor}
          dur={dur}
          onScrub={run && !recNow ? player.scrub : undefined}
          hidden={run ? null : hand ? '記録するとグラフになります' : null}
        />
      </div>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <PlotView
          q={qPhi}
          lo={phiRange[0]}
          hi={phiRange[1]}
          tMax={tMax}
          dt={run?.dt ?? gridDt(tMax)}
          height={plotH.phi}
          lines={lines?.phi ?? []}
          to={to}
          cursor={cursor}
          dur={dur}
          tangent={tangent && lines && !each ? { slope: lines.dphi } : null}
          notes={phiNotes}
          onScrub={run && !recNow ? player.scrub : undefined}
        />
      </div>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <PlotView
          q={qV}
          lo={vRange[0]}
          hi={vRange[1]}
          tMax={tMax}
          dt={run?.dt ?? gridDt(tMax)}
          height={plotH.V}
          lines={lines?.V ?? []}
          to={to}
          cursor={cursor}
          dur={dur}
          notes={vNotes}
          legend={
            each
              ? coilPos.map((_, k) => ({
                  text: `コイル${k + 1}`,
                  color: COIL_COLORS[k],
                }))
              : overlay && !magOnly
                ? [
                    { text: magOnly ? '|V|' : 'V', color: C_EMF },
                    {
                      text: isA ? 'N×（Φ-t の傾き）' : 'Φ-t の傾き',
                      color: '#64748b',
                      dash: true,
                    },
                  ]
                : undefined
          }
          onScrub={run && !recNow ? player.scrub : undefined}
        />
      </div>
    </div>
  )

  return (
    <div className="min-h-dvh">
      <Header title="動かして見る" onHome={onHome} />
      <main className="mx-auto flex max-w-6xl flex-col gap-2 p-2">
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-2">
            <Card className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <Segmented label="場面" value={scene} options={SCENES} onChange={setScene} disabled={busy} />
                <span className="text-xs text-slate-500">C〜E は準備中</span>
              </div>
              {isA ? (
                <>
                  <Segmented
                    label="動かし方"
                    value={driveA}
                    options={[
                      ['hand', '手で動かす'],
                      ['const', '一定の速さ'],
                      ['fall', '落下'],
                      ['spring', 'ばねで振動'],
                    ]}
                    onChange={setDriveA}
                    disabled={busy}
                  />
                  {!wide && (
                    <div className="flex items-center gap-2">
                      <p className="flex-1 text-xs leading-snug text-slate-600">{condSummary}</p>
                      <Btn onClick={() => setCondOpen(!condOpen)}>{condOpen ? '閉じる ▴' : '条件を変える ▾'}</Btn>
                    </div>
                  )}
                  {(wide || condOpen) && (
                    <>
                      <div className="flex flex-wrap gap-x-4 gap-y-1">
                        <Slider label="巻数 N" value={pA.N} min={10} max={500} step={10} unit="回" onChange={(v) => setA({ N: v })} disabled={busy} />
                        <Slider label="コイルの半径 a" value={pA.a * 100} min={1} max={3} step={0.5} unit="cm" digits={1} onChange={(v) => setA({ a: v / 100 })} disabled={busy} />
                        <Slider label="磁石の強さ m" value={pA.m} min={0.2} max={2} step={0.1} unit="A·m²" digits={1} onChange={(v) => setA({ m: v })} disabled={busy} />
                        {driveA === 'const' && <Slider label="速さ v" value={pA.v * 100} min={2} max={10} step={1} unit="cm/s" onChange={(v) => setA({ v: v / 100 })} />}
                        {driveA === 'fall' && <Slider label="はじめの高さ" value={pA.h0 * 100} min={5} max={30} step={1} unit="cm" onChange={(v) => setA({ h0: v / 100 })} />}
                        {(driveA === 'const' || driveA === 'fall') && (
                          <>
                            <Slider label="コイルの数" value={pA.coils} min={1} max={MAX_COILS} step={1} unit="個" onChange={(v) => setA({ coils: v })} />
                            <Slider label="コイルの間隔" value={pA.spacing * 100} min={5} max={20} step={1} unit="cm" onChange={(v) => setA({ spacing: v / 100 })} disabled={pA.coils < 2} />
                          </>
                        )}
                        {driveA === 'spring' && (
                          <>
                            <Slider label="振幅" value={pA.amp * 100} min={4} max={10} step={1} unit="cm" onChange={(v) => setA({ amp: v / 100 })} />
                            <Slider label="周期" value={pA.period} min={1} max={4} step={0.5} unit="s" digits={1} onChange={(v) => setA({ period: v })} />
                          </>
                        )}
                      </div>
                      <Segmented
                        label="磁石の向き"
                        value={northRight ? 'n' : 's'}
                        options={[
                          ['n', 'コイル側（右）が N極'],
                          ['s', 'コイル側（右）が S極'],
                        ]}
                        onChange={(v) => setNorthRight(v === 'n')}
                        disabled={busy}
                      />
                    </>
                  )}
                  {multi && (
                    <Segmented
                      label="コイルのつなぎ方"
                      value={perCoil ? 'each' : 'sum'}
                      options={[
                        ['sum', '直列につないで合計'],
                        ['each', 'コイルごとに見る'],
                      ]}
                      onChange={(v) => setPerCoil(v === 'each')}
                    />
                  )}
                </>
              ) : (
                <>
                  <Segmented
                    label="動かし方"
                    value={driveB}
                    options={[
                      ['hand', '手で動かす'],
                      ['const', '一定の速さ'],
                      ['release', '初速で放す'],
                      ['pull', '一定の力で引く'],
                    ]}
                    onChange={setDriveB}
                    disabled={busy}
                  />
                  {!wide && (
                    <div className="flex items-center gap-2">
                      <p className="flex-1 text-xs leading-snug text-slate-600">{condSummary}</p>
                      <Btn onClick={() => setCondOpen(!condOpen)}>{condOpen ? '閉じる ▴' : '条件を変える ▾'}</Btn>
                    </div>
                  )}
                  {(wide || condOpen) && (
                    <>
                      <div className="flex flex-wrap gap-x-4 gap-y-1">
                        <Slider label="磁束密度 B" value={pB.B} min={0.1} max={1} step={0.1} unit="T" digits={1} onChange={(v) => setB({ B: v })} disabled={busy} />
                        <Slider label="レールの間隔 l" value={pB.l} min={0.1} max={0.5} step={0.05} unit="m" digits={2} onChange={(v) => setB({ l: v })} disabled={busy} />
                        <Slider label="抵抗 R" value={pB.R} min={0.1} max={2} step={0.1} unit="Ω" digits={1} onChange={(v) => setB({ R: v })} disabled={busy} />
                        {(driveB === 'release' || driveB === 'pull') && (
                          <Slider label="棒の質量 m" value={pB.mass} min={0.05} max={0.5} step={0.05} unit="kg" digits={2} onChange={(v) => setB({ mass: v })} />
                        )}
                        {driveB === 'const' && <Slider label="速さ v" value={pB.v} min={0.1} max={1} step={0.1} unit="m/s" digits={1} onChange={(v) => setB({ v })} />}
                        {driveB === 'release' && <Slider label="初速 v₀" value={pB.v0} min={0.2} max={2} step={0.1} unit="m/s" digits={1} onChange={(v) => setB({ v0: v })} />}
                        {driveB === 'pull' && <Slider label="引く力 F" value={pB.F} min={0.005} max={0.05} step={0.005} unit="N" digits={3} onChange={(v) => setB({ F: v })} />}
                      </div>
                      {(driveB === 'release' || driveB === 'pull') && (
                        <p className="text-xs text-slate-600">
                          時定数 τ = mR/(B²l²) = {fmt(tau, 1)} s{driveB === 'pull' && `　終端速度 FR/(B²l²) = ${fmt((pB.F * pB.R) / (pB.B * pB.B * pB.l * pB.l), 2)} m/s`}
                        </p>
                      )}
                    </>
                  )}
                </>
              )}
              {hand && (
                <div className="flex flex-wrap items-center gap-2">
                  {phase === 'rec' ? (
                    <Btn kind="rec" onClick={() => (stopReq.current = true)}>
                      ■ ここで止める
                    </Btn>
                  ) : (
                    <Btn kind="rec" onClick={() => (phase === 'done' ? (resetAll(), setPhase('armed')) : setPhase('armed'))} disabled={phase === 'armed'}>
                      {phase === 'done' ? '● もう一度記録' : '● 記録'}
                    </Btn>
                  )}
                  {phase === 'done' && <Btn onClick={resetAll}>記録を消す</Btn>}
                </div>
              )}
              <p className="text-sm text-slate-700" role="status">
                {phase === 'rec' || phase === 'armed' ? <b className="text-emf">{status}</b> : status}
              </p>
            </Card>
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              {view}
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-slate-100 px-3 py-2">
                <p className="text-base font-bold tabular-nums text-slate-900">{readout.join('　')}</p>
                <p className="text-xs text-slate-500">{viewNote}</p>
              </div>
            </div>
          </div>
          {plots}
        </div>
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2">
          <span className="text-sm font-bold text-slate-600">表示</span>
          <Toggle on={tangent} onClick={() => setTangent(!tangent)} title="T キー">
            接線
          </Toggle>
          <Toggle on={overlay && !magOnly} onClick={() => setOverlay(!overlay)} disabled={magOnly} title="D キー">
            Φ-t の傾きを V-t に重ねる
          </Toggle>
          <Toggle on={strobe} onClick={() => setStrobe(!strobe)} title="F キー">
            足あと
          </Toggle>
          <Toggle on={flip} onClick={() => setFlip(!flip)}>
            正の向き n を反転
          </Toggle>
          <Toggle on={magOnly} onClick={() => setMagOnly(!magOnly)}>
            V は大きさだけ
          </Toggle>
        </div>
        <p className="px-1 text-xs leading-relaxed text-slate-500">
          V = −N dΦ/dt（Φ は1巻きあたりの磁束）。V &gt; 0 は、回路の正の向きに電流を流そうとする起電力。キー操作：Space 再生／停止、← → コマ送り、R はじめから、1・2 場面、T 接線、F 足あと、D
          傾きを重ねる。
        </p>
        {run && !recNow && <Transport player={player} dur={dur} tMax={tMax} onReset={fullReset} />}
      </main>
    </div>
  )
}
