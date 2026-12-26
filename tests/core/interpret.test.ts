import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { City } from '../../src/core/city.ts'
import { dist, lerp, lineDistance, pointInRing } from '../../src/core/geom.ts'
import { interpret } from '../../src/core/interpret.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { city, FILES, NAMES } from '../cities.ts'

const roles = (c: City, role: string) => c.houses.filter(h => h.role === role).map(h => h.id)

/** Expected values were read off the 2D maps drawn by MFCG itself. */
describe('roles on known maps', () => {
  it.each([
    ['lowfair', 424, 135, [0]],
    ['haunted_field', 214, 0, [164]],
    ['freechurch', 391, 3, [36, 103, 231, 302]],
    ['grimchurch_wood', 441, 0, [15, 75, 137, 239, 367]],
  ])('%s', (name, castle, cathedral, churches) => {
    const c = city(name)
    expect(roles(c, 'castle')).toEqual([castle])
    expect(roles(c, 'cathedral')).toEqual([cathedral])
    expect(roles(c, 'church')).toEqual(churches)
  })
  it('finds no landmarks in villages', () => {
    for (const n of ['blackgrove', 'middlefield']) expect(city(n).houses.every(h => h.role === 'house')).toBe(true)
  })
  it('separates the citadel from the city wall', () => {
    expect(city('lowfair').circuits.map(c => c.role).sort()).toEqual(['citadel', 'city'])
    expect(city('daggerfire').circuits.map(c => c.role)).toEqual(['city'])
    expect(city('daggerfire').citadel).toBeNull()
  })
})

describe('fortifications', () => {
  it('puts a gate wherever a road passes the wall, facing outwards', () => {
    const c = city('lowfair'), gates = c.circuits.flatMap(w => w.gates)
    expect(gates).toHaveLength(4)
    for (const g of gates.filter(g => dist(g.pos, [-220, -98]) > 5)) {
      const wall = c.walls.find(w => c.citadel !== w.ring)!.ring
      expect(pointInRing([g.pos[0] + g.dir[0] * 8, g.pos[1] + g.dir[1] * 8], wall)).toBe(false)
    }
  })
  it('turns a gate away from a wall it would run along', () => {
    // The road reaches this citadel corner almost parallel to the wall.
    const g = city('ashhill').circuits.flatMap(w => w.gates).find(g => dist(g.pos, [-745, 377]) < 5)!
    for (const j of g.jambs) expect(Math.abs((j[0] - g.pos[0]) * g.dir[0] + (j[1] - g.pos[1]) * g.dir[1])).toBeLessThan(dist(j, g.pos) * 0.75)
  })
  it('leaves the harbour open and the river free', () => {
    const c = city('ashhill'), spans = c.circuits.flatMap(w => w.spans)
    for (const [a, b] of spans) {
      const middle = lerp(a, b, 0.5)
      expect(Math.min(...c.water.map(w => lineDistance(middle, w, true)))).toBeGreaterThan(5)
      for (let t = 0; t <= 1; t += 0.05) for (const r of c.rivers) expect(lineDistance(lerp(a, b, t), r.pts)).toBeGreaterThan(r.width / 2)
    }
  })
  it('builds a wall shared with the citadel once', () => {
    for (const n of NAMES) {
      const spans = city(n).circuits.flatMap(w => w.spans.map(([a, b]) => lerp(a, b, 0.5)))
      spans.forEach((p, i) => spans.slice(i + 1).forEach(q => expect(dist(p, q)).toBeGreaterThan(1)))
    }
  })
})

describe('water crossings', () => {
  it.each([['lowfair', 2], ['grimchurch_wood', 3], ['ashhill', 2]])('%s has %i road bridges', (name, n) => {
    const c = city(name), bridges = c.bridges.filter(b => b.kind === 'road')
    expect(bridges).toHaveLength(n)
    for (const b of bridges) {
      expect(b.width).toBeGreaterThanOrEqual(c.roadWidth)
      for (const end of [b.path[0]!, b.path.at(-1)!]) expect(Math.min(...c.rivers.map(r => lineDistance(end, r.pts) - r.width / 2))).toBeGreaterThan(2)
    }
  })
  it('runs rivers and country roads to the edge of the slab', () => {
    for (const n of NAMES) {
      const c = city(n), e = c.extent, inside = (p: readonly number[]) => p[0]! > e.minX && p[0]! < e.maxX && p[1]! > e.minY && p[1]! < e.maxY
      for (const r of c.rivers) for (const p of [r.pts[0]!, r.pts.at(-1)!]) if (inside(p)) expect(Math.min(...c.water.map(w => lineDistance(p, w, true)))).toBeLessThan(5)
      const raw = parseCityText(readFileSync(FILES.find(f => f.endsWith(`/${n}.json`))!, 'utf8'), n)
      c.roads.forEach((r, i) => expect(r.pts[0]).toEqual(raw.roads[i]!.pts[0]))
      for (const r of c.roads) if (inside(r.pts.at(-1)!)) expect(c.walls.some(w => w.ring.some(q => dist(q, r.pts.at(-1)!) < 1.5))).toBe(true)
    }
  })
  it('tells piers from footbridges', () => {
    const c = city('ashhill')
    expect(c.piers).toHaveLength(25)
    expect(c.bridges.filter(b => b.kind === 'foot')).toHaveLength(2)
  })
})

describe('buildings', () => {
  it('knows districts and distance to the centre', () => {
    const c = city('lowfair')
    expect(c.districts[c.houses[453]!.district]!.name).toBe('The Docks')
    expect(c.houses.some(h => h.district === -1)).toBe(true)
    expect(c.houses.every(h => h.centrality >= 0 && h.centrality <= 1)).toBe(true)
  })
  it('keeps every building on the slab', () => {
    for (const n of NAMES) {
      const { extent: e, houses } = city(n)
      expect(houses.every(h => h.ring.every(([x, y]) => x > e.minX && x < e.maxX && y > e.minY && y < e.maxY))).toBe(true)
    }
  })
  it('works without squares, walls, rivers and districts', () => {
    const c = city('lowfair')
    const bare = interpret({ ...c, squares: [], walls: [], rivers: [], districts: [], water: [], planks: [], roads: [] })
    expect(bare.circuits).toEqual([])
    expect(bare.houses.some(h => h.role === 'cathedral')).toBe(false)
  })
})
