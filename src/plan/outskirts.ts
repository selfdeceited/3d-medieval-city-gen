import { add, dist, lineDistance, pointInRing, scale, sub, unit, type Pt, type Ring } from '../core/geom.ts'
import { Rng } from '../core/random.ts'
import { WORKS, type Brief, type Outskirts } from './brief.ts'
import { rectOf } from './plazas.ts'
import { areaOf, band, common, crossings, edgeDistance, grow, inShape, join, walkLine, type Shape } from './poly.ts'
import { isMain, widthOf, type Road } from './roads.ts'
import { shoreGap, type Site } from './site.ts'
import type { Town } from './town.ts'

/** An inn before a gate, for those who come after it was shut. */
export interface Inn { at: Pt; turn: number; ring: Ring; size: readonly [number, number] }
/** A shack of the poor. Its door is in the wall between the second and the third corner. */
export interface Hut { ring: Ring }
export interface Camp { huts: Hut[]; /** A trodden way to the nearest road. */ path: Pt[] | null }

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
  const spots = grow(now, room + 13).flatMap(ring => walkLine([...ring, ring[0]!], 14)).filter(p => dry(p) && !inShape(p, taken)).map(p => {
    const gate = Math.min(...town.gates.map(o => dist(o.at, p)), 999), wet = shoreGap(site, p)
    return { p, score: r.range(0, 0.9) - Math.min(1.4, Math.abs(gate - 70) / 130) + (wet < 45 ? 0.5 : 0) }
  }).sort((a, b) => b.score - a.score)
  const all: { ring: Ring; at: Pt }[] = []
  for (const { p } of spots) {
    if (out.length === n) break
    if (out.some(c => dist(c.huts[0]!.ring[0]!, p) < 95)) continue
    // The camp stretches along the wall.
    const near = now.flatMap(ring => walkLine([...ring, ring[0]!], 5)).reduce((b, q) => (dist(q, p) < dist(b, p) ? q : b)), across = unit(sub(p, near)), along: Pt = [-across[1], across[0]], road = main.map(o => walkLine(o.line, 3).reduce((b, q) => (dist(q, p) < dist(b, p) ? q : b))).sort((a, b) => dist(a, p) - dist(b, p))[0]
    const way = road && dist(road, p) < 130 ? [p, road] : null, open = way && !crossings(way, now.flatMap(ring => [...ring, ring[0]!])).length && !walkLine(way, 3).slice(0, -4).some(q => inShape(q, shut) || !dry(q)) ? way : null
    const huts: Hut[] = [], want = r.int(7, 15), long = 16 + want * 1.5
    for (let i = 0; i < want * 9 && huts.length < want; i++) {
      const x = r.range(-1, 1), y = r.range(-1, 1), wide = r.range(5.6, 8.2), deep = r.range(4.3, 5.4), at = add(p, add(scale(along, x * long), scale(across, y * 11 + 2))), turn = degrees(scale(across, r.chance(0.5) ? 1 : -1)) + r.range(-24, 24) + (r.chance(0.2) ? 90 : 0)
      const ring = rectOf(at, turn, [deep, wide]), about = rectOf(at, turn, [deep, wide], 0.8), reach = Math.hypot(deep, wide) / 2
      if (all.some(o => dist(o.at, at) < 13 && areaOf(common(grow([o.ring], 1.9), [ring])) > 0.01) || !about.every(dry) || !even(site, ring, 1.5) || open && lineDistance(at, open) < reach + 1.4) continue
      if (about.some(q => inShape(q, taken)) || taken.some(t => t.some(q => pointInRing(q, about)))) continue
      huts.push({ ring }); all.push({ ring, at })
    }
    // Fewer are no camp.
    if (huts.length >= 4) out.push({ huts, path: open }); else for (const h of huts) all.splice(all.findIndex(o => o.ring === h.ring), 1)
  }
  return out
}
/** The ground of the camps, for the fields and trees around. */
export const campGround = (camps: readonly Camp[], more: number): Shape => (camps.length ? join([], ...camps.map(c => grow(c.huts.map(h => h.ring), more))) : [])
