import { describe, expect, it } from 'vitest'
import { buildCity } from '../../src/build/index.ts'
import { ThingLayer, trunksOf, Ways } from '../../src/build/things/lay.ts'
import { noEdits, type Edits } from '../../src/core/edits.ts'
import { prepareGround } from '../../src/core/ground.ts'
import { interpret } from '../../src/core/interpret.ts'
import { defaultOptions, type StyleOptions } from '../../src/core/options.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { streetMask } from '../../src/core/streets.ts'
import { mapOfKings } from '../../src/kings/map.ts'
import { drawing, item, path, plot, steam, town } from './drawing.ts'

const goods = [
  item('market_stall_a', 0, 12), item('crate_a', 2, 12), item('crate_single_b', -2, 12), item('tent_g', 40, 20), item('horse_cart_a', 45, 0, { rotation_y: 90 }), item('horse_cart_ab', 50, 5),
  item('boat_a', 30, -25), item('boat_b', 30, -15), item('ship_a_b', 60, -40), item('ship_a_b', 60, -5), item('chair_a', 0, 14), item('crate_b', -15, 2.5), item('bush_b', 35, 10), item('bush_b', 35, -30),
  steam('Dead tree', 38, 14), steam('Angel Staue', 6, 14), steam('Sheep', 42, 14), steam('Ruined House', -50, 20), steam('Tower in ruins', -50, -10), item('wall_stone_tower_b_c', 55, 30), item('wall_stone_tower_b_c', 28, 30), item('palisade_wood_tower_a', 60, 30),
]
const jetty = path('pa_quay_1', [[-40, -18], [-40, -30], [-25, -30]])
function make() {
  const c = interpret(parseCityText(writeMap(mapOfKings(town(goods, [jetty, plot('pap_field', 70, 10, 90, 30)]), 'Drawn')), 'Drawn')), grid = prepareGround(c), o = defaultOptions(), t = c.town, box = { x0: t.minX, y0: t.minY, w: t.maxX - t.minX, h: t.maxY - t.minY }
  const { built, trees, facts } = buildCity(c, grid, o, noEdits()), layer = new ThingLayer(c, built.ground, new Ways(streetMask(c, box, 512), box), o)
  const lay = (change: (o: StyleOptions) => void = () => {}, edits: Partial<Edits> = {}) => { const p = defaultOptions(); change(p); return layer.lay(built.kinds, p, { ...noEdits(), ...edits }, trunksOf(trees)) }
  return { c, grid, facts, trees, lay, own: lay().filter(t => t.place.startsWith('x')) }
}

describe('things of a drawn map', () => {
  const { c, grid, facts, trees, lay, own } = make(), kinds = own.map(t => t.kind)
  it('stand where they were drawn', () => {
    const at = (k: string) => own.filter(t => t.kind === k).map(t => [t.x, t.y])
    expect(at('stall')).toEqual([[0, 60]])
    expect(at('tent')).toEqual([[200, 100]])
    expect(at('statue')).toEqual([[30, 70]])
    expect(kinds).toContain('sheep')
  })
  it('puts a horse before a cart that has one', () => {
    expect(kinds.filter(k => k === 'cart')).toHaveLength(2)
    const [horse, ...more] = own.filter(t => t.kind === 'horse')
    expect(more).toHaveLength(0)
    expect(horse!.x).toBeLessThan(225)
  })
  it('leaves out what stands under a roof and what is not known', () => {
    expect(own.some(t => t.x === -75)).toBe(false)
    expect(own.some(t => t.x === 0 && t.y === 70)).toBe(false)
  })
  it('floats a boat and beaches one on land', () => {
    const boats = own.filter(t => t.kind === 'boat')
    expect(boats.map(b => b.up === undefined).sort()).toEqual([false, true])
    expect(own.filter(t => t.kind === 'cog')).toHaveLength(2)
  })
  it('adds nothing by chance to squares, fields and shores', () => {
    expect(lay().every(t => !'spbcfk'.includes(t.place[0]!))).toBe(true)
  })
  it('follows the sliders and the changes of the user', () => {
    expect(lay(o => { o.things.amount = 0 }).filter(t => t.place.startsWith('x'))).toHaveLength(0)
    expect(lay(o => { o.things.kinds.tent = 0 }).some(t => t.kind === 'tent')).toBe(false)
    const { place } = own.find(t => t.kind === 'tent')!
    expect(lay(() => {}, { places: { [place]: [] } }).some(t => t.place === place)).toBe(false)
  })
  it('has bushes and dead trees outside the water, and fields without orchards', () => {
    const count = (k: string) => trees.filter(b => b.kind === k).reduce((n, b) => n + trunksOf([b]).length, 0)
    expect(c.given!.bushes).toEqual([[175, 50]])
    expect(c.given!.snags).toEqual([[190, 70]])
    expect(count('vine')).toBe(0)
  })
  it('keeps towers apart from walls, one in a place', () => {
    // The roofed one at the end of the wall takes the place of the tower there.
    const towers = c.circuits.flatMap(k => k.towers)
    expect(c.circuits.filter(k => !k.spans.length).flatMap(k => k.towers)).toHaveLength(3)
    towers.forEach((a, i) => towers.slice(i + 1).forEach(b => expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(5)))
    expect(c.circuits.some(k => k.wood && !k.spans.length)).toBe(true)
  })
  it('makes a jetty with a corner of two straight ones', () => {
    expect(c.piers).toHaveLength(2)
    expect(c.piers.map(p => [p.pts.length, p.over ?? false])).toEqual([[2, false], [2, true]])
  })
  it('draws ruins without a roof until the user builds them up', () => {
    const ids = c.given!.makes!.flatMap((m, i) => (m === 'ruin' || m === 'stump' ? [i] : []))
    expect(ids).toHaveLength(2)
    expect(ids.map(i => facts.get(i)!.roof)).toEqual(['flat', 'flat'])
    const again = buildCity(c, grid, defaultOptions(), { ...noEdits(), houses: { [ids[0]!]: { floors: 2, roof: 'gable' } } }).facts.get(ids[0]!)!
    expect([again.floors, again.roof]).toEqual([2, 'gable'])
  })
})

it('leaves a map without things as it was', () => {
  expect(mapOfKings(drawing([item('hut_tiles_a', 0, 0)]), 'x').given.things).toEqual([])
})
