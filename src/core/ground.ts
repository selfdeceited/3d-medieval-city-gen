import type { City } from './city.ts'
import { Cuts, reachesOf } from './cuts.ts'
import { bounds, inWater, SegmentIndex, type Pt, type Ring } from './geom.ts'
import { FADE, raiseLand, type Pool } from './land.ts'
import type { StyleOptions } from './options.ts'

/** Height of the water surface. Dry land never goes below 0. */
export const WATER_LEVEL = -1.2
/** Height of the sea and river bed. */
export const BED_LEVEL = -3.4
/** The bank falls from land to bed over this distance, wide enough to stay smooth on the grid. */
const BANK = 10
/** A bank of stone hides that slope, so beside a canal it lies under the paving. */
const STEEP = 2.4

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
    return { index, half: r.width / 2 + (r.canal ? STEEP : 0), box: bounds([r.pts]) }
  })
  city.water.forEach((r, k) => r.forEach((p, i) => lakes.add(p, r[(i + 1) % r.length]!, k)))
  if (city.water.length)
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const p: Pt = [minX + i * cell, minY + j * cell], e = Math.min(FADE, lakes.distance(p, FADE))
      shore[j * nx + i] = inWater(p, city.water) ? -e : e
    }
  // A town may have dozens of canals, so each one looks only at the ground beside it.
  for (const { index, half, box } of rivers) {
    const wide = FADE + half + cell, i1 = Math.min(nx - 1, Math.ceil((box.maxX + wide - minX) / cell)), j1 = Math.min(ny - 1, Math.ceil((box.maxY + wide - minY) / cell))
    for (let j = Math.max(0, Math.floor((box.minY - wide - minY) / cell)); j <= j1; j++) for (let i = Math.max(0, Math.floor((box.minX - wide - minX) / cell)); i <= i1; i++) {
      const e = index.distance([minX + i * cell, minY + j * cell], FADE + half) - half, k = j * nx + i
      // Union of water bodies: the smaller signed distance wins.
      shore[k] = Math.min(shore[k]!, Math.max(-FADE, Math.min(FADE, e)))
    }
  }
  return { x0: minX, y0: minY, cell, nx, ny, town, shore }
}

/** Terrain surface. `height` matches the rendered grid triangles exactly, so objects never float. */
/** What a house has to know of the land it stands on; the deck of a bridge will do. */
export type Footing = Pick<Ground, 'height' | 'range'>

export class Ground {
  readonly grid: GroundGrid
  readonly heights: Float32Array

  readonly treeline: number
  readonly pools: Pool[]
  /** Ditches and quarries; null without any. */
  readonly cuts: Cuts | null

  constructor(city: City, grid: GroundGrid, options: Pick<StyleOptions, 'land' | 'environment'>) {
    this.grid = grid
    const { heights, treeline, pools } = raiseLand(city, grid, options, d => Math.max(BED_LEVEL, (BED_LEVEL * (1 - d)) / BANK))
    this.heights = heights
    this.treeline = treeline
    this.pools = pools
    const moats = city.given?.moats ?? [], quarries = city.given?.quarries ?? [], bare = (x: number, y: number) => this.bare(x, y)
    this.cuts = moats.length || quarries.length ? new Cuts(grid, reachesOf(moats, bare), quarries, bare) : null
  }

  /** Steepness: metres of rise per metre. */
  slope(x: number, y: number): number {
    const s = this.grid.cell
    return Math.hypot(this.height(x + s, y) - this.height(x - s, y), this.height(x, y + s) - this.height(x, y - s)) / (2 * s)
  }

  height(x: number, y: number): number {
    if (!this.cuts) return this.bare(x, y)
    const { x0, y0, cell, nx, ny } = this.grid, k = Math.floor(Math.max(0, Math.min(ny - 1.001, (y - y0) / cell))) * nx + Math.floor(Math.max(0, Math.min(nx - 1.001, (x - x0) / cell))), z = this.bare(x, y)
    return this.cuts.marks[k] ? this.cuts.floor(k, x, y, z) : z
  }

  /** The land before anybody dug ditches in it. */
  bare(x: number, y: number): number {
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
