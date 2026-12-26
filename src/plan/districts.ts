import { add, dist, lerp, pointInRing, scale, signedArea, unit, type Pt, type Ring } from '../core/geom.ts'
import { Rng } from '../core/random.ts'
import { riverGap, type Anchors } from './anchors.ts'
import { areaOf, band, common, crossings, cut, edgeDistance, grow, inShape, join, lengthOf, pieces, stretches, walkLine, type Shape } from './poly.ts'
import { WIDTH, type Road } from './roads.ts'
import { SETBACK, type Site } from './site.ts'
import type { Town } from './town.ts'

export type DistrictKind = 'old' | 'new' | 'harbour' | 'suburb'
export interface District {
  /** Stage of growth and number in it, clockwise from the north; the same brief always gives the same ids. */
  id: string
  kind: DistrictKind
  stage: number
  shape: Shape
  area: number
}

const middle = (r: Ring): Pt => { let x = 0, y = 0, a = 0; r.forEach((p, i) => { const q = r[(i + 1) % r.length]!, c = p[0] * q[1] - p[1] * q[0]; a += c; x += (p[0] + q[0]) * c; y += (p[1] + q[1]) * c }); return a ? [x / (3 * a), y / (3 * a)] : r[0]! }

/** The shortest way across a region near its middle; it leaves both sides at right angles. */
function divide(ring: Ring, r: Rng): Pt[] | null {
  const c = middle(ring), area = signedArea(ring), size = Math.sqrt(area) * 3
  let best: Pt[] | null = null, top = Infinity
  for (let i = 0; i < 18; i++) {
    const a = ((i + r.range(-0.3, 0.3)) / 18) * Math.PI, d: Pt = [Math.cos(a), Math.sin(a)], o = add(c, scale([-d[1], d[0]], r.range(-0.12, 0.12) * Math.sqrt(area))), line = [add(o, scale(d, -size)), add(o, scale(d, size))]
    const hits = crossings(line, ring, true), k = hits.findIndex(h => h.a > 0.5)
    if (k < 1) continue
    const p = hits[k - 1]!, q = hits[k]!, l = dist(p.at, q.at)
    // Inward normals of the sides where the street ends.
    const normal = (h: number): Pt => { const j = Math.ceil(h), u = ring.at(j - 1)!, v = ring[j % ring.length]!, e = unit([v[0] - u[0], v[1] - u[1]]); return [-e[1], e[0]] }
    const n1 = normal(p.b), n2 = normal(q.b), lean = 2 - Math.abs(n1[0] * d[0] + n1[1] * d[1]) - Math.abs(n2[0] * d[0] + n2[1] * d[1])
    const p1 = add(p.at, scale(n1, l / 3)), p2 = add(q.at, scale(n2, l / 3)), curve = Array.from({ length: 13 }, (_, s): Pt => { const t = s / 12, u = 1 - t; return [u ** 3 * p.at[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * q.at[0], u ** 3 * p.at[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * q.at[1]] })
    const path = curve.slice(1, -1).every(s => pointInRing(s, ring)) ? curve : [p.at, lerp(p.at, q.at, 0.5), q.at]
    // Both halves should be real districts.
    const half = pieces(cut([ring], band(stretch(path, 8), WIDTH.street))).map(areaOf).sort((x, y) => y - x)
    if (half.length < 2 || half[1]! < 0.27 * area) continue
    const score = l * (1 + 0.5 * lean) * (1 + 0.6 * (half[0]! / area - 0.5))
    if (score < top) { top = score; best = path }
  }
  return best
}
/** A way from an island in the middle, such as the castle, to the nearest outer side. */
function open([outer, ...holes]: Shape): Pt[] | null {
  let best: Pt[] | null = null, far = Infinity
  for (const h of holes) for (const p of h) for (const q of walkLine([...outer!, outer![0]!], 12)) { const d = dist(p, q); if (d < far && d > 1) { far = d; best = [p, lerp(p, q, 0.5), q] } }
  return best
}
/** Longer at both ends, so that a cut goes right through. */
export const stretch = (l: readonly Pt[], by: number): Pt[] => [add(l[0]!, scale(unit([l[0]![0] - l[1]![0], l[0]![1] - l[1]![1]]), by)), ...l, add(l.at(-1)!, scale(unit([l.at(-1)![0] - l.at(-2)![0], l.at(-1)![1] - l.at(-2)![1]]), by))]

/** Cuts the town into districts along roads, walls and water. New streets divide what is too big; they are added to `roads`. */
export function makeDistricts(site: Site, town: Town, roads: Road[], anchors: Anchors, seed: number): District[] {
  const now = town.stages.at(-1) ?? [], { river } = site
  // The street goes on to the next wall or road, further than the old wall did.
  const rings = town.rings.map(line => stretches(stretch(line, 60), p => inShape(p, now) && riverGap(site, p) > SETBACK).sort((a, b) => lengthOf(b) - lengthOf(a))[0] ?? line)
  for (const line of rings) roads.push({ kind: 'ring', line })
  const taken = join([town.market], town.castle ? [town.castle] : [], river ? band(river.line, river.width + 2 * SETBACK) : [], ...roads.map(r => band(r.line, WIDTH[r.kind], r.kind !== 'ring')))
  const whole = areaOf(cut(now, taken)), size = whole / (4 + Math.sqrt(whole / 1e4) * 0.85), r = new Rng(seed, 8)
  const faces: Shape[] = [], queue = pieces(cut(now, taken))
  while (queue.length) {
    const f = queue.pop()!, a = areaOf(f)
    const way = f.length > 1 ? open(f) : a > 1.75 * size ? divide(f[0]!, r) : null
    if (!way) { faces.push(f); continue }
    roads.push({ kind: 'street', line: way })
    queue.push(...pieces(cut(f, band(stretch(way, 8), WIDTH.street))))
  }
  const stageOf = (f: Shape): number => { const i = town.stages.findIndex(s => areaOf(common(f, s)) > 0.5 * areaOf(f)); return i < 0 ? town.stages.length - 1 : i }
  let groups = faces.map(f => ({ shape: f, stage: stageOf(f), area: areaOf(f) }))
  // Corners too small for a district belong to the neighbour with the longest common side.
  for (;;) {
    const small = groups.filter(g => g.area < 0.3 * size).sort((a, b) => a.area - b.area)[0]
    if (!small || groups.length < 2) break
    const around = grow(small.shape, 11), to = groups.filter(g => g !== small).map(g => ({ g, s: areaOf(common(around, g.shape)) * (g.stage === small.stage ? 1.6 : 1) })).sort((a, b) => b.s - a.s)[0]!
    const g = to.s > 1 ? to.g : groups.filter(o => o !== small).sort((a, b) => edgeDistance(middle(small.shape[0]!), a.shape) - edgeDistance(middle(small.shape[0]!), b.shape))[0]!
    g.shape = [...g.shape, ...small.shape]
    g.area += small.area
    groups = groups.filter(o => o !== small)
  }
  const round = (s: Shape) => { const c = middle(s[0]!), m = anchors.market; return (Math.atan2(c[0] - m[0], c[1] - m[1]) + 2 * Math.PI) % (2 * Math.PI) }
  const quay = anchors.harbour?.at, port = quay && groups.map(g => ({ g, d: edgeDistance(quay, g.shape) })).sort((a, b) => a.d - b.d)[0]
  const out = groups.sort((a, b) => a.stage - b.stage || round(a.shape) - round(b.shape)).map((g): District => ({ id: '', kind: port && port.g === g && port.d < 140 ? 'harbour' : g.stage < town.stages.length - 1 ? 'old' : 'new', ...g }))
  out.forEach((d, i) => { d.id = `${d.stage + 1}-${out.slice(0, i).filter(o => o.stage === d.stage).length + 1}` })
  const lanes = join([], ...roads.map(o => band(o.line, WIDTH[o.kind], true)))
  town.suburbs.map(s => cut(s, lanes)).filter(s => areaOf(s) > 500).sort((a, b) => round(a) - round(b)).forEach((shape, i) => out.push({ id: `s-${i + 1}`, kind: 'suburb', stage: town.stages.length, shape, area: areaOf(shape) }))
  return out
}
