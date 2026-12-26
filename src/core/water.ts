import type { City } from './city.ts'
import { dist, pointInRing, type Pt } from './geom.ts'
import { WATER_LEVEL, type GroundGrid } from './ground.ts'
import type { StyleOptions } from './options.ts'

/** Hours from one high tide to the next, and the hour of a high tide. A bit off the real 12.4, so that midnight has no jump. */
const PERIOD = 12, HIGH = 4
/** The sea never floods the land at 0 and never leaves its bed dry in the middle. */
const HIGHEST = -0.2, LOWEST = -2.5

export const clampLevel = (z: number): number => Math.max(LOWEST, Math.min(HIGHEST, z))
/** Height of the water at an hour of the day; only cities by the sea have tides. */
export function waterLevel({ level, tide }: StyleOptions['water'], hour: number, sea: boolean): number {
  return clampLevel(WATER_LEVEL + level + (sea ? tide * Math.cos(((hour - HIGH) / PERIOD) * Math.PI * 2) : 0))
}

/**
 * Current at every point of the ground grid, east and north, 1 in the middle of a river.
 * Rivers run towards the sea; without one they follow the order of the map.
 */
export function flowOf(city: Pick<City, 'rivers' | 'water'>, { x0, y0, cell, nx, ny }: Pick<GroundGrid, 'x0' | 'y0' | 'cell' | 'nx' | 'ny'>): Float32Array {
  const out = new Float32Array(nx * ny * 2), near = new Float32Array(nx * ny)
  const toSea = (p: Pt) => (city.water.some(r => pointInRing(p, r)) ? 0 : Math.min(Infinity, ...city.water.flatMap(r => r.map(q => dist(p, q)))))
  for (const { pts, width } of city.rivers) {
    if (pts.length < 2) continue
    const line = city.water.length && toSea(pts[0]!) < toSea(pts.at(-1)!) ? pts.slice().reverse() : pts, half = width / 2, reach = half + cell * 1.5
    for (let s = 0; s + 1 < line.length; s++) {
      const a = line[s]!, b = line[s + 1]!, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy)
      if (l < 1e-6) continue
      const i1 = Math.min(nx - 1, Math.floor((Math.max(a[0], b[0]) + reach - x0) / cell)), j1 = Math.min(ny - 1, Math.floor((Math.max(a[1], b[1]) + reach - y0) / cell))
      for (let j = Math.max(0, Math.ceil((Math.min(a[1], b[1]) - reach - y0) / cell)); j <= j1; j++) for (let i = Math.max(0, Math.ceil((Math.min(a[0], b[0]) - reach - x0) / cell)); i <= i1; i++) {
        const x = x0 + i * cell - a[0], y = y0 + j * cell - a[1], t = Math.max(0, Math.min(1, (x * dx + y * dy) / (l * l))), d = Math.hypot(x - dx * t, y - dy * t)
        if (d > reach) continue
        // Weighted by nearness, so bends and joints turn smoothly. Water at the banks is slower.
        const k = j * nx + i, w = (1 - d / reach) ** 3 + 1e-4, speed = 1 - 0.75 * Math.min(1, d / half) ** 2
        out[k * 2]! += (dx / l) * speed * w; out[k * 2 + 1]! += (dy / l) * speed * w; near[k]! += w
      }
    }
  }
  // Out at sea the current dies away.
  for (let k = 0; k < near.length; k++) if (near[k]! > 0) {
    const calm = city.water.length && city.water.some(r => pointInRing([x0 + (k % nx) * cell, y0 + Math.floor(k / nx) * cell], r)) ? 0.35 : 1
    out[k * 2]! *= calm / near[k]!; out[k * 2 + 1]! *= calm / near[k]!
  }
  return out
}
