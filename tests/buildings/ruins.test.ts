import { describe, expect, it } from 'vitest'
import { buildBuildings } from '../../src/build/buildings/index.ts'
import { buildWalls } from '../../src/build/environment/walls.ts'
import { changedHouses, noEdits, type Edits } from '../../src/core/edits.ts'
import { MeshSink } from '../../src/core/mesh.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { cleanEdits, cleanOptions } from '../../src/core/project.ts'
import { ruinsOf } from '../../src/core/ruins.ts'
import { loadCity, triangles } from './helpers.ts'

const { city, ground } = loadCity('lowfair'), of = (houses: number, walls = 0, kind: 'old' | 'burnt' = 'old') => ({ ...defaultOptions(), ruins: { houses, walls, kind } })
const edits = (e: Partial<Edits>): Edits => ({ ...noEdits(), ...e }), house = city.houses.find(h => h.role === 'house' && !h.gone)!, church = city.houses.find(h => h.role !== 'house')!

describe('ruins', () => {
  it('are none unless asked for, and grow without moving', () => {
    expect(ruinsOf(city, of(0), noEdits()).size).toBe(0)
    const some = ruinsOf(city, of(0.3), noEdits()), more = ruinsOf(city, of(0.6), noEdits())
    expect(some.size / city.houses.length).toBeCloseTo(0.3, 1)
    for (const id of some.keys()) expect(more.has(id)).toBe(true)
    expect([...some.keys()].filter(id => city.houses[id]!.role !== 'house')).toEqual([])
    expect(ruinsOf(city, of(1), noEdits()).size).toBe(city.houses.filter(h => !h.gone).length)
  })
  it('follow the district and the single house', () => {
    const d = house.district, here = ruinsOf(city, of(0), edits({ districts: { [d]: { ruins: 1, ruin: 'burnt' } } }))
    expect([...here.keys()].every(id => city.houses[id]!.district === d)).toBe(true)
    expect(here.get(house.id)).toBe('burnt')
    const one = (e: object, share: number) => ruinsOf(city, of(share), edits({ houses: { [house.id]: e } })).get(house.id)
    expect([one({ ruin: 'burnt' }, 0), one({ ruin: 'none' }, 1), one({ floors: 2 }, 1)]).toEqual(['burnt', undefined, undefined])
    expect(changedHouses(city, noEdits(), edits({ districts: { [d]: { ruins: 1 } } })).length).toBeGreaterThan(1)
  })
  it.each(['old', 'burnt'] as const)('have no roof, no smoke and sound numbers: %s', ruin => {
    const sink = new MeshSink(), facts = buildBuildings(city, ground, of(0), sink, { edits: edits({ houses: { [house.id]: { ruin }, [church.id]: { ruin } } }), only: id => id === house.id || id === church.id }), parts = sink.finish()
    expect(facts.get(house.id)).toMatchObject({ ruin, kind: 'house' }); expect(facts.get(church.id)).toMatchObject({ ruin, kind: church.role })
    expect(facts.get(house.id)!.smoke).toBeUndefined()
    expect(parts.some(p => ['tile', 'glass', 'slate', 'thatch'].includes(p.material))).toBe(false)
    for (const p of parts) expect(p.positions.every(Number.isFinite)).toBe(true)
  })
  it('do not weigh the scene down', () => {
    const count = (share: number) => { const s = new MeshSink(); buildBuildings(city, ground, of(share), s); return triangles(s.finish()) }
    expect(count(1)).toBeLessThan(count(0) * 3.3)
  })
  it('open the walls of the town', () => {
    const top = (walls: number) => { const s = new MeshSink(); buildWalls(city, ground, of(0, walls), s); return s.finish().flatMap(p => Array.from({ length: p.positions.length / 3 }, (_, i) => p.positions[i * 3 + 2]!)).reduce((a, z) => a + z, 0) }
    expect(top(1)).not.toBe(top(0)); expect(Number.isFinite(top(1))).toBe(true)
  })
  it('are read from files with care', () => {
    expect(cleanOptions({}).ruins).toEqual({ houses: 0, walls: 0, kind: 'old' })
    expect(cleanOptions({ ruins: { houses: 7, kind: 'x' } }).ruins).toEqual({ houses: 1, walls: 0, kind: 'old' })
    expect(cleanEdits({ houses: { 3: { ruin: 'none' }, 4: { ruin: 'x' } }, districts: { 1: { ruins: 0.5, ruin: 'burnt' } } })).toMatchObject({ houses: { 3: { ruin: 'none' } }, districts: { 1: { ruins: 0.5, ruin: 'burnt' } } })
  })
})
