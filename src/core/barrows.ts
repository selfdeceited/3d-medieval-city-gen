import type { City } from './city.ts'
import { groundsOf } from './city.ts'
import { centroid, dist, dot, lineDistance, pointInRing, rowsOf, scale, sub, type Pt, type Ring } from './geom.ts'
import { Rng } from './random.ts'

/** A grave of a lord under a round hill of turf. Its door of stone looks along `turn`. */
export interface Barrow { at: Pt; r: number; h: number; turn: number; seed: number }
/** Two rows of them have a path between. */
export interface Barrows { mounds: Barrow[]; way: Pt[] | null }

const MOST = 48, RADIUS = [5.2, 8.6] as const
/** Free ground between two mounds and from the edge, metres; half of the path between the rows; the width from which there are two rows. */
const GAP = 2.4, EDGE = 1, HALF = 3.2, TWO = 34
const known = new WeakMap<Ring, Barrows>()

/** Mounds in a row, or in two with a path between, as many as find a place. `road` lists ways that the doors of a single row look to. */
export function barrowsOf(ring: Ring, shut: readonly Ring[] = [], road: readonly (readonly Pt[])[] = []): Barrows {
  const had = known.get(ring)
  if (had) return had
  const { d, n, at, box: [u0, u1, v0, v1] } = rowsOf(ring), c = centroid(ring), rng = new Rng(Math.round(c[0]), Math.round(c[1]), 61), across = v1 - v0, two = across >= TWO, mounds: Barrow[] = []
  const most = Math.min(RADIUS[1], two ? (across / 2 - HALF - EDGE) / 2 : across / 2 - EDGE), least = Math.min(RADIUS[0], most * 0.8), mid = (v0 + v1) / 2
  const near = two ? undefined : road.filter(l => l.length > 1).map(l => ({ l, far: lineDistance(c, l) })).sort((a, b) => a.far - b.far)[0], side = near && near.far < 140 ? Math.sign(near.l.reduce((m, p) => (dist(p, c) < dist(m, c) ? p : m), near.l[0]!).reduce((s, x, k) => s + (x - c[k]!) * n[k]!, 0)) || 1 : 1
  if (most > 2.5) for (const row of two ? [1, -1] : [0]) for (let u = u0 + EDGE; u < u1 && mounds.length < MOST;) {
    const r = rng.range(least, most), shift = rng.range(-0.8, 0.8), p = at(u + r, two ? mid + row * (HALF + r + 0.8 + shift) : mid + shift), out = row || -side, look = scale(n, -out), seed = rng.int(0, 999)
    const free = pointInRing(p, ring) && lineDistance(p, ring, true) > r + EDGE * 0.5 && !shut.some(o => pointInRing(p, o) || lineDistance(p, o, true) < r + 1)
    if (free) mounds.push({ at: p, r, h: r * rng.range(0.42, 0.54), turn: Math.atan2(look[1], look[0]), seed })
    u += free ? 2 * r + GAP * rng.range(0.7, 1.6) : 3
  }
  const along = mounds.map(o => dot(sub(o.at, c), d)), out: Barrows = { mounds, way: two && mounds.length > 2 ? [at(Math.min(...along) - 8, mid), at(Math.max(...along) + 8, mid)] : null }
  known.set(ring, out)
  return out
}

/** The mounds on one of the greens of a city, if it has any. */
export const barrowsIn = (city: City, i: number): Barrows | null => (city.given?.greens?.[i]?.kind === 'barrows' ? barrowsOf(city.greens[i]!, [...(city.given.ponds ?? []), ...(city.given.stands ?? []), ...groundsOf(city.given)], city.roads.map(r => r.pts)) : null)
