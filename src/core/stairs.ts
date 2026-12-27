import type { Line } from './city.ts'
import { lerp, lineDistance, segmentDistance, SegmentIndex, dist, type Pt } from './geom.ts'

export type Height = (x: number, y: number) => number
/** Steps in a lane; the line runs uphill. `width` is that of the lane. */
export interface Flight { pts: Pt[]; width: number }
/** At this setting nothing is steep enough. */
export const NO_STAIRS = 0.4, USUAL_STAIRS = 0.14
/** A lane of an older map that nobody marked: too narrow for two carts. */
const NARROW = 5
const LEAST = { length: 6, rise: 1 } as const
/** Steps end so far before the pavement of another street, so that nobody trips over them at a corner. */
const CORNER = 1.6
/** A point this near names a flight. */
const ON = 1.5

/** Side streets that only people and donkeys use. */
export const footways = (lanes: readonly Line[]): Line[] => (lanes.some(l => l.foot !== undefined) ? lanes.filter(l => l.foot) : lanes.filter(l => l.width <= NARROW))

/** Parts of the footways that are steeper than `limit`, one flight for every climb in one direction. */
export function flightsOf(ways: readonly Line[], others: readonly Line[], height: Height, limit: number): Flight[] {
  if (limit >= NO_STAIRS) return []
  const out: Flight[] = [], index = new SegmentIndex(24), all = [...ways, ...others], widest = Math.max(0, ...all.map(l => l.width)) / 2 + CORNER + 0.1
  all.forEach((l, k) => { for (let i = 1; i < l.pts.length; i++) index.add(l.pts[i - 1]!, l.pts[i]!, k) })
  /** On the pavement of another street. */
  const crossed = (p: Pt, own: number) => index.near(p, widest).some(id => { const s = index.segments[id]!; return s.owner !== own && segmentDistance(p, s.a, s.b) < all[s.owner]!.width / 2 + CORNER })
  ways.forEach((way, k) => {
    const pts = metres(way.pts), z = pts.map(p => height(...p)), n = pts.length
    if (n < LEAST.length) return
    // The slope is taken over a few metres, so a bump makes no stairs.
    const up = pts.map((p, i) => { const a = Math.max(0, i - 3), b = Math.min(n - 1, i + 3), g = (z[b]! - z[a]!) / Math.max(1, b - a); return Math.abs(g) < limit || crossed(p, k) ? 0 : Math.sign(g) })
    // A short level place between two climbs is a landing.
    for (let i = 1; i < n; i++) if (!up[i] && up[i - 1]) { let j = i; while (j < n && !up[j]) j++; if (j < n && j - i < 5 && up[j] === up[i - 1] && !pts.slice(i, j).some(p => crossed(p, k))) up.fill(up[j]!, i, j); i = j - 1 }
    for (let i = 0; i < n;) {
      let j = i
      while (j < n && up[j] === up[i]) j++
      if (up[i] && j - i >= LEAST.length && Math.abs(z[j - 1]! - z[i]!) >= LEAST.rise) { const part = pts.slice(i, j); out.push({ pts: up[i]! > 0 ? part : part.reverse(), width: way.width }) }
      i = j
    }
  })
  return out
}

/** Points about a metre apart. */
function metres(line: readonly Pt[]): Pt[] {
  const total = line.slice(1).reduce((s, p, i) => s + dist(p, line[i]!), 0), n = Math.max(1, Math.round(total)), step = total / n, out: Pt[] = [line[0]!]
  let left = step
  for (let i = 1; i < line.length; i++) { const a = line[i - 1]!, b = line[i]!, l = dist(a, b); let t = left; for (; t < l - 1e-6 && out.length < n; t += step) out.push(lerp(a, b, t / l)); left = t - l }
  return [...out, line.at(-1)!]
}

/** All stairs of a map that knows its side streets, without those that the user made a slope. */
export function stairsOf({ roads, given, own, plain = [] }: { roads: readonly Line[]; given?: { lanes: readonly Line[] } | undefined; own?: readonly Line[]; plain?: readonly Pt[] }, height: Height, limit: number): Flight[] {
  const lanes = given?.lanes ?? own
  if (!lanes) return []
  const ways = footways(lanes), all = flightsOf(ways, [...roads, ...lanes.filter(l => !ways.includes(l))], height, limit)
  return plain.length ? all.filter(f => !plain.some(p => lineDistance(p, f.pts) < ON)) : all
}
