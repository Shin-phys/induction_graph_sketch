// 物理定数と、時系列の刻み

/** 真空の透磁率〔N/A²〕 */
export const MU0 = 4 * Math.PI * 1e-7
/** 重力加速度〔m/s²〕 */
export const G = 9.8
/** 1回の記録を何等分するか（標本は SAMPLES + 1 個） */
export const SAMPLES = 1000
/** 手で動かすときの記録時間〔s〕 */
export const T_HAND = 10
/** 運動方程式を解く刻み〔s〕 */
export const H_RK4 = 1e-3
