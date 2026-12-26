import { add, cross, dist, dot, lerp, scale, segmentDistance, signedArea, sub, unit, type Pt, type Ring } from '../core/geom.ts'
import { common, pieces } from './poly.ts'

/** Exact work on single outlines. It is many times faster than cutting regions, and neighbours get the very same corners. */

export const left = (d: Pt): Pt => [-d[1], d[0]]
export const turned = (a: number): Pt => [Math.cos(a), Math.sin(a)]

/** Two parts of an outline on both sides of a path that starts and ends on its border. */
export function halve(ring: Ring, path: readonly Pt[]): [Ring, Ring] {
  const n = ring.length, a = path[0]!, b = path.at(-1)!
  const side = (p: Pt): number => { let best = 0, far = Infinity; for (let i = 0; i < n; i++) { const d = segmentDistance(p, ring[i]!, ring[(i + 1) % n]!); if (d < far) { far = d; best = i } } return best }
  const i = side(a), j = side(b), walk = (from: number, to: number): Pt[] => { const out: Pt[] = []; for (let k = (from + 1) % n; ; k = (k + 1) % n) { out.push(ring[k]!); if (k === to) return out } }
  const back = [...path].reverse()
  if (i !== j) return [tidyRing([...path, ...walk(j, i)]), tidyRing([...back, ...walk(i, j)])]
  const whole = walk(i, i), ahead = dist(ring[i]!, b) > dist(ring[i]!, a)
  return ahead ? [tidyRing([...path, ...whole]), tidyRing(back)] : [tidyRing(path), tidyRing([...back, ...whole])]
}
const tidyRing = (r: readonly Pt[]): Ring => r.filter((p, i) => dist(p, r[(i + 1) % r.length]!) > 0.02)

/** The parts of an outline to the left and to the right of a line. Pieces of a bent outline beyond the biggest one on a side are given up. */
export function slice(ring: Ring, p: Pt, d: Pt): [Ring | null, Ring | null] {
  const h = ring.map(q => cross(d, sub(q, p))), one: Pt[] = [], two: Pt[] = []
  let hits = 0
  ring.forEach((q, i) => {
    const k = (i + 1) % ring.length, a = h[i]!, b = h[k]!
    if (a >= 0) one.push(q)
    if (a <= 0) two.push(q)
    if ((a > 0 && b < 0) || (a < 0 && b > 0)) { const c = lerp(q, ring[k]!, a / (a - b)); one.push(c); two.push(c) }
    if (a >= 0 !== b >= 0) hits++
  })
  const sound = (r: Pt[]): Ring | null => { const t = tidyRing(r); return t.length > 2 && signedArea(t) > 0.5 ? t : null }
  if (hits <= 2) return [sound(one), sound(two)]
  const far = 4000, u = unit(d), s = scale(left(u), far), a = add(p, scale(u, -far)), b = add(p, scale(u, far))
  const half = (box: Ring): Ring | null => { const all = pieces(common([ring], [box])).map(o => o[0]!).sort((x, y) => signedArea(y) - signedArea(x))[0]; return all ? sound([...all]) : null }
  return [half([a, b, add(b, s), add(a, s)]), half([sub(a, s), sub(b, s), b, a])]
}
/** What lies to the left of the line. */
export const keep = (ring: Ring | null, p: Pt, d: Pt): Ring | null => ring && slice(ring, p, d)[0]

/** The tightest box around an outline: its long axis, its middle and its sides. */
export function boxOf(ring: Ring): { at: Pt; axis: Pt; long: number; wide: number } {
  let best = { at: ring[0]!, axis: [1, 0] as Pt, long: 0, wide: 0 }, least = Infinity
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!
    if (dist(a, b) < 0.5) return
    const u = unit(sub(b, a)), v = left(u)
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity
    for (const p of ring) { const x = dot(p, u), y = dot(p, v); u0 = Math.min(u0, x); u1 = Math.max(u1, x); v0 = Math.min(v0, y); v1 = Math.max(v1, y) }
    const s = (u1 - u0) * (v1 - v0)
    if (s >= least - 1e-6) return
    least = s
    const at = add(scale(u, (u0 + u1) / 2), scale(v, (v0 + v1) / 2)), wide = v1 - v0 > u1 - u0
    best = wide ? { at, axis: v, long: v1 - v0, wide: u1 - u0 } : { at, axis: u, long: u1 - u0, wide: v1 - v0 }
  })
  return best
}

/** How far an outline goes along a direction. */
export const span = (ring: readonly Pt[], d: Pt): [number, number] => { let a = Infinity, b = -Infinity; for (const p of ring) { const t = dot(p, d); a = Math.min(a, t); b = Math.max(b, t) } return [a, b] }

/** The angle at a corner, in radians. */
export const cornerOf = (r: Ring, i: number): number => { const p = r[i]!, a = sub(r.at(i - 1)!, p), b = sub(r[(i + 1) % r.length]!, p); return Math.abs(Math.atan2(cross(b, a), dot(a, b))) }
const sharpest = (r: Ring): number => Math.min(...r.map((_, i) => cornerOf(r, i)))
/** Far from a rectangle: a wedge, or walls that lean too much. */
export const skewed = (r: Ring): boolean => { const b = boxOf(r); return signedArea(r) < 0.8 * b.long * b.wide || sharpest(r) < 1.2 }
/** Fills little of its box and has no wing to explain it. */
export const isWedge = (r: Ring): boolean => { const b = boxOf(r); return signedArea(r) < 0.7 * b.long * b.wide && r.every((p, i) => cross(sub(p, r.at(i - 1)!), sub(r[(i + 1) % r.length]!, p)) > -0.5) }
/** The largest rectangle inside an outline that stands on the line through `p` along `d`, with the inside to the left. Neither side is longer than `most`. */
export function standing(ring: Ring, p: Pt, d: Pt, most: Pt): Ring | null {
  const n = left(d), own = ring.map((q): Pt => { const s = sub(q, p); return [dot(s, d), dot(s, n)] })
  /** The widest part of the outline at this height. */
  const chord = (h: number): Pt => {
    const xs: number[] = []
    own.forEach((a, i) => { const b = own[(i + 1) % own.length]!; if (a[1] > h !== b[1] > h) xs.push(a[0] + ((b[0] - a[0]) * (h - a[1])) / (b[1] - a[1])) })
    xs.sort((a, b) => a - b)
    let best: Pt = [0, 0]
    for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1]! - xs[i]! > best[1] - best[0]) best = [xs[i]!, xs[i + 1]!]
    return best
  }
  let [a, b] = chord(0.05), top = 0, best: Ring | null = null
  for (let h = 1; h <= most[1] + 0.01; h++) {
    const [c, e] = chord(h - 0.05)
    a = Math.max(a, c); b = Math.min(b, e)
    const wide = Math.min(b - a, most[0]), size = wide * h * Math.min(1, 0.4 + (0.9 * Math.min(wide, h)) / Math.max(wide, h))
    if (wide < 4) break
    // Against the straighter neighbour rather than in the middle.
    const s = Math.abs(chord(0.05)[0] - a) < Math.abs(chord(0.05)[1] - b) ? a : b - wide
    if (h >= 4 && size > top) { top = size; best = ([[s, 0], [s + wide, 0], [s + wide, h], [s, h]] as const).map(([x, y]) => add(p, add(scale(d, x), scale(n, y)))) }
  }
  return best
}

/** Corners sharper than this are cut off, in radians. */
const SHARP = 0.75
export function blunt(ring: Ring | null, by = 3): Ring | null {
  let r = ring
  for (let t = 0; r && t < 4; t++) {
    const n = r.length, k = r.findIndex((_, i) => cornerOf(r!, i) < SHARP)
    if (k < 0) return r
    const p = r[k]!, a = unit(sub(r.at(k - 1)!, p)), b = unit(sub(r[(k + 1) % n]!, p)), m = unit(add(a, b)), half = Math.acos(Math.max(-1, Math.min(1, dot(a, m))))
    // The new side is `by` metres long.
    r = keep(r, add(p, scale(m, by / 2 / Math.tan(Math.max(0.05, half)))), [m[1], -m[0]])
  }
  return r
}
