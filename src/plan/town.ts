import { GATED } from '../core/city.ts'
import type { Suburb } from './villages.ts'
import { isPrecinct } from '../core/halls.ts'
import { towersAlong } from './towers.ts'
import { add, centroid as middle, dist, lerp, lineDistance, pointInRing, nearestOf, scale, unit, type Pt, type Ring } from '../core/geom.ts'
import { noise2, Rng } from '../core/random.ts'
import { marketArea, riverGap, type Anchors, type Nucleus, type Quay } from './anchors.ts'
import { landFor, type Brief } from './brief.ts'
import { forecourt, type Castle } from './castle.ts'
import { blur, contours, travel } from './field.ts'
import { areaOf, band, common, crossings, cut, edgeDistance, grow, inShape, join, lengthOf, pieces, simplify, stretches, walkLine, type Shape } from './poly.ts'
import { isMain, type Road } from './roads.ts'
import { wholeIsles } from './canals.ts'
import { drawnTown } from './outline.ts'
import type { OldWall } from './oldWall.ts'
import { absorb, inTown, type Hall, type Plazas } from './plazas.ts'
import { isMinor, SETBACK, shoreGap, type Site } from './site.ts'
import { overRivers, type WaterGate } from './watergate.ts'

/** Built-up share of every stage. Real cores differ a lot: 6 to 21 per cent of the town after three stages, 15 to 40 after two. */
const sharesOf = (epochs: number, r: Rng): number[] => (epochs === 1 ? [1] : epochs === 2 ? [r.range(0.14, 0.44), 1] : [r.range(0.05, 0.22), r.range(0.34, 0.55), 1])

export interface Gate { at: Pt; /** Unit vector out of the town. */ out: Pt; road: number }
export interface Wall { line: Pt[]; shore: boolean }
export interface Town {
  /** Built-up area of every stage, the oldest first; several outlines while the parts stand apart. The last one is the town now. */
  stages: Shape[]
  /** The way it stretches, in radians. */
  axis: number
  castle: Ring | null
  market: Ring
  /** Squares of the other markets. */
  squares: Ring[]
  halls: Hall[]
  walls: Wall[]
  towers: Pt[]
  gates: Gate[]
  waters: WaterGate[]
  /** Streets on the line of former walls. */
  rings: Pt[][]
  suburbs: Suburb[]
  /** Number of the nucleus each cell of the map belongs to. */
  owner: Uint8Array
  /** Of the stage before, if the brief leaves it standing. */
  old?: OldWall | null
}

/** The town spreads from its nuclei as far as people walk: faster along roads, slower uphill. */
function spread(site: Site, nucleus: Nucleus, { market, castle, harbours, nuclei }: Anchors, paved: Uint8Array, seed: number, bridged: boolean): Float32Array {
  const { grid: g, height, sea, R } = site, main = nucleus.at === market
  const rough = g.make((x, y) => 0.75 + 0.55 * noise2(x / (R * 0.5) + 9, y / (R * 0.5) + 9, seed * 5 + 1))
  const sources: [number, number][] = [[g.near(nucleus.at), 0]]
  // Without parts of their own the harbour and the castle draw the main one towards them.
  const quay = (h: Quay) => sources.push([g.near(add(h.at, scale(h.out, -14))), 0.35 * dist(h.at, nucleus.at)])
  if (main && harbours[0] && !nuclei.some(n => n.kind === 'harbour')) quay(harbours[0])
  // Other harbours belong to the part next to them.
  for (const h of harbours.slice(1)) { const near = nuclei.reduce((a, b) => (dist(b.at, h.at) < dist(a.at, h.at) ? b : a)); if (near === nucleus && near.kind !== 'harbour') quay(h) }
  if (main && castle && !nuclei.some(n => n.kind === 'castle') && site.shores[g.near(castle.at)] === site.shores[g.near(market)] && !site.rivers.some(o => crossings([castle.at, market], o.line).length)) sources.push([g.near(castle.at), 0.5 * dist(castle.at, market)])
  // A river that closes the town in keeps it there.
  const over = site.land.river === 'loop' || site.land.river === 'fork' ? 7 : 0.8
  const steep = site.land.relief === 'ridge' ? 0.15 : 0.2
  return travel(g, sources, (a, b, l) => {
    if (sea[b]! < 0) return Infinity
    const road = paved[a] && paved[b]
    // Over a ravine one goes by its bridge, or down and up again.
    if (site.gully && site.gully[b]! < 0) return l * (road ? 1.1 : 4)
    // A canal is dug where the town wants it.
    if (height[b]! < 0 && site.canal[b]! < site.stream[b]!) return l * 1.2
    if (height[b]! < 0) return l * (road ? over : bridged ? 9 : 40)
    return l * rough[b]! * (road ? 0.8 : 1) * Math.min(9, 1 + ((height[b]! - height[a]!) / l / steep) ** 2)
  }).cost
}

export function buildTown(site: Site, anchors: Anchors, roads: readonly Road[], brief: Brief, keep: Castle | null, plazas: Plazas, unbuilt: Shape = [], docks: readonly Ring[] = [], /** Castles besides the main one. */ more: readonly (Castle & { keep: Ring })[] = [], /** Without tongues as thin as a wall. */ blunt = false): Town {
  const before = { lines: roads.map(o => o.line), issues: [...anchors.issues] }
  const { grid: g, R, sea, firm, streams } = site, { market: heart, nuclei } = anchors
  const dry = g.make((_x, _y, k) => (sea[k]! > 0 && site.stream[k]! > 0 ? 1 : 0))
  const castle = keep?.ring ?? null, drawn = brief.outline ? drawnTown(site, brief.outline) : null, outside = !drawn && brief.walls !== 'none' && brief.population >= 1500 ? 0.09 : 0
  const paved = new Uint8Array(g.size)
  for (const r of roads) for (const p of walkLine(r.line, g.cell * 0.5)) paved[g.near(p)] = 1
  const ways = nuclei.map(n => spread(site, n, anchors, paved, brief.seed, brief.bridges?.length !== 0)), owner = new Uint8Array(g.size)

  // Towns stretch along the shore, the river or the main road; few are round.
  const ra = new Rng(brief.seed, 17), first = roads.find(r => r.kind === 'trade')?.line[0] ?? [1, 0], along = brief.axis ?? (site.land.sea !== 'none' ? site.facing + Math.PI / 2 : site.rivers.length && site.land.river !== 'loop' ? site.facing : Math.atan2(first[1] - heart[1], first[0] - heart[0]))
  const longer = ra.range(1, 1.75), ax = Math.cos(along), ay = Math.sin(along)

  /** How long it takes to reach every cell from the nearest part that exists at this stage; a bigger part grows faster. */
  const reachAt = (stage: number): Float32Array => {
    const parts = nuclei.map((n, i) => ({ n, i })).filter(({ n }) => n.stage <= stage).map(({ n, i }) => {
      // Every stage leans to some side: better soil, a landlord who sold his fields, or just a habit.
      const r = new Rng(brief.seed, 9, n.id ? n.id * 10 + brief.epochs - stage : brief.epochs - stage), lean = r.range(0, Math.PI * 2), pull = r.range(0.25, 0.55)
      return { way: ways[i]!, i, at: n.at, lx: Math.cos(lean) * pull, ly: Math.sin(lean) * pull, speed: 1 / Math.sqrt(n.share), size: 0.2 * R * Math.sqrt(n.share) }
    })
    return g.make((x, y, k) => {
      let best = Infinity
      for (const p of parts) { const u = x - p.at[0], v = y - p.at[1], l = u * u + v * v + 1, q = (u * ax + v * ay) ** 2 / l, t = p.way[k]! * p.speed * Math.sqrt(q / longer + (1 - q) * longer) * (1 - (u * p.lx + v * p.ly) / (Math.sqrt(l) + p.size)); if (t < best) { best = t; owner[k] = p.i } }
      return best
    })
  }
  /** Separate parts of a shape that belong to the town: with a nucleus inside or big enough on their own. */
  const ownParts = (s: Shape, stage: number, least = 0.14): Shape => { const all = pieces(s), sum = all.reduce((a, p) => a + areaOf([p[0]!]), 0); return all.filter(p => nuclei.some(n => n.stage <= stage && inShape(n.at, [p[0]!])) || areaOf([p[0]!]) > Math.max(400, least * sum)).map(p => p[0]!) }
  /** Outline of what lies within `limit` of the nuclei, on a field already smoothed for a town of this size. */
  const outline = (soft: Float32Array, limit: number, scaleBy: number, stage: number): Shape => {
    const shape = contour(soft, limit, scaleBy, stage)
    return site.canals.length ? ownParts(wholeIsles(site, shape, land => nuclei.some(n => n.stage <= stage && inShape(n.at, land))), stage, 1) : shape
  }
  const contour = (soft: Float32Array, limit: number, scaleBy: number, stage: number): Shape => {
    const s = contours(g, soft, -limit)
    // People build walls in straight runs, so the outline has long sides.
    let shape = common(s.map(q => simplify(q, 0.035 * scaleBy, true)).filter(q => q.length > 2), firm)
    shape = pieces(shape).filter(p => nuclei.some(n => n.stage <= stage && inShape(n.at, [p[0]!]))).map(p => p[0]!)
    // A wall is dear, so it runs straight past a waist instead of following it, unless the slopes there are too steep to build on.
    const waist = (site.land.relief === 'ridge' ? 0.05 : 0.4) * scaleBy
    shape = pieces(common(grow(grow(shape, waist), -waist), firm)).filter(p => nuclei.some(n => n.stage <= stage && inShape(n.at, [p[0]!]))).map(p => p[0]!)
    // What lies behind the town, cut off by water, belongs to it as well.
    const behind = pieces(cut(firm, join(shape, streams))).filter(p => !alone(p) && areaOf(p) < (site.land.river === 'loop' ? 0.2 : 0.08) * Math.PI * scaleBy ** 2 && !p.some(q => q.some(([x, y]) => Math.max(Math.abs(x), Math.abs(y)) > g.half - 3 * g.cell)))
    if (behind.length) shape = ownParts(grow(grow(join(shape, ...behind), 0.6), -0.6), stage, 0)
    if (!streams.length) return shape
    // A few houses across the river are a bridgehead, not a part of the town.
    const sides = pieces(cut(shape, streams)), all = sides.reduce((a, b) => a + areaOf(b), 0), small = sides.filter(b => areaOf(b) < 0.14 * all && !nuclei.some(n => n.stage <= stage && inShape(n.at, b)))
    // Behind a narrow stream there is always room for them.
    if (site.land.river === 'stream') return shape
    const kept = join(...sides.filter(b => !small.includes(b))), half = Math.max(...site.rivers.filter(o => !o.canal && !isMinor(o)).map(o => o.width)) / 2 + SETBACK + 2
    // The river belongs to the town only where it has the town on both sides.
    return ownParts(kept.length ? join(kept, common(common(grow(grow(kept, half), -half), streams), shape)) : shape, stage, 0.02)
  }
  /** A road that leaves the town only for a moment stays inside. */
  const hold = (s: Shape): Shape => {
    let out = s
    for (const { line } of roads) {
      const pts = walkLine(line, 5), away = pts.map(p => !inShape(p, s))
      for (let i = 1; i < pts.length; i++) {
        if (!away[i] || away[i - 1]) continue
        let k = i
        while (k < pts.length && away[k]) k++
        if (k < pts.length && (k - i) * 5 < 0.3 * R) out = join(out, common(band(pts.slice(i - 1, k + 1), 60, true), firm))
        i = k
      }
    }
    return out === s ? s : ownParts(out, brief.epochs)
  }
  /** An island where no part of the town grows. */
  const empty = site.isles.filter(o => o.land >= 0 && !nuclei.some(n => (o.river < 0 ? site.shores : site.parts)[g.near(n.at)] === o.land))
  const alone = (p: Shape) => empty.some(o => p[0]!.some(q => (o.river < 0 ? site.shores : site.parts)[g.near(q)] === o.land))
  const solid = (s: Shape) => areaOf(cut(s, bare)), bare = unbuilt.length ? join(site.banks, unbuilt) : site.banks, target = drawn?.length ? solid(drawn) : landFor(brief) * 1e4
  /** Finds how far the town reaches when it covers this many square metres. */
  const cover = (area: number, stage: number, far = 3.6): Shape => {
    const reach = reachAt(stage)
    // Smoothing suits the size of one part, not of all of them together.
    const all = nuclei.filter(n => n.stage <= stage), size = Math.sqrt(area / Math.PI), one = size * Math.sqrt(1 / all.reduce((s, n) => s + n.share, 0))
    // Far places count as equally far, or one unreachable corner would bend the outline.
    const cap = far * size, soft = blur(g, reach.map(t => -Math.min(t, cap)), dry, 0.16 * one, -cap)
    let low = 0, high = cap, best: Shape = [], near = Infinity
    for (let i = 0; i < 13; i++) { const mid = (low + high) / 2, s = outline(soft, mid, one, stage), a = solid(s), off = Math.abs(a - area); if (off < near) { near = off; best = s } if (off < 0.02 * area) break; if (a > area) high = mid; else low = mid }
    // Shut in between two rivers and the sea, a town goes over the water for the land it lacks.
    if (far < 10 && !drawn && near > 0.25 * area && solid(best) < area) { const more = cover(area, stage, far * 1.7); if (Math.abs(solid(more) - area) < near) return more }
    return best
  }
  const shares = sharesOf(brief.epochs, new Rng(brief.seed, 16)), last = shares.length
  if (drawn?.length) reachAt(last)
  const wanted = [...plazas.squares, ...plazas.yards]
  /** Squares and the houses around them belong to the town when they touch it. */
  const withPlazas = (s: Shape): Shape => (wanted.length ? pieces(common(join(s, grow(wanted, 30)), firm)).map(p => p[0]!).filter(r => areaOf(common([r], s)) > 1) : s)
  const now = drawn?.length ? drawn : withPlazas(hold(cover(target * (1 - outside), last))), castles = [...(castle ? [castle] : []), ...more.map(c => c.ring)]
  // A castle whose gate looks into the town belongs to it, together with the place in front of the gate.
  const whole = [...(keep ? [{ ...keep, at: anchors.castle!.at }] : []), ...more.map(c => ({ ...c, at: middle(c.keep) }))].reduce((town, c) => {
    const court = [forecourt(c)], facing = areaOf(common(court, town)) > 1
    if (!facing && !(inShape(c.at, join(town, grown(c.ring, 30))) && areaOf(common(town, [c.ring])) > 0.15 * areaOf([c.ring]))) return town
    const all = join(town, [c.ring], facing ? common(grow(court, 12), firm) : [])
    return drawn ? pieces(all).map(p => p[0]!) : ownParts(all, last)
  }, now)
  const rough = aroundPrecincts(besideStreets(whole, roads, firm), plazas.halls.filter(isPrecinct).map(h => h.ring), firm), settled = blunt ? ownParts(grow(grow(rough, -2), 2), last, 0) : rough
  trim(site, roads, settled, brief.walls !== 'none', brief)
  const { town: withCastle, waters } = brief.walls === 'none' ? { town: settled, waters: [] } : overRivers(site, settled, roads, castle, docks)
  // The owners of the land today, not of an older stage counted later.
  const today = owner.slice(), stages: Shape[] = [withCastle]
  for (let s = last - 1; s >= 1; s--) stages.unshift(ownParts(common(cover(target * shares[s - 1]!, s), stages[0]!), s, 0.05))
  const own = wanted.length ? inTown(plazas, withCastle, brief.walls !== 'none', anchors.issues) : plazas, open = [...own.squares], yards = [...own.yards], around = open.findIndex(r => inShape(heart, [r]))
  const market = absorb(absorb(around >= 0 ? open.splice(around, 1)[0]! : marketRing(site, heart, roads, brief.seed, marketArea(brief), anchors.castles.map(c => c.ring)), open), yards), squares: Ring[] = open.map(r => absorb(r, yards))
  for (const n of nuclei.slice(1)) {
    if (n.kind !== 'market' || squares.some(r => inShape(n.at, [r]))) continue
    const ring = marketRing(site, n.at, roads, brief.seed + 31 * n.id, marketArea(brief) * Math.min(0.8, 0.35 + 0.5 * n.share))
    // A square has houses all around it.
    if (areaOf(cut(grow([ring], 6), withCastle)) < 1 && !areaOf(common([ring], join([market], ...squares.map(s => [s]), ...castles.map(c => [c]))))) squares.push(absorb(ring, yards))
  }
  squares.push(...yards)

  const walls: Wall[] = [], gates: Gate[] = [], towers: Pt[] = [], rings: Pt[][] = []
  const onShore = (p: Pt) => g.read(sea, p) < g.read(site.cliff, p) * 17 + SETBACK + 6 || riverGap(site, p) < SETBACK + 6, inRiver = (p: Pt) => riverGap(site, p) < 4, atCastle = (p: Pt) => castles.some(c => lineDistance(p, c, true) < 3 || inShape(p, [c]))
  /** Ships are launched through a gap in the wall. */
  const atDock = (p: Pt, room = 11) => docks.some(r => inShape(p, [r]) || lineDistance(p, r, true) < room)
  const onRun = (p: Pt, a: Pt, b: Pt) => lineDistance(p, [a, b]) < 0.3
  /** Over the river the wall goes on arches or not at all, and next to it straight to the tower on the bank. */
  const atGate = (p: Pt): 'wall' | 'open' | null => { for (const w of waters) { if (w.arches && onRun(p, w.a, w.b)) return 'wall'; const a = onRun(p, w.from, w.a), b = onRun(p, w.b, w.to); if (a || b) return (a ? w.openA : w.openB) && brief.walls !== 'full' ? 'open' : 'wall'; if (onRun(p, w.a, w.b)) return 'open' } return null }
  const standsAs = (p: Pt): 'land' | 'shore' | null => { const k = atGate(p); return k ? (k === 'wall' ? 'land' : null) : inRiver(p) || atCastle(p) || atDock(p) ? null : onShore(p) ? 'shore' : 'land' }
  /** The wall goes on over the bank, so that nobody walks around its end. */
  const toWater = (p: Pt): Pt[] => {
    if (atGate(p)) return []
    const d = 8, v = (x: number, y: number) => shoreGap(site, [p[0] + x, p[1] + y]), gap = v(0, 0)
    if (gap > 60 || atCastle(p)) return []
    const to = unit([v(-d, 0) - v(d, 0), v(0, -d) - v(0, d)])
    for (let t = 0; t < 70; t += 2) if (shoreGap(site, add(p, scale(to, t))) < 0) return walkLine([p, add(p, scale(to, t))], 3).some(q => atDock(q, 9)) ? [] : [add(p, scale(to, t))]
    return []
  }
  if (brief.walls !== 'none') {
   for (const ring of withCastle) {
    // An open part never had a wall.
    const inside = nuclei.filter(n => inShape(n.at, [ring]))
    if (inside.length && inside.every(n => n.open)) continue
    const parts = [false, true].flatMap(shore => (shore && brief.walls !== 'full' ? [] : stretches(ring, p => standsAs(p) === (shore ? 'shore' : 'land'), true).map(line => ({ line, shore }))))
    /** On its way to the water a wall ends at another one that it meets. */
    const upTo = (p: Pt, own: Pt[]): Pt[] => toWater(p).map(q => parts.filter(o => o.line !== own).flatMap(o => crossings([p, q], o.line)).map(h => h.at).sort((a, b) => dist(a, p) - dist(b, p))[0] ?? q)
    /** Where the next part of the same wall begins. */
    const next = (p: Pt, own: Pt[]): Pt | undefined => parts.filter(o => o.line !== own).flatMap(o => [o.line[0]!, o.line.at(-1)!]).find(q => dist(p, q) < 3)
    for (const { line, shore } of parts) {
      const a = next(line[0]!, line), b = next(line.at(-1)!, line)
      if (lengthOf(line) > 12 || (a && b)) walls.push({ line: shore ? line : [...(a ? [a] : upTo(line[0]!, line)), ...line, ...(b ? [b] : upTo(line.at(-1)!, line))], shore })
    }
    roads.forEach((road, i) => {
      if (!isMain(road)) return
      for (const h of crossings(road.line, ring, true)) {
        // An open quay needs no gate, a bridge does.
        if (atCastle(h.at) || inRiver(h.at) || atGate(h.at) === 'open' || (road.kind === 'harbour' && onShore(h.at) && brief.walls !== 'full')) continue
        const a = road.line[Math.floor(h.a)]!, b = road.line[Math.floor(h.a) + 1]!, d = unit([a[0] - b[0], a[1] - b[1]]), out = inShape(add(h.at, scale(d, 4)), withCastle) ? scale(d, -1) : d
        if (!gates.some(o => dist(o.at, h.at) < 45)) gates.push({ at: h.at, out, road: i })
      }
    })
   }
    // The end of a wall on the bank may cross a road that runs along the water.
    roads.forEach((road, i) => { if (isMain(road)) for (const w of walls) for (const h of crossings(road.line, w.line)) if (!gates.some(o => dist(o.at, h.at) < 45)) { const a = road.line[Math.floor(h.a)]!, b = road.line[Math.floor(h.a) + 1]!, d = unit([a[0] - b[0], a[1] - b[1]]); gates.push({ at: h.at, out: inShape(add(h.at, scale(d, 12)), withCastle) ? scale(d, -1) : d, road: i }) } })
    const round = walls.reduce((s, w) => s + lengthOf(w.line), 0), step = (brief.population > 25000 ? 80 : round > 3000 ? 62 : 46) * (brief.towers === 'few' ? 2 : brief.towers === 'dense' ? 0.62 : 1)
    for (const w of waters) for (const p of [w.a, w.b]) if (!gates.some(o => dist(o.at, p) < 18)) towers.push(p)
    if (brief.towers !== 'none') for (const w of walls) for (const p of towersAlong(w.line, w.shore ? step * 1.7 : step, [...gates.map(o => o.at), ...waters.flatMap(o => [o.a, o.b])])) if (!towers.some(t => dist(t, p) < step * 0.45) && !waters.some(w => Math.min(dist(w.a, p), dist(w.b, p)) < 32) && !gates.some(o => dist(o.at, p) < 18)) towers.push(p)
    // The former wall became a street. Where it meets the new one, or the shore, there was nothing to rebuild.
    for (const s of stages.slice(0, -1)) for (const old of s) for (const line of stretches(old, p => !onShore(p) && riverGap(site, p) > SETBACK + 3 && !atCastle(p) && edgeDistance(p, withCastle) > 45 && lineDistance(p, market, true) > 14 && !wanted.some(r => inShape(p, [r]) || lineDistance(p, r, true) < 14) && !rings.some(o => lineDistance(p, o) < 40), true)) if (lengthOf(line) >= Math.min(110, 0.28 * R)) rings.push(line)
  }
  // Both sides of a thin tongue have a wall, and the two run into each other: the town is laid out once more without it.
  if (!blunt && !drawn && walls.some((w, i) => walls.slice(i + 1).some(o => wallsCross(w.line, o.line).length))) {
    roads.forEach((o, i) => { o.line = before.lines[i]! })
    anchors.issues = before.issues
    return buildTown(site, anchors, roads, brief, keep, plazas, unbuilt, docks, more, true)
  }
  return { stages, axis: along, castle, market, squares, halls: own.halls, walls, towers, gates, waters, rings, owner: today, suburbs: outside && !brief.suburbs ? suburbs(site, withCastle, gates, roads, target - solid(withCastle)).map(shape => ({ shape })) : [] }
}

/** Where two walls cross; they may meet at their ends. */
export const wallsCross = (a: readonly Pt[], b: readonly Pt[]): Pt[] => crossings(a, b).map(h => h.at).filter(p => [a[0]!, a.at(-1)!, b[0]!, b.at(-1)!].every(q => dist(q, p) > 1))

/** A monastery is either wholly inside the town, with a street along its wall, or wholly outside. Beside an arena no narrow tongue of the town stays behind. */
function aroundPrecincts(town: Shape, rings: readonly Ring[], firm: Shape): Shape {
  let out = town
  const clear = (s: Shape, r: Ring): Shape => (areaOf([r]) < 9000 ? s : cut(s, common(cut(s, grow(grow(s, -20), 20.5)), grow([r], 60))))
  for (const r of rings) { const share = areaOf(common([r], out)) / areaOf([r]); if (share > 0.5) out = pieces(join(out, common(grow([r], 16), firm))).map(p => p[0]!); else if (areaOf(common(grow([r], 14), out)) > 1) out = pieces(clear(cut(out, grow([r], 14)), r)).sort((a, b) => areaOf(b) - areaOf(a)).filter((p, i) => !i || areaOf(p) > 2500).map(p => p[0]!) }
  return out
}

/** A main street on the very edge of the town lies inside it: its houses and the wall stand behind it. */
function besideStreets(town: Shape, roads: readonly Road[], firm: Shape): Shape {
  const edge = nearestOf(town.map(line => ({ line, width: 0, closed: true })))
  const strips = roads.filter(r => r.kind === 'avenue').flatMap(r => stretches(r.line, p => edge(...p) < 24).filter(l => lengthOf(l) > 70)).map(l => band(l, 48, true))
  if (!strips.length) return town
  return pieces(common(grow(grow(join(town, common(join(...strips), grow(town, 36))), 0.6), -0.6), firm)).map(p => p[0]!).filter(r => areaOf(common([r], town)) > 1)
}
/** Main streets end with the town or in front of its gate, unless another road goes on from there, they leave the map or lead to a suburb or a village of the brief. */
function trim({ grid: g, bank }: Site, roads: readonly Road[], town: Shape, walls: boolean, { suburbs = [], villages = [], greens = [] }: Brief): void {
  const land = [...suburbs, ...greens.filter(o => GATED.has(o.kind))].map(o => o.line), homes = (p: Pt) => land.some(l => pointInRing(p, l)) || villages.some(o => dist(o.at, p) < 60)
  const out: Pt[] = []
  for (const r of roads) {
    if (r.kind !== 'avenue') continue
    for (const last of [false, true]) {
      const line = last ? [...r.line].reverse() : r.line, pts = walkLine(line, 3), first = pts.findIndex(p => inShape(p, town))
      if (first < 1 || Math.max(Math.abs(pts[0]![0]), Math.abs(pts[0]![1])) > g.half - 40) continue
      const joins = (p: Pt) => roads.some(o => o !== r && (lineDistance(p, o.line) < 1.6 || Math.min(dist(o.line[0]!, p), dist(o.line.at(-1)!, p)) < 2.5))
      const beyond = pts.findIndex((p, i) => i < first && homes(p))
      if (beyond >= 0) {
        // The end in the fields behind the houses goes away as well, up to a road that goes on from it.
        const on = pts.findIndex((p, i) => i < beyond && joins(p)), from = on < 0 ? beyond : on
        if (from > 1) { const rest = simplify(pts.slice(from), 0.2); r.line = last ? rest.reverse() : rest }
        continue
      }
      // The strip of a river inside the town is no place to end either.
      const sound = (p: Pt) => g.read(bank, p) > 4, dry = pts.findIndex((p, i) => i >= first && sound(p)), home = dry < 0 ? pts.length : dry
      const met = pts.findIndex((p, i) => i < home && joins(p))
      // Streets that meet on a bridge keep the bridge.
      let from = met < 0 ? home : Math.max(0, pts.findLastIndex((p, i) => i <= met && sound(p)))
      // A street drawn on past a walled border leaves through a gate, with a piece of road before it.
      if (walls && met < 0 && from === first && from >= 14 && pts.slice(from - 9, from).every(sound) && !out.some(o => dist(o, pts[from]!) < 70)) { out.push(pts[from]!); from -= 9 }
      if (from < 1 || from > pts.length - 6) continue
      const rest = simplify(pts.slice(from), 0.2)
      r.line = last ? rest.reverse() : rest
    }
  }
}

const grown = (ring: Ring, by: number): Shape => [ring.map((p): Pt => { const c = ring.reduce((s, q): Pt => [s[0] + q[0] / ring.length, s[1] + q[1] / ring.length], [0, 0] as Pt); return add(p, scale(unit([p[0] - c[0], p[1] - c[1]]), by)) })]
/** A square of slightly uneven sides along the main road, or a wide market street. */
function marketRing(site: Site, at: Pt, roads: readonly Road[], seed: number, size: number, castles: readonly Ring[] = []): Ring {
  const r = new Rng(seed, 6), main = roads.find(o => dist(o.line.at(-1)!, at) < 1)?.line ?? roads.map(o => [...o.line].reverse()).find(l => dist(l.at(-1)!, at) < 1), back = main ? walkLine(main, 5).at(-9) ?? main[0]! : add(at, [1, 0])
  const long = r.chance(0.28) ? r.range(2.6, 3.8) : r.range(1, 1.7), d = unit([back[0] - at[0], back[1] - at[1]]), n: Pt = [-d[1], d[0]]
  for (let k = 1; ; k *= 0.88) {
    const a = (Math.sqrt(size * long) / 2) * k, b = (Math.sqrt(size / long) / 2) * k, rr = new Rng(seed, 7), wob = () => rr.range(0.86, 1.12)
    const ring = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]): Pt => add(at, add(scale(d, x * a * wob()), scale(n, y * b * wob()))))
    if (k > 0.3 && (site.canals.length && areaOf(common([ring], site.canals)) > 0 || castles.length && areaOf(common([ring], join([], ...castles.map(c => grow([c], 9))))) > 0)) continue
    if (k < 0.3 || ring.every((p, i) => { const q = lerp(p, ring[(i + 1) % 4]!, 0.5); return [p, q].every(o => site.grid.read(site.sea, o) > SETBACK + 12 && riverGap(site, o) > SETBACK + (site.canal[site.grid.near(o)]! < site.stream[site.grid.near(o)]! ? 1 : 10)) })) return ring
  }
}

/** Houses along the roads in front of the gates. */
function suburbs(site: Site, town: Shape, gates: readonly Gate[], roads: readonly Road[], area: number): Shape[] {
  const ways = gates.filter(o => roads[o.road]!.kind === 'trade'), wide = 76, long = Math.min(0.75 * site.R, area / Math.max(1, ways.length) / wide)
  if (long < 40) return []
  const taken: Shape[] = [], out: Shape[] = []
  for (const { at, road } of ways) {
    const { line } = roads[road]!, pts = walkLine(line, 4), k = pts.reduce((b, p, i) => (dist(p, at) < dist(pts[b]!, at) ? i : b), 0), part = pts.slice(Math.max(0, k - Math.round(long / 4)), k + 1)
    if (part.length < 8) continue
    // Wide at the gate, thin at the end.
    const n = part.length - 1, left: Pt[] = [], right: Pt[] = []
    part.forEach((p, i) => { const q = part[Math.min(n, i + 1)]!, o = part[Math.max(0, i - 1)]!, d = unit([q[0] - o[0], q[1] - o[1]]), w = (wide / 2) * (0.55 + 0.6 * (i / n)); left.push(add(p, [-d[1] * w, d[0] * w])); right.push(add(p, [d[1] * w, -d[0] * w])) })
    const ring = simplify([...right, ...left.reverse()], 1.5, true)
    let s = common(join([ring]), site.firm)
    s = cut(s, join(town, ...taken, site.banks))
    s = pieces(s).filter(p => areaOf(p) > 900).flat()
    if (s.length) { out.push(s); taken.push(s) }
  }
  return out
}
