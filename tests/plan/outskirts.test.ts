import { describe, expect, it } from 'vitest'
import { buildCity } from '../../src/build/index.ts'
import { noEdits } from '../../src/core/edits.ts'
import { dist, pointInRing } from '../../src/core/geom.ts'
import { prepareGround } from '../../src/core/ground.ts'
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
import { areaOf, common, inShape } from '../../src/plan/poly.ts'

const sound = (p: Plan) => { const w = weave(p); expect(faults(p)).toEqual([]); expect(flaws(p, w)).toEqual([]); return w }
const town = { site: 'ford', population: 8000, seed: 1, epochs: 2, walls: 'land' } as const, plain = readBrief({ site: 'ford', population: 4000, seed: 3, epochs: 1, walls: 'land' })
const huts = (p: Plan) => p.camps.reduce((n, c) => n + c.huts.length, 0)

describe('the land before the gates', () => {
  const p = buildPlan(readBrief({ ...town, works: true })), edge = p.stages.at(-1)!
  it('has inns at the roads near the gates, outside the wall', () => {
    expect(p.inns.length).toBeGreaterThan(0)
    for (const o of p.inns) {
      expect(inShape(o.at, edge)).toBe(false)
      expect(Math.min(...p.gates.map(g => dist(g.at, o.at)))).toBeLessThan(260)
      expect(Math.min(...p.roads.flatMap(r => r.line.map(q => dist(q, o.at))))).toBeLessThan(60)
    }
  })
  it('has shacks of the poor that no house, inn or road touches', () => {
    const w = sound(p), shacks = w.houses.filter(h => h.hut)
    expect(shacks.length).toBe(huts(p))
    expect(shacks.length).toBeGreaterThan(20)
    for (const h of shacks) for (const o of p.inns) expect(areaOf(common([h.ring], [o.ring]))).toBeLessThan(0.1)
    for (const h of shacks) expect(inShape(h.ring[0]!, edge)).toBe(false)
  })
  it('has a leper house and a quarry away from the town', () => {
    const l = p.halls.filter(h => h.form === 'leper')
    expect([l.length, p.quarries.length]).toEqual([1, 1])
    for (const at of [l[0]!.at, p.quarries[0]!.at]) { expect(inShape(at, edge)).toBe(false); expect(Math.min(...p.roads.flatMap(r => r.line.map(q => dist(q, at))))).toBeLessThan(80) }
    expect(p.roads.some(r => r.line.some(q => pointInRing(q, p.quarries[0]!.ring) && dist(q, p.quarries[0]!.at) < 30))).toBe(false)
  })
  it('is the same from its draft', () => {
    const q = buildPlan(readBrief(JSON.parse(JSON.stringify(settle(p)))))
    expect([q.inns, q.camps, q.quarries, q.halls, q.roads]).toEqual([p.inns, p.camps, p.quarries, p.halls, p.roads])
  })
  it('comes to the scene: a pit in the ground, poor huts, inns with a look', () => {
    const city = interpret(parseCityText(writeMap(mapOf(p, 'Проба')), 'x')), q = city.given!.quarries![0]!
    expect(dist(q.at, p.quarries[0]!.at)).toBeLessThan(0.02)
    expect(city.houses.filter(b => b.poor).length).toBe(huts(p))
    expect(city.given!.built!.filter(h => h.form === 'inn').length).toBe(p.inns.length)
    const { built, parts } = buildCity(city, prepareGround(city), defaultOptions(), noEdits()), side = [-q.out[1], q.out[0]] as const, h = (x: number, y: number) => built.ground.height(q.at[0] + q.out[0] * x + side[0] * y, q.at[1] + q.out[1] * x + side[1] * y)
    const deepest = Math.min(...[-20, -14, -8, -2, 4].map(x => h(x, 0))), rim = Math.min(h(-45, 0), h(0, -38), h(0, 38))
    expect(rim - deepest).toBeGreaterThan(5)
    expect(parts.every(m => m.positions.every(Number.isFinite))).toBe(true)
  })
})

describe('the land before the gates by choice', () => {
  it('stays empty, or gets only inns or only shacks', () => {
    const of = (outskirts: string) => { const p = buildPlan(readBrief({ ...town, works: true, outskirts })); sound(p); return [p.inns.length > 0, huts(p) > 0] }
    expect([of('none'), of('inns'), of('huts')]).toEqual([[false, false], [true, false], [false, true]])
  })
  it('changes in a town that is there', () => {
    const p = buildPlan(plain)
    expect([p.inns.length, huts(p)]).toEqual([0, 0])
    const q = applyEdit(p, { do: 'town', to: { outskirts: 'all' } })
    sound(q)
    expect(q.inns.length + huts(q)).toBeGreaterThan(0)
    expect(q.roads).toEqual(p.roads)
    expect(() => readBrief({ ...plain, outskirts: 'some' })).toThrow(BriefError)
  })
})

describe('quarries by hand', () => {
  it('find free land, move and go away', () => {
    const p = applyEdit(buildPlan(plain), { do: 'add', kind: 'quarry', at: [520, 420] })
    expect([p.quarries.length, p.issues.filter(i => i.what === 'quarry')]).toEqual([1, []])
    expect(placesOf(p).find(o => o.kind === 'quarry')?.name).toBe('Каменоломня')
    const w = sound(p)
    expect(w.houses.some(h => pointInRing(h.ring[0]!, p.quarries[0]!.ring))).toBe(false)
    const q = applyEdit(p, { do: 'move', key: 'quarry:0', at: [-520, 420] })
    expect(q.quarries[0]!.at[0]).toBeLessThan(-380)
    expect(applyEdit(q, { do: 'remove', key: 'quarry:0' }).quarries).toEqual([])
    expect(() => applyEdit(q, { do: 'set', key: 'quarry:0', to: { name: 'х' } })).toThrow(EditError)
  })
  it('say so when there is no room', () => {
    const p = buildPlan(readBrief({ site: 'bay', population: 4000, seed: 3, epochs: 1, walls: 'land' })), sea = p.site.water[0]!, wet = sea.reduce<[number, number]>((s, q) => [s[0] + q[0] / sea.length, s[1] + q[1] / sea.length], [0, 0])
    expect(buildPlan(readBrief({ ...p.brief, quarries: [wet] })).issues.map(i => i.what)).toContain('quarry')
    expect(() => readBrief({ ...plain, quarries: 3 })).toThrow(BriefError)
  })
})
