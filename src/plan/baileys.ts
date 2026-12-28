import { add, bounds, dist, dot, lerp, lineDistance, pointInRing, scale, signedArea, sub, unit, type Pt, type Ring } from '../core/geom.ts'
import type { BaileyWish } from './brief.ts'
import type { Castle } from './castle.ts'
import { band, crossings, cut, grow, inShape, join, lengthOf, pieces, simplify, walkLine, type Shape } from './poly.ts'
import { nearestOn } from './spans.ts'

type Gate = Castle['gate']
/** A wall inside a castle. One that parts no yards may have no gate. */
export interface Bailey { line: readonly Pt[]; gate: Gate | null; /** Its gate is needed only if it opens a yard that no other gate does. */ spare?: true }
/** A yard with the gate one comes in by, seen from outside, and the gates that lead on. */
export interface Yard { ring: Ring; door: Gate; exits: Gate[] }

/** The end of a wall reaches the next one from this far. */
const REACH = 28
/** Room for a gate in a straight piece of wall. */
const GATE = 15
/** Between the gate of the castle and the end of a wall. */
const CLEAR = 14
/** From the middle of the yard of the lord to its walls, at least. */
const HALL = 16
/** From a gate to where the way may turn, outwards and inwards. */
export const BEFORE = 7, BEYOND = 9

/** The longest part of a line that lies inside. */
function clipped(line: readonly Pt[], body: Ring): Pt[] | null {
  const at = [0, ...crossings(line, body, true).map(h => h.a).sort((a, b) => a - b), line.length - 1], spot = (x: number): Pt => { const i = Math.min(line.length - 2, Math.floor(x)); return lerp(line[i]!, line[i + 1]!, x - i) }
  let best: Pt[] | null = null
  for (let i = 1; i < at.length; i++) {
    const [a, b] = [at[i - 1]!, at[i]!], part = [spot(a), ...line.filter((_, k) => k > a + 1e-6 && k < b - 1e-6), spot(b)]
    if (b - a > 1e-6 && pointInRing(spot((a + b) / 2), body) && lengthOf(part) > Math.max(10, best ? lengthOf(best) : 0)) best = part
  }
  return best
}

/** Pieces of a line between the places where it crosses other lines, not those where one only ends on the other. */
function split(line: readonly Pt[], others: readonly (readonly Pt[])[]): Pt[][] {
  const ends = (p: Pt, l: readonly Pt[]) => Math.min(dist(p, l[0]!), dist(p, l.at(-1)!)), hits = others.flatMap(o => crossings(line, o).filter(h => ends(h.at, line) > 1 && ends(h.at, o) > 1)).sort((a, b) => a.a - b.a), out: Pt[][] = [[line[0]!]]
  let i = 1
  for (const h of hits) {
    for (; i < h.a; i++) out.at(-1)!.push(line[i]!)
    if (dist(out.at(-1)![0]!, h.at) < 1) continue
    out.at(-1)!.push(h.at); out.push([h.at])
  }
  out.at(-1)!.push(...line.slice(i))
  return out.map(l => l.filter((p, k) => !k || dist(p, l[k - 1]!) > 0.05)).filter(l => l.length > 1)
}

/** The walls of the brief, joined to each other and to the outer wall where they come near, each with a place for its gate. */
export function layBaileys(body: Ring, door: Gate, wishes: readonly BaileyWish[], bars: readonly Ring[]): Bailey[] {
  const lines = wishes.map(w => { const l = clipped(w.line, body); return l && simplify(l, 0.8) }), rim = [...body, body[0]!]
  lines.forEach((l, i) => {
    if (!l) return
    for (const last of [false, true]) {
      const end = last ? l.at(-1)! : l[0]!, near = [rim, ...lines.filter((o, k): o is Pt[] => !!o && k !== i)].map(o => nearestOn(end, o)).sort((a, b) => dist(a, end) - dist(b, end))[0]!, gap = dist(near, end)
      if (gap > REACH || gap < 0.05) continue
      if (gap < 4) l[last ? l.length - 1 : 0] = near
      else if (last) l.push(near)
      else l.unshift(near)
    }
    // The gate of the castle stays free.
    for (const k of [0, l.length - 1]) if (dist(l[k]!, door.at) < CLEAR) l[k] = walkLine(rim, 1).filter(p => dist(p, door.at) >= CLEAR).reduce((a, p) => (dist(p, l[k]!) < dist(a, l[k]!) ? p : a))
  })
  const parts = lines.map((l, i) => (l ? split(l, lines.filter((o, k): o is Pt[] => !!o && k !== i)) : [])), all = parts.flat()
  return parts.flatMap((mine, i) => mine.map((line): Bailey => {
    const wish = wishes[i]!.gate, want = wish && mine.every(o => lineDistance(wish, o) >= lineDistance(wish, line)) ? wish : undefined, others = all.filter(o => o !== line)
    let gate: Gate | null = null, top = Infinity
    // A short piece between two crossings has no room for one.
    if (mine.length < 2 || lengthOf(line) > 10) line.slice(1).forEach((b, side) => {
      const a = line[side]!, l = dist(a, b), d = unit(sub(b, a)), room = Math.min(l / 2, GATE / 2)
      for (const t of [0.5, 0.35, 0.65, ...(want ? [dot(sub(want, a), d) / l] : [])]) {
        const p = add(a, scale(d, Math.max(room, Math.min(l - room, t * l)))), price = 60 * Math.max(0, GATE - l) + (others.some(o => lineDistance(p, o) < 10) || lineDistance(p, rim) < 10 ? 400 : 0) + (bars.some(r => pointInRing(p, r) || lineDistance(p, r, true) < 11) ? 600 : 0) + (want ? 5 * dist(p, want) : dist(p, line[line.length >> 1]!) - 0.5 * l)
        if (price < top) { top = price; gate = { at: p, out: [d[1], -d[0]], side } }
      }
    })
    return { line, gate, ...(mine.length > 1 && !want ? { spare: true as const } : {}) }
  }))
}

/** Yards between the walls, from the outer gate inwards. The one with `heart`, or else the farthest from the gate, comes last. Gates turn to the side one comes from, and those that part nothing go. */
export function yardsOf(body: Ring, gate: Gate, walls: Bailey[], heart: Pt | null): Yard[] {
  const long = (l: readonly Pt[]): Pt[] => [add(l[0]!, scale(unit(sub(l[0]!, l[1]!)), 0.4)), ...l.slice(1, -1), add(l.at(-1)!, scale(unit(sub(l.at(-1)!, l.at(-2)!)), 0.4))]
  const rings = pieces(cut([body], join([], ...walls.map(w => band(long(w.line), 0.3))))).map(p => p[0]!).filter(r => signedArea(r) > 60), holds = (p: Pt) => rings.findIndex(r => pointInRing(p, r))
  const first = Math.max(0, holds(add(gate.at, scale(gate.out, -3)))), seen = new Map<number, Yard & { far: number }>([[first, { ring: rings[first]!, door: gate, exits: [], far: 0 }]]), done = new Set<Bailey>()
  for (const now of seen.keys()) {
    const yard = seen.get(now)!
    for (const w of walls) {
      if (!w.gate || done.has(w)) continue
      const { at, out } = w.gate, sides = [holds(add(at, scale(out, 2))), holds(add(at, scale(out, -2)))], k = sides.indexOf(now)
      if (k < 0) continue
      done.add(w)
      const next = sides[1 - k]!
      if (next === now || next < 0 || (w.spare && seen.has(next))) { w.gate = null; continue }
      if (k) w.gate = { ...w.gate, out: scale(out, -1) }
      yard.exits.push(w.gate)
      if (!seen.has(next)) seen.set(next, { ring: rings[next]!, door: w.gate, exits: [], far: yard.far + dist(yard.door.at, w.gate.at) })
    }
  }
  // A yard that no gate leads to stays a yard, only without a way.
  const open = [...seen.values()], shut = rings.filter((_, k) => !seen.has(k)).map((ring): Yard => ({ ring, door: gate, exits: [] })), all: Yard[] = [...open, ...shut], roomy = open.filter(y => grow([y.ring], -HALL).length), wide = roomy.length ? roomy : open
  const lord = (heart && all.find(y => pointInRing(heart, y.ring))) || wide.reduce((a, y) => (y.far > a.far || (y.far === a.far && signedArea(y.ring) > signedArea(a.ring)) ? y : a))
  return [...all.filter(y => y !== lord), lord]
}

/** Ways from the gate to the keep and through every other gate. They go around buildings, and around gardens if that is not far. */
export function ways(yards: readonly Yard[], gate: Gate, goal: Pt, built: Shape, green: Shape): Pt[][] {
  const out: Pt[][] = [], lord = yards.at(-1)!, inward = (g: Gate, by: number): Pt => add(g.at, scale(g.out, by)), known: Pt[] = []
  // In a narrow yard the way turns sooner.
  const within = (g: Gate, by: number, ring: Ring) => [1, 0.7, 0.45, 0.25].map(k => inward(g, by * k)).find((p, i) => i === 3 || walkLine([inward(g, Math.sign(by) * 0.6), p], 1).every(q => pointInRing(q, ring)))!
  yards.forEach(y => {
    if (y !== lord && y.door === gate && !pointInRing(inward(gate, -3), y.ring)) return
    const from = within(y.door, -BEYOND, y.ring), goals = [...(y === lord ? [{ to: goal, end: goal }] : []), ...y.exits.map(g => ({ to: within(g, BEFORE, y.ring), end: g.at }))]
    goals.forEach(({ to, end }, i) => {
      const line = [...(i ? [] : [y.door.at]), ...track(y.ring, from, to, built, green, known), ...(end === to ? [] : [end])]
      // Two ways through one yard part only where they have to.
      const steps = walkLine(line, 2), k = i ? steps.findLastIndex(p => known.some(q => dist(p, q) < 2.2)) : -1, own = k > 0 ? steps.slice(k) : line
      if (lengthOf(own) < 3) return
      out.push(simplify(own, 0.4).filter((p, n, all) => !n || dist(p, all[n - 1]!) > 0.5))
      known.push(...walkLine(own, 2))
    })
  })
  return out
}

/** The cheapest line over a fine grid, then pulled straight. */
function track(yard: Ring, from: Pt, to: Pt, built: Shape, green: Shape, known: readonly Pt[]): Pt[] {
  const b = bounds([yard]), size = Math.max(2.5, Math.min(6, Math.sqrt((b.maxX - b.minX) * (b.maxY - b.minY)) / 90)), nx = Math.ceil((b.maxX - b.minX) / size) + 1, ny = Math.ceil((b.maxY - b.minY) / size) + 1
  const point = (k: number): Pt => [b.minX + (k % nx) * size, b.minY + Math.floor(k / nx) * size], cell = (p: Pt) => Math.max(0, Math.min(nx - 1, Math.round((p[0] - b.minX) / size))) + nx * Math.max(0, Math.min(ny - 1, Math.round((p[1] - b.minY) / size)))
  const dear = new Float32Array(nx * ny), price = (k: number): number => {
    if (dear[k]) return dear[k]
    const p = point(k), free = dist(p, from) < 8 || dist(p, to) < 8
    return (dear[k] = inShape(p, built) ? 60 : !pointInRing(p, yard) && Math.min(dist(p, from), dist(p, to)) > 3 ? 200 : !free && lineDistance(p, yard, true) < 7 ? 8 : known.some(q => dist(p, q) < size * 0.8) ? 0.5 : inShape(p, green) ? 3 : 1)
  }
  const best = new Float64Array(nx * ny).fill(Infinity), back = new Int32Array(nx * ny).fill(-1), start = cell(from), goal = cell(to), queue: number[][] = []
  // A queue with one bucket for every step of the price keeps this simple and quick.
  const put = (k: number, d: number) => { (queue[Math.floor(d / size)] ??= []).push(k) }
  best[start] = 0
  put(start, 0)
  for (let n = 0; n < queue.length; n++) for (let l = queue[n]; l?.length;) {
    const k = l.pop()!, x = k % nx, y = Math.floor(k / nx)
    if (Math.floor(best[k]! / size) < n) continue
    if (k === goal) { queue.length = 0; break }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      if (x + dx < 0 || y + dy < 0 || x + dx >= nx || y + dy >= ny) continue
      const o = k + dx + dy * nx, d = best[k]! + size * Math.hypot(dx, dy) * 0.5 * (price(k) + price(o))
      if (d < best[o]! - 1e-9) { best[o] = d; back[o] = k; put(o, d) }
    }
  }
  const path = [goal]
  while (back[path[0]!]! >= 0) path.unshift(back[path[0]!]!)
  const line = [from, ...path.slice(1, -1).map(point), to], sum = (l: readonly Pt[]) => { const s = walkLine(l, size * 0.5); return (lengthOf(l) / s.length) * s.reduce((n, p) => n + price(cell(p)), 0) }, run = [0], out: Pt[] = [from]
  line.slice(1).forEach((p, i) => run.push(run[i]! + sum([line[i]!, p])))
  for (let i = 0; i < line.length - 1;) {
    let j = i + 1
    for (let t = line.length - 1; t > i + 1; t--) if (sum([line[i]!, line[t]!]) <= run[t]! - run[i]! + 1) { j = t; break }
    out.push(line[j]!)
    i = j
  }
  return out
}
