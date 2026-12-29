import { tr } from '../core/lang.ts'
import { add, bounds, dist, lerp, lineDistance, nearestOf, scale, sub, unit, type Pt } from '../core/geom.ts'
import { noise2, Rng } from '../core/random.ts'
import { WINDING, type Backwater, type Ravine } from './brief.ts'
import { contours, type Grid } from './field.ts'
import { band, crossings, lengthOf, simplify, soften, through, walkLine, type Shape } from './poly.ts'
import type { River, Site } from './site.ts'

const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
export function nearestRiver(p: Pt, rivers: readonly River[]): { river: River; at: Pt; gap: number; along: Pt } | null {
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
export interface Gully { line: Pt[]; width: number; depth: number; /** Of its stream, 0 when it is dry. */ water: number; /** Number in the brief, -1 for the banks of a river. */ wish: number; /** Dry ends run out into the field. */ heads: readonly [boolean, boolean]; /** Where the steeper of its two sides looks, all along. */ face: Pt }

export const BROOK = 4.5
/** Metres of a steep bank beside a river for every metre of its height. */
const LEAN = 1.35
export const banksOf = (r: River, face: Pt): Gully => ({ line: r.line, width: r.width + 2 * Math.max(9, LEAN * r.banks!), depth: r.banks!, water: r.width, wish: -1, heads: [false, false], face })

/** Bends of a ravine between the points it was drawn by: about one for every four widths, each of another size. */
function winding(line: readonly Pt[], width: number, much: number): Pt[] {
  const step = Math.max(3, width * 0.12), pts = walkLine(line, step), last = pts.length - 1, every = 3.9 * width
  if (last < 6 || !much) return [...line]
  return simplify(pts.map((p, i): Pt => {
    const a = pts[Math.max(0, i - 2)]!, b = pts[Math.min(last, i + 2)]!, t = unit(sub(b, a)), s = i * step, luck = (k: number) => noise2(p[0] / (1.6 * every) + k, p[1] / (1.6 * every) + k, 41) * 2 - 1
    const off = much * width * (0.85 + 0.55 * luck(9)) * Math.sin((s / every) * Math.PI * 2 + 2.2 * luck(23)) * smooth(0, 1.4 * width, Math.min(i, last - i) * step)
    return [p[0] - t[1] * off, p[1] + t[0] * off]
  }), 0.4)
}
/** A ravine of the brief. An end near a river or the sea opens into it. */
export function gullyOf(o: Ravine, wish: number, rivers: readonly River[], open: (p: Pt) => number, half: number, face: Pt): Gully {
  const line = through(o.line), away = (p: Pt) => Math.max(Math.abs(p[0]), Math.abs(p[1])) > half * 0.97
  const end = (p: Pt, before: Pt): { more: Pt[]; head: boolean } => {
    if (away(p)) return { more: [], head: false }
    const near = nearestRiver(p, rivers), d = unit(sub(p, before))
    if (near && near.gap < 1.2 * o.width + 20) return { more: near.gap > -near.river.width / 2 + 1 ? [near.at] : [], head: false }
    for (let t = 0; t < 1.2 * o.width + 20; t += 5) if (open(add(p, scale(d, t))) < -8) return { more: [add(p, scale(d, t))], head: false }
    return { more: [], head: true }
  }
  const a = end(line[0]!, line[1]!), b = end(line.at(-1)!, line.at(-2)!)
  return { line: winding([...a.more, ...line, ...b.more], o.width, o.wind ?? WINDING), width: o.width, depth: o.depth, water: o.brook ? BROOK : 0, wish, heads: [a.head, b.head], face }
}
/** Short side gullies that rain has cut into the sides of a long ravine. They point up the slope, away from its mouth. */
export function sideGullies(g: Gully, seed: number, least: number): Gully[] {
  const pts = walkLine(g.line, 4), whole = lengthOf(g.line), width = Math.max(least, 0.5 * g.width), out: Gully[] = [], r = new Rng(seed, 61, g.wish), up = g.heads[0] && !g.heads[1] ? -1 : 1
  if (width > 0.72 * g.width || (!g.heads[0] && !g.heads[1])) return out
  const n = Math.min(3, Math.floor(whole / (4.2 * g.width)))
  for (let i = 0; i < n; i++) {
    const k = Math.round(((0.2 + (0.62 * (i + r.range(0.2, 0.8))) / n) * whole) / 4), side = (i + r.int(0, 1)) % 2 ? 1 : -1, a = r.range(0.75, 1.2) * side, long = r.range(1.15, 1.75) * g.width, p = pts[k], q = pts[k + 3], o = pts[k - 3]
    if (!p || !q || !o) continue
    const t = scale(unit(sub(q, o)), up), d: Pt = [t[0] * Math.cos(a) - t[1] * Math.sin(a), t[0] * Math.sin(a) + t[1] * Math.cos(a)], n2: Pt = [-d[1] * side, d[0] * side], line = [0, 0.4, 0.75, 1].map((s): Pt => add(p, add(scale(d, s * long), scale(n2, -0.16 * long * s * s))))
    // It stays a gully of its own and does not run back into the ravine.
    if (line.slice(2).some(e => lineDistance(e, g.line) < 0.6 * g.width)) continue
    out.push({ line: winding(line, width, 0.2), width, depth: g.depth * 0.8, water: 0, wish: g.wish, heads: [false, true], face: g.face })
  }
  return out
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

/** Shares of the half width that a side can gain or lose: one bank is steep, the other gentle. */
const UNEVEN = 0.56
/** What a ravine is like at a point: metres to its course, metres from there to the edge on this side, and how much of its full size it has here. */
interface Section { off: number; half: number; much: number }
/** Cross-sections of a ravine. In a bend the water eats the outer side, which stands steep, and leaves the inner one gentle; besides, one side is steeper all along. */
export function sectionsOf(g: Gully): (x: number, y: number) => Section {
  const step = Math.max(3, Math.min(10, g.width * 0.15)), pts = walkLine(g.line, step), last = pts.length - 1, whole = lengthOf(pts), dry = Math.max(1, g.water / 2), span = Math.max(2, Math.round((0.7 * g.width) / step)), bare = pts.map((p, i): number => {
    const a = pts[Math.max(0, i - span)]!, b = pts[Math.min(last, i + span)]!, u = sub(p, a), v = sub(b, p), l = Math.hypot(...u) * Math.hypot(...v)
    const bend = l < 1 ? 0 : Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]), t = unit(sub(b, a))
    // More than 0 makes the left side gentle.
    return Math.max(-1, Math.min(1, 1.25 * bend + 0.42 * (-t[1] * g.face[0] + t[0] * g.face[1])))
  }), skew = bare.map((_, i) => { const l = bare.slice(Math.max(0, i - span), i + span + 1); return l.reduce((a, b) => a + b, 0) / l.length })
  return (x, y) => {
    let near = 0, best = Infinity
    for (let i = 0; i <= last; i++) { const q = pts[i]!, d = (q[0] - x) ** 2 + (q[1] - y) ** 2; if (d < best) { best = d; near = i } }
    const a = pts[Math.max(0, near - 1)]!, b = pts[Math.min(last, near + 1)]!, q = pts[near]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, across = ((b[0] - a[0]) * (y - q[1]) - (b[1] - a[1]) * (x - q[0])) / l
    const much = g.heads[0] || g.heads[1] ? swellOf(g, (near / Math.max(1, last)) * whole, whole) : 1, mid = Math.max(dry + 2, (g.width / 2) * (0.45 + 0.55 * much))
    // Over the course itself one side goes over into the other.
    return { off: Math.sqrt(best), half: dry + (mid - dry) * (1 + UNEVEN * skew[near]! * Math.max(-1, Math.min(1, across / 3))), much }
  }
}

/**
 * Cuts ravines into the land. Where it lies too low for the depth that was asked for, the ground beside the ravine rises gently first.
 * Returns the new heights and the shape of all sides and floors, where nobody builds. `gap` tells the metres from a point to water other than that of the ravine.
 */
export function cutRavines(grid: Grid, height: Float32Array, list: readonly Gully[], gap: (g: Gully) => ArrayLike<number>, seed: number): { height: Float32Array; shape: Shape; floors: Float32Array } {
  const top = height.slice(), out = new Float32Array(grid.size).fill(Infinity), field = new Float32Array(grid.size).fill(1e4), cells: { g: Gully; n: number; k: number[]; off: number[]; half: number[]; much: number[] }[] = []
  // First the land beside all of them, then the cuts: where two meet the deeper one counts.
  list.forEach((g, n) => {
    const river = g.wish < 0, skirt = river ? Math.max(260, 14 * g.depth) : Math.max(90, 9 * g.depth), others = gap(g), reach = g.width * 0.8 + skirt, far = nearestOf([{ line: g.line, width: 0 }]), section = sectionsOf(g), mine: (typeof cells)[number] = { g, n, k: [], off: [], half: [], much: [] }
    const b = bounds([g.line]), from = (v: number, o: number) => Math.max(0, Math.ceil((v - reach - o) / grid.cell)), to = (v: number, o: number, most: number) => Math.min(most - 1, Math.floor((v + reach - o) / grid.cell))
    for (let j = from(b.minY, grid.y0); j <= to(b.maxY, grid.y0, grid.ny); j++) for (let i = from(b.minX, grid.x0); i <= to(b.maxX, grid.x0, grid.nx); i++) {
      const k = j * grid.nx + i, x = grid.x0 + i * grid.cell, y = grid.y0 + j * grid.cell, off = height[k]! < 0 ? Infinity : far(x, y)
      if (off > reach) continue
      const { half, much } = section(x, y), damp = smooth(4, Math.max(26, 2.4 * g.depth), others[k]!)
      top[k]! += Math.max(0, FLOOR + g.depth * much - top[k]!) * damp * (1 - smooth(half * 1.05, half + skirt, off))
      if (off < 1.4 * half + 4 * grid.cell) { mine.k.push(k); mine.off.push(off); mine.half.push(half); mine.much.push(much) }
      field[k] = Math.min(field[k]!, off - half - 2)
    }
    cells.push(mine)
  })
  for (const { g, n, k: at, off, half, much } of cells) at.forEach((k, i) => {
    const [x, y] = grid.at(k), z = top[k]!, h = half[i]!, foot = Math.max(g.water / 2 + 1.5, h * (g.water ? 0.2 : 0.16))
    // Small gullies bite into the edge.
    const edge = h * (1 + 0.3 * (noise2(x / (0.55 * g.width + 14) + 60, y / (0.55 * g.width + 14) + 60, seed * 3 + n) - 0.5)), floor = g.water ? FLOOR : Math.max(FLOOR, z - g.depth * much[i]!)
    out[k] = Math.min(out[k]!, floor + (z - floor) * smooth(foot, Math.max(foot + 4, edge), off[i]!))
  })
  const now = top.map((z, k) => { const v = Math.min(z, out[k]!); return v === height[k] ? v : Math.max(0.3, v) })
  return { height: now, shape: contours(grid, field.map(d => -d), 0).map(r => simplify(r, 1, true)).filter(r => r.length > 2), floors: field }
}

/** Where a road goes over a ravine it needs a bridge from edge to edge; a shallow one it crosses on its floor. */
export const SPANNED = 4
/** A bridge over a ravine, from edge to edge. */
export interface Span { line: readonly [Pt, Pt]; width: number }

/** Takes a road straight over a ravine at the first place where that can be done and has not been yet. */
function spanOver(g: Gully, section: (x: number, y: number) => Section, line: readonly Pt[], done: readonly Span[], high: (p: Pt) => number, clear: (p: Pt) => boolean): { line: Pt[]; ends: readonly [Pt, Pt] } | null {
  const hits = crossings(line, g.line).filter(h => !done.some(o => lineDistance(h.at, o.line) < 3))
  if (!hits.length) return null
  const pts = walkLine(line, 3), run = walkLine(g.line, 4), last = pts.length - 1, index = (l: readonly Pt[], p: Pt) => l.reduce((b, q, i) => (dist(q, p) < dist(l[b]!, p) ? i : b), 0)
  for (const { at } of hits) {
    const k = index(run, at), mid = index(pts, at)
    /** The first point beyond the edge on each side, or -1. */
    const leave = (way: 1 | -1, room: number) => { for (let i = mid; i >= 0 && i <= last; i += way) { const s = section(...pts[i]!); if (s.off >= s.half + room) return i } return -1 }
    const a = leave(-1, 4), b = leave(1, 4)
    if (a < 0 || b < 0) continue
    const t = unit(sub(run[Math.min(run.length - 1, k + 3)]!, run[Math.max(0, k - 3)]!)), n = scale([-t[1], t[0]], (pts[a]![0] - at[0]) * -t[1] + (pts[a]![1] - at[1]) * t[0] > 0 ? 1 : -1), fits = ([p, q]: readonly [Pt, Pt]) => {
      const floor = Math.min(...walkLine([p, q], 4).map(o => Math.max(0, high(o))))
      return clear(p) && clear(q) && Math.min(high(p), high(q)) - floor >= SPANNED
    }
    // A road that comes aslant turns to the shortest way over.
    const edge = (way: 1 | -1) => 4 + section(...add(at, scale(n, way * 6))).half, half = (edge(1) + edge(-1)) / 2, far = [leave(-1, 18), leave(1, 18)], turned = [add(at, scale(n, edge(1))), add(at, scale(n, -edge(-1)))] as const, own = [pts[a]!, pts[b]!] as const
    if (dist(...own) > 2.3 * half && far[0]! >= 0 && far[1]! >= 0 && fits(turned) && [[pts[far[0]!]!, turned[0]], [turned[1], pts[far[1]!]!]].every(l => walkLine(l, 4).every(clear))) return { line: [...pts.slice(0, far[0]! + 1), ...turned, ...pts.slice(far[1]!)], ends: turned }
    if (dist(...own) < 3.4 * half + 10 && fits(own)) return { line: [...pts.slice(0, a + 1), ...pts.slice(b)], ends: own }
  }
  return null
}
/** Bridges for all roads that come to a ravine. The roads run straight on them. */
export function overRavines({ grid: g, height, sea, bank, gully, gullies }: Site, roads: readonly { line: Pt[]; width: number; put: (line: Pt[]) => void }[]): Span[] {
  const out: Span[] = []
  if (!gully) return out
  const sections = gullies.map(sectionsOf), high = (p: Pt) => g.read(height, p), clear = (p: Pt) => g.read(sea, p) > 6 && g.read(bank, p) > 2.5 && g.read(gully, p) > -1.5 && Math.max(Math.abs(p[0]), Math.abs(p[1])) < g.half
  for (const r of roads) {
    let line = r.line
    const mine: Span[] = []
    for (const [i, o] of gullies.entries()) for (let turn = 0; turn < 6; turn++) { const s = spanOver(o, sections[i]!, line, mine, high, clear); if (!s) break; line = s.line; mine.push({ line: s.ends, width: r.width }) }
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

/** The strip of a river, round at the ends of still water. */
export const bedOf = (o: River): Shape => band(o.line, o.width, !!o.still)
