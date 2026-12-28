import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { signedArea } from '../../src/core/geom.ts'
import { CityFormatError, nameFromFile, parseCity, parseCityText } from '../../src/core/parse.ts'
import { FILES } from '../cities.ts'

const read = (f: string) => JSON.parse(readFileSync(f, 'utf8')) as { features: { id: string; coordinates?: unknown[] }[] }

describe('parse', () => {
  it.each(FILES)('keeps every building of %s', f => {
    const json = read(f), city = parseCity(json, 'x')
    expect(city.buildings.length).toBe(json.features.find(l => l.id === 'buildings')!.coordinates!.length)
    expect(city.buildings.every(r => signedArea(r) > 0)).toBe(true)
    expect(city.version).toBe('0.12.3')
  })
  it('accepts an export without optional layers', () => {
    const json = read(FILES[0]!)
    json.features = json.features.filter(l => l.id === 'buildings')
    const city = parseCity(json, 'x')
    expect(city.buildings.length).toBeGreaterThan(0)
    expect([city.walls, city.water, city.roads, city.squares, city.greens]).toEqual([[], [], [], [], []])
    expect(city.roadWidth).toBe(8)
  })
  it('explains what is wrong with a foreign file', () => {
    expect(() => parseCityText('hello', 'x')).toThrow('The file is not JSON.')
    expect(() => parseCity([], 'x')).toThrow(CityFormatError)
    expect(() => parseCity({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: {} }] }, 'x')).toThrow('buildings')
    expect(() => parseCity({ features: [{ id: 'buildings', coordinates: [[[['a', 1]]]] }] }, 'x')).toThrow(CityFormatError)
    expect(() => parseCity({ features: [{ id: 'buildings', coordinates: [] }] }, 'x')).toThrow('not a single building')
  })
  it('names the city after the file', () => {
    expect(nameFromFile('haunted_field.json')).toBe('Haunted Field')
    expect(nameFromFile('.json')).toBe('Nameless city')
  })
})
