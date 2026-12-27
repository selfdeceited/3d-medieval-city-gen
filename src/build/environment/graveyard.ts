import type { City, GreenKind } from '../../core/city.ts'
import { centroid, dist, dot, sub, unit, type Pt, type Ring } from '../../core/geom.ts'

/** Half of the path that crosses a graveyard. */
export const AISLE = 1.6
export const greenKind = (city: City, i: number): GreenKind => city.given?.greens?.[i]?.kind ?? 'park'

/** Middle of a graveyard and the direction of its rows, along the longest side. */
export function rowsOf(ring: Ring): { c: Pt; d: Pt; n: Pt; at: (u: number, v: number) => Pt; box: [u0: number, u1: number, v0: number, v1: number] } {
  let d: Pt = [1, 0], best = 0
  ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]!, l = dist(a, b); if (l > best) { best = l; d = unit(sub(b, a)) } })
  const c = centroid(ring), n: Pt = [-d[1], d[0]], u = ring.map(p => dot(sub(p, c), d)), v = ring.map(p => dot(sub(p, c), n))
  return { c, d, n, at: (a, b) => [c[0] + d[0] * a + n[0] * b, c[1] + d[1] * a + n[1] * b], box: [Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)] }
}
