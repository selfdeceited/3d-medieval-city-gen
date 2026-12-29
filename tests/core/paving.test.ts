import { describe, expect, it } from 'vitest'
import type { City } from '../../src/core/city.ts'
import { countEdits, noEdits } from '../../src/core/edits.ts'
import type { Ring } from '../../src/core/geom.ts'
import { interpret } from '../../src/core/interpret.ts'
import { defaultOptions, NATURAL } from '../../src/core/options.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { squareLooks, USUAL_BLEND, type Ground } from '../../src/core/paving.ts'
import { cleanEdits } from '../../src/core/project.ts'
import { restyle, RestyleError, type Restyle } from '../../src/core/restyle.ts'
import { MOST_SQUARES, PER_METRE, streetMask } from '../../src/core/streets.ts'
import { mapOfKings } from '../../src/kings/map.ts'
import { cities } from '../environment/cities.ts'
import { plot, town } from '../kings/drawing.ts'

const box = (x0: number, y0: number, x1: number, y1: number): Ring => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
const pairs = (...squares: Ring[]) => {
  const m = streetMask({ ...cities[0]!.city, roads: [], squares, greens: [], walls: [], circuits: [], buildings: [] } as City, { x0: -50, y0: -50, w: 100, h: 100 }, 400), g = m.grounds
  return (x: number, y: number) => { const i = (Math.floor(((y + 50) / 100) * m.ny) * m.nx + Math.floor(((x + 50) / 100) * m.nx)) * 4; return { is: [g![i], g![i + 1]], d: (g![i + 2]! - 128) / PER_METRE } }
}

describe('which square lies where', () => {
  it('has the later one on top, and its edge between the two', () => {
    const at = pairs(box(-40, -40, 40, 40), box(-10, -10, 10, 10))
    expect(at(30.5, 0.5).is).toEqual([1, 0])
    expect(at(13.5, 0.5)).toEqual({ is: [2, 1], d: -3.5 })
    expect(at(6.5, 0.5)).toEqual({ is: [2, 1], d: 3.5 })
  })
  it('keeps its own edge where an earlier one is drawn on nothing', () => {
    const at = pairs(box(-10, -10, 10, 10), box(5, -10, 25, 10))
    expect(at(-7.5, 0.5)).toEqual({ is: [1, 0], d: 2.5 })
    expect(at(22.5, 0.5)).toEqual({ is: [2, 0], d: 2.5 })
    expect(at(7.5, 0.5)).toEqual({ is: [2, 1], d: 2.5 })
  })
  it('puts one edge between two that touch, the same from both sides', () => {
    const at = pairs(box(-20, -10, 0, 10), box(0, -10, 20, 10))
    expect(at(-2.5, 0.5)).toEqual({ is: [2, 1], d: -2.5 })
    expect(at(2.5, 0.5)).toEqual({ is: [2, 1], d: 2.5 })
  })
  it('knows the nearest one outside, and none far away', () => {
    const at = pairs(box(-10, -10, 0, 0), box(20, -10, 30, 0))
    expect(at(3.5, -5.5)).toEqual({ is: [1, 0], d: -3.5 })
    expect(at(17.5, -5.5).is).toEqual([2, 0])
    expect(at(0.5, 40.5).is).toEqual([0, 0])
    expect(streetMask({ ...cities[0]!.city, squares: [] } as City, { x0: -50, y0: -50, w: 100, h: 100 }, 50).grounds).toBeNull()
  })
  it('lets all squares after the last number share it', () => {
    const at = pairs(...Array.from({ length: MOST_SQUARES + 20 }, () => box(-5, -5, 5, 5)))
    expect(at(0.5, 0.5).is[0]).toBe(MOST_SQUARES)
  })
})

describe('look of a square', () => {
  const o = defaultOptions(), drawn: (Ground | null)[] = [{ paving: 'cobble', blend: 0.6, roads: true }, { paving: 'planks', blend: 0 }, null]
  it('follows the city, then the map, then the user', () => {
    const [a, b, c] = squareLooks(o, 3, drawn, { 1: { paving: 'brick' }, 2: { blend: 0.9, colour: '#102030' } })
    expect(a).toEqual({ paving: 'cobble', colour: o.roads.squareColour, blend: 0.6, roads: true })
    expect(b).toEqual({ paving: 'brick', colour: NATURAL.brick, blend: 0, roads: false })
    expect(c).toEqual({ paving: o.roads.square, colour: '#102030', blend: 0.9, roads: false })
  })
  it('is the same as before without a map and edits', () => {
    expect(squareLooks(o, 2, undefined, undefined)).toEqual([0, 1].map(() => ({ paving: o.roads.square, colour: o.roads.squareColour, blend: USUAL_BLEND, roads: false })))
    expect(o.roads.squareBlend).toBe(USUAL_BLEND)
    expect(o.roads.blend).toBe(USUAL_BLEND)
  })
  it('leaves the map aside when it is told to', () => {
    expect(squareLooks({ roads: { ...o.roads, drawn: false } }, 2, drawn, undefined)[1]!.paving).toBe(o.roads.square)
  })
})

describe('a drawn map', () => {
  const text = town([], [plot('papl_wood', 40, -10, 52, 0), plot('papl_paving_stones', 40, 2, 52, 12), plot('papl_market', 40, 20, 52, 30)]), map = mapOfKings(text, 'x')
  it('brings the surfaces of its author, and a file keeps them', () => {
    const { squares, given } = interpret(parseCityText(writeMap(map), 'x'))
    expect(given!.grounds).toHaveLength(squares.length)
    expect(given!.grounds).toEqual(map.given.grounds)
    expect(given!.grounds!.map(g => g?.paving ?? null)).toEqual(['cobble', 'cobble', 'planks', 'flags', null])
  })
  it('is refused with a surface nobody knows', () => {
    expect(() => parseCityText(writeMap({ ...map, given: { ...map.given, grounds: [{ paving: 'lava' as 'cobble', blend: 0 }] } }), 'x')).toThrow('paving')
    expect(() => parseCityText(writeMap({ ...map, given: { ...map.given, grounds: [{ paving: 'cobble', blend: 7 }] } }), 'x')).toThrow()
  })
})

describe('changes of single squares', () => {
  const make = (c: Restyle, edits = noEdits()) => restyle({ options: defaultOptions(), edits }, c, { radius: 300, houses: 1, districts: 1, squares: 3, thingsOf: () => [], blocked: () => null })
  it('are cleaned and counted', () => {
    const e = cleanEdits({ squares: { 0: { paving: 'planks', blend: 4, roads: 'yes', colour: 'red' }, 1: { paving: 'lava' }, x: { blend: 0 }, 2: { roads: false } } })
    expect(e.squares).toEqual({ 0: { paving: 'planks', blend: 1 }, 2: { roads: false } })
    expect(countEdits(e).squares).toBe(2)
    expect(cleanEdits({})).toEqual(noEdits())
  })
  it('come from outside field by field', () => {
    const one = make({ squares: [{ square: 1, set: { paving: 'planks', blend: 0 } }] })
    expect(one.edits.squares).toEqual({ 1: { paving: 'planks', blend: 0 } })
    expect(make({ squares: [{ square: 1, set: { blend: null } }] }, one.edits).edits.squares).toEqual({ 1: { paving: 'planks' } })
    expect(make({ squares: [{ square: 1, set: null }] }, one.edits).edits).toEqual(noEdits())
  })
  it.each<[Restyle, string]>([[{ squares: [{ square: 3, set: null }] }, 'from 0 to 2'], [{ squares: [{ square: 0, set: { paving: 'lava' as 'cobble' } }] }, 'lava'], [{ squares: [{ square: 0, set: { blend: 3 } }] }, 'blend'], [{ squares: [{ square: 0, set: { legs: 3 } as object }] }, 'legs']])('refuses %j', (c, why) => {
    expect(() => make(c)).toThrow(RestyleError)
    expect(() => make(c)).toThrow(why)
  })
})
