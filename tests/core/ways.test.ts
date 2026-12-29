import { describe, expect, it } from 'vitest'
import type { City, Line } from '../../src/core/city.ts'
import { countEdits, noEdits, type Edits } from '../../src/core/edits.ts'
import { bounds, signedArea, type Pt } from '../../src/core/geom.ts'
import { interpret } from '../../src/core/interpret.ts'
import { defaultOptions, NATURAL } from '../../src/core/options.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { wayKey, wayLook, wayNumber, wayOwn } from '../../src/core/paving.ts'
import { cleanEdits } from '../../src/core/project.ts'
import type { Terrain } from '../../src/core/relay.ts'
import { restyle, type Restyle } from '../../src/core/restyle.ts'
import { streetMask } from '../../src/core/streets.ts'
import { stripOf, wayAt, wayOf, type Net } from '../../src/core/ways.ts'
import { mapOfKings } from '../../src/kings/map.ts'
import { cities } from '../environment/cities.ts'
import { path, town } from '../kings/drawing.ts'

const line = (width: number, ...pts: Pt[]): Line => ({ pts, width })
const { roads } = defaultOptions()

describe('look of a way', () => {
  it('follows the city, then the map, then the user', () => {
    expect(wayLook(roads, 'street', undefined, undefined)).toEqual({ paving: roads.street, colour: roads.streetColour, blend: roads.blend })
    expect(wayLook(roads, 'main', { paving: 'earth', blend: 0.5 }, undefined)).toEqual({ paving: 'earth', colour: NATURAL.earth, blend: 0.5 })
    expect(wayLook(roads, 'main', { paving: 'earth', blend: 0.5 }, { paving: 'planks', colour: '#102030' })).toEqual({ paving: 'planks', colour: '#102030', blend: 0.5 })
    expect(wayLook({ ...roads, drawn: false }, 'main', { paving: 'earth', blend: 0.5 }, undefined).paving).toBe(roads.main)
  })
  it('keeps the stone of its part of the city', () => {
    const stone = { ...roads, street: 'cobble' as const, streetColour: '#123456', main: 'brick' as const }
    expect(wayLook(stone, 'street', { paving: 'setts', blend: 0 }, undefined).colour).toBe('#123456')
    expect(wayLook(stone, 'main', { paving: 'setts', blend: 0 }, undefined).colour).toBe(NATURAL.setts)
  })
  it('has nothing of its own without a map and edits', () => {
    expect(wayOwn(roads, 'main', null, undefined)).toEqual({})
    expect(wayOwn(roads, 'main', null, { blend: 0 })).toEqual({ blend: 0 })
  })
  it('is known by a key that tells the map from the user', () => {
    expect([wayKey(3, 5), wayKey(5, 5), wayKey(7, 5)]).toEqual(['3', 'o0', 'o2'])
    expect(['3', 'o0', 'o2', '5', 'o3', 'x', ''].map(k => wayNumber(k, 5, 3))).toEqual([3, 5, 7, -1, -1, -1, -1])
  })
})

describe('the way under a point', () => {
  const net: Net = { streets: [line(6, [-50, 0], [50, 0]), line(4, [0, -50], [0, 50]), line(4, [20, -50], [20, 50])], main: 1, own: [{ line: [[-50, 30], [50, 30]], width: 3 }], half: 4 }
  it('is a main road over streets, and a later one over an earlier', () => {
    expect(wayAt([0, 3.9], net)).toBe('0')
    expect(wayAt([0, 10], net)).toBe('1')
    expect(wayAt([0, 30], net)).toBe('o0')
  })
  it('is the nearest one beside, and none far away', () => {
    expect(wayAt([22.4, 10], net)).toBe('2')
    expect(wayAt([10, 15], net)).toBeNull()
    expect(wayAt([10, 15], net, 12)).toBe('1')
    expect(wayAt([12, 15], net, 12)).toBe('2')
  })
  it('is found again by its key', () => {
    expect(wayOf('0', net)).toMatchObject({ n: 0, width: 8 })
    expect(wayOf('o0', net)).toMatchObject({ n: 3, width: 3 })
    expect(wayOf('o1', net)).toBeNull()
  })
  it('gets an outline that turns like all others', () => {
    const r = stripOf([[0, 0], [10, 0], [10, 10]], 2)
    expect(signedArea(r)).toBeGreaterThan(60)
    expect(bounds([r]).minX).toBeCloseTo(0)
    expect(bounds([stripOf([[0, 0], [40, 0]], 2)])).toEqual({ minX: 0, maxX: 40, minY: -2, maxY: 2 })
  })
})

describe('which way the ground belongs to', () => {
  const owners = (main: Line[], lanes: Line[]) => {
    const o = streetMask({ ...cities[0]!.city, roads: main, lanes, squares: [], greens: [], walls: [], circuits: [], buildings: [] } as unknown as City, { x0: -50, y0: -50, w: 100, h: 100 }, 400).owners
    return o && ((x: number, y: number) => { const i = (Math.floor(((y + 50) / 100) * o.ny) * o.nx + Math.floor(((x + 50) / 100) * o.nx)) * 4; return [o.ids[i]! + o.ids[i + 1]! * 256, o.ids[i + 2]! + o.ids[i + 3]! * 256] })
  }
  it('tells main roads from streets, and gives the space between two to the nearer', () => {
    const at = owners([line(6, [-50, 0], [50, 0])], [line(4, [-20, -50], [-20, 50]), line(4, [-8, -50], [-8, 50])])!
    expect(at(-20, 1)).toEqual([1, 2])
    expect(at(-15, 30)).toEqual([0, 2])
    expect(at(-13, 30)).toEqual([0, 3])
    expect(at(40, 1)).toEqual([1, 0])
    expect(at(40, 40)).toEqual([0, 0])
  })
  it('lays the later one on top where they cross', () => {
    const at = owners([], [line(6, [-50, 0], [50, 0]), line(6, [0, -50], [0, 50])])!
    expect(at(0.5, 0.5)).toEqual([0, 2])
    expect(at(2.5, 0.5)).toEqual([0, 2])
    expect(at(6, 0.5)).toEqual([0, 1])
  })
  it('counts past what fits in a byte', () => {
    const at = owners([], Array.from({ length: 700 }, () => line(6, [-50, 0], [50, 0])))!
    expect(at(0.5, 0.5)).toEqual([0, 700])
  })
  it('is not kept for a map without ways', () => { expect(owners([], [])).toBeNull() })
})

describe('roads of a drawn map', () => {
  const road = (letter: string, y: number, long: number, more = {}) => path('pa_road', [[-long / 2, y], [long / 2, y]], { lines_objects: [{ objects: [{ filename: `res://x/wo_road_${letter}.tscn`, position_x: 0, position_z: 0, scale_z: 1 }] }], ...more })
  const map = mapOfKings(town([], [road('b', -8, 30), road('g', 40, 60), road('c', 45, 8), road('z', 50, 8), road('b', 55, 8, { width: 2 })]), 'x'), { lanes, surfaces } = map.given
  it('bring the surfaces of their author', () => {
    expect(surfaces!.slice(0, map.roads.length).map(s => s?.paving ?? null)).toEqual([null, 'setts', 'setts'])
    expect(surfaces!.slice(map.roads.length).map(s => s?.paving ?? null)).toEqual(['earth', 'cobble', null])
  })
  it('keep a track narrow and a side way, however long it is', () => {
    expect(lanes[0]).toMatchObject({ width: 2, foot: true })
    expect(map.roads.at(-1)!.width).toBe(8)
  })
  it('stay in a file, which is refused with a surface nobody knows', () => {
    expect(interpret(parseCityText(writeMap(map), 'x')).given!.surfaces).toEqual(surfaces)
    expect(() => parseCityText(writeMap({ ...map, given: { ...map.given, surfaces: [{ paving: 'lava' as 'cobble', blend: 0 }] } }), 'x')).toThrow('paving')
  })
})

describe('changes of single roads', () => {
  const terrain: Terrain = { streets: [line(6, [-50, 0], [50, 0]), line(4, [0, 0], [0, 50])], main: 1, houses: [], walls: [], rivers: [], water: [], bridges: [], citadel: null }
  const make = (c: Restyle, edits: Edits = noEdits()) => restyle({ options: defaultOptions(), edits }, c, { radius: 300, houses: 1, districts: 1, thingsOf: () => [], blocked: () => null, terrain: () => terrain, halfRoad: 4 })
  it('are cleaned and counted', () => {
    const e = cleanEdits({ ways: { 0: { paving: 'planks', blend: 4, roads: true, colour: 'red' }, 1: { paving: 'lava' }, x: { blend: 0 }, o0: { blend: 0 } } })
    expect(e.ways).toEqual({ 0: { paving: 'planks', blend: 1 } })
    expect(countEdits(e).ways).toBe(1)
    expect(cleanEdits({ streets: { ways: [{ line: [[0, 0], [9, 9]], width: 3 }], razed: [], plain: [] }, ways: { o0: { blend: 0 }, o1: { blend: 0 } } }).ways).toEqual({ o0: { blend: 0 } })
  })
  it('come from outside by a point, field by field', () => {
    const one = make({ roads: [{ at: [30, 2], set: { paving: 'earth', blend: 1 } }, { at: [1, 30], set: { paving: 'brick' } }] })
    expect(one.edits.ways).toEqual({ 0: { paving: 'earth', blend: 1 }, 1: { paving: 'brick' } })
    const two = make({ roads: [{ at: [30, 2], set: { blend: null } }, { at: [1, 30], set: null }] }, one.edits)
    expect(two.edits.ways).toEqual({ 0: { paving: 'earth' } })
    expect(make({ roads: [{ at: [30, 2], set: null }] }, two.edits).edits).toEqual(noEdits())
  })
  it('stay with their street when an earlier one is taken away', () => {
    const laid = make({ streets: [{ do: 'lay', line: [[-30, 0], [-30, 40]] }, { do: 'lay', line: [[30, 0], [30, 40]] }], roads: [{ at: [-30, 30], set: { paving: 'brick' } }, { at: [30, 30], set: { paving: 'planks' } }, { at: [1, 30], set: { blend: 0 } }] })
    expect(laid.edits.ways).toEqual({ o0: { paving: 'brick' }, o1: { paving: 'planks' }, 1: { blend: 0 } })
    const left = make({ streets: [{ do: 'close', at: [-30, 30] }] }, laid.edits)
    expect(left.edits.ways).toEqual({ o0: { paving: 'planks' }, 1: { blend: 0 } })
    expect(left.edits.streets!.ways).toHaveLength(1)
  })
  it.each<[Restyle, string]>([[{ roads: [{ at: [30, 90], set: null }] }, 'no road'], [{ roads: [{ at: [30, 0], set: { paving: 'lava' as 'cobble' } }] }, 'lava'], [{ roads: [{ at: [30, 0], set: { blend: 3 } }] }, 'blend'], [{ roads: [{ at: [30, 0], set: { legs: 3 } as object }] }, 'legs']])('refuses %j', (c, why) => { expect(() => make(c)).toThrow(why) })
})
