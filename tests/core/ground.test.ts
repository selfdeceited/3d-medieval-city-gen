import { describe, expect, it } from 'vitest'
import { centroid, lerp, pointInRing } from '../../src/core/geom.ts'
import { Ground, prepareGround, WATER_LEVEL } from '../../src/core/ground.ts'
import { townRadius } from '../../src/core/land.ts'
import { defaultOptions, LAND_HEIGHT, type StyleOptions } from '../../src/core/options.ts'
import { cleanOptions } from '../../src/core/project.ts'
import { city, landOf } from '../cities.ts'

describe('ground', () => {
  const c = city('lowfair'), grid = prepareGround(c), flat = new Ground(c, grid, landOf(0)), hilly = new Ground(c, grid, landOf(1))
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

describe.each(['lowfair', 'haunted_field', 'blackgrove'])('landforms of %s', name => {
  const c = city(name), grid = prepareGround(c), radius = townRadius(c), make = (land: Partial<StyleOptions['land']>) => new Ground(c, grid, landOf(0, land))
  const peak = (g: Ground) => g.heights.reduce((m, z) => Math.max(m, z), 0)

  it.each(['hill', 'mesa', 'slope', 'foothill', 'valley'] as const)('%s reaches its height, leaves water alone and gives buildings level ground', shape => {
    const g = make({ shape, height: LAND_HEIGHT[shape] })
    expect(peak(g)).toBeGreaterThan(LAND_HEIGHT[shape] * 0.6)
    expect(peak(g)).toBeLessThan(LAND_HEIGHT[shape] * 1.2)
    g.heights.forEach((z, i) => { if (grid.shore[i]! < 0) expect(z).toBeLessThan(0); if (grid.shore[i]! >= 1) expect(z).toBeGreaterThanOrEqual(-1e-3) })
    const drops = c.houses.map(h => { const r = g.range(h.ring); return r.max - r.min }).sort((a, b) => a - b)
    // An even street matters more than a low plinth: the floor follows the door, the plinth covers the rest.
    expect(drops[Math.floor(drops.length * 0.95)]!).toBeLessThan(7)
  })

  it('puts the mountain outside the town on the chosen side', () => {
    const g = make({ shape: 'foothill', height: 190, side: 'n' }), [x, y] = c.centre
    let best = [0, 0], top = -1
    g.heights.forEach((z, k) => { if (z > top) { top = z; best = [grid.x0 + (k % grid.nx) * grid.cell, grid.y0 + Math.floor(k / grid.nx) * grid.cell] } })
    expect(best[1]! - y).toBeGreaterThan(radius)
    expect(Math.abs(best[0]! - x)).toBeLessThan((best[1]! - y) * 2.5)
    expect(g.height(x, y)).toBeLessThan(40)
  })

  it('stands the citadel on a level top as high as asked, on any land', () => {
    if (!c.citadel) return
    const middle = centroid(c.citadel)
    for (const shape of ['plain', 'foothill'] as const) {
      const without = make({ shape, height: 150, castle: 0 }), g = make({ shape, height: 150, castle: 50 })
      expect(g.height(...middle) - without.height(...middle)).toBeGreaterThan(38)
      const inner = c.citadel.map(p => g.height(...lerp(p, middle, 0.3)))
      expect(Math.max(...inner) - Math.min(...inner)).toBeLessThan(3)
    }
  })
})

it('opens projects made before landforms with their old castle hill', () => {
  const { land: _, ...old } = landOf(1)
  expect(cleanOptions(old).land).toEqual({ ...defaultOptions().land, castle: 18 })
  expect(cleanOptions({ ...old, land: { shape: 'moon', height: 9999, side: 'up' } }).land).toEqual({ ...defaultOptions().land, height: 500 })
})
