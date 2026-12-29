import { tr } from '../core/lang.ts'
import { add, dist, lineDistance, nearestOf, pointInRing, scale, unit, type Pt } from '../core/geom.ts'
import { noise2, Rng } from '../core/random.ts'
import { backwaterOf, banksOf, bedOf, brookOf, cutRavines, gullyOf, sideGullies, type Gully } from './brooks.ts'
import { leftBehind } from './oxbows.ts'
import { landFor, landOf, SHARE, sideAngle, type Backwater, type Brief, type Isle, type Land, type NucleusWish, type Oxbow, type Ravine, type Ridge, type Side, type Size } from './brief.ts'
import { contours, Grid, regions } from './field.ts'
import { risesOf, type Rise } from './hills.ts'
import { areaOf, band, cut, grow, inShape, join, lengthOf, pieces, simplify, soften, through, walkLine, type Shape } from './poly.ts'

export interface River { line: Pt[]; width: number; /** Dug through the town, which grows over it. */ canal?: true; /** A canal with no other bridges than those of the brief. */ given?: true; /** Height of the steep banks on both sides. */ banks?: number; /** A backwater, joined to a river. */ still?: true; /** Runs on the floor of a ravine. */ brook?: true }
/** Small waters beside the rivers. They part no town, and nobody needs a bridge of the brief over them. */
export const isMinor = (o: River): boolean => !!o.still || !!o.brook
/** An island that has found its water. */
export interface Holm extends Required<Isle> { /** Number of the course it parts, -1 in the sea. */ river: number; /** Number of the lesser arm among `rivers`. */ arm: number; /** Number of its dry land: among `shores` in the sea, among `parts` in a river. */ land: number }

/** The land before the town. Heights are metres above the sea or the river. */
export interface Site {
  land: Land
  grid: Grid
  /** Radius of a round town of this population. */
  R: number
  /** The same for the town the land was made for, and the way round it lies. */
  ground: number
  hand: 1 | -1
  roomy: number | undefined
  height: Float32Array
  /** Metres to the sea, negative in it; a big number when there is none. */
  sea: Float32Array
  /** 0 on a beach, 1 where the shore is a cliff. */
  cliff: Float32Array
  /** Every arm on its own: an island parts a river in two. */
  rivers: River[]
  /** The rivers as they would be without islands. */
  courses: River[]
  isles: Holm[]
  /** Islands of the brief that found no place, and why. */
  lost: string[]
  /** The same for the backwaters. */
  stray: string[]
  gullies: Gully[]
  /** Metres to the edge of a ravine, negative inside; null without one. */
  gully: Float32Array | null
  /** Ravines and sides of hills too steep for a house. Walls and roads may cross them. */
  rough: Shape
  /** What the land brings along, from the brief or by itself: a mountain ridge, and what lies beside a winding river or one in a ravine. */
  brooks: { ridges: readonly Ridge[]; ravines: Ravine[]; oxbows: Oxbow[]; backwaters: Backwater[] }
  /** Metres to the nearest bank, negative in a river; a big number when there is none. */
  bank: Float32Array
  /** The same for the rivers alone and for the canals alone. */
  stream: Float32Array
  canal: Float32Array
  /** The rivers and canals with their banks, where nobody builds. */
  banks: Shape
  /** The same for the rivers alone and for the canals alone. */
  streams: Shape
  canals: Shape
  /** Building land between the canals, shut in by water on all sides. */
  plots: Shape[]
  /** Direction towards the sea or along the river. */
  facing: number
  water: Shape
  /** Number of the dry land a cell belongs to, -1 in water: `shores` end at the sea, `parts` at rivers as well. */
  shores: Int32Array
  parts: Int32Array
  /** Land where one can build: away from the shore and from the edge of a cliff, and not in a marsh. */
  firm: Shape
  /** Wet land, away from everything that has to stand dry. */
  marsh: Shape
  /** 1 in the cells of the marsh, null without one. */
  bog: Uint8Array | null
}

/** How near a marsh may come to a place of the town, in metres. The castle has its own measure. */
export const NEAR = { market: 45, nucleus: 40, harbour: 30 }
/** Whether a marsh comes nearer to a point than this. */
export const marshNear = (marsh: Shape, p: Pt, room: number): boolean => marsh.length > 0 && (inShape(p, marsh) || marsh.some(r => lineDistance(p, r, true) < room))
/** Dry ground a castle needs around its middle. */
export const castleRoom = (s: Size): number => castleRadius(s) * 1.3 + glacis(s) + 14

const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** The smaller of two distances without a sharp corner. */
const melt = (a: number, b: number, k: number) => { const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / k)); return b * (1 - h) + a * h - k * h * (1 - h) }
const bump = (d: number, wide: number) => Math.exp(-((d / wide) ** 2))
const NO_WATER = 1e5
export const SETBACK = 9, CLIFF_SETBACK = 26
/** The same beside a canal: room for a street. */
export const QUAY = 7
/** A river this wide parts the town. */
export const isWide = (r: River, R: number): boolean => r.width > 0.2 * R

/** Metres to any water. */
export const shoreGap = (s: Site, p: Pt): number => Math.min(s.grid.read(s.sea, p), s.grid.read(s.bank, p))
/** Water that carries boats. */
export const hasQuay = (s: Site): boolean => s.land.sea !== 'none' || s.rivers.some(r => r.width > 15 && !r.canal && !r.still)

/** Which way round the land lies, so that a side named in the brief gets the hill or the bank it needs. */
function handOf(brief: Brief, land: Land, facing: number): 1 | -1 | null {
  const asked: [number, number][] = [], side = (s: Side) => Math.sin(sideAngle(s) - facing)
  for (const p of brief.pins) if (p.what === 'castle' && p.side && land.relief !== 'flat') asked.push([side(p.side), land.relief === 'heights' ? -1 : 1])
  for (const n of brief.nuclei ?? []) if (n.across && n.side) asked.push([side(n.side), land.sea === 'horn' ? 1 : -1])
  const sum = asked.reduce((s, [v, k]) => s + v * k, 0)
  return Math.abs(sum) < 0.3 ? null : sum > 0 ? 1 : -1
}

type Field = (u: number, v: number) => number
interface Sea { far: Field; cliff: Field; /** What the shore adds to the height, given the distance to the sea and the cliff there. */ rise: (u: number, v: number, d: number, steep: number) => number; /** Where a river falls in and the way it comes. */ mouth: Pt[] }

/** How far a part that stands apart is from the market, in the radii of both together: towns stretch up to a third beyond them. */
export const APART = [1.65, 2.1] as const
/** Radii of the main town and of the largest part apart from it, in radii of a round town of the whole size. */
export function extents(brief: Brief): [number, number] {
  const share = (n: NucleusWish, i: number) => n.share ?? (i ? SHARE[n.kind] : 1), all = brief.nuclei ?? [], sum = all.reduce((s, n, i) => s + share(n, i), 0) || 1, off = all.slice(1).flatMap((n, i) => (n.apart ? [share(n, i + 1)] : []))
  return [Math.sqrt((sum - off.reduce((a, b) => a + b, 0)) / sum), Math.sqrt(Math.max(0, ...off) / sum)]
}
/** The usual half of the map: so many radii of the town, and so many metres of land around. */
const HALF = 2.1, AROUND = 180
/** Land for suburbs and villages that lie further out than the usual map. A draft keeps the map it was made on. */
function roomAround(brief: Brief, town: number): number | undefined {
  const usual = roomFor(brief), outer = brief.ground ? [] : [...(brief.suburbs ?? []).flatMap(o => o.line), ...(brief.villages ?? []).map(o => o.at)]
  if (!outer.length) return usual
  const need = (Math.max(...outer.map(p => Math.max(Math.abs(p[0]), Math.abs(p[1])))) + 100 - AROUND) / town
  return need > (usual ?? HALF) ? Math.min(6, need) : usual
}
/** Half of the map in radii of the town when some part stands apart: the farthest place of the largest one has to fit. */
function roomFor(brief: Brief): number | undefined {
  if (brief.roomy) return brief.roomy === true ? 3 : brief.roomy
  // A town with a given border needs land around it, wherever it lies.
  const drawn = [...(brief.outline ?? []), ...(brief.castles ?? []).map(c => c.line)]
  if (drawn.length) { const far = Math.max(...drawn.flat().map(p => Math.max(Math.abs(p[0]), Math.abs(p[1])))) / (brief.ground ?? Math.sqrt((landFor(brief) * 1e4) / Math.PI)); if (far > 1.6) return Math.min(6, far + 0.5) }
  if (!brief.nuclei?.some(n => n.apart)) return landOf(brief).sea === 'isle' ? 2.6 : undefined
  const [main, off] = extents(brief)
  return Math.max(3, APART[1] * (main + off) + 1.4 * off)
}

/** Every place is made in its own axes: u towards the sea or down the river, v to the left. The three parts, sea, rivers and relief, know nothing about each other. */
export function makeSite(brief: Brief): Site {
  const { seed } = brief, wanted = landOf(brief), town = Math.sqrt((landFor(brief) * 1e4) / Math.PI), R = brief.ground ?? town, roomy = roomAround(brief, town), grid = new Grid(R * (roomy ?? HALF) + AROUND, Math.max(3.5, Math.min(18, R / 60)))
  const r = new Rng(seed, 1), facing = brief.facing ? sideAngle(brief.facing) : r.range(0, Math.PI * 2), c = Math.cos(facing), s = Math.sin(facing), flip = brief.hand ?? handOf(brief, wanted, facing) ?? (r.chance(0.5) ? 1 : -1), tall = Math.min(1, R / 420)
  const own = (x: number, y: number): Pt => [x * c + y * s, y * c - x * s], world = ([u, v]: Pt): Pt => [u * c - v * s, u * s + v * c]
  const n = (u: number, v: number, size: number, k: number) => noise2(u / size + 50, v / size + 50, seed * 7 + k) * 2 - 1
  const reach = grid.half * 1.6

  const ridges = brief.ridges ?? (wanted.relief === 'range' ? [naturalRidge(new Rng(seed, 13), R, flip, world)] : []), rises = risesOf({ ...brief, ridges })
  const sea = brief.seas?.length ? drawnSea(brief.seas, brief.hills ?? [], rises, world, n) : makeSea(wanted.sea, new Rng(seed, 11), R, flip, tall, n)
  const natural = makeRivers(wanted, new Rng(seed, 12), R, flip, tall, reach, sea, brief.widths).map((o): River => ({ width: Math.round(o.width), line: soften(o.line, 1).map(world), ...(o.banks ? { banks: o.banks } : {}) }))
  // The distance to a line changes evenly, so a third of the points is enough.
  const rare = new Grid(grid.half, grid.cell * 3), toBank = (list: readonly River[]): Float32Array => {
    const shapes = list.map(o => rare.make(nearestOf([o])))
    if (!shapes.length) return new Float32Array(grid.size).fill(NO_WATER)
    const near = shapes[0]!.map((_, k) => Math.min(...shapes.map(o => o[k]!)))
    return grid.make((x, y) => rare.read(near, [x, y]))
  }
  const open = (p: Pt) => (sea ? sea.far(...own(...p)) : NO_WATER), mine = makeIsles(brief, wanted, { R, facing, grid, open, courses: brief.rivers ? ownRivers(brief.rivers, grid.half, p => open(p) < 0) : natural })
  // What small waters bring along: ravines with their streams and quiet arms.
  const near = (p: Pt) => Math.max(Math.abs(p[0]), Math.abs(p[1])) < grid.half - 60, wild = !brief.rivers && !brief.seas?.length ? wanted.river : 'none', left = wild === 'winding' && natural[0] ? leftBehind(natural[0], R, new Rng(seed, 15), (p, room) => near(p) && open(p) > room + 20) : null
  const brooks = { ridges, ravines: brief.ravines ?? (wild === 'ravine' && natural[0] ? sideRavines(natural[0], new Rng(seed, 14), R, near) : []), oxbows: brief.oxbows ?? left?.oxbows ?? [], backwaters: brief.backwaters ?? left?.backwaters ?? [] }, stray: string[] = []
  const quiet = brooks.backwaters.flatMap(o => { const b = backwaterOf(o, mine.rivers); if (typeof b === 'string') { stray.push(b); return [] } return b })
  // Sun, wind and snow wear the slopes of one side of the world more than the others; which one differs from land to land.
  const worn = new Rng(seed, 16).range(0, Math.PI * 2), face: Pt = [Math.cos(worn), Math.sin(worn)], own2 = brooks.ravines.map((o, i) => gullyOf({ ...o, width: Math.max(o.width, 2.8 * grid.cell) }, i, mine.rivers, open, grid.half, face))
  const gullies: Gully[] = [...mine.courses.filter(o => o.banks).map(o => banksOf(o, face)), ...own2, ...own2.flatMap(g => sideGullies(g, seed, 2.4 * grid.cell))], springs = gullies.filter(g => g.wish >= 0 && g.water).map(brookOf), main = [...mine.rivers, ...quiet]
  const { isles, lost } = mine, dug = dig(brief.canals ?? [], mine.rivers, open), courses = [...mine.courses, ...dug], rivers = [...main, ...springs, ...dug], calm = toBank(main), stream = springs.length ? toBank([...main, ...springs]) : calm, canal = !dug.length ? toBank(dug) : grid.make(nearestOf(dug)), bank = dug.length ? stream.map((d, k) => Math.min(d, canal[k]!)) : stream, tame = !springs.length ? bank : dug.length ? calm.map((d, k) => Math.min(d, canal[k]!)) : calm, changed = !!brief.rivers || mine.rivers.length > mine.courses.length || quiet.length + springs.length > 0, bed = changed ? toBank(natural) : stream
  const land = brief.rivers ? { ...wanted, river: kindOf(mine.courses, wanted.river) } : wanted
  const far = sea ? grid.make((x, y) => mine.raise([x, y], sea.far(...own(x, y)))) : new Float32Array(grid.size).fill(NO_WATER), steep = sea ? grid.make((x, y) => sea.cliff(...own(x, y))) : new Float32Array(grid.size)

  // The hills stay where the first river left them, whatever is done to it later.
  const relief = makeRelief(wanted, new Rng(seed, 13), R, flip, tall, n, natural.length ? natural[0]!.line.map(p => own(...p)) : null)
  // The even rise behind a strait stands in for hills where none were asked for.
  const plainStrait = wanted.sea === 'strait' || wanted.sea === 'horn'
  const bare = grid.make((x, y, k) => {
    if (far[k]! < 0) return Math.max(-14, far[k]! * 0.12)
    if (bank[k]! < 0) return Math.max(-4, bank[k]! * 0.3)
    const [u, v] = own(x, y), d = Math.min(far[k]!, tame[k]!), rolling = 0.65 * n(u, v, R * 0.8 + 60, 1) + 0.25 * n(u, v, R * 0.33 + 30, 2) + 0.1 * n(u, v, 45, 3)
    // Low and even at the water, higher and rougher inland.
    const base = 1.2 * smooth(0, 6, d) + Math.min(1, d / 90) * (2.5 + rolling * (4 + (wanted.relief === 'flat' && d > 1e4 ? 4 * tall : 0))) + 10 * tall * smooth(60, R * 1.6, d)
    const up = relief(u, v, changed ? Math.min(far[k]!, bed[k]!) : d) + rises.reduce((s, h) => s + h.up(x, y), 0)
    // A high bank rises slowly enough to build on it; only a rocky cape is steep.
    return Math.max(0.4, base + up * smooth(0, Math.max(70 - 45 * steep[k]!, Math.min(190, 3.6 * up) * (1 - steep[k]!)), d) + (wanted.relief !== 'flat' && plainStrait ? 0 : sea?.rise(u, v, far[k]!, steep[k]!) ?? 0) || 0)
  })
  // A ravine is cut into the finished land, and the sides that are too steep for houses are left alone.
  const others = (g: Gully): Float32Array => { const rest = toBank([...mine.courses.flatMap((o, i) => (g.wish < 0 && o.line === g.line ? [] : [mine.rivers[i]!])), ...quiet]); return far.map((d, k) => Math.min(d, rest[k]!)) }
  const dugIn = gullies.length ? cutRavines(grid, bare, gullies, others, seed) : null, height = dugIn?.height ?? bare, bold = rises.filter(h => h.bold), rough = dugIn || bold.length ? tooSteep(grid, height, dugIn?.floors ?? null, springs.length ? join(dugIn!.shape, ...springs.map(o => band(o.line, o.width + 5))) : dugIn?.shape ?? [], bold) : []
  const firm = far.map((d, k) => d - SETBACK - (CLIFF_SETBACK - SETBACK) * steep[k]!), line = (v: Float32Array) => contours(grid, v, 0).map(q => simplify(q, 1.2, true)).filter(q => q.length > 2)
  const beds = rivers.map(bedOf), wet = sea ? line(far.map(d => -d)) : []
  const shores = regions(grid, k => far[k]! > 0), parts = regions(grid, k => far[k]! > 0 && calm[k]! > 0)
  for (const o of isles) o.land = (o.river < 0 ? shores : parts)[grid.near(o.at)]!
  const strips = (l: readonly River[]): Shape => join(...l.map(o => band(o.canal ? longer(o.line, QUAY) : o.line, o.width + 2 * (o.canal ? QUAY : SETBACK), !!o.still))), streams = strips(main), canals = strips(dug), dry = line(firm), rim = grid.half - 3 * grid.cell
  const plots = dug.length ? pieces(cut(dry, join(streams, canals))).filter(p => areaOf(p) > 400 && !p[0]!.some(q => Math.max(Math.abs(q[0]), Math.abs(q[1])) > rim)) : []
  return { land, grid, R: town, ground: R, hand: flip, roomy, height, stray, gullies, gully: dugIn?.floors ?? null, rough, brooks, shores, parts, sea: far, cliff: steep, rivers, courses, isles, lost, bank, stream, canal, banks: dug.length ? join(streams, canals) : streams, streams, canals, plots, facing, water: beds.length ? join(wet, ...beds) : wet, firm: dry, marsh: [], bog: null }
}

/** Water that always stays between an island and any other shore. */
export const CHANNEL = 30
/** An island in a river is this much longer and narrower than its radius. */
const AIT = [1.45, 0.7] as const
export const castleRadius = (s: Size): number => { const usual = Math.max(26, Math.min(80, 22 + Math.sqrt(s.population) * 0.42)); return s.compact ? Math.max(22, Math.min(usual, 0.22 * Math.sqrt((landFor(s) * 1e4) / Math.PI))) : usual }
/** Bare ground around a castle, in metres: nobody may build within a bowshot of its wall, and its hill needs a foot. */
export const glacis = (s: Size): number => Math.max(s.compact ? 10 : 14, Math.min(30, castleRadius(s) * 0.42))

/** Puts the islands of the brief into the sea and into the rivers. */
function makeIsles(brief: Brief, land: Land, { R, facing, grid, open, courses: given }: { R: number; facing: number; grid: Grid; open: (p: Pt) => number; courses: River[] }): Pick<Site, 'courses' | 'rivers' | 'isles' | 'lost'> & { raise: (p: Pt, far: number) => number } {
  const r = new Rng(brief.seed, 21), wishes: Isle[] = brief.isles ?? [...(land.sea === 'isle' ? [{ at: [0, 0] as Pt, radius: homeIsle(R) * r.range(0.93, 1.03), turn: facing + Math.PI / 2 + r.range(-0.3, 0.3) }] : []), ...(land.river === 'isle' && given[0] ? [{ radius: Math.max(105, 0.5 * R) }] : [])]
  const isles: Holm[] = [], lost: string[] = [], bent = (o: Holm, k: number) => Math.sin(o.turn * 7.3 + k * 2.1), sides = brief.pins.find(p => p.what === 'castle' && p.side)?.side
  // Under an island in the sea there is no river bed.
  const courses = wishes.length && land.sea !== 'none' ? given.map(o => ({ ...o, line: ashore(o.line, open) })) : given
  const fresh = new Grid(grid.half, Math.max(12, R / 24)), kept: { river: number; from: number; to: number }[] = [], ways = courses.map(o => ({ pts: walkLine(o.line, 8), step: lengthOf(o.line) / Math.max(1, Math.round(lengthOf(o.line) / 8)) })), cuts: { river: number; mid: number; reach: number; off: number; half: number; isle: Holm }[] = []
  /** Metres from an island in the sea to a point outside it, negative inside. */
  const beyond = (o: Holm, [x, y]: Pt): number => { const u = x - o.at[0], v = y - o.at[1], a = Math.atan2(v, u) - o.turn, wide = o.radius * (1 + 0.16 * Math.cos(2 * a) + 0.06 * bent(o, 1) * Math.cos(3 * a + 5 * o.turn) + 0.05 * bent(o, 2) * Math.cos(5 * a + 3 * o.turn)), size = o.radius * 0.45
    // Coves and points of the coast come from the same place on the map, whatever the island does.
    return Math.hypot(u, v) - wide - (noise2(x / size + 70, y / size + 70, brief.seed + 5) - 0.5) * o.radius * 0.2 - (noise2(x / 60 + 90, y / 60 + 90, brief.seed) - 0.5) * Math.min(12, o.radius * 0.12) }
  /** Metres to any land that is already there. */
  const clear = (p: Pt) => Math.min(-open(p), ...isles.filter(o => o.river < 0).map(o => beyond(o, p)))
  for (const w of wishes) {
    const turn = w.turn ?? r.range(0, Math.PI), lonely = w.radius === undefined, need = castleRadius(brief) * 1.45 + 14
    let at = w.at, radius = w.radius ?? (w.castle ? need : Math.max(60, 0.22 * R))
    if (!at) {
      // The nearest open water; the castle keeps to its side of the town.
      const all = land.sea === 'none' ? [] : Array.from({ length: fresh.size }, (_, k) => fresh.at(k)).map(p => ({ p, room: clear(p) })).filter(({ p, room }) => room > radius * 0.7 + CHANNEL && Math.max(Math.abs(p[0]), Math.abs(p[1])) < grid.half - radius - 60)
      const cost = (p: Pt) => Math.hypot(...p) + (w.castle && sides ? 0.6 * R * (1 - Math.cos(Math.atan2(p[1], p[0]) - sideAngle(sides))) : 0)
      // In a narrow strait it makes do with less.
      const best = [1.1, 0.9, 0.7].map(k => all.filter(o => o.room > radius * k + CHANNEL)).find(l => l.length) ?? []
      at = best.map(o => o.p).sort((a, b) => cost(a) - cost(b))[0]
      if (!at) at = ways.flatMap(o => o.pts).filter(p => open(p) > radius * 2).sort((a, b) => cost(a) - cost(b))[0]
      if (!at) { lost.push(tr('there is no water nearby.')); continue }
    }
    if (open(at) < 0) {
      const room = clear(at) - CHANNEL
      if (room < 0) { lost.push(open(at) > -CHANNEL ? tr('the shore is less than 30 m away.') : tr('too close to another island.')); continue }
      if (Math.max(Math.abs(at[0]), Math.abs(at[1])) > grid.half - 60) { lost.push(tr('the place is beyond the edge of the map.')); continue }
      if (Math.min(radius, room) < 0.6 * Math.min(radius, 60)) { lost.push(tr('there is too little room for it here.')); continue }
      isles.push({ at, radius, turn, castle: w.castle ?? false, river: -1, arm: -1, land: -1 })
      continue
    }
    const near = courses.map((o, i) => ({ i, d: lineDistance(at!, o.line) })).sort((a, b) => a.d - b.d)[0]
    if (lonely && w.castle) radius = need / AIT[1]
    if (!near || near.d > courses[near.i]!.width / 2 + 1.2 * radius) { lost.push(tr('there is no water nearby.')); continue }
    const { width } = courses[near.i]!, { pts, step } = ways[near.i]!, half = radius * AIT[1], reach = radius * AIT[0] + 0.8 * half + width / 2, mid = pts.reduce((b, p, i) => (dist(p, at!) < dist(pts[b]!, at!) ? i : b), 0), from = mid - reach / step, to = mid + reach / step
    if (width < Math.max(15, 1.6 * grid.cell)) { lost.push(tr('the river is too narrow.')); continue }
    if (from < 1 || to > pts.length - 2) { lost.push(tr('the river ends here.')); continue }
    if (pts.slice(Math.floor(from), Math.ceil(to) + 1).some(p => open(p) < width)) { lost.push(tr('too close to the river mouth.')); continue }
    if (courses.some((o, i) => i !== near.i && lineDistance(at!, o.line) < radius * AIT[0] + o.width / 2 + 20)) { lost.push(tr('too close to another river.')); continue }
    if (kept.some(o => o.river === near.i && o.from < to && o.to > from)) { lost.push(tr('too close to another island.')); continue }
    const t = tangent(pts, mid), off = (at[0] - pts[mid]![0]) * -t[1] + (at[1] - pts[mid]![1]) * t[0]
    kept.push({ river: near.i, from, to })
    const isle: Holm = { at, radius, turn, castle: w.castle ?? false, river: near.i, arm: -1, land: -1 }
    cuts.push({ river: near.i, mid, reach, off, half, isle })
    isles.push(isle)
  }
  // The main arm goes round the nearer side, a lesser one round the other.
  const arms: River[] = [], rivers = courses.map((o, i) => {
    const mine = cuts.filter(c => c.river === i)
    if (!mine.length) return o
    const { pts, step } = ways[i]!, line = [...pts], small = Math.max(12, 1.6 * grid.cell, 0.6 * o.width)
    for (const { mid, reach, off, half, isle } of mine) {
      const side = off >= 0 ? -1 : 1, arm: Pt[] = [], n = Math.floor(reach / step)
      for (let k = -n; k <= n; k++) {
        const p = pts[mid + k]!, t = tangent(pts, mid + k), out = 1 - (Math.abs(k) / n) ** 2.6, move = (by: number): Pt => [p[0] - t[1] * by * out, p[1] + t[0] * by * out]
        line[mid + k] = move(off + side * (half + o.width / 2))
        arm.push(move(off - side * (half + small / 2)))
      }
      isle.arm = courses.length + arms.length
      arms.push({ width: small, line: soften(simplify(arm, 1), 1) })
    }
    return { ...o, line: soften(simplify(line, 1), 1) }
  })
  return { courses, rivers: [...rivers, ...arms], isles, lost, raise: (p, far) => isles.reduce((f, o) => (o.river < 0 ? Math.max(f, Math.min(-beyond(o, p), -f - CHANNEL)) : f), far) }
}
const homeIsle = (R: number): number => 1.1 * R + 14
/** Direction of a line of even steps, not misled by its small bends. */
const tangent = (pts: readonly Pt[], i: number): Pt => { const a = pts[Math.max(0, i - 6)]!, b = pts[Math.min(pts.length - 1, i + 6)]!; return unit([b[0] - a[0], b[1] - a[1]]) }
/** The longest part of a river that does not lie in the sea, with its mouth. */
function ashore(line: Pt[], open: (p: Pt) => number): Pt[] {
  const parts: Pt[][] = [[]]
  for (const p of line) { parts.at(-1)!.push(p); if (open(p) < -20) parts.push([p]) }
  const best = parts.sort((a, b) => lengthOf(b) - lengthOf(a))[0]!
  return best.length > 1 ? best : line
}

/** Rivers of the brief. They come from beyond the map and end in the sea, in another river or beyond it again. */
function ownRivers(list: NonNullable<Brief['rivers']>, half: number, atSea: (p: Pt) => boolean): River[] {
  return list.map(({ line, width, banks }, i) => {
    const ends = (p: Pt) => Math.max(Math.abs(p[0]), Math.abs(p[1])) > half * 1.02 || atSea(p) || list.some((o, k) => k !== i && lineDistance(p, through(o.line)) < o.width / 2 + width)
    // An end that was drawn a little short of the sea flows into it, not through it and on over the land behind.
    const on = (p: Pt, q: Pt): Pt[] => {
      if (ends(p)) return []
      const d = unit([p[0] - q[0], p[1] - q[1]])
      for (let t = 5; t < 3 * half; t += 5) if (atSea(add(p, scale(d, t)))) return [add(p, scale(d, t + width))]
      return [add(p, scale(d, 3 * half))]
    }
    return { width, ...(banks ? { banks } : {}), line: [...on(line[0]!, line[1]!), ...through(line), ...on(line.at(-1)!, line.at(-2)!)] }
  })
}
/** Longer at both ends: round a basin there is a quay as well. */
const longer = (l: readonly Pt[], by: number): Pt[] => { const on = (p: Pt, q: Pt): Pt => add(p, scale(unit([p[0] - q[0], p[1] - q[1]]), by)); return [on(l[0]!, l[1]!), ...l, on(l.at(-1)!, l.at(-2)!)] }
/** Canals of the brief. An end that nearly meets other water is led into it; elsewhere it is a basin. */
function dig(list: NonNullable<Brief['canals']>, rivers: readonly River[], open: (p: Pt) => number): River[] {
  const others = [...rivers, ...list.map(o => ({ line: through(o.line), width: o.width }))]
  return list.map((o, i) => {
    const line = through(o.line), end = (p: Pt, before: Pt): Pt[] => {
      if (open(p) < -5) return []
      const near = others.flatMap((q, k) => (k === rivers.length + i ? [] : [{ at: nearestOn(p, q.line), w: q.width }])).sort((a, b) => dist(a.at, p) - a.w / 2 - dist(b.at, p) + b.w / 2)[0], gap = near ? dist(near.at, p) - near.w / 2 : Infinity
      const d = unit([p[0] - before[0], p[1] - before[1]])
      // Water that the canal has crossed already lies behind it.
      if (gap < 45 && gap > -near!.w / 3 && (near!.at[0] - p[0]) * d[0] + (near!.at[1] - p[1]) * d[1] > 0) return [near!.at]
      if (gap < 0) return []
      for (let t = 5; t < 90; t += 5) if (open(add(p, scale(d, t))) < -15) return [add(p, scale(d, t))]
      return []
    }
    return { line: [...end(line[0]!, line[1]!), ...line, ...end(line.at(-1)!, line.at(-2)!)], width: o.width, canal: true, ...(o.given ? { given: true } : {}) }
  })
}
const nearestOn = (p: Pt, line: readonly Pt[]): Pt => walkLine(line, 3).reduce((a, q) => (dist(q, p) < dist(a, p) ? q : a), line[0]!)
const kindOf = (rivers: readonly River[], was: Land['river']): Land['river'] => (!rivers.length ? 'none' : was === 'winding' || was === 'ravine' ? was : rivers.every(o => o.width <= 14) ? 'stream' : was === 'loop' || was === 'isle' || (was === 'fork' && rivers.length > 1) ? was : 'ford')

type Noise = (u: number, v: number, size: number, k: number) => number
const none = () => 0
/** Steeper ground than this carries no houses. */
const STEEP = 0.42
/** Ravines, and the sides of the given heights that are too steep to build on. */
function tooSteep(grid: Grid, height: Float32Array, gully: Float32Array | null, ravines: Shape, bold: readonly Rise[]): Shape {
  const { nx, cell } = grid, last = grid.ny - 1, fall = grid.make((x, y, k) => {
    const i = k % nx, j = Math.floor(k / nx)
    if (!i || !j || i === nx - 1 || j === last || height[k]! < 0.5 || (!(gully && gully[k]! < 25) && !bold.some(h => h.far(x, y) < 1.4))) return 0
    return Math.hypot(height[k + 1]! - height[k - 1]!, height[k + nx]! - height[k - nx]!) / (2 * cell)
  })
  const sides = contours(grid, fall, STEEP).map(r => simplify(r, 1.2, true)).filter(r => r.length > 2)
  return pieces(grow(join(ravines, sides), 1.5)).filter(p => areaOf(p) > 260).flat()
}
/** A mountain ridge along the side away from the water, with peaks, passes and spurs. */
function naturalRidge(r: Rng, R: number, flip: number, world: (p: Pt) => Pt): Ridge {
  const side = r.range(1.2, 1.38) * R, bend = r.range(-0.22, 0.22) * R, height = Math.round(Math.max(20, r.range(0.24, 0.34) * Math.min(R, 750)))
  return { line: [-2.1, -1.1, -0.2, 0.8, 2.1].map((u, i): Pt => { const [x, y] = world([u * R, flip * (side + bend * Math.sin(i * 1.7) + (i % 2 ? 0.07 : -0.05) * R)]); return [Math.round(x), Math.round(y)] }), width: Math.round(Math.max(60, Math.min(2000, 1.35 * R))), height, top: 'sharp', rough: 0.8 }
}
/** Two or three ravines that come down to the river from the fields. */
function sideRavines({ line, width, banks = 8 }: River, r: Rng, R: number, near: (p: Pt) => boolean): Ravine[] {
  const pts = walkLine(line, 10), out: Ravine[] = []
  for (const [place, side] of [[r.range(-1.25, -0.85), 1], [r.range(0.8, 1.2), 1], [r.range(-0.35, 0.35), -1]] as const) {
    const want = place * R, k = pts.reduce((b, p, i) => (Math.hypot(...p) < 1.9 * R && Math.abs(tilt(pts, i) - want) < Math.abs(tilt(pts, b) - want) ? i : b), pts.length >> 1), p = pts[k]!, t = tangent(pts, k), home = -t[1] * -p[0] + t[0] * -p[1] > 0 ? 1 : -1, n: Pt = scale([-t[1], t[0]], side * home), long = r.range(0.5, 0.85) * R, lean = r.range(-0.45, 0.45), bow = r.range(-0.16, 0.16) * long
    const course = [0.02, 0.3, 0.62, 1].map((s): Pt => { const l = width / 2 + s * long, b = lean * l + bow * Math.sin(s * Math.PI); return [Math.round(p[0] + n[0] * l + t[0] * b), Math.round(p[1] + n[1] * l + t[1] * b)] })
    if (course.every(near)) out.push({ line: course, width: Math.round(Math.max(26, 2.7 * banks + 6)), depth: Math.round(banks * 0.9), ...(r.chance(0.6) ? { brook: true } : {}) })
  }
  return out
}
/** Metres along the river from the place nearest to the middle of the town. */
const tilt = (pts: readonly Pt[], i: number): number => (i - pts.reduce((b, p, k) => (Math.hypot(...p) < Math.hypot(...pts[b]!) ? k : b), 0)) * 10
/** The sea of a map. Its coast gets small coves of its own, because a drawn line is smoother than any shore. */
function drawnSea(seas: readonly (readonly Pt[])[], hills: NonNullable<Brief['hills']>, rises: readonly Rise[], world: (p: Pt) => Pt, n: Noise): Sea {
  const high = hills.filter((h, i) => h.height >= 15 && !rises[i]!.bold), tall = rises.filter(h => h.bold && h.height >= 15), shore = nearestOf(seas.map(line => ({ line, width: 0, closed: true })))
  return {
    far: (u, v) => { const p = world([u, v]), d = shore(...p); return (seas.some(s => pointInRing(p, s)) ? -d : d) + n(u, v, 60, 5) * 3 },
    cliff: (u, v) => { const [x, y] = world([u, v]); return Math.max(0, ...high.map(h => smooth(1.15 * h.radius, 0.7 * h.radius, Math.hypot(x - h.at[0], y - h.at[1]))), ...tall.map(h => smooth(1.15, 0.7, h.far(x, y)))) },
    rise: none, mouth: [],
  }
}

function makeSea(kind: Land['sea'], r: Rng, R: number, flip: number, tall: number, n: Noise): Sea | null {
  if (kind === 'none') return null
  if (kind === 'bay') {
    const shore = r.range(0.62, 0.8) * R, round = r.range(0.45, 0.62) * R, mid = shore + round * r.range(0.05, 0.3), side = r.range(-0.25, 0.25) * R
    // One horn of the bay is a rocky cape, a natural place for the castle.
    const horn: Pt = [shore - 0.12 * R, side + flip * (round + 0.2 * R)], up = r.range(20, 34) * tall
    return {
      far: (u, v) => melt(shore - u + n(u, v, R * 0.5, 4) * R * 0.09, Math.hypot(u - mid, v - side) - round, R * 0.22) + n(u, v, 60, 5) * 4,
      cliff: (u, v) => smooth(0.42 * R, 0.2 * R, Math.hypot(u - horn[0], v - horn[1])),
      rise: (u, v, d, steep) => up * bump(Math.hypot(u - horn[0], v - horn[1]), 0.34 * R) * smooth(0, 60 - 42 * steep, d),
      // Beside the town, away from the cape.
      mouth: [[-0.55 * R, side - flip * 0.62 * R], [0.1 * R, side - flip * 0.5 * R], [mid, side - flip * 0.42 * R]],
    }
  }
  if (kind === 'cape') {
    const neck = -1.05 * R, tip = r.range(0.62, 0.85) * R, wide = r.range(0.56, 0.68) * R, bend = r.range(-0.2, 0.2) * R, cove = r.range(-0.25, 0.1) * R, bite = r.range(0.24, 0.32) * R, top = r.range(34, 52) * tall
    const axis = (u: number) => bend * smooth(neck, tip, u)
    /** 1 on the low side of the cape. */
    const lee = (u: number, v: number) => smooth(-0.15 * R, 0.5 * R, (v - axis(u)) * flip) * smooth(0.75 * R, 0.2 * R, u)
    return {
      far: (u, v) => {
        const t = Math.max(neck - R, Math.min(tip, u)), head = wide * (1 - 0.18 * smooth(neck, tip, u)) - Math.hypot(u - t, v - axis(u)), land = -melt(-head, u - neck + 0.15 * R, 0.5 * R) + n(u, v, R * 0.42, 4) * R * 0.1 + n(u, v, 55, 5) * 5
        // A sheltered cove on the lee side for the harbour.
        return melt(land, Math.hypot(u - cove, v - axis(cove) - flip * wide * 1.06) - bite, 0.12 * R)
      },
      cliff: (u, v) => (1 - lee(u, v)) * smooth(-1.5 * R, -0.8 * R, u),
      rise: (u, v, d, steep) => top * smooth(-1.3 * R, 0.55 * R, u) * (1 - 0.82 * lee(u, v)) * smooth(0, 150 - 130 * steep, d),
      mouth: [[-1.25 * R, flip * 0.75 * R], [-1.0 * R, flip * 0.95 * R], [-0.75 * R, flip * 1.2 * R]],
    }
  }
  if (kind === 'isle') {
    // The town lies on an island, the mainland is behind it.
    const shore = 0.96 * homeIsle(R) + Math.max(45, Math.min(260, r.range(0.1, 0.42) * R))
    return {
      far: (u, v) => -u - shore - 0.12 * R * (1 - Math.cos(v / (0.9 * R))) + n(u, v, R * 0.5, 4) * R * 0.05 + n(u, v, 60, 5) * 4,
      cliff: none, rise: none, mouth: [[-1.95 * R - 60, flip * 1.1 * R], [-1.75 * R - 50, flip * 0.95 * R], [-shore + 0.1 * R, flip * 0.85 * R]],
    }
  }
  const shore = r.range(0.6, 0.72) * R, wide = r.range(0.5, 0.68) * R, up = r.range(16, 26) * tall, mid = shore + wide / 2
  if (kind === 'strait') return {
    far: (u, v) => Math.abs(u - mid - n(0, v, R * 0.9, 6) * 0.14 * R) - wide / 2 + n(u, v, R * 0.4, 4) * R * 0.05 + n(u, v, 60, 5) * 4,
    cliff: none, rise: (_u, _v, d) => up * smooth(0.25 * R, 1.3 * R, d), mouth: [[-0.5 * R, -flip * 0.6 * R], [0.1 * R, -flip * 0.5 * R], [mid, -flip * 0.42 * R]],
  }
  // An inlet and the open sea leave a peninsula between them; the strait passes its end.
  const south = r.range(0.56, 0.68) * R, inlet: Pt[] = soften([[mid, 0.7 * R], [0.35 * R, 0.68 * R], [-0.35 * R, 0.78 * R], [-0.95 * R, 1.12 * R], [-1.25 * R, 1.5 * R]], 2)
  return {
    far: (u, v0) => {
      const v = v0 * flip, bay = lineDistance([u, v], inlet) - R * (0.09 + 0.09 * smooth(-1.2 * R, 0.7 * R, u)), open = v + south + 0.3 * R * smooth(mid, mid + wide * 0.8, u) + 0.1 * u
      return melt(melt(Math.abs(u - mid) - wide / 2, open, 0.5 * R), bay, 0.1 * R) + n(u, v0, R * 0.4, 4) * R * 0.05 + n(u, v0, 60, 5) * 4
    },
    cliff: none, rise: (_u, _v, d) => up * smooth(0.05 * R, 0.55 * R, d), mouth: [[-1.7 * R, flip * 1.9 * R], [-1.45 * R, flip * 1.7 * R], [-1.2 * R, flip * 1.45 * R]],
  }
}

function makeRivers({ sea: atSea, river: kind }: Land, r: Rng, R: number, flip: number, tall: number, reach: number, sea: Sea | null, widths: readonly number[] = []): River[] {
  if (kind === 'none') return []
  const usual = Math.max(r.range(24, 46) + 22 * tall, Math.min(220, r.range(0.05, 0.16) * R)), wide = Math.max(70, Math.min(420, r.range(0.26, 0.38) * R)), width = widths[0] ?? (kind === 'wide' ? wide : kind === 'stream' ? r.range(7, 11) : usual), wave = r.range(1.5, 2.3) * R, phase = r.range(0, 6)
  const curve = (v: (u: number) => number, from = -reach, to = reach): Pt[] => { const out: Pt[] = []; for (let u = from; u <= to; u += R / 9) out.push([u, flip * v(u)]); return out }
  if (kind === 'loop' && atSea === 'none') {
    // Almost an island: the river goes around and leaves a neck of dry land.
    const round = r.range(1.0, 1.08) * R, gap = r.range(0.5, 0.7), stretch = r.range(1.05, 1.25), out: Pt[] = [], o = 0.05 * R
    for (let a = Math.PI - gap; a >= -Math.PI + gap; a -= 0.16) out.push([o + (Math.cos(a) * round) * stretch, (flip * Math.sin(a) * round) / stretch * (1 + 0.05 * Math.sin(3 * a + phase))])
    const [a, b] = [out[0]!, out.at(-1)!]
    // It turns away gently on both sides of the neck.
    const away = (p: Pt): Pt[] => [[-1.35 * R, p[1] * 1.02], [-1.6 * R, p[1] * 1.35], [-1.85 * R, p[1] * 1.95], [-reach, p[1] * 3.4]]
    return [{ width, line: soften([...away(a).reverse(), ...out, ...away(b)], 2) }]
  }
  if (kind === 'fork' && atSea !== 'isle') {
    const tip = atSea === 'none' ? r.range(0.72, 0.9) * R : 0.45 * R, open = r.range(0.62, 0.85), bow = r.range(0.1, 0.25) * R, arm = (k: number): Pt[] => { const out: Pt[] = []; for (let t = 1; t > 0; t -= 0.06) { const u = tip - t * (reach + tip), l = tip - u; out.push([u, flip * k * (open * Math.min(l, 1.6 * R) + 0.25 * Math.max(0, l - 1.6 * R) + bow * Math.sin(l / (0.5 * R) + phase * k) * Math.min(1, l / R))]) } return out }
    const main: Pt[] = [...arm(1), [tip, 0], ...(sea ? [] : [[tip + 0.6 * R, flip * 0.1 * R], [reach, -flip * 0.3 * R]] as Pt[])]
    if (sea) main.push(sea.mouth.at(-1)!)
    return [{ width, line: main }, { width: widths[1] ?? Math.max(14, width * r.range(0.5, 0.8)), line: [...arm(-1), [tip, 0]] }]
  }
  // To the sea the river goes past the town; elsewhere its bend holds the town.
  if (sea) { const [a, b, m] = sea.mouth as [Pt, Pt, Pt]; return [{ width: widths[0] ?? Math.min(width, 0.3 * R), line: soften([[-reach, a[1] * 1.25 + r.range(-0.3, 0.3) * R], [Math.min(a[0] * 1.6, a[0] - 0.4 * R), a[1] * 1.1], a, b, m], 2) }] }
  if (kind === 'winding') {
    // Big even bends; the town lies in one of them.
    const w = widths[0] ?? Math.max(12, Math.min(60, r.range(0.035, 0.06) * R + 8)), long = r.range(0.36, 0.44) * R, swing = r.range(0.36, 0.46) * R, off = -0.3 * R - swing * 0.85 - w / 2, turn = r.pick([0, 0.35, -0.35]), out: Pt[] = []
    for (let s = -reach; s <= reach; s += R / 18) { const a = s / long + turn; out.push([s + 0.42 * swing * Math.sin(2 * a), flip * (off + swing * Math.cos(a) * (1 + 0.2 * Math.sin(a * 0.37 + phase)))]) }
    return [{ width: w, line: out }]
  }
  if (kind === 'ravine') { const w = widths[0] ?? r.range(6, 9), off = -r.range(0.62, 0.74) * R; return [{ width: w, banks: Math.round(Math.max(7, Math.min(20, 5 + 0.02 * R + r.range(0, 3)))), line: curve(u => off + 0.1 * R * Math.sin(u / (0.42 * R) + phase) + 0.035 * R * Math.sin(u / (0.17 * R) + phase * 2) + 0.05 * R * Math.sin(u / (0.075 * R) + phase * 3 + 1.4 * Math.sin(u / (0.31 * R)))) }] }
  if (kind === 'stream') { const off = r.range(-0.1, 0.1) * R; return [{ width, line: curve(u => off + 0.12 * R * Math.sin(u / (0.5 * R) + phase) + 0.05 * R * Math.sin(u / (0.21 * R) + phase * 2)) }] }
  // An island stands in the middle of the town.
  if (kind === 'isle') { const bend = r.range(0.06, 0.16) * R; return [{ width: widths[0] ?? Math.max(18, usual), line: curve(u => bend * Math.sin(u / (0.7 * R) + phase) - bend * Math.sin(phase)) }] }
  const near = (kind === 'wide' ? r.range(0.3, 0.42) : r.range(0.2, 0.32)) * R, off = -near - width / 2, bend = (kind === 'wide' ? r.range(0.04, 0.14) : r.range(0.1, 0.28)) * R
  // The river comes closest beside the market.
  return [{ width, line: curve(u => off - bend * (1 - Math.cos((u / wave) * Math.PI)) * 0.8 + 0.25 * bend * Math.sin(u / (0.45 * R) + phase)) }]
}

/** Metres that hills add to the ground. */
function makeRelief({ relief: kind, sea, river }: Land, r: Rng, R: number, flip: number, tall: number, n: Noise, line: Pt[] | null): (u: number, v: number, d: number) => number {
  if (kind === 'flat') { const at: Pt = [r.range(-0.5, 0.5) * R, r.range(0.32, 0.58) * R * flip], up = (river === 'none' ? r.range(5, 11) : r.range(12, 24)) * tall; return sea === 'none' ? (u, v) => up * bump(Math.hypot(u - at[0], v - at[1]), 0.28 * R) : none }
  if (kind === 'hill') {
    const up = r.range(0.11, 0.16) * Math.min(R, 520), long = r.range(1.05, 1.7), scarp = r.range(0.45, 0.75)
    return (u, v) => { const l = Math.hypot(u / long, v / (v * flip > 0 ? scarp : 1.15)) / (0.82 * R) + n(u, v, R * 0.45, 4) * 0.1; return up * (0.72 * Math.exp(-l * l * 1.1) + 0.28 * Math.exp(-(l * l) * 9)) }
  }
  if (kind === 'ridge') {
    const up = r.range(0.11, 0.145) * Math.min(R, 560), turn = r.range(0, 6), arms = [0, r.range(1.8, 2.4), r.range(3.9, 4.5)].map((a): Pt[] => { const b = turn + a, w = r.range(-0.35, 0.35); return Array.from({ length: 9 }, (_, i): Pt => { const l = (i / 8) * 1.9 * R, t = b + (w * l) / R; return [Math.cos(t) * l, Math.sin(t) * l] }) })
    return (u, v) => { const l = Math.hypot(u, v) / R, d = Math.min(...arms.map(a => lineDistance([u, v], a))); return up * bump(d, (0.25 + 0.05 * n(u, v, R * 0.4, 6)) * R) * (1 - 0.3 * Math.min(1, l / 1.9)) }
  }
  if (kind === 'bowl') { const up = r.range(0.13, 0.19) * Math.min(R, 700); return (u, v, d) => up * smooth(0.2 * R, 1.45 * R, line ? d : Math.hypot(u, v * 1.4) + n(u, v, R * 0.5, 6) * 0.15 * R) }
  // The town lies between the water and the hill.
  if (kind === 'slope') { const up = r.range(0.2, 0.28) * Math.min(R, 700); return (u, v, d) => up * smooth(0.3 * R, 1.35 * R, (d < 1e4 ? d : v * flip + 0.55 * R) + n(u, v, R * 0.5, 6) * 0.1 * R) * (line && sea === 'none' && river !== 'loop' && sideOf([u, v], line) * flip < 0 ? 0.35 : 1) }
  // A long steep height on the other bank, or behind the town where there is no river.
  const up = r.range(0.14, 0.19) * Math.min(R, 380), at = r.range(-0.3, 0.3) * R, long = r.range(0.62, 0.85) * R, foot = r.range(0.1, 0.16) * R
  return (u, v, d) => {
    const l = !line ? -flip * v - 0.45 * R : river === 'loop' ? -flip * v - 1.15 * R : sideOf([u, v], line) * flip < 0 ? d : -1, along = Math.abs(u - at + n(u, v, R * 0.4, 6) * 0.15 * R)
    return l < 0 ? 0 : up * smooth(foot, foot + 0.14 * R, l) * (0.35 + 0.65 * smooth(1.05 * R, 0.55 * R, l)) * (0.25 + 0.75 * smooth(long * 1.6, long * 0.75, along))
  }
}
/** 1 to the left of a line that runs towards +u, -1 to the right. */
function sideOf([u, v]: Pt, line: readonly Pt[]): number {
  for (let i = 1; i < line.length; i++) { const a = line[i - 1]!, b = line[i]!; if ((u >= a[0] && u < b[0]) || i === line.length - 1) return (b[0] - a[0]) * (v - a[1]) - (b[1] - a[1]) * (u - a[0]) > 0 ? 1 : -1 }
  return 1
}
