import type { City, Fence, Gate, Line, WallCircuit, WaterGate } from './city.ts'
import { add, centroid, cross, dist, dot, inWater, lerp, lineDistance, outward, pointInRing, scale, segmentDistance, signedArea, sub, unit, type Pt, type Ring } from './geom.ts'
import type { FenceKind, Merlon, Rampart, StyleOptions } from './options.ts'
import { parted } from './ramparts.ts'

/** What the user made of one wall or fence. Heights and thickness are against the usual ones; whatever is missing stays as on the map. */
export interface WallEdit {
  /** Only of those that the user has built. */
  sort?: 'wall' | 'fence'
  gone?: true
  /** Corners of the line, when it is not the one of the map. `towers` are numbers of corners, `open` of the stretches after a corner where nothing stands. */
  line?: Pt[]
  closed?: true
  towers?: number[]
  open?: number[]
  height?: number
  /** Of walls. */
  thick?: number
  material?: Rampart
  top?: Merlon | 'none'
  /** Of fences. */
  kind?: FenceKind
  /** 0 = straight from corner to corner, 1 = one smooth curve through them all. */
  round?: number
}
/** Walls by `w` with the number of the circuit and of the piece in it, fences by `f` and their number, own ones by `n`. */
export type Walling = Record<string, WallEdit>
export const isUnitKey = (k: string): boolean => /^(w\d{1,4}\.\d{1,4}|f\d{1,6}|n\d{1,4})$/.test(k)
export const WALL_HEIGHT = [0.4, 2.5] as const, WALL_THICK = [0.5, 2] as const, MOST_NODES = 400, MOST_OWN_WALLS = 60, WALL_LENGTH = [4, 6000] as const
/** Width of a wall that the user draws, as on the maps of the generator. */
const WIDE = 7

/** A wall or a fence as the map has it, or one of the user: a line with corners that can be moved. */
export interface Unit {
  key: string
  sort: 'wall' | 'fence'
  line: Pt[]
  closed: boolean
  /** Corners that carry a tower. */
  towers: number[]
  /** Its circuit on the map. */
  of?: number
  /** A filled block of a castle: it has no line to pull. */
  solid?: true
  castle?: true
  wood?: true
  /** Width of its circuit as drawn on the map. */
  wide?: number
  kind?: FenceKind
}
/** What of the open map takes part in this. */
export interface Walls {
  circuits: readonly WallCircuit[]
  fences: readonly Fence[]
  towerRadius: number
  centre: Pt
  ponds?: readonly Ring[]
}
export interface Around { streets: readonly Line[]; rivers: readonly Line[]; water: readonly Ring[] }

export const kindOf = (f: Pick<Fence, 'kind' | 'stone'>): FenceKind => f.kind ?? (f.stone ? 'stone' : 'planks')
const same = (a: Pt, b: Pt, by = 0.6) => dist(a, b) < by, tidy = (p: Pt): Pt => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]
/** Points of a line that matter: without them it would be off by more than `by`. */
export function thinned(l: readonly Pt[], by: number): Pt[] {
  if (l.length < 3) return [...l]
  const a = l[0]!, b = l.at(-1)!, far = l.reduce((m, p, i) => { const d = segmentDistance(p, a, b); return d > m.d ? { d, i } : m }, { d: 0, i: 0 })
  return far.d <= by ? [a, b] : [...thinned(l.slice(0, far.i + 1), by).slice(0, -1), ...thinned(l.slice(far.i), by)]
}

/** One piece of a circuit that goes on without a break: its walls, gates and water gates in a row. */
interface Chain { pts: Pt[]; closed: boolean; spans: (readonly [Pt, Pt])[]; gates: number[]; waters: number[] }
function chainsOf(c: WallCircuit): Chain[] {
  type Link = { a: Pt; b: Pt; span?: readonly [Pt, Pt]; gate?: number; water?: number }
  const left: Link[] = [...c.spans.map((s): Link => ({ a: s[0], b: s[1], span: s })), ...c.gates.map((g, i): Link => ({ a: g.jambs[0], b: g.jambs[1], gate: i })), ...(c.waters ?? []).map((w, i): Link => ({ a: w.a, b: w.b, water: i }))], out: Chain[] = []
  // A wall never turns back on itself at a gate, so walls are followed the way they run and only openings may be read from either end.
  const take = (p: Pt, ahead: boolean): Link | null => {
    let i = left.findIndex(l => l.span && same(ahead ? l.a : l.b, p, 0.12))
    if (i < 0) i = left.findIndex(l => same(ahead ? l.a : l.b, p) || (!l.span && same(ahead ? l.b : l.a, p)))
    if (i < 0) return null
    const [l] = left.splice(i, 1)
    return same(ahead ? l!.a : l!.b, p) ? l! : { ...l!, a: l!.b, b: l!.a }
  }
  while (left.length) {
    const row = [left.shift()!]
    for (let l = take(row.at(-1)!.b, true); l; l = take(l.b, true)) row.push(l)
    if (!same(row[0]!.a, row.at(-1)!.b) || row.length < 3) for (let l = take(row[0]!.a, false); l; l = take(l.a, false)) row.unshift(l)
    const closed = row.length > 2 && same(row[0]!.a, row.at(-1)!.b), num = (v: (number | undefined)[]) => v.filter((n): n is number => n !== undefined)
    out.push({ pts: [row[0]!.a, ...row.slice(0, closed ? -1 : undefined).map(l => l.b)], closed, spans: row.flatMap(l => (l.span ? [l.span] : [])), gates: num(row.map(l => l.gate)), waters: num(row.map(l => l.water)) })
  }
  // A gate alone, without any wall at its sides, is no wall.
  return out.filter(o => o.spans.length)
}
const known = new WeakMap<readonly WallCircuit[], Chain[][]>()
const allChains = (circuits: readonly WallCircuit[]): Chain[][] => { let c = known.get(circuits); if (!c) known.set(circuits, (c = circuits.map(chainsOf))); return c }

/** Corners of a chain: where a tower stands and where the line bends. */
function corners({ pts, closed }: Chain, towers: readonly Pt[]): { line: Pt[]; towers: number[] } {
  const line = [...pts], on = towers.filter(t => lineDistance(t, closed ? [...pts, pts[0]!] : pts) < 1.5)
  for (const t of on) {
    if (line.some(p => same(p, t, 1))) continue
    const at = line.map((p, i) => ({ i, d: i + 1 < line.length || closed ? segmentDistance(t, p, line[(i + 1) % line.length]!) : Infinity })).reduce((a, b) => (b.d < a.d ? b : a))
    line.splice(at.i + 1, 0, t)
  }
  const held = line.map(p => on.some(t => same(p, t, 1)))
  // A ring is opened at a tower, or at the corner farthest from its middle.
  if (closed) { const m = centroid(line), k = held.includes(true) ? held.indexOf(true) : line.reduce((b, p, i) => (dist(p, m) > dist(line[b]!, m) ? i : b), 0); line.push(...line.splice(0, k)); held.push(...held.splice(0, k)); line.push(line[0]!); held.push(true) }
  const stops = [0, ...held.flatMap((h, i) => (h && i && i < line.length - 1 ? [i] : [])), line.length - 1], out: Pt[] = []
  for (let i = 1; i < stops.length; i++) out.push(...thinned(line.slice(stops[i - 1], stops[i]! + 1), 1.4).slice(0, -1))
  if (!closed) out.push(line.at(-1)!)
  return { line: out, towers: out.flatMap((p, i) => (on.some(t => same(p, t, 1)) ? [i] : [])) }
}

const units = new WeakMap<readonly WallCircuit[], Unit[]>()
/** Every wall and fence of the map that can be taken in hand. */
export function unitsOf(w: Walls): Unit[] {
  let all = units.get(w.circuits)
  if (!all) {
    all = allChains(w.circuits).flatMap((chains, i) => chains.map((c, k): Unit => { const o = w.circuits[i]!; return { key: `w${i}.${k}`, sort: 'wall', ...corners(c, o.towers), closed: c.closed, of: i, wide: o.width, ...(o.solid ? { solid: true as const } : {}), ...(o.role === 'citadel' ? { castle: true as const } : {}), ...(o.wood ? { wood: true as const } : {}) } }))
    all.push(...w.fences.map((f, i): Unit => { const closed = f.pts.length > 3 && same(f.pts[0]!, f.pts.at(-1)!, 0.1); return { key: `f${i}`, sort: 'fence', line: closed ? f.pts.slice(0, -1) : [...f.pts], closed, towers: [], kind: kindOf(f) } }))
    units.set(w.circuits, all)
  }
  return all
}
/** The unit as the user has made it, those of the user too. */
export function unitNow(w: Walls, edits: Walling | undefined, key: string): Unit | null {
  const e = edits?.[key], base = unitsOf(w).find(u => u.key === key) ?? (e?.sort && e.line ? { key, sort: e.sort, line: e.line, closed: !!e.closed, towers: e.towers ?? [], ...(e.sort === 'fence' ? { kind: e.kind ?? 'planks' as const } : {}) } : null)
  if (!base || !e) return base
  return { ...base, ...(e.line ? { line: e.line, closed: !!e.closed, towers: e.towers ?? [] } : e.towers ? { towers: e.towers } : {}), ...(e.kind ? { kind: e.kind } : {}) }
}
export const allUnits = (w: Walls, edits: Walling | undefined): Unit[] => [...unitsOf(w).map(u => u.key), ...Object.keys(edits ?? {}).filter(k => k[0] === 'n')].flatMap(k => unitNow(w, edits, k) ?? [])

/** A line bent into a curve through its corners, and which of the points the corners are. A closed one ends where it began. */
export function bent(corner: readonly Pt[], closed: boolean, round: number): { pts: Pt[]; at: number[] } {
  const n = corner.length, legs = closed ? n : n - 1, pts: Pt[] = [corner[0]!], at = [0], p = (i: number): Pt => (closed ? corner[((i % n) + n) % n]! : i < 0 ? sub(scale(corner[0]!, 2), corner[1]!) : i >= n ? sub(scale(corner[n - 1]!, 2), corner[n - 2]!) : corner[i]!)
  for (let i = 0; i < legs; i++) {
    const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)], long = dist(b, c), steps = round > 0.01 && n > 2 ? Math.max(1, Math.min(24, Math.ceil(long / 3.5))) : 1
    // The way through a corner follows its neighbours, but no farther than the short side allows.
    const way = (u: Pt, v: Pt, w: Pt): Pt => { const s = dist(u, v), t = dist(v, w), m = unit(add(scale(sub(v, u), t / Math.max(s, 0.01)), scale(sub(w, v), s / Math.max(t, 0.01)))); return scale(m, Math.min(long, 1.6 * Math.min(s, t))) }
    const m0 = way(a, b, c), m1 = way(b, c, d)
    for (let k = 1; k <= steps; k++) {
      const t = k / steps, t2 = t * t, t3 = t2 * t, straight = lerp(b, c, t)
      if (steps === 1 || k === steps) { pts.push(c); continue }
      const curve = add(add(scale(b, 2 * t3 - 3 * t2 + 1), scale(m0, t3 - 2 * t2 + t)), add(scale(c, 3 * t2 - 2 * t3), scale(m1, t3 - t2)))
      pts.push(lerp(straight, curve, round))
    }
    if (!closed || i < legs - 1) at.push(pts.length - 1)
  }
  return { pts, at }
}
/** A line with its corners cut round, for things as light as a fence. */
export function eased(l: readonly Pt[], round: number): Pt[] {
  if (round < 0.02 || l.length < 3) return [...l]
  const closed = l.length > 3 && same(l[0]!, l.at(-1)!, 0.1), n = closed ? l.length - 1 : l.length, out: Pt[] = closed ? [] : [l[0]!]
  for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) {
    const a = l[(i + n - 1) % n]!, p = l[i]!, b = l[(i + 1) % n]!, r = Math.min(dist(a, p) / 2, dist(p, b) / 2, 14) * round, u = add(p, scale(unit(sub(a, p)), r)), v = add(p, scale(unit(sub(b, p)), r)), turn = Math.abs(cross(unit(sub(p, a)), unit(sub(b, p)))), k = turn < 0.05 || r < 0.3 ? 1 : Math.max(2, Math.min(8, Math.ceil(r / 0.9)))
    if (k === 1) { out.push(p); continue }
    for (let j = 0; j <= k; j++) { const t = j / k; out.push(lerp(lerp(u, p, t), lerp(p, v, t), t)) }
  }
  out.push(closed ? out[0]! : l.at(-1)!)
  return out
}

/** A way with metres along it. */
class Way {
  readonly pts: readonly Pt[]
  readonly at: number[] = [0]
  constructor(pts: readonly Pt[]) { this.pts = pts; for (let i = 1; i < pts.length; i++) this.at.push(this.at[i - 1]! + dist(pts[i - 1]!, pts[i]!)) }
  get length(): number { return this.at.at(-1)! }
  point(s: number): Pt { let i = 1; while (i < this.at.length - 1 && this.at[i]! < s) i++; const a = this.at[i - 1]!, b = this.at[i]!; return lerp(this.pts[i - 1]!, this.pts[i]!, b > a ? Math.max(0, Math.min(1, (s - a) / (b - a))) : 0) }
  near(p: Pt): { s: number; d: number } {
    let best = { s: 0, d: Infinity }
    for (let i = 1; i < this.pts.length; i++) { const a = this.pts[i - 1]!, b = this.pts[i]!, l = dist(a, b), t = l ? Math.max(0, Math.min(1, dot(sub(p, a), sub(b, a)) / (l * l))) : 0, d = dist(p, lerp(a, b, t)); if (d < best.d) best = { s: this.at[i - 1]! + t * l, d } }
    return best
  }
  /** Where another line crosses this one, in metres along it. */
  crossed(l: readonly Pt[]): number[] {
    const out: number[] = []
    for (let i = 1; i < this.pts.length; i++) for (let j = 1; j < l.length; j++) {
      const a = this.pts[i - 1]!, r = sub(this.pts[i]!, a), c = l[j - 1]!, q = sub(l[j]!, c), k = cross(r, q)
      if (Math.abs(k) < 1e-9) continue
      const t = cross(sub(c, a), q) / k, u = cross(sub(c, a), r) / k
      if (t >= 0 && t < 1 && u >= 0 && u < 1) out.push(this.at[i - 1]! + t * (this.at[i]! - this.at[i - 1]!))
    }
    return out
  }
}

/** Half of the opening of a gate, the widest river that is stepped over on arches, and the room for a tower on its bank. */
const PASSAGE = 5, ARCHED = 42, LANDING = 5
interface Shape { line: readonly Pt[]; closed: boolean; towers: readonly number[]; open: readonly number[]; round: number }
interface Old { gates: readonly Gate[]; waters: readonly WaterGate[]; bastions: readonly Ring[]; line: readonly Pt[] }

/** Builds a wall along a line: gates where streets go through, arches over rivers, nothing in the sea. What of the old wall is in its place stays. */
function raise({ line: corner, closed, towers, open, round }: Shape, old: Old, t: Around & Pick<Walls, 'ponds'>, fresh: () => number): Pick<WallCircuit, 'spans' | 'towers' | 'gates' | 'waters' | 'bastions'> & { path: Pt[] } {
  // A ring is opened at the corner that is farthest from any street, so that no gate falls on the seam.
  const n = corner.length, far = (p: Pt) => Math.min(...t.streets.map(s => lineDistance(p, s.pts)), ...old.gates.map(g => dist(g.pos, p)), 1e6), turn = closed ? corner.reduce((b, p, i) => (far(p) > far(corner[b]!) ? i : b), 0) : 0, of = (i: number) => (i + turn) % n
  const { pts, at } = bent(corner.map((_, i) => corner[of(i)]!), closed, round), way = new Way(pts), bare = new Set(open), nodes = at.map((k, i) => ({ s: way.at[k]!, i: of(i) }))
  const wet = (p: Pt) => inWater(p, t.water) || !!t.ponds?.some(r => pointInRing(p, r))
  const leg = (s: number): number => { let i = 0; while (i + 1 < nodes.length && nodes[i + 1]!.s <= s) i++; return nodes[i]!.i }
  const cuts: { from: number; to: number; gate?: Gate; water?: WaterGate }[] = [], free = (from: number, to: number, by: number) => from > 0.5 && to < way.length - 0.5 && cuts.every(c => to + by < c.from || from - by > c.to) && !bare.has(leg((from + to) / 2))
  for (const w of old.waters) { const a = way.near(w.a), b = way.near(w.b), from = Math.min(a.s, b.s), to = Math.max(a.s, b.s); if (Math.max(a.d, b.d) < 2 && to > from + 1) cuts.push({ from, to, water: { ...w, a: way.point(a.s), b: way.point(b.s) } }) }
  for (const r of t.rivers) for (const s of way.crossed(r.pts)) {
    const inside = (x: number) => lineDistance(way.point(x), r.pts) < r.width / 2 + LANDING
    let from = s, to = s
    while (from > 1 && inside(from)) from--
    while (to < way.length - 1 && inside(to)) to++
    if (free(from, to, 1) && to - from < 160) cuts.push({ from, to, water: { a: way.point(from), b: way.point(to), width: r.width, arches: r.width <= ARCHED } })
  }
  const lost: Gate[] = []
  for (const g of old.gates) {
    const { s, d } = way.near(g.pos), from = s - PASSAGE, to = s + PASSAGE
    if (d > 2.5 || !free(from, to, 1)) { lost.push(g); continue }
    const [a, b] = [way.near(g.jambs[0]), way.near(g.jambs[1])]
    // Where nothing moved the gate stays as it is.
    if (a.d < 0.4 && b.d < 0.4 && Math.abs(a.s - b.s) > 2) { cuts.push({ from: Math.min(a.s, b.s), to: Math.max(a.s, b.s), gate: { ...g, jambs: [way.point(a.s), way.point(b.s)] } }); continue }
    const ends = [way.point(from), way.point(to)] as const, along = unit(sub(ends[1], ends[0])), side: Pt = [along[1], -along[0]], out = dot(side, g.dir) < 0 ? scale(side, -1) : side
    cuts.push({ from, to, gate: { ...g, pos: way.point(s), dir: Math.abs(dot(along, unit(g.dir))) < 0.5 ? g.dir : out, jambs: a.s < b.s ? ends : [ends[1], ends[0]] } })
  }
  const spare = [...lost]
  for (const w of [...t.streets].sort((a, b) => b.width - a.width)) for (const s of way.crossed(w.pts)) {
    const from = s - PASSAGE, to = s + PASSAGE
    if (!free(from, to, 8)) continue
    const ends = [way.point(from), way.point(to)] as const, along = unit(sub(ends[1], ends[0])), side: Pt = [along[1], -along[0]], pos = way.point(s), k = spare.findIndex(g => dist(g.pos, pos) < 70), was = k >= 0 ? spare.splice(k, 1)[0]! : null
    cuts.push({ from, to, gate: { pos, dir: closed && pointInRing(add(pos, scale(side, 6)), corner) ? scale(side, -1) : side, jambs: ends, roadWidth: Math.max(4, Math.min(7, w.width)), no: was?.no ?? fresh(), ...(was?.name ? { name: was.name } : {}) } })
  }
  const cut = (s: number, by = 0) => cuts.some(c => s > c.from - by && s < c.to + by)
  const stops = [...way.at, ...cuts.flatMap(c => [c.from, c.to])]
  // Along the shore the wall ends to the metre.
  if (t.water.length || t.ponds?.length) for (let s = 2; s < way.length; s += 2) if (wet(way.point(s)) !== wet(way.point(s - 2))) stops.push(s - 1)
  stops.sort((a, b) => a - b)
  const spans: (readonly [Pt, Pt])[] = [], stands = (s: number) => !cut(s) && !bare.has(leg(s)) && !wet(way.point(s))
  for (let i = 1; i < stops.length; i++) { const a = stops[i - 1]!, b = stops[i]!; if (b - a > 0.02 && stands((a + b) / 2)) spans.push([way.point(a), way.point(b)]) }
  const kept = nodes.filter(k => towers.includes(k.i) && !cut(k.s, 3) && !wet(way.point(k.s)) && (stands(Math.min(way.length - 0.1, k.s + 0.1)) || stands(k.s ? k.s - 0.1 : closed ? way.length - 0.1 : 0.1))).map(k => way.point(k.s))
  const gates = cuts.flatMap(c => (c.gate ? [c.gate] : [])), waters = cuts.flatMap(c => (c.water ? [c.water] : [])), bastions = old.bastions.filter(r => r.every(p => lineDistance(p, old.line) > 0.8 || way.near(p).d < 1))
  return { spans, towers: kept, gates, ...(waters.length ? { waters } : {}), ...(bastions.length ? { bastions } : {}), path: pts }
}

/** Whether a change says more than how a wall looks. */
const reshaped = (e: WallEdit, u: Unit): boolean => !!(e.line || e.open?.length || e.towers || (u.sort === 'wall' && e.round))
const looksOf = (e: WallEdit, c?: WallCircuit): Partial<WallCircuit> => ({ ...(e.height ? { tall: e.height } : {}), ...(e.thick ? { thick: e.thick } : {}), ...(e.material ? { material: e.material } : {}), ...(e.top ? { top: e.top } : {}), ...(e.round ?? c?.bent ? { bent: true as const } : {}) })
/** Lines of a fence without the stretches where nothing stands. */
function rowsOf(line: readonly Pt[], closed: boolean, open: readonly number[] = []): Pt[][] {
  const n = line.length, legs = closed ? n : n - 1
  if (!open.length) return [closed ? [...line, line[0]!] : [...line]]
  const first = closed ? (Math.min(...open) + 1) % n : 0, out: Pt[][] = [[line[first]!]]
  for (let k = 0; k < legs; k++) { const i = (first + k) % n, to = line[(i + 1) % n]!; if (open.includes(i)) out.push([to]); else out.at(-1)!.push(to) }
  return out.filter(r => r.length > 1)
}

export interface Walled {
  circuits: WallCircuit[]
  /** Fences of the map, and those that the user has put up or moved: they give way to streets, houses and water. */
  fences: Fence[]
  drawn: Fence[]
  /** New stretches of wall. Houses there have to go. */
  strips: Line[]
  /** Corners whose tower would run into another one, so it is not built. */
  crowded: Pt[]
}
/** The walls and fences of a map with the changes of the user. */
export function rewalled(w: Walls, edits: Walling | undefined, around: Around): Walled {
  const all = edits ?? {}, keys = Object.keys(all)
  if (!keys.length) return { circuits: w.circuits as WallCircuit[], fences: w.fences as Fence[], drawn: [], strips: [], crowded: [] }
  let more = 500, no = 0
  const built = new Set<WallCircuit>(), raised = (c: WallCircuit): WallCircuit => { built.add(c); return c }
  const fresh = () => more++, strips: Line[] = [], t = { ...around, ponds: w.ponds ?? [] }, every = unitsOf(w), chains = allChains(w.circuits)
  const strip = (path: readonly Pt[], old: readonly Pt[] | null, width: number) => {
    let run: Pt[] = []
    const end = () => { if (run.length > 1) strips.push({ pts: thinned(run, 0.05), width }); run = [] }
    for (let i = 0; i < path.length; i++) { const p = path[i]!, a = path[i - 1], n = a ? Math.max(1, Math.ceil(dist(a, p) / 1)) : 1; for (let k = 1; k <= n; k++) { const q = a ? lerp(a, p, k / n) : p; if (old && lineDistance(q, old) < 1.6) end(); else run.push(q) } }
    end()
  }
  const circuits = w.circuits.flatMap((base, i): WallCircuit[] => {
    const c = base.role === 'city' ? { ...base, gates: base.gates.map(g => ({ ...g, no: g.no ?? no++ })) } : base, mine = every.filter(u => u.of === i && all[u.key])
    if (!mine.length) return [c]
    const parts = chains[i]!, home = (p: Pt) => parts.map((o, k) => ({ k, d: lineDistance(p, o.pts, o.closed) })).reduce((a, b) => (b.d < a.d ? b : a), { k: -1, d: 3 }).k
    const towers = c.towers.map(p => ({ p, k: home(p) })), bastions = (c.bastions ?? []).map(r => ({ r, k: home(r.reduce((a, p) => (Math.min(...parts.map(o => lineDistance(p, o.pts, o.closed))) < Math.min(...parts.map(o => lineDistance(a, o.pts, o.closed))) ? p : a))) }))
    const pick = (k: ReadonlySet<number>): WallCircuit => {
      const { waters: _w, bastions: _b, ...rest } = c, waters = (c.waters ?? []).filter((_, j) => parts.some((o, m) => k.has(m) && o.waters.includes(j))), ends = bastions.filter(o => k.has(o.k)).map(o => o.r)
      return { ...rest, spans: parts.flatMap((o, m) => (k.has(m) ? o.spans : [])), gates: c.gates.filter((_, j) => parts.some((o, m) => k.has(m) && o.gates.includes(j))), towers: towers.filter(o => k.has(o.k)).map(o => o.p), ...(waters.length ? { waters } : {}), ...(ends.length ? { bastions: ends } : {}) }
    }
    const touched = new Set(mine.map(u => Number(u.key.split('.')[1]))), rest = pick(new Set([-1, ...parts.keys()].filter(k => !touched.has(k)))), out: WallCircuit[] = []
    // Gates that belong to no wall stay with the rest.
    rest.gates.push(...c.gates.filter((_, j) => !parts.some(o => o.gates.includes(j))))
    if (rest.spans.length || rest.towers.length || rest.gates.length) out.push(rest.solid && !rest.spans.length ? without(rest) : rest)
    for (const u of mine) {
      const e = all[u.key]!, own = pick(new Set([Number(u.key.split('.')[1])]))
      if (e.gone) continue
      if (u.solid || !reshaped(e, u)) { out.push({ ...own, ...looksOf(e) }); continue }
      const now = unitNow(w, edits, u.key)!, was = parts[Number(u.key.split('.')[1])]!, line = was.closed ? [...was.pts, was.pts[0]!] : was.pts
      const { path, ...made } = raise({ line: now.line, closed: now.closed, towers: now.towers, open: e.open ?? [], round: e.round ?? 0 }, { gates: own.gates, waters: own.waters ?? [], bastions: own.bastions ?? [], line }, t, fresh)
      const { waters: _w, bastions: _b, ...bare } = own
      strip(path, line, own.width * 0.46 * (e.thick ?? 1) + 0.6)
      if (made.spans.length) out.push(raised({ ...bare, ...made, ...looksOf(e, { ...own, bent: true }) }))
    }
    return out
  })
  const drawn: Fence[] = [], fences = w.fences.flatMap((f, i): Fence[] => {
    const e = all[`f${i}`]
    if (!e) return [f]
    if (e.gone) return []
    const { kind, height, round, stone } = { ...f, ...e }, look = { ...(e.kind || e.line ? { own: true as const } : {}), stone: kind ? kind === 'stone' : stone, ...(kind ? { kind } : {}), ...(height ? { height } : {}), ...(round === undefined ? {} : { round }) }
    if (!e.line && !e.open?.length) return [{ pts: f.pts, ...look }]
    const u = unitNow(w, edits, `f${i}`)!
    drawn.push(...rowsOf(u.line, u.closed, e.open).map(pts => ({ pts, ...look })))
    return []
  })
  for (const k of keys) {
    const e = all[k]!, u = k[0] === 'n' ? unitNow(w, edits, k) : null
    if (!u || e.gone) continue
    if (u.sort === 'fence') { drawn.push(...rowsOf(u.line, u.closed, e.open).map(pts => ({ pts, own: true as const, stone: u.kind === 'stone', kind: u.kind!, ...(e.height ? { height: e.height } : {}), ...(e.round ? { round: e.round } : {}) }))); continue }
    // The parapet looks away from the middle of the town, or out of the ring.
    const mid = lerp(u.line[0]!, u.line[1]!, 0.5), wrong = u.closed ? signedArea(u.line) < 0 : dot(outward(u.line[0]!, u.line[1]!), sub(mid, w.centre)) < 0, m = u.line.length, legs = u.closed ? m : m - 1
    const { path, ...made } = raise(wrong ? { line: [...u.line].reverse(), closed: u.closed, towers: u.towers.map(i => m - 1 - i), open: (e.open ?? []).map(i => (u.closed ? (2 * m - 2 - i) % m : legs - 1 - i)), round: e.round ?? 0 } : { line: u.line, closed: u.closed, towers: u.towers, open: e.open ?? [], round: e.round ?? 0 }, { gates: [], waters: [], bastions: [], line: [] }, t, fresh)
    strip(path, null, WIDE * 0.46 * (e.thick ?? 1) + 0.6)
    if (made.spans.length) circuits.push(raised({ role: 'city', width: WIDE, ...made, ...looksOf(e, { bent: true } as WallCircuit) }))
  }
  return { ...parted(circuits, built, w.circuits, w.towerRadius), fences, drawn, strips }
}
const without = ({ solid: _, ...c }: WallCircuit): WallCircuit => c

// ---- changes of a line by hand; each gives the whole line anew ----

export type Lined = Required<Pick<WallEdit, 'line' | 'towers' | 'open'>> & { closed: boolean }
export const linedOf = (u: Unit, e: WallEdit | undefined): Lined => ({ line: u.line, closed: u.closed, towers: [...u.towers], open: [...(e?.open ?? [])] })
export const moveNode = (l: Lined, i: number, to: Pt): Lined => ({ ...l, line: l.line.map((p, k) => (k === i ? tidy(to) : p)) })
/** A new corner on the stretch after a corner. */
export const addNode = (l: Lined, after: number, at: Pt, tower = false): Lined => {
  const up = (k: number) => (k > after ? k + 1 : k)
  return { ...l, line: [...l.line.slice(0, after + 1), tidy(at), ...l.line.slice(after + 1)], towers: [...l.towers.map(up), ...(tower ? [after + 1] : [])].sort((a, b) => a - b), open: l.open.flatMap(k => (k === after ? [k, k + 1] : [up(k)])) }
}
/** Without this corner; its two stretches become one. A line keeps two corners, a ring three. */
export const dropNode = (l: Lined, i: number): Lined | null => {
  const n = l.line.length
  if (n <= (l.closed ? 3 : 2)) return null
  const before = (i + n - 1) % n, down = (k: number) => (k > i ? k - 1 : k), joined = l.open.includes(i) && l.open.includes(before)
  return { ...l, line: l.line.filter((_, k) => k !== i), towers: l.towers.filter(k => k !== i).map(down), open: l.open.filter(k => k !== i && k !== before).map(down).concat(joined ? [down(before)] : []) }
}
export const turnTower = (l: Lined, i: number): Lined => ({ ...l, towers: l.towers.includes(i) ? l.towers.filter(k => k !== i) : [...l.towers, i].sort((a, b) => a - b) })
/** Every other tower goes; those at the ends of an open wall stay. */
export const fewerTowers = (l: Lined): Lined => { const t = [...l.towers].sort((a, b) => a - b); return { ...l, towers: t.filter((k, i) => i % 2 === 0 || (!l.closed && k === l.line.length - 1)) } }
/** Takes one stretch away or puts it back. */
export const turnLeg = (l: Lined, i: number): Lined => ({ ...l, open: l.open.includes(i) ? l.open.filter(k => k !== i) : [...l.open, i].sort((a, b) => a - b) })
/** The stretch closest to a point: the number of its first corner. */
export function legAt(l: Pick<Lined, 'line' | 'closed'>, p: Pt, round = 0): { leg: number; d: number } {
  const { pts, at } = bent(l.line, l.closed, round), ends = [...at.slice(1), ...(l.closed ? [pts.length - 1] : [])]
  return ends.map((e, leg) => ({ leg, d: lineDistance(p, pts.slice(at[leg], e + 1)) })).reduce((a, b) => (b.d < a.d ? b : a), { leg: 0, d: Infinity })
}
/** The wall or fence under a point. Those that are gone answer too. `thick` is the thickness of walls in this style, `fence` the metres at which a fence answers. */
export function unitAt(w: Walls, edits: Walling | undefined, p: Pt, reach: { thick: number; fence: number }): { unit: Unit; leg: number } | null {
  let best: { unit: Unit; leg: number } | null = null, top = Infinity
  for (const u of allUnits(w, edits)) {
    const e = edits?.[u.key], most = u.sort === 'fence' ? reach.fence : (u.wide ?? WIDE) * 0.28 * reach.thick * (e?.thick ?? 1) + 0.7
    if (u.line.every(q => q[0] < p[0] - most) || u.line.every(q => q[0] > p[0] + most) || u.line.every(q => q[1] < p[1] - most) || u.line.every(q => q[1] > p[1] + most)) { if (!e?.round) continue }
    const { d, leg } = legAt(u, p, u.sort === 'wall' ? e?.round ?? 0 : 0), off = d - (u.sort === 'wall' ? 0.6 : 0)
    if (d < most && off < top) { best = { unit: u, leg }; top = off }
  }
  return best
}
/** Corners of a new wall that get a tower: both ends, and between them never two side by side. */
export function towersAlong(line: readonly Pt[], closed: boolean): number[] {
  const out = [0], n = line.length, room = 17
  for (let i = 1; i < n; i++) if (dist(line[i]!, line[out.at(-1)!]!) >= room && (closed || i === n - 1 || dist(line[i]!, line[n - 1]!) >= room) && (!closed || dist(line[i]!, line[0]!) >= room)) out.push(i)
  return !closed && out.at(-1) !== n - 1 ? [...out, n - 1] : out
}
export const lengthOf = (u: Pick<Unit, 'line' | 'closed'>): number => u.line.reduce((s, p, i) => (i ? s + dist(p, u.line[i - 1]!) : 0), u.closed ? dist(u.line[0]!, u.line.at(-1)!) : 0)

/** All fences of a finished city, those of the map and those of the user. */
export const fencesOf = (city: Pick<City, 'given' | 'fences'>): readonly Fence[] => (city.fences?.length ? [...(city.given?.fences ?? []), ...city.fences] : city.given?.fences ?? [])
/** What a fence looks like in this style; null when it is not drawn. A kind that the user chose for this very fence wins over the choice for the city. */
export function fenceLook(f: Fence, { fences: s }: Pick<StyleOptions, 'fences'>): { kind: FenceKind; height: number; round: number } | null {
  if (s.kind === 'none' && !f.own) return null
  return { kind: f.own || s.kind === 'map' || s.kind === 'none' ? kindOf(f) : s.kind, height: s.height * (f.height ?? 1), round: f.round ?? s.round }
}
/** What of the edits changes the ground and the streets, and not the look of the stones alone. */
export const tracesOf = (w: Walling | undefined): string => JSON.stringify(Object.entries(w ?? {}).filter(([, e]) => e.gone || e.line || e.open?.length || e.round || e.thick).map(([k, e]) => [k, e.gone, e.line, e.closed, e.open, e.round, e.thick]))
