import type { City, WallCircuit } from '../../core/city.ts'
import { add, bounds, centroid, dist, lerp, lineDistance, outward, pointInRing, scale, segmentDistance, unit, type Pt } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'
import { type MeshSink, type V3 } from '../../core/mesh.ts'
import type { Merlon, StyleOptions } from '../../core/options.ts'
import type { WallColours } from './palette.ts'
import { slit, tooth } from './tower.ts'
import { styleOf, wallShape } from './walls.ts'

/** The walk of a wall lies this far under its height. */
const WALK = 1.1
/** A wall this near to the edge of a block has battlements enough for both. */
const BESIDE = 2.4

/** Height of the platform of a solid block: level with the walks of the walls that lead to it. */
export function keepTop(city: City, ground: Ground, c: WallCircuit, o: StyleOptions): number {
  const ring = c.solid!, b = bounds([ring]), z: number[] = ring.map(p => ground.height(...p)), n = 12
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const p: Pt = [b.minX + ((b.maxX - b.minX) * i) / n, b.minY + ((b.maxY - b.minY) * j) / n]; if (pointInRing(p, ring)) z.push(ground.height(...p)) }
  z.sort((a, b) => a - b)
  const beside = city.circuits.filter(k => !k.solid && !k.wood && k.spans.some(s => [0, 0.5, 1].some(t => lineDistance(lerp(s[0], s[1], t), ring, true) < 3))).map(k => wallShape(city, k, styleOf(k, o)).height)
  return z[Math.floor((z.length - 1) * 0.85)]! + (beside.length ? Math.max(...beside) : wallShape(city, c, styleOf(c, o)).height) - WALK
}

/** A solid part of a castle: walls all around, filled up to the walk and paved, with battlements on the edge. */
export function buildKeep(sink: MeshSink, ground: Ground, city: City, c: WallCircuit, z: number, battlements: Merlon | false, look: WallColours): void {
  const ring = c.solid!, others = city.circuits.filter(k => k !== c && !k.solid).flatMap(k => k.spans)
  sink.get('paving', 'base', centroid(ring)).polygon(ring.map(([x, y]): V3 => [x, y, z]), look.walk)
  const corner = (i: number): Pt => { const n = ring.length, u = outward(ring[(i + n - 1) % n]!, ring[i]!), v = outward(ring[i]!, ring[(i + 1) % n]!), m = unit(add(u, v)); return scale(m, 1 / Math.max(0.55, m[0] * u[0] + m[1] * u[1])) }
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!, l = dist(a, b), n = Math.max(1, Math.round(l / 6)), out = outward(a, b), u = corner(i), v = corner((i + 1) % ring.length)
    if (l < 0.05) return
    for (let k = 0; k < n; k++) {
      const p = lerp(a, b, k / n), q = lerp(a, b, (k + 1) / n), mid = lerp(p, q, 0.5), up = k ? out : u, uq = k < n - 1 ? out : v, at = (w: Pt, d: Pt, by: number, h: number): V3 => [w[0] + d[0] * by, w[1] + d[1] * by, h]
      const levels = [p, mid, q].flatMap(w => [0, 1.2].map(by => ground.height(w[0] + out[0] * by, w[1] + out[1] * by))), low = Math.min(...levels) - 0.9, high = Math.min(z - 3, Math.max(...levels) + 2.2), m = sink.get('masonry', 'base', mid)
      m.quad(at(p, up, 0.75, low), at(q, uq, 0.75, low), at(q, uq, 0, high), at(p, up, 0, high), look.base)
      m.quad(at(p, up, 0, high), at(q, uq, 0, high), at(q, uq, 0, z - 0.7), at(p, up, 0, z - 0.7), look.stone)
      const covered = others.some(([s, t]) => segmentDistance(mid, s, t) < BESIDE), lip = covered ? 0 : 0.35
      m.quad(at(p, up, 0, z - 0.7), at(q, uq, 0, z - 0.7), at(q, uq, lip, z - 0.2), at(p, up, lip, z - 0.2), look.trim)
      if (covered) { m.quad(at(p, up, 0, z - 0.2), at(q, uq, 0, z - 0.2), at(q, uq, 0, z), at(p, up, 0, z), look.stone); continue }
      const sill = z + (battlements ? 0.95 : 1.2)
      m.quad(at(p, up, lip, z - 0.2), at(q, uq, lip, z - 0.2), at(q, uq, lip, sill), at(p, up, lip, sill), look.stone)
      m.quad(at(p, up, lip, sill), at(q, uq, lip, sill), at(q, uq, lip - 0.55, sill), at(p, up, lip - 0.55, sill), look.trim)
      m.quad(at(q, uq, lip - 0.55, z), at(p, up, lip - 0.55, z), at(p, up, lip - 0.55, sill), at(q, uq, lip - 0.55, sill), look.stone)
      if (z - high > 4 && l > 7) slit(sink.get('masonry', 'detail', mid), { p: mid, n: out }, high + (z - high) * 0.55, look.trim)
      if (!battlements) continue
      const long = dist(p, q), blocks = Math.max(1, Math.floor(long / 2.7))
      for (let j = 0; j < blocks; j++) { const w = (d: number, by: number) => add(lerp(p, q, Math.max(0, Math.min(1, (j + 0.5) / blocks + d / long))), scale(out, by)); tooth(m, [w(-0.78, lip - 0.55), w(-0.78, lip), w(0.78, lip), w(0.78, lip - 0.55)], sill - 0.05, sill + 0.95, look.stone, battlements) }
    }
  })
}
