// 場面Bの実験の図：上から見た平行レールと導体棒。磁場は紙面の表→裏（×）
import { useRef } from 'react'
import { useDrag } from './drag'
import type { Footprint } from './MagnetCoilView'

type Props = {
  /** 棒の位置〔m〕と、図に入れるレールの長さ〔m〕 */
  x: number
  xMax: number
  /** レールの間隔〔m〕 */
  l: number
  v: number
  /** 電流（n = 表→裏 で計算した値。正は時計回り）と、矢印を出すしきい値 */
  current: number
  currentMin: number
  flip: boolean
  marks?: Footprint[] | null
  onDrag?: (dx: number) => void
  onGrab?: () => void
}

const W = 480
const H = 250
const X_LEFT = 78
const X_RIGHT = W - 24

export function RailsView(p: Props) {
  const svg = useRef<SVGSVGElement>(null)
  const perM = (X_RIGHT - X_LEFT) / p.xMax
  const sx = (x: number) => X_LEFT + x * perM
  const drag = useDrag(svg, W, (dxPx) => p.onDrag?.(dxPx / perM), p.onGrab, !!p.onDrag)
  const gap = 70 + p.l * 200
  const top = (H - gap) / 2 - 10
  const bot = top + gap
  const rod = sx(p.x)
  const show = Math.abs(p.current) >= p.currentMin
  const cw = p.current > 0 // 時計回り（棒を下向き）
  const ink = '#334155'

  const head = (x: number, y: number, dir: 'up' | 'down' | 'left' | 'right', color: string, size = 7) => {
    const [ux, uy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir]
    const bx = x - ux * size
    const by = y - uy * size
    return <path d={`M${x} ${y}L${bx - uy * size * 0.7} ${by + ux * size * 0.7}L${bx + uy * size * 0.7} ${by - ux * size * 0.7}z`} fill={color} />
  }

  // 磁場の×印
  const crosses = []
  for (let gx = X_LEFT + 24; gx < X_RIGHT; gx += 44) {
    for (let gy = top - 14; gy <= bot + 26; gy += 38) {
      crosses.push(<path key={`${gx}-${gy}`} d={`M${gx - 4} ${gy - 4}l8 8M${gx + 4} ${gy - 4}l-8 8`} stroke="#cbd5e1" strokeWidth="1.5" />)
    }
  }

  // 抵抗（左端のぎざぎざ）
  const zig = (() => {
    const n = 8
    const y0 = top + gap * 0.2
    const y1 = bot - gap * 0.2
    let d = `M${X_LEFT} ${top}V${y0}`
    for (let k = 1; k <= n; k++) d += `L${X_LEFT + (k % 2 ? -9 : 9)} ${y0 + ((y1 - y0) * (k - 0.5)) / n}`
    d += `L${X_LEFT} ${y1}V${bot}`
    return d
  })()

  // n の記号と、正の向きの回転矢印
  const symX = 40
  const symY = 30

  return (
    <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className={`w-full ${p.onDrag ? 'drag-surface cursor-grab' : ''}`} role="img" aria-label="平行レールと導体棒の図" {...drag}>
      {crosses}

      {/* 回路が囲む面積 */}
      <rect x={X_LEFT} y={top} width={Math.max(0, rod - X_LEFT)} height={gap} fill="#009e73" fillOpacity="0.13" />

      {/* レールと抵抗 */}
      <path d={`M${X_LEFT} ${top}H${X_RIGHT}M${X_LEFT} ${bot}H${X_RIGHT}`} stroke={ink} strokeWidth="4" />
      <path d={zig} fill="none" stroke={ink} strokeWidth="2.5" />
      <text x={X_LEFT - 16} y={(top + bot) / 2 + 4} textAnchor="end" fontSize="13" fill={ink} fontWeight="700">
        R
      </text>

      {/* 足あと */}
      {p.marks?.map((m, k) => (
        <g key={k} opacity={0.35}>
          <line x1={sx(m.pos)} x2={sx(m.pos)} y1={top - 12} y2={bot + 12} stroke="#64748b" strokeWidth="4" />
          <text x={sx(m.pos)} y={bot + 28 + (k % 2) * 13} textAnchor="middle" fontSize="12" fill="#475569">
            {m.label}
          </text>
        </g>
      ))}

      {/* 誘導電流が作る磁場（回路の内側） */}
      {show && rod - X_LEFT > 60 && (
        <g>
          <circle cx={(X_LEFT + rod) / 2} cy={(top + bot) / 2} r="11" fill="#fff" stroke="#d55e00" strokeWidth="2" />
          {cw ? (
            <path d={`M${(X_LEFT + rod) / 2 - 6} ${(top + bot) / 2 - 6}l12 12M${(X_LEFT + rod) / 2 + 6} ${(top + bot) / 2 - 6}l-12 12`} stroke="#d55e00" strokeWidth="2" />
          ) : (
            <circle cx={(X_LEFT + rod) / 2} cy={(top + bot) / 2} r="3" fill="#d55e00" />
          )}
          <text x={(X_LEFT + rod) / 2} y={(top + bot) / 2 + 28} textAnchor="middle" fontSize="13" fill="#d55e00">
            誘導電流の磁場
          </text>
        </g>
      )}

      {/* 棒 */}
      <line x1={rod} x2={rod} y1={top - 16} y2={bot + 16} stroke="#111827" strokeWidth="7" strokeLinecap="round" />
      {show && (
        <g>
          <path d={`M${rod + 14} ${cw ? top + gap * 0.25 : bot - gap * 0.25}V${cw ? bot - gap * 0.3 : top + gap * 0.3}`} stroke="#d55e00" strokeWidth="4" />
          {head(rod + 14, cw ? bot - gap * 0.22 : top + gap * 0.22, cw ? 'down' : 'up', '#d55e00', 9)}
          <text x={rod + 24} y={(top + bot) / 2 + 4} fontSize="14" fill="#d55e00" fontWeight="700">
            誘導電流
          </text>
        </g>
      )}
      {Math.abs(p.v) > 1e-3 && (
        <g>
          <path d={`M${rod} ${top - 26}H${rod + (p.v > 0 ? 30 : -30)}`} stroke="#e69f00" strokeWidth="3" />
          {head(rod + (p.v > 0 ? 36 : -36), top - 26, p.v > 0 ? 'right' : 'left', '#e69f00', 8)}
          <text x={rod + (p.v > 0 ? 42 : -42)} y={top - 22} textAnchor={p.v > 0 ? 'start' : 'end'} fontSize="14" fill="#b45309" fontWeight="700">
            v
          </text>
        </g>
      )}

      {/* 正の向き n（左上） */}
      <g>
        <circle cx={symX} cy={symY} r="10" fill="#fff" stroke="#009e73" strokeWidth="2" />
        {p.flip ? <circle cx={symX} cy={symY} r="3" fill="#009e73" /> : <path d={`M${symX - 5} ${symY - 5}l10 10M${symX + 5} ${symY - 5}l-10 10`} stroke="#009e73" strokeWidth="2" />}
        <path d={`M${symX + 17} ${symY - 9}A18 18 0 0 1 ${symX + 17} ${symY + 9}`} fill="none" stroke="#009e73" strokeWidth="2" />
        {head(symX + 17, p.flip ? symY - 10 : symY + 10, p.flip ? 'up' : 'down', '#009e73', 6)}
        <text x={symX + 30} y={symY + 4} fontSize="14" fill="#047857" fontWeight="700">
          正の向き n（{p.flip ? '裏→表' : '表→裏'}）・回路は{p.flip ? '反時計回り' : '時計回り'}が正
        </text>
      </g>

    </svg>
  )
}
