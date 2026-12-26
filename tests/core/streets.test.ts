import { describe, expect, it } from 'vitest'
import type { City } from '../../src/core/city.ts'
import { centroid, type Ring } from '../../src/core/geom.ts'
import { streetMask, PER_METRE } from '../../src/core/streets.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { cleanOptions } from '../../src/core/project.ts'
import { layerMetres, LAYERS, pavementTiles } from '../../src/build/environment/pavement.ts'
import { cities } from '../environment/cities.ts'

const box = (x0: number, y0: number, x1: number, y1: number): Ring => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
const BOX = { x0: -100, y0: -100, w: 200, h: 200 }
const base = { ...cities[0]!.city, roads: [], squares: [], greens: [], walls: [], circuits: [], buildings: [] } as City
/** Signed distance inside the edge of a zone, metres. */
const at = (city: City, x: number, y: number, channel = 1) => {
  const m = streetMask(city, BOX, 400), i = Math.floor(((y + 100) / 200) * m.ny) * m.nx + Math.floor(((x + 100) / 200) * m.nx)
  return (m.zones[i * 4 + channel]! - 128) / PER_METRE
}

describe('street network', () => {
  // Two rows of houses with a lane between them, and a block with a closed yard.
  const lane = { ...base, buildings: [box(-60, 3, 0, 15), box(-60, -15, 0, -3)] } as City
  const closed = { ...base, buildings: [box(20, 20, 50, 26), box(20, 34, 50, 40), box(20, 20, 26, 40), box(44, 20, 50, 40)] } as City

  it('paves a lane between houses, not the open land', () => {
    expect(at(lane, -30, 0)).toBeGreaterThan(1)
    expect(at(lane, -30, 60)).toBeLessThan(-3)
  })

  it('leaves a yard without a way in unpaved', () => {
    expect(at(closed, 35, 30)).toBeLessThan(0)
    const opened = { ...closed, buildings: [...closed.buildings.slice(0, 2), closed.buildings[2]!] } as City
    expect(at(opened, 35, 30)).toBeGreaterThan(0)
  })

  it('keeps greens green and measures squares and roads from their edge and middle', () => {
    expect(at({ ...lane, greens: [box(-60, -3, 0, 3)] } as City, -30, 0)).toBeLessThan(0)
    const city = { ...base, squares: [box(-10, -10, 10, 10)], roads: [{ pts: [[-100, 50], [100, 50]], width: 8 }] } as unknown as City
    expect(at(city, 6.5, 0.5, 2)).toBeCloseTo(3.5, 0)
    expect(at(city, 13.5, 0.5, 2)).toBeCloseTo(-3.5, 0)
    expect((255 - 128) / PER_METRE - at(city, 0, 54.5, 0)).toBeCloseTo(4.5, 0)
  })

  it.each(cities.map(c => [c.name, c.city] as const))('covers the middle of the square in %s', (_, city) => {
    const t = city.town, m = streetMask(city, { x0: t.minX, y0: t.minY, w: t.maxX - t.minX, h: t.maxY - t.minY }, 512)
    for (const s of city.squares) {
      const [x, y] = centroid(s), i = Math.floor(((y - t.minY) / (t.maxY - t.minY)) * m.ny) * m.nx + Math.floor(((x - t.minX) / (t.maxX - t.minX)) * m.nx)
      expect(m.zones[i * 4 + 2]).toBeGreaterThan(128)
    }
    let paved = 0
    for (let i = 1; i < m.zones.length; i += 4) if (m.zones[i]! > 128) paved++
    expect(paved / (m.nx * m.ny)).toBeGreaterThan(0.002)
    expect(paved / (m.nx * m.ny)).toBeLessThan(0.6)
  })
})

it('draws seamless tiles that keep the chosen colour on average', () => {
  const n = 128, data = pavementTiles(n), step = (l: number, x0: number, x1: number) => {
    let sum = 0
    for (let y = 0; y < n; y++) sum += Math.abs(data[(l * n * n + y * n + x0) * 4 + 3]! - data[(l * n * n + y * n + x1) * 4 + 3]!)
    return sum / n
  }
  expect(layerMetres).toHaveLength(LAYERS.length)
  LAYERS.forEach((name, l) => {
    let tone = 0, inner = 0
    for (let i = 0; i < n * n; i++) tone += data[(l * n * n + i) * 4 + 2]!
    expect(tone / n / n, name).toBeGreaterThan(118)
    expect(tone / n / n, name).toBeLessThan(132)
    for (let x = 1; x < n; x++) inner = Math.max(inner, step(l, x - 1, x))
    expect(step(l, n - 1, 0), name).toBeLessThanOrEqual(inner * 1.2)
  })
})

it('keeps road settings of a project and drops bad ones', () => {
  const o = cleanOptions({ roads: { main: 'brick', street: 'lava', width: 9, mainColour: '#112233', wear: 'much' } }), d = defaultOptions().roads
  expect(o.roads).toEqual({ ...d, main: 'brick', width: 1.6, mainColour: '#112233' })
})
