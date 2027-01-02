import type { Bridge, Building, BuildingEdge, City, Given, Line, RawCity, WallCircuit } from './city.ts'
import { ordered } from './ramparts.ts'
import {
  add, bounds, centroid, dist, inWater, lerp, lineDistance, outward, pointInRing, scale,
  SegmentIndex, signedArea, sub, unit, type Box, type Pt, type Ring,
} from './geom.ts'

const CLEARANCE_CAP = 12
const at = <T>(a: readonly T[], i: number): T => a[((i % a.length) + a.length) % a.length]!
const same = (a: Pt, b: Pt) => dist(a, b) < 1.5
const median = (v: number[]) => v.slice().sort((a, b) => a - b)[Math.floor(v.length / 2)]!

/** Works out what every object is. The export holds outlines only. */
export function interpret(source: RawCity): City {
  if (source.given) return adopt(source, source.given)
  let raw = source
  const houses = describeBuildings(raw)
  const citadelIndex = findCitadel(raw, houses)
  const citadel = citadelIndex >= 0 ? raw.walls[citadelIndex]!.ring : null
  const centre = raw.squares.length
    ? centroid(raw.squares.reduce((a, b) => (signedArea(b) > signedArea(a) ? b : a)))
    : medianPoint(houses)
  assignRoles(raw, houses, citadel, centre)

  const reach = median(houses.map(h => dist(h.centre, centre))) * 2
  for (const h of houses) h.centrality = Math.max(0, 1 - dist(h.centre, centre) / reach)

  const extent = findExtent(raw, houses, centre)
  raw = runToEdge(raw, extent.extent)
  const onShore = (p: Pt) => raw.water.some(w => lineDistance(p, w, true) < 1.5)
  return {
    ...raw, houses, citadel, centre,
    circuits: ordered(buildCircuits(raw, citadelIndex), raw.towerRadius, houses.find(h => h.role === 'castle')?.ring),
    bridges: findBridges(raw, onShore),
    piers: raw.planks.filter(p => onShore(p.pts[0]!) || onShore(p.pts.at(-1)!)),
    ...extent,
  }
}

/** Drawn hills and grounds are shown up to so many metres from the edge of the usual scene. */
const SIGHT = 600

/** A map of our own already says what everything is. */
function adopt(raw: RawCity, { roles, fronts, homes, circuits, bridges, piers, citadel, centre, land, sights, huts = 0 }: Given): City {
  const houses = describeBuildings(raw), reach = median(houses.map(h => dist(h.centre, centre))) * 2
  for (const h of houses) {
    h.role = roles[h.id]!
    h.district = homes[h.id]!
    h.centrality = Math.max(0, 1 - dist(h.centre, centre) / reach)
    const front = h.edges[fronts[h.id]!]
    if (front) front.street = true
    if (h.id >= houses.length - huts) h.poor = true
  }
  const { town, extent: near } = findExtent(raw, houses, centre), [low, high] = sights ?? [centre, centre], x1 = land.x0 + (land.nx - 1) * land.cell, y1 = land.y0 + (land.ny - 1) * land.cell
  // What somebody drew outside the town belongs to the picture, as long as it is not too far away.
  const extent: Box = { minX: Math.min(near.minX, Math.max(low[0], town.minX - SIGHT)), minY: Math.min(near.minY, Math.max(low[1], town.minY - SIGHT)), maxX: Math.max(near.maxX, Math.min(high[0], town.maxX + SIGHT)), maxY: Math.max(near.maxY, Math.min(high[1], town.maxY + SIGHT)) }
  // The map ends where its heights end.
  const within = (b: Box, by: number): Box => ({ minX: Math.max(b.minX, land.x0 + by), minY: Math.max(b.minY, land.y0 + by), maxX: Math.min(b.maxX, x1 - by), maxY: Math.min(b.maxY, y1 - by) }), slab = within(extent, 10)
  const inside = (r: Ring) => { const b = bounds([r]); return b.minX > slab.minX && b.minY > slab.minY && b.maxX < slab.maxX && b.maxY < slab.maxY }
  return { ...raw, fields: raw.fields.filter(inside), houses, citadel, centre, circuits: ordered(circuits, raw.towerRadius, houses.find(h => h.role === 'castle')?.ring), bridges, piers, town: within(town, 10), extent: slab }
}

function medianPoint(houses: Building[]): Pt {
  return [median(houses.map(h => h.centre[0])), median(houses.map(h => h.centre[1]))]
}

/** Free space in front of every wall of a house. */
function freeSides(ring: Ring, id: number, index: SegmentIndex): BuildingEdge[] {
  return ring.map((a, i) => {
    const b = at(ring, i + 1), n = outward(a, b), free = [0.08, 0.3, 0.5, 0.7, 0.92].map(t => index.ray(lerp(a, b, t), n, CLEARANCE_CAP, id))
    return { clearance: Math.min(...free), open: free.filter(f => f > 1).length / free.length }
  })
}
/** The same for some houses among all that stand. */
export function edgesOf(standing: readonly Pick<Building, 'id' | 'ring'>[], which: ReadonlySet<number>): Map<number, BuildingEdge[]> {
  const index = new SegmentIndex(16)
  if (which.size) for (const { id, ring } of standing) ring.forEach((p, i) => index.add(p, at(ring, i + 1), id))
  return new Map(standing.filter(h => which.has(h.id)).map(h => [h.id, freeSides(h.ring, h.id, index)]))
}

function describeBuildings(raw: RawCity): Building[] {
  const index = new SegmentIndex(16)
  raw.buildings.forEach((r, id) => r.forEach((p, i) => index.add(p, at(r, i + 1), id)))
  return raw.buildings.map((ring, id) => {
    const centre = centroid(ring)
    const edges = freeSides(ring, id, index)
    return {
      id, ring, edges, centre, area: signedArea(ring), role: 'house', centrality: 0,
      district: raw.districts.findIndex(d => pointInRing(centre, d.ring)),
    }
  })
}

/** The citadel is a wall circuit holding just the castle; a city wall holds many buildings. */
function findCitadel(raw: RawCity, houses: Building[]): number {
  let best = -1, bestArea = Infinity
  raw.walls.forEach((w, i) => {
    const inside = houses.filter(h => pointInRing(h.centre, w.ring)), a = signedArea(w.ring)
    if (inside.length >= 1 && inside.length <= 3 && a < bestArea) { best = i; bestArea = a }
  })
  return best
}

function assignRoles(raw: RawCity, houses: Building[], citadel: Ring | null, centre: Pt): void {
  if (citadel) {
    const inside = houses.filter(h => pointInRing(h.centre, citadel))
    if (inside.length) inside.reduce((a, b) => (b.area > a.area ? b : a)).role = 'castle'
  }
  const typical = median(houses.map(h => h.area))
  const openShare = (h: Building) => {
    let open = 0, total = 0
    h.ring.forEach((p, i) => { const l = dist(p, at(h.ring, i + 1)); total += l; open += l * h.edges[i]!.open })
    return open / total
  }
  if (raw.squares.length) {
    const near = houses.filter(h => h.role === 'house' && h.area > typical * 2.4 && dist(h.centre, centre) < 60 + Math.sqrt(h.area) * 1.5)
    if (near.length) near.reduce((a, b) => (b.area > a.area ? b : a)).role = 'cathedral'
  }
  // On watabou's own map the parish churches are the big buildings that touch no neighbour.
  for (const h of houses) if (h.role === 'house' && h.district >= 0 && h.area > typical * 1.8 && openShare(h) > 0.99) h.role = 'church'
}

function buildCircuits(raw: RawCity, citadelIndex: number): WallCircuit[] {
  // The citadel goes first: where it shares a stretch with the city wall, the citadel keeps it.
  const order = raw.walls.map((_, i) => i).sort((a, b) => Number(b === citadelIndex) - Number(a === citadelIndex))
  const taken: [Pt, Pt][] = [], usedTowers: Pt[] = [], usedGates: Pt[] = []
  const passage = raw.roadWidth / 2 + 1
  return order.map(index => {
    const { ring, width } = raw.walls[index]!
    const c: WallCircuit = { role: index === citadelIndex ? 'citadel' : 'city', width, spans: [], towers: [], gates: [] }
    const built = ring.map((a, i) => !isShoreline(raw, a, at(ring, i + 1)))
    const free = ring.map((a, i) => {
      const b = at(ring, i + 1)
      return built[i]! && !taken.some(([p, q]) => (same(a, p) && same(b, q)) || (same(a, q) && same(b, p)))
    })
    const roadDir = ring.map(p => gateDirection(raw, ring, p))
    const river = ring.map(p => raw.rivers.find(r => lineDistance(p, r.pts) < 1.5) ?? null)
    // How far the wall starts from a vertex, and where that is, for the edge leaving it in one direction.
    const cut = (i: number, other: Pt): number => {
      const p = at(ring, i), r = at(river, i)
      if (r) {
        const d = unit(sub(other, p)), max = dist(p, other)
        for (let t = 0; t < max; t += 0.5) if (lineDistance(add(p, scale(d, t)), r.pts) >= r.width / 2 + 3) return t
        return max
      }
      return at(roadDir, i) ? passage : 0
    }
    ring.forEach((a, i) => {
      if (!built[i]) return
      const b = at(ring, i + 1), l = dist(a, b), d = unit(sub(b, a))
      const from = cut(i, b), to = l - cut(i + 1, a)
      if (to - from < 1) return
      const s = add(a, scale(d, from)), e = add(a, scale(d, to))
      if (river[i]) tower(s)
      if (at(river, i + 1)) tower(e)
      if (!free[i]) return
      c.spans.push([s, e])
      taken.push([a, b])
    })
    function tower(p: Pt): void {
      if (usedTowers.some(q => dist(p, q) < raw.towerRadius) || usedGates.some(q => dist(p, q) < 1.5)) return
      usedTowers.push(p)
      c.towers.push(p)
    }
    ring.forEach((p, i) => {
      if (river[i] || (!built[i] && !at(built, i - 1))) return
      const dir = roadDir[i]
      if (!dir) { tower(p); return }
      if (usedGates.some(q => same(p, q))) return
      usedGates.push(p)
      const prev = unit(sub(at(ring, i - 1), p)), next = unit(sub(at(ring, i + 1), p))
      c.gates.push({ pos: p, dir, jambs: [add(p, scale(prev, passage)), add(p, scale(next, passage))], roadWidth: raw.roadWidth })
    })
    return c
  })
}

/** A wall edge lying on the shore has both ends and the middle on it. */
function isShoreline(raw: RawCity, a: Pt, b: Pt): boolean {
  return raw.water.some(w => [a, lerp(a, b, 0.5), b].every(p => lineDistance(p, w, true) < 1.5))
}

function gateDirection(raw: RawCity, ring: Ring, p: Pt): Pt | null {
  for (const { pts } of raw.roads) {
    const i = pts.findIndex(q => same(p, q))
    if (i < 0) continue
    const d = unit(sub(pts[Math.min(i + 1, pts.length - 1)]!, pts[Math.max(i - 1, 0)]!))
    // A road can meet a sharp wall corner almost along the wall; the passage then follows the corner's bisector.
    const k = ring.findIndex(q => same(p, q)), before = unit(sub(at(ring, k - 1), p)), after = unit(sub(at(ring, k + 1), p))
    const limit = Math.cos(Math.PI / 5), across = outward(at(ring, k - 1), at(ring, k + 1))
    const alongWall = Math.max(...[before, after].map(w => Math.abs(d[0] * w[0] + d[1] * w[1]))) > limit
    if (alongWall) return across
    return pointInRing(add(p, scale(d, 6)), ring) ? scale(d, -1) : d
  }
  return null
}

function findBridges(raw: RawCity, onShore: (p: Pt) => boolean): Bridge[] {
  const found: Bridge[] = [], centres: Pt[] = []
  for (const river of raw.rivers) for (const road of raw.roads) {
    // MFCG routes roads over rivers through a shared vertex.
    road.pts.forEach((p, i) => {
      if (lineDistance(p, river.pts) > 1.5 || centres.some(c => dist(c, p) < river.width / 2)) return
      const clear = (q: Pt) => lineDistance(q, river.pts) >= river.width / 2 + 3
      const back = walk(road.pts, i, -1, clear), ahead = walk(road.pts, i, 1, clear)
      if (back.length < 2 || ahead.length < 2) return
      centres.push(p)
      found.push({ path: [...back.reverse(), ...ahead.slice(1)], width: road.width, kind: 'road' })
    })
  }
  for (const p of raw.planks) if (!onShore(p.pts[0]!) && !onShore(p.pts.at(-1)!)) found.push({ path: p.pts, width: p.width, kind: 'foot' })
  return found
}

/** Follows a polyline from vertex i until the predicate holds; returns the points passed, start included. */
function walk(pts: readonly Pt[], i: number, step: 1 | -1, done: (p: Pt) => boolean): Pt[] {
  const out: Pt[] = [pts[i]!]
  for (let k = i; pts[k + step]; k += step) {
    const a = pts[k]!, b = pts[k + step]!, n = Math.max(1, Math.ceil(dist(a, b)))
    for (let s = 1; s <= n; s++) if (done(lerp(a, b, s / n))) return [...out, lerp(a, b, s / n)]
    out.push(b)
  }
  return []
}

/** The export ends rivers and country roads at its own border, which can lie inside the rendered slab. Roads start in the town, so only their far end grows. */
function runToEdge(raw: RawCity, e: Box): RawCity {
  const inside = (p: Pt) => p[0] > e.minX && p[0] < e.maxX && p[1] > e.minY && p[1] < e.maxY
  const extend = (line: Line, stops: (p: Pt) => boolean): Line => {
    const grow = (end: Pt, before: Pt): Pt[] => {
      if (!inside(end) || stops(end)) return []
      return [add(end, scale(unit(sub(end, before)), Math.hypot(e.maxX - e.minX, e.maxY - e.minY)))]
    }
    const { pts } = line
    return { ...line, pts: [...grow(pts[0]!, pts[1]!), ...pts, ...grow(pts.at(-1)!, pts.at(-2)!)] }
  }
  const nearSea = (p: Pt) => inWater(p, raw.water) || raw.water.some(w => lineDistance(p, w, true) < 5)
  const atWall = (p: Pt) => raw.walls.some(w => w.ring.some(q => same(p, q)))
  return { ...raw, rivers: raw.rivers.map(r => extend(r, nearSea)), roads: raw.roads.map(r => extend(r, p => p === r.pts[0] || nearSea(p) || atWall(p))) }
}

function findExtent(raw: RawCity, houses: Building[], centre: Pt): { town: Box; extent: Box } {
  // Lone farmsteads can be very far away, so the town is the closest 97% of the buildings.
  const near = houses.slice().sort((a, b) => dist(a.centre, centre) - dist(b.centre, centre)).slice(0, Math.ceil(houses.length * 0.97))
  const b = bounds([...near.map(h => h.ring), ...raw.walls.map(w => w.ring)])
  const m = Math.min(420, Math.max(140, Math.max(b.maxX - b.minX, b.maxY - b.minY) * 0.28))
  const town: Box = { minX: b.minX - m, minY: b.minY - m, maxX: b.maxX + m, maxY: b.maxY + m }, all = bounds(raw.buildings), far = 70
  const extent: Box = {
    minX: Math.min(town.minX, all.minX - far), minY: Math.min(town.minY, all.minY - far),
    maxX: Math.max(town.maxX, all.maxX + far), maxY: Math.max(town.maxY, all.maxY + far),
  }
  return { town, extent }
}

