import { add, cross, dist, dot, lerp, lineDistance, scale, segmentDistance, sub, unit, type Pt } from '../core/geom.ts'
import { crossings, walkLine } from './poly.ts'
import type { Site } from './site.ts'

export const nearestOn = (p: Pt, line: readonly Pt[]): Pt => {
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

/** A place where a bridge can stand: on a river, or over the sea beside an island. */
export interface Spot { at: Pt; /** Across the water. */ over: Pt; /** From the middle of the water to dry ground. */ half: number; /** Number of the river, -1 for the sea. */ river: number }
/** The nearest place for a bridge, or nothing when water is too far away. */
export const spotOn = (site: Site, p: Pt, reach = 60): Spot | null => (site.grid.read(site.sea, p) < 0 ? seaSpot(site, p, reach) ?? riverSpot(site, p, reach) : riverSpot(site, p, reach) ?? seaSpot(site, p, reach))

function riverSpot(site: Site, p: Pt, reach: number): Spot | null {
  let best: Spot | null = null, near = Infinity
  site.rivers.forEach(({ line, width, canal }, river) => {
    const d = lineDistance(p, line)
    if (d > width / 2 + reach || d - width / 2 >= near) return
    const at = nearestOn(p, line), pts = walkLine(line, Math.max(4, width * 0.2)), k = pts.reduce((b, q, i) => (dist(q, at) < dist(pts[b]!, at) ? i : b), 0), t = unit(sub(pts[Math.min(pts.length - 1, k + 2)]!, pts[Math.max(0, k - 2)]!))
    // Both ends need ground on the map, and the sea is no river.
    if (site.grid.read(site.sea, at) < 0 || Math.max(Math.abs(at[0]), Math.abs(at[1])) > site.grid.half - width / 2 - 60) return
    const over: Pt = [-t[1], t[0]], half = width / 2 + (canal ? 6 : 12)
    if ([-half, half].some(h => site.grid.read(site.sea, add(at, scale(over, h))) < (canal ? 4 : 12))) return
    near = d - width / 2
    best = { at, over, half, river }
  })
  return best
}

/** The longest wooden bridges stood on piles over two or three hundred metres, most were much shorter. */
const LONGEST = 280, USUAL = 190
/** Number of the land at a point that is dry enough for the end of a bridge, or -1. */
const landAt = ({ grid: g, sea, cliff, bank, shores }: Site, p: Pt): number => (g.read(sea, p) >= 9 + 18 * g.read(cliff, p) && g.read(bank, p) > 12 ? shores[g.near(p)]! : -1)

/** The shortest way over the sea through a point, from an island to another shore. */
function seaSpot(site: Site, p0: Pt, reach: number): Spot | null {
  const { grid: g, sea } = site
  if (!site.isles.some(o => o.river < 0) || Math.max(Math.abs(p0[0]), Math.abs(p0[1])) > g.half - 60) return null
  let p = p0
  if (g.read(sea, p) > 0) {
    const wet = [15, 30, 45, 60].filter(d => d <= reach).flatMap(d => Array.from({ length: 16 }, (_, i): Pt => add(p0, [Math.cos((i * Math.PI) / 8) * d, Math.sin((i * Math.PI) / 8) * d]))).find(q => g.read(sea, q) < -3)
    if (!wet) return null
    p = wet
  }
  let best: Spot | null = null
  for (let turn = 0; turn < 8; turn++) {
    let now: Spot | null = null
    for (let i = 0; i < 36; i++) {
      const over: Pt = [Math.cos((i * Math.PI) / 36), Math.sin((i * Math.PI) / 36)], end = (k: 1 | -1): number => { for (let t = 4; t < LONGEST; t += 4) if (g.read(sea, add(p, scale(over, k * t))) > 0 && landAt(site, add(p, scale(over, k * t))) >= 0) return t; return Infinity }
      const a = end(-1), b = end(1)
      if (a + b > LONGEST || (now && (a + b) / 2 >= now.half)) continue
      const ends = [add(p, scale(over, -a)), add(p, scale(over, b))] as const, lands = ends.map(e => landAt(site, e))
      if (lands[0] === lands[1] || !lands.some(l => site.isles.some(o => o.river < 0 && o.land === l))) continue
      now = { at: lerp(...ends, 0.5), over, half: (a + b) / 2, river: -1 }
    }
    if (!now) return best
    best = now
    if (dist(best.at, p) < 0.5) break
    p = best.at
  }
  return best
}
export const endsOf = ({ at, over, half }: Spot): readonly [Pt, Pt] => [add(at, scale(over, -half)), add(at, scale(over, half))]
/** A short line along the water: whatever crosses it goes over the bridge. */
export const tickOf = ({ at, over }: Spot, by = 40): Pt[] => [add(at, scale([-over[1], over[0]], -by)), add(at, scale([-over[1], over[0]], by))]
export const onSpot = (s: Spot, p: Pt, wide: number, more: number): boolean => { const d = sub(p, s.at); return Math.abs(cross(d, s.over)) < wide && Math.abs(dot(d, s.over)) < s.half + more }
/** Which bridge over the sea a cell of the map belongs to, or -1. */
export function decksOf(site: Site, spots: readonly Spot[]): Int16Array {
  const { grid: g } = site, out = new Int16Array(g.size).fill(-1)
  spots.forEach((s, n) => { if (s.river < 0) for (let k = 0; k < g.size; k++) if (onSpot(s, g.at(k), 0.8 * g.cell, 2.6 * g.cell)) out[k] = n })
  return out
}

/** How lands apart from each other are joined. */
export interface Links { /** Bridges over the sea. */ spots: Spot[]; /** Lands with a dry way between them have the same number. */ group: number[]; /** Where a boat lands on a needed shore that no bridge reaches. */ docks: Pt[] }

/** Joins the lands that something stands on: over a narrow strait by a bridge, otherwise by a boat. `parts` have boats of their own, single `places` need a landing. `wanted` are the only bridges there may be. */
export function linkLands(site: Site, market: Pt, parts: readonly Pt[], places: readonly Pt[], busy: readonly { at: Pt; room: number }[], wanted?: readonly { at: Pt }[]): Links {
  const { grid: g, sea, cliff, shores } = site, group = Array.from({ length: shores.reduce((a, b) => Math.max(a, b), 0) + 1 }, (_, i) => i), landOf = (p: Pt) => shores[g.near(p)]!, home = landOf(market), isles = site.isles.filter(o => o.river < 0), out: Links = { spots: [], group, docks: [] }
  if (!isles.length || home < 0) return out
  const merge = (s: Spot): boolean => { const [a, b] = endsOf(s).map(e => group[landAt(site, e)]); if (a === undefined || b === undefined || a === b) return false; for (let i = 0; i < group.length; i++) if (group[i] === b) group[i] = a; return true }
  if (wanted) for (const w of wanted) { const s = spotOn(site, w.at); if (s && s.river < 0) { merge(s); out.spots.push(s) } }
  // The mainland is needed too when the town itself lies on an island.
  const isle = (l: number) => isles.some(o => o.land === l), size = new Map<number, number>()
  for (const l of shores) if (l >= 0) size.set(l, (size.get(l) ?? 0) + 1)
  const main = [...size].filter(([l]) => !isle(l)).sort((a, b) => b[1] - a[1])[0]?.[0], lands = [...new Set([...(isle(home) && main !== undefined ? [main] : []), ...[...parts, ...places].map(landOf)])].filter(l => l >= 0 && l !== home && (isle(l) || isle(home)))
  if (!lands.length) return out
  const shore = site.water.flatMap(q => walkLine([...q, q[0]!], 22)).flatMap(p => {
    if (Math.max(Math.abs(p[0]), Math.abs(p[1])) > g.half - 40 || Math.abs(g.read(sea, p)) > 2 * g.cell) return []
    const d = 1.5 * g.cell, v = (x: number, y: number) => g.read(sea, add(p, [x, y])), dry = add(p, scale(unit([v(d, 0) - v(-d, 0), v(0, d) - v(0, -d)]), 14 + 18 * g.read(cliff, p) + 0.5 * g.cell)), land = landOf(dry)
    return land < 0 ? [] : [{ p, dry, land, extra: 60 * g.read(cliff, p) + (busy.some(o => dist(o.at, p) < o.room) ? 90 : 0) + 0.12 * dist(p, market) }]
  })
  const joined = (l: number) => group[l] === group[home]
  for (let more = true; more;) {
    more = false
    const pairs: { a: (typeof shore)[number]; b: (typeof shore)[number]; d: number }[] = []
    for (const a of shore) if (joined(a.land)) for (const b of shore) if (lands.includes(b.land) && !joined(b.land)) pairs.push({ a, b, d: dist(a.p, b.p) + a.extra + b.extra })
    if (!pairs.length) break
    pairs.sort((x, y) => x.d - y.d)
    if (!wanted) for (const { a, b } of pairs.slice(0, 60)) {
      if (dist(a.p, b.p) > USUAL) continue
      const s = seaSpot(site, lerp(a.p, b.p, 0.5), 60)
      if (!s || 2 * s.half > USUAL + 40 || out.spots.some(o => dist(o.at, s.at) < 60) || !merge(s)) continue
      out.spots.push(s)
      more = true
      break
    }
    if (more) continue
    // No bridge reaches the nearest of them: a boat does, and what lies behind it may still get a bridge.
    const { b } = pairs[0]!
    if (!parts.some(p => group[landOf(p)] === group[b.land])) out.docks.push(b.dry)
    lands.splice(lands.indexOf(b.land), 1)
    more = lands.length > 0
  }
  return out
}
/** Whether a straight way between two points passes over this bridge. */
export const passes = (line: readonly Pt[], s: Spot): boolean => crossings(line, tickOf(s)).length > 0
