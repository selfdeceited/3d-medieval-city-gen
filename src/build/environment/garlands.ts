import type { City } from '../../core/city.ts'
import { add, bounds, dist, lerp, outward, pointInRing, scale, sub, unit, type Pt, type Ring } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'
import { circle, type MeshSink, type Rgb, type V3 } from '../../core/mesh.ts'
import { towersOf } from '../../core/site.ts'
import { CANVAS, CLOTHS, TIMBER } from './palette.ts'

/** Texture coordinate that tells the wind a pennon of a street. A wall has metres of the map there, so the mark lies far outside of any city. */
const STRUNG = -5000

const ROPE: Rgb = [198, 178, 134]
/** A line is lengthened by at most this much at each end to reach a wall, metres; it may turn aside for that. */
const REACH = 11, ASIDE = [0, 0.18, -0.18, 0.36, -0.36, 0.56, -0.56, 0.8, -0.8]
/** Heights over the street: where it hangs from a wall at best, the top of a pole, and the lowest flag. */
const HIGH = 6.6, POLE = 4.4, CLEAR = 3
/** Below the eaves, and between two flags. */
const UNDER = 0.55, GAP = 0.56

export interface Hook { at: Pt; /** The house that holds this end; a pole stands where there is none. */ house?: number; wall?: true }
export interface Strung { a: Hook; b: Hook }

/** Where a ray meets an outline: the distance, or null. */
function meets(from: Pt, d: Pt, ring: Ring): number | null {
  let best: number | null = null
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!, e = sub(b, a), det = d[0] * e[1] - d[1] * e[0]
    if (Math.abs(det) < 1e-6) return
    const v = sub(a, from), t = (v[0] * e[1] - v[1] * e[0]) / det, u = (v[0] * d[1] - v[1] * d[0]) / det
    // Seen from outside, and square enough for a hook.
    if (t < 0 || u < 0.02 || u > 0.98 || dot2(outward(a, b), d) > -0.35) return
    if (best === null || t < best) best = t
  })
  return best
}
const dot2 = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1]

/** The drawn lines, drawn out to the walls on both sides of the street. */
export function strung(city: City): Strung[] {
  const lines = city.given?.garlands ?? []
  if (!lines.length) return []
  const walls = [...city.houses.filter(h => !h.gone).map(h => ({ ring: h.ring, house: h.id as number | undefined })), ...towersOf(city).map(t => ({ ring: circle(t.at, t.r, 10), house: undefined })), ...city.circuits.flatMap(c => (c.solid ? [{ ring: c.solid, house: undefined }] : []))].map(w => ({ ...w, box: bounds([w.ring]) }))
  return lines.map(([p, q]): Strung => {
    const mid = lerp(p, q, 0.5), half = dist(p, q) / 2, near = walls.filter(({ box: b }) => b.minX < mid[0] + half + REACH && b.maxX > mid[0] - half - REACH && b.minY < mid[1] + half + REACH && b.maxY > mid[1] - half - REACH)
    // The middle of a drawn line may lie over a roof when the line is short.
    const free = [0.5, 0.4, 0.6, 0.3, 0.7].map(t => lerp(p, q, t)).find(m => !near.some(w => pointInRing(m, w.ring))) ?? mid
    const hook = (end: Pt): Hook => {
      const l = dist(free, end), d = l > 0.05 ? unit(sub(end, free)) : unit(sub(end, mid))
      let best: { hook: Hook; cost: number } | null = null
      for (const a of ASIDE) {
        const c = Math.cos(a), s = Math.sin(a), way: Pt = [d[0] * c - d[1] * s, d[0] * s + d[1] * c]
        for (const w of near) { const t = meets(free, way, w.ring), cost = t === null ? Infinity : Math.abs(t - l) * 0.5 + t * (1 + Math.abs(a)); if (t !== null && t < l + REACH && (!best || cost < best.cost) && !near.some(o => o !== w && (meets(free, way, o.ring) ?? Infinity) < t - 0.05)) best = { cost, hook: { at: add(free, scale(way, t)), ...(w.house === undefined ? { wall: true } : { house: w.house }) } } }
      }
      return best?.hook ?? { at: end }
    }
    return { a: hook(p), b: hook(q) }
  }).filter(({ a, b }) => dist(a.at, b.at) > 1.6)
}

/** Lines of small flags over the streets, from wall to wall under the eaves. */
export function buildGarlands(city: City, ground: Ground, eaves: ReadonlyMap<number, number>, sink: MeshSink): void {
  strung(city).forEach(({ a, b }, k) => {
    const long = dist(a.at, b.at), mid = lerp(a.at, b.at, 0.5), sag = Math.min(1.1, 0.12 + long * 0.045), cloth = sink.get('plaster', 'detail', mid), rope = sink.get('timber', 'detail', mid)
    const n = Math.max(6, Math.ceil(long / 0.9)), street = Math.max(...Array.from({ length: 7 }, (_, i) => ground.height(...lerp(a.at, b.at, (i + 1) / 8)))), least = street + CLEAR + sag + 0.4
    const height = (h: Hook): number => {
      const foot = ground.height(...h.at)
      if (h.house === undefined && !h.wall) return Math.max(foot + POLE, Math.min(least, foot + POLE + 2))
      const top = h.house === undefined ? Infinity : (eaves.get(h.house) ?? foot + 4) - UNDER
      return Math.min(top, Math.max(least, foot + HIGH))
    }
    const za = height(a), zb = height(b), at = (t: number): V3 => [...lerp(a.at, b.at, t), za + (zb - za) * t - sag * 4 * t * (1 - t)]
    for (const [h, z] of [[a, za], [b, zb]] as const) if (h.house === undefined && !h.wall) { const foot = ground.height(...h.at); rope.beam([...h.at, foot - 0.4], [...h.at, z + 0.12], 0.13, 0.13, TIMBER) }
    for (let i = 0; i < n; i++) rope.beam(at(i / n), at((i + 1) / n), 0.035, 0.035, ROPE)
    const count = Math.max(2, Math.floor((long - 0.5) / GAP)), colours = [...CLOTHS, CANVAS], d = unit(sub(b.at, a.at)), side: V3 = [-d[1], d[0], 0], back: V3 = [d[1], -d[0], 0]
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count, half = 0.18 / long, p = at(t - half), q = at(t + half), m = at(t), c = colours[(i + k) % colours.length]!, sway = ((i * 7 + k * 3) % 5) * 0.03 - 0.06, tip: V3 = [m[0] + side[0] * sway, m[1] + side[1] * sway, m[2] - 0.5]
      cloth.triangle(cloth.vertex(p, back, STRUNG, 0, c), cloth.vertex(tip, back, STRUNG, 0.5, c), cloth.vertex(q, back, STRUNG, 0, c))
      cloth.triangle(cloth.vertex(q, side, STRUNG, 0, c), cloth.vertex(tip, side, STRUNG, 0.5, c), cloth.vertex(p, side, STRUNG, 0, c))
    }
  })
}
