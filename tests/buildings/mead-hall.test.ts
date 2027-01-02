import { describe, expect, it } from 'vitest'
import { drawHall } from '../../src/build/buildings/halls.ts'
import { buildBuildings } from '../../src/build/buildings/index.ts'
import { noEdits } from '../../src/core/edits.ts'
import { bounds, type Ring } from '../../src/core/geom.ts'
import { MeshSink } from '../../src/core/mesh.ts'
import { PRESETS, type StyleOptions } from '../../src/core/options.ts'
import { loadCity, triangles } from './helpers.ts'

const { city, ground } = loadCity('lowfair'), styleOf = (id: string): StyleOptions => structuredClone(PRESETS.find(p => p.id === id)!.options)
const c = city.centre, lot = (deep: number, wide: number): Ring => [[c[0] - deep / 2, c[1] - wide / 2], [c[0] + deep / 2, c[1] - wide / 2], [c[0] + deep / 2, c[1] + wide / 2], [c[0] - deep / 2, c[1] + wide / 2]]
const drawn = (ring: Ring, o: StyleOptions) => { const sink = new MeshSink(); drawHall({ ring, form: 'great', seed: 3 }, city, ground, o, sink); return sink.finish() }

describe('the great hall of a town of wood', () => {
  it.each([[46, 20], [24, 14], [14, 30], [80, 40]])('fits a plot of %i by %i metres', (deep, wide) => {
    for (const id of ['fjord', 'wooden']) for (const gables of ['dragon', 'horses', 'plain'] as const) {
      const o = styleOf(id); o.buildings.gables = gables
      const ring = lot(deep, wide), parts = drawn(ring, o), b = bounds([ring]), what = `${id} ${gables}`
      expect(parts.length, what).toBeGreaterThan(3)
      expect(triangles(parts), what).toBeLessThan(9000)
      for (const p of parts) for (let i = 0; i < p.positions.length; i += 3) {
        const [x, y, z] = [p.positions[i]!, p.positions[i + 1]!, p.positions[i + 2]!]
        if (!(Number.isFinite(x + y + z) && x > b.minX - 3.5 && x < b.maxX + 3.5 && y > b.minY - 3.5 && y < b.maxY + 3.5)) expect.fail(`${what}: ${x} ${y} ${z}`)
      }
    }
  })
  it('has a roof of straw where the houses have one, and stays a stone hall elsewhere', () => {
    const o = styleOf('fjord'); o.buildings.roofCover = 'thatch'
    const has = (o: StyleOptions, m: string) => drawn(lot(46, 20), o).some(p => p.material === m)
    expect(has(o, 'thatch')).toBe(true)
    expect(has(styleOf('wooden'), 'planks')).toBe(true)
    const stone = drawn(lot(46, 20), structuredClone(PRESETS[0]!.options))
    expect(stone.some(p => p.material === 'thatch')).toBe(false)
  })
})

describe('horse heads on gables', () => {
  it('add boards to the houses and nothing else', () => {
    const count = (gables: 'plain' | 'horses') => { const o = styleOf('wooden'), sink = new MeshSink(); o.buildings.gables = gables; buildBuildings(city, ground, o, sink, { edits: noEdits() }); const parts = sink.finish(); expect(parts.every(p => p.positions.every(Number.isFinite))).toBe(true); return triangles(parts) }
    expect(count('horses')).toBeGreaterThan(count('plain') + 2000)
  })
})
