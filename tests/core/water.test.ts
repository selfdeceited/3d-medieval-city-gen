import { describe, expect, it } from 'vitest'
import type { Pt } from '../../src/core/geom.ts'
import { BED_LEVEL, prepareGround, WATER_LEVEL } from '../../src/core/ground.ts'
import { defaultOptions, LIMITS } from '../../src/core/options.ts'
import { cleanOptions } from '../../src/core/project.ts'
import { flowOf, waterLevel } from '../../src/core/water.ts'
import { city, NAMES } from '../cities.ts'

const grid = { x0: 0, y0: 0, cell: 5, nx: 41, ny: 21 }
const river = { pts: [[0, 50], [100, 50], [200, 50]] as Pt[], width: 30 }
const at = (f: Float32Array, x: number, y: number) => { const k = (y / 5) * grid.nx + x / 5; return [f[k * 2]!, f[k * 2 + 1]!] as const }

describe('current', () => {
  it('follows the river, slower at the banks, and is nothing on land', () => {
    const f = flowOf({ rivers: [river], water: [] }, grid)
    expect(at(f, 100, 50)[0]).toBeCloseTo(1, 1)
    expect(Math.abs(at(f, 100, 50)[1])).toBeLessThan(0.01)
    expect(at(f, 100, 65)[0]).toBeLessThan(0.5)
    expect(at(f, 100, 90)).toEqual([0, 0])
  })
  it('runs to the sea', () => {
    const sea: Pt[] = [[-50, 0], [10, 0], [10, 100], [-50, 100]]
    expect(at(flowOf({ rivers: [river], water: [sea] }, grid), 100, 50)[0]).toBeLessThan(-0.9)
  })
  it.each(NAMES)('is finite and never faster than 1 in %s', n => {
    const c = city(n), f = flowOf(c, prepareGround(c))
    let top = 0
    for (let i = 0; i < f.length; i += 2) top = Math.max(top, Math.hypot(f[i]!, f[i + 1]!))
    expect(top).toBeLessThanOrEqual(1.001)
    if (c.rivers.length) expect(top).toBeGreaterThan(0.6)
  })
})

describe('tide', () => {
  const w = defaultOptions().water
  it('turns twice a day by the sea only', () => {
    const day = Array.from({ length: 97 }, (_, i) => waterLevel({ ...w, tide: 0.6 }, i / 4, true)), turns = day.filter((z, i) => i > 0 && i < 96 && z > day[i - 1]! && z >= day[i + 1]!).length
    expect(turns).toBe(2)
    expect(Math.max(...day) - Math.min(...day)).toBeCloseTo(1.2, 1)
    expect(day[0]).toBeCloseTo(day[96]!, 6)
    expect(waterLevel({ ...w, tide: 0.6 }, 4, false)).toBe(WATER_LEVEL)
  })
  it('never floods the land and never leaves the bed dry', () => {
    for (const level of LIMITS['water.level']!) for (let h = 0; h < 24; h++) { const z = waterLevel({ ...w, level, tide: 1 }, h, true); expect(z).toBeLessThan(0); expect(z).toBeGreaterThan(BED_LEVEL + 0.5) }
  })
})

it('gives older projects calm defaults and refuses unknown weather', () => {
  expect(cleanOptions({ seed: 3 }).weather).toEqual(defaultOptions().weather)
  expect(cleanOptions({ weather: { kind: 'lava', power: 7, from: 'auto' } }).weather).toEqual({ ...defaultOptions().weather, power: 1 })
})
