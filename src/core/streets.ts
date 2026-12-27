import type { City, Line } from './city.ts'
import { dist, segmentDistance, type Pt, type Ring } from './geom.ts'

/** Part of the map covered by a mask, metres. */
export interface MaskBox { x0: number; y0: number; w: number; h: number }

/**
 * Distance fields of everything that can be paved. Rows run from south to north.
 * `zones`: r = distance to the middle of a main road, 255 at the middle, 16 per metre;
 *          g = streets and b = squares, signed distance to the edge, 128 at the edge, 16 per metre, larger inside.
 * `around`: r = distance to the nearest wall of a building, 0..8 m; g = 255 in town, 0 in the country.
 */
export interface StreetMask { nx: number; ny: number; zones: Uint8Array; around: Uint8Array }

/** The parts of a city that shape its streets. */
export type StreetSource = Pick<City, 'roads' | 'buildings' | 'circuits' | 'walls' | 'greens' | 'squares'> & { /** Ditches, where nothing is paved. */ moats?: readonly { pts: readonly Pt[]; width: number }[]; /** Side streets, where the map has them; without them gaps between houses are streets. */ lanes?: readonly Line[]; /** Streets laid by the user where the map does not name any. */ own?: readonly Line[] }

export const PER_METRE = 16
/** Gaps up to twice this wide between buildings count as streets. */
const CLOSE = 5.5
/** Half-width of the narrowest alley people use. */
const SQUEEZE = 0.9
/** Pavement along a house that faces open land. */
const APRON = 1.4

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

  const open = field(i => toSolid[i]! > CLOSE), greens = fill(city.greens), squares = fill(city.squares), rim = far()
  for (const s of city.squares) stroke(rim, [...s, s[0]!], 9)
  const lane = far(), known = city.lanes
  for (const l of known ?? city.own ?? []) stroke(lane, l.pts, l.width / 2 + 9, l.width / 2)
  const walled = fill(city.walls.map(k => k.ring))
  const street = new Float32Array(n), town = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    // Along main roads and squares the pavement reaches the houses even where they stand back.
    if (known) {
      street[i] = Math.max(-8, Math.min(8, Math.max(-lane[i]!, Math.min(APRON - toHouse[i]!, 6 - lane[i]!), Math.min(9 - Math.min(road[i]!, rim[i]! + 3), 9 - toHouse[i]!))))
      town[i] = walled[i] || toHouse[i]! < 14 ? 1 : 0
      continue
    }
    const beside = Math.min(12 - Math.min(road[i]!, rim[i]! + 3), 9 - toHouse[i]!)
    const across = Math.max(open[i]! - CLOSE, APRON - toHouse[i]!, beside)
    street[i] = greens[i] && lane[i]! > 0 ? -8 : Math.max(-8, Math.min(8, Math.max(-lane[i]!, Math.min(across, SQUEEZE + 0.8 - toReach[i]!))))
    town[i] = walled[i] || toHouse[i]! < 14 ? 1 : 0
  }
  // Pavement ends at the bank of a ditch.
  if (city.moats?.length) { const bank = far(); for (const m of city.moats) stroke(bank, m.pts, m.width / 2 + 7, m.width / 2); for (let i = 0; i < n; i++) if (bank[i]! < 7) { street[i] = Math.min(street[i]!, Math.max(-8, bank[i]!)); road[i] = Math.max(road[i]!, 4.6 - bank[i]!) } }
  // Junctions and corners at towers are wider than a street, but stay paved when streets enclose them.
  const seen = new Uint8Array(n), limit = 900 / (sx * sy), gap = (i: number) => !seen[i] && street[i]! <= 0 && toSolid[i]! > 0 && !greens[i] && !squares[i]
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
  blur(town, nx, ny, 5)

  const zones = new Uint8Array(n * 4), around = new Uint8Array(n * 2), byte = (v: number) => Math.max(0, Math.min(255, Math.round(v)))
  for (let i = 0; i < n; i++) {
    zones[i * 4] = byte(255 - road[i]! * PER_METRE)
    zones[i * 4 + 1] = byte(128 + street[i]! * PER_METRE)
    zones[i * 4 + 2] = byte(128 + (squares[i] ? rim[i]! : -rim[i]!) * PER_METRE)
    zones[i * 4 + 3] = 255
    around[i * 2] = byte(toHouse[i]! * 32)
    around[i * 2 + 1] = byte(town[i]! * 255)
  }
  return { nx, ny, zones, around }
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
