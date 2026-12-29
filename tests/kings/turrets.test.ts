import { describe, expect, it } from 'vitest'
import { bodyOf, bodyRadius } from '../../src/core/crowns.ts'
import { pointInRing } from '../../src/core/geom.ts'
import { interpret } from '../../src/core/interpret.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { mapOfKings } from '../../src/kings/map.ts'
import { drawing, item, path, steam } from './drawing.ts'

const read = (...objects: Parameters<typeof drawing>[0][number][]) => mapOfKings(drawing([item('hut_tiles_ab', 0, 0, { scale_x: 1.6, scale_z: 1.4 }), item('hut_wooden_b', 20, 0), ...objects]), 'x')

describe('towers of a drawn map', () => {
  it('on a house are turrets of it, and the house stays whole', () => {
    const bare = read(), m = read(steam('Stone Tower Variant', 0, 0)), [t] = m.given.turrets!
    expect(m.buildings).toHaveLength(bare.buildings.length)
    expect(m.buildings).toEqual(bare.buildings)
    expect(t).toMatchObject({ form: 'tent' })
    expect(t!.whole).toBeUndefined()
    expect(pointInRing(t!.at, m.buildings[t!.house]!)).toBe(true)
  })
  it('keep their own shape and size', () => {
    const of = (title: string, scale = 1) => read(steam(title, 0, 0, { scale_x: scale, scale_z: scale })).given.turrets![0]!
    expect(['Church dome', 'Star Tower', 'Oriental tower 2', 'Stone tower'].map(n => of(n).form)).toEqual(['dome', 'star', 'tiers', 'cone'])
    expect(of('Church dome', 1.4).r / of('Church dome').r).toBeCloseTo(1.4, 5)
    expect(['b_c', 'c_d', 'c'].map(k => read(item(`wall_stone_tower_${k}`, 0, 0, { scale_x: 0.7, scale_z: 0.7 })).given.turrets![0]!.form)).toEqual(['cone', 'peak', 'square'])
  })
  it('are as light as they are drawn, and the dark ones are like their house', () => {
    const tone = (k: string) => read(item(`wall_stone_tower_${k}`, 0, 0, { scale_x: 0.7, scale_z: 0.7 })).given.turrets![0]!.tone
    expect(['a_b', 'a_c', 'a_d', 'c'].map(tone)).toEqual(['pale', 'mid', undefined, undefined])
    expect(['Church dome', 'Star Tower', 'Oriental tower 2', 'Stone tower'].map(n => read(steam(n, 0, 0)).given.turrets![0]!.tone)).toEqual([undefined, 'mid', 'pale', undefined])
  })
  it('are moved inwards from the edge of the house', () => {
    const m = read(steam('Church dome', 1.4, 0)), [t] = m.given.turrets!
    expect(t!.at[0]).toBeLessThan(7)
    expect(bodyOf(t!).filter(p => pointInRing(p, m.buildings[t!.house]!)).length).toBeGreaterThan(5)
  })
  it('alone are buildings of their shape, and what stands on an open one is its turret', () => {
    const m = read(steam('pentagon_2', 0, 20), steam('Church dome', 0, 20)), tower = m.given.turrets!.find(t => t.whole)!, on = m.given.turrets!.find(t => !t.whole)!
    expect(tower.form).toBe('penta')
    expect(m.buildings[tower.house]).toHaveLength(5)
    expect(on).toMatchObject({ house: tower.house, form: 'dome' })
    expect(bodyRadius(on)).toBeLessThan(bodyRadius(tower))
  })
  it('of walls keep their roofs', () => {
    const m = mapOfKings(drawing([item('hut_tiles_ab', 0, 0), item('wall_stone_tower_a_d', 30, 0), item('wall_stone_tower_c_d', 40, 0, { rotation_y: 30 }), item('wall_stone_tower_a', 50, 0)], [path('pa_stone_wall_1', [[30, -12], [30, 0], [30, 12]])]), 'x'), c = m.given.circuits
    expect(c.filter(w => w.crown).map(w => w.crown).sort()).toEqual(['cone', 'peak'])
    expect(c.filter(w => !w.spans.length && !w.crown)).toHaveLength(1)
  })
  it('survive a file', () => {
    const m = read(steam('Star Tower', 0, 0), steam('pentagon_2', 0, 20)), back = interpret(parseCityText(writeMap(m), 'x')).given!.turrets!
    expect(back.map(t => [t.house, t.form, t.whole, t.tone])).toEqual(m.given.turrets!.map(t => [t.house, t.form, t.whole, t.tone]))
    expect(back.some(t => t.tone === 'mid')).toBe(true)
    const j = JSON.parse(writeMap(m)) as { given: { turrets: { form: string }[] } }; j.given.turrets[0]!.form = 'odd'
    expect(() => parseCityText(JSON.stringify(j), 'x')).toThrow('turret')
  })
})
