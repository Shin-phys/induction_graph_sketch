// 場面Aの実験の図：軸上を動く磁石と、軸上に並ぶコイル（横から見た図）
import { useRef } from 'react'
import { useDrag } from './drag'

export type Footprint = { pos: number; label: string }

type Props = {
  /** 磁石の中心の位置〔m〕 */
  X: number
  /** コイルの半径〔m〕 */
  a: number
  /** N極が右（+x）側か */
  northRight: boolean
  /** 正の向き n を −x にしたか */
  flip: boolean
  /** コイルの中心の位置〔m〕 */
  coils: number[]
  /** コイルごとの、誘導電流の向きを決める起電力（n = +x で計算した値）と、矢印を出すしきい値 */
  emfs: number[]
  emfMin: number
  /** 図に入れる範囲〔m〕 */
  lo: number
  hi: number
  /** コイルの番号の色（コイルごとに表示するとき） */
  coilColors?: string[] | null
  marks?: Footprint[] | null
  onDrag?: (dX: number) => void
  onGrab?: () => void
}

const W = 480
const H = 250
const CY = 112
const MAG_LEN = 0.04

export function MagnetCoilView(p: Props) {
  const svg = useRef<SVGSVGElement>(null)
  const { lo, hi } = p
  const sx = (X: number) => 30 + ((X - lo) / (hi - lo)) * (W - 60)
  const perM = (W - 60) / (hi - lo)
  const drag = useDrag(svg, W, (dxPx) => p.onDrag?.(dxPx / perM), p.onGrab, !!p.onDrag)

  const multi = p.coils.length > 1
  const ry = 28 + p.a * 1000
  const rx = 11
  const mw = Math.max(MAG_LEN * perM, 26)
  const mh = 26
  const N = '#dc2626'
  const S = '#2563eb'
  // 回路の正の向き：n = +x なら手前を下向き
  const posDown = !p.flip

  const magnet = (X: number, ghost: boolean, key?: string | number) => {
    const x0 = sx(X) - mw / 2
    const left = p.northRight ? S : N
    const right = p.northRight ? N : S
    return (
      <g key={key} opacity={ghost ? 0.28 : 1}>
        <rect x={x0} y={CY - mh / 2} width={mw / 2} height={mh} fill={left} fillOpacity={ghost ? 0.25 : 0.85} stroke={left} />
        <rect x={x0 + mw / 2} y={CY - mh / 2} width={mw / 2} height={mh} fill={right} fillOpacity={ghost ? 0.25 : 0.85} stroke={right} />
        {!ghost && (
          <>
            <text x={x0 + mw / 4} y={CY + 5} textAnchor="middle" fontSize="14" fontWeight="700" fill="#fff">
              {p.northRight ? 'S' : 'N'}
            </text>
            <text x={x0 + (3 * mw) / 4} y={CY + 5} textAnchor="middle" fontSize="14" fontWeight="700" fill="#fff">
              {p.northRight ? 'N' : 'S'}
            </text>
          </>
        )}
      </g>
    )
  }

  const arrowHead = (x: number, y: number, dir: 'up' | 'down' | 'left' | 'right', color: string, size = 7) => {
    const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir]
    const [ux, uy] = d
    const bx = x - ux * size
    const by = y - uy * size
    return <path d={`M${x} ${y}L${bx - uy * size * 0.7} ${by + ux * size * 0.7}L${bx + uy * size * 0.7} ${by - ux * size * 0.7}z`} fill={color} />
  }

  return (
    <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className={`w-full ${p.onDrag ? 'drag-surface cursor-grab' : ''}`} role="img" aria-label="磁石とコイルの図" {...drag}>
      {/* 軸 */}
      <line x1={20} x2={W - 20} y1={CY} y2={CY} stroke="#cbd5e1" strokeDasharray="5 5" />

      {/* コイル（奥の半分は破線） */}
      {p.coils.map((c, k) => (
        <path key={k} d={`M${sx(c)} ${CY - ry}A${rx} ${ry} 0 0 0 ${sx(c)} ${CY + ry}`} fill="none" stroke="#94a3b8" strokeWidth="3" strokeDasharray="4 4" />
      ))}

      {/* 足あと（磁石の中心の位置に点） */}
      {p.marks?.map((m, k) => (
        <g key={k}>
          <circle cx={sx(m.pos)} cy={CY - mh / 2 - 9} r="3.5" fill="#64748b" fillOpacity="0.7" />
          {m.label && (
            <text x={sx(m.pos)} y={CY - mh / 2 - 17} textAnchor="middle" fontSize="12" fill="#64748b">
              {m.label}
            </text>
          )}
        </g>
      ))}

      {magnet(p.X, false)}

      {p.coils.map((c, k) => {
        const cx = sx(c)
        const emf = p.emfs[k] ?? 0
        const show = Math.abs(emf) >= p.emfMin
        // 物理的な電流の向き：n = +x で V > 0 のとき、手前（右半分）を下向きに流れる
        const down = emf > 0
        return (
          <g key={k}>
            <path d={`M${cx} ${CY - ry}A${rx} ${ry} 0 0 1 ${cx} ${CY + ry}`} fill="none" stroke="#475569" strokeWidth="4" />
            {/* 回路の正の向き（手前の半分に小さな灰色の矢印） */}
            {arrowHead(cx + rx, posDown ? CY - ry * 0.45 : CY + ry * 0.45, posDown ? 'down' : 'up', '#94a3b8', 6)}
            {multi && (
              <text x={cx} y={CY + ry + 17} textAnchor="middle" fontSize="13" fontWeight="700" fill={p.coilColors?.[k] ?? '#475569'}>
                {k + 1}
              </text>
            )}
            {/* 誘導電流の向きと、それが作る磁場 */}
            {show && (
              <g>
                <path d={`M${cx + rx + 8} ${CY + (down ? -ry * 0.55 : ry * 0.55)}V${CY + (down ? ry * 0.3 : -ry * 0.3)}`} stroke="#d55e00" strokeWidth="4" />
                {arrowHead(cx + rx + 8, CY + (down ? ry * 0.55 : -ry * 0.55), down ? 'down' : 'up', '#d55e00', 9)}
                <path d={`M${cx - (down ? 18 : -18)} ${CY - ry - 16}H${cx + (down ? 18 : -18)}`} stroke="#d55e00" strokeWidth="2.5" />
                {arrowHead(cx + (down ? 24 : -24), CY - ry - 16, down ? 'right' : 'left', '#d55e00', 7)}
                {!multi && (
                  <>
                    <text x={cx + rx + 18} y={CY + ry * 0.8 + 4} fontSize="14" fill="#d55e00" fontWeight="700">
                      誘導電流
                    </text>
                    <text x={cx} y={CY - ry - 26} textAnchor="middle" fontSize="13" fill="#d55e00">
                      誘導電流の磁場
                    </text>
                  </>
                )}
              </g>
            )}
          </g>
        )
      })}

      {/* 正の向き n（1個目のコイルの下） */}
      <g transform={`translate(${sx(p.coils[0])} ${multi ? 20 : 0})`}>
        <path d={`M0 ${CY + ry + 18}H${p.flip ? -56 : 56}`} stroke="#009e73" strokeWidth="3" />
        {arrowHead(p.flip ? -62 : 62, CY + ry + 18, p.flip ? 'left' : 'right', '#009e73', 8)}
        <text x={p.flip ? -70 : 70} y={CY + ry + 22} textAnchor={p.flip ? 'end' : 'start'} fontSize="14" fill="#047857" fontWeight="700">
          正の向き n
        </text>
      </g>
    </svg>
  )
}
