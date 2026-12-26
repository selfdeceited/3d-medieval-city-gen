import { describe, expect, it } from 'vitest'
import { noEdits } from '../../src/core/edits.ts'
import { CHOICES, defaultOptions, NATURAL } from '../../src/core/options.ts'
import { cleanEdits } from '../../src/core/project.ts'
import { optionTable, restyle, RestyleError, type Restyle } from '../../src/core/restyle.ts'
import { houseOf } from '../../src/core/things.ts'
import { districtSet, houseSet } from '../../src/server/schema.ts'

const now = () => ({ options: defaultOptions(), edits: noEdits() }), city = { radius: 300, houses: 100, districts: 5, thingsOf: () => [{ kind: 'barrel' as const, x: 1, y: 2, turn: 0, v: 3 }], blocked: (_: string, [x]: readonly [number, number]) => (x > 500 ? 'здесь вода' : null) }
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
    [{ houses: [{ house: 100, set: { floors: 2 } }] }, 'Дом 100'], [{ houses: [{ house: 1, set: { floors: 20 } }] }, 'ближайшее возможное 8'], [{ districts: [{ district: 9, set: {} }] }, 'Район 9'], [{ houses: [{ house: 1, set: { legs: 4 } }] }, 'legs'],
    [{ things: [{ do: 'add', kind: 'dragonfly', at: [0, 0] }] }, 'dragonfly'], [{ things: [{ do: 'add', kind: 'cart', at: [900, 0] }] }, 'здесь вода'], [{ things: [{ do: 'clear', place: '../x' }] }, '../x'], [{ preset: 'x' }, 'half-timbered'], [{}, 'что менять'],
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
    for (const field of Object.keys(schema.shape)) for (const value of tries) {
      const clean = (cleanEdits({ [what]: { 1: { [field]: value } } })[what]['1'] as Record<string, unknown> | undefined)?.[field], fits = schema.partial().safeParse({ [field]: value }).success
      expect([field, value, fits]).toEqual([field, value, JSON.stringify(clean) === JSON.stringify(value)])
    }
  })
})
