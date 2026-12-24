// 再生・時刻の操作バー
import type { ReactNode } from 'react'
import { Btn, Segmented, fmt } from './common'
import type { Player } from './hooks'

type Props = {
  player: Player
  dur: number
  tMax: number
  onReset: () => void
  children?: ReactNode
}

export const stepOf = (tMax: number) => tMax / 100

export function Transport({ player, dur, tMax, onReset, children }: Props) {
  const step = stepOf(tMax)
  const slow = tMax < 1
  const speeds: [string, string, number][] = slow
    ? [
        ['s20', '×1/20', 0.05],
        ['s5', '×1/5', 0.2],
        ['s1', '×1', 1],
      ]
    : [
        ['s4', '×0.25', 0.25],
        ['s2', '×0.5', 0.5],
        ['s1', '×1', 1],
      ]
  const cur = speeds.find((s) => Math.abs(s[2] - player.speed) < 1e-9)?.[0] ?? 's1'
  const digits = slow ? 3 : 2
  const stepText = fmt(step, slow ? 3 : 1)
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2">
      <Btn kind="primary" onClick={() => (player.playing ? player.pause() : player.play())}>
        {player.playing ? '⏸ 一時停止' : '▶ 再生'}
      </Btn>
      <Btn onClick={onReset} label="最初に戻す">
        ⏮
      </Btn>
      <Segmented label="再生の速さ" value={cur} options={speeds.map(([k, text]) => [k, text])} onChange={(k) => player.setSpeed(speeds.find((s) => s[0] === k)![2])} />
      <div className="inline-flex gap-1">
        <Btn onClick={() => player.scrub(Math.max(0, Math.ceil(player.t / step - 1e-6) * step - step))} disabled={player.t <= 0} label={`${stepText}秒もどす`}>
          −{stepText} s
        </Btn>
        <Btn onClick={() => player.scrub(Math.min(dur, Math.floor(player.t / step + 1e-6) * step + step))} disabled={player.t >= dur - 1e-9} label={`${stepText}秒進める`}>
          ＋{stepText} s
        </Btn>
      </div>
      <label className="flex min-w-40 flex-1 items-center gap-2 text-sm text-slate-700">
        <input type="range" min={0} max={dur} step={step / 10} value={Math.min(player.t, dur)} onChange={(e) => player.scrub(Number(e.target.value))} aria-label="時刻" className="h-11 min-w-0 flex-1 accent-[#111827]" />
        <span className="w-24 text-right tabular-nums">t = {fmt(player.t, digits)} s</span>
      </label>
      {children}
    </div>
  )
}
