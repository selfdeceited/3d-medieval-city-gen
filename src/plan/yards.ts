import { add, cross, dist, dot, lerp, lineDistance, scale, signedArea, sub, unit, type Pt, type Ring } from '../core/geom.ts'
import { Rng } from '../core/random.ts'
import { middle } from './districts.ts'
import { boxOf, left, slice } from './faces.ts'
import type { House, Lot } from './lots.ts'
import { areaOf, band, common, cut, grow, join, pieces, simplify, type Shape } from './poly.ts'

/** Land behind one fence: the yard of a few neighbours, or a garden in the middle of a block. */
export interface Yard { ring: Ring; street: boolean[]; /** Numbers of the houses that stand in it; none in a garden. */ houses: number[]; old: boolean; /** Houses stand around it instead of a fence. */ closed?: true }

/** Metres of a yard behind the house; what lies deeper is a common garden. */
const DEEP: Pt = [10, 15], BESIDE = 11
/** A garden is longer than this only when it is wide as well. */
const PLOT = 26, STOUT = 1.75, LEAST = 110

interface Part { shape: Ring; houses: number[]; face: Pt | null }

/** The same land may have neighbours on both sides of a cut that differ by a hair. */
const whole = (s: Shape): Shape => grow(grow(s, 0.12), -0.12)
const biggest = (s: Shape): Ring | null => { const p = pieces(s).sort((a, b) => areaOf(b) - areaOf(a))[0]; return p && signedArea(p[0]!) > 4 ? p[0]! : null }

/** Divides the land of a block. Lots run from the street to the middle of the block, so fences along them would cut it into strips. */
export function yardsIn(seed: number, all: readonly House[], own: readonly Lot[], old: boolean): Yard[] {
  const near: Part[] = [], far: { ring: Ring; of: number }[] = []
  for (const l of own) {
    const h = l.house < 0 ? null : all[l.house]!
    if (!h) { far.push({ ring: l.ring, of: -1 }); continue }
    const a = h.ring[h.front]!, b = h.ring[(h.front + 1) % h.ring.length]!, d = unit(sub(b, a)), n = left(d), back = Math.max(...h.ring.map(q => dot(sub(q, a), n))), end = Math.max(...l.ring.map(q => dot(sub(q, a), n))), c = middle(l.ring)
    const deep = back + new Rng(seed, 26, Math.round(c[0]), Math.round(c[1])).range(...DEEP), i = near.length
    let kept = end - deep > 5 ? slice(l.ring, add(a, scale(n, deep)), scale(d, -1))[0] : null
    // The same holds for land beside the house.
    for (const side of [1, -1]) { const e = scale(d, side), reach = (r: Ring) => Math.max(...r.map(q => dot(sub(q, a), e))), most = reach(h.ring) + BESIDE; if (reach(kept ?? l.ring) - most > 8) kept = slice(kept ?? l.ring, add(a, scale(e, most)), scale(n, side))[0] ?? kept }
    near.push({ shape: kept ?? l.ring, houses: [l.house], face: d })
    if (kept) for (const s of pieces(cut([l.ring], [kept]))) if (areaOf(s) > 2) far.push({ ring: s[0]!, of: i })
  }
  // Rear parts of all neighbours together make gardens; a scrap stays with its house.
  const plots: Ring[] = [], commons = far.length ? pieces(whole(join([], ...far.map(f => [f.ring])))) : []
  const divide = (s: Shape, turn: number): void => {
    if (s.length > 1 && turn < 6) { const c = middle(s[1]!), axis = left(boxOf(s[0]!).axis); for (const o of pieces(cut(s, band([add(c, scale(axis, -400)), add(c, scale(axis, 400))], 0.05)))) divide(o, turn + 1); return }
    const ring = s[0]!, b = boxOf(ring)
    if (turn < 6 && b.long > PLOT && (b.long > STOUT * b.wide || signedArea(ring) > 1300)) { const [x, y] = slice(ring, b.at, left(b.axis)); if (x && y && Math.min(signedArea(x), signedArea(y)) > LEAST) { divide([x], turn + 1); divide([y], turn + 1); return } }
    plots.push(ring)
  }
  for (const s of commons) {
    const a = areaOf(s), b = boxOf(s[0]!)
    if (a >= LEAST && a / b.long > 6) { divide(s, 0); continue }
    let left = false
    for (const f of far) if (f.of >= 0 && areaOf(common([f.ring], s)) > 1) { const o = near[f.of]!, back = biggest(whole(join([o.shape], [f.ring]))); if (back) { o.shape = back; left = true } }
    if (!left && a > 40) plots.push(s[0]!)
  }
  merge(near)
  const sides = own.flatMap(l => l.ring.flatMap((a, i) => (l.street[i] ? [[a, l.ring[(i + 1) % l.ring.length]!] as const] : []))), onStreet = (m: Pt) => sides.some(s => lineDistance(m, s) < 0.3)
  const finish = (r: Ring, houses: number[]): Yard => { const ring = simplify(r, 0.2, true); return { ring, houses, old, street: ring.map((a, i) => onStreet(lerp(a, ring[(i + 1) % ring.length]!, 0.5))) } }
  return [...near.map(o => finish(o.shape, o.houses)), ...plots.map(r => finish(r, []))].filter(y => y.ring.length > 2)
}

/** Length of the border two yards share. */
function shared(a: Ring, b: Ring): number {
  let sum = 0
  for (let i = 0; i < a.length; i++) {
    const p = a[i]!, q = a[(i + 1) % a.length]!, l = dist(p, q)
    if (l < 1) continue
    const d = unit(sub(q, p))
    for (let k = 0; k < b.length; k++) { const u = sub(b[k]!, p), v = sub(b[(k + 1) % b.length]!, p); if (Math.abs(cross(d, u)) < 0.25 && Math.abs(cross(d, v)) < 0.25) { const s = [dot(d, u), dot(d, v)].sort((x, y) => x - y); sum += Math.max(0, Math.min(l, s[1]!) - Math.max(0, s[0]!)) } }
  }
  return sum
}

/** Neighbours with narrow yards share one, until it is about as wide as deep. */
function merge(all: Part[]): void {
  const slim = (r: Ring): number => { const b = boxOf(r); return b.long / b.wide }
  for (let i = 0; i < all.length;) {
    const o = all[i]!, now = slim(o.shape)
    if (now < 1.45 || o.houses.length > 3) { i++; continue }
    let best = -1, top = now - 0.15, ring: Ring | null = null
    for (let k = 0; k < all.length; k++) {
      const q = all[k]!
      if (k === i || q.houses.length + o.houses.length > 4 || dot(o.face!, q.face!) < 0.8 || shared(o.shape, q.shape) < 6) continue
      const both = pieces(whole(join([o.shape], [q.shape]))), one = both.length === 1 && both[0]!.length === 1 ? both[0]![0]! : null
      if (one && boxOf(one).long < 36 && slim(one) < top) { top = slim(one); best = k; ring = one }
    }
    if (best < 0) { i++; continue }
    all[i] = { shape: ring!, houses: [...o.houses, ...all[best]!.houses], face: o.face }
    all.splice(best, 1)
    if (best < i) i--
  }
}
