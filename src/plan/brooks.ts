import { tr } from '../core/lang.ts'
import { add, bounds, dist, lerp, lineDistance, nearestOf, scale, sub, unit, type Pt, type Ring } from '../core/geom.ts'
import { noise2 } from '../core/random.ts'
import type { Backwater, Oxbow, Ravine } from './brief.ts'
import { contours, type Grid } from './field.ts'
import { band, crossings, lengthOf, simplify, soften, through, walkLine, type Shape } from './poly.ts'
import type { River, Site } from './site.ts'

const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const round1 = (v: number) => Math.round(v * 10) / 10

/** An old bend that the river has left: a sickle of still water. `turn` tells where its open side looks, degrees from east to north. */
export function oxbowRing({ at, radius, width, turn = 0 }: Oxbow): Ring {
  const mid = Math.max(width * 0.6, radius - width / 2), a0 = (turn * Math.PI) / 180, OPEN = 0.95, n = 18, outer: Pt[] = [], inner: Pt[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = a0 + OPEN + t * (Math.PI * 2 - 2 * OPEN), wide = (width / 2) * (0.22 + 0.78 * Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** 0.55), d: Pt = [Math.cos(a), Math.sin(a)]
    outer.push(add(at, scale(d, mid + wide))); inner.push(add(at, scale(d, mid - wide)))
  }
  return [...outer, ...inner.reverse()].map(([x, y]): Pt => [round1(x), round1(y)])
}

/** The bend looks towards the river it has come from. */
export const lookAt = (at: Pt, rivers: readonly River[]): number => { const near = nearestRiver(at, rivers); return near ? Math.round((Math.atan2(near.at[1] - at[1], near.at[0] - at[0]) * 180) / Math.PI + 360) % 360 : 0 }

function nearestRiver(p: Pt, rivers: readonly River[]): { river: River; at: Pt; gap: number; along: Pt } | null {
  let best: { river: River; at: Pt; gap: number; along: Pt } | null = null
  for (const river of rivers) {
    const pts = walkLine(river.line, 4)
    pts.forEach((q, i) => { const gap = dist(p, q) - river.width / 2; if (!best || gap < best.gap) best = { river, at: q, gap, along: unit(sub(pts[Math.min(pts.length - 1, i + 3)]!, pts[Math.max(0, i - 3)]!)) } })
  }
  return best
}

/** A quiet arm of a river: its throat and the wide end behind it, both without a current. Null where no river is near, with the reason. */
export function backwaterOf({ at, radius }: Backwater, rivers: readonly River[]): River[] | string {
  const near = nearestRiver(at, rivers)
  if (!near) return tr('there is no river nearby.')
  if (near.gap > 3.5 * radius + 30) return tr('the river is too far away.')
  if (near.gap < -near.river.width / 2 + 1) return tr('it lies in the river itself, its place is beside it.')
  // The pool lies along the bank, as wide as it is deep into the land.
  const { along } = near, pool: River = { width: 2 * radius * 0.82, line: [-0.55, 0, 0.55].map(k => add(at, scale(along, k * radius))), still: true }
  // The throat leans down the stream.
  const mouth = add(near.at, scale(along, Math.min(0.6 * radius, 20))), throat: River = { width: Math.max(7, Math.min(0.75 * radius, 40)), line: soften([near.at, lerp(mouth, at, 0.45), at], 1), still: true }
  return near.gap < 0.35 * radius ? [pool] : [throat, pool]
}

/** A ravine that has found its place: its course, half of its width at every place, and the way it was asked for. */
export interface Gully { line: Pt[]; width: number; depth: number; /** Of its stream, 0 when it is dry. */ water: number; /** Number in the brief, -1 for the banks of a river. */ wish: number; /** Dry ends run out into the field. */ heads: readonly [boolean, boolean] }

export const BROOK = 4.5
/** Metres of a steep bank beside a river for every metre of its height. */
const LEAN = 1.35
export const banksOf = (r: River, wish = -1): Gully => ({ line: r.line, width: r.width + 2 * Math.max(9, LEAN * r.banks!), depth: r.banks!, water: r.width, wish, heads: [false, false] })

/** A ravine of the brief. An end near a river or the sea opens into it. */
export function gullyOf(o: Ravine, wish: number, rivers: readonly River[], open: (p: Pt) => number, half: number): Gully {
  const line = through(o.line), away = (p: Pt) => Math.max(Math.abs(p[0]), Math.abs(p[1])) > half * 0.97
  const end = (p: Pt, before: Pt): { more: Pt[]; head: boolean } => {
    if (away(p)) return { more: [], head: false }
    const near = nearestRiver(p, rivers), d = unit(sub(p, before))
    if (near && near.gap < 1.2 * o.width + 20) return { more: near.gap > -near.river.width / 2 + 1 ? [near.at] : [], head: false }
    for (let t = 0; t < 1.2 * o.width + 20; t += 5) if (open(add(p, scale(d, t))) < -8) return { more: [add(p, scale(d, t))], head: false }
    return { more: [], head: true }
  }
  const a = end(line[0]!, line[1]!), b = end(line.at(-1)!, line.at(-2)!)
  return { line: [...a.more, ...line, ...b.more], width: o.width, depth: o.depth, water: o.brook ? BROOK : 0, wish, heads: [a.head, b.head] }
}
/** The stream on the floor of a ravine. It rises a little below the head. */
export function brookOf(g: Gully): River {
  const pts = walkLine(g.line, 6), skip = Math.min(Math.round(pts.length * 0.12), 8)
  // It winds a little between the sides.
  const line = pts.slice(g.heads[0] ? skip : 0, pts.length - (g.heads[1] ? skip : 0)).map((p, i, all): Pt => {
    const q = all[Math.min(all.length - 1, i + 1)]!, o = all[Math.max(0, i - 1)]!, d = unit(sub(q, o)), w = Math.min(g.width * 0.07, 6) * Math.sin(i * 0.55) * smooth(0, 4, Math.min(i, all.length - 1 - i))
    return [p[0] - d[1] * w, p[1] + d[0] * w]
  })
  return { line: simplify(line, 0.3), width: g.water, brook: true }
}

/** Ground at the foot of the sides, above the water. */
const FLOOR = 0.5
/** How much of the full width and depth a ravine has at a place along it. */
const swellOf = (g: Gully, s: number, whole: number): number => { const run = Math.min(whole * 0.5, Math.max(40, 2.2 * g.width)); return Math.min(g.heads[0] ? 0.12 + 0.88 * smooth(0, run, s) : 1, g.heads[1] ? 0.12 + 0.88 * smooth(0, run, whole - s) : 1) }

/**
 * Cuts ravines into the land. Where it lies too low for the depth that was asked for, the ground beside the ravine rises gently first.
 * Returns the new heights and the shape of all sides and floors, where nobody builds. `gap` tells the metres from a point to water other than that of the ravine.
 */
export function cutRavines(grid: Grid, height: Float32Array, list: readonly Gully[], gap: (g: Gully) => ArrayLike<number>, seed: number): { height: Float32Array; shape: Shape; floors: Float32Array } {
  const out = height.slice(), field = new Float32Array(grid.size).fill(1e4)
  list.forEach((g, n) => {
    const pts = walkLine(g.line, Math.max(3, Math.min(10, g.width * 0.15))), whole = lengthOf(pts), step = whole / Math.max(1, pts.length - 1), river = g.wish < 0, skirt = river ? Math.max(260, 14 * g.depth) : Math.max(90, 9 * g.depth), others = gap(g), reach = g.width / 2 + skirt
    const far = nearestOf([{ line: g.line, width: 0 }]), last = pts.length - 1
    const b = bounds([pts]), from = (v: number) => Math.max(0, Math.ceil((v - reach - grid.x0) / grid.cell)), to = (v: number) => Math.min(grid.nx - 1, Math.floor((v + reach - grid.x0) / grid.cell))
    for (let j = from(b.minY); j <= to(b.maxY); j++) for (let i = from(b.minX); i <= to(b.maxX); i++) {
      const k = j * grid.nx + i, x = grid.x0 + i * grid.cell, y = grid.y0 + j * grid.cell, d0 = out[k]! < 0 ? Infinity : far(x, y)
      if (d0 > reach) continue
      let near = 0, best = Infinity
      if (g.heads[0] || g.heads[1]) for (let i = 0; i <= last; i++) { const q = pts[i]!, d = (q[0] - x) ** 2 + (q[1] - y) ** 2; if (d < best) { best = d; near = i } }
      const much = g.heads[0] || g.heads[1] ? swellOf(g, near * step, whole) : 1, half = (g.width / 2) * (0.45 + 0.55 * much)
      // Small gullies bite into the edge.
      const edge = half * (1 + 0.3 * (noise2(x / (0.55 * g.width + 14) + 60, y / (0.55 * g.width + 14) + 60, seed * 3 + n) - 0.5)), depth = g.depth * much, damp = smooth(4, Math.max(26, 2.4 * g.depth), others[k]!)
      const up = Math.max(0, FLOOR + depth - out[k]!) * damp * (1 - smooth(half * 1.05, half + skirt, d0)), z = out[k]! + up, foot = Math.max(g.water / 2 + 1.5, half * (g.water ? 0.2 : 0.16))
      const side = smooth(foot, Math.max(foot + 4, edge), d0), floor = g.water ? FLOOR : Math.max(FLOOR, z - depth)
      out[k] = Math.max(0.3, floor + (z - floor) * side)
      field[k] = Math.min(field[k]!, d0 - half - 2)
    }
  })
  return { height: out, shape: contours(grid, field.map(d => -d), 0).map(r => simplify(r, 1, true)).filter(r => r.length > 2), floors: field }
}

/** Where a road goes over a ravine it needs a bridge from edge to edge; a shallow one it crosses on its floor. */
export const SPANNED = 4
/** A bridge over a ravine, from edge to edge. */
export interface Span { line: readonly [Pt, Pt]; width: number }

/** Takes a road straight over a ravine at the first place where that can be done and has not been yet. */
function spanOver(g: Gully, line: readonly Pt[], done: readonly Span[], high: (p: Pt) => number, clear: (p: Pt) => boolean): { line: Pt[]; ends: readonly [Pt, Pt] } | null {
  const hits = crossings(line, g.line).filter(h => !done.some(o => lineDistance(h.at, o.line) < 3))
  if (!hits.length) return null
  const pts = walkLine(line, 3), run = walkLine(g.line, 4), whole = lengthOf(g.line), last = pts.length - 1, off = (p: Pt) => lineDistance(p, g.line), index = (l: readonly Pt[], p: Pt) => l.reduce((b, q, i) => (dist(q, p) < dist(l[b]!, p) ? i : b), 0)
  for (const { at } of hits) {
    // Near a dry head the ravine is shallow and narrow.
    const k = index(run, at), half = (g.width / 2) * (0.45 + 0.55 * swellOf(g, k * 4, whole)) + 4, mid = index(pts, at)
    /** The first point beyond the edge on each side, or -1. */
    const leave = (way: 1 | -1, room: number) => { for (let i = mid; i >= 0 && i <= last; i += way) if (off(pts[i]!) >= room) return i; return -1 }
    const a = leave(-1, half), b = leave(1, half)
    if (a < 0 || b < 0) continue
    const t = unit(sub(run[Math.min(run.length - 1, k + 3)]!, run[Math.max(0, k - 3)]!)), n = scale([-t[1], t[0]], (pts[a]![0] - at[0]) * -t[1] + (pts[a]![1] - at[1]) * t[0] > 0 ? 1 : -1), fits = ([p, q]: readonly [Pt, Pt]) => {
      const floor = Math.min(...walkLine([p, q], 4).map(o => Math.max(0, high(o))))
      return clear(p) && clear(q) && Math.min(high(p), high(q)) - floor >= SPANNED
    }
    // A road that comes aslant turns to the shortest way over.
    const far = [leave(-1, half + 14), leave(1, half + 14)], turned = [add(at, scale(n, half)), add(at, scale(n, -half))] as const, own = [pts[a]!, pts[b]!] as const
    if (dist(...own) > 2.3 * half && far[0]! >= 0 && far[1]! >= 0 && fits(turned) && [[pts[far[0]!]!, turned[0]], [turned[1], pts[far[1]!]!]].every(l => walkLine(l, 4).every(clear))) return { line: [...pts.slice(0, far[0]! + 1), ...turned, ...pts.slice(far[1]!)], ends: turned }
    if (dist(...own) < 3.4 * half + 10 && fits(own)) return { line: [...pts.slice(0, a + 1), ...pts.slice(b)], ends: own }
  }
  return null
}
/** Bridges for all roads that come to a ravine. The roads run straight on them. */
export function overRavines({ grid: g, height, sea, bank, gully, gullies }: Site, roads: readonly { line: Pt[]; width: number; put: (line: Pt[]) => void }[]): Span[] {
  const out: Span[] = []
  if (!gully) return out
  const high = (p: Pt) => g.read(height, p), clear = (p: Pt) => g.read(sea, p) > 6 && g.read(bank, p) > 2.5 && g.read(gully, p) > -1.5 && Math.max(Math.abs(p[0]), Math.abs(p[1])) < g.half
  for (const r of roads) {
    let line = r.line
    const mine: Span[] = []
    for (const o of gullies) for (let turn = 0; turn < 6; turn++) { const s = spanOver(o, line, mine, high, clear); if (!s) break; line = s.line; mine.push({ line: s.ends, width: r.width }) }
    if (!mine.length) continue
    const now = simplify(line, 0.15), old = r.line
    r.put(now); r.line = now; out.push(...mine)
    // Roads that came to the old line follow it.
    for (const o of roads) if (o !== r) for (const last of [false, true]) {
      const tip = last ? o.line.at(-1)! : o.line[0]!
      if (lineDistance(tip, old) > 1.5 || lineDistance(tip, now) < 0.5) continue
      const to = walkLine(now, 2).filter(p => !mine.some(s => lineDistance(p, s.line) < 2)).reduce((b, p) => (dist(p, tip) < dist(b, tip) ? p : b), now[0]!)
      o.line = last ? [...o.line, to] : [to, ...o.line]
      o.put(o.line)
    }
  }
  return out
}

/** Backwaters and oxbows that a winding river leaves by itself, in its own bends. */
export function leftBehind(river: River, R: number, seed: number, dry: (p: Pt, room: number) => boolean): { oxbows: Oxbow[]; backwaters: Backwater[] } {
  const pts = walkLine(river.line, 8), n = pts.length, bends: { at: Pt; out: Pt; k: number }[] = [], span = Math.max(3, Math.round((0.16 * R) / 8))
  for (let i = span; i < n - span; i++) {
    const a = pts[i - span]!, b = pts[i]!, c = pts[i + span]!, m = lerp(a, c, 0.5), l = dist(m, b)
    if (l > 0.12 * dist(a, c) && Math.hypot(...b) > 0.62 * R && Math.hypot(...b) < 1.75 * R) bends.push({ at: b, out: unit(sub(b, m)), k: l })
  }
  const oxbows: Oxbow[] = [], backwaters: Backwater[] = [], used: Pt[] = [], wide = Math.max(9, Math.min(30, river.width * 0.85))
  for (const { at, out } of bends.sort((a, b) => b.k - a.k)) {
    if (oxbows.length > 1 && backwaters.length) break
    if (used.some(q => dist(q, at) < 0.75 * R)) continue
    const old = oxbows.length <= backwaters.length || backwaters.length > 0, radius = Math.round(old ? Math.max(38, Math.min(120, 0.13 * R + 14)) : Math.max(18, Math.min(50, 0.05 * R + 10)))
    const to = add(at, scale(out, river.width / 2 + radius * (old ? 1.35 : 1.1) + (old ? 14 : 4))), spot: Pt = [Math.round(to[0]), Math.round(to[1])]
    if (!dry(spot, radius + 12)) continue
    used.push(at)
    if (old) oxbows.push({ at: spot, radius, width: Math.round(wide), turn: (lookAt(spot, [river]) + ((seed % 5) - 2) * 6 + 360) % 360 }); else backwaters.push({ at: spot, radius })
  }
  return { oxbows, backwaters }
}

/** The strip of a river, round at the ends of still water. */
export const bedOf = (o: River): Shape => band(o.line, o.width, !!o.still)
