import { low, tr } from './lang.ts'
import type { Pt } from './geom.ts'
import { WARD_TITLES, type Ward } from './wards.ts'

/** The part of the map that goes to a virtual table: cells of so many metres, turned by so many degrees around the middle. */
export interface Board { at: Pt; turn: number; /** Metres in a cell. */ cell: number; /** Pixels in a cell of the picture. */ pixels: number; cols: number; rows: number }
export const BOARD_LIMITS = { cell: [0.5, 50], pixels: [20, 300], cols: [4, 300], rows: [4, 300], turn: [-180, 180] } as const
export type BoardKey = keyof typeof BOARD_LIMITS
/** No picture is longer than this on one side, or larger than that. */
const SIDE = 12_000, AREA = 100e6

export const defaultBoard = (): Board => ({ at: [0, 0], turn: 0, cell: 1.5, pixels: 70, cols: 40, rows: 30 })
/** A value as it can be used: within its limits, and whole where only whole ones make sense. */
export function fitted(key: BoardKey, v: number, was: number): number {
  const [low, high] = BOARD_LIMITS[key]
  if (!Number.isFinite(v)) return was
  const n = Math.max(low, Math.min(high, v))
  return key === 'cell' ? Math.round(n * 100) / 100 : Math.round(n)
}

export const shotSize = ({ cols, rows, pixels }: Board): [number, number] => [cols * pixels, rows * pixels]
export const tooLarge = (b: Board): boolean => { const [w, h] = shotSize(b); return Math.max(w, h) > SIDE || w * h > AREA }

/** Metres to the right of the middle of the board and down from it. */
export function across({ at, turn }: Pick<Board, 'at' | 'turn'>, [x, y]: Pt): Pt {
  const a = (turn * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), u = x - at[0], v = y - at[1]
  return [u * c + v * s, u * s - v * c]
}
/** The way back: the map point so far right of the middle and down from it. */
export function under({ at, turn }: Pick<Board, 'at' | 'turn'>, [r, d]: Pt): Pt {
  const a = (turn * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a)
  return [at[0] + r * c + d * s, at[1] + r * s - d * c]
}

export interface Label { text: string; small?: string; at: Pt; /** Radians from the horizon, for a street. */ turn?: number; /** The larger is drawn first and keeps its place. */ weight: number }
/** Numbers that only tell one part of the plan from another are of no use on a map. */
export const districtTitle = (name: string): string => name.replace(/\s+([a-zа-я]-)?\d+(-\d+)*$/, '').trim()

/** What to write on the quarters. Where many share a name, their character tells more. */
export function quarterNames(all: readonly { name: string; ward: Ward }[]): { text: string; small?: string }[] {
  const titles = all.map(d => districtTitle(d.name))
  return all.map(({ ward }, i) => {
    const text = titles[i]!, kind = WARD_TITLES[ward]
    if (ward === 'plain') return { text }
    return titles.filter(t => t === text).length > 1 ? { text: tr('{0} quarter##kind of people', kind) } : { text, small: low(kind) }
  })
}

/** Labels that find room, the weightier first. `size` gives the width and the height of one on the picture. */
export function roomFor<T extends { x: number; y: number; weight: number }>(labels: readonly T[], size: (l: T) => readonly [number, number]): T[] {
  const taken: [number, number, number, number][] = []
  return [...labels].sort((a, b) => b.weight - a.weight).filter(l => {
    const [w, h] = size(l), box: [number, number, number, number] = [l.x - w / 2, l.y - h / 2, l.x + w / 2, l.y + h / 2]
    if (taken.some(t => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) return false
    taken.push(box)
    return true
  })
}

/** Where a name of some width goes along a line on the picture: its straightest place, the nearer to the middle the better. Null when the line is too short or too crooked. */
export function alongLine(line: readonly Pt[], width: number): { x: number; y: number; turn: number } | null {
  const run = [0]
  for (let i = 1; i < line.length; i++) run.push(run[i - 1]! + Math.hypot(line[i]![0] - line[i - 1]![0], line[i]![1] - line[i - 1]![1]))
  const total = run.at(-1) ?? 0
  if (total < width) return null
  const at = (s: number): Pt => { let i = 1; while (i < run.length - 1 && run[i]! < s) i++; const l = run[i]! - run[i - 1]!, t = l ? (s - run[i - 1]!) / l : 0; return [line[i - 1]![0] + (line[i]![0] - line[i - 1]![0]) * t, line[i - 1]![1] + (line[i]![1] - line[i - 1]![1]) * t] }
  let best: { x: number; y: number; turn: number } | null = null, least = Infinity
  for (let k = 0; k <= 12; k++) {
    const s = ((total - width) * k) / 12, a = at(s), b = at(s + width), chord = Math.hypot(b[0] - a[0], b[1] - a[1]), bend = 1 - chord / width, score = bend * 8 + Math.abs(k - 6) / 24
    if (bend > 0.06 || score >= least) continue
    const m = at(s + width / 2), turn = Math.atan2(b[1] - a[1], b[0] - a[0])
    least = score
    // Never upside down.
    best = { x: (a[0] + b[0]) / 4 + m[0] / 2, y: (a[1] + b[1]) / 4 + m[1] / 2, turn: turn > Math.PI / 2 ? turn - Math.PI : turn <= -Math.PI / 2 ? turn + Math.PI : turn }
  }
  return best
}
