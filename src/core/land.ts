import type { Building, City, Land } from './city.ts'
import { bounds, centroid, dist, lerp, lineDistance, pointInRing, signedArea, type Pt, type Ring } from './geom.ts'
import { gradeStreets, leanOf, type Paved } from './grade.ts'
import type { GroundGrid } from './ground.ts'
import type { LandShape, StyleOptions } from './options.ts'
import { noise2 } from './random.ts'
import type { LandPatch } from './site.ts'

/** Hills fade out towards water over this distance. */
export const FADE = 130
const SIDES: Record<string, Pt> = Object.fromEntries(['e', 'ne', 'n', 'nw', 'w', 'sw', 's', 'se'].map((k, i) => [k, [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)] as Pt]))
const smooth = (t: number) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c) }

/** Distance to the nearest water in metres without an upper limit; negative in water. */
export function waterDistance({ shore, nx, ny, cell }: GroundGrid): Float32Array {
  const d = Float32Array.from(shore, v => (v >= FADE - 0.01 ? 1e6 : v)), s = cell, q = cell * Math.SQRT2
  const relax = (k: number, i: number, j: number, di: number, dj: number, w: number) => { const a = i + di, b = j + dj; if (a >= 0 && a < nx && b >= 0 && b < ny) d[k] = Math.min(d[k]!, d[b * nx + a]! + w) }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (d[k]! < FADE - 0.01) continue; relax(k, i, j, -1, 0, s); relax(k, i, j, 0, -1, s); relax(k, i, j, -1, -1, q); relax(k, i, j, 1, -1, q) }
  for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; if (d[k]! < FADE - 0.01) continue; relax(k, i, j, 1, 0, s); relax(k, i, j, 0, 1, s); relax(k, i, j, 1, 1, q); relax(k, i, j, -1, 1, q) }
  return d
}

/** Radius around the centre that holds nearly all of the town. */
export function townRadius(city: City): number {
  const far = city.houses.map(h => dist(h.centre, city.centre)).sort((a, b) => a - b)
  return far[Math.floor(far.length * 0.93)]! + 15
}

/** Metres from the centre to the edge of the map. */
function room({ extent: e, centre: [x, y] }: City, [dx, dy]: Pt): number {
  return Math.min(dx > 1e-6 ? (e.maxX - x) / dx : dx < -1e-6 ? (e.minX - x) / dx : Infinity, dy > 1e-6 ? (e.maxY - y) / dy : dy < -1e-6 ? (e.minY - y) / dy : Infinity)
}

/** Where a mountain fits best: far from water, houses and fields, with space up to the edge of the map. */
export function bestSide(city: City, grid: GroundGrid, water: Float32Array, radius: number): Pt {
  const things = [...city.fields.map(centroid), ...city.houses.map(h => h.centre).filter(c => dist(c, city.centre) > radius)]
  let best = SIDES.n!, top = -Infinity
  for (const d of Object.values(SIDES)) {
    const far = room(city, d), n = 24
    let dry = 0
    for (let i = 0; i < n; i++) for (const side of [-0.3, 0, 0.3]) {
      const s = radius + ((far - radius) * (i + 0.5)) / n, x = city.centre[0] + (d[0] - d[1] * side) * s, y = city.centre[1] + (d[1] + d[0] * side) * s
      const a = Math.round((x - grid.x0) / grid.cell), b = Math.round((y - grid.y0) / grid.cell)
      if (a >= 0 && b >= 0 && a < grid.nx && b < grid.ny) dry += Math.max(-150, Math.min(250, water[b * grid.nx + a]!)) / (n * 3)
    }
    const taken = things.filter(([x, y]) => { const u = x - city.centre[0], v = y - city.centre[1], l = Math.hypot(u, v); return l > radius && (u * d[0] + v * d[1]) / l > 0.75 }).length / Math.max(1, things.length)
    const score = dry + Math.min(500, far - radius) * 0.5 - taken * 250
    if (score > top) { top = score; best = d }
  }
  return best
}

/** Height that a shape adds at a map point, before it gives way to the water. */
function shapeOf(city: City, shape: LandShape, H: number, d: Pt, radius: number, seed: number): (x: number, y: number) => number {
  // A small village gets a broader hill, or it would hang on a cliff.
  if (shape === 'hill' || shape === 'slope') radius = Math.max(radius, H * 4.2)
  const [cx, cy] = city.centre, wobble = (x: number, y: number) => (noise2(x / 190, y / 190, seed + 11) - 0.5) * radius * 0.35
  /** Sharp crests with side valleys, 0..1. */
  const ridges = (x: number, y: number) => {
    let sum = 0, size = 0.55
    for (const [m, k] of [[230, 21], [105, 22], [46, 23]] as const) { const n = 1 - Math.abs(2 * noise2(x / m, y / m, seed + k) - 1); sum += n * n * size; size *= 0.5 }
    return sum / 0.9625
  }
  if (shape === 'hill') return (x, y) => H * (1 - smooth((Math.hypot(x - cx, y - cy) + wobble(x, y)) / (radius * 1.45)))
  if (shape === 'mesa') return (x, y) => H * (1 - smooth((Math.hypot(x - cx, y - cy) + wobble(x, y) - radius * 1.12) / Math.max(18, H * 0.95)))
  if (shape === 'slope') return (x, y) => { const s = ((x - cx) * d[0] + (y - cy) * d[1] + wobble(x, y) * 0.4) / (radius * 1.25); return H * smooth((s + 1) / 2) }
  if (shape === 'foothill') {
    const far = room(city, d), from = radius * 0.95, peak = Math.max(from + 90, from + (far - from) * 0.68)
    return (x, y) => {
      const u = x - cx, v = y - cy, s = u * d[0] + v * d[1], side = Math.abs(v * d[0] - u * d[1])
      // The town already stands on the lowest, gentle part.
      const foot = 0.13 * smooth((s + radius) / (2 * radius))
      const t = (s - from - side * 0.12) / (peak - from), rise = t <= 0 ? 0 : t < 1 ? smooth(t) * 0.55 + t * t * 0.45 : 1 - 0.45 * smooth((t - 1) * 1.1)
      return H * (foot + rise * (1 - foot) * (0.62 + 0.5 * ridges(x, y)) * (1 - 0.35 * smooth(side / (far * 1.3))))
    }
  }
  if (shape === 'valley') return (x, y) => {
    const u = x - cx, v = y - cy, s = Math.hypot(u, v), far = s < 1 ? 1e6 : room(city, [u / s, v / s]), from = radius * 1.08, t = (s - from) / Math.max(90, (far - from) * 0.8)
    return H * (0.05 * smooth(s / from) + (t <= 0 ? 0 : (smooth(t) * 0.6 + Math.min(1, t) ** 2 * 0.35) * (0.6 + 0.55 * ridges(x, y))))
  }
  return () => 0
}

/** Bare ground between the citadel and the nearest house, in metres. */
export function bareAround(city: City, ring: Ring): number {
  let least = 30
  const b = bounds([ring])
  for (const h of city.houses) if (h.role === 'house') for (const p of h.ring) if (p[0] > b.minX - least && p[0] < b.maxX + least && p[1] > b.minY - least && p[1] < b.maxY + least && !pointInRing(p, ring)) least = Math.min(least, lineDistance(p, ring, true))
  return Math.max(5, least)
}

/** The hill below the citadel; the ring itself is its level top. A steep foot fills the bare ground, and the rest of the height runs out so gently that the houses next to the castle stand on the hill as well. */
export function castleHill(ring: Ring, height: number, steep: number, bare: number): (p: Pt) => number {
  // At full steepness all of the hill stands on the bare ground, like a rock, and the town around it stays where it was.
  const usual = Math.min(height, bare * (0.25 + 0.55 * steep)), crag = usual + (height - usual) * smooth((steep - 0.55) / 0.45), rest = height - crag, long = (1.5 * rest) / (0.1 + 0.16 * steep), wide = Math.max(bare, bare + long), b = bounds([ring])
  return p => {
    if (p[0] < b.minX - wide || p[0] > b.maxX + wide || p[1] < b.minY - wide || p[1] > b.maxY + wide) return 0
    if (pointInRing(p, ring)) return height
    const d = lineDistance(p, ring, true)
    return crag * (1 - smooth(d / bare)) + (rest > 0 ? rest * (1 - smooth(d / (bare + long))) : 0)
  }
}

/** Land made level: `hold` 1 is quite flat; outside it runs out over `skirt` metres. `level` is its height, where a street sets it. */
interface Pad { ring: Ring; hold: number; skirt: number; house?: boolean; level?: number | ((p: Pt) => number); /** Ground of its own on a square, which wins over it. */ first?: boolean }
/** A house this near to a street stands as high as the street. */
const BY = 9

/** Where people come in: the wall with the door if the map tells it, or else all of the outline. */
const frontOf = (h: Building): Pt[] => { const i = h.edges.findIndex(e => e.street), at = (k: number) => lerp(h.ring[k]!, h.ring[(k + 1) % h.ring.length]!, 0.5); return i >= 0 ? [at(i)] : h.ring.map((_, k) => at(k)) }

function padsOf(city: City, cell: number, streets: Paved, leans: Paved['leans'], top: number | undefined, eased: Eased): Pad[] {
  const circle = ([x, y]: Pt, r: number): Ring => Array.from({ length: 10 }, (_, i): Pt => [x + Math.cos(i * 0.6283) * r, y + Math.sin(i * 0.6283) * r])
  const beside = (ps: readonly Pt[], reach: number) => ps.map(p => streets.at(p, reach)).reduce((m, s) => (s && (!m || s.off < m.off) ? s : m), null)
  const set = (s: { z: number } | null): { level?: number } => (s ? { level: s.z } : {}), inside = (h: Building) => top !== undefined && pointInRing(h.centre, city.citadel!)
  return [
    ...city.houses.filter(h => !h.gone).map((h): Pad => ({ ring: h.ring, ...(h.role === 'house' ? { hold: 0.95, skirt: Math.max(3, cell * 0.8), house: true } : { hold: 1, skirt: 6 }), ...(inside(h) ? { level: top! } : set(beside(frontOf(h), BY))) })),
    ...city.squares.map((ring, i): Pad => ({ ring, hold: 1, skirt: city.given?.drawn ? 1 : 9, ...(eased.squares[i] ? { level: eased.squares[i] } : leans[i] ? { level: leans[i] } : set(beside([centroid(ring), ...ring], 2))) })),
    // Level ground below a building of the plan, as high as the square before its door.
    ...(city.given?.stands ?? []).map((ring, i): Pad => { if (eased.lots[i] !== undefined) return { ring, hold: 1, skirt: 6, first: true, level: eased.lots[i] }; const front = lerp(ring[1]!, ring[2]!, 0.5), on = city.squares.findIndex(s => pointInRing(front, s)); return { ring, hold: 1, skirt: 6, first: true, ...(leans[on] ? { level: leans[on]!(front) } : set(beside(on >= 0 ? [front, centroid(city.squares[on]!), ...city.squares[on]!] : [front], on >= 0 ? 2 : BY * 2))) } }),
    ...city.circuits.flatMap(c => c.gates).map((g): Pad => ({ ring: circle(g.pos, g.roadWidth / 2 + 6), hold: 1, skirt: 12, ...set(streets.at(g.pos, 2)) })),
    ...(city.citadel ? [{ ring: city.citadel, hold: 1, skirt: 7, ...(top === undefined ? {} : { level: top }) }] : []),
  ]
}

/** The land comes down to a square or a level lot, and goes on below it, no steeper than this: people have to walk there. At the castle hill it may be steeper. */
const EASY = 0.27, STEEP = 0.55
/** Farther from the place than this it may be steeper, as a street is, and no place changes the land beyond the last of these. */
const AWAY = 45, FAR = 170
/** Smaller steps are left to the terraces. */
const STEP = 1.5
/** Squares no farther from a level lot than this, with all their corners, belong to it. */
const ALONG = 20
/** Spreads the edge of large level places over the land around them. Otherwise a square cut into a hill would stand in a pit, and the lanes would leave it by a wall. */
function ease(heights: Float32Array, grid: GroundGrid, city: City, firm: (k: number) => boolean): Eased {
  const { x0, y0, cell, nx, ny, shore } = grid, bare = { x0, y0, cell, nx, ny, heights }, land = (p: Pt) => heightAt(bare, ...p)
  const mean = (ring: Ring, rise: (p: Pt) => number) => { let sum = 0, n = 0; for (const { k, d } of nodes(ring, 0, grid)) if (d === 0) { sum += heights[k]! - rise([x0 + (k % nx) * cell, y0 + Math.floor(k / nx) * cell]); n++ } const c = centroid(ring); return n ? sum / n : land(c) - rise(c) }
  const done: { ring: Ring; level: (p: Pt) => number }[] = []
  /** Moves a place up or down until people can walk to it from those beside it. */
  const suit = (ring: Ring, level: (p: Pt) => number): number => {
    const mine = walk(ring, cell * 2), near = done.map(o => { let best = { d: Infinity, z: 0, own: 0 }; for (const q of walk(o.ring, cell * 2)) for (const p of mine) { const d = dist(p, q); if (d < best.d) best = { d, z: o.level(q), own: level(p) } } return best }).filter(o => o.d < 90).sort((a, b) => a.d - b.d)
    let lo = -Infinity, hi = Infinity
    for (const { d, z, own } of near) { const by = Math.max(0, d - 8) * EASY * 0.9, l = Math.max(lo, z - own - by), h = Math.min(hi, z - own + by); if (l <= h) { lo = l; hi = h } }
    return Math.max(lo, Math.min(hi, 0))
  }
  const planeOf = (ring: Ring) => { const c = centroid(ring), g = leanOf(ring, land), rise = (p: Pt) => (g ? (p[0] - c[0]) * g[0] + (p[1] - c[1]) * g[1] : 0), mid = mean(ring, rise); return (p: Pt) => mid + rise(p) }
  const planes: { ring: Ring; level: (p: Pt) => number }[] = city.squares.map(ring => ({ ring, level: () => 0 }))
  const lots = (city.given?.stands ?? []).map(ring => { const front = lerp(ring[1]!, ring[2]!, 0.5), on = planes.find(s => pointInRing(front, s.ring)); return { ring, front, on } })
  const lay = (ring: Ring, level: (p: Pt) => number, keep: (p: Pt) => boolean): boolean => {
    // Far enough for the tallest step there can be.
    const edge = walk(ring, cell * 2), tall = Math.max(...edge.map(p => Math.abs(land(p) - level(p))))
    if (tall < STEP) return false
    const reach = Math.min(FAR, tall / EASY + 60)
    for (const { k, d } of nodes(ring, reach, grid)) {
      if (shore[k]! < 1 || firm(k)) continue
      const p: Pt = [x0 + (k % nx) * cell, y0 + Math.floor(k / nx) * cell]
      if (d > 0 && keep(p)) continue
      const near = d > 0 ? edge.reduce((m, q) => (dist(q, p) < dist(m, p) ? q : m), edge[0]!) : p, z = level(near), hill = city.citadel && lineDistance(p, city.citadel, true) < 70, by = STEP + (hill ? STEEP : EASY) * Math.max(0, d - cell) + (hill ? 0 : (STEEP - EASY) * Math.max(0, d - AWAY))
      // On a tall hill the land may still be far below there, and the rest of the step runs out.
      heights[k]! += (Math.max(0, Math.min(z + by, Math.max(z - by, heights[k]!))) - heights[k]!) * smooth((shore[k]! - 1) / 16) * (1 - smooth((d - reach * 0.4) / (reach * 0.6)))
    }
    return true
  }
  const castle = (p: Pt) => !!city.citadel && pointInRing(p, city.citadel), taken = (own: Ring) => (p: Pt) => castle(p) || city.squares.some(s => s !== own && pointInRing(p, s)) || lots.some(l => l.ring !== own && pointInRing(p, l.ring))
  const out: Eased = { squares: planes.map(() => undefined), lots: [] }
  // A paved terrace of a drawn map ends at its cliff.
  if (city.given?.drawn) return out
  // A narrow square along the edge of a level lot lies on its level: leaning beside it, it would end in a wall.
  const along = (s: { ring: Ring }) => lots.findIndex(l => l.on !== s && s.ring.every(p => lineDistance(p, l.ring, true) < ALONG))
  const put = (s: { ring: Ring; level: (p: Pt) => number }, own: (p: Pt) => number) => { s.level = own; done.push(s); if (lay(s.ring, own, taken(s.ring))) out.squares[planes.indexOf(s)] = own }
  const lean = (s: { ring: Ring; level: (p: Pt) => number }) => { const own = planeOf(s.ring), by = suit(s.ring, own); put(s, p => own(p) + by) }
  const large = [...planes].sort((a, b) => Math.abs(signedArea(b.ring)) - Math.abs(signedArea(a.ring)))
  for (const s of large) if (along(s) < 0) lean(s)
  for (const { ring, front, on } of lots) { const own = !on || out.squares[planes.indexOf(on)], there = on ? on.level(front) : land(front), z = there + (on ? 0 : suit(ring, () => there)); done.push({ ring, level: () => z }); out.lots.push(lay(ring, () => z, taken(ring)) && own ? z : undefined) }
  for (const s of large) { const l = along(s), z = out.lots[l]; if (l >= 0) { if (z === undefined) lean(s); else put(s, () => z) } }
  return out
}
/** From this height on a height of the plan is a mountain, which may carry snow. */
const MOUNTAIN = 130
/** Height of the highest mountain on an own map, as far as the scene shows it; 0 without any. */
export function peakOf({ given, extent: e }: City): number {
  if (!given) return 0
  const { x0, y0, cell, nx, ny, heights } = given.land, i0 = Math.max(0, Math.ceil((e.minX - x0) / cell)), i1 = Math.min(nx - 1, Math.floor((e.maxX - x0) / cell)), j0 = Math.max(0, Math.ceil((e.minY - y0) / cell)), j1 = Math.min(ny - 1, Math.floor((e.maxY - y0) / cell))
  let top = 0
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) top = Math.max(top, heights[j * nx + i]!)
  return top < MOUNTAIN ? 0 : Math.round(top)
}

/** Heights that squares and level lots got on a slope; undefined where the streets decide as ever. */
interface Eased { squares: (((p: Pt) => number) | undefined)[]; lots: (number | undefined)[] }
/** Points along an outline. */
const walk = (ring: Ring, step: number): Pt[] => ring.flatMap((a, i) => { const b = ring[(i + 1) % ring.length]!, n = Math.max(1, Math.ceil(dist(a, b) / step)); return Array.from({ length: n }, (_, k) => lerp(a, b, k / n)) })

/** Lays the streets, and cuts terraces for the buildings beside them. Neighbours share the step between two terraces; banks keep their shape. */
function terrace(heights: Float32Array, grid: GroundGrid, city: City, firm: (k: number) => boolean, eased: Eased): void {
  const { x0, y0, cell, nx, ny, shore } = grid, sum = new Float32Array(heights.length), all = new Float32Array(heights.length), most = new Float32Array(heights.length), fixed = new Uint8Array(heights.length), own = new Uint8Array(heights.length)
  const cellOf = ([x, y]: Pt) => Math.max(0, Math.min(ny - 1, Math.round((y - y0) / cell))) * nx + Math.max(0, Math.min(nx - 1, Math.round((x - x0) / cell))), near = (p: Pt) => heights[cellOf(p)]!
  const mean = (ring: Ring) => { let level = near(centroid(ring)), n = 1; ring.forEach((p, i) => { level += near(p) + near(lerp(p, ring[(i + 1) % ring.length]!, 0.5)); n += 2 }); return level / n }
  const top = city.citadel ? mean(city.citadel) : undefined, bare = { x0, y0, cell, nx, ny, heights }
  const streets = gradeStreets(city, p => shore[cellOf(p)]!, p => heightAt(bare, ...p), p => firm(cellOf(p)), [...(city.citadel ? [{ ring: city.citadel, z: top! }] : []), ...city.squares.map((ring, i) => ({ ring, ...(eased.squares[i] ? { z: eased.squares[i] } : {}) }))], city.circuits.flatMap(c => c.gates.map(g => g.pos)), (city.given?.stands ?? []).flatMap((ring, i) => (eased.lots[i] === undefined ? [] : [{ ring, z: eased.lots[i] }])))
  // Walls cross the cells of the grid, so the level part has to reach the corners beyond them.
  const flat = cell * 0.62, leans = city.citadel ? streets.leans.slice(1) : streets.leans
  for (const { ring, hold, skirt, house, first, level = mean(ring) } of padsOf(city, cell, streets, leans, top, eased)) {
    const pull = first ? 60 : 1, brink = first ? cell * 1.42 : flat, reach = brink + skirt, b = bounds([ring])
    const i1 = Math.min(nx - 1, Math.floor((b.maxX + reach - x0) / cell)), j1 = Math.min(ny - 1, Math.floor((b.maxY + reach - y0) / cell))
    for (let j = Math.max(0, Math.ceil((b.minY - reach - y0) / cell)); j <= j1; j++) for (let i = Math.max(0, Math.ceil((b.minX - reach - x0) / cell)); i <= i1; i++) {
      const p: Pt = [x0 + i * cell, y0 + j * cell], k = j * nx + i, w = pointInRing(p, ring) ? hold : hold * (1 - smooth((lineDistance(p, ring, true) - brink) / skirt))
      if (w <= 0.001) continue
      // High powers of the weights let the owner of the ground win over its neighbours.
      sum[k]! += pull * w ** 4 * (typeof level === 'number' ? level : level(p)); all[k]! += pull * w ** 4; most[k] = Math.max(most[k]!, w)
      if (!house && w > 0.8) fixed[k] = 1
      if (first && w > 0.99) own[k] = 1
    }
  }
  const dry = (k: number) => smooth((shore[k]! - 1) / 5)
  for (let k = 0; k < heights.length; k++) if (all[k]! > 0) heights[k]! += (sum[k]! / all[k]! - heights[k]!) * most[k]! * dry(k)
  // A street is level from side to side, so all corners of the cells below it have its height.
  const brim = cell * 0.75
  for (let k = 0; k < heights.length; k++) {
    if (shore[k]! < 1 || own[k]) continue
    const s = streets.at([x0 + (k % nx) * cell, y0 + Math.floor(k / nx) * cell], brim + cell * 0.5)
    if (!s) continue
    const w = 1 - smooth((s.off - brim) / (cell * 0.5))
    heights[k]! += (s.z - heights[k]!) * w * dry(k)
    if (w > 0.5) { most[k] = 1; fixed[k] = 1 } else most[k] = Math.max(most[k]!, w)
  }
  if (!city.given?.drawn) stretch(heights, grid, most, fixed)
  // The bed beside it must not draw dry land below the water.
  for (let k = 0; k < heights.length; k++) if (shore[k]! >= 1 && heights[k]! < 0) heights[k] = 0
}

/** Lets the streets run evenly from one terrace to the next; without this the old slope would stand between them in humps. */
function stretch(heights: Float32Array, { nx, ny, cell, shore }: GroundGrid, held: Float32Array, fixed: Uint8Array): void {
  let edge: number[] = []
  const reach = new Uint8Array(held.length), free: number[] = []
  held.forEach((w, k) => { if (w > 0) { reach[k] = 1; edge.push(k) } })
  for (let step = Math.ceil(9 / cell); step > 0; step--) {
    const next: number[] = []
    for (const k of edge) for (const q of [k - 1, k + 1, k - nx, k + nx]) if (q >= 0 && q < reach.length && !reach[q]) { reach[q] = 1; next.push(q) }
    edge = next
  }
  reach.forEach((on, k) => { const i = k % nx; if (on && !fixed[k] && shore[k]! > 4 && i > 0 && i < nx - 1 && k >= nx && k < (ny - 1) * nx) free.push(k) })
  // The bed must not pull the bank down.
  const dry = shore.map(d => smooth((d - 4) / 12))
  for (let pass = 0; pass < 30; pass++) for (const k of free) heights[k]! += ((heights[k - 1]! + heights[k + 1]! + heights[k - nx]! + heights[k + nx]!) / 4 - heights[k]!) * (1 - held[k]! ** 3) * dry[k]!
  // Rounds the edges of the terraces, or a corner of a house would stand on a spike.
  for (let pass = 0; pass < 2; pass++) for (const k of free) heights[k]! += ((heights[k - 1]! + heights[k + 1]! + heights[k - nx]! + heights[k + nx]!) / 4 - heights[k]!) * 0.4 * dry[k]!
}

/** Strength of the relief and height of the castle hill in the default options. An own map has heights of its own, so there they change nothing. */
const USUAL = 0.45, MOUND = 8
/** How high the hills of a plan stand for a strength of the relief: 1 = as they were drawn. */
export const planHills = (relief: number): number => (relief <= USUAL ? relief / USUAL : 1 + relief - USUAL)
export function heightAt({ x0, y0, cell, nx, ny, heights: h }: Land, x: number, y: number): number {
  const u = Math.max(0, Math.min(nx - 1.001, (x - x0) / cell)), v = Math.max(0, Math.min(ny - 1.001, (y - y0) / cell)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * nx + i
  return (h[k]! * (1 - a) + h[k + 1]! * a) * (1 - b) + (h[k + nx]! * (1 - a) + h[k + nx + 1]! * a) * b
}

/** Vertices of the grid in and around an outline, with the distance to it: 0 inside. */
function* nodes(ring: Ring, reach: number, { x0, y0, cell, nx, ny }: GroundGrid): Generator<{ k: number; d: number }> {
  const b = bounds([ring])
  for (let j = Math.max(0, Math.ceil((b.minY - reach - y0) / cell)); j <= Math.min(ny - 1, (b.maxY + reach - y0) / cell); j++) for (let i = Math.max(0, Math.ceil((b.minX - reach - x0) / cell)); i <= Math.min(nx - 1, (b.maxX + reach - x0) / cell); i++) {
    const p: Pt = [x0 + i * cell, y0 + j * cell], d = pointInRing(p, ring) ? 0 : lineDistance(p, ring, true)
    if (d <= reach) yield { k: j * nx + i, d }
  }
}
/** Makes the land run evenly from one side of the outline to the other, past what is held. */
function even(heights: Float32Array, grid: GroundGrid, ring: Ring, held: (k: number) => boolean): void {
  const { nx, ny, cell, shore } = grid, free = [...nodes(ring, cell * 0.6, grid)].map(n => n.k).filter(k => { const i = k % nx; return shore[k]! >= 1 && i > 0 && i < nx - 1 && k >= nx && k < (ny - 1) * nx && !held(k) }), was = free.map(k => heights[k]!)
  // Water is no neighbour, or it would pull the bank down.
  for (let pass = 0; pass < 500; pass++) {
    let most = 0
    for (const k of free) {
      let sum = 0, n = 0
      for (const q of [k - 1, k + 1, k - nx, k + nx]) if (shore[q]! >= 1) { sum += heights[q]!; n++ }
      if (!n) continue
      const step = (sum / n - heights[k]!) * 1.5
      heights[k]! += step
      most = Math.max(most, Math.abs(step))
    }
    if (most < 0.002) break
  }
  free.forEach((k, i) => { heights[k] = Math.max(0, was[i]! + (heights[k]! - was[i]!) * smooth((shore[k]! - 1) / 6)) })
}
/** Still water: its outline, the height of its surface and the cells of the ground grid it covers, each by its first vertex. */
export interface Pool { ring: Ring; z: number; cells: number[] }
/** Digs the ponds and holds the land around them, so that no water stands above its bank. */
function dig(heights: Float32Array, grid: GroundGrid, rings: readonly Ring[]): Pool[] {
  const { x0, y0, cell, nx, ny, shore } = grid, wide = cell * 1.42, bank = Math.max(3, cell * 0.6), at = (k: number): Pt => [x0 + (k % nx) * cell, y0 + Math.floor(k / nx) * cell]
  const bare = heights.slice()
  return rings.map(ring => {
    const around = ring.map((p, i) => heightAt({ x0, y0, cell, nx, ny, heights: bare }, ...lerp(p, ring[(i + 1) % ring.length]!, 0.5))), land = Math.max(0, (Math.min(...around) + around.reduce((s, z) => s + z, 0) / around.length) / 2), z = land - 0.5, wet: number[] = []
    for (const { k, d } of nodes(ring, wide + 12, grid)) {
      if (shore[k]! < 1 || (d > 0 && rings.some(r => r !== ring && pointInRing(at(k), r)))) continue
      if (!d) { heights[k] = z - Math.min(1.4, Math.max(0.15, lineDistance(at(k), ring, true) * 0.2)); wet.push(k) }
      else if (d < bank) heights[k] = z + (0.5 * d) / bank
      else heights[k] = Math.max(land - Math.max(0, d - wide) * 0.5, Math.min(land + (d - bank) * 0.8, heights[k]!))
    }
    // A pond smaller than the grid still gets its water.
    if (!wet.length) { const [x, y] = centroid(ring), k = Math.max(1, Math.min(ny - 2, Math.round((y - y0) / cell))) * nx + Math.max(1, Math.min(nx - 2, Math.round((x - x0) / cell))); heights[k] = z - 0.6; wet.push(k) }
    const cells = new Set(wet.flatMap(k => [k, k - 1, k - nx, k - nx - 1]).filter(k => k >= 0 && k % nx < nx - 1 && k < (ny - 1) * nx))
    return { ring, z, cells: [...cells] }
  })
}
/** Applies one patch to the bare land. */
function mend(heights: Float32Array, grid: GroundGrid, { ring, how, by = 0, to }: LandPatch): void {
  const { cell, shore } = grid
  if (how === 'smooth') { even(heights, grid, ring, () => false); return }
  const inside = [...nodes(ring, cell * 0.6, grid)].map(n => heights[n.k]!).sort((a, b) => a - b)
  if (!inside.length) return
  const level = to ?? inside[inside.length >> 1]!, most = how === 'level' ? Math.max(level - inside[0]!, inside.at(-1)! - level) : by, skirt = Math.max(6, Math.min(80, most * 2))
  for (const { k, d } of nodes(ring, cell * 0.6 + skirt, grid)) {
    if (shore[k]! < 1) continue
    const w = (1 - smooth((d - cell * 0.6) / skirt)) * smooth((shore[k]! - 1) / 6), z = heights[k]!
    heights[k] = Math.max(0, how === 'level' ? z + (level - z) * w : z + (how === 'raise' ? by : -by) * w)
  }
}

export interface Landform {
  heights: Float32Array
  /** Height above which nothing but grass, rock and snow is found; Infinity without mountains. */
  treeline: number
  pools: Pool[]
}

/** Heights of the dry land; water keeps what `bed` gives it. */
export function raiseLand(city: City, grid: GroundGrid, { land, environment }: Pick<StyleOptions, 'land' | 'environment'>, bed: (shore: number) => number): Landform {
  const { x0, y0, cell, nx, ny, shore } = grid, heights = new Float32Array(nx * ny), H = land.shape === 'plain' ? 0 : land.height, relief = environment.relief
  // Hills follow from the map, or moving one house would shift them all.
  const real = city, patches = city.patches ?? []
  if (city.houses.some(h => h.was)) city = { ...city, houses: city.houses.map(h => h.was ?? h) }
  const seed = Math.round(city.houses[0]!.centre[0] * 1000), radius = townRadius(city), water = H ? waterDistance(grid) : shore
  const side = land.side === 'auto' ? (H ? bestSide(city, grid, water, radius) : SIDES.n!) : SIDES[land.side]!
  const form = shapeOf(city, land.shape, H, side, radius, seed), bank = land.shape === 'foothill' || land.shape === 'valley' ? Math.max(80, Math.min(260, H * 1.5)) : Math.max(80, H * 4.5), mound = city.given ? Math.max(0, land.castle - MOUND) : land.castle, castle = city.citadel && mound ? castleHill(city.citadel, mound, land.steep, bareAround(city, city.citadel)) : null
  // Heights of an own map; the usual strength of the relief leaves them as they are.
  const own = city.given?.land, much = planHills(relief)
  const castleBank = Math.max(25, land.castle * 1.6), mountains = land.shape === 'foothill' || land.shape === 'valley'
  let top = 0
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, d = shore[k]!, x = x0 + i * cell, y = y0 + j * cell
    if (d < 1) { heights[k] = bed(d); continue }
    let z = 0
    if (own) z += much * Math.max(0, heightAt(own, x, y))
    else if (relief) z += relief * smooth((d - 1) / (FADE - 1)) * Math.max(0, noise2(x / 420, y / 420, seed) * 22 + noise2(x / 170, y / 170, seed + 1) * 6 - 6)
    if (H) z += form(x, y) * smooth((water[k]! - 1) / bank)
    if (castle) z += castle([x, y]) * smooth((d - 1) / castleBank)
    heights[k] = z
    top = Math.max(top, z)
  }
  const was = patches.length ? heights.slice() : heights
  for (const p of patches) mend(heights, grid, p)
  // Where the user changed the land, the streets follow it.
  const firm = heights.map((z, k) => z - was[k]!)
  const held = (k: number) => Math.abs(firm[k]!) > 0.05
  if (top > 0 || patches.length) terrace(heights, grid, real, held, top > 0 ? ease(heights, grid, real, held) : { squares: [], lots: [] })
  // Terraces make steps of their own; the ground below the houses stays as it is.
  for (const { ring, how } of patches) if (how === 'smooth') {
    const b = bounds([ring]), pads = real.houses.filter(h => { const c = bounds([h.ring]); return !h.gone && c.minX < b.maxX + cell && c.maxX > b.minX - cell && c.minY < b.maxY + cell && c.maxY > b.minY - cell })
    even(heights, grid, ring, k => { const p: Pt = [x0 + (k % nx) * cell, y0 + Math.floor(k / nx) * cell]; return pads.some(h => pointInRing(p, h.ring) || lineDistance(p, h.ring, true) < cell * 0.62) })
  }
  return { heights, treeline: mountains && H > 60 ? H * 0.62 : Infinity, pools: city.given?.ponds ? dig(heights, grid, city.given.ponds) : [] }
}
