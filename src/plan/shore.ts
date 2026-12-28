import { add, dist, lineDistance, scale, sub, unit, type Pt } from '../core/geom.ts'
import { Rng } from '../core/random.ts'
import type { Brief } from './brief.ts'
import type { Bridge, Ferry } from './roads.ts'
import { shoreGap, type Site } from './site.ts'
import { lengthOf, simplify, walkLine } from './poly.ts'

/** A landing stage: from dry ground into the water. */
export type Pier = readonly [Pt, Pt]
/** A bank of stones in the water. */
export interface Mole { line: Pt[]; width: number }

/** How far a line drawn along the shore may lie from it, and the ends of a ferry. */
export const REACH = 60, FERRY_REACH = 130
/** Metres along the shore from one jetty to the next, and their lengths. */
const EVERY = [22, 32] as const, LONG = [12, 30] as const, LEAST = 9
/** Free water around a jetty for the boats beside it. */
const ROOM = 11

/** Points of the shore where a boat can land: no cliff, no canal, not the edge of the map. */
export function landingShore(site: Site, step: number): Pt[] {
  const { grid: g } = site
  return site.water.flatMap(r => walkLine([...r, r[0]!], step)).filter(p => Math.max(Math.abs(p[0]), Math.abs(p[1])) < g.half - 25 && g.read(site.canal, p) > 14 && g.read(site.cliff, p) < 0.4)
}
export const nearest = (all: readonly Pt[], p: Pt, reach: number): Pt | null => { let best: Pt | null = null, d = reach; for (const q of all) { const l = dist(p, q); if (l < d) { d = l; best = q } } return best }
/** From the land to open water. */
export const outOf = (site: Site, [x, y]: Pt): Pt => { const d = 14, gap = (a: number, b: number) => shoreGap(site, [x + a, y + b]), v: Pt = [gap(-d, 0) - gap(d, 0), gap(0, -d) - gap(0, d)]; return Math.hypot(...v) < 1e-6 ? [1, 0] : unit(v) }

/** The edge of the water straight in front of a point of the shore, `out` metres from it. */
export function edgeAt(site: Site, p: Pt, out: Pt): number | null {
  const wet = (t: number) => site.grid.read(site.height, add(p, scale(out, t))) < 0
  let t = -18
  if (wet(t)) return null
  while (t < 18 && !wet(t)) t++
  return t < 18 ? t : null
}

/** A jetty at this point of the shore, shorter where the water is narrow. */
function jettyAt(site: Site, p: Pt, long: number): Pier | null {
  const out = outOf(site, p), t = edgeAt(site, p, out)
  if (t === null) return null
  const free = (l: number) => { for (let s = 3; s <= l * 1.5 + 6; s += 3) if (site.grid.read(site.height, add(p, scale(out, t + s))) >= 0) return false; return true }
  for (let l = long; l >= LEAST; l -= 3) if (free(l)) return [add(p, scale(out, t - 5)), add(p, scale(out, t + l))]
  return null
}

/** The stage where a ferry lands: straight from the shore, or towards the other side when that is nearly the same. */
export function stageOf(site: Site, at: Pt, to: Pt): Pier | null {
  const t = edgeAt(site, at, to)
  return t === null ? null : [add(at, scale(to, t - 5)), add(at, scale(to, t + 18))]
}

/** The ferry between two points drawn near the water, or null where there is no water to cross. */
export function drawnFerry(site: Site, line: readonly Pt[]): Ferry | null {
  const shore = landingShore(site, 4), a = nearest(shore, line[0]!, FERRY_REACH), b = nearest(shore, line.at(-1)!, FERRY_REACH)
  if (!a || !b || dist(a, b) < 25) return null
  const way = walkLine([a, b], 5).slice(2, -2), d = unit(sub(b, a))
  if (!way.length || way.some(q => shoreGap(site, q) > 1)) return null
  const end = (p: Pt, to: Pt): Pt => { const out = outOf(site, p); return out[0] * to[0] + out[1] * to[1] > 0.8 ? to : out }
  return { line: [a, b], ends: [end(a, d), end(b, scale(d, -1))] }
}

/** The part of a drawn breakwater that lies in the water. An end that comes to the shore is joined to it. */
export function layMole(site: Site, { line, width }: { line: readonly Pt[]; width: number }): Mole | null {
  const pts = walkLine(line, 3), wet = pts.map(p => shoreGap(site, p) < 0), a = wet.indexOf(true), b = wet.lastIndexOf(true), n = wet.filter(Boolean).length
  if (a < 0 || n < 0.6 * (b - a + 1) || n * 3 < 15) return null
  const shore = landingShore(site, 4), mid = pts.slice(a, b + 1)
  /** Six metres onto the land, where the line comes from it or ends just before it. */
  const joined = (tip: Pt, cut: boolean): Pt[] => { const q = nearest(shore, tip, cut ? 25 : 14); return q ? [add(q, scale(outOf(site, q), -6))] : [] }
  const out = simplify([...joined(mid[0]!, a > 0), ...mid, ...joined(mid.at(-1)!, b < pts.length - 1)], 0.6)
  return out.length > 1 && out.every(p => Math.max(Math.abs(p[0]), Math.abs(p[1])) < site.grid.half - 12) ? { line: out, width } : null
}

/** Jetties along every shore the brief names, clear of all that stands at the water already. */
export function layWharves(site: Site, brief: Brief, { piers, ferries, bridges, moles }: { piers: readonly Pier[]; ferries: readonly Ferry[]; bridges: readonly Bridge[]; moles: readonly Mole[] }): Pier[][] {
  if (!brief.wharves) return []
  const shore = landingShore(site, 3), stages = ferries.flatMap(f => f.line.flatMap((p, i) => { const s = stageOf(site, p, f.ends[i]!); return s ? [s] : [] }))
  const taken: { line: readonly Pt[]; room: number }[] = [...piers.map(line => ({ line, room: 14 })), ...stages.map(line => ({ line, room: 20 })), ...bridges.map(b => ({ line: b.line, room: b.width / 2 + 12 })), ...moles.map(m => ({ line: m.line, room: m.width / 2 + 10 }))]
  return brief.wharves.map((line, i) => {
    const r = new Rng(brief.seed, 29, i), out: Pier[] = []
    let last: Pt | null = null, gap = 0
    for (const q of walkLine(line, 3)) {
      const p = nearest(shore, q, REACH)
      if (!p || (last && dist(p, last) < gap)) continue
      const j = jettyAt(site, p, r.range(...LONG))
      if (!j || walkLine(j, 3).some(s => taken.some(o => lineDistance(s, o.line) < o.room))) continue
      out.push(j)
      taken.push({ line: j, room: ROOM })
      last = p
      gap = r.range(...EVERY)
    }
    return out
  })
}

/** Everything wrong with the shore, in plain words. */
export function shoreFaults(site: Site, wharves: readonly (readonly Pier[])[], moles: readonly Mole[]): string[] {
  const out: string[] = [], all = wharves.flat(), high = (p: Pt) => site.grid.read(site.height, p)
  if (all.some(([a, b]) => high(a) < 0 || high(b) >= 0)) out.push('Jetty not from the shore into the water')
  if (all.some((a, i) => all.slice(i + 1).some(b => dist(a[0], b[0]) < 90 && walkLine(a, 3).some(p => lineDistance(p, b) < 6)))) out.push('Jetties in each other’s way')
  for (const m of moles) { const pts = walkLine(m.line, 3); if (lengthOf(m.line) < 12 || pts.filter(p => shoreGap(site, p) < 0).length < 0.5 * pts.length) out.push('Breakwater on land') }
  return out
}
