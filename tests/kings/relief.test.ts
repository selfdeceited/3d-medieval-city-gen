import { describe, expect, it } from 'vitest'
import { buildCity } from '../../src/build/index.ts'
import { strung } from '../../src/build/environment/garlands.ts'
import { keepFloors } from '../../src/build/environment/walls.ts'
import { ThingLayer, trunksOf, Ways } from '../../src/build/things/lay.ts'
import { noEdits } from '../../src/core/edits.ts'
import { dist, lineDistance, pointInRing } from '../../src/core/geom.ts'
import { prepareGround } from '../../src/core/ground.ts'
import { interpret } from '../../src/core/interpret.ts'
import { heightAt } from '../../src/core/land.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { noStreets, relaid } from '../../src/core/relay.ts'
import { streetMask } from '../../src/core/streets.ts'
import { mapOfKings } from '../../src/kings/map.ts'
import { drawing, item, path, plot, town } from './drawing.ts'

const open = (text: string) => interpret(parseCityText(writeMap(mapOfKings(text, 'Drawn')), 'Drawn')), o = defaultOptions()
const build = (city: ReturnType<typeof open>) => buildCity(city, prepareGround(city), o, noEdits())

describe('heights of a drawn map', () => {
  it('put a terrace well above the houses under it', () => {
    const { given } = mapOfKings(town(), 'x'), h = (x: number, y: number) => heightAt(given.land!, x, y)
    expect(h(0, 85) - h(-100, 12)).toBeGreaterThan(8)
    // The edge of a cliff is steep, the top is flat.
    expect(Math.abs(h(-20, 85) - h(20, 100))).toBeLessThan(0.5)
  })
  it('lead a road up a terrace without a wall across it', () => {
    const { given } = mapOfKings(drawing([item('hut_tiles_ab', 0, 5), item('hut_tiles_ab', 40, 5)], [plot('papl_stones', 20, -20, 60, 20, { height_changing_position_y: 3, has_cliffs: true }), path('pa_road', [[-40, 0], [55, 0]])]), 'x')
    let worst = 0
    for (let x = -190; x < 270; x += 3) worst = Math.max(worst, Math.abs(heightAt(given.land!, x + 3, 0) - heightAt(given.land!, x, 0)) / 3)
    expect(worst).toBeLessThan(0.6)
  })
})

describe('solid parts of a drawn castle', () => {
  const stage = plot('papl_wall', -8, -8, 8, 8, { points_objects: [{ filename: 'wo_tower.tscn' }, {}, {}, {}, {}] }), city = open(drawing([item('hut_tiles_ab', 0, 0), item('hut_tiles_ab', 40, 0), item('tent_g', 4, 5), item('tent_g', 20, 5)], [stage]))
  const solid = city.circuits.find(c => c.solid)!, { built, trees, facts } = build(city), [floor] = keepFloors(city, built.ground, o)
  it('are read from a closed wall', () => {
    expect(solid.role).toBe('citadel')
    expect(pointInRing([0, 0], solid.solid!)).toBe(true)
    expect(solid.towers).toHaveLength(1)
  })
  it('carry the houses and the things on their platform', () => {
    expect(floor!.z).toBeGreaterThan(built.ground.height(0, 0) + 4)
    const [up, down] = city.houses.map(h => facts.get(h.id)!.eave!)
    expect(Math.abs(up! - down!)).toBeGreaterThan(4)
    const t = city.town, box = { x0: t.minX, y0: t.minY, w: t.maxX - t.minX, h: t.maxY - t.minY }, own = new ThingLayer(city, built.ground, new Ways(streetMask(city, box, 256), box), o).lay(built.kinds, o, noEdits(), trunksOf(trees)).filter(t => t.kind === 'tent')
    expect(own.find(t => t.x < 60)!.z! - own.find(t => t.x > 60)!.z!).toBeGreaterThan(4)
  })
})

describe('garlands of a drawn map', () => {
  // Three pieces of rope between two houses, the fourth far from everything.
  const city = open(drawing([item('hut_tiles_ab', 0, 3), item('hut_tiles_ab', 0, -3), item('hut_tiles_ab', 60, 0), ...[-0.75, 0, 0.75].map(y => item('flag_rope_a', 0, y, { rotation_y: 90 })), item('flag_rope_a', 30, 0)], [])), lines = strung(city)
  it('are joined from pieces', () => {
    expect(city.given!.garlands).toHaveLength(2)
    expect(lines).toHaveLength(2)
  })
  it('hang from wall to wall, and from poles where there is none', () => {
    const ends = lines.map(({ a, b }) => [a, b]), between = ends.find(e => e.every(h => h.house !== undefined))!, free = ends.find(e => e !== between)!
    expect(new Set(between.map(h => h.house)).size).toBe(2)
    for (const h of between) expect(lineDistance(h.at, city.houses[h.house!]!.ring, true)).toBeLessThan(0.3)
    expect(free.every(h => h.house === undefined)).toBe(true)
    expect(dist(free[0]!.at, free[1]!.at)).toBeGreaterThan(1.6)
  })
  it('take a pole when the house is removed', () => {
    const id = city.houses.find(h => h.centre[1] > 5 && h.centre[0] < 50)!.id, c = relaid(city, { ...noStreets(), razed: [id] })
    expect(strung(c).flatMap(({ a, b }) => [a, b]).filter(h => h.house !== undefined)).toHaveLength(1)
  })
  it('move in the wind, and no wall of a house does', () => {
    // The shader knows a pennon by a texture coordinate that no wall can have, wherever the house stands.
    const far = open(drawing([item('hut_tiles_ab', -56, 0), item('hut_tiles_ab', 56, 0)], [])), marked = (c: typeof city) => { const { houses, parts } = build(c); return [houses, parts].map(l => l.some(p => { for (let i = 0; i < p.uvs.length; i += 2) if (p.uvs[i]! < -4000) return true; return false })) }
    expect(marked(far)).toEqual([false, false])
    expect(marked(city)).toEqual([false, true])
  })
})
