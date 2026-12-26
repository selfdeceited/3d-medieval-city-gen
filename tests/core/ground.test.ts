import { describe, expect, it } from 'vitest'
import { centroid, lerp, pointInRing } from '../../src/core/geom.ts'
import { Ground, prepareGround, WATER_LEVEL } from '../../src/core/ground.ts'
import { city } from '../cities.ts'

describe('ground', () => {
  const c = city('lowfair'), grid = prepareGround(c), flat = new Ground(c, grid, 0), hilly = new Ground(c, grid, 1)
  it('is level at relief 0', () => {
    expect(flat.heights.every((h, i) => (grid.shore[i]! >= 1 ? h === 0 : h <= 0))).toBe(true)
  })
  it('raises the citadel above its surroundings', () => {
    const [x, y] = centroid(c.citadel!)
    expect(hilly.height(x, y)).toBeGreaterThan(hilly.height(0, 0) + 8)
  })
  it('keeps water below the surface level at any relief', () => {
    for (const g of [flat, hilly]) {
      for (const r of c.rivers) for (let i = 0; i + 1 < r.pts.length; i++) {
        const [x, y] = lerp(r.pts[i]!, r.pts[i + 1]!, 0.5)
        if (g.contains(x, y)) expect(g.height(x, y)).toBeLessThan(WATER_LEVEL)
      }
    }
  })
  it('keeps slopes under buildings gentle enough for a plinth', () => {
    const drops = c.houses.map(h => { const r = hilly.range(h.ring); return r.max - r.min }).sort((a, b) => a - b)
    expect(drops[Math.floor(drops.length * 0.95)]!).toBeLessThan(5)
  })
  it('marks the sea as water', () => {
    const e = c.extent, p = [e.maxX - 5, 0] as const
    expect(c.water.some(w => pointInRing(p, w))).toBe(true)
    expect(flat.shore(...p)).toBeLessThan(0)
  })
})
