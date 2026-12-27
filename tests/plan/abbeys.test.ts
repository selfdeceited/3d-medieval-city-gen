import { describe, expect, it } from 'vitest'
import { dist } from '../../src/core/geom.ts'
import { isAbbey } from '../../src/core/halls.ts'
import { interpret } from '../../src/core/interpret.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { BriefError, readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { applyEdit, placesOf, settle } from '../../src/plan/edit.ts'
import { flaws, weave } from '../../src/plan/fabric.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan, type Plan } from '../../src/plan/plan.ts'
import { band, areaOf, common, inShape } from '../../src/plan/poly.ts'
import { widthOf } from '../../src/plan/roads.ts'

const sound = (p: Plan) => { const w = weave(p); expect(faults(p)).toEqual([]); expect(flaws(p, w)).toEqual([]); return w }
const abbeys = (p: Plan) => p.halls.filter(isAbbey)

describe('a big town with a monastery of its own', () => {
  const wish = { site: 'plain', population: 8000, seed: 5, epochs: 1, works: true }, p = buildPlan(readBrief(wish))
  it('gets one away from the market, on ground of its own', () => {
    const [a] = abbeys(p)
    expect([abbeys(p).length, a!.name]).toEqual([1, 'Монастырь'])
    expect(dist(a!.at, p.market.length ? p.market[0]! : [0, 0])).toBeGreaterThan(90)
    const w = sound(p), inside = w.houses.reduce((s, h) => s + areaOf(common([h.ring], [a!.ring])), 0), driven = p.roads.reduce((s, r) => s + areaOf(common([a!.ring], band(r.line, widthOf(r) - 1))), 0)
    expect([inside < 1, driven < 1]).toEqual([true, true])
  })
  it('writes it down like one that was drawn, and it can be taken away', () => {
    expect([p.brief.works, p.brief.halls!.filter(isAbbey).length, placesOf(p).filter(o => o.form !== 'barracks').filter(o => o.kind === 'hall').length]).toEqual([undefined, 1, 1])
    const q = buildPlan(settle(p))
    expect([q.halls, q.roads, q.districts]).toEqual([p.halls, p.roads, p.districts])
    const r = applyEdit(p, { do: 'remove', key: 'hall:0' })
    expect([abbeys(r).length, abbeys(buildPlan(settle(r))).length]).toEqual([0, 0])
  })
  it('is the same from its draft when a road pushed it aside', () => {
    const q = buildPlan(readBrief({ site: 'ford', population: 10000, seed: 5046, epochs: 2, walls: 'land', works: true })), again = buildPlan(settle(q))
    expect([abbeys(q).length, again.halls, again.roads]).toEqual([1, q.halls, q.roads])
  })
  it('comes to the scene', () => { expect(interpret(parseCityText(writeMap(mapOf(p, 'Проба')), 'x')).given!.built!.map(h => h.form)).toContain('abbey') })
  it('leaves other towns alone', () => {
    for (const more of [{ population: 3500 }, { works: false }, { halls: [{ at: p.halls[0]!.at, size: [60, 56], turn: p.halls[0]!.turn, form: 'abbey' }] }]) {
      const q = buildPlan(readBrief({ ...wish, ...more }))
      expect([abbeys(q).length, q.issues.length]).toEqual(['halls' in more ? 1 : 0, 0])
    }
  })
  it('gets a second one when it is great', () => {
    const q = buildPlan(readBrief({ ...wish, population: 16000 }))
    expect(abbeys(q).length).toBe(2)
    expect(dist(abbeys(q)[0]!.at, abbeys(q)[1]!.at)).toBeGreaterThan(0.75 * q.site.R - 1)
  })
})

describe('a monastery that somebody draws', () => {
  const start = { site: 'plain', relief: 'flat', seed: 1000, population: 5000, walls: 'land', castle: false, harbour: false, epochs: 2 }
  it('may stand outside the town, with a road to its gate', () => {
    const p = buildPlan(readBrief({ ...start, halls: [{ at: [-480, -380], size: [80, 70], turn: 45, form: 'abbey' }] })), [a] = abbeys(p), door = [1, 2].map(i => a!.ring[i]!), mid = [(door[0]![0] + door[1]![0]) / 2, (door[0]![1] + door[1]![1]) / 2] as const
    sound(p)
    expect([p.issues, inShape(a!.at, p.stages.at(-1)!)]).toEqual([[], false])
    expect(Math.min(...p.roads.flatMap(r => r.line.map(q => dist(q, mid))))).toBeLessThan(25)
  })
  it('gets room for its yard when a building becomes one', () => {
    const p = buildPlan(readBrief({ ...start, halls: [{ at: [-150, 150], size: [24, 24], name: 'Скит' }] })), q = applyEdit(p, { do: 'set', key: 'hall:0', to: { form: 'abbey' } })
    expect(Math.min(...abbeys(q)[0]!.size)).toBeGreaterThanOrEqual(46)
    expect(() => readBrief({ halls: [{ at: [0, 0], form: 'convent' }] })).toThrow(BriefError)
  })
})
