import { tr } from './lang.ts'
import type { Building, City, Fence, Line } from './city.ts'
import type { Edits } from './edits.ts'
import { reformed } from './halls.ts'
import { bounds, centroid, dist, inWater, lerp, lineDistance, pointInRing, segmentDistance, type Box, type Pt, type Ring } from './geom.ts'
import { edgesOf } from './interpret.ts'
import { lookAt, placed, siteCount, towersOf, without, type SiteEdits, type Tower } from './site.ts'
import { rewalled, type Walled, type Walling, type Walls } from './walling.ts'
import type { Flight } from './stairs.ts'

/** A street laid by the user on a finished map. */
export interface OwnWay { line: Pt[]; width: number }
/** Changes to the streets of a finished map: its own ones, houses pulled down, and stairs that became a slope, each known by a point on it. */
export interface StreetEdits { ways: OwnWay[]; razed: number[]; plain: Pt[] }
export const noStreets = (): StreetEdits => ({ ways: [], razed: [], plain: [] })
export const isUsual = (s: StreetEdits | undefined): boolean => !s || !(s.ways.length + s.razed.length + s.plain.length)

/** Narrower than this a street is for people only and may have steps. */
const CARTS = 4
export const WAY = [1.5, 12] as const, MOST_WAYS = 40, LONGEST = 600

/** What stands in the way, from the open map. */
export interface Terrain {
  streets: readonly Line[]
  /** How many of the streets, the first ones, are main roads. */
  main?: number
  houses: readonly { ring: Ring; role: string; gone?: boolean }[]
  /** Town walls and the like: nobody gets through. */
  walls: readonly Line[]
  rivers: readonly Line[]
  water: readonly Ring[]
  bridges: readonly Line[]
  citadel: Ring | null
  towers?: readonly Tower[]
  /** Walls and fences of the map, whole, for those who change them. */
  barriers?: Walls
  /** The part of the world on screen. */
  box?: Box
}
export class WayError extends Error {}

const lengthOf = (l: readonly Pt[]) => l.reduce((s, p, i) => (i ? s + dist(p, l[i - 1]!) : 0), 0)
/** Points along a line, no further apart than `step`, corners included. */
function walk(l: readonly Pt[], step: number): Pt[] {
  return l.flatMap((p, i) => { if (!i) return [p]; const a = l[i - 1]!, n = Math.max(1, Math.ceil(dist(a, p) / step)); return Array.from({ length: n }, (_, k) => lerp(a, p, (k + 1) / n)) })
}
/** Leaves out points closer than `by` to the line without them. */
function thin(l: readonly Pt[], by: number): Pt[] {
  if (l.length < 3) return [...l]
  const a = l[0]!, b = l.at(-1)!, far = l.reduce((m, p, i) => { const d = segmentDistance(p, a, b); return d > m.d ? { d, i } : m }, { d: 0, i: 0 })
  return far.d <= by ? [a, b] : [...thin(l.slice(0, far.i + 1), by).slice(0, -1), ...thin(l.slice(far.i), by)]
}
const round = (l: readonly Pt[]): Pt[] => [l[0]!, ...l.slice(1).flatMap((p, i): Pt[] => { const a = l[i]!; return [...(i ? [lerp(a, p, 0.25)] : []), ...(i < l.length - 2 ? [lerp(a, p, 0.75)] : [])] }), l.at(-1)!]

/** Houses that a street of this width would cut. */
export function housesOn({ line, width }: OwnWay, houses: Terrain['houses']): number[] {
  const pts = walk(line, 0.5), half = width / 2 - 0.1, b = bounds([line]), out: number[] = []
  houses.forEach((h, id) => {
    const c = bounds([h.ring])
    if (h.gone || c.minX > b.maxX + half || c.maxX < b.minX - half || c.minY > b.maxY + half || c.maxY < b.minY - half) return
    if (pts.some(p => pointInRing(p, h.ring) || lineDistance(p, h.ring, true) < half)) out.push(id)
  })
  return out
}

export function nearestStreet(at: Pt, streets: readonly Line[]): { at: Pt; away: number; street: Line } | null {
  let best: { at: Pt; away: number; street: Line } | null = null
  for (const street of streets) for (let i = 1; i < street.pts.length; i++) {
    const a = street.pts[i - 1]!, b = street.pts[i]!, l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = l ? Math.max(0, Math.min(1, ((at[0] - a[0]) * (b[0] - a[0]) + (at[1] - a[1]) * (b[1] - a[1])) / l)) : 0, q = lerp(a, b, t), away = dist(at, q)
    if (!best || away < best.away) best = { at: q, away, street }
  }
  return best
}

const SNAP = 16, MARGIN = 16
/** Lays a street along a line drawn by hand: joined to the streets at its ends, around houses where a small detour does it. */
export function leadWay(t: Terrain, drawn: readonly Pt[], width: number): OwnWay & { razed: number[]; /** Ends that reach no street, with the distance to the nearest one. */ loose: number[] } {
  const rough = drawn.filter((p, i) => !i || dist(p, drawn[i - 1]!) > 0.5), loose: number[] = []
  if (rough.length < 2) throw new WayError(tr('A street needs at least two different points.'))
  if (lengthOf(rough) > LONGEST) throw new WayError(tr('The street is longer than {0} m. Lay it in parts.', LONGEST))
  const ends = [rough[0]!, rough.at(-1)!].map((p, i) => { const n = nearestStreet(p, t.streets); if (!n || n.away > SNAP) { loose.push(i); return p } return n.at }), guide = thin([ends[0]!, ...rough.slice(1, -1), ends[1]!], 0.6)
  if (dist(ends[0]!, ends[1]!) < 4 && lengthOf(guide) < 12) throw new WayError(tr('Both ends came to one place of the same street. Draw the line farther.'))
  const line = find(t, guide, width / 2), own: OwnWay = { line, width }, razed = housesOn(own, t.houses)
  return { ...own, razed, loose }
}

/** The cheapest way over a grid of about a metre. Leaving the drawn line costs a little, a house costs much, walls and water cannot be crossed. */
function find(t: Terrain, guide: readonly Pt[], half: number): Pt[] {
  const b = bounds([guide]), x0 = b.minX - MARGIN, y0 = b.minY - MARGIN, w = b.maxX - b.minX + 2 * MARGIN, h = b.maxY - b.minY + 2 * MARGIN, cell = Math.max(1, Math.sqrt((w * h) / 250_000)), nx = Math.ceil(w / cell) + 1, ny = Math.ceil(h / cell) + 1
  const at = (k: number): Pt => [x0 + (k % nx) * cell, y0 + Math.floor(k / nx) * cell], price = new Float32Array(nx * ny).fill(1)
  const over = (box: { minX: number; minY: number; maxX: number; maxY: number }, by: number, go: (k: number, p: Pt) => void) => {
    for (let j = Math.max(0, Math.floor((box.minY - by - y0) / cell)); j <= Math.min(ny - 1, Math.ceil((box.maxY + by - y0) / cell)); j++) for (let i = Math.max(0, Math.floor((box.minX - by - x0) / cell)); i <= Math.min(nx - 1, Math.ceil((box.maxX + by - x0) / cell)); i++) go(j * nx + i, [x0 + i * cell, y0 + j * cell])
  }
  for (const h of t.houses) if (!h.gone) over(bounds([h.ring]), half + 0.3, (k, p) => { if (pointInRing(p, h.ring) || lineDistance(p, h.ring, true) < half + 0.3) price[k] = h.role === 'house' ? Math.max(price[k]!, 24) : Infinity })
  const bar = (l: Line, by: number) => over(bounds([l.pts]), l.width / 2 + by, (k, p) => { if (lineDistance(p, l.pts) < l.width / 2 + by) price[k] = Infinity })
  for (const l of t.walls) bar(l, half)
  for (const l of t.rivers) bar(l, half + 0.5)
  if (t.water.length) for (let k = 0; k < price.length; k++) if (inWater(at(k), t.water)) price[k] = Infinity
  if (t.citadel) { const ring = t.citadel; over(bounds([ring]), 0, (k, p) => { if (pointInRing(p, ring)) price[k] = Infinity }) }
  for (const l of t.bridges) over(bounds([l.pts]), l.width / 2, (k, p) => { if (lineDistance(p, l.pts) < l.width / 2) price[k] = 1 })
  // Streets that are already there stay passable, between houses and at a gate.
  for (const l of t.streets) if (l.pts.length) over(bounds([l.pts]), 0.8, (k, p) => { if (price[k] !== 1 && lineDistance(p, l.pts) < 0.8 && !t.rivers.some(r => lineDistance(p, r.pts) < r.width / 2) && !inWater(p, t.water)) price[k] = 1 })
  const near = (p: Pt) => Math.min(ny - 1, Math.max(0, Math.round((p[1] - y0) / cell))) * nx + Math.min(nx - 1, Math.max(0, Math.round((p[0] - x0) / cell)))
  const from = near(guide[0]!), to = near(guide.at(-1)!), done = new Float32Array(nx * ny).fill(Infinity), back = new Int32Array(nx * ny).fill(-1), aim = at(to), heap = new Heap()
  price[from] = price[to] = 1
  done[from] = 0
  heap.push(from, 0)
  for (let k = heap.pop(); k >= 0 && k !== to; k = heap.pop()) {
    const x = k % nx, y = (k - x) / nx
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if ((!dx && !dy) || x + dx < 0 || x + dx >= nx || y + dy < 0 || y + dy >= ny) continue
      const n = k + dy * nx + dx
      if (price[n] === Infinity) continue
      const p = at(n), off = Math.max(0, lineDistance(p, guide) - 1.5), sum = done[k]! + cell * Math.hypot(dx, dy) * (price[n]! + 0.12 * off * off)
      if (sum < done[n]! - 1e-4) { done[n] = sum; back[n] = k; heap.push(n, sum + dist(p, aim)) }
    }
  }
  if (done[to] === Infinity) throw new WayError(tr('A street cannot go here: there is water, the city wall, the castle or a church in the way. Go around them, or lead the line through a gate or a bridge.'))
  const raw: Pt[] = []
  for (let k = to; k >= 0; k = back[k]!) raw.push(at(k))
  raw.reverse()
  raw[0] = guide[0]!
  raw[raw.length - 1] = guide.at(-1)!
  // What runs along a street that is there already is no new street.
  const on = (p: Pt) => t.streets.some(s => lineDistance(p, s.pts) < 1.2), a = raw.findIndex(p => !on(p)), z = raw.findLastIndex(p => !on(p))
  if (a < 0) throw new WayError(tr('There is a street here already.'))
  if (a > 1) raw.splice(0, a - 1)
  if (z < raw.length - 2 + (a > 1 ? a - 1 : 0)) raw.length -= raw.length - 2 - (z - (a > 1 ? a - 1 : 0))
  for (const i of [0, raw.length - 1]) { const n = nearestStreet(raw[i]!, t.streets); if (n && n.away < 1.3) raw[i] = n.at }
  // Corners are rounded as long as no other house is hit by that.
  const hit = (l: Pt[]) => housesOn({ line: l, width: half * 2 }, t.houses).length, least = hit(raw)
  for (const by of [1.2, 0.8, 0.5]) { const l = round(round(thin(raw, by))); if (hit(l) <= least) return l.map(tidy) }
  return thin(raw, 0.3).map(tidy)
}
const tidy = (p: Pt): Pt => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]

/** A queue that gives the cheapest first. */
class Heap {
  private readonly ids: number[] = []
  private readonly costs: number[] = []
  push(id: number, cost: number): void {
    const { ids, costs } = this
    let i = ids.length
    for (; i; ) { const up = (i - 1) >> 1; if (costs[up]! <= cost) break; ids[i] = ids[up]!; costs[i] = costs[up]!; i = up }
    ids[i] = id; costs[i] = cost
  }
  pop(): number {
    const { ids, costs } = this, first = ids[0]
    if (first === undefined) return -1
    const id = ids.pop()!, cost = costs.pop()!, n = ids.length
    if (!n) return first
    let i = 0
    for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && costs[c + 1]! < costs[c]!) c++; if (costs[c]! >= cost) break; ids[i] = ids[c]!; costs[i] = costs[c]!; i = c }
    ids[i] = id; costs[i] = cost
    return first
  }
}

/** Everything that is gone: pulled down by name or standing in the way of a new street or wall. */
export function goneOf(houses: Terrain['houses'], s: StreetEdits | undefined, strips: readonly Line[] = []): Set<number> {
  const plain = (w: OwnWay) => housesOn(w, houses).filter(id => houses[id]!.role === 'house')
  return new Set([...(s ? [...s.razed.filter(id => id < houses.length), ...s.ways.flatMap(plain)] : []), ...strips.flatMap(l => plain({ line: [...l.pts], width: l.width }))])
}
/** The walls and fences of the map as the user has made them. */
export const walledIn = (t: Pick<Terrain, 'barriers' | 'streets' | 'rivers' | 'water'>, s: StreetEdits | undefined, walls: Walling | undefined): Walled | null =>
  t.barriers && walls && Object.keys(walls).length ? rewalled(t.barriers, walls, { streets: [...t.streets, ...(s?.ways ?? []).map(w => ({ pts: w.line, width: w.width }))], rivers: t.rivers, water: t.water }) : null

/** The map as the user has made it: moved houses, houses that are gone, own streets, no removed towers. */
export function standing(t: Terrain, s: StreetEdits | undefined, site: SiteEdits | undefined): Terrain {
  const moved = site ? t.houses.map((h, id) => { const m = site.moved[id]; return m ? { ...h, ring: placed(h.ring, m) } : h }) : t.houses, made = walledIn(t, s, site?.walls), gone = goneOf(moved, s, made?.strips), all = made ? towersOf({ circuits: made.circuits, towerRadius: t.barriers!.towerRadius }) : t.towers
  return {
    ...t, ...(made ? { walls: spansOf(made.circuits) } : {}), houses: gone.size ? moved.map((h, id) => (gone.has(id) ? { ...h, gone: true } : h)) : moved, streets: s ? [...t.streets, ...s.ways.map(w => ({ pts: w.line, width: w.width }))] : t.streets,
    ...(all && (made || site?.towers.length || site?.looks?.length) ? { towers: all.filter(o => !site!.towers.some(p => dist(p, o.at) < 0.6)).map(o => { const l = lookAt(site!.looks, o.at); return l ? { ...o, r: (o.r / (o.look?.size ?? 1)) * (l.size ?? o.look?.size ?? 1), look: { ...o.look, ...l } } : o }) } : {}),
  }
}

export const spansOf = (circuits: City['circuits']): Line[] => circuits.flatMap(c => c.spans.map(s => ({ pts: s, width: c.width })))
export const barriersOf = (c: City): Walls => ({ circuits: c.circuits, fences: c.given?.fences ?? [], towerRadius: c.towerRadius, centre: c.centre, ...(c.given?.ponds ? { ponds: c.given.ponds } : {}) })

/** Parts of a line outside of a street and of houses that were moved there. */
function beside(pts: readonly Pt[], ways: readonly OwnWay[], houses: readonly Ring[], wet: (p: Pt) => boolean = () => false): Pt[][] {
  const near = ways.filter(w => { const a = bounds([pts]), b = bounds([w.line]), m = w.width / 2 + 1; return a.minX < b.maxX + m && a.maxX > b.minX - m && a.minY < b.maxY + m && a.maxY > b.minY - m })
  const c = bounds([pts]), under = houses.filter(r => { const b = bounds([r]); return c.minX < b.maxX + 1 && c.maxX > b.minX - 1 && c.minY < b.maxY + 1 && c.maxY > b.minY - 1 })
  if (!near.length && !under.length && !pts.some(wet)) return [[...pts]]
  const out: Pt[][] = [[]]
  for (const p of walk(pts, 0.3)) if (near.some(w => lineDistance(p, w.line) < w.width / 2 + 0.15) || under.some(r => pointInRing(p, r) || lineDistance(p, r, true) < 0.2) || wet(p)) { if (out.at(-1)!.length) out.push([]) } else out.at(-1)!.push(p)
  return out.filter(l => l.length > 1 && lengthOf(l) > 0.8).map(l => thin(l, 0.02))
}

/** The city with the changes of the user. Houses keep their numbers, so nothing else in town changes. */
export function relaid(base: City, s: StreetEdits | undefined, site?: SiteEdits, halls?: Edits['halls']): City {
  const city = halls && base.given?.built ? { ...base, given: { ...base.given, built: reformed(base.given.built, halls) } } : base
  if (isUsual(s) && !siteCount(site)) return city
  const { ways, plain } = s ?? noStreets(), shifts = site?.moved ?? {}, map = city.houses.map((h): Building => { const m = shifts[h.id]; if (!m) return h; const ring = placed(h.ring, m); return { ...h, ring, centre: centroid(ring), was: h } })
  const streets = [...city.roads, ...(city.given?.lanes ?? [])], made = walledIn({ barriers: barriersOf(city), streets, rivers: city.rivers, water: city.water }, s, site?.walls)
  const gone = goneOf(map, s, made?.strips), lanes = ways.map((w): Line => ({ pts: w.line, width: w.width, foot: w.width < CARTS })), standing = map.filter(h => !gone.has(h.id)), moved = standing.filter(h => h.was)
  // Neighbours of a house that is gone get windows on the side that is free now, and those of a new neighbour lose them.
  const open = [...[...gone].map(id => city.houses[id]!.ring), ...moved.flatMap(h => [h.ring, h.was!.ring])].map(r => bounds([r])), fresh = new Set(standing.filter(h => { const b = bounds([h.ring]); return open.some(o => b.minX < o.maxX + 12 && b.maxX > o.minX - 12 && b.minY < o.maxY + 12 && b.maxY > o.minY - 12) }).map(h => h.id))
  const edges = edgesOf(standing, fresh)
  const houses = map.map((h): Building => (gone.has(h.id) ? { ...h, gone: true } : edges.has(h.id) ? { ...h, was: h.was ?? h, edges: edges.get(h.id)!.map((e, i) => (h.edges[i]!.street ? { ...e, street: true as const } : e)) } : h))
  const cut = (pts: readonly Pt[]) => beside(pts, ways, moved.map(h => h.ring))
  // Fences drawn by hand give way to every street and house, and end at the water.
  const paths = made?.drawn.length ? [...streets.map(l => ({ line: [...l.pts], width: l.width })), ...ways] : [], ponds = city.given?.ponds ?? [], wet = (p: Pt) => inWater(p, city.water) || ponds.some(r => pointInRing(p, r)) || city.rivers.some(r => lineDistance(p, r.pts) < r.width / 2)
  const drawn = (made?.drawn ?? []).flatMap((f): Fence[] => beside(f.pts, paths, standing.map(h => h.ring), wet).map(pts => ({ ...f, pts })))
  return {
    ...city, ...(drawn.length ? { fences: drawn } : {}), houses, buildings: standing.map(h => h.ring), circuits: without(made ? { ...city, circuits: made.circuits } : city, site?.towers ?? [], site?.looks), ...(plain.length ? { plain } : {}), ...(site?.land.length ? { patches: site.land } : {}),
    ...(city.given ? { given: { ...city.given, lanes: [...city.given.lanes, ...lanes], fences: (made?.fences ?? city.given.fences).flatMap(f => cut(f.pts).map(pts => ({ ...f, pts }))) } } : ways.length ? { own: lanes } : {}),
  }
}

/** The flight of stairs at a point, or null. */
export function flightAt(at: Pt, flights: readonly Pick<Flight, 'pts'>[], within = 8): number | null {
  const best = flights.map((f, i) => ({ i, d: lineDistance(at, f.pts) })).sort((a, b) => a.d - b.d)[0]
  return best && best.d <= within ? best.i : null
}
