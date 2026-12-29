import { add, dist, lerp, lineDistance, nearestOf, pointInRing, scale, sub, unit, type Pt, type Ring } from '../core/geom.ts'
import { Rng } from '../core/random.ts'
import { WORKS, type Brief, type Outskirts } from './brief.ts'
import { rectOf } from './plazas.ts'
import { areaOf, band, common, edgeDistance, grow, inShape, join, simplify, soften, stretches, walkLine, type Shape } from './poly.ts'
import { isMain, widthOf, type Road } from './roads.ts'
import { shoreGap, type Site } from './site.ts'
import type { Town } from './town.ts'

/** An inn before a gate, for those who come after it was shut. */
export interface Inn { at: Pt; turn: number; ring: Ring; size: readonly [number, number] }
/** A shack of the poor. Its door is in the wall between the second and the third corner. */
export interface Hut { ring: Ring }
export interface Camp { huts: Hut[]; /** Trodden ways: one between the shacks, one from it to every door, one to the nearest road. */ paths: Pt[][] }
/** Width of these ways. */
export const TRAIL = 1.8

/** What grows before the walls when nobody says. */
export function wantsOutskirts(brief: Brief, equipped: boolean): Outskirts | undefined {
  if (brief.outskirts || !equipped || brief.walls === 'none') return brief.outskirts
  const n = brief.population
  return n >= WORKS.huts ? 'all' : n >= WORKS.inn ? 'inns' : undefined
}

/** Room for a long house at the road, a stable and a yard behind. */
const INN = [24, 27] as const
const degrees = (d: Pt): number => ((Math.atan2(d[1], d[0]) * 180) / Math.PI + 360) % 360
const even = (site: Site, ring: readonly Pt[], most: number): boolean => { const high = ring.map(p => site.grid.read(site.height, p)); return Math.max(...high) - Math.min(...high) < most }
const inMap = (site: Site, p: Pt): boolean => Math.max(Math.abs(p[0]), Math.abs(p[1])) < site.grid.half - 30

/** Inns stand beside the roads a little way out of the gates, their long side to the road. `shut` is ground that is taken. */
export function layInns(site: Site, brief: Brief, want: Outskirts | undefined, { gates, stages }: Pick<Town, 'gates' | 'stages'>, roads: readonly Road[], shut: Shape): Inn[] {
  const out: Inn[] = [], now = stages.at(-1) ?? [], most = brief.population >= 15000 ? 4 : brief.population >= 6000 ? 3 : 2, r = new Rng(brief.seed, 47)
  if (want !== 'inns' && want !== 'all') return out
  const streets = roads.filter(isMain)
  for (const { at: gate, road } of [...gates].filter(g => roads[g.road]?.kind === 'trade')) {
    const first = r.chance(0.5) ? 1 : -1
    if (out.length === most) break
    const own = roads[road]!, pts = walkLine(own.line, 4), k = pts.reduce((b, p, i) => (dist(p, gate) < dist(pts[b]!, gate) ? i : b), 0), away = inShape(pts[Math.min(pts.length - 1, k + 3)]!, now) ? -1 : 1
    place: for (const far of [46, 54, 62, 72, 84, 98]) {
      const i = k + away * Math.round(far / 4), p = pts[i], q = pts[i + 2], o = pts[i - 2]
      if (!p || !q || !o || dist(p, gate) < 34) continue
      const d = unit(sub(q, o))
      for (const s of [first, -first]) {
        const n: Pt = [-d[1] * s, d[0] * s], at = add(p, scale(n, widthOf(own) / 2 + 3.2 + INN[0] / 2)), turn = Math.round(degrees(scale(n, -1)) * 10) / 10, ring = rectOf(at, turn, INN), wide = rectOf(at, turn, INN, 2)
        if (!wide.every(q => inMap(site, q) && shoreGap(site, q) > 10 && site.grid.read(site.canal, q) > 10) || !even(site, ring, 2)) continue
        if (areaOf(common([wide], shut)) > 0.5 || out.some(b => dist(b.at, at) < 90) || inShape(at, now) || edgeDistance(at, now) < 24) continue
        if (streets.some(o => areaOf(common([wide], band(o.line, widthOf(o) + 1, true))) > 0.5)) continue
        out.push({ at: [Math.round(at[0] * 10) / 10, Math.round(at[1] * 10) / 10], turn, ring, size: INN })
        break place
      }
    }
  }
  return out
}

/** Camps of shacks on the bare land before the walls: near the gates, by the water and where the ditch is. */
export function layCamps(site: Site, brief: Brief, want: Outskirts | undefined, town: Pick<Town, 'stages' | 'gates'>, roads: readonly Road[], shut: Shape, /** Metres that stay free before the wall. */ room: number): Camp[] {
  const out: Camp[] = [], now = town.stages.at(-1) ?? [], g = site.grid
  if ((want !== 'huts' && want !== 'all') || !now.length) return out
  const r = new Rng(brief.seed, 48), n = Math.max(2, Math.min(10, Math.round(brief.population / 2200))), taken = join(shut, ...roads.map(o => band(o.line, widthOf(o) + 5, true))), main = roads.filter(isMain)
  const dry = (p: Pt) => inMap(site, p) && shoreGap(site, p) > 9 && g.read(site.canal, p) > 9 && g.read(site.height, p) > 0.6
  const trodden: Pt[][] = [], clear = (q: Pt) => dry(q) && !inShape(q, shut) && !inShape(q, now), goals = main.map(o => ({ line: o.line, width: widthOf(o), closed: false })), toRoad = goals.length ? nearestOf(goals) : () => Infinity
  const spots = grow(now, room + 13).flatMap(ring => walkLine([...ring, ring[0]!], 14)).filter(p => dry(p) && !inShape(p, taken)).map(p => {
    const gate = Math.min(...town.gates.map(o => dist(o.at, p)), 999), wet = shoreGap(site, p)
    return { p, score: r.range(0, 0.9) - Math.min(1.4, Math.abs(gate - 70) / 130) + (wet < 45 ? 0.5 : 0) }
  }).sort((a, b) => b.score - a.score)
  const all: { ring: Ring; at: Pt }[] = []
  for (const { p } of spots) {
    if (out.length === n) break
    if (out.some(c => dist(c.huts[0]!.ring[0]!, p) < 95)) continue
    // The camp stretches along the wall.
    const near = now.flatMap(ring => walkLine([...ring, ring[0]!], 5)).reduce((b, q) => (dist(q, p) < dist(b, p) ? q : b)), across = unit(sub(p, near)), along: Pt = [-across[1], across[0]]
    const huts: Hut[] = [], doors: Pt[] = [], want = r.int(7, 15), long = 16 + want * 1.5, bow = r.range(-2.5, 2.5)
    // The shacks stand on both sides of a way of their own.
    const mid = Array.from({ length: 13 }, (_, i): Pt => { const x = i / 6 - 1; return add(p, add(scale(along, x * long), scale(across, 2 + bow * (1 - x * x)))) }), spine = stretches(mid, q => dry(q) && !inShape(q, taken)).sort((a, b) => lineDistance(p, a) - lineDistance(p, b))[0] ?? []
    if (spine.length < 2) continue
    for (let i = 0; i < want * 9 && huts.length < want; i++) {
      const x = r.range(-1, 1), y = r.range(-1, 1), wide = r.range(5.6, 8.2), deep = r.range(4.3, 5.4), at = add(p, add(scale(along, x * long), scale(across, y * 11 + 2))), turn = degrees(scale(across, y > 0 ? -1 : 1)) + r.range(-24, 24)
      const ring = rectOf(at, turn, [deep, wide]), about = rectOf(at, turn, [deep, wide], 0.8), reach = Math.hypot(deep, wide) / 2
      if (all.some(o => dist(o.at, at) < 13 && areaOf(common(grow([o.ring], 1.9), [ring])) > 0.01) || !about.every(dry) || !even(site, ring, 1.5) || [spine, ...trodden].some(l => lineDistance(at, l) < reach + TRAIL / 2 + 0.4)) continue
      // The wall of a small town bends more than a camp does.
      if (brief.compact && edgeDistance(at, now) < 12) continue
      if (about.some(q => inShape(q, taken)) || taken.some(t => t.some(q => pointInRing(q, about)))) continue
      huts.push({ ring }); all.push({ ring, at }); doors.push(lerp(ring[1]!, ring[2]!, 0.5))
    }
    // Fewer are no camp.
    if (huts.length >= 4) { const paths = waysOf(spine, doors, q => toRoad(...q), q => clear(q) && !all.some(o => dist(o.at, q) < 6.5 && lineDistance(q, o.ring, true) < 1.4 || pointInRing(q, o.ring))); trodden.push(...paths); out.push({ huts, paths }) } else for (const h of huts) all.splice(all.findIndex(o => o.ring === h.ring), 1)
  }
  return out
}

/** Everything that feet have trodden in a camp. `off` is the distance to the edge of the nearest road. */
function waysOf(spine: Pt[], doors: readonly Pt[], off: (p: Pt) => number, free: (p: Pt) => boolean): Pt[][] {
  const line = walkLine(spine, 1), foot = (q: Pt) => line.reduce((b, p, i) => (dist(p, q) < dist(line[b]!, q) ? i : b), 0), at = doors.map(foot), from = Math.max(0, Math.min(...at) - 2), to = Math.min(line.length - 1, Math.max(...at) + 2)
  const street = line.slice(from, to + 1), lead = trail(street, off, free), out: Pt[][] = [round(simplify(street, 0.3))]
  if (lead) out.push(round(lead))
  doors.forEach((d, i) => { if (dist(d, line[at[i]!]!) > TRAIL / 2 + 0.3) out.push(round([d, line[at[i]!]!])) })
  return out
}
const round = (l: readonly Pt[]): Pt[] => l.map(([x, y]): Pt => [Math.round(x * 10) / 10, Math.round(y * 10) / 10])

/** The shortest way over free ground from a line to a road, or null when it is too far. */
function trail(from: readonly Pt[], off: (p: Pt) => number, free: (p: Pt) => boolean): Pt[] | null {
  const STEP = 4, FAR = 300, [x0, y0] = from[from.length >> 1]!, key = (i: number, j: number) => (i + 500) * 1000 + j + 500, pt = (k: number): Pt => [x0 + (Math.floor(k / 1000) - 500) * STEP, y0 + ((k % 1000) - 500) * STEP]
  const cost = new Map<number, number>(), back = new Map<number, number>(), queue: number[][] = [], open = new Map<number, boolean>(), can = (k: number) => { let v = open.get(k); if (v === undefined) open.set(k, (v = free(pt(k)))); return v }
  const put = (k: number, c: number, by: number) => { if (c < (cost.get(k) ?? FAR)) { cost.set(k, c); back.set(k, by); (queue[Math.floor(c)] ??= []).push(k) } }
  for (const q of from) put(key(Math.round((q[0] - x0) / STEP), Math.round((q[1] - y0) / STEP)), 0, -1)
  for (let c = 0; c < queue.length; c++) for (const k of queue[c] ?? []) {
    const own = cost.get(k)!, here = pt(k)
    if (Math.floor(own) !== c) continue
    if (off(here) < STEP * 0.6) {
      const line: Pt[] = []
      for (let q = k; q >= 0; q = back.get(q)!) line.unshift(pt(q))
      line[0] = from.reduce((b, q) => (dist(q, line[0]!) < dist(b, line[0]!) ? q : b))
      // Corners of the grid are pulled straight where nothing stands in the way.
      const out: Pt[] = [line[0]!]
      for (let i = 0; i < line.length - 1;) { let j = line.length - 1; while (j > i + 1 && !walkLine([line[i]!, line[j]!], 1.5).every(q => free(q) || off(q) < 1)) j--; out.push(line[j]!); i = j }
      return soften(out, 2)
    }
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) { const n = k + a * 1000 + b, l = STEP * Math.hypot(a, b); if (can(n) || off(pt(n)) < STEP * 0.6) put(n, own + l, k) }
  }
  return null
}

/** The ground of the camps, for the fields and trees around: its sides are straight, as ploughed land is. */
export const campGround = (camps: readonly Camp[], more: number): Shape => (camps.length ? join([], ...camps.flatMap(c => { const pts = c.huts.flatMap(h => [...h.ring]), d = unit(sub(c.paths[0]!.at(-1)!, c.paths[0]![0]!)), n: Pt = [-d[1], d[0]], u = pts.map(p => p[0] * d[0] + p[1] * d[1]), v = pts.map(p => p[0] * n[0] + p[1] * n[1]), [u0, u1, v0, v1] = [Math.min(...u) - more, Math.max(...u) + more, Math.min(...v) - more, Math.max(...v) + more]; return [[([[u0, v0], [u1, v0], [u1, v1], [u0, v1]] as const).map(([a, b]): Pt => [d[0] * a + n[0] * b, d[1] * a + n[1] * b])], ...c.paths.slice(1, 2).map(l => band(l, TRAIL + 7))] })) : [])
