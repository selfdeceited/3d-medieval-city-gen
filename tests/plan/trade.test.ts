import { describe, expect, it } from 'vitest'
import { buildCity } from '../../src/build/index.ts'
import { noEdits } from '../../src/core/edits.ts'
import { dist, pointInRing } from '../../src/core/geom.ts'
import { prepareGround, WATER_LEVEL } from '../../src/core/ground.ts'
import { sizeOf, type HallForm } from '../../src/core/halls.ts'
import { interpret } from '../../src/core/interpret.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { BriefError, readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { applyEdit, EditError, placesOf, settle } from '../../src/plan/edit.ts'
import { flaws, weave } from '../../src/plan/fabric.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan, type Plan } from '../../src/plan/plan.ts'
import { shoreGap } from '../../src/plan/site.ts'

const sound = (p: Plan) => { const w = weave(p); expect(faults(p)).toEqual([]); expect(flaws(p, w)).toEqual([]); return w }
const plain = readBrief({ site: 'ford', population: 4000, seed: 3, epochs: 1, walls: 'land' })

describe('a trading town on a river', () => {
  const p = buildPlan(readBrief({ site: 'ford', population: 8000, seed: 1, epochs: 2, walls: 'land', works: true })), of = (form: string) => p.halls.filter(h => h.form === form)
  it('has a market hall and a guild at the square, a customs house and a granary', () => {
    expect(['market', 'guild', 'customs', 'granary'].map(f => of(f).length)).toEqual([1, 1, 1, 1])
    for (const h of [...of('market'), ...of('guild')]) expect(Math.min(...p.market.map(q => dist(q, h.at)))).toBeLessThan(45)
    expect(Math.min(...p.harbours.map(h => dist(h.at, of('customs')[0]!.at)))).toBeLessThan(120)
    sound(p)
  })
  it('has mills at the water, with a road to each and no house on their ground', () => {
    const w = sound(p)
    expect(p.mills.length).toBe(2)
    for (const m of p.mills) {
      expect([shoreGap(p.site, [m.at[0] + m.out[0] * 4, m.at[1] + m.out[1] * 4]) < 0, shoreGap(p.site, [m.at[0] - m.out[0] * 8, m.at[1] - m.out[1] * 8]) > 0]).toEqual([true, true])
      expect(w.houses.some(h => pointInRing(m.at, h.ring))).toBe(false)
      expect(Math.min(...p.roads.flatMap(r => r.line.map(q => dist(q, m.at))))).toBeLessThan(60)
    }
  })
  it('is the same from its draft', () => {
    const q = buildPlan(settle(p))
    expect([q.halls, q.mills, q.roads, q.districts]).toEqual([p.halls, p.mills, p.roads, p.districts])
    expect(placesOf(p).filter(o => o.kind === 'mill').map(o => o.name)).toEqual(['Мельница 1', 'Мельница 2'])
  })
  it('comes to the scene with wheels in the water', () => {
    const city = interpret(parseCityText(writeMap(mapOf(p, 'Проба')), 'x'))
    city.given!.mills!.forEach((m, i) => expect(dist(m.at, p.mills[i]!.at)).toBeLessThan(0.02))
    expect(city.given!.built!.map(h => h.form)).toEqual(expect.arrayContaining(['market', 'guild', 'customs', 'granary']))
    const ground = buildCity(city, prepareGround(city), defaultOptions(), noEdits()).built.ground, m = city.given!.mills![0]!
    expect(Math.min(...[3, 5].map(x => ground.height(m.at[0] + m.out[0] * x, m.at[1] + m.out[1] * x)))).toBeLessThan(WATER_LEVEL)
  })
})

describe('mills by hand', () => {
  it('find the nearest bank, move and go away', () => {
    const p = applyEdit(buildPlan(plain), { do: 'add', kind: 'mill', at: [120, 160] })
    expect(p.mills.length).toBe(1)
    sound(p)
    const q = applyEdit(p, { do: 'move', key: 'mill:0', at: [70, -350] })
    expect(q.mills[0]!.at[1]).toBeLessThan(p.mills[0]!.at[1] - 300)
    expect(applyEdit(q, { do: 'remove', key: 'mill:0' }).mills).toEqual([])
    expect(() => applyEdit(q, { do: 'set', key: 'mill:0', to: { name: 'х' } })).toThrow(EditError)
  })
  it('stand on canals too', () => {
    const p = buildPlan(readBrief({ ...plain, site: 'plain', river: 'none', canals: [{ line: [[-700, 60], [0, 90], [700, 40]], width: 16 }], mills: [[-90, 90]] }))
    expect([p.mills.length, p.issues.filter(i => i.what === 'mill')]).toEqual([1, []])
    sound(p)
  })
  it('say so when there is no water', () => {
    expect(buildPlan(readBrief({ ...plain, site: 'plain', river: 'none', mills: [[0, 200]] })).issues.map(i => i.what)).toContain('mill')
    expect(() => readBrief({ ...plain, mills: 3 })).toThrow(BriefError)
  })
})

describe('a big building chosen by hand', () => {
  it('looks like its kind in every style of temple', () => {
    const form = (f: string, i: number) => ({ at: [230, 60 - i * 60], turn: 180, form: f, name: `Дом ${i}`, size: sizeOf(f as HallForm) }), halls = ['market', 'guild', 'customs', 'granary', 'market'].map(form)
    const city = interpret(parseCityText(writeMap(mapOf(buildPlan(readBrief({ site: 'plain', population: 6000, seed: 4, epochs: 1, walls: 'land', halls })), 'Проба')), 'x'))
    expect(city.given!.built!.length).toBe(5)
    for (const temple of ['gothic', 'pagoda', 'stave'] as const) {
      const o = defaultOptions(); o.landmarks.temple = temple
      const { parts } = buildCity(city, prepareGround(city), o, noEdits())
      expect(parts.every(m => m.positions.every(Number.isFinite))).toBe(true)
    }
  })
})
