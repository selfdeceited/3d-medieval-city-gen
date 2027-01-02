import { armsOf } from '../../core/arms.ts'
import type { City, Gate, WallCircuit } from '../../core/city.ts'
import { add, centroid, dist, dot, lerp, lineDistance, outward, pointInRing, scale, segmentDistance, sub, unit, type Pt, type Ring } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'
import { circle, rgb, shade, type MeshSink, type Rgb, type V3 } from '../../core/mesh.ts'
import type { Merlon, StyleOptions } from '../../core/options.ts'
import { Rng } from '../../core/random.ts'
import { fallen } from '../../core/ruins.ts'
import { lookAt, towerSize } from '../../core/site.ts'
import { buildGate, gatePlan } from './gate.ts'
import type { Floor } from './floors.ts'
import { buildKeep, keepTop } from './keeps.ts'
import { wallColours, type WallColours } from './palette.ts'
import { buildTower, slit, tooth, type TowerSpec } from './tower.ts'
import { buildWaterGate } from './waterGate.ts'

/** What a circuit looks like. MFCG draws every wall as thick as a house, so the 3D wall is slimmer and centred on the same line. */
export interface WallShape { thickness: number; height: number; towerRadius: number; towerHeight: number; gateRadius: number }

/** `o` is the style of this very circuit, see `styleOf`. */
export function wallShape(city: City, circuit: WallCircuit, o: StyleOptions): WallShape {
  const strong = circuit.role === 'citadel', height = o.walls.height * (strong ? 1.25 : circuit.inner ? 0.88 : 1)
  return {
    thickness: circuit.width * (strong ? 0.56 : 0.46) * o.walls.thickness, height,
    towerRadius: towerSize(city, circuit),
    towerHeight: Math.max(o.walls.towerHeight * (strong ? 1.25 : 1), height + 1.5),
    gateRadius: city.towerRadius * (strong ? 0.6 : 0.5),
  }
}

/** Pieces of a wall from one tower, gate or bank to the next. Small wiggles between them go, real corners stay. */
function runsOf(circuit: WallCircuit, stops: (p: Pt) => boolean): Pt[][] {
  const same = (a: Pt, b: Pt) => dist(a, b) < 0.1, left = [...circuit.spans], out: Pt[][] = []
  while (left.length) {
    const run = [...left.shift()!]
    for (let more = true; more; ) {
      more = false
      const next = stops(run.at(-1)!) ? -1 : left.findIndex(s => same(s[0], run.at(-1)!))
      if (next >= 0) { run.push(left.splice(next, 1)[0]![1]); more = true }
      const before = stops(run[0]!) ? -1 : left.findIndex(s => same(s[1], run[0]!))
      if (before >= 0) { run.unshift(left.splice(before, 1)[0]![0]); more = true }
    }
    out.push(straighter(run, circuit.bent ? 0.08 : 1.4))
  }
  return out
}
function straighter(l: Pt[], by: number): Pt[] {
  if (l.length < 3) return l
  const a = l[0]!, b = l.at(-1)!, far = l.reduce((m, p, i) => { const d = segmentDistance(p, a, b); return d > m.d ? { d, i } : m }, { d: 0, i: 0 })
  return far.d <= by ? [a, b] : [...straighter(l.slice(0, far.i + 1), by).slice(0, -1), ...straighter(l.slice(far.i), by)]
}

/** Palisades of a drawn map stay palisades beside walls of stone. */
const forWood = (o: StyleOptions): StyleOptions => (o.walls.material === 'palisade' ? o : { ...o, walls: { ...o.walls, material: 'palisade', height: o.walls.height * 0.62, towerHeight: o.walls.towerHeight * 0.68 } })

/** The style of one wall: that of the city with what this one has of its own. */
export function styleOf(c: WallCircuit, all: StyleOptions): StyleOptions {
  const o = c.wood && !c.material ? forWood(all) : all
  if (!c.tall && !c.thick && !c.material && !c.top) return o
  const w = o.walls
  return { ...o, walls: { ...w, height: w.height * (c.tall ?? 1), thickness: w.thickness * (c.thick ?? 1), material: c.material ?? w.material, battlements: c.top ? c.top !== 'none' : w.battlements, merlons: c.top && c.top !== 'none' ? c.top : w.merlons } }
}
/** Shape of the battlements, or false without any. */
export const teethOf = (o: StyleOptions): Merlon | false => o.walls.battlements && o.walls.merlons

/** Every tower of the walls but those of the gates. It stands above the walks that lead into it on any slope. */
export function towerPlans(city: City, ground: Ground, all: StyleOptions): { circuit: WallCircuit; spec: TowerSpec; pitch: number }[] {
  const towers = city.circuits.flatMap(c => c.towers), walks: { at: Pt; z: number }[] = []
  for (const circuit of city.circuits) {
    const o = styleOf(circuit, all), s = wallShape(city, circuit, o), half = s.thickness / 2
    if (circuit.solid) { const z = keepTop(city, ground, circuit, o); for (const at of towers) if (pointInRing(at, circuit.solid) || lineDistance(at, circuit.solid, true) < 3) walks.push({ at, z }); continue }
    if (o.walls.material === 'palisade') continue
    for (const [a, b] of circuit.spans) for (const p of [a, b]) if (dist(a, b) > 0.05 && towers.some(t => dist(t, p) < 1)) {
      const d = outward(a, b)
      walks.push({ at: p, z: Math.max(...[-half, 0, half + 0.8].map(k => ground.height(p[0] + d[0] * k, p[1] + d[1] * k))) + s.height - 1.1 })
    }
  }
  return city.circuits.flatMap(circuit => {
    const o = styleOf(circuit, all), wood = o.walls.material === 'logs' || o.walls.material === 'palisade', shape = wallShape(city, circuit, o), { crown } = circuit, four = crown === 'square' || crown === 'peak', square = four || towerSides(o) === 4
    return circuit.towers.map(at => {
      const own = lookAt(circuit.looks, at), r = new Rng(o.seed, 31, at[0] * 10, at[1] * 10), radius = shape.towerRadius * r.range(0.94, 1.06) * (own?.size ?? 1), land = ground.height(...at), usual = land + shape.towerHeight * r.range(0.95, 1.08), least = Math.max(-Infinity, ...walks.filter(w => dist(w.at, at) < 1).map(w => w.z + 2.6))
      return { circuit, pitch: own?.pitch ?? o.walls.towerPitch, spec: {
        at, radius: four ? radius * 1.3 : square ? radius * SQUARE : radius, top: Math.max(land + (Math.max(usual, least) - land) * (own?.height ?? 1), least), roof: own?.roof ?? (crown === 'cone' || crown === 'peak' ? 'cone' : o.walls.towerRoof),
        battlements: teethOf(o), sides: four ? 4 : towerSides(o), flare: wood ? 0.15 : 0.9, ...(o.walls.towerPlan === 'tapered' && !four ? { tapered: true } : {}), phase: circuit.turn === undefined ? (square ? alongWall(circuit.spans, at) : r.next()) : circuit.turn + Math.PI / 4, flag: r.chance(circuit.role === 'citadel' ? 0.8 : 0.3),
      } }
    })
  })
}

/** Platforms of the castle, and the tops of towers without a roof. */
export const keepFloors = (city: City, ground: Ground, o: StyleOptions): Floor[] => city.circuits.flatMap(c => (c.solid ? [{ ring: c.solid, z: keepTop(city, ground, c, styleOf(c, o)) }] : []))
export const towerFloors = (city: City, ground: Ground, o: StyleOptions): Floor[] => towerPlans(city, ground, o).flatMap(({ spec: t }) => (t.roof === 'open' ? [{ at: t.at, r: t.radius, z: t.top }] : []))

/** Battlements of a tower reach out past its body. */
const HEAD = 0.75

export function buildWalls(city: City, ground: Ground, o: StyleOptions, all: MeshSink): void {
  // Walls of one city may differ in stuff and size, and still meet at a tower.
  const arms = armsOf(city), dress = (own: StyleOptions) => { const { material } = own.walls, wood = material === 'logs' || material === 'palisade'; return { o: own, material, wood, teeth: teethOf(own), sink: material === 'stone' ? all : all.swap('masonry', wood ? 'logs' : material), c: wallColours(own, arms) } }
  const usual = dress(o), dressed = city.circuits.map(k => { const own = styleOf(k, o); return own === o ? usual : dress(own) }), towers = city.circuits.flatMap((k, i) => k.towers.map(at => ({ at, r: wallShape(city, k, dressed[i]!.o).towerRadius })))
  const gates = city.circuits.flatMap((k, i) => k.gates.map(g => ({ g, r: wallShape(city, k, dressed[i]!.o).gateRadius }))), stops = (p: Pt) => towers.some(q => dist(q.at, p) < 1) || gates.some(({ g }) => g.jambs.some(j => dist(j, p) < 0.5))
  const capped: Pt[] = []
  for (const [i, circuit] of city.circuits.entries()) {
    const { o, sink, c, material, wood, teeth } = dressed[i]!
    if (circuit.solid) { buildKeep(sink, ground, city, circuit, keepTop(city, ground, circuit, o), teeth, c); continue }
    const shape = wallShape(city, circuit, o), wet = (p: Pt) => (circuit.waters ?? []).some(w => dist(w.a, p) < 0.5 || dist(w.b, p) < 0.5)
    // Ends run into the middle of a tower, so no seam shows.
    const end = (p: Pt): { p: Pt; hidden: number } => {
      for (const { g, r } of gates) for (const side of [0, 1] as const) if (dist(g.jambs[side], p) < 0.5) return gateEnd(g, r, side)
      const t = towers.find(q => dist(q.at, p) < 1)
      if (t) return { p, hidden: t.r + HEAD }
      const known = capped.some(q => dist(q, p) < 0.1), radius = shape.thickness * 0.72
      capped.push(p)
      // A wall that ends in the open is closed by a small turret.
      if (!known) buildTower(sink, ground, { at: p, radius, top: ground.height(...p) + shape.height + 0.8, roof: 'open', battlements: teeth, sides: 10, flare: 0.5, phase: 0, flag: false }, c)
      return { p, hidden: radius + HEAD }
    }
    for (const w of circuit.waters ?? []) {
      const a = end(w.a), b = end(w.b)
      buildWaterGate(sink, all, ground, { ...w, a: a.p, b: b.p }, [a.hidden, b.hidden], shape, teeth, wood, c)
    }
    for (const run of runsOf(circuit, p => stops(p) || wet(p))) {
      // Ends that meet each other close a ring without towers.
      const ring = run.length > 3 && dist(run[0]!, run.at(-1)!) < 0.1, a = ring ? { p: run[0]!, hidden: 0 } : end(run[0]!), b = ring ? { p: run[0]!, hidden: 0 } : end(run.at(-1)!), path = [a.p, ...run.slice(1, -1), b.p]
      if (falls(circuit, lerp(a.p, b.p, 0.5), o)) broken(sink, all, ground, path, shape, c, wood, o.environment.grassColour)
      else if (material === 'palisade') path.slice(1).forEach((q, i) => palisade(all, ground, path[i]!, q, i ? 0 : a.hidden, i < path.length - 2 ? 0 : b.hidden, shape, c))
      else curtain(sink, ground, path, a.hidden, b.hidden, shape, teeth, c, material === 'logs')
    }
  }
  for (const { circuit, spec, pitch } of towerPlans(city, ground, o)) { const d = dressed[city.circuits.indexOf(circuit)]!; if (!circuit.solid && falls(circuit, [spec.at[0] + 1, spec.at[1]], o)) stump(d.sink, all, ground, spec, d.c, o.environment.grassColour); else buildTower(d.sink, ground, spec, { ...d.c, pitch }) }
  for (const [i, circuit] of city.circuits.entries()) {
    const { o, sink, c, material, teeth } = dressed[i]!
    const shape = wallShape(city, circuit, o)
    for (const g of circuit.gates) buildGate(sink, ground, g, shape, o, c, circuit.looks)
    if (material !== 'palisade') for (const ring of circuit.bastions ?? []) bastion(sink, ground, ring, circuit, shape, teeth, c)
  }
}

/** Earth behind the wall of a corner work, paved level with the walk, and a small round turret on its point. */
function bastion(sink: MeshSink, ground: Ground, ring: Ring, circuit: WallCircuit, s: WallShape, battlements: Merlon | false, c: WallColours): void {
  const pts = ring.flatMap((a, i) => { const b = ring[(i + 1) % ring.length]!, n = Math.max(1, Math.round(dist(a, b) / 8)); return Array.from({ length: n }, (_, k) => ({ p: lerp(a, b, k / n), to: lerp(a, b, (k + 1) / n) })) }), half = s.thickness / 2
  const gorge: Pt[] = []
  // The walk lies on the highest ground across the wall, and so does the floor behind it.
  const heart = centroid(ring), level = (p: Pt) => { const d = unit(sub(p, heart)); return Math.max(...[-half, 0, half].map(o => ground.height(...add(p, scale(d, o))))) + s.height - 1.13 }, z = pts.map(o => level(o.p)), top: V3 = [...heart, z.reduce((a, b) => a + b, 0) / z.length], stone = sink.get('masonry', 'base', heart)
  pts.forEach(({ p, to }, i) => {
    const h = z[(i + 1) % z.length]!, mid = lerp(p, to, 0.5)
    stone.polygon([top, [...p, z[i]!], [...to, h]], c.walk)
    if (circuit.spans.some(([a, b]) => segmentDistance(mid, a, b) < 0.6)) return
    gorge.push(p, to)
    const foot = (q: Pt) => ground.height(...q) - 0.9
    stone.quad([...p, foot(p)], [...to, foot(to)], [...to, h], [...p, z[i]!], c.stone)
  })
  const back = centroid(gorge.length > 2 ? gorge : ring), tip = ring.reduce((a, q) => (dist(q, back) > dist(a, back) ? q : a))
  buildTower(sink, ground, { at: tip, radius: 1.7, top: level(tip) + 3.6, roof: 'cone', battlements, sides: 8, flare: 0.3, phase: 0, flag: false }, c)
}

/** A square tower stands with one side along the longest wall that meets it. */
const alongWall = (spans: readonly (readonly [Pt, Pt])[], at: Pt): number => {
  let most = 0, turn = 0
  for (const [a, b] of spans) if (dist(a, b) > most && lineDistance(at, [a, b], false) < 2.5) { most = dist(a, b); turn = Math.atan2(b[1] - a[1], b[0] - a[0]) }
  return turn + Math.PI / 4
}

/** Log towers have eight walls, stone ones are round. */
export const towerSides = (o: StyleOptions): number => (o.walls.towerPlan === 'square' ? 4 : o.walls.material === 'logs' || o.walls.material === 'palisade' || o.walls.towerRoof === 'pagoda' ? 8 : 16)
/** Radius of the corners of a square tower as wide as a round one. */
export const SQUARE = 1.25

/** Where the wall meets the gate: in the middle of its tower, or in the side of the gatehouse. */
function gateEnd(g: Gate, r: number, side: 0 | 1): { p: Pt; hidden: number } {
  const { frame, flank, half } = gatePlan(g, r), j = sub(g.jambs[side], g.pos), other = sub(g.jambs[1 - side as 0 | 1], g.pos)
  const left = (p: Pt) => frame.dir[0] * p[1] - frame.dir[1] * p[0]
  const way = left(j) > left(other) ? 1 : -1
  return g.bare?.includes(way) ? { p: frame.pt(0, way * (half + 1)), hidden: 1.6 } : { p: frame.pt(0, way * flank), hidden: r }
}

const STEP = 8, PIECE = 96
/** The walls of the castle are kept up the longest. */
const falls = (c: WallCircuit, at: Pt, o: StyleOptions): boolean => (c.role !== 'citadel' || o.ruins.walls >= 1) && fallen(at, o)

/** What is left of a stretch of a wall: a broken edge, a breach or two down to the ground, fallen stones and grass. A palisade keeps some of its logs. */
function broken(sink: MeshSink, all: MeshSink, ground: Ground, path: readonly Pt[], s: WallShape, c: WallColours, wood: boolean, grass: string): void {
  const l = path.slice(1).reduce((a, q, i) => a + dist(path[i]!, q), 0), r = new Rng(214, Math.round(path[0]![0] * 10), Math.round(path[0]![1] * 10)), wide = wood ? 0.8 : 1.6, thick = wood ? 0.6 : s.thickness, green = rgb(grass)
  const holes = Array.from({ length: l > 60 ? 2 : 1 }, (_, i) => ({ at: l * (l > 60 ? 0.3 + 0.4 * i : 0.5) + r.range(-0.12, 0.12) * l, half: Math.min(l * 0.18, r.range(3, 8)) }))
  let gone = 0
  path.slice(1).forEach((b, i) => {
    const a = path[i]!, long = dist(a, b), d = unit(sub(b, a)), out = outward(a, b), n = Math.max(1, Math.round(long / wide)), w = long / n
    for (let k = 0; k < n; k++) {
      const x = gone + (k + 0.5) * w, p = lerp(a, b, (k + 0.5) / n), z = ground.height(...p), low = Math.min(...[-1, 1].flatMap(u => [-1, 1].map(v => ground.height(...add(add(p, scale(d, (u * w) / 2)), scale(out, (v * thick) / 2)))))) - 0.9, home = lerp(a, b, Math.min(1, ((Math.floor((k * w) / PIECE) + 0.5) * PIECE) / long))
      // Beside a tower it stands nearly whole, towards a breach it goes down.
      const off = Math.min(...holes.map(h => Math.abs(x - h.at) - h.half)), rise = Math.max(0, Math.min(1, off / (s.height * 1.1))), top = Math.max(0.15, Math.round(((s.height - 0.4) * rise * (1 - 0.28 * r.next())) / 0.45) * 0.45), m = sink.get('masonry', 'base', home)
      if (wood) { if (off > 0 && r.chance(0.35 + 0.5 * rise)) m.box(p, d, w * 0.9, thick, low, z + Math.max(0.5, s.height * r.range(0.3, 1) * rise), shade(c.stone, r.range(0.7, 1)), { top: true }) }
      else {
        if (top > 0.3) m.box(p, d, w + 0.02, thick, low, z + top, shade(c.stone, r.range(0.86, 1.02)), { top: true })
        if (top > 1.2 && r.chance(0.45)) all.get('turf', 'detail', home).box(p, d, w, thick + 0.1, z + top - 0.02, z + top + r.range(0.1, 0.25), shade(green, r.range(0.7, 0.9)), { top: true })
      }
      if (off < 4 && !wood) for (let j = 0; j < 2; j++) { const q = add(add(p, scale(out, r.range(-1, 1) * (thick + 2.5))), scale(d, r.range(-1, 1))), size = r.range(0.4, 1.5), t = r.range(0, 3), g = ground.height(...q); m.box(q, [Math.cos(t), Math.sin(t)], size, size * 0.75, g - 0.4, g + size * r.range(0.3, 0.65), shade(c.stone, r.range(0.8, 1)), { top: true }) }
    }
    gone += long
  })
}

/** A tower without its head: the drum broken off aslant. */
function stump(sink: MeshSink, all: MeshSink, ground: Ground, t: TowerSpec, c: WallColours, grass: string): void {
  const r = new Rng(215, Math.round(t.at[0] * 10), Math.round(t.at[1] * 10)), n = Math.max(12, t.sides), low = ground.range(circle(t.at, t.radius, 8)).min, tall = (t.top - low) * r.range(0.6, 0.95), lean = r.range(0, Math.PI * 2), m = sink.get('masonry', 'base', t.at), thick = Math.min(1.1, t.radius * 0.4), at = t.radius - thick / 2, green = rgb(grass)
  for (let i = 0; i < n; i++) {
    const a = t.phase + ((i + 0.5) / n) * Math.PI * 2, p = add(t.at, [Math.cos(a) * at, Math.sin(a) * at]), d: Pt = [-Math.sin(a), Math.cos(a)], w = 2 * t.radius * Math.tan(Math.PI / n) + 0.05, top = low + Math.max(1, Math.round((tall * (0.62 + 0.38 * Math.cos(a - lean)) * r.range(0.86, 1)) / 0.45) * 0.45)
    m.box(p, d, w, thick, low - 0.9, top, shade(c.stone, r.range(0.86, 1.02)), { top: true })
    if (r.chance(0.35)) all.get('turf', 'detail', t.at).box(p, d, w * r.range(0.5, 1), thick * r.range(0.5, 1.1), top - 0.02, top + r.range(0.08, 0.2), shade(green, r.range(0.7, 0.9)), { top: true })
  }
  for (let i = 0; i < 14; i++) { const a = r.range(0, 7), q = add(t.at, scale([Math.cos(a), Math.sin(a)], r.range(0, 1.7) * t.radius)), size = r.range(0.4, 1.4), g = ground.height(...q); m.box(q, [Math.cos(i), Math.sin(i)], size, size * 0.75, g - 0.4, g + size * r.range(0.3, 0.65), shade(c.stone, r.range(0.8, 1)), { top: true }) }
}

/** A wall along a line with corners. */
function curtain(sink: MeshSink, ground: Ground, path: readonly Pt[], hiddenA: number, hiddenB: number, s: WallShape, battlements: Merlon | false, c: WallColours, roofed = false): void {
  const legs = path.slice(1).map((b, i) => ({ a: path[i]!, b, l: dist(path[i]!, b), out: outward(path[i]!, b) })).filter(l => l.l > 0.05), half = s.thickness / 2
  if (!legs.length) return
  const closed = dist(legs[0]!.a, legs.at(-1)!.b) < 0.1
  /** Nodes with the direction outwards. At a corner both sides are cut to the same edge. */
  const nodes: { p: Pt; out: Pt; s: number }[] = [], joint = (u: Pt, v: Pt): Pt => { const m = unit(add(u, v)); return scale(m, 1 / Math.max(0.55, dot(m, u))) }
  const turns: number[] = []
  let l = 0
  legs.forEach((g, i) => {
    if (i && dot(legs[i - 1]!.out, g.out) < 0.92) turns.push(l)
    const n = Math.max(1, Math.ceil(g.l / STEP)), before = legs[i - 1] ?? (closed ? legs.at(-1)! : null)
    for (let k = 0; k < n; k++) nodes.push({ p: lerp(g.a, g.b, k / n), out: k || !before ? g.out : joint(before.out, g.out), s: l + (g.l * k) / n })
    l += g.l
  })
  nodes.push({ p: legs.at(-1)!.b, out: closed ? nodes[0]!.out : legs.at(-1)!.out, s: l })
  const n = nodes.length - 1, off = (i: number, o: number): Pt => add(nodes[i]!.p, scale(nodes[i]!.out, o))
  /** Node before a distance along the wall and the share of the way to the next one. */
  const find = (x: number): [number, number] => { let i = 0; while (i < n - 1 && nodes[i + 1]!.s <= x) i++; return [i, Math.max(0, Math.min(1, (x - nodes[i]!.s) / (nodes[i + 1]!.s - nodes[i]!.s)))] }
  const place = (x: number, o: number): Pt => { const [i, t] = find(x); return lerp(off(i, o), off(i + 1, o), t) }, home = (x: number): Pt => place(Math.min(l, (Math.floor(x / PIECE) + 0.5) * PIECE), 0)
  const across = nodes.map((_, i) => [-half, 0, half + 0.8].map(o => ground.height(...off(i, o))))
  const high = across.map(v => Math.max(...v)), low = across.map((_, i) => Math.min(...across.slice(Math.max(0, i - 1), i + 2).flat()) - 0.9)
  const at = (i: number, o: number, z: number): V3 => [...off(i, o), z]
  const lip = half + 0.35, inner = lip - 0.55
  for (let i = 0; i < n; i++) {
    const m = (nodes[i]!.s + nodes[i + 1]!.s) / 2, stone = sink.get('masonry', 'base', home(m))
    // Cross-section from the outer foot over the parapet and walk to the inner foot: [offset, height at node, colour of the face that follows].
    const section = (k: number): [number, number, Rgb][] => {
      const walk = high[k]! + s.height - 1.1, sill = walk + (battlements ? 0.95 : 1.2)
      return [
        [half + 0.75, low[k]!, c.base], [half, high[k]! + 2, c.stone], [half, walk - 0.6, c.trim], [lip, walk - 0.1, c.stone],
        [lip, sill, c.trim], [inner, sill, c.stone], [inner, walk, c.walk], [-half, walk, shade(c.stone, 0.96)], [-half, low[k]!, c.stone],
      ]
    }
    const p = section(i), q = section(i + 1)
    for (let k = 0; k + 1 < p.length; k++) {
      const [o0, z0, colour] = p[k]!, [o1, z1] = p[k + 1]!
      stone.quad(at(i, o0, z0), at(i + 1, o0, q[k]![1]), at(i + 1, o1, q[k + 1]![1]), at(i, o1, z1), colour)
    }
    const a = nodes[i]!.p, b = nodes[i + 1]!.p, long = dist(a, b)
    if (long > 3 && m > hiddenA + 1 && l - m > hiddenB + 1) slit(sink.get('masonry', 'detail', home(m)), { p: place(m, half), n: outward(a, b) }, (high[i]! + high[i + 1]!) / 2 + s.height * 0.52, c.trim)
  }
  if (roofed && !battlements) {
    // Shingled roof over the walk, on posts.
    const over = lip + 0.5, back = -half - 0.4, mid = (over + back) / 2, z = (k: number) => high[k]! + s.height + 1.25
    for (let i = 0; i < n; i++) {
      const a = nodes[i]!, b = nodes[i + 1]!, m = (a.s + b.s) / 2, d = unit(sub(b.p, a.p)), roof = sink.get(c.cover, 'base', home(m)), post = sink.get('timber', 'detail', home(m)), up = 1.15
      roof.quad(at(i, over, z(i)), at(i + 1, over, z(i + 1)), at(i + 1, mid, z(i + 1) + up), at(i, mid, z(i) + up), c.roof); roof.quad(at(i + 1, back, z(i + 1)), at(i, back, z(i)), at(i, mid, z(i) + up), at(i + 1, mid, z(i + 1) + up), c.roof)
      roof.quad(at(i + 1, over, z(i + 1) - 0.1), at(i, over, z(i) - 0.1), at(i, mid, z(i) + up - 0.1), at(i + 1, mid, z(i + 1) + up - 0.1), shade(c.roof, 0.5)); roof.quad(at(i, back, z(i) - 0.1), at(i + 1, back, z(i + 1) - 0.1), at(i + 1, mid, z(i + 1) + up - 0.1), at(i, mid, z(i) + up - 0.1), shade(c.roof, 0.5))
      if (m > hiddenA && l - m > hiddenB) for (const [o, foot] of [[lip - 0.25, 0.1], [-half + 0.1, -1.1]] as const) for (const t of [0.25, 0.75]) { const h = high[i]! + (high[i + 1]! - high[i]!) * t + s.height; post.box(place(a.s + (b.s - a.s) * t, o), d, 0.18, 0.18, h + foot, h + 1.35, shade(c.stone, 0.8), {}) }
    }
  }
  if (battlements) {
    const from = hiddenA + 0.2, room = l - hiddenA - hiddenB - 0.4, count = Math.floor(room / 2.7)
    const level = (x: number) => { const [i, t] = find(x); return high[i]! + (high[i + 1]! - high[i]!) * t + s.height - 0.15 }
    for (let i = 0; i < count; i++) {
      const x = from + ((i + 0.5) * room) / count, x0 = x - 0.78, x1 = x + 0.78, top = level(x) + 0.95
      // No block bends around a corner; in a gentle curve it takes the short way.
      if (find(x0)[0] !== find(x1)[0] && turns.some(s => s > x0 && s < x1)) continue
      tooth(sink.get('masonry', 'base', home(x)), [place(x0, inner), place(x0, lip), place(x1, lip), place(x1, inner)], Math.min(level(x0), level(x1)) - 0.05, top, c.stone, battlements)
    }
  }
  const leg = legs.reduce((a, b) => (b.l > a.l ? b : a)), start = leg === legs[0] ? hiddenA + 5 : 3
  if (leg.l - (leg === legs[0] ? hiddenA : 0) - (leg === legs.at(-1) ? hiddenB : 0) > 34) stair(sink, ground, add(leg.a, scale(unit(sub(leg.b, leg.a)), start)), unit(sub(leg.b, leg.a)), leg.out, half, s.height - 1.1, c)
}

/** Sharpened logs in a row, with a boardwalk on posts behind them. */
function palisade(sink: MeshSink, ground: Ground, a: Pt, b: Pt, hiddenA: number, hiddenB: number, s: WallShape, c: WallColours): void {
  const l = dist(a, b), d = unit(sub(b, a)), out = outward(a, b), gap = 0.62, r = 0.4, under = (hidden: number) => Math.max(0, hidden * 0.9 - 1.3), from = under(hiddenA), n = Math.max(1, Math.round((l - from - under(hiddenB)) / gap)), step = (l - from - under(hiddenB)) / n
  const place = (x: number, off: number): Pt => [a[0] + d[0] * x + out[0] * off, a[1] + d[1] * x + out[1] * off]
  for (let i = 0; i < n; i++) {
    const x = from + (i + 0.5) * step, p = place(x, 0), g = ground.height(...p), t = new Rng(41, p[0] * 10, p[1] * 10), top = g + s.height + t.range(-0.3, 0.25), m = sink.get('planks', 'base', lerp(a, b, Math.min(1, ((Math.floor(x / PIECE) + 0.5) * PIECE) / l))), colour = shade(c.stone, t.range(0.86, 1.12))
    // A square log turned on its edge: two faces look out and two look in.
    const q = [place(x, r), place(x - r, 0), place(x, -r), place(x + r, 0)], ring = [q[0]!, q[1]!, q[2]!, q[3]!]
    ring.forEach((u, k) => { const w = ring[(k + 1) % 4]!; m.wall(u, w, g - 0.9, top - 0.7, colour); m.polygon([[...u, top - 0.7], [...w, top - 0.7], [...p, top]], shade(colour, 1.22)) })
  }
  const parts = Math.max(1, Math.ceil(l / STEP)), walk = s.height - 1.75
  for (let i = 0; i < parts; i++) {
    const x0 = (i * l) / parts, x1 = ((i + 1) * l) / parts, p0 = place(x0, -1.05), p1 = place(x1, -1.05), z0 = ground.height(...place(x0, 0)) + walk, z1 = ground.height(...place(x1, 0)) + walk
    if (x1 < hiddenA || x0 > l - hiddenB) continue
    const m = sink.get('planks', 'base', lerp(a, b, Math.min(1, ((Math.floor(x0 / PIECE) + 0.5) * PIECE) / l))), wood = shade(c.walk, 1.05)
    m.beam([...p0, z0], [...p1, z1], 1.4, 0.16, wood)
    for (const t of [0.05, 0.55]) { const p = place(x0 + (x1 - x0) * t, -1.6), g = ground.height(...p); m.box(p, d, 0.2, 0.2, g - 0.4, z0 + (z1 - z0) * t, shade(c.stone, 0.8), {}) }
  }
}

/** Stone steps up to the walk, along the inner face. */
function stair(sink: MeshSink, ground: Ground, a: Pt, d: Pt, out: Pt, half: number, rise: number, c: WallColours): void {
  const steps = Math.round(rise / 0.55), run = 0.75, b = sink.get('masonry', 'detail', a), top = ground.height(...a) + rise
  for (let i = 0; i < steps; i++) {
    const p = add(add(a, scale(d, (i + 0.5) * run)), scale(out, -half - 0.85)), z = top - (i * rise) / steps
    if (z > ground.height(...p) - 0.2) b.box(p, d, run, 1.7, ground.height(...p) - 0.8, z, c.walk)
  }
}
