import { tr } from '../core/lang.ts'
import { DOCK, dockRing, MILL, millRing } from '../core/city.ts'
import { QUARRY, quarryRing } from '../core/quarry.ts'
import { isPrecinct } from '../core/halls.ts'
import { add, dist, lineDistance, pointInRing, scale, sub, unit, type Pt, type Ring } from '../core/geom.ts'
import type { Anchors, Issue } from './anchors.ts'
import { WORKS, type Brief, type FortWish } from './brief.ts'
import { Rng } from '../core/random.ts'
import type { Hall, Plazas } from './plazas.ts'
import type { Open } from './greens.ts'
import { areaOf, band, common, grow, inShape, join, lengthOf, simplify, soften, stretches, walkLine, type Shape } from './poly.ts'
import { edgeAt, landingShore, nearest, outOf, REACH, type Mole } from './shore.ts'
import { shoreGap, type Site } from './site.ts'

/** A shipyard: `at` is the edge of the water in the middle of its front, `out` leads into the water. */
export interface Dock { /** Its number in the brief. */ wish: number; at: Pt; out: Pt; ring: Ring }
/** A water mill: `at` is the edge of the water behind its house, `out` leads into the water. */
export type Mill = Dock
/** A quarry: `at` is the middle of its ground, `out` leads to its road. */
export type Dig = Dock
/** A low fort with guns; `out` leads to its door. */
export interface Fort extends FortWish { wish: number; out: Pt; /** Stands in the water. */ wet: boolean }
/** A chain across the mouth of a harbour, with a tower at an end that has nothing else to hold it. */
export interface Chain { line: readonly [Pt, Pt]; towers: readonly [boolean, boolean] }
export interface Works { docks: Dock[]; mills: Mill[]; quarries: Dig[]; forts: Fort[]; /** Ends of roads that lead to them, on dry ground. */ calls: Pt[]; /** Where the way goes on from the end with the same number: to the gate, or into the yard. */ goals: Pt[] }

/** Free ground around a fort, and the room a chain tower takes. */
/** A road ends in the yard of a quarry, so far behind its edge. */
const YARD = 8
export const FORT_ROOM = 6, CHAIN_ROOM = 9
/** The wall of an embankment stands this far out from the shore, where the bed is deep enough. */
const OUT = 2.6
const ASIDE = 90
export const discOf = ([x, y]: Pt, r: number, n = 20): Ring => Array.from({ length: n }, (_, i): Pt => { const a = (i / n) * Math.PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r] })
const place = (at: Pt, out: Pt, x: number, y: number): Pt => [at[0] + out[0] * x - out[1] * y, at[1] + out[1] * x + out[0] * y]
/** Everything of the works that stands on land or beside it, monasteries and all castles but the main one, as rings no road or house may enter. */
export const roomsOf = ({ docks, mills = [], quarries = [], forts, halls = [], castles = [] }: { docks: readonly Dock[]; mills?: readonly Mill[]; quarries?: readonly Dig[]; forts: readonly Fort[]; halls?: readonly Hall[]; castles?: readonly { ring: Ring }[] }): Ring[] => [...castles.slice(1).map(c => c.ring), ...halls.filter(isPrecinct).map(h => h.ring), ...docks.map(d => d.ring), ...mills.map(d => d.ring), ...quarries.map(d => d.ring), ...forts.map(f => discOf(f.at, f.radius + FORT_ROOM))]

/** Shipyards and forts, before the roads: those go around them and lead to them. With `pick` a shipyard finds its place beside the harbour, and `picked` is that place for the brief. */
export function layWorks(site: Site, brief: Brief, issues: Issue[], castles: readonly Ring[], { squares, halls, yards }: Plazas, { greens, ponds }: Open, { market, harbours, nuclei, entries }: Anchors, avenues: readonly { line: readonly Pt[]; width: number }[], pick = false): Works & { picked?: Pt; /** Where the generator put mills. */ ground?: Pt[]; /** And quarries. */ pits?: Pt[] } {
  const docks: Dock[] = [], mills: Mill[] = [], quarries: Dig[] = [], forts: Fort[] = [], calls: Pt[] = [], goals: Pt[] = [], call = (at: Pt, goal: Pt) => { calls.push(at); goals.push(goal) }
  // A road leads to the gate of every monastery, wherever it stands.
  for (const h of halls) if (isPrecinct(h)) { const a = (h.turn * Math.PI) / 180, l = h.size[0] / 2, on = (s: number): Pt => [h.at[0] + Math.cos(a) * s, h.at[1] + Math.sin(a) * s]; call(on(l + 8), on(l + 0.4)) }
  if (!brief.docks && !brief.mills && !brief.quarries && !brief.forts && !pick) return { docks, mills, quarries, forts, calls, goals }
  const built: Shape = join([], ...castles.map(r => grow([r], 14)), ...[...squares, ...yards].map(r => [r]), ...halls.map(h => grow([h.ring], 5)), ...ponds.map(o => grow([o.ring], 4)), ...greens.map(g => g.shape), ...avenues.map(w => band(w.line, w.width + 4, true)), [discOf(market, 30)], ...nuclei.map(n => [discOf(n.at, 22)]), ...entries.map(p => [discOf(p, 22)]), ...harbours.map(h => band([add(h.at, scale(h.out, -30)), h.at], 24, true))), g = site.grid, inside = (p: Pt) => Math.max(Math.abs(p[0]), Math.abs(p[1])) < g.half - 30
  const free = (r: Ring) => areaOf(common([r], built)) < 1 && !roomsOf({ docks, mills, quarries, forts }).some(o => areaOf(common([o], [r])) > 1)
  const dockAt = (p: Pt, wish: number): boolean => {
    const out = outOf(site, p), t = edgeAt(site, p, out)
    if (t === null) return false
    const at = add(p, scale(out, t)), half = DOCK.wide / 2, spot = (x: number, y: number) => place(at, out, x, y), ring = dockRing({ at, out })
    const land = [-DOCK.deep, -30, -20, -12].flatMap(x => [-half, -half / 2, 0, half / 2, half].map(y => spot(x, y))), high = land.map(q => g.read(site.height, q))
    if (!land.every(q => inside(q) && shoreGap(site, q) > 3) || Math.max(...high) - Math.min(...high) > 5) return false
    // Ships are launched here, so there is open water in front of both slips.
    if ([-half / 2, 0, half / 2].some(y => [8, 16, 24, 32].some(x => shoreGap(site, spot(x, y)) > -2)) || !free(ring)) return false
    docks.push({ wish, at, out, ring })
    call(spot(-DOCK.deep - 10, 0), spot(-DOCK.deep + 0.8, 0))
    return true
  }
  brief.docks?.forEach((want, wish) => {
    const shore = landingShore(site, 4).filter(p => dist(p, want) < ASIDE + REACH).sort((a, b) => dist(a, want) - dist(b, want)), reach = shore[0] ? dist(shore[0], want) + ASIDE : 0
    for (const p of shore) {
      if (dist(p, want) > reach) break
      if (dockAt(p, wish)) return
    }
    issues.push({ what: 'dock', reason: tr('there is no level free shore of 46 by 40 m with open water nearby.'), hard: true })
  })
  brief.forts?.forEach((f, wish) => {
    const room = discOf(f.at, f.radius + FORT_ROOM), gap = shoreGap(site, f.at), wet = gap < 0, fail = (reason: string) => issues.push({ what: 'fort', reason, hard: true })
    if (!room.every(inside)) return fail(tr('the place is at the very edge of the map.'))
    if (!free(room)) return fail(tr('there is the castle, a harbour, a square, a street, a shipyard or another building in this place.'))
    const high = room.filter(q => shoreGap(site, q) > 0).map(q => g.read(site.height, q))
    if (high.length && Math.max(...high) - Math.min(...high) > 0.6 * f.radius) return fail(tr('the slope is too steep.'))
    const back = scale(outOf(site, f.at), -1), to = unit(sub(market, f.at)), way = Math.abs(gap) < f.radius + 40 ? back : to, door = add(f.at, scale(way, f.radius + FORT_ROOM + 9))
    forts.push({ ...f, wish, out: way, wet })
    if (shoreGap(site, door) > 12) call(door, add(f.at, scale(way, f.radius + FORT_ROOM - 0.8)))
  })
  const banks = brief.mills?.length || (pick && !brief.mills) ? riverBanks(site) : [], millAt = ({ at, out }: { at: Pt; out: Pt }, wish: number): boolean => {
    const ring = millRing({ at, out }), land = [-MILL.deep, -9, -4].flatMap(x => [-MILL.wide / 2, 0, MILL.wide / 2].map(y => place(at, out, x, y))), high = land.map(q => g.read(site.height, q))
    if (!land.every(q => inside(q) && shoreGap(site, q) > 1 && g.read(site.canal, q) > 1) || Math.max(...high) - Math.min(...high) > 3.4 || Math.min(...high) > 6 || ![2, 5].every(x => { const q = place(at, out, x, 0); return Math.min(shoreGap(site, q), g.read(site.canal, q)) < 0 }) || !free(ring)) return false
    mills.push({ wish, at, out, ring })
    call(place(at, out, -MILL.deep - 8, 0), place(at, out, -MILL.deep + 0.5, 0))
    return true
  }
  brief.mills?.forEach((want, wish) => {
    if (!banks.filter(p => dist(p.at, want) < ASIDE).sort((a, b) => dist(a.at, want) - dist(b.at, want)).some(p => millAt(p, wish))) issues.push({ what: 'mill', reason: tr('there is no gentle free bank of a river or canal 16 m long nearby.'), hard: true })
  })
  const port = pick && !brief.docks && brief.population >= WORKS.dock ? harbours.find(h => atSea(site, h.at)) : undefined
  let picked: Pt | undefined
  if (port) {
    // Noise and fire keep it at the edge of the town, on the side of the market.
    const far = 0.7 * site.R, home = site.parts[g.near(market)], off = (p: Pt) => Math.abs(dist(p, port.at) - far)
    picked = landingShore(site, 4).filter(p => atSea(site, p) && off(p) < 0.8 * far && dist(p, port.at) > 110 && dist(p, market) > 0.35 * site.R && dist(p, market) < 1.6 * site.R && site.parts[g.near(add(p, scale(outOf(site, p), -20)))] === home).sort((a, b) => off(a) - off(b)).find((p, i) => i % 3 === 0 && dockAt(p, 0))
  }
  // By itself a mill stands at the edge of the town, up and down the river. A wall along the water leaves no place for one inside.
  const ground: Pt[] = []
  if (pick && !brief.mills && brief.population >= WORKS.mill) {
    const n = brief.population >= 20000 ? 3 : brief.population >= 8000 ? 2 : 1, r = new Rng(brief.seed, 45), home = site.parts[g.near(market)], full = brief.walls === 'full', [near, far] = full ? [1.2, 1.7] : [0.6, 1.25]
    const good = banks.filter(p => !p.canal && dist(p.at, market) > near * site.R && dist(p.at, market) < far * site.R && site.parts[g.near(add(p.at, scale(p.out, -20)))] === home && harbours.every(h => dist(h.at, p.at) > 80)).map(p => ({ p, k: Math.abs(dist(p.at, market) / site.R - (full ? 1.3 : 0.85)) + r.range(0, 0.35) })).sort((a, b) => a.k - b.k)
    for (const { p } of good) { if (mills.length === n) break; if (mills.every(m => dist(m.at, p.at) > 130) && millAt(p, mills.length)) ground.push([Math.round(p.at[0] * 10) / 10, Math.round(p.at[1] * 10) / 10]) }
  }
  // Stone is dug away from the houses, best where the land rises: there the rock lies bare. Its road comes from the side of the town or from below.
  const pits: Pt[] = [], digAt = (at: Pt, wish: number, far = 0): boolean => {
    const { height } = site, slope: Pt = [g.read(height, [at[0] + 20, at[1]]) - g.read(height, [at[0] - 20, at[1]]), g.read(height, [at[0], at[1] + 20]) - g.read(height, [at[0], at[1] - 20])], steep = Math.hypot(...slope) / 40, home = unit(sub(market, at)), down = steep > 0.05 ? unit(scale(slope, -1)) : home, first = down[0] * home[0] + down[1] * home[1] > -0.3 ? down : home
    for (const out of [first, home]) {
      const ring = quarryRing({ at, out }), all = [-1, -0.5, 0, 0.5, 1].flatMap(x => [-1, -0.5, 0, 0.5, 1].map(y => place(at, out, (x * QUARRY.deep) / 2, (y * QUARRY.wide) / 2))), yard = [0.55, 1].flatMap(x => [-0.9, 0, 0.9].map(y => g.read(height, place(at, out, (x * QUARRY.deep) / 2, (y * QUARRY.wide) / 2))))
      if (!all.every(q => inside(q) && shoreGap(site, q) > 14 && g.read(site.canal, q) > 14 && dist(q, market) > far) || Math.min(...all.map(q => g.read(height, q))) < 2.6 || Math.max(...yard) - Math.min(...yard) > 4 || Math.max(...all.map(q => g.read(height, q))) - Math.min(...yard) > 24 || (site.marsh.length && areaOf(common([ring], site.marsh)) > 1) || !free(ring)) continue
      quarries.push({ wish, at, out, ring })
      call(place(at, out, QUARRY.deep / 2 + 7, 0), place(at, out, QUARRY.deep / 2 - YARD, 0))
      return true
    }
    return false
  }
  brief.quarries?.forEach((want, wish) => {
    if (![0, 15, 30, 45, 60, 75].some(l => (l ? discOf(want, l, 12) : [want]).some(p => digAt([Math.round(p[0]), Math.round(p[1])], wish)))) issues.push({ what: 'quarry', reason: tr('there is no dry free land of 78 by 62 m without a cliff nearby.'), hard: true })
  })
  if (pick && !brief.quarries && brief.population >= WORKS.quarry) {
    const r = new Rng(brief.seed, 49), home = site.parts[g.near(market)], tilt = (p: Pt) => Math.hypot(g.read(site.height, [p[0] + 25, p[1]]) - g.read(site.height, [p[0] - 25, p[1]]), g.read(site.height, [p[0], p[1] + 25]) - g.read(site.height, [p[0], p[1] - 25])) / 50
    const good = [1.45, 1.6, 1.75].flatMap(k => discOf(market, k * site.R, 18)).filter(p => inside(p) && site.parts[g.near(p)] === home && entries.every(e => lineDistance(p, [e, market]) > 60)).map(p => ({ p, k: r.range(0, 0.5) - 5 * Math.min(0.2, tilt(p)) - 0.09 * Math.min(12, g.read(site.height, p)) })).sort((a, b) => a.k - b.k)
    for (const { p } of good) if (digAt([Math.round(p[0]), Math.round(p[1])], 0, 1.18 * site.R)) { pits.push(quarries[0]!.at); break }
  }
  return { docks, mills, quarries, forts, calls, goals, ground, pits, ...(picked ? { picked } : {}) }
}
/** Points along the banks of rivers and canals, wide enough for a wheel, and the way into the water. */
function riverBanks(site: Site): { at: Pt; out: Pt; canal: boolean }[] {
  return site.rivers.filter(r => r.width >= 7).flatMap(({ line, width, canal }) => { const pts = walkLine(line, 4); return pts.flatMap((p, i) => { const d = unit(sub(pts[Math.min(pts.length - 1, i + 2)]!, pts[Math.max(0, i - 2)]!)); return ([1, -1] as const).map(s => { const n: Pt = [-d[1] * s, d[0] * s]; return { at: add(p, scale(n, width / 2)), out: scale(n, -1), canal: !!canal } }) }) }).filter(({ at }) => site.grid.read(site.sea, at) > 30 && site.grid.read(site.cliff, at) < 0.4)
}
const atSea = (site: Site, p: Pt): boolean => site.grid.read(site.sea, p) < 30

/** Lines for the embankments of a large seaside town: its shore on both sides of the landing stages. */
export function pickBanks(site: Site, harbours: readonly { at: Pt }[], town: Shape): Pt[][] {
  const ports = harbours.filter(h => atSea(site, h.at)), reach = Math.max(120, 0.55 * site.R)
  const ok = (p: Pt) => ports.some(h => dist(h.at, p) < reach) && site.grid.read(site.sea, p) < 12 && inShape(add(p, scale(outOf(site, p), -16)), town)
  if (!ports.length) return []
  return site.water.flatMap(r => stretches(r, ok, true)).filter(l => lengthOf(l) >= 60).sort((a, b) => lengthOf(b) - lengthOf(a)).slice(0, 2).map(l => {
    let by = 2, s = simplify(l, by)
    while (s.length > 60) s = simplify(l, by *= 1.5)
    return s
  })
}

/** Without those that a road had to run through, because there was no other way. */
export function clearOf(works: Works, roads: readonly { line: readonly Pt[] }[], issues: Issue[]): Works {
  const crossed = (r: Ring) => roads.some(o => walkLine(o.line, 3).some(q => pointInRing(q, r))), kept = <T extends Dock | Fort>(all: T[], what: 'dock' | 'mill' | 'quarry' | 'fort', ring: (o: T) => Ring): T[] => all.filter(o => { const bad = crossed(ring(o)); if (bad) issues.push({ what, reason: tr('the only road runs through this place.'), hard: true }); return !bad })
  return { ...works, docks: kept(works.docks, 'dock', o => o.ring), mills: kept(works.mills, 'mill', o => o.ring), quarries: kept(works.quarries, 'quarry', o => o.ring), forts: kept(works.forts, 'fort', o => discOf(o.at, o.radius + FORT_ROOM)) }
}

/** Embankments along the drawn shores, the water always to the right. They end where the town wall stands at the water. */
export function layBanks(site: Site, brief: Brief, taken: readonly { line: readonly Pt[]; room: number }[], docks: readonly Dock[]): Pt[][][] {
  if (!brief.embankments) return []
  const shore = landingShore(site, 3)
  return brief.embankments.map(line => {
    const hits = walkLine(line, 3).flatMap(q => { const p = nearest(shore, q, REACH); return p ? [p] : [] })
    if (!hits.length) return []
    const near = (p: Pt) => hits.some(h => Math.abs(h[0] - p[0]) < 9 && dist(h, p) < 9)
    const ok = (p: Pt) => near(p) && site.grid.read(site.cliff, p) < 0.4 && site.grid.read(site.canal, p) > 14 && Math.max(Math.abs(p[0]), Math.abs(p[1])) < site.grid.half - 25 && !taken.some(o => lineDistance(p, o.line) < o.room) && !docks.some(d => pointInRing(p, d.ring) || lineDistance(p, d.ring, true) < 3)
    return site.water.flatMap(ring => stretches(ring, ok, true)).flatMap(raw => {
      if (lengthOf(raw) < 20) return []
      let l = walkLine(soften(simplify(raw, 1.5), 2), 6)
      const m = l.length >> 1, d = unit(sub(l[Math.min(l.length - 1, m + 1)]!, l[m - 1]!))
      if (shoreGap(site, add(l[m]!, [d[1] * 5, -d[0] * 5])) > shoreGap(site, add(l[m]!, [-d[1] * 5, d[0] * 5]))) l = l.reverse()
      const wall = l.map((p, i): Pt => { const e = unit(sub(l[Math.min(l.length - 1, i + 1)]!, l[Math.max(0, i - 1)]!)); return add(p, [e[1] * OUT, -e[0] * OUT]) })
      // A brook is too narrow for it.
      const wet = (o: number) => wall.filter((p, i) => { const e = unit(sub(l[Math.min(l.length - 1, i + 1)]!, l[Math.max(0, i - 1)]!)); return shoreGap(site, add(p, [e[1] * o, -e[0] * o])) < 0 }).length > 0.85 * wall.length
      if (!wet(0) || !wet(8)) return []
      // Where a brook has left a spit, the line cut short would run over it.
      const done = simplify(wall, 0.25), sound = (p: Pt) => shoreGap(site, p) < 2
      return walkLine(done, 2).every(sound) ? [done] : stretches(done, sound).filter(s => lengthOf(s) >= 20)
    })
  })
}

/** A chain from bank to bank. An end at the head of a breakwater or at a fort is held by it. */
export function layChain(site: Site, [from, to]: readonly Pt[], moles: readonly Mole[], forts: readonly Fort[]): Chain | null {
  const shore = landingShore(site, 4)
  const end = (p: Pt, other: Pt): { at: Pt; tower: boolean } => {
    const fort = forts.find(f => dist(f.at, p) < f.radius + 20)
    if (fort) return { at: add(fort.at, scale(unit(sub(other, fort.at)), fort.radius)), tower: false }
    const head = moles.flatMap(m => [m.line[0]!, m.line.at(-1)!]).filter(q => shoreGap(site, q) < 0).find(q => dist(q, p) < 25)
    if (head) return { at: head, tower: false }
    const q = nearest(shore, p, REACH)
    return { at: q ? add(q, scale(outOf(site, q), -3)) : p, tower: true }
  }
  const a = end(from!, to!), b = end(to!, from!), long = dist(a.at, b.at), way = walkLine([a.at, b.at], 4)
  if (long < 20 || long > 420 || way.filter(p => shoreGap(site, p) < 0).length < 0.7 * way.length || way.slice(3, -3).some(p => shoreGap(site, p) > 3)) return null
  return { line: [a.at, b.at], towers: [a.tower, b.tower] }
}

/** Everything wrong with the works, in plain words. */
export function portFaults(site: Site, { docks, mills = [], quarries = [], forts, banks, chains, walls = [] }: { walls?: readonly { line: readonly Pt[] }[]; docks: readonly Dock[]; mills?: readonly Mill[]; quarries?: readonly Dig[]; forts: readonly Fort[]; banks: readonly (readonly Pt[][])[]; chains: readonly Chain[] }, roads: readonly (readonly Pt[])[], town: readonly Ring[]): string[] {
  const out: string[] = []
  for (const d of docks) if (shoreGap(site, place(d.at, d.out, -20, 0)) < 3 || shoreGap(site, place(d.at, d.out, 10, 0)) > 0) out.push('Shipyard away from the water')
  for (const d of mills) if (Math.min(shoreGap(site, place(d.at, d.out, 3, 0)), site.grid.read(site.canal, place(d.at, d.out, 3, 0))) > 1) out.push('Mill away from the water')
  if (mills.some(d => walls.some(w => walkLine(w.line, 4).some(q => pointInRing(q, d.ring))))) out.push('Wall through a mill')
  if (docks.some(d => walls.some(w => walkLine(w.line, 4).some(q => pointInRing(q, d.ring))))) out.push('Wall through a shipyard')
  if (quarries.some(d => walls.some(w => walkLine(w.line, 4).some(q => pointInRing(q, d.ring))))) out.push('Wall through a quarry')
  // The yard of a quarry is there for the carts; only the pit is closed to roads.
  const pits = quarries.map(q => { const back = YARD + 1, b = QUARRY.wide / 2, a = QUARRY.deep / 2; return ([[-a, -b], [a - back, -b], [a - back, b], [-a, b]] as const).map(([x, y]) => place(q.at, q.out, x, y)) })
  if ([...roomsOf({ docks, mills, quarries: [], forts }), ...pits].some(r => roads.some(l => walkLine(l, 4).some(q => pointInRing(q, r) && lineDistance(q, r, true) > 1)))) out.push('Road through a shipyard, mill, quarry or fort')
  for (const r of roomsOf({ docks, mills, quarries, forts })) { if (town.some(h => h.some(q => pointInRing(q, r) && lineDistance(q, r, true) > 1))) out.push('House on a shipyard, by a mill, in a quarry or in a fort') }
  for (const l of banks.flat()) if (walkLine(l, 5).some(p => shoreGap(site, p) > 2.5)) out.push('Quay on land')
  for (const c of chains) if (walkLine(c.line, 5).slice(3, -3).some(p => shoreGap(site, p) > 4)) out.push('Chain over land')
  return out
}
