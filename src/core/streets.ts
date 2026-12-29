import type { City, Line } from './city.ts'
import { bounds, dist, pointInRing, segmentDistance, SegmentIndex, type Pt, type Ring } from './geom.ts'

/** Part of the map covered by a mask, metres. */
export interface MaskBox { x0: number; y0: number; w: number; h: number }

/**
 * Distance fields of everything that can be paved. Rows run from south to north.
 * `zones`: r = distance to the middle of a main road, 255 at the middle, 16 per metre;
 *          g = streets and b = squares, signed distance to the edge, 128 at the edge, 16 per metre, larger inside.
 *          a = how much is left of a country road: 255 along its way, 0 where it runs out at a lone place.
 * `around`: r = distance to the nearest wall of a building, 0..8 m; g = 255 in town, 0 in the country;
 *           b = the same without a sharp border, for pavement that ends stone by stone; a = side streets, signed distance to the edge like in `zones`.
 */
export interface StreetMask { nx: number; ny: number; zones: Uint8Array; around: Uint8Array;
  /**
   * Which squares lie here, null without any: r = the one whose edge is the nearest and g = the one under or beside it, counted from 1, 0 for none;
   * b = signed distance to that edge, 128 at the edge, 16 per metre, larger inside. A square lies on those before it.
   */
  grounds: Uint8Array | null
  /** Which way the ground belongs to, null without any, on a grid twice as coarse: rg = the main road and ba = the street that lies here or is the nearest, counted from 1 in the order main roads, streets; the low byte first, 0 for none. */
  owners: { nx: number; ny: number; ids: Uint8Array } | null }

/** The parts of a city that shape its streets. */
export type StreetSource = Pick<City, 'roads' | 'buildings' | 'circuits' | 'walls' | 'greens' | 'squares'> & { extent?: City['extent']; /** Ditches, where nothing is paved. */ moats?: readonly { pts: readonly Pt[]; width: number }[]; /** Side streets, where the map has them; without them gaps between houses are streets. */ lanes?: readonly Line[]; /** Streets laid by the user where the map does not name any. */ own?: readonly Line[] }

export const PER_METRE = 16
/** Gaps up to twice this wide between buildings count as streets. */
const CLOSE = 5.5
/** Half-width of the narrowest alley people use. */
const SQUEEZE = 0.9
/** Pavement along a house that faces open land. */
const APRON = 1.4
/** A road that ends in the fields is worn away over this length, a lane over the other. */
const FADE = 17, TAPER = 9
/** Pavement of the town thins out over about twice this far. */
const THIN = 7
/** Paved gaps up to twice this wide between squares belong to them. */
const POCKET = 5
/** Squares with a gap up to this wide between them lie side by side. */
const TOUCH = 1.5
/** Pavement beside a way belongs to it up to this far from its edge. */
const VERGE = 10
/** Squares after this many share one number and look. */
export const MOST_SQUARES = 255

/** Ends of lines that lead to no other way, square, house or border of the map. */
export function freeEnds({ roads, lanes = [], squares, buildings, extent }: Pick<StreetSource, 'roads' | 'lanes' | 'squares' | 'buildings' | 'extent'>, of: 'roads' | 'lanes'): { at: Pt; width: number }[] {
  const all = [...roads, ...lanes], index = new SegmentIndex(24), mine = of === 'roads' ? roads : lanes, shift = of === 'roads' ? 0 : roads.length, widest = Math.max(0, ...all.map(l => l.width)) / 2 + 1.5
  all.forEach((l, k) => { for (let i = 1; i < l.pts.length; i++) index.add(l.pts[i - 1]!, l.pts[i]!, k) })
  const boxes = buildings.map(r => ({ r, b: bounds([r]) })), near = (r: Ring, p: Pt, by: number) => pointInRing(p, r) || r.some((a, i) => segmentDistance(p, a, r[(i + 1) % r.length]!) < by)
  return mine.flatMap((l, k) => l.pts.length < 2 ? [] : [l.pts[0]!, l.pts.at(-1)!].filter(p => {
    if (extent && Math.min(p[0] - extent.minX, extent.maxX - p[0], p[1] - extent.minY, extent.maxY - p[1]) < 12) return false
    if (index.near(p, widest).some(id => { const s = index.segments[id]!; return s.owner !== k + shift && segmentDistance(p, s.a, s.b) < all[s.owner]!.width / 2 + 1.5 })) return false
    if (squares.some(s => near(s, p, 3))) return false
    return of === 'roads' || !boxes.some(({ r, b }) => p[0] > b.minX - 5 && p[0] < b.maxX + 5 && p[1] > b.minY - 5 && p[1] < b.maxY + 5 && near(r, p, 5))
  }).map(at => ({ at, width: l.width })))
}

export function streetMask(city: StreetSource, { x0, y0, w, h }: MaskBox, most: number): StreetMask {
  const cell = Math.max(1, Math.max(w, h) / most), nx = Math.max(2, Math.round(w / cell)), ny = Math.max(2, Math.round(h / cell)), n = nx * ny, sx = w / nx, sy = h / ny
  const fill = (rings: readonly Ring[]) => { const a = new Uint8Array(n); for (const r of rings) scan(a, r); return a }
  /** Marks the cells whose middle lies in the ring. */
  function scan(a: Uint8Array, r: Ring): void {
    let lo = Infinity, hi = -Infinity
    for (const p of r) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]) }
    for (let j = Math.max(0, Math.ceil((lo - y0) / sy - 0.5)); j <= Math.min(ny - 1, Math.floor((hi - y0) / sy - 0.5)); j++) {
      const y = y0 + (j + 0.5) * sy, xs: number[] = []
      r.forEach((p, i) => { const q = r[(i + 1) % r.length]!; if (p[1] > y !== q[1] > y) xs.push(p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1])) })
      xs.sort((p, q) => p - q)
      for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil((xs[k]! - x0) / sx - 0.5)); i <= Math.min(nx - 1, Math.floor((xs[k + 1]! - x0) / sx - 0.5)); i++) a[j * nx + i] = 1
    }
  }
  /** Distance to a line or to the edge of a strip along it, kept where it is smaller than what is there. */
  const stroke = (out: Float32Array, pts: readonly Pt[], reach: number, half = 0) => {
    for (let s = 0; s + 1 < pts.length; s++) {
      const a = pts[s]!, b = pts[s + 1]!, pieces = Math.max(1, Math.ceil(dist(a, b) / 40))
      for (let k = 0; k < pieces; k++) {
        const at = (t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], p = at(k / pieces), q = at((k + 1) / pieces)
        const i0 = Math.max(0, Math.floor((Math.min(p[0], q[0]) - reach - x0) / sx)), i1 = Math.min(nx - 1, Math.ceil((Math.max(p[0], q[0]) + reach - x0) / sx))
        const j0 = Math.max(0, Math.floor((Math.min(p[1], q[1]) - reach - y0) / sy)), j1 = Math.min(ny - 1, Math.ceil((Math.max(p[1], q[1]) + reach - y0) / sy))
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const d = segmentDistance([x0 + (i + 0.5) * sx, y0 + (j + 0.5) * sy], p, q) - half, c = j * nx + i
          if (d < out[c]!) out[c] = d
        }
      }
    }
  }
  const far = () => new Float32Array(n).fill(1e3), field = (is: (i: number) => boolean) => distances(is, nx, ny, (sx + sy) / 2)

  const road = far()
  for (const r of city.roads) stroke(road, r.pts, 16)
  const houses = fill(city.buildings), wall = far()
  for (const c of city.circuits) for (const s of c.spans) stroke(wall, s, 6)
  const toHouse = field(i => houses[i] === 1), solid = (i: number) => houses[i] === 1 || wall[i]! < 2, toSolid = field(solid)

  // Where people get to from the roads and from the edge of the map.
  const reached = new Uint8Array(n), queue = new Int32Array(n)
  let tail = 0
  const visit = (i: number) => { if (!reached[i] && toSolid[i]! > SQUEEZE) { reached[i] = 1; queue[tail++] = i } }
  for (let i = 0; i < n; i++) { const x = i % nx, y = (i - x) / nx; if (road[i]! < 2 || !x || !y || x === nx - 1 || y === ny - 1) visit(i) }
  for (let head = 0; head < tail; head++) {
    const i = queue[head]!, x = i % nx
    if (x) visit(i - 1)
    if (x < nx - 1) visit(i + 1)
    if (i >= nx) visit(i - nx)
    if (i < n - nx) visit(i + nx)
  }
  const toReach = field(i => reached[i] === 1)

  const open = field(i => toSolid[i]! > CLOSE), greens = fill(city.greens), square = new Float32Array(n).fill(-1e3)
  /** Every cell within `reach` of a point or box, with its middle. */
  const cells = (b: { minX: number; minY: number; maxX: number; maxY: number }, reach: number, each: (i: number, p: Pt) => void) => {
    const i0 = Math.max(0, Math.floor((b.minX - reach - x0) / sx)), i1 = Math.min(nx - 1, Math.ceil((b.maxX + reach - x0) / sx)), j0 = Math.max(0, Math.floor((b.minY - reach - y0) / sy)), j1 = Math.min(ny - 1, Math.ceil((b.maxY + reach - y0) / sy))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) each(j * nx + i, [x0 + (i + 0.5) * sx, y0 + (j + 0.5) * sy])
  }
  // Squares that touch are one: no edge runs between them.
  const grounds = city.squares.length ? new Uint8Array(n * 4) : null, size = city.squares.length ? n : 0
  // Of the squares seen so far: the top one here with the one under it, the nearest of those that lie higher and of those that lie lower.
  const top = new Uint8Array(size), under = new Uint8Array(size), high = new Uint8Array(size), low = new Uint8Array(size), topAt = new Float32Array(size), highAt = new Float32Array(size).fill(-1e3), lowAt = new Float32Array(size).fill(-1e3)
  city.squares.forEach((s, k) => cells(bounds([s]), 9, (i, p) => {
    const away = s.reduce((m, a, q) => Math.min(m, segmentDistance(p, a, s[(q + 1) % s.length]!)), Infinity), inside = pointInRing(p, s), d = inside ? away : -away, id = Math.min(k + 1, MOST_SQUARES)
    square[i] = Math.max(square[i]!, d)
    if (!inside) { if (d > highAt[i]!) { highAt[i] = d; high[i] = id } return }
    if (highAt[i]! > lowAt[i]!) { lowAt[i] = highAt[i]!; low[i] = high[i]! }
    under[i] = top[i]!; top[i] = id; topAt[i] = d; high[i] = 0; highAt[i] = -1e3
  }))
  if (grounds) for (let i = 0; i < n; i++) {
    const t = top[i]!, over = high[i]! > 0 && (!t || -highAt[i]! < topAt[i]! + (under[i] ? 0 : TOUCH)), a = over ? high[i]! : t, b = over ? t : under[i]! || (lowAt[i]! > -topAt[i]! - TOUCH ? low[i]! : 0), d = over ? highAt[i]! : topAt[i]!
    grounds[i * 4] = a; grounds[i * 4 + 1] = b; grounds[i * 4 + 2] = Math.max(0, Math.min(255, Math.round(128 + (a ? d : -8) * PER_METRE))); grounds[i * 4 + 3] = 255
  }
  const lane = far(), known = city.lanes
  for (const l of known ?? city.own ?? []) stroke(lane, l.pts, l.width / 2 + 9, l.width / 2)
  const spot = ([x, y]: Pt) => ({ minX: x, minY: y, maxX: x, maxY: y }), left = new Float32Array(n).fill(1)
  if (known) for (const { at, width } of freeEnds(city, 'lanes')) cells(spot(at), TAPER, (i, p) => { lane[i]! += Math.max(0, 1 - dist(p, at) / TAPER) * (width / 2 + 0.4) })
  for (const { at } of freeEnds(city, 'roads')) cells(spot(at), FADE, (i, p) => { left[i] = Math.min(left[i]!, Math.max(0, dist(p, at) - 1.5) / (FADE - 1.5)) })
  const walled = fill(city.walls.map(k => k.ring))
  const street = new Float32Array(n), town = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    // Along main roads and squares the pavement reaches the houses even where they stand back.
    if (known) {
      street[i] = Math.max(-8, Math.min(8, Math.max(-lane[i]!, Math.min(APRON - toHouse[i]!, 6 - lane[i]!), Math.min(9 - Math.min(road[i]!, Math.max(0, -square[i]!) + 3), 9 - toHouse[i]!))))
      town[i] = walled[i] || toHouse[i]! < 14 ? 1 : 0
      continue
    }
    const beside = Math.min(12 - Math.min(road[i]!, Math.max(0, -square[i]!) + 3), 9 - toHouse[i]!)
    const across = Math.max(open[i]! - CLOSE, APRON - toHouse[i]!, beside)
    street[i] = greens[i] && lane[i]! > 0 ? -8 : Math.max(-8, Math.min(8, Math.max(-lane[i]!, Math.min(across, SQUEEZE + 0.8 - toReach[i]!))))
    town[i] = walled[i] || toHouse[i]! < 14 ? 1 : 0
  }
  // Pavement ends at the bank of a ditch.
  if (city.moats?.length) { const bank = far(); for (const m of city.moats) stroke(bank, m.pts, m.width / 2 + 7, m.width / 2); for (let i = 0; i < n; i++) if (bank[i]! < 7) { street[i] = Math.min(street[i]!, Math.max(-8, bank[i]!)); road[i] = Math.max(road[i]!, 4.6 - bank[i]!) } }
  // Junctions and corners at towers are wider than a street, but stay paved when streets enclose them.
  const seen = new Uint8Array(n), limit = 900 / (sx * sy), gap = (i: number) => !seen[i] && street[i]! <= 0 && toSolid[i]! > 0 && !greens[i] && square[i]! <= 0
  if (!known) for (let s = 0; s < n; s++) {
    if (!town[s] || !reached[s] || !gap(s)) continue
    let end = 0, inside = true
    const take = (i: number) => { if (!town[i]) inside = false; else if (gap(i)) { seen[i] = 1; queue[end++] = i } }
    take(s)
    for (let head = 0; head < end; head++) {
      const i = queue[head]!, x = i % nx
      if (!x || x === nx - 1 || i < nx || i >= n - nx) { inside = false; continue }
      take(i - 1); take(i + 1); take(i - nx); take(i + nx)
    }
    if (inside && end < limit) for (let k = 0; k < end; k++) street[queue[k]!] = 2
  }
  blur(street, nx, ny, 1)
  if (city.squares.length) {
    // Narrow paved leftovers between squares join them.
    const out = field(i => square[i]! <= -POCKET)
    for (let i = 0; i < n; i++) if (square[i]! > -POCKET && square[i]! < 1 && !houses[i] && !greens[i] && (street[i]! > -0.5 || road[i]! < 4)) square[i] = Math.max(square[i]!, out[i]! - POCKET - 0.7)
  }
  // Before a gate the street goes on for a while, over the bridge if there is one.
  const thin = town.slice()
  for (const c of city.circuits) for (const g of c.gates) cells(spot(g.pos), 30, (i, p) => { if (dist(p, g.pos) < 30) thin[i] = 1 })
  const step = Math.max(1, Math.round(THIN / ((sx + sy) / 2)))
  blur(thin, nx, ny, step); blur(thin, nx, ny, step)
  blur(town, nx, ny, 5)

  const zones = new Uint8Array(n * 4), around = new Uint8Array(n * 4), byte = (v: number) => Math.max(0, Math.min(255, Math.round(v)))
  for (let i = 0; i < n; i++) {
    zones[i * 4] = byte(255 - road[i]! * PER_METRE)
    zones[i * 4 + 1] = byte(128 + street[i]! * PER_METRE)
    zones[i * 4 + 2] = byte(128 + square[i]! * PER_METRE)
    zones[i * 4 + 3] = byte(left[i]! * 255)
    around[i * 4] = byte(toHouse[i]! * 32)
    around[i * 4 + 1] = byte(town[i]! * 255)
    around[i * 4 + 2] = byte(thin[i]! * 255)
    around[i * 4 + 3] = byte(128 - lane[i]! * PER_METRE)
  }
  return { nx, ny, zones, around, grounds, owners: ownersOf(city.roads, known ?? city.own ?? [], { x0, y0, w, h }, nx >> 1, ny >> 1) }
}

function ownersOf(roads: readonly Line[], lanes: readonly Line[], { x0, y0, w, h }: MaskBox, nx: number, ny: number): StreetMask['owners'] {
  if (!roads.length && !lanes.length) return null
  const ids = new Uint8Array(nx * ny * 4), sx = w / nx, sy = h / ny, away = new Float32Array(nx * ny)
  const mark = (lines: readonly Line[], from: number, channel: 0 | 2) => {
    away.fill(VERGE)
    lines.forEach(({ pts, width }, k) => {
      const id = from + k + 1, half = width / 2, reach = half + VERGE
      for (let s = 1; s < pts.length; s++) {
        const a = pts[s - 1]!, b = pts[s]!, i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - reach - x0) / sx)), i1 = Math.min(nx - 1, Math.ceil((Math.max(a[0], b[0]) + reach - x0) / sx)), j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - reach - y0) / sy)), j1 = Math.min(ny - 1, Math.ceil((Math.max(a[1], b[1]) + reach - y0) / sy))
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const c = j * nx + i, d = segmentDistance([x0 + (i + 0.5) * sx, y0 + (j + 0.5) * sy], a, b) - half
          // Where ways cross, the later one lies on top.
          if (d > 0 && d >= away[c]!) continue
          away[c] = Math.max(0, d); ids[c * 4 + channel] = id & 255; ids[c * 4 + channel + 1] = id >> 8
        }
      }
    })
  }
  mark(roads, 0, 0)
  mark(lanes, roads.length, 2)
  return { nx, ny, ids }
}

/** Distances are exact up to this many cells and "far" beyond; nothing asks for more. */
const REACH = 24

/** Distance from every cell to the nearest marked one, half a cell short so that it is 0 at the border between them. */
function distances(marked: (i: number) => boolean, nx: number, ny: number, cell: number): Float32Array {
  const n = nx * ny, d = new Float32Array(n), f = new Float64Array(nx), v = new Int32Array(nx), z = new Float64Array(nx + 1)
  // Straight north and south first, then the lower envelope of parabolas along every row.
  for (let i = 0; i < n; i++) d[i] = marked(i) ? 0 : i < nx ? 1e4 : d[i - nx]! + 1
  for (let i = n - nx - 1; i >= 0; i--) if (d[i + nx]! + 1 < d[i]!) d[i] = d[i + nx]! + 1
  for (let row = 0; row < n; row += nx) {
    let k = -1
    for (let q = 0; q < nx; q++) {
      const g = d[row + q]!
      if (g > REACH) continue
      f[q] = g * g
      let s = -Infinity
      while (k >= 0) { const p = v[k]!; s = (f[q]! + q * q - f[p]! - p * p) / (2 * (q - p)); if (s > z[k]!) break; k--; s = -Infinity }
      v[++k] = q; z[k] = s; z[k + 1] = Infinity
    }
    if (k < 0) { d.fill(1e4, row, row + nx); continue }
    for (let q = 0, i = 0; q < nx; q++) { while (z[i + 1]! < q) i++; const p = v[i]!; d[row + q] = Math.max(0, Math.sqrt((q - p) * (q - p) + f[p]!) - 0.5) * cell }
  }
  return d
}

/** Box blur, both ways. */
function blur(a: Float32Array, nx: number, ny: number, r: number): void {
  const t = new Float32Array(Math.max(nx, ny))
  const line = (from: number, step: number, n: number) => {
    for (let q = 0; q < n; q++) t[q] = a[from + q * step]!
    let sum = 0
    for (let q = -r; q <= r; q++) sum += t[Math.max(0, Math.min(n - 1, q))]!
    for (let q = 0; q < n; q++) { a[from + q * step] = sum / (2 * r + 1); sum += t[Math.min(n - 1, q + r + 1)]! - t[Math.max(0, q - r)]! }
  }
  for (let y = 0; y < ny; y++) line(y * nx, 1, nx)
  for (let x = 0; x < nx; x++) line(x, nx, ny)
}
