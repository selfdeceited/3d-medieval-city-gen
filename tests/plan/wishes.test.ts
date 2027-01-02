import { describe, expect, it } from 'vitest'
import { interpret } from '../../src/core/interpret.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { applyEdit, settle } from '../../src/plan/edit.ts'
import { flaws, weave } from '../../src/plan/fabric.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan, type Plan } from '../../src/plan/plan.ts'

const town = { site: 'ford', population: 8000, seed: 1, epochs: 2, walls: 'land', works: true } as const
const temples = (p: Plan) => weave(p).houses.filter(h => h.role === 'church' || h.role === 'cathedral').length
const sound = (p: Plan) => { expect(faults(p)).toEqual([]); expect(flaws(p, weave(p))).toEqual([]) }

describe('a town without churches', () => {
  it('has neither a cathedral nor parish churches nor a monastery by itself', () => {
    const usual = buildPlan(readBrief(town)), p = buildPlan(readBrief({ ...town, churches: false }))
    expect(temples(usual)).toBeGreaterThan(3)
    expect(usual.halls.some(h => h.form === 'abbey')).toBe(true)
    sound(p)
    expect(temples(p)).toBe(0)
    expect(p.halls.some(h => h.form === 'abbey')).toBe(false)
    expect(interpret(mapOf(p, 'x')).houses.filter(h => h.role === 'church' || h.role === 'cathedral')).toEqual([])
  })
  it('keeps the wish in a draft, and gets them back', () => {
    const p = buildPlan(readBrief(town)), q = applyEdit(p, { do: 'town', to: { churches: false } }), back = applyEdit(q, { do: 'town', to: { churches: true } })
    expect(temples(q)).toBe(0)
    expect(settle(q).churches).toBe(false)
    expect(temples(back)).toBe(temples(p))
    expect(settle(back)).not.toHaveProperty('churches')
  })
})

describe('towers of the town wall', () => {
  it('are as many as asked', () => {
    const [none, few, usual, dense] = (['none', 'few', 'usual', 'dense'] as const).map(towers => { const p = buildPlan(readBrief({ ...town, towers })); sound(p); return p.towers.length }) as [number, number, number, number]
    expect(buildPlan(readBrief(town)).towers).toHaveLength(usual)
    expect(none).toBeLessThan(6)
    expect(few).toBeGreaterThan(none)
    expect(few).toBeLessThan(usual * 0.7)
    expect(dense).toBeGreaterThan(usual * 1.3)
  })
  it('change in an open town, and “as usual” leaves no trace', () => {
    const p = buildPlan(readBrief(town)), q = applyEdit(p, { do: 'town', to: { towers: 'few' } }), back = applyEdit(q, { do: 'town', to: { towers: 'usual' } })
    expect(q.towers.length).toBeLessThan(p.towers.length)
    expect(back.towers).toEqual(p.towers)
    expect(settle(back)).not.toHaveProperty('towers')
  })
})
