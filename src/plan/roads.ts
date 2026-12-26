import { add, dist, lerp, lineDistance, scale, segmentDistance, type Pt } from '../core/geom.ts'
import { rootOf, type Anchors } from './anchors.ts'
import { travel } from './field.ts'
import { crossings, simplify, soften, walkLine } from './poly.ts'
import { shoreGap, type Site } from './site.ts'

export type RoadKind = 'trade' | 'link' | 'castle' | 'harbour' | 'ring' | 'street' | 'lane'
export const WIDTH: Record<RoadKind, number> = { trade: 9, link: 8, harbour: 7, castle: 6, ring: 7, street: 5.5, lane: 3.5 }
/** Roads that were there before the houses, or grew together with them; the others only divide the town. */
export const isMain = (r: Road): boolean => r.kind !== 'street' && r.kind !== 'ring' && r.kind !== 'lane'
/** Runs from its far end to the market or to the road it joins. */
export interface Road { kind: RoadKind; line: Pt[] }
/** A boat between two landings where no bridge could stand. */
export interface Ferry { line: readonly [Pt, Pt] }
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
export function layRoads(site: Site, { castle, harbours, nuclei, entries }: Anchors, grid: { /** Radians between its axis and the shore. */ turn: number; reach: number } | null = null): { roads: Road[]; ferries: Ferry[] } {
  const { grid: g, height, sea, cliff, bank } = site, paved = new Uint8Array(g.size), wet = site.bank.map(d => (d < 2 ? 1 : 0)), roads: Road[] = [], ferries: Ferry[] = [], widest = Math.max(0, ...site.rivers.map(r => r.width)), ford = site.land.river === 'stream' ? 5 : 26
  const keep = castle && g.make((x, y) => (dist([x, y], castle.at) < castle.radius * 1.25 ? 1 : 0))
  const roots = nuclei.filter((n, i) => !i || n.overseas)
  // The two main streets of an ancient grid were there first; later roads came to their ends.
  const heart = nuclei[0]!.at, inner = grid && g.make((x, y) => (dist([x, y], heart) < grid.reach ? 1 : 0))
  if (grid) for (let k = 0; k < 4; k++) {
    const a = site.facing + grid.turn + (k * Math.PI) / 2, at = (t: number): Pt => add(heart, [Math.cos(a) * t, Math.sin(a) * t]), ok = (t: number) => { const p = at(t), q = at(t - 12); return g.read(sea, p) > 24 + 20 * g.read(cliff, p) && g.read(bank, p) > 20 && Math.abs(g.read(height, p) - g.read(height, q)) < 3 && !(castle && dist(p, castle.at) < castle.radius * 1.4) }
    let t = 12
    while (t + 12 <= grid.reach && ok(t + 12)) t += 12
    if (t < 60) continue
    roads.push({ kind: 'link', line: [at(t), heart] })
    for (const p of walkLine([at(t), heart], g.cell * 0.5)) paved[g.near(p)] = 1
  }
  for (const n of roots) paved[g.near(n.at)] = 1
  const lay = (from: Pt, kind: RoadKind, to: Pt) => {
    const goal = g.near(to)
    const price = (a: number, b: number, l: number) => {
      if (sea[b]! < 7 + 16 * cliff[b]!) return Infinity
      const base = wet[b] ? ford : climb(height[b]! - height[a]!, l) * (sea[b]! < 26 || bank[b]! < 14 ? 2.5 : 1)
      return l * base * (paved[a] && paved[b] ? 0.42 : 1) * (keep?.[b] && kind !== 'castle' ? 30 : 1) * (inner?.[b] && !paved[b] ? 5 : 1)
    }
    const start = g.near(from), t = travel(g, [[start, 0]], price, k => k === goal, k => 0.42 * dist(g.at(k), g.at(goal)))
    if (t.end < 0) return
    const cells: number[] = []
    for (let k = t.end; k >= 0; k = t.from[k]!) cells.push(k)
    cells.reverse()
    // The road ends where it meets another one: from there on they are the same road.
    const meet = cells.findIndex((k, i) => i > 0 && paved[k]), own = cells.slice(0, meet < 0 ? cells.length : meet + 1).map(k => g.at(k))
    if (own.length < 2) return
    own[0] = from
    const other = roads.map(o => ({ o, d: lineDistance(own.at(-1)!, o.line) })).sort((a, b) => a.d - b.d)[0]?.o
    if (other && meet >= 0 && meet !== cells.length - 1) {
      // Turns in squarely instead of creeping along the other road.
      while (own.length > 2 && (lineDistance(own.at(-1)!, other.line) < 32 || g.read(bank, own.at(-1)!) < 10)) own.pop()
      const tip = own.at(-1)!, spot = nearestOn(tip, other.line)
      // Roads meet on dry ground of the same bank, never on a bridge.
      const sound = (q: Pt) => g.read(bank, q) > 12 && !site.rivers.some(o => crossings([tip, q], o.line).length)
      own.push(sound(spot) ? spot : walkLine(other.line, 4).filter(sound).sort((a, b) => dist(a, tip) - dist(b, tip))[0] ?? spot)
    } else own[own.length - 1] = to
    for (const [by, times] of [[g.cell * 1.3, 3], [g.cell * 0.7, 2], [0.1, 1]] as const) {
      const line = overWater(site, soften(simplify(own, by), times))
      // Smoothing must not push the road into the water, except on the bridge.
      const spans = site.rivers.flatMap(o => crossings(line, o.line).map(h => h.at))
      if (by > 0.1 && walkLine(line, 6).some(p => g.read(sea, p) < 5 || (g.read(bank, p) < 1 && !spans.some(o => dist(o, p) < widest * 0.95 + 4)))) continue
      roads.push({ kind, line })
      break
    }
    const line = roads.at(-1)!.line
    for (const p of walkLine(line, g.cell * 0.5)) paved[g.near(p)] = 1
  }
  const main = nuclei[0]!.at
  // The oldest road joins the parts of the town; the others turn into it.
  for (const n of nuclei) if (!roots.includes(n)) lay(n.at, 'link', main)
  for (const e of entries) lay(e, 'trade', (rootOf(site, roots, e) ?? nuclei[0]!).at)
  for (const h of harbours) { const dry = add(h.at, scale(h.out, -14)); lay(dry, 'harbour', (rootOf(site, roots, dry) ?? nuclei[0]!).at) }
  if (castle) lay(castle.at, 'castle', main)
  for (const n of roots.slice(1)) {
    const f = findFerry(site, main, n.at)
    if (!f) continue
    ferries.push(f.ferry)
    for (const [p, to] of [[f.ferry.line[0], main], [f.ferry.line[1], n.at]] as const) lay(add(p, scale(f.along, p === f.ferry.line[0] ? -16 : 16)), 'harbour', to)
  }
  return { roads, ferries }
}

/** The shortest way by land and boat between two parts of the town. */
function findFerry(site: Site, a: Pt, b: Pt): { ferry: Ferry; along: Pt } | null {
  const { grid: g, sea, cliff, R } = site, shore = site.water.flatMap(q => walkLine([...q, q[0]!], 34)).filter(p => g.read(sea, p) < 20 && g.read(cliff, p) < 0.4 && Math.max(Math.abs(p[0]), Math.abs(p[1])) < g.half - 30)
  /** Reached on foot from this side. */
  const own = (from: Pt) => shore.map(p => ({ p, d: dist(p, from) })).filter(({ p, d }) => d < 1.5 * R && walkLine([from, p], 14).slice(0, -2).every(q => g.read(sea, q) > 0)), pairs: { p: Pt; q: Pt; d: number }[] = []
  for (const p of own(a)) for (const q of own(b)) pairs.push({ p: p.p, q: q.p, d: p.d + q.d + 1.4 * dist(p.p, q.p) })
  for (const { p, q } of pairs.sort((x, y) => x.d - y.d)) if (dist(p, q) > 40 && walkLine([p, q], 14).slice(1, -1).every(o => g.read(sea, o) < 1)) { const l = dist(p, q); return { ferry: { line: [p, q] }, along: [(q[0] - p[0]) / l, (q[1] - p[1]) / l] } }
  return null
}

/** Bridges are straight, whatever the road does on the banks. */
function overWater(site: Site, line: Pt[]): Pt[] {
  if (!site.rivers.some(o => crossings(line, o.line).length)) return line
  const pts = walkLine(line, 3), n = pts.length - 1
  return simplify(pts.filter((p, i) => i === 0 || i === n || site.grid.read(site.bank, p) > 4), 0.2)
}

/** Every place where a road passes over the river. */
export function findBridges(site: Site, roads: readonly Road[]): Bridge[] {
  const out: Bridge[] = []
  for (const { line, width } of site.rivers) for (const r of roads) for (const h of crossings(r.line, line)) {
    // Out at sea the river is only a line on the map.
    if (site.grid.read(site.sea, h.at) < 0) continue
    const at = (dir: 1 | -1): Pt => {
      let p = h.at
      const pts = dir > 0 ? r.line.slice(Math.floor(h.a) + 1) : r.line.slice(0, Math.floor(h.a) + 1).reverse()
      for (const q of pts) { const n = Math.ceil(dist(p, q)); for (let s = 1; s <= n; s++) { const o = lerp(p, q, s / n); if (lineDistance(o, line) > width / 2 + 3 && shoreGap(site, o) > 1) return o } p = q }
      return p
    }
    const b: Bridge = { line: [at(-1), at(1)], width: WIDTH[r.kind] }
    if (!out.some(o => dist(o.line[0], b.line[0]) + dist(o.line[1], b.line[1]) < 20 || dist(o.line[0], b.line[1]) + dist(o.line[1], b.line[0]) < 20)) out.push(b)
  }
  return out
}
