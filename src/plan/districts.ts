import { add, dist, lerp, lineDistance, pointInRing, scale, signedArea, unit, type Pt, type Ring } from '../core/geom.ts'
import { Rng } from '../core/random.ts'
import type { Ward } from '../core/wards.ts'
import { riverGap, type Anchors } from './anchors.ts'
import type { Brief } from './brief.ts'
import { boxOf, halve } from './faces.ts'
import { FOOT } from './oldWall.ts'
import { areaOf, band, common, crossings, cut, edgeDistance, grow, inShape, join, lengthOf, pieces, simplify, stretches, walkLine, type Shape } from './poly.ts'
import { between, isMain, WIDTH, widthOf, type Road } from './roads.ts'
import { SETBACK, type Site } from './site.ts'
import { nearestOn } from './spans.ts'
import type { Town } from './town.ts'
import type { Village } from './villages.ts'
import { townName } from '../core/townNames.ts'

export type DistrictKind = 'old' | 'new' | 'planned' | 'harbour' | 'suburb'
export interface District {
  /** Stage of growth and number in it, clockwise from the north; the same brief always gives the same ids. */
  id: string
  kind: DistrictKind
  /** Outside the town: drawn by hand, or a village. Its blocks have lanes between them, which the houses at a road before a gate do not need. */
  own?: 'suburb' | 'village'
  /** What people call it; the plan gives it last of all. */
  name: string
  /** The word of the street names that this name is made of. */
  word?: string
  /** Who lives here; the plan decides it when everything else stands. */
  ward: Ward
  stage: number
  /** Number of the nucleus it grew around. */
  nucleus: number
  /** How streets run in it. */
  manner: Manner
  shape: Shape
  area: number
}

export const middle = (r: Ring): Pt => { let x = 0, y = 0, a = 0; r.forEach((p, i) => { const q = r[(i + 1) % r.length]!, c = p[0] * q[1] - p[1] * q[0]; a += c; x += (p[0] + q[0]) * c; y += (p[1] + q[1]) * c }); return a ? [x / (3 * a), y / (3 * a)] : r[0]! }

/** Straight streets at even distances: `across` metres between those that follow the axis, `along` between the others. */
export interface Lattice { at: Pt; axis: number; across: number; along: number }
/** How streets run: paths that nobody planned, usual streets, or the lines of a lattice. */
export type Manner = 'crooked' | 'usual' | Lattice
/** Blocks of a town laid out by a landlord, and of an ancient one. */
const PLANNED = { across: 62, along: 96 }, ANCIENT = { across: 46, along: 104 }

/** How much harder a way is than a level one of the same length. */
export type Toil = (path: readonly Pt[]) => number
const level: Toil = () => 1
/** People climb 5 in 100 without noticing it, 12 is twice as hard, and nobody builds a street straight up a bank. */
export function toilOn({ grid: g, height }: Site): Toil {
  return path => {
    let sum = 0, all = 0
    const l = walkLine(path, 8)
    for (let i = 1; i < l.length; i++) { const m = dist(l[i - 1]!, l[i]!); if (m < 0.01) continue; all += m; sum += m * Math.min(20, (Math.max(0, Math.abs(g.read(height, l[i]!) - g.read(height, l[i - 1]!)) / m - 0.04) / 0.08) ** 2) }
    return all ? 1 + sum / all : 1
  }
}
const halvesOf = (ring: Ring, path: readonly Pt[]): number[] => pieces(cut([ring], band(stretch(path, 8), WIDTH.street))).map(areaOf)
/** How far the worse half is from a rectangle: 0 for a rectangle, 0.5 for a triangle. */
const wedge = (ring: Ring, path: readonly Pt[]): number => Math.max(...halve(ring, path).map(h => { if (h.length < 3) return 1; const b = boxOf(h); return 1 - signedArea(h) / Math.max(1, b.long * b.wide) }))
/** The shortest way across a region near its middle; it leaves both sides at right angles. `halves` tells the areas on both sides of a path. */
export function divide(ring: Ring, r: Rng, manner: Manner, halves = halvesOf, toil: Toil = level): Pt[] | null {
  const c = middle(ring), area = signedArea(ring), size = Math.sqrt(area) * 3
  let best: Pt[] | null = null, top = Infinity
  if (typeof manner === 'object') { const way = latticeWay(ring, manner, r, toil); if (way || area < 3 * manner.across * manner.along) return way }
  const shift = manner === 'crooked' ? 0.22 : 0.12, within = (path: readonly Pt[]) => walkLine(path, 5).slice(1, -1).every(s => pointInRing(s, ring))
  for (let i = 0; i < 18; i++) {
    const a = ((i + r.range(-0.3, 0.3)) / 18) * Math.PI, d: Pt = [Math.cos(a), Math.sin(a)], o = add(c, scale([-d[1], d[0]], r.range(-shift, shift) * Math.sqrt(area))), line = [add(o, scale(d, -size)), add(o, scale(d, size))]
    const hits = crossings(line, ring, true), k = hits.findIndex(h => h.a > 0.5)
    if (k < 1) continue
    const p = hits[k - 1]!, q = hits[k]!, l = dist(p.at, q.at)
    // The middle of a bent region may lie outside, and the street with it.
    if (!pointInRing(lerp(p.at, q.at, 0.5), ring)) continue
    // Inward normals of the sides where the street ends.
    const normal = (h: number): Pt => { const j = Math.floor(h) + 1, u = ring.at(j - 1)!, v = ring[j % ring.length]!, e = unit([v[0] - u[0], v[1] - u[1]]); return [-e[1], e[0]] }
    const n1 = normal(p.b), n2 = normal(q.b), lean = 2 - Math.abs(n1[0] * d[0] + n1[1] * d[1]) - Math.abs(n2[0] * d[0] + n2[1] * d[1])
    const p1 = add(p.at, scale(n1, l / 3)), p2 = add(q.at, scale(n2, l / 3)), curve = Array.from({ length: 13 }, (_, s): Pt => { const t = s / 12, u = 1 - t; return [u ** 3 * p.at[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * q.at[0], u ** 3 * p.at[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * q.at[1]] })
    if (manner === 'crooked') { const w = r.range(0.03, 0.075) * l * (r.chance(0.5) ? 1 : -1), f = r.range(1.2, 2.2), h = r.range(0, 0.6); for (let s = 1; s < 12; s++) curve[s] = add(curve[s]!, scale([-d[1], d[0]], w * Math.sin(((s / 12) * f + h) * Math.PI * 2) * Math.sin((s / 12) * Math.PI))) }
    let path = within(curve) ? curve : [p.at, lerp(p.at, q.at, 0.5), q.at], hard = toil(path)
    // On a slope a street swings out to climb slowly.
    if (hard > 2.2) for (const by of [0.12, -0.12, 0.24, -0.24]) for (const twice of [false, true]) {
      const bent = Array.from({ length: 13 }, (_, s): Pt => add(lerp(p.at, q.at, s / 12), scale([-d[1], d[0]], by * l * Math.sin((s / 12) * Math.PI * (twice ? 2 : 1))))), h = toil(bent) * (1 + 1.5 * Math.abs(by))
      if (h < hard && within(bent)) { path = bent; hard = h }
    }
    // Both halves should be real districts.
    const half = halves(ring, path).sort((x, y) => y - x)
    if (half.length < 2 || half[1]! < (manner === 'crooked' ? 0.2 : 0.27) * area) continue
    const score = hard * l * (manner === 'crooked' ? r.range(1, 1.5) : 1) * (1 + 0.5 * lean) * (1 + 0.6 * (half[0]! / area - 0.5))
    if (score >= top) continue
    // Wedges give houses without a right angle.
    const shaped = score * (1 + 2.5 * wedge(ring, path))
    if (shaped < top) { top = shaped; best = path }
  }
  if (best) return best
  // A region bent like a horseshoe has its middle outside: cross it from its own sides instead.
  const sides = walkLine([...ring, ring[0]!], Math.max(12, Math.sqrt(area) / 8))
  for (let i = 1; i < sides.length - 1; i++) {
    const p = sides[i]!, e = unit([sides[i + 1]![0] - sides[i - 1]![0], sides[i + 1]![1] - sides[i - 1]![1]]), d: Pt = [-e[1], e[0]], from = add(p, scale(d, 1)), h = crossings([from, add(from, scale(d, size))], ring, true)[0]
    if (!h) continue
    const q = h.at, path = [p, lerp(p, q, 0.5), q], l = dist(p, q) * toil(path)
    if (l >= top) continue
    const half = halves(ring, path).sort((x, y) => y - x)
    if (half.length < 2 || half[1]! < 0.24 * area) continue
    top = l; best = path
  }
  return best
}
/** A stretch of a line of the lattice that parts the region well. All streets of a lattice stand on its lines, whatever region they cross. */
function latticeWay(ring: Ring, { at, axis, across, along }: Lattice, r: Rng, toil: Toil): Pt[] | null {
  const area = signedArea(ring), least = Math.min(0.2 * area, 0.6 * across * along)
  let best: Pt[] | null = null, top = Infinity
  for (const [turn, step] of [[0, across], [Math.PI / 2, along]] as const) {
    const d: Pt = [Math.cos(axis + turn), Math.sin(axis + turn)], n: Pt = [-d[1], d[0]], far = ring.map(p => (p[0] - at[0]) * n[0] + (p[1] - at[1]) * n[1]), long = ring.map(p => (p[0] - at[0]) * d[0] + (p[1] - at[1]) * d[1]), u0 = Math.min(...long) - 5, u1 = Math.max(...long) + 5
    for (let k = Math.ceil(Math.min(...far) / step); k * step < Math.max(...far); k++) {
      const o = add(at, scale(n, k * step)), hits = crossings([add(o, scale(d, u0)), add(o, scale(d, u1))], ring, true)
      for (let i = 0; i + 1 < hits.length; i++) {
        const p = hits[i]!.at, q = hits[i + 1]!.at, m = lerp(p, q, 0.5)
        if (dist(p, q) < 3 || !pointInRing(m, ring)) continue
        const half = Math.min(...halve(ring, [p, m, q]).map(signedArea)), score = (dist(p, q) / Math.sqrt(half)) * r.range(0.97, 1.03) * Math.min(3, toil([p, q]))
        if (half >= least && score < top) { top = score; best = [p, m, q] }
      }
    }
  }
  return best
}
/** A way from an island in the middle, such as the castle, to the nearest outer side. */
export function open(shape: Shape): Pt[] | null {
  const [outer, ...holes] = shape, rim = walkLine([...outer!, outer![0]!], 12)
  // Corners of the island come first. The way must not run through the island itself or over the neighbours.
  for (const from of [holes, holes.map(h => walkLine([...h, h[0]!], 6))]) {
    const pairs: { p: Pt; q: Pt; d: number }[] = []
    for (const h of from) for (const p of h) for (const q of rim) { const d = dist(p, q); if (d > (from === holes ? 1 : 0.05)) pairs.push({ p, q, d }) }
    pairs.sort((a, b) => a.d - b.d)
    for (const { p, q } of pairs.slice(0, 40)) if ([0.1, 0.3, 0.5, 0.7, 0.9].every(t => inShape(lerp(p, q, t), shape))) return [p, lerp(p, q, 0.5), q]
  }
  return null
}
/** The district a point belongs to; a little beside its border still counts. */
export function districtAt(all: readonly District[], at: Pt, slack = 40): District | null {
  const near = all.map(d => ({ d, gap: inShape(at, d.shape) ? 0 : edgeDistance(at, d.shape) })).sort((a, b) => a.gap - b.gap)[0]
  return near && near.gap <= slack ? near.d : null
}
/** Districts that have a density of their own. */
export function densities({ districts, brief }: { districts: readonly District[]; brief: Brief }): Map<District, number> {
  const out = new Map<District, number>()
  for (const a of brief.areas ?? []) { const d = a.density !== undefined && districtAt(districts, a.at); if (d) out.set(d, a.density!) }
  return out
}
/** Longer at both ends, so that a cut goes right through. */
export const stretch = (l: readonly Pt[], by: number): Pt[] => [add(l[0]!, scale(unit([l[0]![0] - l[1]![0], l[0]![1] - l[1]![1]]), by)), ...l, add(l.at(-1)!, scale(unit([l.at(-1)![0] - l.at(-2)![0], l.at(-1)![1] - l.at(-2)![1]]), by))]

/** The parts of a street that do not run side by side with a road; crossing one is fine. */
function apart(line: readonly Pt[], roads: readonly (readonly Pt[])[]): Pt[][] {
  const pts = walkLine(line, 4), close = pts.map(p => roads.some(r => lineDistance(p, r) < 17)), out: Pt[][] = [[]], meet = (p: Pt): Pt => roads.map(r => nearestOn(p, r)).sort((a, b) => dist(a, p) - dist(b, p))[0]!
  for (let i = 0; i < pts.length;) {
    let k = i
    while (k < pts.length && close[k] === close[i]) k++
    // Over 45 metres next to a road it is the same street.
    if (close[i] && (k - i) * 4 > 45) { if (i) out.at(-1)!.push(meet(pts[i]!)); out.push(k < pts.length ? [meet(pts[k - 1]!)] : []) } else out.at(-1)!.push(...pts.slice(i, k))
    i = k
  }
  return out.length === 1 ? [[...line]] : out.filter(l => lengthOf(l) > 45).map(l => simplify(l, 0.2))
}

/** Cuts the town into districts along roads, walls and water. New streets divide what is too big; they are added to `roads`. */
export function makeDistricts(site: Site, town: Town, roads: Road[], anchors: Anchors, brief: Brief, unbuilt: Shape = [], villages: readonly Village[] = []): District[] {
  const { seed, core, bridges } = brief
  const now = town.stages.at(-1) ?? [], { nuclei } = anchors, main = roads.filter(isMain).map(r => r.line)
  const old = town.old?.lines ?? []
  // The street goes on to the next wall or road, further than the old wall did.
  const rings = town.rings.map(line => stretches(stretch(line, 60), p => inShape(p, now) && riverGap(site, p) > SETBACK && !town.halls.some(h => pointInRing(p, h.ring) || lineDistance(p, h.ring, true) < 9) && !(town.castle && pointInRing(p, town.castle)) && !(unbuilt.length && inShape(p, unbuilt)) && !old.some(l => lineDistance(p, l) < FOOT + 3)).sort((a, b) => lengthOf(b) - lengthOf(a))[0] ?? line).map(line => (bridges ? between(site, line, bridges) : line)).flatMap(line => apart(line, main)).flatMap(line => (old.some(l => crossings(line, l).length) ? stretches(line, p => !old.some(l => lineDistance(p, l) < FOOT + 2)) : [line])).filter(l => l.length > 1)
  // The castle road starts inside the gate: a street that meets it there ends at the castle wall.
  const { castle } = town, shut = (p: Pt) => !!castle && pointInRing(p, castle)
  for (const line of rings) { const out = walkLine(line, 2).some(shut) ? stretches(line, p => !shut(p)).sort((a, b) => lengthOf(b) - lengthOf(a))[0] : line; if (out && out.length > 1) roads.push({ kind: 'ring', line: out }) }
  // A lake inside a drawn border is no land to build on.
  const lakes = brief.outline ? cut(now, site.firm) : []
  const taken = join(lakes, unbuilt, [town.market], ...town.squares.map(s => [s]), town.castle ? [town.castle] : [], site.banks, ...roads.map(r => band(r.line, widthOf(r), r.kind !== 'ring')), ...old.map(l => band(l, 2 * FOOT, true)))
  const toil = toilOn(site), whole = areaOf(cut(now, taken)), size = whole / (4 + Math.sqrt(whole / 1e4) * 0.85)
  /** Chance belongs to the place, so a change at one end of the town leaves the streets at the other. */
  const chance = (f: Shape) => { const c = middle(f[0]!); return new Rng(seed, 8, Math.round(c[0]), Math.round(c[1])) }
  const stageOf = (f: Shape): number => { const i = town.stages.findIndex(s => areaOf(common(f, s)) > 0.5 * areaOf(f)); return i < 0 ? town.stages.length - 1 : i }
  const nucleusOf = ([ring]: Shape): number => { const c = middle(ring!), votes = nuclei.map(() => 0); for (const p of ring!) for (const t of [0.15, 0.6]) votes[town.owner[site.grid.near(lerp(p, c, t))]!]!++; return votes.indexOf(Math.max(...votes)) }
  // A planned part follows the road that leads to it.
  const axes = nuclei.map((n, i) => { const road = roads.map(o => ({ o, d: lineDistance(n.at, o.line) })).sort((a, b) => a.d - b.d)[0]?.o.line, l = road ? walkLine(road, 20) : [], k = l.reduce((b, p, j) => (dist(p, n.at) < dist(l[b]!, n.at) ? j : b), 0), a = l[Math.max(0, k - 3)], b = l[k + 3] ?? l.at(-1); return a && b && dist(a, b) > 5 ? Math.atan2(b[1] - a[1], b[0] - a[0]) : i })
  /** The older the part, the smaller its quarters and the more crooked its lanes. */
  const about = (f: Shape) => {
    const stage = stageOf(f), nucleus = nucleusOf(f), age = town.stages.length - 1 - stage, n = nuclei[nucleus]!, planned = n.kind === 'planned' && stage >= n.stage - 1
    return { stage, nucleus, goal: Math.max(Math.min(size, 2500), size * [1, 0.34, 0.22][age]!), manner: ((core === 'grid' && !stage && !nucleus) ? { ...ANCIENT, at: n.at, axis: axes[0]! } : planned ? { ...PLANNED, at: n.at, axis: axes[nucleus]! } : age ? 'crooked' : 'usual') as Manner, planned }
  }
  const faces: Shape[] = [], queue = pieces(cut(now, taken))
  while (queue.length) {
    const f = queue.pop()!, a = areaOf(f), { goal, manner } = about(f)
    const way = f.length > 1 ? open(f) : a > 1.75 * goal ? divide(f[0]!, chance(f), manner, halvesOf, toil) : null, kind = manner === 'crooked' ? 'lane' : 'street'
    if (!way) { faces.push(f); continue }
    roads.push({ kind, line: way })
    queue.push(...pieces(cut(f, band(stretch(way, 8), WIDTH[kind]))))
  }
  let groups = faces.map(f => ({ shape: f, area: areaOf(f), ...about(f) }))
  // Corners too small for a district belong to the neighbour with the longest common side.
  for (;;) {
    const small = groups.filter(g => g.area < 0.3 * g.goal).sort((a, b) => a.area / a.goal - b.area / b.goal)[0]
    if (!small || groups.length < 2) break
    const around = grow(small.shape, 11), to = groups.filter(g => g !== small).map(g => ({ g, s: areaOf(common(around, g.shape)) * (g.stage === small.stage ? 1.6 : 1) })).sort((a, b) => b.s - a.s)[0]!
    const g = to.s > 1 ? to.g : groups.filter(o => o !== small).sort((a, b) => edgeDistance(middle(small.shape[0]!), a.shape) - edgeDistance(middle(small.shape[0]!), b.shape))[0]!
    g.shape = [...g.shape, ...small.shape]
    g.area += small.area
    groups = groups.filter(o => o !== small)
  }
  const round = (s: Shape) => { const c = middle(s[0]!), m = anchors.market; return (Math.atan2(c[0] - m[0], c[1] - m[1]) + 2 * Math.PI) % (2 * Math.PI) }
  const ports = new Set(anchors.harbours.map(h => groups.map(g => ({ g, d: edgeDistance(h.at, g.shape) })).sort((a, b) => a.d - b.d)[0]).filter(o => o && o.d < 140).map(o => o!.g))
  const out = groups.sort((a, b) => a.stage - b.stage || round(a.shape) - round(b.shape)).map((g): District => ({ id: '', name: '', ward: 'plain', kind: ports.has(g) ? 'harbour' : g.planned ? 'planned' : g.stage < town.stages.length - 1 ? 'old' : 'new', stage: g.stage, nucleus: g.nucleus, manner: g.manner, shape: g.shape, area: g.area }))
  out.forEach((d, i) => { d.id = `${d.stage + 1}-${out.slice(0, i).filter(o => o.stage === d.stage).length + 1}` })
  const lanes = join(unbuilt, ...roads.map(o => band(o.line, widthOf(o), true)))
  const outer = (all: readonly { shape: Shape; name?: string; own?: 'suburb' | 'village' }[], id: string) => all.map(o => ({ ...o, shape: cut(o.shape, lanes) })).filter(o => areaOf(o.shape) > 500).sort((a, b) => round(a.shape) - round(b.shape)).forEach(({ shape, name = '', own }, i) => out.push({ id: `${id}-${i + 1}`, name, kind: 'suburb', ...(own ? { own } : {}), ward: 'plain', stage: town.stages.length, nucleus: nucleusOf(shape), manner: 'usual', shape, area: areaOf(shape) }))
  outer(town.suburbs.map(o => ({ shape: o.shape, ...(o.name ? { name: o.name } : {}), ...(o.wish === undefined ? {} : { own: 'suburb' as const }) })), 's')
  outer(villages.map(v => ({ shape: v.shape, name: v.name ?? townName('plain', brief.seed * 7 + v.wish * 131 + 5), own: 'village' as const })), 'v')
  return out
}

/** A point well inside the biggest part. */
export function heartOf(s: Shape): Pt {
  const [ring] = pieces(s).sort((a, b) => areaOf(b) - areaOf(a))[0]!, r = ring!, ys = r.map(p => p[1]), lo = Math.min(...ys), hi = Math.max(...ys)
  let best = r[0]!, wide = -1
  for (const t of [0.35, 0.42, 0.5, 0.58, 0.65]) {
    const y = lo + (hi - lo) * t, xs: number[] = []
    r.forEach((p, i) => { const q = r[(i + 1) % r.length]!; if (p[1] > y !== q[1] > y) xs.push(p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1])) })
    xs.sort((a, b) => a - b)
    for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1]! - xs[i]! > wide) { wide = xs[i + 1]! - xs[i]!; best = [(xs[i]! + xs[i + 1]!) / 2, y] }
  }
  return best
}
