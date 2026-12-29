import type { Line } from './city.ts'
import { dist, lerp, lineDistance, sub, unit, type Pt, type Ring } from './geom.ts'
import { wayKey, wayNumber } from './paving.ts'

/** Roads and streets of the open city in one list: main ones of the map, its other ones, then those laid by the user. */
export interface Net { streets: readonly Line[]; /** How many of the streets are main roads. */ main: number; own: readonly { line: readonly Pt[]; width: number }[]; /** Half the width of a main road as it is drawn. */ half: number }
const ways = ({ streets, main, own, half }: Net): Line[] => [...streets.map((l, i) => (i < main ? { pts: l.pts, width: half * 2 } : l)), ...own.map(w => ({ pts: [...w.line], width: w.width }))]

/** Key of the way under a point, or of the nearest one not farther than `slack` from its edge. Main roads lie over streets, and a later way over an earlier one. */
export function wayAt(p: Pt, net: Net, slack = 0.6): string | null {
  let best = -1, away = slack, top = false
  ways(net).forEach(({ pts, width }, i) => {
    const d = lineDistance(p, pts) - width / 2, main = i < net.main
    if (d <= 0 ? top && !main : top || d >= away) return
    best = i; if (d <= 0) { away = 0; top = main } else away = d
  })
  return best < 0 ? null : wayKey(best, net.streets.length)
}
/** The way with this key, as wide as it is drawn; null when it is not there any more. */
export function wayOf(key: string, net: Net): (Line & { n: number }) | null {
  const n = wayNumber(key, net.streets.length, net.own.length)
  return n < 0 ? null : { ...ways(net)[n]!, n }
}

/** Outline of a strip along a line, with points every few metres so that it can follow the land. */
export function stripOf(line: readonly Pt[], half: number, step = 4): Ring {
  const pts = line.flatMap((p, i): Pt[] => { if (!i) return [p]; const a = line[i - 1]!, n = Math.max(1, Math.ceil(dist(a, p) / step)); return Array.from({ length: n }, (_, k) => lerp(a, p, (k + 1) / n)) })
  const side = (s: number) => pts.map((p, i): Pt => { const [x, y] = unit(sub(pts[Math.min(pts.length - 1, i + 1)]!, pts[Math.max(0, i - 1)]!)); return [p[0] + y * half * s, p[1] - x * half * s] })
  return [...side(1), ...side(-1).reverse()]
}
