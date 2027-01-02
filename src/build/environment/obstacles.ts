import { fencesOf } from '../../core/walling.ts'
import { groundsOf, type City } from '../../core/city.ts'
import { barrowsIn } from '../../core/barrows.ts'
import { campIn, listsBox, roundOf, tourneyIn } from '../../core/grounds.ts'
import { bounds, closer, dist, inWater, pointInRing, segmentDistance, SegmentIndex, type Pt, type Ring } from '../../core/geom.ts'

const GRID = 32, WIDEST = 6

/** Rings sorted into map cells, for quick "which outline am I in" queries. */
export class RingIndex {
  private readonly cells = new Map<number, Ring[]>()
  constructor(rings: readonly Ring[]) {
    for (const r of rings) {
      const b = bounds([r])
      for (let x = Math.floor(b.minX / GRID); x <= Math.floor(b.maxX / GRID); x++) for (let y = Math.floor(b.minY / GRID); y <= Math.floor(b.maxY / GRID); y++) {
        const k = x * 65536 + y, c = this.cells.get(k)
        if (c) c.push(r); else this.cells.set(k, [r])
      }
    }
  }
  find(p: Pt): Ring | undefined { return this.cells.get(Math.floor(p[0] / GRID) * 65536 + Math.floor(p[1] / GRID))?.find(r => pointInRing(p, r)) }
}

/** Everything a tree or a stall must not stand on. Depends on the map only. */
export class Obstacles {
  readonly houses: RingIndex
  readonly houseEdges = new SegmentIndex(16)
  readonly fields: RingIndex
  readonly ponds: RingIndex
  /** Ditches, each with half of its width. */
  private readonly moats = new SegmentIndex(24)
  private readonly moatHalves: number[] = []
  readonly marsh: RingIndex
  /** Shipyards and buildings of the plan. */
  private readonly docks: RingIndex
  /** Segments with half of their width as extra clearance, looked up by owner. */
  private readonly lines = new SegmentIndex(24)
  private readonly extra: number[] = []
  private readonly roads: number
  private readonly water = new SegmentIndex(48)
  private readonly rivers = new SegmentIndex(48)
  private readonly halves: number[]
  private readonly widest: number
  /** Middles of walls and palisades. */
  private readonly walls = new SegmentIndex(24)
  private readonly posts: { at: Pt; r: number }[]
  private readonly city: City

  constructor(city: City) {
    this.city = city
    this.houses = new RingIndex(city.buildings)
    this.fields = new RingIndex(city.fields)
    this.ponds = new RingIndex(city.given?.ponds ?? [])
    this.marsh = new RingIndex(city.given?.marshes ?? [])
    this.docks = new RingIndex(groundsOf(city.given))
    city.given?.ponds?.forEach((r, k) => closed(r, (a, b) => this.water.add(a, b, city.water.length + k)))
    city.buildings.forEach((r, k) => closed(r, (a, b) => this.houseEdges.add(a, b, k)))
    const line = (pts: readonly Pt[], half: number) => { const owner = this.extra.push(half) - 1; for (let i = 0; i + 1 < pts.length; i++) this.lines.add(pts[i]!, pts[i + 1]!, owner) }
    for (const r of city.roads) line(r.pts, r.width / 2 + 0.5)
    this.roads = this.extra.length
    for (const c of city.circuits) for (const [a, b] of c.spans) this.walls.add(a, b, 0)
    for (const c of city.circuits) for (const s of [...c.spans, ...(c.waters ?? []).map(w => [w.a, w.b])]) line(s, c.width / 2)
    for (const b of [...city.bridges.map(b => ({ pts: b.path, width: b.width })), ...city.planks]) line(b.pts, b.width / 2 + 0.6)
    for (const l of city.given?.lanes ?? city.own ?? []) line(l.pts, l.width / 2 - 0.4)
    for (const l of city.given?.trails ?? []) line(l.pts, l.width / 2)
    for (const f of fencesOf(city)) line(f.pts, 0.2)
    // The foot of a causeway is wider than its road.
    for (const d of city.given?.dykes ?? []) line(d.pts, d.width / 2 + 1.6)
    for (const m of city.given?.moles ?? []) line(m.pts, m.width / 2 + 3)
    for (const m of city.given?.moats ?? []) { line(m.pts, m.width / 2 + 0.6); const k = this.moatHalves.push(m.width / 2) - 1; for (let i = 0; i + 1 < m.pts.length; i++) this.moats.add(m.pts[i]!, m.pts[i + 1]!, k) }
    // An embankment has things of its own, laid by its line.
    for (const b of city.given?.banks ?? []) line(b.pts, b.width + 0.5)
    for (const r of groundsOf(city.given)) line([...r, r[0]!], 0.5)
    for (const c of city.given?.chains ?? []) line(c.line, 2)
    for (const s of [...city.squares, ...city.prisms]) line([...s, s[0]!], 0)
    // Tents, palisades and lists. Trees and things go around them.
    city.greens.forEach((_, i) => {
      const c = campIn(city, i), t = tourneyIn(city, i), spot = (at: Pt, r: number) => line([at, [at[0] + 0.05, at[1]]], r)
      for (const o of barrowsIn(city, i)?.mounds ?? []) spot(o.at, o.r + 0.3)
      for (const o of [...(c?.tents ?? []), ...(t?.tents ?? [])]) spot(o.at, o.kind === 'bell' ? o.r + 0.2 : 1.9)
      if (c?.chief) spot(c.chief.at, c.chief.r + 0.4)
      if (c?.wall) line(c.wall, 0.4)
      for (const o of c?.towers ?? []) spot(o.at, 1.7)
      if (t?.ring) line([...roundOf(t.ring.at, t.ring.r, 16), [t.ring.at[0] + t.ring.r, t.ring.at[1]]], 0.3)
      if (t?.lists) { const r = listsBox(t.lists, 0.5), long = Math.max(dist(r[0]!, r[1]!), 1), wide = dist(r[1]!, r[2]!), at = (u: number): Pt => [(r[0]![0] + r[3]![0]) / 2 + ((r[1]![0] - r[0]![0]) * u) / long, (r[0]![1] + r[3]![1]) / 2 + ((r[1]![1] - r[0]![1]) * u) / long]; for (let u = 4; u < long; u += 8) { const a = at(u - 4), b = at(Math.min(long, u + 4)), n: Pt = [((r[3]![0] - r[0]![0]) / wide), ((r[3]![1] - r[0]![1]) / wide)]; for (let v = -wide / 2 + 2; v < wide / 2; v += 4) line([[a[0] + n[0] * v, a[1] + n[1] * v], [b[0] + n[0] * v, b[1] + n[1] * v]], 2) } }
    })
    city.water.forEach((r, k) => closed(r, (a, b) => this.water.add(a, b, k)))
    this.halves = city.rivers.map(r => r.width / 2)
    this.widest = Math.max(0, ...this.halves)
    city.rivers.forEach((r, k) => { for (let i = 0; i + 1 < r.pts.length; i++) this.rivers.add(r.pts[i]!, r.pts[i + 1]!, k) })
    this.posts = [
      ...city.circuits.flatMap(c => c.towers.map(at => ({ at, r: city.towerRadius + 1 }))),
      ...city.circuits.flatMap(c => c.gates.map(g => ({ at: g.pos, r: 16 }))),
      ...city.prisms.map(p => ({ at: p[0]!, r: 7 })),
      ...(city.given?.forts ?? []).map(f => ({ at: f.at, r: f.radius + 2 })), ...(city.given?.chains ?? []).flatMap(c => c.line.filter((_, i) => c.towers[i]).map(at => ({ at, r: 6 }))),
    ]
  }

  /** True when no road, wall, bridge or pier comes closer than r; main roads count as `wider` on each side. */
  offLines(p: Pt, r: number, wider = 0): boolean {
    return !this.lines.some(p, r + WIDEST + wider, s => segmentDistance(p, s.a, s.b) < r + this.extra[s.owner]! + (s.owner < this.roads ? wider : 0))
  }

  /** True when p is on land and nothing built is closer than r. */
  free(p: Pt, r: number, allow: { squares?: boolean; wider?: number } = {}): boolean {
    if (this.posts.some(q => closer(q.at, p, q.r + r))) return false
    if (this.houseEdges.within(p, r) || this.houses.find(p) || this.docks.find(p)) return false
    if (!this.offLines(p, r, allow.wider)) return false
    if (!allow.squares && this.city.squares.some(s => pointInRing(p, s))) return false
    return this.dry(p, r + 0.5)
  }

  /** True where a tree of the drawing can stand: outside houses, walls and water. Roads and yards are no reason to leave it out. */
  bare(p: Pt): boolean { return !this.houses.find(p) && !this.houseEdges.within(p, 0.9) && !this.walls.within(p, 3) && this.dry(p, 0.4) }

  /** True in a pond or a ditch. */
  still(p: Pt): boolean { return !!this.ponds.find(p) || this.inMoat(p, 0) }
  private inMoat(p: Pt, r: number): boolean { return this.moatHalves.length > 0 && this.moats.some(p, 14 + r, s => segmentDistance(p, s.a, s.b) < this.moatHalves[s.owner]! + r) }

  dry(p: Pt, r: number): boolean {
    return !this.rivers.some(p, this.widest + r, s => segmentDistance(p, s.a, s.b) < this.halves[s.owner]! + r) && !this.water.within(p, r) && !inWater(p, this.city.water) && !this.ponds.find(p) && !this.inMoat(p, r)
  }
}

function closed(r: Ring, add: (a: Pt, b: Pt) => void): void { r.forEach((p, i) => add(p, r[(i + 1) % r.length]!)) }

const cache = new WeakMap<City, Obstacles>()
/** The index is slow to build and the city never changes, so it is kept. */
export function obstaclesOf(city: City): Obstacles {
  let o = cache.get(city)
  if (!o) cache.set(city, (o = new Obstacles(city)))
  return o
}
