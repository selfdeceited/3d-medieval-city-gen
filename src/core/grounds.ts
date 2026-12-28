import { add, bounds, centroid, dist, dot, lineDistance, pointInRing, scale, segmentDistance, sub, unit, type Pt, type Ring } from './geom.ts'
import { Rng } from './random.ts'
import { groundsOf, type City } from './city.ts'
import type { UsualKind } from './things.ts'

/** What stands on the ground of an army and of a tournament. The scene, the ground, the things and the plan all take it from here. */
export interface Pitch { at: Pt; /** Where its door looks. */ turn: number }
export interface Tent extends Pitch { kind: 'ridge' | 'bell'; /** Radius of a round one. */ r: number; /** Picks its colours. */ tone: number }
export interface Item extends Pitch { kind: UsualKind }
/** A way of trodden earth. */
export interface Trod { pts: Pt[]; width: number }

export interface Camp {
  /** The palisade, from one post of the gate all the way round to the other. Without it there are only tents. */
  wall: Pt[] | null
  gate: { at: Pt; /** Away from the camp. */ out: Pt; /** Half of the opening. */ half: number }
  /** Watchtowers, each looks out. */
  towers: Pitch[]
  ways: Trod[]
  /** The commander's tent on its own free place. */
  chief: (Pitch & { r: number; room: number }) | null
  tents: Tent[]
  items: Item[]
}

/** The lists with their stands, in a frame of their own: u along the course, v across it. */
export interface Lists { at: Pt; dir: Pt; /** Half of the course and of its width. */ long: number; wide: number; /** The covered stand on the left side, and the open one on the right: half of the length, and the depth. */ covered: [half: number, deep: number]; open: [half: number, deep: number] }
export interface Tourney { lists: Lists | null; tents: Tent[]; items: Item[]; ways: Trod[]; /** A round fence for fights on foot. */ ring: { at: Pt; r: number } | null }

const TAU = Math.PI * 2, clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), angle = (d: Pt) => Math.atan2(d[1], d[0])
const seedOf = (ring: Ring): [number, number] => { const c = centroid(ring); return [Math.round(c[0]), Math.round(c[1])] }
/** Most tents of a camp, however large it is: then they stand further apart. */
const TENTS = 420
/** Free ground between two rows of tents and the lane before them, metres. */
const ROW = 15.5, BESIDE = 5.4

/** Points along a closed line, one every few metres. */
class Rim {
  readonly long: number
  private readonly ring: Ring
  private readonly upto: number[] = [0]
  constructor(ring: Ring) { this.ring = ring; ring.forEach((p, i) => this.upto.push(this.upto[i]! + dist(p, ring[(i + 1) % ring.length]!))); this.long = this.upto.at(-1)! }
  at(s: number): Pt {
    const t = ((s % this.long) + this.long) % this.long, i = Math.max(0, this.upto.findIndex(u => u > t) - 1), a = this.ring[i]!, b = this.ring[(i + 1) % this.ring.length]!, l = this.upto[i + 1]! - this.upto[i]!
    return add(a, scale(sub(b, a), l ? (t - this.upto[i]!) / l : 0))
  }
  near(p: Pt): number {
    let best = Infinity, s = 0
    this.ring.forEach((a, i) => { const b = this.ring[(i + 1) % this.ring.length]!, d = segmentDistance(p, a, b); if (d < best) { best = d; const l = dist(a, b) || 1; s = this.upto[i]! + clamp(dot(sub(p, a), sub(b, a)) / l, 0, l) } })
    return s
  }
  /** How far the line leaves a straight one about that place: 0 in the middle of a side. */
  bend(s: number, reach: number): number { const p = this.at(s - reach), q = this.at(s + reach); return Math.max(...[-0.65, 0, 0.65].map(k => segmentDistance(this.at(s + k * reach), p, q))) }
  /** Corners of the line between two places of it, both ends included. */
  between(from: number, to: number): Pt[] { return [this.at(from), ...[...this.upto.slice(0, -1), ...this.upto.slice(0, -1).map(u => u + this.long)].flatMap((u, i) => (u > from + 0.3 && u < to - 0.3 ? [this.ring[i % this.ring.length]!] : [])), this.at(to)] }
}

/** Places on an outline that are fit for a gate, each with the price of a corner nearby in metres. */
export function gateSpots(ring: Ring, step: number): { at: Pt; price: number }[] { const rim = new Rim(ring), n = Math.max(3, Math.round(rim.long / step)); return Array.from({ length: n }, (_, i) => ({ at: rim.at((i * rim.long) / n), price: rim.bend((i * rim.long) / n, 16) * 12 })) }

/** The middle of the longest side, for an outline that no road comes to. */
function side(ring: Ring): Pt { let best = 0, at = ring[0]!; ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]!, l = dist(a, b); if (l > best) { best = l; at = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] } }); return at }

const camps = new WeakMap<Ring, Camp>(), fields = new WeakMap<Ring, Tourney>()

/** An army camp inside a counter-clockwise outline. `shut` is what stands or lies there already. */
export function campOf(ring: Ring, wanted: Pt | undefined, shut: readonly Ring[] = []): Camp {
  const known = camps.get(ring)
  if (known) return known
  const rim = new Rim(ring), c = centroid(ring), r = new Rng(301, ...seedOf(ring)), b = bounds([ring]), area = Math.abs(ring.reduce((s, p, i) => { const q = ring[(i + 1) % ring.length]!; return s + p[0] * q[1] - q[0] * p[1] }, 0) / 2)
  // The gate needs a straight piece of the palisade: the best one near the road.
  const half = 3.4, from = rim.near(wanted ?? side(ring)), sag = (s: number) => rim.bend(s, 13)
  let s0 = from, worst = Infinity
  for (let k = -12; k <= 12; k++) { const w = Math.abs(k) * 0.1 + sag(from + k * 3) * 4; if (w < worst - 1e-6) { worst = w; s0 = from + k * 3 } }
  const g0 = rim.at(s0 - half), g1 = rim.at(s0 + half), at: Pt = [(g0[0] + g1[0]) / 2, (g0[1] + g1[1]) / 2], along = unit(sub(g1, g0)), out: Pt = [along[1], -along[0]], d = scale(out, -1), n: Pt = [-d[1], d[0]]
  const p = (u: number, v: number): Pt => add(at, add(scale(d, u), scale(n, v))), uv = (q: Pt): [number, number] => [dot(sub(q, at), d), dot(sub(q, at), n)]
  const free = (q: Pt, room: number) => pointInRing(q, ring) && lineDistance(q, ring, true) > room && !shut.some(o => pointInRing(q, o) || lineDistance(q, o, true) < room)
  const walled = area > 1500, mid = pointInRing(c, ring) ? c : p(12, 0), [cu, cv] = uv(mid), deep = lineDistance(mid, ring, true), room = clamp(deep * 0.31, 8.5, 19), chief = area > 2600 && deep > 14 && free(mid, room * 0.8) ? { at: mid, turn: angle(cu > 1 ? sub(at, mid) : out), r: clamp(room * 0.33, 3, 5.2), room } : null
  const reach = (u: number, s: number) => { let v = 0; while (free(p(u, v + s * 2), 5) && Math.abs(v) < 900) v += s * 2; return v }
  // Straight in from the gate, and across at the commander's place.
  let far = 0
  while (free(p(far + 2, 0), far < 6 ? -1 : 5) && far < 900) far += 2
  const ways: Trod[] = [{ pts: [p(-9, 0), p(Math.max(far, 4), 0)], width: 5.5 }], cross: Trod | null = chief && cu > 12 ? { pts: [p(cu, reach(cu, -1)), p(cu, reach(cu, 1))], width: 4.5 } : null
  if (cross) { if (Math.abs(cv) > 3) cross.pts = [p(cu, Math.min(0, cv, reach(cu, -1))), p(cu, Math.max(0, cv, reach(cu, 1)))]; ways.push(cross) }
  const box = [[b.minX, b.minY], [b.maxX, b.minY], [b.maxX, b.maxY], [b.minX, b.maxY]].map(q => uv(q as unknown as Pt)), u1 = Math.max(...box.map(q => q[0])), v0 = Math.min(...box.map(q => q[1])), v1 = Math.max(...box.map(q => q[1]))
  type Slot = { u: number; v: number; face: number; row: number }
  const slots = (k: number): Slot[] => {
    const list: Slot[] = []
    for (let row = 0, u = 9; u < u1; u += ROW * k, row++) for (const [off, face] of [[0, -1], [5.6, 1]] as const) for (let i = Math.ceil((v0 - 3) / (BESIDE * k)); i * BESIDE * k < v1; i++) {
      const v = (i + 0.5) * BESIDE * k, q = p(u + off, v)
      if (Math.abs(v) < 5.6 || (cross && Math.abs(u + off - cu) < 5) || (chief && dist(q, chief.at) < chief.room + 2.5) || !free(q, walled ? 6.2 : 3)) continue
      list.push({ u: u + off, v, face, row })
    }
    return list
  }
  let list = slots(1)
  if (list.length > TENTS) list = slots(Math.sqrt(list.length / TENTS))
  const tents: Tent[] = [], items: Item[] = [], put = (kind: UsualKind, u: number, v: number, turn: number) => { const q = p(u, v); if (free(q, 2.6)) items.push({ kind, at: q, turn }) }, a = angle(d), last = Math.max(0, ...list.map(o => o.row)), big = list.length > 90, park = v1 > -v0 ? 1 : -1
  // The officers have the places nearest to the commander.
  const ranks = chief ? list.map(o => dist(p(o.u, o.v), chief.at)).sort((x, y) => x - y)[Math.min(26, Math.round(list.length * 0.13))] ?? 0 : 0
  for (const o of list) {
    const q = p(o.u, o.v), turn = a + (o.face < 0 ? Math.PI : 0), luck = r.next(), tone = r.int(0, 999)
    // Wagons stand by the gate on one side of the way, horses at the far end.
    if (big && o.row === 0 && o.v * park > 0) { if (o.face < 0) { if (Math.round(Math.abs(o.v) / BESIDE) % 2) items.push({ kind: luck < 0.75 ? 'wagon' : 'cart', at: q, turn: a + r.range(-0.08, 0.08) }) } else if (luck < 0.6) items.push({ kind: r.pick(['barrels', 'crates', 'sacks', 'bales', 'woodpile'] as const), at: q, turn: a + r.range(-0.3, 0.3) }); continue }
    if (big && last > 2 && o.row === last) { items.push({ kind: o.face < 0 ? 'hitch' : luck < 0.4 ? 'trough' : luck < 0.7 ? 'haystack' : 'dung', at: q, turn }); continue }
    if (luck < 0.05) { items.push({ kind: r.pick(['woodpile', 'barrels', 'weapons'] as const), at: q, turn }); continue }
    const officer = !!chief && dist(q, chief.at) < ranks
    tents.push({ at: q, turn: turn + r.range(-0.05, 0.05), kind: officer || luck > 0.94 ? 'bell' : 'ridge', r: officer ? 2.35 : 2.1, tone })
  }
  // Fires in the lanes between the rows, racks at the corners of the main way.
  const rows = new Map<number, Slot[]>()
  for (const o of list) if (o.face > 0) rows.set(o.row, [...(rows.get(o.row) ?? []), o])
  for (const row of rows.values()) row.forEach((o, i) => { if (i % 5 === 2) put('campfire', o.u + 4.9, o.v, a); else if (i % 9 === 4) put('weapons', o.u + 4.6, o.v, a + Math.PI) })
  if (chief) { for (const s of [-1, 1]) { put('weapons', cu - chief.r - 3.4, cv + s * (chief.r + 1.4), a + Math.PI); put('brazier', cu - chief.r - 2.2, cv + s * 1.9, a + Math.PI) } if (chief.room > 13) for (const i of [-1, 0, 1]) put('target', cu + chief.room - 1.4, cv + i * 2.6, a + Math.PI) }
  if (walled) for (const s of [-1, 1]) { put('brazier', 6.6, s * 4.4, a + Math.PI); const q = p(-4.5, s * 6.6); if (!shut.some(o => pointInRing(q, o))) items.push({ kind: 'barricade', at: q, turn: angle(out) + s * 0.25 }) }
  const towers: Pitch[] = []
  if (walled) {
    for (const s of [-1, 1]) towers.push({ at: p(2.1, s * (half + 2.2)), turn: angle(out) })
    // More of them at the corners of the palisade, no nearer than fifty metres to each other.
    const inn = (s: number): Pt => { const t = unit(sub(rim.at(s + 5), rim.at(s - 5))); return add(rim.at(s), scale([-t[1], t[0]], 2.4)) }, bends = Array.from({ length: Math.floor(rim.long / 6) }, (_, i) => ({ s: i * 6, k: sag(i * 6) })).sort((x, y) => y.k - x.k)
    for (const { s } of bends) { const q = inn(s); if (towers.length < 8 && towers.every(t => dist(t.at, q) > 50) && !shut.some(o => pointInRing(q, o))) towers.push({ at: q, turn: angle(sub(rim.at(s), q)) }) }
  }
  const clear = tents.filter(t => !towers.some(o => dist(o.at, t.at) < 4.6)), camp: Camp = { wall: walled ? rim.between(s0 + half, s0 - half + rim.long) : null, gate: { at, out, half }, towers, ways, chief, tents: clear, items: items.filter(t => !towers.some(o => dist(o.at, t.at) < 3)) }
  camps.set(ring, camp)
  return camp
}

/** A tournament ground inside an outline: the lists where they fit best near the gate, tents of the knights around them, and open grass. */
export function tourneyOf(ring: Ring, wanted: Pt | undefined, shut: readonly Ring[] = []): Tourney {
  const known = fields.get(ring)
  if (known) return known
  const c = centroid(ring), gate = wanted ?? side(ring), b = bounds([ring]), r = new Rng(302, ...seedOf(ring))
  const free = (q: Pt, room: number) => pointInRing(q, ring) && lineDistance(q, ring, true) > room && !shut.some(o => pointInRing(q, o) || lineDistance(q, o, true) < room)
  let long = 0, d: Pt = [1, 0]
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]!, l = dist(p, q); if (l > long) { long = l; d = unit(sub(q, p)) } })
  const wish = dist(gate, c) < 95 || !pointInRing(c, ring) ? c : add(gate, scale(unit(sub(c, gate)), 95)), step = Math.max(5, Math.max(b.maxX - b.minX, b.maxY - b.minY) / 22), spots: Pt[] = [wish]
  for (let x = b.minX + step / 2; x < b.maxX; x += step) for (let y = b.minY + step / 2; y < b.maxY; y += step) if (pointInRing([x, y], ring)) spots.push([x, y])
  spots.sort((p, q) => dist(p, wish) - dist(q, wish))
  const at0 = angle(d), dirs = [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4].map((t): Pt => [Math.cos(at0 + t), Math.sin(at0 + t)])
  let lists: Lists | null = null
  search: for (const k of [1, 0.85, 0.7, 0.56, 0.44]) for (const at of spots) for (const dir of dirs) {
    const L: Lists = { at, dir, long: 44 * k, wide: 9.5 * (0.5 + k / 2), covered: [15 + 15 * k, 4 + 4 * k], open: [12 + 16 * k, 2.6 + 2.4 * k] }, hu = L.long + 5, h0 = -(L.wide + L.open[1] + 5), h1 = L.wide + L.covered[1] + 5, n: Pt = [-dir[1], dir[0]]
    const put = (u: number, v: number): Pt => add(at, add(scale(dir, u), scale(n, v)))
    if (![-1, -0.5, 0, 0.5, 1].every(t => free(put(t * hu, h0), 1) && free(put(t * hu, h1), 1)) || !free(put(-hu, 0), 1) || !free(put(hu, 0), 1)) continue
    lists = L
    break search
  }
  const tents: Tent[] = [], items: Item[] = [], ways: Trod[] = []
  let melee: Tourney['ring'] = null
  if (!lists) {
    // Room for no more than some practice.
    const turn = at0 + Math.PI / 2, n: Pt = [-d[1], d[0]]
    for (const i of [-1, 0, 1]) { const q = add(c, scale(d, i * 3.2)); if (free(q, 1.5)) items.push({ kind: 'target', at: add(q, scale(n, -4)), turn }) }
    if (free(add(c, scale(n, 6)), 4)) tents.push({ at: add(c, scale(n, 6)), turn: turn + Math.PI, kind: 'bell', r: 2.6, tone: r.int(0, 999) })
  } else {
    const L = lists, n: Pt = [-L.dir[1], L.dir[0]], p = (u: number, v: number): Pt => add(L.at, add(scale(L.dir, u), scale(n, v))), a = angle(L.dir), right = -(L.wide + L.open[1]), left = L.wide + L.covered[1]
    // The melee ring and the archers are on the side of the open stand, the knights' tents at both ends and behind the lords.
    const rm = Math.min(11, L.wide * 1.1), spot = p(L.long * 0.5, right - rm - 9)
    if (free(spot, rm + 2)) melee = { at: spot, r: rm }
    const butts: Item[] = [0, 1, 2, 3, 4].map(i => ({ kind: 'target', at: p(-L.long * 0.2 - i * 4, right - 34), turn: a + Math.PI / 2 }))
    if (butts.every(o => free(o.at, 3))) items.push(...butts, { kind: 'weapons', at: p(-L.long * 0.2 - 8, right - 9), turn: a - Math.PI / 2 })
    const places: { q: Pt; turn: number }[] = []
    for (let j = 0; j < 3; j++) for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) places.push({ q: p(s * (L.long + 13 + j * 11), i * 10.5 + (j % 2) * 5), turn: s > 0 ? a + Math.PI : a })
    for (let j = 0; j < 3; j++) for (let i = -4; i <= 4; i++) places.push({ q: p(i * 10.8 + (j % 2) * 5.4, left + 14 + j * 11), turn: a - Math.PI / 2 })
    for (const { q, turn } of places) {
      const bell = r.chance(0.82), size = bell ? r.range(2.5, 3.6) : 2.1, at: Pt = [q[0] + r.range(-0.8, 0.8), q[1] + r.range(-0.8, 0.8)], tone = r.int(0, 999), luck = r.next()
      if (luck < 0.1 || !free(at, size + 2)) continue
      tents.push({ at, turn: turn + r.range(-0.15, 0.15), kind: bell ? 'bell' : 'ridge', r: size, tone })
      const f: Pt = [Math.cos(turn), Math.sin(turn)], w: Pt = [-f[1], f[0]], by = add(at, add(scale(f, size + 1.4), scale(w, size * 0.8)))
      if (luck > 0.55 && free(by, 1)) items.push({ kind: luck > 0.9 ? 'campfire' : luck > 0.8 ? 'hitch' : luck > 0.7 ? 'barrels' : 'weapons', at: by, turn })
    }
    for (const s of [-1, 1]) { const q = p(s * (L.covered[0] + 5), left - 1); if (free(q, 2)) items.push({ kind: 'kegs', at: q, turn: a - Math.PI / 2 }, { kind: 'table', at: p(s * (L.covered[0] + 5), left - 5), turn: a }) }
    const near = [p(-L.long - 4, 0), p(L.long + 4, 0)].sort((x, y) => dist(x, gate) - dist(y, gate)), sideways = Math.abs(dot(unit(sub(gate, L.at)), L.dir)) < 0.8 ? [p((dot(sub(gate, L.at), L.dir) > 0 ? 1 : -1) * (L.long + 5), Math.sign(dot(sub(gate, L.at), n)) * (dot(sub(gate, L.at), n) > 0 ? left + 6 : -right + 6))] : []
    ways.push({ pts: [gate, ...sideways, near[0]!], width: 4.5 }, { pts: [p(-L.long - 5, right - 4), p(L.long + 5, right - 4), p(L.long + 5, left + 5), p(-L.long - 5, left + 5), p(-L.long - 5, right - 4)], width: 3.2 })
    // Nothing stands in the way in.
    const way = ways[0]!.pts, off = (q: Pt, more: number) => lineDistance(q, way) > more
    const out: Tourney = { lists, tents: tents.filter(t => off(t.at, t.r + 2.6)), items: items.filter(t => off(t.at, 3.4)), ways, ring: melee && off(melee.at, melee.r + 2.5) ? melee : null }
    fields.set(ring, out)
    return out
  }
  const out: Tourney = { lists, tents, items, ways, ring: melee }
  fields.set(ring, out)
  return out
}

/** The box of the lists with both stands and so many metres around it. */
export function listsBox(L: Lists, more: number): Ring {
  const n: Pt = [-L.dir[1], L.dir[0]], p = (u: number, v: number): Pt => add(L.at, add(scale(L.dir, u), scale(n, v))), hu = L.long + more, h0 = -(L.wide + L.open[1] + more), h1 = L.wide + L.covered[1] + more
  return [p(-hu, h0), p(hu, h0), p(hu, h1), p(-hu, h1)]
}

/** Whether a tree may stand there: not among the tents, by the lists or on the way to them. */
export function clearOf(t: Tourney): (p: Pt, r: number) => boolean {
  const box = t.lists && listsBox(t.lists, 0)
  return (p, r) => !(box && (pointInRing(p, box) || lineDistance(p, box, true) < 6 + r)) && !t.tents.some(o => dist(o.at, p) < o.r + 2 + r) && !t.items.some(o => dist(o.at, p) < 2 + r) && !(t.ring && dist(t.ring.at, p) < t.ring.r + 3 + r) && !t.ways.some(w => lineDistance(p, w.pts) < w.width / 2 + r)
}
/** Points of a round fence. */
export const roundOf = (at: Pt, r: number, n: number): Pt[] => Array.from({ length: n }, (_, i): Pt => [at[0] + Math.cos((i / n) * TAU) * r, at[1] + Math.sin((i / n) * TAU) * r])

/** What already stands or lies in the greens of a city. */
const shutIn = (city: City): Ring[] => [...(city.given?.ponds ?? []), ...(city.given?.stands ?? []), ...groundsOf(city.given)]
/** The camp on one of the greens of a city, if it is one. */
export const campIn = (city: City, i: number): Camp | null => { const o = city.given?.greens?.[i]; return o?.kind === 'camp' ? campOf(city.greens[i]!, o.gate, shutIn(city)) : null }
export const tourneyIn = (city: City, i: number): Tourney | null => { const o = city.given?.greens?.[i]; return o?.kind === 'tourney' ? tourneyOf(city.greens[i]!, o.gate, shutIn(city)) : null }
