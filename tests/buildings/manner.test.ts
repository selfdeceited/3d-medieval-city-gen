import { describe, expect, it } from 'vitest'
import { landmarkStyle, castlePlan, gabled, templePlan } from '../../src/build/buildings/landmarks.ts'
import { CHOICES, defaultOptions, PRESETS, type StyleOptions } from '../../src/core/options.ts'
import { heights, loadCity, build, triangles } from './helpers.ts'

const large = loadCity('lowfair'), preset = (id: string): StyleOptions => structuredClone(PRESETS.find(p => p.id === id)!.options), using = (o: StyleOptions) => (into: StyleOptions) => { Object.assign(into, o) }
const temple = large.city.houses.find(h => h.role === 'cathedral') ?? large.city.houses.find(h => h.role === 'church')!, castle = large.city.houses.find(h => h.role === 'castle')
const sound = (parts: ReturnType<typeof build>) => parts.every(p => p.positions.every(Number.isFinite) && p.normals.every(Number.isFinite))

describe.each(PRESETS.map(p => p.id))('great buildings in %s', id => {
  it('come in every form', () => {
    for (const [key, house] of [['cathedral', temple], ['castle', castle]] as const) {
      if (!house) continue
      const forms = CHOICES[key].map(([c]) => c as string).filter(c => c !== 'auto'), shapes = forms.map(form => {
        const parts = build(large, o => { using(preset(id))(o); (o.landmarks as Record<string, unknown>)[key] = form }, k => k === house.id)
        expect(sound(parts), `${key} ${form}`).toBe(true)
        expect(triangles(parts), `${key} ${form}`).toBeLessThan(90000)
        expect(heights(parts).max, `${key} ${form}`).toBeGreaterThan(large.ground.range(house.ring).max + 8)
        return parts.map(p => p.positions.reduce((n, v) => n + v, 0).toFixed(1)).join()
      })
      // A plot too narrow for a form gets the next best one.
      expect(new Set(shapes).size, key).toBeGreaterThanOrEqual(forms.length - 1)
    }
  })
})

describe('the manner of a land', () => {
  it('shows in public buildings: flat roofs in the desert, low ones in the south, gables in the north', () => {
    const [desert, south, north] = ['desert', 'southern', 'northern'].map(id => landmarkStyle(preset(id)))
    expect([desert!.flat, gabled(desert!)]).toEqual([true, false])
    expect(south!.pitch).toBeLessThan(1)
    expect([north!.flat, north!.pitch, gabled(north!)]).toEqual([false, 1, true])
  })
  it('towns of one land differ from each other, and each stays what it was', () => {
    const s = landmarkStyle(defaultOptions()), towns = Array.from({ length: 60 }, (_, town) => ({ ...s, town }))
    expect(new Set(towns.map(t => templePlan(t, 'cathedral', 0))).size).toBe(4)
    expect(new Set(towns.map(castlePlan)).size).toBe(4)
    for (const t of towns.slice(0, 9)) expect(templePlan(t, 'cathedral', 0)).toBe(templePlan({ ...t }, 'cathedral', 0))
  })
  it('one asked for by name is built', () => {
    const o = defaultOptions(); o.landmarks.cathedral = 'hall'; o.landmarks.castle = 'shell'
    const s = landmarkStyle(o)
    expect([templePlan(s, 'cathedral', 0), castlePlan(s)]).toEqual(['hall', 'shell'])
  })
})
