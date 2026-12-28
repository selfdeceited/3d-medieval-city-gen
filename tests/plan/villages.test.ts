import { describe, expect, it } from 'vitest'
import type { Pt } from '../../src/core/geom.ts'
import { BriefError, readBrief, VILLAGE } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { drawPlan } from '../../src/plan/draw.ts'
import { applyEdit, EditError, placesOf, settle } from '../../src/plan/edit.ts'
import { weave } from '../../src/plan/fabric.ts'
import { buildPlan, type Plan } from '../../src/plan/plan.ts'
import { areaOf, common, edgeDistance, inShape } from '../../src/plan/poly.ts'
import { report } from '../../src/plan/report.ts'
import { isMain } from '../../src/plan/roads.ts'
import { nearestOn } from '../../src/plan/spans.ts'

const town = (more: object = {}): Plan => buildPlan(readBrief({ site: 'plain', seed: 3, population: 4000, walls: 'full', harbour: false, ...more }))
const line: Pt[] = [[430, -60], [640, -60], [640, 130], [430, 130]]
const housesOf = (p: Plan, id: string) => weave(p).houses.filter(h => h.district === id && !h.back)
const shapeOf = (p: Plan) => p.stages.at(-1)!

describe('suburbs with outlines', () => {
  const p = town({ suburbs: [{ line, name: 'Tanners' }] })
  it('replace the ones that come by themselves and fill their outline with houses', () => {
    expect(p.issues).toEqual([])
    expect(faults(p)).toEqual([])
    const own = p.districts.filter(d => d.kind === 'suburb')
    expect(own.map(d => [d.own, d.name])).toEqual([['suburb', 'Tanners']])
    expect(areaOf(common(own[0]!.shape, shapeOf(p)))).toBeLessThan(5)
    expect(housesOf(p, own[0]!.id).length).toBeGreaterThan(25)
    for (const h of housesOf(p, own[0]!.id)) expect(h.ring.every(q => inShape(q, own[0]!.shape) || edgeDistance(q, own[0]!.shape) < 1)).toBe(true)
  })
  it('keep a main street that goes on to them, and the road behind it', () => {
    for (const far of [540, 900]) {
      const q = town({ suburbs: [{ line }], avenues: [{ line: [[0, 0], [200, 20], [far, 40]], width: 9 }] }), ends = q.roads.filter(o => o.kind === 'avenue').flatMap(o => o.line.map(k => k[0]))
      expect(faults(q), String(far)).toEqual([])
      expect(Math.max(...ends), String(far)).toBeGreaterThan(430)
    }
  })
  it('are none with an empty list', () => { expect(town({ suburbs: [] }).districts.some(d => d.kind === 'suburb')).toBe(false) })
  it('stay the same in a settled draft', () => { const s = settle(p); expect(settle(buildPlan(s))).toEqual(s); expect(drawPlan(buildPlan(s), { labels: true, fabric: weave(buildPlan(s)) })).toBe(drawPlan(p, { labels: true, fabric: weave(p) })) })
  it('say what stands in their way', () => {
    const inside = town({ suburbs: [{ line: [[-20, -20], [20, -20], [20, 20], [-20, 20]] }] })
    expect(inside.issues.map(i => i.what)).toEqual(['suburb'])
  })
  it('are checked', () => { for (const suburbs of [[{ line: line.slice(0, 2) }], [{ line, houses: 3 }], [{ line, name: 5 }]]) expect(() => readBrief({ suburbs })).toThrow(BriefError) })
})

describe('villages', () => {
  const p = town({ villages: [{ at: [650, 480], houses: 24, name: 'Elm End' }, { at: [-600, -520] }] })
  it('stand away from the town at a road and have about as many houses as asked', () => {
    expect(p.issues).toEqual([])
    expect(faults(p)).toEqual([])
    const own = p.districts.filter(d => d.own === 'village')
    expect(own).toHaveLength(2)
    for (const v of p.villages) {
      const d = own.find(o => inShape(v.at, o.shape) || edgeDistance(v.at, o.shape) < 12)!, n = housesOf(p, d.id).length
      expect(Math.min(...p.roads.filter(isMain).map(r => Math.hypot(nearestOn(v.at, r.line)[0] - v.at[0], nearestOn(v.at, r.line)[1] - v.at[1])))).toBeLessThan(2)
      expect(Math.min(...d.shape.flat().map(q => edgeDistance(q, shapeOf(p))))).toBeGreaterThan(20)
      expect(n).toBeGreaterThan(v.houses * 0.55)
      expect(n).toBeLessThan(v.houses * 1.6)
      expect(weave(p).houses.filter(h => h.district === d.id && h.role === 'church')).toHaveLength(1)
    }
    expect(p.villages.map(v => v.houses)).toEqual([24, VILLAGE.usual])
    expect(own.some(d => d.name === 'Elm End')).toBe(true)
  })
  it('do not count as houses of the town, and the report knows them', () => {
    const r = report(p, weave(p))
    expect(r.districts.filter(d => d.kind === 'village')).toHaveLength(2)
    expect(r.facts.houses).toBeLessThan(weave(p).houses.filter(h => h.role === 'house' && !h.back).length)
  })
  it('have at least one house where the road ends in them', () => {
    for (const seed of [4, 7, 8]) { const q = town({ seed, population: 3000, villages: [{ at: [Math.round(700 * Math.cos(seed)), Math.round(700 * Math.sin(seed))], houses: 6 }] }), d = q.districts.find(o => o.own === 'village')!; expect(housesOf(q, d.id).length, String(seed)).toBeGreaterThan(3) }
  })
  it('come by themselves to a new town with large works, more to a larger one', () => {
    const count = (population: number, more: object = {}) => town({ population, works: true, ...more }).villages.length
    expect(count(1000)).toBe(0)
    expect(count(3000)).toBe(1)
    expect(count(12000)).toBe(2)
    expect(count(12000, { villages: [] })).toBe(0)
    expect(town().villages).toEqual([])
  })
  it('refuse a place at the town', () => { expect(town({ villages: [{ at: [0, 0] }] }).issues.map(i => i.what)).toEqual(['village']) })
  it('are checked', () => { for (const villages of [[{ at: [1, 1], houses: 2 }], [{ houses: 10 }], [{ at: [1, 1], size: 4 }]]) expect(() => readBrief({ villages })).toThrow(BriefError) })
})

describe('editing them', () => {
  const p = town({ works: true })
  it('the first outline writes down the suburbs of the town', () => {
    const before = p.districts.filter(d => d.kind === 'suburb' && !d.own), q = applyEdit(p, { do: 'add', kind: 'suburb' })
    expect(before.length).toBeGreaterThan(0)
    expect(q.brief.suburbs!.length).toBeGreaterThanOrEqual(1)
    const was = before.reduce((s, d) => s + d.area, 0), is = q.districts.filter(d => d.own === 'suburb').reduce((s, d) => s + d.area, 0)
    expect(is / was).toBeGreaterThan(0.8)
    expect(is / was).toBeLessThan(1.25)
    const more = applyEdit(p, { do: 'add', kind: 'suburb', line })
    expect(more.brief.suburbs).toHaveLength(q.brief.suburbs!.length + 1)
    expect(() => applyEdit(q, { do: 'add', kind: 'suburb' })).toThrow(EditError)
  })
  it('a suburb is named, bent, moved and removed', () => {
    let q = applyEdit(town({ suburbs: [] }), { do: 'add', kind: 'suburb', line })
    q = applyEdit(q, { do: 'set', key: 'suburb:0', to: { name: 'Weavers' } })
    q = applyEdit(q, { do: 'move', key: 'suburb:0:1', at: [700, -90] })
    expect(q.brief.suburbs![0]!.line).toContainEqual([700, -90])
    const mark = placesOf(q).find(o => o.key === 'suburb:0')!
    expect([mark.name, mark.closed]).toEqual(['Weavers', true])
    const moved = applyEdit(q, { do: 'move', key: 'suburb:0', at: [mark.at[0], mark.at[1] - 40] })
    expect(moved.brief.suburbs![0]!.line[0]![1]).toBeCloseTo(q.brief.suburbs![0]!.line[0]![1] - 40, 0)
    expect(applyEdit(q, { do: 'remove', key: 'suburb:0' }).brief.suburbs).toEqual([])
    expect(() => applyEdit(q, { do: 'set', key: 'suburb:0', to: { houses: 10 } })).toThrow(EditError)
  })
  it('a village is added, moved, changed and removed, and the town stays as it was', () => {
    const base = town(), count = base.districts.filter(d => !d.own).length
    let q = applyEdit(base, { do: 'add', kind: 'village', at: [600, 420] })
    expect(q.districts.filter(d => !d.own)).toHaveLength(count)
    expect(placesOf(q).find(o => o.key === 'village:0')).toMatchObject({ houses: VILLAGE.usual, removable: true })
    q = applyEdit(q, { do: 'set', key: 'village:0', to: { houses: 30, name: 'Far End' } })
    q = applyEdit(q, { do: 'move', key: 'village:0', at: [520, 520] })
    expect(q.brief.villages).toEqual([{ at: [520, 520], houses: 30, name: 'Far End' }])
    expect(applyEdit(q, { do: 'remove', key: 'village:0' }).brief.villages).toEqual([])
    expect(() => applyEdit(q, { do: 'move', key: 'village:0', at: [0, 0] })).toThrow(EditError)
  })
})
