import { add, cross, dist, dot, lerp, pointInRing, scale, signedArea, sub, unit, type Pt, type Ring } from '../core/geom.ts'
import { Rng } from '../core/random.ts'
import type { Block } from './blocks.ts'
import { middle } from './districts.ts'
import { blunt, boxOf, keep, left, skewed, slice, span, standing } from './faces.ts'
import { areaOf, common, cut, join, pieces, simplify } from './poly.ts'

export type HouseRole = 'house' | 'church' | 'cathedral' | 'castle'
/** `front` is the number of the wall that faces the street, or -1. */
export interface House { ring: Ring; front: number; role: HouseRole; district: string; /** Stands in the yard behind another house. */ back?: true; /** A shack before the walls. */ hut?: true; /** Families under a long roof; one when left out. */ homes?: number }
/** A piece of land with one owner. `street` tells which of its sides lie on a street. */
export interface Lot { ring: Ring; street: boolean[]; house: number; /** Number of its block. */ block: number }

export interface Habits { /** 1 is usual. */ density: number; houses: number; seed: number; /** Small towns are spacious, big ones crowded: how wide a lot is next to a usual one. */ room: number }

const len = (r: Ring, i: number) => dist(r[i]!, r[(i + 1) % r.length]!)

/** Sides of an outline that lie on the border of its block. */
function outer(ring: Ring, border: readonly Pt[], isStreet: (at: Pt) => boolean): boolean[] {
  return ring.map((a, i) => { const b = ring[(i + 1) % ring.length]!, m = lerp(a, b, 0.5); return borderGap(m, border) < 0.06 && isStreet(m) })
}
function borderGap(p: Pt, r: readonly Pt[]): number {
  let m = Infinity
  for (let i = 0; i < r.length; i++) { const a = r[i]!, b = r[(i + 1) % r.length]!, dx = b[0] - a[0], dy = b[1] - a[1], q = dx * dx + dy * dy, t = q ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / q)) : 0; m = Math.min(m, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)) }
  return m
}

/** A run of sides on the street that goes about straight. */
export interface Front { from: Pt; to: Pt; length: number }
export function frontsOf(ring: Ring, street: readonly boolean[]): Front[] {
  const n = ring.length, runs: Front[] = [], bent = (i: number) => { const a = unit(sub(ring[i]!, ring.at(i - 1)!)), b = unit(sub(ring[(i + 1) % n]!, ring[i]!)); return dot(a, b) < 0.82 }
  const starts = ring.map((_, i) => i).filter(i => street[i] && (!street.at(i - 1) || bent(i)))
  if (!starts.length && street.some(Boolean)) starts.push(0)
  for (const s of starts) {
    let k = s, length = 0
    do { length += len(ring, k); k = (k + 1) % n } while (street[k] && !bent(k) && k !== s)
    runs.push({ from: ring[s]!, to: ring[k]!, length: Math.min(length, dist(ring[s]!, ring[k]!)) })
  }
  return runs.sort((a, b) => b.length - a.length)
}

/** Cuts a block into lots: first down the middle, then across, so that every lot has its own piece of street. */
export function makeLots(block: Block, habits: Habits, isStreet: (at: Pt) => boolean): { ring: Ring; street: boolean[] }[] {
  const { district, near, age } = block, { houses: s, room, density: q } = habits, c = middle(block.ring), r = new Rng(habits.seed, 22, Math.round(c[0]), Math.round(c[1]))
  const grid = typeof district.manner === 'object', suburb = district.kind === 'suburb'
  /** Usual width of a lot on the street and its depth. */
  const face = (suburb ? 14 : grid ? 9 * Math.max(1, room) ** 1.2 : age ? 9.4 - near : 12 - 3 * near) * s * room * q ** (q > 1 ? -0.3 : -0.55), deep = (suburb ? 32 : age ? 21 : 27) * Math.sqrt(s * room), out: { ring: Ring; street: boolean[] }[] = []
  const sides = (ring: Ring) => outer(ring, block.ring, isStreet)
  const put = (ring: Ring | null) => { if (ring && signedArea(ring) > 12) out.push({ ring, street: sides(ring) }) }

  /** Slices of about the same width along one front; the corner ones are wider. */
  const row = (ring: Ring, f: Front, corners: boolean): void => {
    const d = unit(sub(f.to, f.from)), long = f.length
    // The front may be bent, so its own sides show where every cut starts.
    const chain = ring.filter(p => borderGap(p, block.ring) < 0.06).map(p => ({ p, t: dot(sub(p, f.from), d) })).filter(o => cross(d, sub(o.p, f.from)) < 0.35 * long && o.t > -0.5 && o.t < long + 0.5 && cross(d, sub(o.p, f.from)) < 12).sort((a, b) => a.t - b.t)
    const at = (t: number): Pt => { const k = Math.max(1, chain.findIndex(o => o.t >= t)), a = chain[k - 1], b = chain[k]; return a && b && b.t - a.t > 0.01 ? lerp(a.p, b.p, Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t)))) : add(f.from, scale(d, t)) }
    const wide = corners ? Math.min(1.35, 11 / face) : 1, n = Math.max(1, Math.round(long / face - 2 * (wide - 1)))
    if (n < 2) { finish(ring); return }
    const step = long / (n + 2 * (wide - 1)), lots: Ring[] = []
    let rest: Ring | null = ring
    for (let i = 1; i < n && rest; i++) {
      const t = (i + wide - 1 + (grid ? 0 : r.range(-0.16, 0.16))) * step, a = at(Math.max(0, t - 9)), b = at(Math.min(long, t + 9)), way = dist(a, b) > 1 ? unit(sub(b, a)) : d
      // A lot runs away from the street at a right angle.
      const [after, before]: [Ring | null, Ring | null] = flip(slice(rest, at(t), left(way)))
      if (before) lots.push(before)
      rest = after
    }
    if (rest) lots.push(rest)
    lots.forEach(l => finish(l))
  }
  const flip = ([a, b]: [Ring | null, Ring | null]): [Ring | null, Ring | null] => [b, a]

  /** A long side on another street gives room for more houses behind the corner one. */
  const finish = (ring: Ring): void => {
    const f = frontsOf(ring, sides(ring)), [a, b] = f
    if (!a || !b) { put(ring); return }
    const da = unit(sub(a.to, a.from)), back = 12.5 * Math.sqrt(s), depth = span(ring, left(da)), room = depth[1] - depth[0]
    if (Math.abs(dot(da, unit(sub(b.to, b.from)))) > 0.75) {
      // Streets on both ends: two lots, back to back.
      if (room > 1.7 * back) { const [x, y] = slice(ring, add(lerp(a.from, a.to, 0.5), scale(left(da), room * 0.5)), da); put(x); put(y) } else put(ring)
      return
    }
    // The shorter side is the front of the corner house; the longer one gets a row.
    const [short, long] = a.length < b.length ? [a, b] : [b, a], ds = unit(sub(short.to, short.from))
    if (long.length < back + 0.75 * face || span(ring, unit(sub(long.to, long.from)))[1] < -1e9) { put(ring); return }
    const [rest, corner] = slice(ring, add(lerp(short.from, short.to, 0.5), scale(left(ds), back)), ds)
    put(corner)
    if (!rest) return
    const g = frontsOf(rest, sides(rest))[0]
    if (g && g.length > 1.6 * face && signedArea(rest) > 90) row(rest, g, false); else put(rest)
  }

  const parcel = (ring: Ring, depth: number): void => {
    const b = boxOf(ring), streets = sides(ring), fronts = frontsOf(ring, streets)
    if (!fronts.length) { put(ring); return }
    const along = Math.abs(dot(unit(sub(fronts[0]!.to, fronts[0]!.from)), b.axis)) > 0.6
    if (depth < 4 && (b.wide > 1.5 * deep || (b.wide > 30 * Math.sqrt(s) && !suburb))) {
      // Two rows of lots back to back, or halves of something too deep for that.
      const across = b.long > 4.2 * b.wide && !along, axis = across ? left(b.axis) : b.axis, [x, y] = slice(ring, add(b.at, scale(left(axis), r.range(-0.07, 0.07) * b.wide)), axis)
      if (x && y) { parcel(x, depth + 1); parcel(y, depth + 1); return }
    }
    const main = fronts.find(f => f.length > 0.7 * fronts[0]!.length && Math.abs(dot(unit(sub(f.to, f.from)), b.axis)) > 0.7) ?? fronts[0]!
    if (main.length > 1.55 * face) row(ring, main, !suburb); else finish(ring)
  }
  parcel(block.ring, 0)
  // A bent block leaves tongues of land behind the cuts; they get owners too.
  const whole = signedArea(block.ring), first = out.length
  if (whole - out.reduce((t, l) => t + signedArea(l.ring), 0) > 40) for (const piece of pieces(cut([block.ring], join([], ...out.map(l => [l.ring]))))) if (piece.length < 2 && signedArea(piece[0]!) > 40) parcel(simplify(piece[0]!, 0.05, true), 4)
  // A cut through a hollow piece may fold it over its neighbours.
  return out.filter((l, i) => i < first || !out.some((o, k) => k < i && areaOf(common([o.ring], [l.ring])) > 2))
}

/** The house on a lot: the lot itself, cut at the depth of the house, so that neighbours share a wall. Null leaves a garden. */
export function makeHouse(lot: { ring: Ring; street: boolean[] }, block: Block, habits: Habits): { ring: Ring; front: number; back: Ring | null } | null {
  const c = middle(lot.ring), r = new Rng(habits.seed, 23, Math.round(c[0] * 2), Math.round(c[1] * 2)), { near, age, district } = block, { density: q, houses: s, room } = habits, suburb = district.kind === 'suburb', grid = typeof district.manner === 'object'
  const busy = Math.min(1, near + (age ? 0.25 : 0)), roll = r.next(), fronts = frontsOf(lot.ring, lot.street), f = fronts[0]
  if (!f || f.length < 3.6) return null
  // Gardens and empty places are common at the edge of the town and rare in its heart.
  if (roll < Math.min(0.6, (suburb ? 0.18 : 0.02 + 0.2 * room * (1 - busy) ** 1.5) * (q > 1 ? Math.max(0, 1 - 1.7 * (q - 1)) : 1 + 3.2 * (1 - q)) + 0.3 * Math.max(0, 1 - q))) return null
  const d = unit(sub(f.to, f.from)), inward = left(d), inside = lot.ring.filter((_, i) => lot.street[i] || lot.street.at(i - 1)).map(p => ({ t: dot(sub(p, f.from), d), h: dot(sub(p, f.from), inward) })).filter(o => o.t > -0.1 && o.t < f.length + 0.1 && o.h < 2.5)
  // The front wall is straight even where the street bends a little.
  const h0 = Math.max(0, ...inside.map(o => o.h)), [, deepest] = span(lot.ring.map(p => sub(p, f.from)), inward), depth = deepest - h0, away = suburb ? r.range(0.5, 4) : r.chance(Math.max(0, 0.5 - busy) * Math.max(0, 2 - q)) ? r.range(0.4, 2.6) : 0
  let deep = r.range(8.6, 12.4) * (0.9 + 0.25 * busy) * Math.sqrt(s) * (q > 1 ? 1 + 0.3 * (q - 1) : 0.7 + 0.3 * q)
  if (depth - away < 14 * Math.sqrt(s) || deep > 0.68 * (depth - away)) deep = Math.min(depth - away, Math.max(deep, 0.6 * (depth - away)), 15 * s)
  if (deep < 4) return null
  const at = (t: number, h: number): Pt => add(f.from, add(scale(d, t), scale(inward, h)))
  let body = keep(keep(lot.ring, at(0, h0 + away), d), at(0, h0 + away + deep), scale(d, -1))
  if (!body) return null
  const own = body.map(p => sub(p, f.from)), [t0, t1] = span(own, d), wide = t1 - t0
  // Rows of houses at the market, single houses with a passage beside them further out.
  const joined = r.next() < Math.max(0, Math.min(0.97, (suburb ? 0.05 : grid ? 0.8 / Math.max(1, room) ** 1.5 : 0.3 / room + 0.85 * busy) + 0.6 * (q - 1))), gap = joined ? 0 : r.range(1.3, (suburb ? 5 : 3.2) * room)
  let a = t0, b = t1
  if (gap && wide - gap > 5.5) { if (r.chance(0.5)) a += gap; else b -= gap; if (wide - 2 * gap > 9 && r.chance(suburb ? 0.8 : 0.3)) { a = t0 + gap; b = t1 - gap } }
  const most = 13.5 * s
  if (b - a > most) { const m = r.range(0, b - a - most); a += m; b = a + most }
  if (a > t0) body = keep(body, at(a, 0), scale(inward, -1))
  if (b < t1) body = keep(body, at(b, 0), inward)
  body = blunt(body)
  if (!body) return null
  if (skewed(body)) {
    // On a crooked lot stands a straight house, along the street that leaves it more room; the sharp end is a yard.
    const most: Pt = [13.5 * s, Math.max(deep, 7)], own = standing(lot.ring, at(0, h0 + away), d, most), size = own ? signedArea(own) : 0
    const other = fronts.slice(1).filter(o => o.length > 5).map(o => { const u = unit(sub(o.to, o.from)); return standing(lot.ring, add(o.from, scale(left(u), 0.05)), u, most) }).filter(o => !!o).sort((x, y) => signedArea(y) - signedArea(x))[0]
    if (other && signedArea(other) > 1.35 * size) return fit(other) ? { ring: other, front: 0, back: null } : null
    if (!own) return null
    body = own
    const [u0, u1] = span(own.map(p => sub(p, f.from)), d)
    a = u0; b = u1; deep = span(own.map(p => sub(p, f.from)), inward)[1] - h0 - away
  }
  if (!fit(body)) return null
  // A wing along one side of the yard.
  const rest = depth - away - deep
  if (rest > 9 && b - a > 6.5 && r.next() < (suburb ? 0.12 : 0.12 + 0.42 * busy) * (0.4 + 0.6 * q) * (q > 1 ? 1 + 0.6 * (q - 1) : 1)) {
    const out = Math.min(rest - 4, r.range(5, 12) * Math.sqrt(s)), w = Math.max(4.2, (b - a) * r.range(0.4, 0.52)), first = r.chance(0.5), u = first ? a : b - w
    const wing = keep(keep(keep(keep(lot.ring, at(0, h0 + away + deep - 1.5), d), at(0, h0 + away + deep + out), scale(d, -1)), at(u, 0), scale(inward, -1)), at(u + w, 0), inward)
    if (wing && signedArea(wing) > 0.75 * w * (out + 1.5)) {
      const both = pieces(join([body], [wing]))
      if (both.length === 1 && both[0]!.length === 1 && both[0]![0]!.length < 11) { const ring = clean(both[0]![0]!); if (corners(ring)) body = ring }
    }
  }
  const front = body.map((p, i) => { const n = body![(i + 1) % body!.length]!, m = lerp(p, n, 0.5); return Math.abs(dot(sub(m, f.from), inward) - h0 - away) < 0.3 ? dist(p, n) : 0 }), k = front.indexOf(Math.max(...front))
  if (front[k]! <= 1.9) return null
  // In a crowded town a second house stands at the end of the yard, with light and air between them.
  const room2 = depth - away - Math.max(...body.map(p => dot(sub(p, f.from), inward) - h0 - away)), rear = q > 1 && r.next() < 1.15 * (q - 1) && room2 > 8.2
  const yard = depth - Math.min(room2 - 3.6, r.range(5, 8.5) * Math.sqrt(s)), end = rear ? blunt(keep(lot.ring, at(0, h0 + yard), d)) : null, back = end && skewed(end) ? standing(lot.ring, at(0, h0 + yard), d, [13.5 * s, Math.max(5, depth - yard)]) : end
  return { ring: body, front: k, back: back && fit(back) && corners(back) ? back : null }
}

/** Points on a straight line and tiny steps make bad walls. */
function clean(r: Ring): Ring {
  const out = [...r]
  for (let i = 0; i < out.length && out.length > 3;) { const a = out.at(i - 1)!, p = out[i]!, b = out[(i + 1) % out.length]!, l = dist(a, b); if (dist(a, p) < 0.25 || Math.abs(cross(sub(p, a), sub(b, a))) / Math.max(0.1, l) < 0.06) out.splice(i, 1); else i++ }
  return out
}
/** Every wall is long enough to build. */
const corners = (r: Ring): boolean => r.every((_, i) => len(r, i) > 0.9)
/** Big and thick enough to live in. */
function fit(r: Ring): boolean {
  if (signedArea(r) < 26) return false
  const b = boxOf(r)
  return b.wide > 3.9 && signedArea(r) > 0.55 * b.long * b.wide && r.every(p => Number.isFinite(p[0]))
}

/** A long house of worship inside a yard, turned to the east as far as the place allows. */
export function placeNave(yard: Ring, long: number, wide: number): Ring | null {
  const b = boxOf(yard), axis = Math.atan2(b.axis[1], b.axis[0]), [x0, x1] = span(yard, [1, 0]), [y0, y1] = span(yard, [0, 1]), spots: { p: Pt; d: number }[] = []
  for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) { const p: Pt = [x0 + ((x1 - x0) * i) / 12, y0 + ((y1 - y0) * j) / 12]; if (pointInRing(p, yard)) spots.push({ p, d: borderGap(p, yard) }) }
  spots.sort((a, b) => b.d - a.d)
  for (const k of [1, 0.88, 0.76, 0.64]) for (const a of [0, 0.2, -0.2, 0.4, -0.4, axis, axis + Math.PI / 2]) for (const { p } of spots.slice(0, 14)) {
    const u: Pt = [Math.cos(a), Math.sin(a)], v = left(u), l = (long * k) / 2, w = (wide * k) / 2, ring: Ring = ([[-l, -w], [l, -w], [l, w], [-l, w]] as const).map(([x, y]): Pt => add(p, add(scale(u, x), scale(v, y))))
    if (ring.every((q, i) => [0, 0.25, 0.5, 0.75].every(t => { const o = lerp(q, ring[(i + 1) % 4]!, t); return pointInRing(o, yard) && borderGap(o, yard) > 2.2 }))) return ring
  }
  return null
}
