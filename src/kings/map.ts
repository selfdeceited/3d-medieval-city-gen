import { tr } from '../core/lang.ts'
import type { Bridge, Gate, Line, WallCircuit } from '../core/city.ts'
import { bounds, centroid, dist, inWater, lineDistance, pointInRing, scale, signedArea, sub, unit, type Box, type Pt, type Ring } from '../core/geom.ts'
import type { Ward } from '../core/wards.ts'
import type { OwnMap } from '../core/ownMap.ts'
import type { Ground } from '../core/paving.ts'
import { bodyRadius } from '../core/crowns.ts'
import { Run } from '../plan/passage.ts'
import { areaOf, common, crossings, cut, grow, join, lengthOf, simplify, walkLine, type Shape } from '../plan/poly.ts'
import { garlandsOf } from './garlands.ts'
import { frontOf, lookup } from './houses.ts'
import { isBush, isSnag, oldWallsOf, poolsOf, thingsOf } from './things.ts'
import { KingsError, readKings, RISE, UNIT, type Item, type Kings, type Path } from './read.ts'
import { crowned } from './turrets.ts'

/** Land without a terrace, metres above the water. */
const SHORE = 1.6
/** Land around the drawing that is shown as well, and the grid of heights, metres. */
const AROUND = 240, CELL = 3
/** Half of the opening for a gate. */
const PASSAGE = 5

/** Water that ends this near to the border of the drawing was meant to go on, metres. */
const BRIM = 45

const counter = (r: readonly Pt[]): Ring => (signedArea(r) < 0 ? [...r].reverse() : r)
const boxRing = (b: Box): Ring => [[b.minX, b.minY], [b.maxX, b.minY], [b.maxX, b.maxY], [b.minX, b.maxY]]
const grown = (b: Box, by: number): Box => ({ minX: b.minX - by, minY: b.minY - by, maxX: b.maxX + by, maxY: b.maxY + by })
const widthOf = (p: Path, usual: number): number => { const own = p.knots.flatMap(k => (k.width ? [k.width] : [])); return (own.length ? own.reduce((a, b) => a + b, 0) / own.length : p.width ?? usual) * UNIT }

/** The roads of Canvas of Kings by their letters: a cart road, dense paving, scattered cobbles, gravel, a footpath and two ruts. `wide` is the usual width in units, which the file only multiplies; `trail` is one that never is a main road. */
const ROADS: Record<string, { wide: number; ground: Ground; trail?: true }> = {
  a: { wide: 0.85, ground: { paving: 'earth', blend: 0.5 } }, b: { wide: 0.8, ground: { paving: 'setts', blend: 0.1 } }, c: { wide: 1, ground: { paving: 'cobble', blend: 0.6 } },
  e: { wide: 0.45, ground: { paving: 'gravel', blend: 0.45 }, trail: true }, f: { wide: 0.45, ground: { paving: 'earth', blend: 0.4 }, trail: true }, g: { wide: 0.4, ground: { paving: 'earth', blend: 0.7 }, trail: true },
}
const roadOf = (p: Path) => ROADS[p.look ?? '']
const roadWidth = (p: Path): number => widthOf(p, 1) * (roadOf(p)?.wide ?? 0.9)

/** Land raised in steps: the highest plot over a point wins, as it does on the drawing. */
interface Terrace { ring: Ring; z: number; cliffs: boolean }
function terraces({ paths }: Kings): Terrace[] {
  return paths.filter(p => p.closed && p.up > 0.2 && !/^(ocean|lake|wall|roof)/.test(p.kind) && !/^stone_wall|^palisade|^fence|^road/.test(p.kind)).map(p => ({ ring: counter(p.line), z: p.up * RISE, cliffs: p.cliffs })).filter(t => t.ring.length > 2 && signedArea(t.ring) > 220)
}
const whole = (p: Path): Pt[] => (p.closed ? [...p.line, p.line[0]!] : p.line)
const smooth = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x) }
/** A road climbs a cliff over so many metres for each metre of height. */
const CLIMB = 3.4
/** The most of a list within so many places to each side, or the least. */
const spread = (v: readonly number[], by: number, of: (...n: number[]) => number): number[] => v.map((_, i) => of(...v.slice(Math.max(0, i - by), i + by + 1)))
/** A road that comes to a cliff: its line in steps of a metre and a half and the heights it should have. It passes over a short dent in the edge, cuts through a short spur, and climbs the rest evenly. */
function gradeOf(line: readonly Pt[], level: (p: Pt) => number): { run: Run; z: number[]; step: number } | null {
  const run = new Run(line), n = Math.max(1, Math.round(run.length / 1.5)), step = run.length / n, land = Array.from({ length: n + 1 }, (_, i) => level(run.point(i * step))), jump = Math.max(...land.slice(1).map((v, i) => Math.abs(v - land[i]!)))
  if (jump < 1.6) return null
  const half = Math.max(2, Math.round((jump * CLIMB) / 2 / step)), dent = Math.round(half / 2)
  const flat = spread(spread(spread(spread(land, dent, Math.max), dent, Math.min), dent, Math.min), dent, Math.max)
  return { run, step, z: flat.map((_, i) => { const w = Math.min(half, Math.max(2, Math.min(i, n - i))), part = flat.slice(Math.max(0, i - w), i + w + 1); return part.reduce((a, b) => a + b, 0) / part.length }) }
}
/** Heights over the water. A plot with cliffs ends at once, one without them over a slope. */
function landOf(k: Kings, box: Box, stairs: readonly Stair[], homes: readonly Ring[]): OwnMap['given']['land'] {
  const all = terraces(k).map(t => { const skirt = Math.max(13, t.z * 2.2); return { ...t, skirt, box: grown(bounds([t.ring]), skirt + 1) } }), x0 = box.minX, y0 = box.minY, nx = Math.ceil((box.maxX - x0) / CELL) + 1, ny = Math.ceil((box.maxY - y0) / CELL) + 1, heights = new Float32Array(nx * ny).fill(SHORE)
  for (const { ring, z, cliffs, skirt, box: b } of all) for (let j = Math.max(0, Math.ceil((b.minY - y0) / CELL)); j < ny && y0 + j * CELL <= b.maxY; j++) for (let i = Math.max(0, Math.ceil((b.minX - x0) / CELL)); i < nx && x0 + i * CELL <= b.maxX; i++) {
    const p: Pt = [x0 + i * CELL, y0 + j * CELL], in_ = pointInRing(p, ring), n = j * nx + i, h = in_ ? z : cliffs ? 0 : z * smooth(1 - lineDistance(p, ring, true) / skirt)
    if (SHORE + h > heights[n]!) heights[n] = SHORE + h
  }
  /** Calls for every node of the grid in a box. */
  const each = (b: Box, f: (p: Pt, n: number) => void) => { for (let j = Math.max(0, Math.ceil((b.minY - y0) / CELL)); j < ny && y0 + j * CELL <= b.maxY; j++) for (let i = Math.max(0, Math.ceil((b.minX - x0) / CELL)); i < nx && x0 + i * CELL <= b.maxX; i++) f([x0 + i * CELL, y0 + j * CELL], j * nx + i) }
  const cliffs = all.filter(t => t.cliffs)
  if (cliffs.length) {
    // A wall along the edge of a cliff stands on the cliff, not half in the air.
    for (const w of k.paths.filter(p => /^(stone_wall|palisade)_|^roof_stone_wall/.test(p.kind))) for (const q of walkLine(whole(w), 2)) for (const t of cliffs) {
      if (!pointInRing(q, t.ring) && lineDistance(q, t.ring, true) > 6) continue
      each(grown(bounds([[q]]), 5), (p, n) => { if (dist(p, q) < 5) heights[n] = Math.max(heights[n]!, SHORE + t.z) })
    }
    // A house at the edge stands either above or below, as its middle does.
    for (const ring of homes) {
      const c = centroid(ring), near = cliffs.filter(t => c[0] > t.box.minX && c[0] < t.box.maxX && c[1] > t.box.minY && c[1] < t.box.maxY && lineDistance(c, t.ring, true) < 40)
      if (!near.length) continue
      const mine = SHORE + Math.max(0, ...all.map(t => (pointInRing(c, t.ring) ? t.z : t.cliffs ? 0 : t.z * smooth(1 - lineDistance(c, t.ring, true) / t.skirt))))
      each(grown(bounds([ring]), 2.4), (p, n) => { if (pointInRing(p, ring) || lineDistance(p, ring, true) < 2.4) heights[n] = mine })
    }
  }
  // Stairs are cut into the edge of a terrace: between their ends the land rises evenly.
  const bare = heights.slice(), at = (p: Pt) => bare[Math.max(0, Math.min(ny - 1, Math.round((p[1] - y0) / CELL))) * nx + Math.max(0, Math.min(nx - 1, Math.round((p[0] - x0) / CELL)))]!
  if (cliffs.length) for (const p of k.paths.filter(p => p.kind.startsWith('road') && p.line.length > 1).sort((a, b) => lengthOf(a.line) - lengthOf(b.line))) {
    const g = gradeOf(p.line, at), reach = roadWidth(p) / 2 + CELL * 0.6
    if (g) each(grown(bounds([p.line]), reach), (q, n) => { const { s, d } = g.run.near(q), i = Math.round(s / g.step); if (d < reach && [-3, 0, 3].some(o => Math.abs(at(g.run.point(s + o * 1.5)) - g.z[i]!) > 0.4) && !homes.some(h => pointInRing(q, h))) heights[n] = g.z[i]! })
  }
  for (const s of stairs) {
    const run = new Run(s.line), a = at(s.line[0]!), b = at(s.line.at(-1)!), reach = s.width / 2 + CELL * 0.7, c = grown(bounds([s.line]), reach)
    if (Math.abs(a - b) < 1) continue
    for (let j = Math.max(0, Math.ceil((c.minY - y0) / CELL)); j < ny && y0 + j * CELL <= c.maxY; j++) for (let i = Math.max(0, Math.ceil((c.minX - x0) / CELL)); i < nx && x0 + i * CELL <= c.maxX; i++) {
      const { s: along, d } = run.near([x0 + i * CELL, y0 + j * CELL])
      if (d < reach) heights[j * nx + i] = a + ((b - a) * along) / run.length
    }
  }
  return { x0, y0, cell: CELL, nx, ny, heights }
}

/** Paving, walls and houses laid over the sea stand on an island of their own. */
function dryIn(sea: Shape, k: Kings, homes: readonly Ring[]): Ring[] {
  if (!sea.length) return []
  const paved = k.paths.filter(p => p.closed && p.line.length > 2 && /^(stones|paving_stones|market|wood$|stone_wall)/.test(p.kind)).map(p => grow([counter(p.line)], p.kind === 'wood' ? 1.5 : 4)), over = [...paved, ...homes.map(h => grow([h], 5))].map(s => common(s, sea)).filter(s => areaOf(s) > 12)
  return over.length ? cut(sea, simplifyAll(grow(join(...over), 0.5))).filter(r => r.length > 2 && Math.abs(signedArea(r)) > 80) : [...sea]
}
const simplifyAll = (s: Shape): Shape => s.map(r => simplify(r, 0.6, true)).filter(r => r.length > 2)

interface Stair { line: Pt[]; width: number }
/** Stairs, made long enough for the step that they climb: on the drawing they are often a mere sign. */
function stairsOf(k: Kings): Stair[] {
  const all = terraces(k), at = (p: Pt) => Math.max(0, ...all.filter(t => pointInRing(p, t.ring)).map(t => t.z))
  return k.paths.filter(p => p.kind.startsWith('stairs')).map(p => {
    const width = Math.max(2.4, Math.min(12, widthOf(p, 0.55))), a = p.line[0]!, b = p.line.at(-1)!, d = unit(sub(b, a)), step = Math.max(...walkLine(p.line, 2).map(at), at([b[0] + d[0] * 4, b[1] + d[1] * 4]), at([a[0] - d[0] * 4, a[1] - d[1] * 4])) - Math.min(at([a[0] - d[0] * 4, a[1] - d[1] * 4]), at([b[0] + d[0] * 4, b[1] + d[1] * 4])), want = step * 1.35 + 4, more = Math.max(0, want - lengthOf(p.line)) / 2
    return { width, line: more > 0.5 ? [[a[0] - d[0] * more, a[1] - d[1] * more], ...p.line, [b[0] + d[0] * more, b[1] + d[1] * more]] : p.line }
  })
}

/** Lines with sharp ends and tiny steps make poor streets. */
const eased = (l: readonly Pt[]): Pt[] => simplify(l, 0.35).filter((p, i, all) => !i || dist(p, all[i - 1]!) > 0.1)

const TOWER: Record<string, number> = { stone_wall_1: 4.2, stone_wall_2: 4.75, stone_wall_3: 3.6, stone_wall_4: 3.1, palisade_1: 2.6, palisade_2: 2.6 }
/** Walls and palisades with their towers, and gates where a road goes through. */
function circuitsOf(k: Kings, ways: readonly Line[]): WallCircuit[] {
  return k.paths.filter(p => /^(stone_wall|palisade)_|^roof_stone_wall/.test(p.kind)).flatMap((p): WallCircuit[] => {
    const wood = p.kind.startsWith('palisade'), pts = [...p.line]
    if (pts.length < 2 || lengthOf(pts, p.closed) < 5) return []
    // A closed one starts far from any road, so that no gate falls on the seam.
    if (p.closed) { const free = pts.map(q => Math.min(1e6, ...ways.map(w => lineDistance(q, w.pts)))), i = free.indexOf(Math.max(...free)); pts.push(...pts.splice(0, i)); pts.push(pts[0]!) }
    const run = new Run(pts), radius = TOWER[p.kind], around = signedArea(p.line), small = p.closed && Math.abs(around) < 9000, out: WallCircuit = { role: small && !wood ? 'citadel' : 'city', width: wood ? 5 : small ? 5.8 : 7, spans: [], towers: [], gates: [], ...(radius ? { slim: radius } : {}), ...(wood ? { wood: true as const } : {}) }
    const cuts: { s: number; gate: Gate }[] = []
    for (const w of ways) for (const h of crossings(run.line, w.pts)) {
      const i = Math.floor(h.a), s = run.at[i]! + (h.a - i) * (run.at[i + 1]! - run.at[i]!)
      if (s < PASSAGE + 1 || s > run.length - PASSAGE - 1 || cuts.some(c => Math.abs(c.s - s) < 2 * PASSAGE + 8)) continue
      const a = run.point(s - PASSAGE), b = run.point(s + PASSAGE), along = unit(sub(b, a)), off: Pt = [along[1], -along[0]], pos = run.point(s), test: Pt = [pos[0] + off[0] * 6, pos[1] + off[1] * 6]
      cuts.push({ s, gate: { pos, dir: p.closed && pointInRing(test, p.line) ? scale(off, -1) : off, jambs: [a, b], roadWidth: Math.max(4, Math.min(7, w.width)) } })
    }
    out.gates = cuts.map(c => c.gate)
    const inside = (s: number, by: number) => cuts.some(c => Math.abs(c.s - s) < by)
    if (radius) for (const q of p.knots) if (q.tower) { const { s, d } = run.near(q.at); if (d < 1 && !inside(s, PASSAGE + radius + 3) && out.towers.every(t => dist(t, q.at) > radius * 1.6)) out.towers.push(q.at) }
    const stops = [...run.at, ...cuts.flatMap(c => [c.s - PASSAGE, c.s + PASSAGE])].filter(s => !inside(s, PASSAGE - 0.1)).sort((a, b) => a - b)
    for (let i = 1; i < stops.length; i++) { const a = stops[i - 1]!, b = stops[i]!; if (b - a > 0.4 && !inside((a + b) / 2, PASSAGE - 0.1)) out.spans.push([run.point(a), run.point(b)]) }
    return out.spans.length ? [out] : []
  })
}

/** Solid parts of a castle: a closed wall filled with stone, with towers at its corners. */
function keepsOf(k: Kings, walls: readonly WallCircuit[]): WallCircuit[] {
  const done = walls.flatMap(w => w.towers)
  return k.paths.filter(p => p.kind === 'wall' && p.closed && p.line.length > 2).flatMap((p): WallCircuit[] => {
    const [solid] = grow([counter(p.line)], 1.5).map(r => simplify(r, 0.4, true)).sort((a, b) => signedArea(b) - signedArea(a))
    if (!solid || solid.length < 3 || signedArea(solid) < 60) return []
    const towers = p.knots.filter(q => q.tower && done.every(t => dist(t, q.at) > 5)).map(q => q.at)
    done.push(...towers)
    return [{ role: 'citadel', width: 3, spans: solid.map((a, i) => [a, solid[(i + 1) % solid.length]!] as const), towers, gates: [], slim: 4.75, solid }]
  })
}

/** Towers put on the map one by one, by their size. Where a wall already has a tower, there is no second one. */
function towersOf(k: Kings, walls: readonly WallCircuit[], taken: ReadonlySet<Item>): WallCircuit[] {
  const groups = new Map<string, WallCircuit>(), done = walls.flatMap(w => w.towers)
  for (const o of k.items) {
    const m = /^wall_stone_tower_([abc])(_[bcd])?|^palisade_wood_(tower)/.exec(o.kind)
    if (!m || taken.has(o)) continue
    // A letter at the end is a roof; without it the tower is open.
    const wood = !!m[3], r = Math.round((wood ? 2.6 : { a: 4.2, b: 4.75, c: 3.6 }[m[1] as 'a' | 'b' | 'c']) * o.long * 2) / 2, square = m[1] === 'c', crown = square ? (m[2] ? 'peak' : 'square') : m[2] ? 'cone' : undefined, turn = square ? Math.round((((o.turn % 90) + 90) % 90) * (Math.PI / 180) * 20) / 20 : undefined, key = `${wood} ${r} ${crown} ${turn}`
    // A roof drawn over a tower of the wall belongs to it.
    const under = crown && crown !== 'square' ? walls.find(w => w.towers.some(t => dist(t, o.at) < r * 0.6)) : undefined
    let at = o.at
    if (under) { const i = under.towers.findIndex(t => dist(t, o.at) < r * 0.6); at = under.towers[i]!; under.towers.splice(i, 1); done.splice(done.indexOf(at), 1) }
    if (done.some(t => dist(t, at) < r * 1.6)) continue
    done.push(at)
    const c: WallCircuit = groups.get(key) ?? { role: 'citadel', width: wood ? 5 : 5.8, spans: [], towers: [], gates: [], slim: Math.max(1.5, Math.min(12, r)), ...(wood ? { wood: true as const } : {}), ...(crown ? { crown } : {}), ...(turn === undefined ? {} : { turn }) }
    c.towers.push(at)
    groups.set(key, c)
  }
  return [...groups.values()]
}

const WARDS: Record<string, readonly [string, Ward]> = { craftmen: [tr('Craftsmen’s quarter'), 'craft'], merchants: [tr('Merchants’ quarter'), 'merchant'], farmers: [tr('Farmers’ quarter'), 'plain'] }

/** Surfaces as Canvas of Kings paints them: cobbles melt into the ground and roads run over them, slabs keep closer to their edge, a deck of boards ends at once. */
const GROUNDS: Record<string, Ground> = { stones: { paving: 'cobble', blend: 0.6, roads: true }, paving_stones: { paving: 'flags', blend: 0.35 }, wood: { paving: 'planks', blend: 0 } }

/** Turns a map of Canvas of Kings into a map of ours, with every house, wall and tree where its author put it. */
export function mapOfKings(text: string, name: string): OwnMap {
  const k = readKings(text), { homes, turrets, taken } = crowned(k), of = (test: RegExp) => k.paths.filter(p => test.test(p.kind))
  if (!homes.length) throw new KingsError(tr('There are no houses on this map.'))
  const trees = k.items.filter(o => /^tree_|^fir tree/.test(o.kind)).map(o => o.at)
  // The drawing ends where its last houses, roads and trees are: the sea and lone birds go further.
  const drawn = grown(bounds([...homes.map(h => h.ring), ...of(/^(road|stone_wall|palisade|fence|quay|bridge|forest|field)/).map(p => p.line), ...(trees.length ? [trees] : [])]), 12), land = grown(drawn, AROUND)
  // The border of the drawing is no shore: water that reaches it goes on far behind it. A bay that ends before it stays a bay.
  const edge = (v: number, lo: number, hi: number, least: number, most: number) => (v <= lo + 0.05 && lo <= least + BRIM ? lo - 6000 : v >= hi - 0.05 && hi >= most - BRIM ? hi + 6000 : v)
  const open = of(/^ocean/).filter(p => p.closed && p.line.length > 2).flatMap(p => { const own = bounds([p.line]), b: Box = { minX: Math.max(drawn.minX, own.minX), minY: Math.max(drawn.minY, own.minY), maxX: Math.min(drawn.maxX, own.maxX), maxY: Math.min(drawn.maxY, own.maxY) }; return common([counter(p.line)], [boxRing(b)]).map(r => simplify(r, 0.8, true).map(([x, y]): Pt => [edge(x, b.minX, b.maxX, drawn.minX, drawn.maxX), edge(y, b.minY, b.maxY, drawn.minY, drawn.maxY)])) }).filter(r => r.length > 2), seas = dryIn(open, k, homes.map(h => h.ring))
  const lakes = [...of(/^lake/).filter(p => p.closed && p.line.length > 2).map(p => simplify(counter(p.line), 0.6, true)), ...poolsOf(k)]
  const rivers: Line[] = of(/^river/).filter(p => p.line.length > 1).map(p => ({ pts: eased(p.line), width: Math.max(4, Math.min(120, widthOf(p, 3))) }))
  const stairs = stairsOf(k), roads = of(/^road/).filter(p => p.line.length > 1 && lengthOf(p.line) > 3).map(p => ({ pts: eased(p.line), width: Math.max(1.8, Math.min(16, roadWidth(p))), kind: roadOf(p) })).filter(l => l.pts.length > 1)
  const main = (l: (typeof roads)[number]) => !l.kind?.trail && (lengthOf(l.pts) > 90 || l.width > 6.4), high = roads.filter(main), low = roads.filter(l => !main(l)), highs = high.map(({ pts, width }): Line => ({ pts, width }))
  const lanes = [...low.map(({ pts, width }): Line => ({ pts, width, foot: width < 3.6 })), ...stairs.map(s => ({ pts: eased(s.line), width: s.width, foot: true })).filter(l => l.pts.length > 1)], surfaces = [...high, ...low].map(l => l.kind?.ground ?? null)
  const floors = of(/^(stones|paving_stones|market|wood)$/).filter(p => p.closed).map(p => ({ ring: simplify(counter(p.line), 0.4, true), ground: GROUNDS[p.kind] ?? null })).filter(({ ring: r }) => r.length > 2 && signedArea(r) > 60), squares = floors.map(f => f.ring)
  const quarters = k.paths.filter(p => p.closed && WARDS[p.kind]).map(p => ({ name: WARDS[p.kind]![0], ward: WARDS[p.kind]![1], ring: counter(p.line) }))
  const all = lookup(homes.map(h => h.ring)), streets = [...roads, ...squares.map(r => ({ pts: [...r, r[0]!], width: 0 }))].map(l => ({ ...l, box: grown(bounds([l.pts]), 40) }))
  const way = (p: Pt) => streets.reduce((m, l) => (p[0] > l.box.minX && p[0] < l.box.maxX && p[1] > l.box.minY && p[1] < l.box.maxY ? Math.min(m, lineDistance(p, l.pts) - l.width / 2) : m), Infinity)
  // No door opens over a cliff. Platforms of a castle count as higher than the land.
  const steps = terraces(k).filter(t => t.cliffs), paved = k.paths.filter(p => p.kind === 'wall' && p.closed), levelAt = (p: Pt, spare = 0) => (paved.some(b => pointInRing(p, b.line) || (spare && lineDistance(p, b.line, true) < spare)) ? 1000 : Math.max(0, ...steps.filter(t => pointInRing(p, t.ring)).map(t => t.z)))
  const wet = (p: Pt) => inWater(p, seas) || lakes.some(r => pointInRing(p, r)) || rivers.some(r => lineDistance(p, r.pts) < r.width / 2), things = thingsOf(k, p => all.find(p), wet), plants = (test: typeof isBush) => k.items.filter(o => test(o) && !wet(o.at) && !paved.some(p => pointInRing(o.at, p.line))).map(o => o.at)
  const garlands = garlandsOf(k), market = of(/^market/)[0], town = homes.map(h => centroid(h.ring)), median = (i: 0 | 1) => town.map(c => c[i]).sort((a, b) => a - b)[town.length >> 1]!, centre: Pt = market ? centroid(market.line) : [median(0), median(1)]
  const bridges: Bridge[] = of(/^bridge/).filter(p => p.line.length > 1 && lengthOf(p.line) > 3).map(p => { const a = p.line[0]!, b = p.line.at(-1)!, d = unit(sub(b, a)); return { path: [[a[0] - d[0] * 2, a[1] - d[1] * 2], ...p.line.slice(1, -1), [b[0] + d[0] * 2, b[1] + d[1] * 2]], width: Math.max(3.5, Math.min(14, widthOf(p, 1.1))), kind: 'road' } })
  // A jetty with corners is made of straight ones that overlap by half of their width.
  const piers: Line[] = of(/^quay/).filter(p => p.line.length > 1).flatMap(p => { const line = simplify(p.line, 0.8), width = Math.max(2.4, Math.min(6.4, widthOf(p, 0.55))); return line.slice(1).map((b, i): Line => { const over = inWater(b, seas) && inWater(line[i]!, seas); const a = line[i]!, d = unit(sub(b, a)), more = (at: number) => (at > 0 && at < line.length - 1 ? width / 2 : 0); return { pts: [[a[0] - d[0] * more(i), a[1] - d[1] * more(i)], [b[0] + d[0] * more(i + 1), b[1] + d[1] * more(i + 1)]], width, ...(over ? { over: true as const } : {}) } }) }).filter(l => dist(l.pts[0]!, l.pts[1]!) > 3)
  const lone = turrets.filter(t => t.whole), lines = circuitsOf(k, [...roads, ...stairs.map(s => ({ pts: s.line, width: s.width }))]), keeps = keepsOf(k, lines), ringed = [...lines, ...keeps].map(w => ({ ...w, towers: w.towers.filter(t => lone.every(l => dist(l.at, t) > bodyRadius(l))) })), engines = k.items.filter(o => /^ballista/.test(o.kind)), walls = [...ringed, ...towersOf(k, ringed, taken)].map((w): WallCircuit => {
    // An engine on a tower needs an open top.
    const manned = w.towers.filter(t => engines.some(e => dist(e.at, t) < (w.slim ?? 4) * 0.8))
    return manned.length ? { ...w, looks: manned.map(at => ({ at, roof: 'open' })) } : w
  }), rings = of(/^stone_wall/).filter(p => p.closed && Math.abs(signedArea(p.line)) > 9000).map(p => ({ ring: counter(p.line), width: 7 }))
  return {
    name, version: '', roadWidth: 6, riverWidth: Math.max(5, ...rivers.map(r => r.width)), wallThickness: 7, towerRadius: 6.4,
    roads: highs, walls: rings, rivers, planks: piers, buildings: homes.map(h => h.ring), prisms: [], squares, greens: [], fields: of(/^field/).filter(p => p.closed && !trees.some(t => pointInRing(t, p.line))).map(p => simplify(counter(p.line), 0.6, true)).filter(r => r.length > 2 && signedArea(r) > 60), trees, districts: quarters, water: seas,
    given: {
      roles: homes.map(() => 'house'), fronts: homes.map(h => { const own = levelAt(centroid(h.ring), 3); return frontOf(h.ring, all, p => way(p) + (Math.abs(levelAt(p) - own) > 1.5 ? 25 : 0)) }), homes: town.map(c => quarters.findIndex(q => pointInRing(c, q.ring))), makes: homes.map(h => h.make), ...(turrets.length ? { turrets } : {}), ...(garlands.length ? { garlands } : {}), drawn: boxRing(drawn), things, bushes: plants(isBush), snags: plants(isSnag),
      ...(floors.some(f => f.ground) ? { grounds: floors.map(f => f.ground) } : {}), ...(surfaces.some(Boolean) ? { surfaces } : {}), lanes, yards: [], closes: [], fences: [...of(/^(fence|hedge)/).filter(p => p.line.length > 1).map(p => ({ pts: p.closed ? [...p.line, p.line[0]!] : p.line, stone: false, ...(p.kind.startsWith('hedge') ? { kind: 'hedge' as const } : {}) })), ...oldWallsOf(k).map(pts => ({ pts, stone: true }))], circuits: walls, bridges, piers, citadel: null, ...(lakes.length ? { ponds: lakes } : {}), centre, land: landOf(k, land, stairs, homes.map(h => h.ring)),
    },
  }
}
