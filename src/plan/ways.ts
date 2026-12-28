import { tr } from '../core/lang.ts'
import { bounds, dist, lerp, lineDistance, pointInRing, type Pt } from '../core/geom.ts'
import type { Lane } from './blocks.ts'
import type { Plan } from './plan.ts'
import { crossings, lengthOf, simplify, soften, stretches } from './poly.ts'
import { widthOf } from './roads.ts'

/** An end that comes so near to a street is joined to it. */
export const SNAP = 16
const SHORT = 8

const nearest = (at: Pt, streets: readonly Lane[]): { at: Pt; away: number } | null => {
  let best: { at: Pt; away: number } | null = null
  for (const { line } of streets) for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!, b = line[i]!, l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = l ? Math.max(0, Math.min(1, ((at[0] - a[0]) * (b[0] - a[0]) + (at[1] - a[1]) * (b[1] - a[1])) / l)) : 0, q = lerp(a, b, t), away = dist(at, q)
    if (!best || away < best.away) best = { at: q, away }
  }
  return best
}
const wet = (p: Plan) => { const g = p.site.grid; return (q: Pt) => (g.read(p.site.sea, q) < 0 || g.read(p.site.bank, q) < 0) && !p.bridges.some(b => lineDistance(q, b.line) < b.width / 2 + 1) }
const walled = (p: Plan) => (q: Pt) => p.walls.some(w => lineDistance(q, w.line) < 3) || (!!p.castle && (pointInRing(q, p.castle) || lineDistance(q, p.castle, true) < 4))

/** Why a street cannot go along this line, or null. */
export function wayFault(p: Plan, line: readonly Pt[]): string | null {
  const { grid: g } = p.site, box = bounds([line])
  if (Math.max(-box.minX, -box.minY, box.maxX, box.maxY) > g.half) return tr('Street: the line runs over the edge of the map.')
  if (lengthOf(line) < SHORT) return tr('The street is too short.')
  if (p.castle && (line.some(q => pointInRing(q, p.castle!)) || crossings(line, p.castle, true).length)) return tr('Street: it cannot go through the castle.')
  if (p.walls.some(w => crossings(line, w.line).length)) return tr('Street: it cannot go through the city wall, a gate is needed. A road in makes one.')
  const water = wet(p), open = p.site.rivers.filter(o => o.canal && !o.given), dug = (q: Pt) => open.some(o => lineDistance(q, o.line) < o.width / 2 + 2)
  if (stretches(line, q => water(q) && !dug(q)).some(s => s.length > 1 && lengthOf(s) > 2)) return tr('Street: there is water in the way. Add a bridge first, the road will come to it by itself.')
  return null
}

/** Streets drawn by hand, joined to what is there. Where a later wall or river lies across one, its longest dry piece stays. */
export function ownWays(p: Plan, lanes: readonly Lane[]): Lane[] {
  const all: Lane[] = [...p.roads.map(r => ({ line: r.line, width: widthOf(r) })), ...lanes], out: Lane[] = [], water = wet(p), wall = walled(p)
  for (const { line: drawn, width } of p.brief.ways ?? []) {
    let line = soften(simplify(drawn, 0.8), 1)
    const [a, b] = [line[0]!, line.at(-1)!].map(q => { const n = nearest(q, all); return n && n.away <= SNAP ? n.at : null })
    // Both ends on one spot of a street would make a loop of nothing.
    if (a && dist(a, line[0]!) > 0.3) line = [a, ...line]
    if (b && dist(b, line.at(-1)!) > 0.3) line = [...line, b]
    const dry = stretches(line, q => !water(q) && !wall(q)).filter(s => s.length > 1).sort((x, y) => lengthOf(y) - lengthOf(x))[0]
    if (!dry || lengthOf(dry) < SHORT) continue
    const way: Lane = { line: dry, width, own: true }
    out.push(way)
    all.push(way)
  }
  return out
}
