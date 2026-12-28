import { dist, lerp, lineDistance, nearestOf, pointInRing, signedArea, type Pt, type Ring } from '../core/geom.ts'
import { Rng } from '../core/random.ts'
import { WORKS, type Brief, type Moats } from './brief.ts'
import { band, crossings, grow, inShape, join, lengthOf, simplify, stretches, walkLine, type Shape } from './poly.ts'
import { isMain, widthOf, type Road } from './roads.ts'
import { glacis, shoreGap, type Site } from './site.ts'
import type { Town } from './town.ts'

/** A ditch; a closed one ends where it begins. */
export interface Moat { line: Pt[]; width: number; castle: boolean }
/** A bridge with a leaf that can be pulled up. Its line begins outside. */
export interface Draw { line: [Pt, Pt]; width: number }
export interface Ditches { moats: Moat[]; draws: Draw[] }

/** Metres from the middle of a wall to the near edge of its ditch: the towers stand out that far. */
const BERM = 10.5
const TOWN = 12.5, CASTLE = [7, 10] as const
/** Ends keep this far from open water, and a bridge has this much ground at both ends. */
const BANK = 12, HOLD = 1.3
/** The shortest piece worth digging. */
const LEAST = 34

/** What a town digs when nobody says. */
export function wantsMoats(brief: Brief, castle: boolean, equipped: boolean): Moats | undefined {
  if (brief.moats || !equipped) return brief.moats
  const r = new Rng(brief.seed, 43), keep = castle && glacis(brief.population) >= 20 && r.chance(0.75), walls = brief.walls !== 'none' && brief.population >= WORKS.moat && r.chance(0.7)
  return keep && walls ? 'all' : keep ? 'castle' : walls ? 'walls' : undefined
}

/** Ditches before the walls and around the castle. Roads that cross one at a fair angle get a bridge; the ditch gives way to all others, to water and to everything in `shut`. */
export function layMoats(site: Site, brief: Brief, want: Moats | undefined, { castle, stages, walls, towers, gates }: Pick<Town, 'castle' | 'stages' | 'walls' | 'towers' | 'gates'>, castleGate: { at: Pt; out: Pt } | null, roads: Road[], shut: Shape): Ditches {
  const out: Ditches = { moats: [], draws: [] }
  if (!want || want === 'none') return out
  const g = site.grid, now = stages.at(-1) ?? [], main = roads.filter(isMain), room = glacis(brief.population), inMap = ([x, y]: Pt) => Math.max(Math.abs(x), Math.abs(y)) < g.half - 25
  const forbidden = shut.length ? nearestOf(shut.map(line => ({ line, width: 0, closed: true }))) : () => Infinity
  const dig = (ring: Ring, width: number, own: boolean, there: (p: Pt) => boolean): void => {
    const half = width / 2, closed: Pt[] = [...ring, ring[0]!], draws: (Draw & { a: number; b: number; road: Road; pts: Pt[] })[] = []
    const dry = (p: Pt) => inMap(p) && shoreGap(site, p) > BANK && g.read(site.canal, p) > BANK && g.read(site.height, p) > 0.4 && there(p) && !inShape(p, shut) && forbidden(...p) > half + 1.5
    // Where roads cross.
    for (const road of main) {
      const pts = walkLine(road.line, 1)
      for (const h of crossings(pts, ring, true)) {
        const k = Math.floor(h.a), off = (i: number) => lineDistance(pts[i]!, closed)
        if (!dry(h.at) || draws.some(d => dist(d.pts[Math.round((d.a + d.b) / 2)]!, h.at) < widthOf(road) + 9)) continue
        let a = k, b = k
        while (a > 0 && off(a) < half + HOLD) a--
        while (b < pts.length - 1 && off(b) < half + HOLD) b++
        if (off(a) < half + HOLD || off(b) < half + HOLD || dist(pts[a]!, pts[b]!) > 1.8 * width + 2 * HOLD || b - a > 1.12 * dist(pts[a]!, pts[b]!) + 1.5) continue
        // The bridge begins on the far bank: away from the wall.
        const inner = own ? castle! : now[0]!, far = (p: Pt) => (own ? lineDistance(p, inner, true) : Math.min(...now.map(r => lineDistance(p, r, true)))), line: [Pt, Pt] = far(pts[a]!) > far(pts[b]!) ? [pts[a]!, pts[b]!] : [pts[b]!, pts[a]!]
        draws.push({ line, width: Math.min(6.4, widthOf(road)), a, b, road, pts })
      }
    }
    // Everything that lies on a road and not on a bridge stays ground.
    const solid = main.flatMap(road => {
      const own = draws.filter(d => d.road === road), pts = own[0]?.pts ?? walkLine(road.line, 1), parts: Pt[][] = [[]]
      pts.forEach((p, i) => { if (own.some(d => i >= d.a - 7 && i <= d.b + 7)) { if (parts.at(-1)!.length) parts.push([]) } else parts.at(-1)!.push(p) })
      return parts.filter(l => l.length > 1).map(line => ({ line, width: widthOf(road), closed: false }))
    }), way = solid.length ? nearestOf(solid) : () => Infinity
    const open = (p: Pt) => dry(p) && way(...p) > half + 1.5, whole = [...walkLine(closed, 3)].every(open), lines = whole ? [closed] : stretches(ring, open, true).filter(l => lengthOf(l) >= LEAST)
    // A bridge needs its ditch on both sides.
    const kept = draws.filter(d => lines.some(l => lineDistance(lerp(...d.line, 0.5), l) < 0.5 && (whole || Math.min(dist(l[0]!, lerp(...d.line, 0.5)), dist(l.at(-1)!, lerp(...d.line, 0.5))) > d.width / 2 + 4)))
    if (kept.length < draws.length) { const lost = draws.filter(d => !kept.includes(d)); for (const l of lines) for (const part of stretches(l, p => !lost.some(d => lineDistance(p, d.line) < half + d.width / 2 + 1), false)) if (lengthOf(part) >= LEAST) out.moats.push({ line: part, width, castle: own }) } else for (const line of lines) out.moats.push({ line, width, castle: own })
    // A road that bends over the ditch goes straight where its bridge does.
    for (const road of new Set(kept.map(d => d.road))) {
      const own = kept.filter(d => d.road === road).sort((x, y) => x.a - y.a)
      if (own.every(d => d.pts.slice(d.a, d.b + 1).every(p => lineDistance(p, d.line) < 1))) continue
      const pts = own[0]!.pts
      road.line = simplify(pts.filter((_, i) => !own.some(d => i > d.a && i < d.b)), 0.2)
    }
    out.draws.push(...kept.map(({ line, width }) => ({ line, width })))
  }
  const posts = (p: Pt, r: number) => towers.every(t => dist(t, p) > r) && gates.every(o => dist(o.at, p) > r)
  if (castle && castleGate && want !== 'walls' && room >= 18) {
    const width = Math.max(CASTLE[0], Math.min(CASTLE[1], room - 12.5)), ring = grow([castle], BERM + width / 2)[0]
    if (ring) dig(ring, width, true, p => posts(p, 9 + width / 2) && walls.every(w => lineDistance(p, w.line) > width / 2 + 6))
  }
  if (walls.length && want !== 'castle') {
    const land = walls.filter(w => !w.shore).map(w => ({ line: w.line, width: 0, closed: false })), off = BERM + TOWN / 2, along = land.length ? nearestOf([...land, ...(castle && !out.moats.length ? [{ line: castle, width: 0, closed: true }] : [])]) : () => Infinity, taken = out.moats.map(m => ({ line: m.line, width: m.width, closed: false })), beside = taken.length ? nearestOf(taken) : () => Infinity, stone = nearestOf([...walls.map(w => ({ line: w.line, width: 0, closed: false })), ...(castle ? [{ line: castle, width: 0, closed: true }] : [])])
    for (const ring of grow(castle ? join(now, [castle]) : now, off)) if (signedArea(ring) > 0) dig(ring, TOWN, false, p => along(...p) < off + 2.5 && stone(...p) > TOWN / 2 + 5 && beside(...p) > TOWN / 2 + 3)
    meet(out.moats, p => inMap(p) && shoreGap(site, p) > BANK && g.read(site.canal, p) > BANK && g.read(site.height, p) > 0.4 && !inShape(p, shut) && forbidden(...p) > TOWN / 2 + 1.5 && stone(...p) > TOWN / 2 + 4 && posts(p, TOWN / 2 + 5) && main.every(r => lineDistance(p, r.line) > TOWN / 2 + widthOf(r) / 2 + 1.5))
  }
  return out
}

/** Two ditches that end this near to each other are one. */
const NEAR = 48
/** Leads the ends of the ditch before the walls into the ditch of the castle, where nothing stands between them. */
function meet(moats: Moat[], free: (p: Pt) => boolean): void {
  for (const m of moats) if (!m.castle && dist(m.line[0]!, m.line.at(-1)!) > 1) for (const last of [false, true]) {
    const end = m.line.at(last ? -1 : 0)!, goals = moats.filter(o => o.castle).flatMap(o => [o.line[0]!, o.line.at(-1)!, ...walkLine(o.line, 3)].map((p, i) => ({ p, d: dist(p, end) * (i < 2 ? 0.8 : 1) }))).sort((a, b) => a.d - b.d)
    // Its own end is on firm ground already; the last metres lie in the other ditch.
    const goal = goals.find(({ p, d }) => d < NEAR && walkLine([end, p], 2).every(q => free(q)))
    if (goal && dist(goal.p, end) > 0.5) m.line = last ? [...m.line, goal.p] : [goal.p, ...m.line]
  }
}

/** The ground a ditch takes, with a path along its edge. */
export const ditch = (all: readonly Moat[], more = 1.5): Shape => (all.length ? join([], ...all.map(m => band(m.line, m.width + 2 * more, true))) : [])

/** A castle with its ditch: streets end before it. */
export const fosse = (all: readonly Moat[], castle: Ring | null): Shape => { const own = all.filter(m => m.castle); return castle && own.length ? grow([castle], BERM + own[0]!.width + 3) : [] }

/** Everything wrong with the ditches, in plain words. */
export function moatFaults(site: Site, { moats, draws }: Ditches, roads: readonly Road[], castle: Ring | null, walls: readonly { line: readonly Pt[] }[]): string[] {
  const out: string[] = [], name = (p: Pt) => p.map(Math.round).join()
  for (const m of moats) {
    const pts = walkLine(m.line, 4), wet = pts.find(p => shoreGap(site, p) < m.width / 2), stuck = pts.find(p => walls.some(w => lineDistance(p, w.line) < m.width / 2 + 4) || (castle && (pointInRing(p, castle) || lineDistance(p, castle, true) < m.width / 2 + 4)))
    if (wet) out.push(`Moat in the water at ${name(wet)}`)
    if (stuck) out.push(`Moat under the wall at ${name(stuck)}`)
    for (const r of roads) { const bad = walkLine(r.line, 2).find(p => lineDistance(p, m.line) < m.width / 2 - 1 && !draws.some(d => lineDistance(p, d.line) < d.width / 2)); if (bad) { out.push(`Road in the moat at ${name(bad)}`); break } }
  }
  return out
}
