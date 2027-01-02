import { tr } from '../core/lang.ts'
import { townArms } from './arms.ts'
import type { Gate as MapGate, GreenKind, Line, WallCircuit } from '../core/city.ts'
import { add, centroid, dist, lerp, lineDistance, scale, SegmentIndex, signedArea, sub, unit, type Pt, type Ring } from '../core/geom.ts'
import { formOf, hallSeed } from '../core/halls.ts'
import type { OwnMap } from '../core/ownMap.ts'
import type { Citadel } from './citadel.ts'
import { weave, type Fabric } from './fabric.ts'
import { cornerOf } from './faces.ts'
import { greenRings, ringsOf, type GreenRing } from './greens.ts'
import { contours } from './field.ts'
import { callSquares, gateCalls, gatesOf, labelsOf, nameStreets } from './names.ts'
import { clearOfWalls, FLAT, PASSAGE, Run } from './passage.ts'
import type { Plan } from './plan.ts'
import { TRAIL } from './outskirts.ts'
import { areaOf, inShape, pieces, simplify, walkLine, type Shape } from './poly.ts'
import { isMain, WIDTH, widthOf } from './roads.ts'
import { stageOf } from './shore.ts'
import { spotOn } from './spans.ts'

/** Usual width of a main road, for everything that needs just one number. */
const ROAD = 8, WALL = 8.8, TOWER = 8

/** Widths of a jetty at an open shore and of the stage where a ferry lands; the 3D builder knows them apart by these. */
const JETTY = 2.6, LANDING = 7
/** Paving of an embankment. */
const PROMENADE = 7

/** Half of the way into a graveyard. */
const GAP = 1.8

/** Hands a plan over to the 3D builder: nothing is left to be guessed. */
export function mapOf(p: Plan, name: string, w: Fabric = weave(p)): OwnMap {
  const walled = circuitsOf(p)
  const { site } = p, { grid: g } = site, id = new Map(p.districts.map((d, i) => [d.id, i])), greens = [...greenRings(p), ...p.castles.flatMap(c => c.greens.map(({ kind, name = '', ring }): GreenRing => ({ kind, name, ring })))]
  const titles = callSquares(p), labels = labelsOf(p.brief)
  const keeps = p.castles.length ? p.castles.map(fortOf) : p.castle && p.castleGate ? [citadelOf(p.castle, p.castleGate)] : [], lodges = p.castles.flatMap(c => c.lodges), main = p.roads.filter(isMain), land = landOf(p)
  // The border of the map is no shore: the sea goes on far behind it.
  const edge = g.half - 0.01, off = (v: number) => (Math.abs(v) >= edge ? v * 6 : v)
  const sea: Ring[] = site.land.sea === 'none' ? [] : contours(g, site.sea.map(d => -d), 0).map(r => simplify(r, 1.2, true)).filter(r => r.length > 2 && Math.abs(signedArea(r)) > 50).map(r => r.map(([x, y]): Pt => [off(x), off(y)]))
  const landings = p.ferries.flatMap(f => f.line.flatMap((q, i) => { const s = stageOf(site, q, f.ends[i]!); return s ? [s] : [] }))
  const piers: Line[] = [...p.harbours.flatMap(h => h.piers.map(q => ({ pts: [...q], width: 4.8 }))), ...p.wharves.flat().map(q => ({ pts: [...q], width: JETTY })), ...landings.map(o => ({ pts: [...o], width: LANDING }))]
  const walls = (p.stages.at(-1) ?? []).filter(r => signedArea(r) > 0).map(ring => ({ ring, width: WALL }))
  return {
    name, version: '', roadWidth: ROAD, riverWidth: Math.max(5, ...site.rivers.filter(r => !r.still).map(r => r.width)), wallThickness: WALL, towerRadius: TOWER,
    roads: main.flatMap(r => ashore(p, r.line).map(pts => ({ pts, width: widthOf(r) }))).filter(r => r.pts.length > 1),
    walls, rivers: site.rivers.map(r => ({ pts: r.line, width: r.width, ...(r.canal ? { canal: true } : {}), ...(r.still ? { still: true as const } : {}) })), planks: piers, buildings: w.houses.map(h => h.ring), prisms: [], squares: [p.market, ...p.squares], greens: greens.map(o => o.ring), fields: w.fields, trees: [], water: sea,
    districts: p.districts.map(d => ({ name: d.name, ward: d.ward, ring: pieces(d.shape).sort((a, b) => areaOf(b) - areaOf(a))[0]![0]! })),
    given: {
      seed: p.brief.seed, arms: townArms(p),
      roles: w.houses.map(h => h.role), fronts: w.houses.map(h => h.front), homes: w.houses.map(h => id.get(h.district) ?? -1),
      lanes: clearOfWalls([...p.castles.flatMap(c => c.ways.map(pts => ({ pts, width: 5, foot: false }))), ...p.roads.filter(r => !isMain(r)).map(r => ({ pts: r.line, width: WIDTH[r.kind], foot: r.kind === 'lane' })), ...w.lanes.map(l => ({ pts: l.line, width: l.width, foot: !l.apron && (!l.own || l.width < 5) }))], [...keeps, ...walled]),
      streets: nameStreets(p, w.lanes).map(({ name, main, pts, own }) => ({ name, main, pts, ...(own ? { own: true as const } : {}) })), ...(titles.some(Boolean) ? { titles } : {}), ...(labels.length ? { labels } : {}), ...sightsOf(p.brief),
      yards: w.yards.filter(y => signedArea(y.ring) - y.houses.reduce((s, h) => s + signedArea(w.houses[h]!.ring), 0) > 25).map(y => y.ring), closes: w.closes, fences: [...fencesOf(w), ...greens.filter(o => o.kind === 'cemetery').flatMap(o => graveWalls(p, o.ring))],
      circuits: [...keeps, ...walled], bridges: p.bridges.map(b => ({ path: b.line, width: b.width, kind: 'road' as const, ...bridgeName(p, b.line) })).concat(p.draws.map(d => ({ path: d.line, width: d.width, kind: 'draw' as never }))), piers, ...(p.moats.length ? { moats: p.moats.map(m => ({ pts: m.line, width: m.width })) } : {}), ...(p.quays.length ? { quays: p.quays } : {}), /* The land under a castle as large as a quarter is not made level. */ citadel: p.castles.length ? null : p.castle, ...(p.halls.length || p.inns.length || lodges.length ? { halls: [...p.halls.map(({ at, turn, model, name }) => ({ at, turn, ...(model ? { model } : {}), ...(name ? { name } : {}) })), ...p.inns.map(({ at, turn }) => ({ at, turn, name: tr('Inn') })), ...lodges.map(l => ({ at: centroid(l.ring), turn: facingOf(l.ring), ...(l.model ? { model: l.model } : {}), ...(l.name ? { name: l.name } : {}) }))], stands: [...p.halls, ...p.inns, ...lodges].map(h => h.ring), built: [...p.halls.filter(h => !h.model).flatMap(h => { const form = formOf(h, h.wish); return form === 'none' ? [] : [{ ring: h.ring, form, seed: hallSeed(p.brief.seed, h.wish), ...(h.name ? { name: h.name } : {}) }] }), ...p.inns.map((o, i) => ({ ring: o.ring, form: 'inn' as const, seed: hallSeed(p.brief.seed, 60 + i), name: tr('Inn') })), ...lodges.flatMap((l, i) => (l.model || l.form === 'none' ? [] : [{ ring: l.ring, form: l.form, seed: hallSeed(p.brief.seed, l.wish ?? 100 + i), ...(l.name ? { name: l.name } : {}) }]))] } : {}), ...(p.quarries.length ? { quarries: p.quarries.map(({ at, out }) => ({ at, out })) } : {}), ...(p.camps.length ? { huts: p.camps.reduce((s, c) => s + c.huts.length, 0), trails: p.camps.flatMap(c => c.paths.map(pts => ({ pts, width: TRAIL }))) } : {}), ...(greens.length ? { greens: greens.map(({ kind, name, gate }) => ({ kind, name, ...(gate ? { gate } : {}) })) } : {}), ...(p.ponds.length || p.marsh.pools.length ? { ponds: [...p.ponds.map(o => o.ring), ...p.marsh.pools] } : {}), ...(p.ponds.some(o => o.wish < 0) ? { oxbows: p.ponds.filter(o => o.wish < 0).length } : {}), ...(site.gullies.length ? { ravines: site.gullies.map(o => ({ pts: o.line, width: o.width })) } : {}), ...(p.marsh.land.length ? { marshes: ringsOf(p.marsh.land).map(r => simplify(r, 0.6, true)), dykes: p.marsh.dykes.map(d => ({ pts: d.line, width: d.width })) } : {}), ...(p.moles.length ? { moles: p.moles.map(m => ({ pts: m.line, width: m.width })) } : {}), ...(p.banks.flat().length ? { banks: p.banks.flat().map(pts => ({ pts, width: PROMENADE })) } : {}), ...(p.docks.length ? { docks: p.docks.map(({ at, out }) => ({ at, out })) } : {}), ...(p.mills.length ? { mills: p.mills.map(({ at, out }) => ({ at, out })) } : {}), ...(p.forts.length ? { forts: p.forts.map(({ at, out, radius }) => ({ at, out, radius })) } : {}), ...(p.chains.length ? { chains: p.chains.map(c => ({ line: [...c.line], towers: [...c.towers] })) } : {}), centre: p.anchors.market, land,
    },
  }
}

/** Grounds that may go on beyond the edge of the map. */
const ENDLESS: ReadonlySet<GreenKind> = new Set(['wood', 'meadow', 'orchard'])
/** The land with the hills, ridges and grounds that the user drew. */
function sightsOf({ hills = [], ridges = [], greens = [] }: Plan['brief']): { sights?: [Pt, Pt] } {
  const all = [...hills.map(h => ({ at: h.at, r: h.radius * (h.long ?? 1) })), ...ridges.flatMap(r => r.line.map(at => ({ at, r: r.width / 2 }))), ...greens.filter(g => !ENDLESS.has(g.kind)).flatMap(g => g.line.map(at => ({ at, r: 25 })))]
  if (!all.length) return {}
  const side = (k: 0 | 1, to: 1 | -1) => Math.round(to * Math.max(...all.map(({ at, r }) => to * at[k] + r)))
  return { sights: [[side(0, -1), side(1, -1)], [side(0, 1), side(1, 1)]] }
}

/** A road without its bridges over ravines: below them the ground is not paved. */
function ashore(p: Plan, line: Pt[]): Pt[][] {
  let out = [line]
  for (const b of p.bridges) if (b.deep) out = out.flatMap(l => {
    const run = new Run(l), [a, e] = b.line.map(q => run.near(q)) as [ReturnType<Run['near']>, ReturnType<Run['near']>]
    if (a.d > 1.5 || e.d > 1.5 || Math.abs(a.s - e.s) < 3) return [l]
    const [from, to] = a.s < e.s ? [a.s, e.s] : [e.s, a.s], at = [0]
    for (let i = 1; i < l.length; i++) at.push(at[i - 1]! + dist(l[i - 1]!, l[i]!))
    return [[...l.filter((_, i) => at[i]! < from - 0.1), run.point(from)], [run.point(to), ...l.filter((_, i) => at[i]! > to + 0.1)]].filter(o => o.length > 1)
  })
  return out
}

/** The name that the brief gives to the bridge at this place. */
function bridgeName(p: Plan, [a, b]: readonly [Pt, Pt]): { name?: string } {
  const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], own = (p.brief.bridges ?? []).filter(o => o.name).map(o => ({ name: o.name!, d: dist(spotOn(p.site, o.at)?.at ?? o.at, mid) })).sort((x, y) => x.d - y.d)[0]
  return own && own.d < 25 ? { name: own.name } : {}
}

/** Heights of the plan, no finer than the ground of the scene. */
function landOf({ site: { grid: g, height } }: Plan): OwnMap['given']['land'] {
  const every = Math.max(1, Math.floor(6 / g.cell)), n = Math.floor((g.nx - 1) / every) + 1, heights = new Float32Array(n * n)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) heights[j * n + i] = height[j * every * g.nx + i * every]!
  return { x0: g.x0, y0: g.y0, cell: g.cell * every, nx: n, ny: n, heights }
}

/** Walls as straight pieces between towers, corners and gates. */
function circuitsOf(p: Plan): WallCircuit[] {
  const real = gatesOf(p), calls = gateCalls(real, p.brief), { old } = p, core = p.stages.at(-2) ?? []
  return [...circuit({ ...p, home: p.stages.at(-1) ?? [] }, o => calls.get(real.indexOf(o))?.name), ...(old ? circuit({ walls: old.lines.map(line => ({ line })), gates: old.gates, towers: old.towers, waters: [], home: core }).map(c => ({ ...c, inner: true as const })) : [])]
}
function circuit(p: { walls: readonly { line: Pt[] }[]; gates: Plan['gates']; towers: readonly Pt[]; waters: Plan['waters']; /** The land behind the wall. */ home: Shape }, nameOf: (g: Plan['gates'][number]) => string | undefined = () => undefined): WallCircuit[] {
  const town = p.home, used = new Set<Pt>(), city: WallCircuit = { role: 'city', width: WALL, spans: [], towers: [], gates: [], waters: [] }
  for (const { line } of p.walls) {
    const closed = line.length > 3 && dist(line[0]!, line.at(-1)!) < 0.5
    let pts: Pt[] = [...line]
    if (closed && p.gates.length) {
      // Starts far from any gate, so that no gate falls on the seam.
      const open = pts.slice(0, -1), far = open.map(q => Math.min(...p.gates.map(o => dist(o.at, q)))), k = far.indexOf(Math.max(...far))
      pts = [...open.slice(k), ...open.slice(0, k + 1)]
    }
    const run = new Run(pts), gates = p.gates.map(o => ({ o, ...run.near(o.at) })).filter(({ o, d }) => d < 1.5 && !used.has(o.at)), inside = (s: number, by: number) => gates.some(o => Math.abs(o.s - s) < by)
    for (const { o, s } of gates) {
      used.add(o.at)
      const a = run.point(Math.max(0, s - PASSAGE)), b = run.point(Math.min(run.length, s + PASSAGE)), along = unit(sub(b, a)), across: Pt = [along[1], -along[0]], out = inShape(add(o.at, scale(across, 7)), town) ? scale(across, -1) : across
      // A road that meets the wall aslant still goes straight through the gate.
      const dir = Math.abs(o.out[0] * along[0] + o.out[1] * along[1]) > FLAT ? out : o.out
      const name = nameOf(o)
      city.gates.push({ pos: o.at, dir, jambs: [a, b], roadWidth: ROAD, ...(name ? { name } : {}) })
    }
    const stops: { s: number; tower: boolean }[] = [...run.at.map(s => ({ s, tower: false })), ...p.towers.map(t => run.near(t)).filter(o => o.d < 0.6).map(o => ({ s: o.s, tower: true }))].filter(o => !inside(o.s, o.tower ? 13 : PASSAGE + 1.5)), nodes: typeof stops = []
    // A tower stands on the corner itself.
    for (const o of stops.sort((a, b) => a.s - b.s)) { const last = nodes.at(-1); if (last && o.s - last.s < 5) { last.tower ||= o.tower } else nodes.push({ ...o }) }
    for (const o of nodes) if (o.tower) { const q = run.point(o.s); if (!city.towers.some(t => dist(t, q) < 6)) city.towers.push(q) }
    const cuts = [...nodes.map(o => o.s), ...gates.flatMap(o => [o.s - PASSAGE, o.s + PASSAGE]).filter(s => s > 0 && s < run.length)].sort((a, b) => a - b)
    for (let i = 1; i < cuts.length; i++) { const a = cuts[i - 1]!, b = cuts[i]!; if (b - a > 1 && !inside((a + b) / 2, PASSAGE - 0.1)) { const span = [run.point(a), run.point(b)] as const, w = p.waters.find(o => o.arches && lineDistance(lerp(o.a, o.b, 0.5), span) < 1); if (w) city.waters!.push({ a: span[0], b: span[1], width: w.width, arches: true }); else city.spans.push(span) } }
  }
  // Over a wide river the towers may stand alone: the town behind them is open to the water.
  for (const w of p.waters) if (!w.arches) { for (const q of [w.a, w.b]) if (!city.towers.some(t => dist(t, q) < 6) && !p.gates.some(o => dist(o.at, q) < 18)) city.towers.push(q); city.waters!.push({ a: w.a, b: w.b, width: w.width, arches: false }) }
  if (!city.waters!.length) delete city.waters
  return city.spans.length ? [city] : []
}

/** Where the front of such a building looks, degrees from east to north. */
const facingOf = (r: Ring): number => { const a = lerp(r[1]!, r[2]!, 0.5), b = lerp(r[0]!, r[3]!, 0.5); return (Math.atan2(a[1] - b[1], a[0] - b[0]) * 180) / Math.PI }

/** A castle drawn by hand: its outer wall and those between the yards. */
function fortOf(c: Citadel): WallCircuit {
  const out: WallCircuit = { role: 'citadel', width: WALL, spans: [], towers: [...c.towers], gates: [], ...(c.bastions.length ? { bastions: c.bastions } : {}) }
  for (const { line, gate } of [{ line: [...c.ring, c.ring[0]!], gate: c.gate }, ...c.inner]) {
    if (!gate) { out.spans.push(...line.slice(1).map((q, i): [Pt, Pt] => [line[i]!, q])); continue }
    const run = new Run(line), { s } = run.near(gate.at), inside = (x: number) => Math.abs(x - s) < PASSAGE + 0.1, jambs = [run.point(s - PASSAGE), run.point(s + PASSAGE)] as const
    out.gates.push({ pos: gate.at, dir: gate.out, jambs, roadWidth: 5.5 })
    const cuts = [...run.at, ...c.towers.map(t => run.near(t)).filter(o => o.d < 0.6).map(o => o.s)].filter(x => !inside(x)).concat(s - PASSAGE, s + PASSAGE).sort((a, b) => a - b).filter((x, i, all) => !i || x - all[i - 1]! > 0.5)
    for (let i = 1; i < cuts.length; i++) if (!inside((cuts[i - 1]! + cuts[i]!) / 2)) out.spans.push([run.point(cuts[i - 1]!), run.point(cuts[i]!)])
  }
  return out
}

function citadelOf(ring: Ring, { at: pos, out, side: k }: NonNullable<Plan['castleGate']>): WallCircuit {
  const n = ring.length, a = ring[k]!, b = ring[(k + 1) % n]!, l = dist(a, b), d = unit(sub(b, a)), s = dist(a, pos)
  const gate: MapGate = { pos, dir: out, jambs: [add(pos, scale(d, -PASSAGE)), add(pos, scale(d, PASSAGE))], roadWidth: 5.5 }, spans: [Pt, Pt][] = []
  ring.forEach((q, i) => { const o = ring[(i + 1) % n]!; if (i !== k) spans.push([q, o]); else { if (s - PASSAGE > 1) spans.push([a, gate.jambs[0]]); if (l - s - PASSAGE > 1) spans.push([gate.jambs[1], b]) } })
  return { role: 'citadel', width: WALL, spans, towers: [...ring], gates: [gate] }
}

/** A low wall around a graveyard, open where the nearest street passes. */
function graveWalls(p: Plan, ring: Ring): { pts: Pt[]; stone: boolean }[] {
  const steps = walkLine([...ring, ring[0]!], 1), off = (q: Pt) => p.roads.reduce((m, r) => Math.min(m, lineDistance(q, r.line) - widthOf(r) / 2), Infinity), gate = steps.reduce((m, q) => { const d = off(q); return d < m.d ? { q, d } : m }, { q: steps[0]!, d: Infinity }).q
  return ring.flatMap((a, i) => {
    const b = ring[(i + 1) % ring.length]!, l = dist(a, b), t = Math.max(0, Math.min(l, ((gate[0] - a[0]) * (b[0] - a[0]) + (gate[1] - a[1]) * (b[1] - a[1])) / l)), near = dist(gate, lerp(a, b, t / l))
    if (near >= GAP) return [{ pts: [a, b], stone: true }]
    const h = Math.sqrt(GAP * GAP - near * near), at = (s: number) => lerp(a, b, s / l)
    return [...(t - h > 0.6 ? [{ pts: [a, at(t - h)], stone: true }] : []), ...(t + h < l - 0.6 ? [{ pts: [at(t + h), b], stone: true }] : [])]
  })
}

/** Fences between the yards, and walls where a yard would lie open to the street. */
function fencesOf(w: Fabric): { pts: Pt[]; stone: boolean }[] {
  const walls = new SegmentIndex(12), out: { pts: Pt[]; stone: boolean }[] = [], done = new Set<number>(), key = ([x, y]: Pt, i: number, j: number) => (Math.round(x / 0.9) + i + 1e6) * 4e6 + Math.round(y / 0.9) + j
  w.houses.forEach((h, k) => h.ring.forEach((a, i) => walls.add(a, h.ring[(i + 1) % h.ring.length]!, k)))
  // The fences by the cells of their ends: comparing each with all others takes half a minute in a large city.
  const NEAR = 60, SIDE = 2.4, cells = new Map<number, Set<{ pts: Pt[]; d: Pt }>>(), cell = (p: Pt, i: number, j: number) => (Math.floor(p[0] / NEAR) + i + 1e6) * 4e6 + Math.floor(p[1] / NEAR) + j
  const put = (pts: [Pt, Pt], stone: boolean) => { out.push({ pts, stone }); const o = { pts, d: unit(sub(pts[1], pts[0])) }; for (const p of pts) { const k = cell(p, 0, 0), l = cells.get(k); if (l) l.add(o); else cells.set(k, new Set([o])) } }
  /** Fences that run almost the same way and somewhere come close enough to matter. */
  const around = (a: Pt, b: Pt, d: Pt) => {
    const all = new Set<{ pts: Pt[]; d: Pt }>(), x0 = Math.min(a[0], b[0]) - SIDE, x1 = Math.max(a[0], b[0]) + SIDE, y0 = Math.min(a[1], b[1]) - SIDE, y1 = Math.max(a[1], b[1]) + SIDE
    for (const p of [a, b]) for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const o of cells.get(cell(p, i, j)) ?? []) {
      const [u, v] = o.pts as [Pt, Pt]
      if (Math.min(u[0], v[0]) > x1 || Math.max(u[0], v[0]) < x0 || Math.min(u[1], v[1]) > y1 || Math.max(u[1], v[1]) < y0 || Math.abs(d[0] * o.d[0] + d[1] * o.d[1]) <= 0.88) continue
      if (Math.min(dist(u, a), dist(v, a), dist(u, b), dist(v, b)) < NEAR) all.add(o)
    }
    return [...all]
  }
  const run = (a: Pt, b: Pt, stone: boolean, skip: (q: Pt) => boolean) => {
    const pts = walkLine([a, b], 1), mine: number[] = [], beside = around(a, b, unit(sub(b, a)))
    let now: Pt[] = []
    const end = () => { if (now.length > 3) put([now[0]!, now.at(-1)!], stone); now = [] }
    for (const q of pts) {
      // Two fences side by side would leave a gap that is no use to anybody.
      if (skip(q) || done.has(key(q, 0, 0)) || walls.distance(q, 0.35) < 0.35 || beside.some(o => lineDistance(q, o.pts) < SIDE)) { end(); continue }
      now.push(q)
      // Neighbours have the same border, cut into other pieces.
      for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) mine.push(key(q, i, j))
    }
    end()
    for (const m of mine) done.add(m)
  }
  for (const l of w.yards) {
    const mine = l.houses.map(h => w.houses[h]!.ring)
    if (l.closed || signedArea(l.ring) < 60) continue
    // A sharp corner between two streets stays open, or its fence would stand on the crossing.
    const tips = l.ring.filter((_, i) => l.street[i] && l.street.at(i - 1) && cornerOf(l.ring, i) < 1.15)
    l.ring.forEach((a, i) => {
      const b = l.ring[(i + 1) % l.ring.length]!, street = l.street[i]!
      if (dist(a, b) < 1.5) return
      // A house that stands back keeps the way to its door.
      run(a, b, street && mine.length > 0 && l.old, q => (street && mine.some(h => lineDistance(q, h, true) < 4.2)) || tips.some(t => dist(q, t) < 8))
    })
  }
  for (const r of w.closes) {
    const heart = r.reduce((s, q): Pt => [s[0] + q[0] / r.length, s[1] + q[1] / r.length], [0, 0] as Pt), door = r.map((q, i) => lerp(q, r[(i + 1) % r.length]!, 0.5)).sort((a, b) => dist(a, heart) - dist(b, heart))[0]!
    r.forEach((a, i) => { const b = r[(i + 1) % r.length]!; if (dist(a, b) > 1.5) run(a, b, true, q => dist(q, door) < 2.6) })
  }
  return out
}
