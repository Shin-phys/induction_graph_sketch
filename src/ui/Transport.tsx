// 再生・時刻の操作バー。画面の下に貼りつき、スマホでもスクロールせずに押せる
import { Btn, fmt } from './common'
import type { Player } from './hooks'

type Props = {
  player: Player
  dur: number
  tMax: number
  onReset: () => void
}

export const stepOf = (tMax: number) => tMax / 100

export function Transport({ player, dur, tMax, onReset }: Props) {
  const step = stepOf(tMax)
  const slow = tMax < 1
  const speeds: [string, number][] = slow
    ? [
        ['×1/20', 0.05],
        ['×1/5', 0.2],
        ['×1', 1],
      ]
    : [
        ['×0.25', 0.25],
        ['×0.5', 0.5],
        ['×1', 1],
      ]
  const k = Math.max(
    0,
    speeds.findIndex((s) => Math.abs(s[1] - player.speed) < 1e-9),
  )
  const digits = slow ? 3 : 2
  const stepText = fmt(step, slow ? 3 : 1)
  return (
    <div className="sticky bottom-0 z-20 -mx-2 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-slate-200 bg-white/95 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-4px_12px_rgba(15,23,42,0.08)] backdrop-blur lg:mx-0 lg:rounded-xl lg:border">
      <Btn kind="primary" onClick={() => (player.playing ? player.pause() : player.play())} label={player.playing ? '一時停止' : '再生'}>
        {player.playing ? '⏸ 停止' : '▶ 再生'}
      </Btn>
      <Btn onClick={onReset} label="最初に戻す">
        ⏮
      </Btn>
      <Btn onClick={() => player.scrub(Math.max(0, Math.ceil(player.t / step - 1e-6) * step - step))} disabled={player.t <= 0} label={`1コマ（${stepText}秒）もどす`}>
        −1コマ
      </Btn>
      <Btn onClick={() => player.scrub(Math.min(dur, Math.floor(player.t / step + 1e-6) * step + step))} disabled={player.t >= dur - 1e-9} label={`1コマ（${stepText}秒）進める`}>
        ＋1コマ
      </Btn>
      <Btn onClick={() => player.setSpeed(speeds[(k + 1) % speeds.length][1])} label={`再生の速さ ${speeds[k][0]}（押すと切り替え）`}>
        {speeds[k][0]}
      </Btn>
      <label className="flex min-w-48 flex-1 basis-full items-center gap-2 text-sm text-slate-700 sm:basis-auto">
        <input
          type="range"
          min={0}
          max={dur}
          step={step / 10}
          value={Math.min(player.t, dur)}
          onChange={(e) => player.scrub(Number(e.target.value))}
          aria-label="時刻"
          className="h-9 min-w-0 flex-1 accent-[#111827]"
        />
        <span className="w-24 text-right tabular-nums">t = {fmt(player.t, digits)} s</span>
      </label>
    </div>
  )
}
