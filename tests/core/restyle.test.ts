import { describe, expect, it } from 'vitest'
import { noEdits } from '../../src/core/edits.ts'
import { CHOICES, defaultOptions, NATURAL } from '../../src/core/options.ts'
import { cleanEdits } from '../../src/core/project.ts'
import { optionTable, restyle, RestyleError, type Restyle } from '../../src/core/restyle.ts'
import { houseOf } from '../../src/core/things.ts'
import { readModel } from '../../src/core/models.ts'
import type { Terrain } from '../../src/core/relay.ts'
import { districtSet, houseSet } from '../../src/server/schema.ts'

const now = () => ({ options: defaultOptions(), edits: noEdits() }), city = { radius: 300, houses: 100, districts: 5, thingsOf: () => [{ kind: 'barrel' as const, x: 1, y: 2, turn: 0, v: 3 }], blocked: (_: string, [x]: readonly [number, number]) => (x > 500 ? 'there is water' : null) }
const make = (c: Restyle) => restyle(now(), c, city)

describe('strict changes of the look', () => {
  it('changes only what it names', () => {
    const r = make({ options: { 'buildings.roofPitch': 60 }, houses: [{ house: 7, set: { floors: 3 } }], districts: [{ district: 2, set: { ward: 'rich' } }] })
    const o = defaultOptions()
    o.buildings.roofPitch = 60
    expect(r.options).toEqual(o)
    expect(r.edits).toEqual({ ...noEdits(), houses: { 7: { floors: 3 } }, districts: { 2: { ward: 'rich' } } })
    expect(r.said).toHaveLength(3)
  })
  it.each<[Restyle, string]>([
    [{ options: { 'buildings.roofPitch': 90 } }, '15..65'], [{ options: { 'weather.kind': 'frogs' } }, 'clear|cloudy'], [{ options: { 'buildings.colour': 1 } }, 'buildings.colour'], [{ options: { buildings: {} } }, 'buildings'],
    [{ houses: [{ house: 100, set: { floors: 2 } }] }, 'House 100'], [{ houses: [{ house: 1, set: { floors: 20 } }] }, 'the nearest possible is 8'], [{ districts: [{ district: 9, set: {} }] }, 'District 9'], [{ houses: [{ house: 1, set: { legs: 4 } }] }, 'legs'],
    [{ things: [{ do: 'add', kind: 'dragonfly', at: [0, 0] }] }, 'dragonfly'], [{ things: [{ do: 'add', kind: 'cart', at: [900, 0] }] }, 'there is water'], [{ things: [{ do: 'clear', place: '../x' }] }, '../x'], [{ preset: 'x' }, 'half-timbered'], [{}, 'what to change'],
  ])('refuses %j', (c, reason) => {
    expect(() => make(c)).toThrow(RestyleError)
    expect(() => make(c)).toThrow(reason)
  })
  it('lets null give a value back and keeps the other edits', () => {
    const first = make({ houses: [{ house: 7, set: { floors: 3, walls: 'stone' } }] })
    expect(restyle(first, { houses: [{ house: 7, set: { floors: null } }] }, city).edits.houses).toEqual({ 7: { walls: 'stone' } })
    expect(restyle(first, { houses: [{ house: 7, set: null }] }, city).edits.houses).toEqual({})
  })
  it('brings along what comes with a choice, unless it is chosen too', () => {
    const r = make({ options: { 'roads.main': 'brick', 'fantasy.kind': 'elven' } }).options
    expect(r.roads.mainColour).toBe(NATURAL.brick)
    expect(r.fantasy.degree).toBe(0.5)
    expect(make({ options: { 'roads.mainColour': '#112233', 'roads.main': 'brick' } }).options.roads.mainColour).toBe('#112233')
  })
  it('keeps the weather and the land when the style changes', () => {
    const r = make({ options: { 'weather.kind': 'rain' } })
    expect(restyle(r, { preset: 'desert' }, city).options.weather.kind).toBe('rain')
  })
  it('adds and clears things', () => {
    const added = make({ things: [{ do: 'add', kind: 'cart', at: [10, 20], turn: 90, place: 'h3' }] }).edits.places.h3!
    expect(added.map(t => t.kind)).toEqual(['barrel', 'cart'])
    expect(added[1]!.turn).toBeCloseTo(Math.PI / 2)
    expect(make({ things: [{ do: 'clear', place: 'h3' }] }).edits.places.h3).toEqual([])
  })
  it('lists every option with its limits', () => {
    const table = optionTable(defaultOptions())
    expect(table.length).toBeGreaterThan(150)
    expect(table.find(r => r.path === 'weather.kind')!.allowed).toBe(CHOICES.weather.map(([k]) => k).join('|'))
  })
})

it('takes only house keys for houses', () => {
  expect(['h12', 'harbour:0', 'h', 'p1', 'h1-2'].map(houseOf)).toEqual([12, null, null, null, null])
})

describe('the described limits', () => {
  /** What the model is told must be what the city takes. */
  it.each([['houses', houseSet], ['districts', districtSet]] as const)('are those of %s', (what, schema) => {
    const tries: unknown[] = [0, 0.3, 0.6, 1, 2, 3, 6, 7, 8, 9, -1, 1.5, 'tavern', 'house', '#112233', '#fff', ['#112233'], [], ...Object.values(CHOICES).flatMap(l => l.map(([k]) => k)), 'rich', 'port']
    // Which own models there are is known only to the city, so their field is not described by limits.
    for (const field of Object.keys(schema.shape).filter(f => f !== 'model')) for (const value of tries) {
      const clean = (cleanEdits({ [what]: { 1: { [field]: value } } })[what]['1'] as Record<string, unknown> | undefined)?.[field], fits = schema.partial().safeParse({ [field]: value }).success
      expect([field, value, fits]).toEqual([field, value, JSON.stringify(clean) === JSON.stringify(value)])
    }
  })
})

describe('own models in a city', () => {
  const box = (id: string, sort: 'thing' | 'building', size: [number, number, number], more = {}) => readModel({ id, title: id, sort, parts: [{ shape: 'box', size }], ...more })
  const post = box('post-1', 'thing', [0.4, 0.4, 3]), barn = box('barn-1', 'building', [8, 10, 6]), raft = box('raft-1', 'thing', [2, 3, 0.5], { floats: true }), models = { 'post-1': post, 'barn-1': barn, 'raft-1': raft }
  const square = (x: number, y: number, r: number) => [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]] as [number, number][]
  const land: Terrain = { streets: [{ pts: [[-100, 0], [100, 0]], width: 4 }], houses: [{ ring: square(0, 20, 6), role: 'house' }], walls: [], rivers: [], water: [], bridges: [], citadel: null }
  const town = { ...city, terrain: () => land }

  it('keeps only the models it uses, and lets them go with all their traces', () => {
    const r = make({ models, houses: [{ house: 3, set: { model: 'barn-1' } }], swaps: [{ kind: 'lamp', model: 'post-1' }] })
    expect(Object.keys(r.edits.models!)).toEqual(['post-1', 'barn-1'])
    expect(r.edits).toMatchObject({ houses: { 3: { model: 'barn-1' } }, swaps: { lamp: 'post-1' } })
    const put = restyle(r, { things: [{ do: 'add', kind: 'own:post-1', at: [5, 5] }] }, city), gone = restyle(put, { drop: ['post-1'] }, city)
    expect(put.edits.places.x0!.at(-1)).toMatchObject({ kind: 'own:post-1', x: 5 })
    expect(JSON.stringify(gone.edits)).not.toContain('post-1')
    expect(gone.edits.houses[3]).toEqual({ model: 'barn-1' })
  })
  it('survives a file, and a file cannot name a model it does not bring', () => {
    const { edits } = restyle(make({ models, houses: [{ house: 3, set: { model: 'barn-1', floors: 2 } }], swaps: [{ kind: 'lamp', model: 'post-1' }] }), { things: [{ do: 'add', kind: 'own:post-1', at: [5, 5] }] }, city)
    expect(cleanEdits(JSON.parse(JSON.stringify(edits)))).toEqual(edits)
    const bare = cleanEdits({ ...edits, models: {} })
    expect([bare.houses[3], bare.swaps, bare.places.x0!.length]).toEqual([{ floors: 2 }, undefined, edits.places.x0!.length - 1])
  })
  it('renews a model that the city has and ignores others', () => {
    const r = make({ models, houses: [{ house: 3, set: { model: 'barn-1' } }] }), high = box('barn-1', 'building', [8, 10, 9])
    expect(restyle(r, { models: { 'barn-1': high } }, city)).toMatchObject({ edits: { models: { 'barn-1': high } } })
    expect(() => restyle(r, { models: { 'post-1': post } }, city)).toThrow('It is not said')
  })
  it.each<[Restyle, string]>([
    [{ houses: [{ house: 3, set: { model: 'none-1' } }] }, 'no own model “none-1”'], [{ things: [{ do: 'add', kind: 'own:constructor', at: [1, 1] }] }, 'no own model “constructor”'], [{ models, houses: [{ house: 3, set: { model: 'raft-1' } }] }, 'on water'],
    [{ models, swaps: [{ kind: 'lamp', model: 'barn-1' }] }, 'too large'], [{ models, swaps: [{ kind: 'lamp', model: 'raft-1' }] }, 'on water'], [{ models, swaps: [{ kind: 'castle', model: 'post-1' }] }, 'no thing “castle”'],
  ])('refuses %j', (c, reason) => { expect(() => make(c)).toThrow(reason) })
  it('puts a building on the nearest free land, facing the street', () => {
    const add = (at: [number, number], from = make({ models, swaps: [{ kind: 'lamp', model: 'post-1' }] })) => restyle(from, { models, things: [{ do: 'add', kind: 'own:barn-1', at }] }, town), one = add([40, -9]), t = one.edits.places.x0!.at(-1)!
    expect([t.x, t.y, Math.round((t.turn * 180) / Math.PI)]).toEqual([40, -9, 90])
    const aside = add([40, 1]).edits.places.x0!.at(-1)!
    expect(Math.abs(aside.y)).toBeGreaterThan(5.7)
    // The second one keeps off the first.
    const two = add([42, -9], one).edits.places.x0!.at(-1)!
    expect(Math.hypot(two.x - t.x, two.y - t.y)).toBeGreaterThan(7.5)
    expect(() => restyle(one, { site: [{ do: 'move', house: 0, to: [40, -9], turn: 0 }] }, town)).not.toThrow()
  })
})
