import { describe, expect, it } from 'vitest'
import { Obstacles } from '../../src/build/environment/obstacles.ts'
import { paintGround } from '../../src/build/environment/paint.ts'
import { treeGeometry } from '../../src/build/environment/treeGeometry.ts'
import { plantTrees } from '../../src/build/environment/trees.ts'
import { bounds, dist, lineDistance, pointInRing, type Pt } from '../../src/core/geom.ts'
import { Ground } from '../../src/core/ground.ts'
import { landOf } from '../cities.ts'
import { cities, options } from './cities.ts'

describe.each(cities)('$name', ({ city, grid }) => {
  it.each([0.3, 1])('plants trees only on free land at density %s', density => {
    const o = options(o => { o.environment.trees = density }), ground = new Ground(city, grid, o)
    const all = plantTrees(city, ground, o, new Obstacles(city)).flatMap(b => Array.from({ length: b.data.length / 6 }, (_, i) => [...b.data.subarray(i * 6, i * 6 + 6)]))
    expect(all.length).toBeGreaterThan(50)
    expect(all.length).toBeLessThanOrEqual(9000)
    const houses = city.buildings.map(r => ({ r, b: bounds([r]) }))
    const bad = (p: Pt): string | null => {
      for (const { r, b } of houses) if (p[0] > b.minX - 1.4 && p[0] < b.maxX + 1.4 && p[1] > b.minY - 1.4 && p[1] < b.maxY + 1.4 && (pointInRing(p, r) || lineDistance(p, r, true) < 1.4)) return 'building'
      if (city.roads.some(r => lineDistance(p, r.pts) < r.width / 2 + 1)) return 'road'
      if (city.circuits.some(c => c.spans.some(s => lineDistance(p, s) < c.width / 2 + 1) || c.towers.some(t => dist(t, p) < city.towerRadius + 1) || c.gates.some(g => dist(g.pos, p) < 15))) return 'fortification'
      if (city.squares.some(s => pointInRing(p, s))) return 'square'
      if (city.planks.some(l => lineDistance(p, l.pts) < l.width / 2 + 1) || city.bridges.some(b => lineDistance(p, b.path) < b.width / 2 + 1)) return 'bridge or pier'
      if (city.water.some(w => pointInRing(p, w)) || city.rivers.some(r => lineDistance(p, r.pts) < r.width / 2 + 1)) return 'water'
      return null
    }
    for (const [x, y, z] of all as [number, number, number][]) {
      expect(bad([x, y]), `tree at ${x}, ${y}`).toBeNull()
      expect(Math.abs(z - ground.height(x, y))).toBeLessThan(0.1)
    }
  })

  it('plants nothing at density 0', () => {
    expect(plantTrees(city, new Ground(city, grid, landOf(0.45)), options(o => { o.environment.trees = 0 }), new Obstacles(city))).toEqual([])
  })

  it('paints without broken coordinates and restores the context', () => {
    let calls = 0, depth = 0
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (t, k: string) => k in t ? t[k] : k === 'canvas' || k === 'getTransform' ? undefined : (...a: unknown[]) => {
        calls++
        if (k === 'save') depth++
        if (k === 'restore') depth--
        for (const v of a) if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`${k}(${a.join()})`)
      },
      set: (t, k: string, v) => { if (/NaN|undefined/.test(String(v))) throw new Error(`${k} = ${v}`); t[k] = v; return true },
    })
    paintGround(ctx as unknown as OffscreenCanvasRenderingContext2D, city, options(), 0.5)
    expect(calls).toBeGreaterThan(500)
    expect(depth).toBe(0)
  })
})

it('uses the trees of the export', () => {
  const { city, grid } = cities.find(c => c.name === 'blackgrove')!, o = options(o => { o.environment.trees = 0.05 }), ground = new Ground(city, grid, landOf(0))
  const spots: Pt[] = []
  const free = new Obstacles(city)
  for (let x = -400; x < 400 && spots.length < 5; x += 90) for (let y = -300; y < 300 && spots.length < 5; y += 70) if (free.free([x, y], 6)) spots.push([x, y])
  const planted = plantTrees({ ...city, trees: spots }, ground, o, free).flatMap(b => Array.from({ length: b.data.length / 6 }, (_, i): Pt => [b.data[i * 6]!, b.data[i * 6 + 1]!]))
  for (const s of spots) expect(planted.some(p => dist(p, s) < 0.01)).toBe(true)
})

it.each(['broadleaf', 'conifer', 'bush'] as const)('models a %s within the budget', kind => {
  const { positions, indices, colours } = treeGeometry(kind), at = (i: number) => positions[i]!
  expect(indices.length / 3).toBeLessThanOrEqual(150)
  expect(new Set(colours).size).toBeGreaterThan(3)
  let volume = 0, wide = 0
  for (let i = 0; i < positions.length; i += 3) wide = Math.max(wide, Math.hypot(at(i), at(i + 1)))
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i]! * 3, indices[i + 1]! * 3, indices[i + 2]! * 3]
    volume += at(a) * (at(b + 1) * at(c + 2) - at(b + 2) * at(c + 1)) + at(a + 1) * (at(b + 2) * at(c) - at(b) * at(c + 2)) + at(a + 2) * (at(b) * at(c + 1) - at(b + 1) * at(c))
  }
  expect(volume).toBeGreaterThan(0)
  expect(wide).toBeGreaterThan(0.38)
  expect(wide).toBeLessThan(0.65)
})
