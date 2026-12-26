import { dist, lerp, lineDistance, segmentDistance, type Pt } from '../core/geom.ts'
import type { Anchors } from './anchors.ts'
import { travel } from './field.ts'
import { crossings, simplify, soften, walkLine } from './poly.ts'
import type { Site } from './site.ts'

export type RoadKind = 'trade' | 'castle' | 'harbour' | 'ring' | 'street'
export const WIDTH: Record<RoadKind, number> = { trade: 9, harbour: 7, castle: 6, ring: 7, street: 5.5 }
/** Runs from its far end to the market or to the road it joins. */
export interface Road { kind: RoadKind; line: Pt[] }
export interface Bridge { line: readonly [Pt, Pt]; width: number }

/** Price of a metre on this slope: a cart road avoids more than 8 in 100. */
export const climb = (rise: number, metres: number): number => 1 + Math.min(40, (rise / metres / 0.08) ** 2)

const nearestOn = (p: Pt, line: readonly Pt[]): Pt => {
  let best = line[0]!, far = Infinity
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!, b = line[i]!, d = segmentDistance(p, a, b)
    if (d >= far) continue
    const l = dist(a, b) ** 2
    far = d
    best = lerp(a, b, l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l)) : 0)
  }
  return best
}

/** Least-cost roads over the land. A road already there is cheaper than a new one, so roads that go the same way merge. */
export function layRoads(site: Site, { market, castle, harbour, entries }: Anchors): Road[] {
  const { grid: g, height, sea, cliff, bank } = site, paved = new Uint8Array(g.size), wet = site.bank.map(d => (d < 2 ? 1 : 0)), roads: Road[] = []
  const keep = castle && g.make((x, y) => (dist([x, y], castle.at) < castle.radius * 1.25 ? 1 : 0))
  const goal = g.near(market)
  paved[goal] = 1
  const lay = (from: Pt, kind: RoadKind) => {
    const price = (a: number, b: number, l: number) => {
      if (sea[b]! < 7 + 16 * cliff[b]!) return Infinity
      const base = wet[b] ? 26 : climb(height[b]! - height[a]!, l) * (sea[b]! < 26 || bank[b]! < 14 ? 2.5 : 1)
      return l * base * (paved[a] && paved[b] ? 0.42 : 1) * (keep?.[b] && kind !== 'castle' ? 30 : 1)
    }
    const start = g.near(from), t = travel(g, [[start, 0]], price, k => k === goal, k => 0.42 * dist(g.at(k), g.at(goal)))
    if (t.end < 0) return
    const cells: number[] = []
    for (let k = t.end; k >= 0; k = t.from[k]!) cells.push(k)
    cells.reverse()
    // The road ends where it meets another one: from there on they are the same road.
    const meet = roads.length ? cells.findIndex((k, i) => i > 0 && paved[k]) : cells.length - 1, own = cells.slice(0, meet < 0 ? cells.length : meet + 1).map(k => g.at(k))
    if (own.length < 2) return
    own[0] = from
    const other = roads.length ? roads.map(o => ({ o, d: lineDistance(own.at(-1)!, o.line) })).sort((a, b) => a.d - b.d)[0]!.o : null
    if (other && meet !== cells.length - 1) {
      // Turns in squarely instead of creeping along the other road.
      while (own.length > 2 && (lineDistance(own.at(-1)!, other.line) < 32 || g.read(bank, own.at(-1)!) < 10)) own.pop()
      const tip = own.at(-1)!, spot = nearestOn(tip, other.line)
      // Roads meet on dry ground of the same bank, never on a bridge.
      const sound = (q: Pt) => !site.river || (g.read(bank, q) > 12 && !crossings([tip, q], site.river.line).length)
      own.push(sound(spot) ? spot : walkLine(other.line, 4).filter(sound).sort((a, b) => dist(a, tip) - dist(b, tip))[0] ?? spot)
    } else own[own.length - 1] = market
    for (const [by, times] of [[g.cell * 1.3, 3], [g.cell * 0.7, 2], [0.1, 1]] as const) {
      const line = overWater(site, soften(simplify(own, by), times))
      // Smoothing must not push the road into the water, except on the bridge.
      const spans = site.river ? crossings(line, site.river.line).map(h => h.at) : []
      if (by > 0.1 && walkLine(line, 6).some(p => g.read(sea, p) < 5 || (g.read(bank, p) < 1 && !spans.some(o => dist(o, p) < site.river!.width * 0.95)))) continue
      roads.push({ kind, line })
      break
    }
    const line = roads.at(-1)!.line
    for (const p of walkLine(line, g.cell * 0.5)) paved[g.near(p)] = 1
  }
  for (const e of entries) lay(e, 'trade')
  if (harbour) lay([harbour.at[0] - harbour.out[0] * 14, harbour.at[1] - harbour.out[1] * 14], 'harbour')
  if (castle) lay(castle.at, 'castle')
  return roads
}

/** Bridges are straight, whatever the road does on the banks. */
function overWater(site: Site, line: Pt[]): Pt[] {
  if (!site.river || !crossings(line, site.river.line).length) return line
  const pts = walkLine(line, 3), n = pts.length - 1
  return simplify(pts.filter((p, i) => i === 0 || i === n || site.grid.read(site.bank, p) > 4), 0.2)
}

/** Every place where a road passes over the river. */
export function findBridges(site: Site, roads: readonly Road[]): Bridge[] {
  if (!site.river) return []
  const { line, width } = site.river, out: Bridge[] = []
  for (const r of roads) for (const h of crossings(r.line, line)) {
    const at = (dir: 1 | -1): Pt => {
      let p = h.at
      const pts = dir > 0 ? r.line.slice(Math.floor(h.a) + 1) : r.line.slice(0, Math.floor(h.a) + 1).reverse()
      for (const q of pts) { const n = Math.ceil(dist(p, q)); for (let s = 1; s <= n; s++) { const o = lerp(p, q, s / n); if (lineDistance(o, line) > width / 2 + 3) return o } p = q }
      return p
    }
    const b: Bridge = { line: [at(-1), at(1)], width: WIDTH[r.kind] }
    if (!out.some(o => dist(o.line[0], b.line[0]) + dist(o.line[1], b.line[1]) < 20 || dist(o.line[0], b.line[1]) + dist(o.line[1], b.line[0]) < 20)) out.push(b)
  }
  return out
}
