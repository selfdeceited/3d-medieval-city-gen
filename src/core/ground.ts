import type { City } from './city.ts'
import { bounds, centroid, lineDistance, pointInRing, SegmentIndex, type Pt, type Ring } from './geom.ts'
import { noise2 } from './random.ts'

/** Height of the water surface. Dry land never goes below 0. */
export const WATER_LEVEL = -1.2
/** Height of the sea and river bed. */
export const BED_LEVEL = -3.4
/** The bank falls from land to bed over this distance, wide enough to stay smooth on the grid. */
const BANK = 10
/** Hills fade out towards water over this distance. */
const FADE = 130

/** Regular grid with the distance to water. Depends on the map only, so it is reused for every restyle. */
export interface GroundGrid {
  x0: number; y0: number; cell: number
  /** Number of vertices per side. */
  nx: number; ny: number
  /** Cells covered by the town, as [first column, first row, last column, last row] of vertices. */
  town: [number, number, number, number]
  /** Distance to the waterline: positive on land, negative in water, clamped to ±FADE. */
  shore: Float32Array
}

export function prepareGround(city: City): GroundGrid {
  const { minX, minY, maxX, maxY } = city.extent
  const w = maxX - minX, h = maxY - minY
  const cell = Math.min(8, Math.max(3, Math.max(w, h) / 450))
  const nx = Math.ceil(w / cell) + 1, ny = Math.ceil(h / cell) + 1
  const shore = new Float32Array(nx * ny).fill(FADE), t = city.town
  const town: GroundGrid['town'] = [
    Math.max(0, Math.floor((t.minX - minX) / cell)), Math.max(0, Math.floor((t.minY - minY) / cell)),
    Math.min(nx - 1, Math.ceil((t.maxX - minX) / cell)), Math.min(ny - 1, Math.ceil((t.maxY - minY) / cell)),
  ]
  const lakes = new SegmentIndex(48), rivers = city.rivers.map(r => {
    const index = new SegmentIndex(48)
    for (let i = 0; i + 1 < r.pts.length; i++) index.add(r.pts[i]!, r.pts[i + 1]!, 0)
    return { index, half: r.width / 2 }
  })
  city.water.forEach((r, k) => r.forEach((p, i) => lakes.add(p, r[(i + 1) % r.length]!, k)))
  if (city.water.length || city.rivers.length)
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const p: Pt = [minX + i * cell, minY + j * cell]
      let d = FADE
      if (city.water.length) {
        const e = Math.min(FADE, lakes.distance(p, FADE))
        d = city.water.some(r => pointInRing(p, r)) ? -e : e
      }
      for (const r of rivers) {
        const e = r.index.distance(p, FADE + r.half) - r.half
        // Union of water bodies: the smaller signed distance wins.
        d = Math.min(d, Math.max(-FADE, Math.min(FADE, e)))
      }
      shore[j * nx + i] = d
    }
  return { x0: minX, y0: minY, cell, nx, ny, town, shore }
}

/** Terrain surface. `height` matches the rendered grid triangles exactly, so objects never float. */
export class Ground {
  readonly grid: GroundGrid
  readonly heights: Float32Array

  constructor(city: City, grid: GroundGrid, relief: number) {
    this.grid = grid
    const { x0, y0, cell, nx, ny, shore } = grid
    this.heights = new Float32Array(nx * ny)
    const mound = city.citadel ? citadelMound(city.citadel) : () => 0
    const seed = Math.round(city.houses[0]!.centre[0] * 1000)
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, d = shore[k]!, x = x0 + i * cell, y = y0 + j * cell
      if (d < 1) {
        this.heights[k] = Math.max(BED_LEVEL, (BED_LEVEL * (1 - d)) / BANK)
        continue
      }
      const t = Math.min(1, (d - 1) / (FADE - 1)), fade = t * t * (3 - 2 * t)
      const hills = noise2(x / 420, y / 420, seed) * 22 + noise2(x / 170, y / 170, seed + 1) * 6 - 6
      this.heights[k] = relief * fade * (Math.max(0, hills) + mound([x, y]))
    }
  }

  height(x: number, y: number): number {
    const { x0, y0, cell, nx, ny } = this.grid
    const fx = Math.max(0, Math.min(nx - 1.001, (x - x0) / cell)), fy = Math.max(0, Math.min(ny - 1.001, (y - y0) / cell))
    const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = j * nx + i, h = this.heights
    const a = h[k]!, b = h[k + 1]!, c = h[k + nx]!, d = h[k + nx + 1]!
    // Cells are split along the a-d diagonal; the terrain mesh must use the same split.
    return u >= v ? a + (b - a) * u + (d - b) * v : a + (d - c) * u + (c - a) * v
  }

  /** Signed distance to the waterline, negative in water, clamped to ±130 m. */
  shore(x: number, y: number): number {
    const { x0, y0, cell, nx, ny, shore } = this.grid
    const i = Math.max(0, Math.min(nx - 1, Math.round((x - x0) / cell))), j = Math.max(0, Math.min(ny - 1, Math.round((y - y0) / cell)))
    return shore[j * nx + i]!
  }

  /** Lowest and highest ground along a ring, sampled every few metres. */
  range(ring: Ring): { min: number; max: number } {
    let min = Infinity, max = -Infinity
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length]!, n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4))
      for (let s = 0; s < n; s++) {
        const z = this.height(a[0] + ((b[0] - a[0]) * s) / n, a[1] + ((b[1] - a[1]) * s) / n)
        min = Math.min(min, z)
        max = Math.max(max, z)
      }
    })
    return { min, max }
  }

  contains(x: number, y: number): boolean {
    const { x0, y0, cell, nx, ny } = this.grid
    return x >= x0 && y >= y0 && x <= x0 + (nx - 1) * cell && y <= y0 + (ny - 1) * cell
  }
}

function citadelMound(ring: Ring): (p: Pt) => number {
  const c = centroid(ring), b = bounds([ring]), r = Math.max(b.maxX - b.minX, b.maxY - b.minY)
  return p => {
    if (pointInRing(p, ring)) return 18
    if (Math.hypot(p[0] - c[0], p[1] - c[1]) > r * 2.2) return 0
    const t = Math.min(1, lineDistance(p, ring, true) / (r * 0.95))
    return 18 * (1 - t * t * (3 - 2 * t))
  }
}
