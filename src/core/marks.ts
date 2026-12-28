import type { Line } from './city.ts'
import { bounds, centroid, dist, inWater, lerp, lineDistance, pointInRing, signedArea, type Pt, type Ring } from './geom.ts'
import { nearestTower, towerName, type Tower } from './site.ts'
import type { Flight } from './stairs.ts'

/** Map point with its height: east, north, up. */
export type Pt3 = readonly [number, number, number]
/** What the user drew over the screen under one number. */
export interface Mark { n: number; strokes: Pt3[][] }

/** Everything a mark can point at. */
export interface Under {
  streets: readonly Line[]
  /** So many first ones are main roads. */
  main: number
  houses: readonly { ring: Ring; door: Pt; gone?: boolean }[]
  name: (house: number) => string
  flights: readonly Flight[]
  height: (x: number, y: number) => number
  things: readonly { title: string; x: number; y: number }[]
  fences: readonly (readonly Pt[])[]
  rivers: readonly Line[]
  water: readonly Ring[]
  towers?: readonly Tower[]
}

const xy = (p: Pt) => `[${p[0].toFixed(1)}, ${p[1].toFixed(1)}]`
const long = (l: readonly Pt[]) => l.reduce((s, p, i) => (i ? s + dist(p, l[i - 1]!) : 0), 0)
/** The course of a line in at most so many points. */
export function course(l: readonly Pt[], most: number): Pt[] {
  if (l.length <= most) return [...l]
  const total = long(l), out: Pt[] = [l[0]!]
  let gone = 0, k = 1
  for (let i = 1; i < l.length; i++) { const a = l[i - 1]!, b = l[i]!, d = dist(a, b); while (k < most - 1 && gone + d >= (total * k) / (most - 1)) { out.push(lerp(a, b, ((total * k) / (most - 1) - gone) / d)); k++ } gone += d }
  return [...out, l.at(-1)!]
}

export type Shape = 'point' | 'loop' | 'line'
export function shapeOf(l: readonly Pt[]): Shape {
  const around = long(l), b = bounds([l]), size = Math.hypot(b.maxX - b.minX, b.maxY - b.minY)
  if (size < 1.2) return 'point'
  // A ring drawn by hand rarely closes exactly.
  return dist(l[0]!, l.at(-1)!) < 0.28 * around && Math.abs(signedArea(l)) > 0.35 * (around * around) / (4 * Math.PI) ? 'loop' : 'line'
}

const flightName = (f: Flight, height: Under['height']) => { const m = f.pts[f.pts.length >> 1]!, a = f.pts[0]!, b = f.pts.at(-1)!; return `stairs on a street, middle ${xy(m)}, length ${Math.round(long(f.pts))} m, rise ${Math.abs(height(...b) - height(...a)).toFixed(1)} m` }
/** What lies at a point, the most exact thing first. */
export function whatIsAt(p: Pt, u: Under): string {
  const said: string[] = [], house = u.houses.findIndex(h => !h.gone && pointInRing(p, h.ring))
  if (house >= 0) said.push(u.name(house))
  const tower = nearestTower(p, u.towers ?? [])
  if (tower && tower.away < 1.5) said.push(`${towerName(tower.tower)} ${xy(tower.tower.at)}`)
  const f = u.flights.find(o => lineDistance(p, o.pts) < o.width / 2 + 0.5)
  if (f) said.push(flightName(f, u.height))
  const ways = u.streets.map((s, i) => ({ s, i, d: lineDistance(p, s.pts) })).sort((a, b) => a.d - b.d), way = ways[0]
  if (way && way.d < way.s.width / 2 + 0.6) said.push(`${way.i < u.main ? 'main street' : way.s.width < 4 ? 'lane' : 'street'}, ${way.s.width.toFixed(1)} m wide${blind(p, way.s, u.streets) ? ', a dead end here' : ''}`)
  else if (inWater(p, u.water) || u.rivers.some(r => lineDistance(p, r.pts) < r.width / 2)) said.push('water')
  else if (house < 0) said.push(`not a street${way ? `, ${way.d.toFixed(0)} m to the nearest one` : ''}`)
  if (house < 0) {
    const door = u.houses.map((h, id) => ({ id, d: h.gone ? Infinity : dist(p, h.door) })).sort((a, b) => a.d - b.d)[0]
    if (door && door.d < 9) said.push(`a door nearby: ${u.name(door.id)}`)
  }
  return said.join('; ')
}
/** The street ends here and nothing goes on from its end. */
function blind(p: Pt, s: Line, all: readonly Line[]): boolean {
  return [s.pts[0]!, s.pts.at(-1)!].some(e => dist(p, e) < 9 && !all.some(o => o !== s && lineDistance(e, o.pts) < o.width / 2 + s.width / 2 + 1))
}

/** Marks in words and numbers, for one who has to act on them. Coordinates are metres [east, north] of the map. */
export function describeMarks(marks: readonly Mark[], u: Under): string {
  return marks.map(({ n, strokes }) => {
    const flat = strokes.map(s => s.map((p): Pt => [p[0], p[1]])).filter(s => s.length).sort((a, b) => long(b) - long(a)), l = flat[0]
    if (!l) return `Mark ${n}: off the land.`
    const shape = shapeOf(l), all = flat.flat(), rows: string[] = []
    if (shape === 'point') rows.push(`Mark ${n}: a point ${xy(l[0]!)}, the ground is ${u.height(...l[0]!).toFixed(1)} m above the water: ${whatIsAt(l[0]!, u)}`)
    else if (shape === 'loop') {
      const c = centroid(signedArea(l) > 0 ? l : [...l].reverse()), inside = u.houses.map((h, id) => ({ h, id })).filter(({ h }) => !h.gone && pointInRing(centroid(h.ring), l)), b = bounds([l])
      rows.push(`Mark ${n}: a place is circled, middle ${xy(c)}, size ${Math.round(b.maxX - b.minX)} × ${Math.round(b.maxY - b.minY)} m. In the middle: ${whatIsAt(c, u)}`)
      if (inside.length) rows.push(`  houses inside (${inside.length}): ${inside.slice(0, 12).map(o => u.name(o.id)).join('; ')}`)
      const high = [c, ...course(l, 24)].map(p => u.height(...p)), towers = (u.towers ?? []).filter(t => pointInRing(t.at, l))
      rows.push(`  height of the ground: ${Math.min(...high).toFixed(1)}–${Math.max(...high).toFixed(1)} m above the water, ${high[0]!.toFixed(1)} m in the middle; outline ${course(l, 16).slice(0, -1).map(xy).join(' ')}`)
      if (towers.length) rows.push(`  towers inside: ${towers.slice(0, 8).map(t => `${towerName(t)} ${xy(t.at)}`).join('; ')}`)
      const things = u.things.filter(t => pointInRing([t.x, t.y], l))
      if (things.length) rows.push(`  things inside: ${things.slice(0, 12).map(t => `${t.title} ${xy([t.x, t.y])}`).join('; ')}`)
    } else {
      rows.push(`Mark ${n}: a line of ${Math.round(long(l))} m, points ${course(l, 14).map(xy).join(' ')}`, `  start: ${whatIsAt(l[0]!, u)}`, `  end: ${whatIsAt(l.at(-1)!, u)}`)
      const step = course(l, 60), under = u.houses.flatMap((h, id) => (!h.gone && step.some(p => pointInRing(p, h.ring)) ? [id] : [])), cut = u.fences.filter(f => crosses(l, f)).length
      if (under.length) rows.push(`  the line touches: ${under.slice(0, 8).map(u.name).join('; ')}`)
      if (cut) rows.push(`  fences crossed: ${cut}`)
    }
    const near = u.flights.filter(f => all.some(p => lineDistance(p, f.pts) < f.width / 2 + 5))
    if (near.length) rows.push(`  stairs under the mark and near it: ${near.slice(0, 4).map(f => flightName(f, u.height)).join('; ')}`)
    return rows.join('\n')
  }).join('\n')
}
function crosses(a: readonly Pt[], b: readonly Pt[]): boolean {
  const side = (p: Pt, q: Pt, r: Pt) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
  for (let i = 1; i < a.length; i++) for (let k = 1; k < b.length; k++) { const p = a[i - 1]!, q = a[i]!, r = b[k - 1]!, s = b[k]!; if (side(p, q, r) * side(p, q, s) < 0 && side(r, s, p) * side(r, s, q) < 0) return true }
  return false
}
