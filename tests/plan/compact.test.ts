import { describe, expect, it } from 'vitest'
import { hectares, landFor, peopleFor, readBrief, ROOMY } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { settle } from '../../src/plan/edit.ts'
import { flaws, weave } from '../../src/plan/fabric.ts'
import { buildPlan } from '../../src/plan/plan.ts'

const town = (more: object) => { const p = buildPlan(readBrief({ site: 'plain', population: 1000, seed: 11, walls: 'full', castle: true, ...more })); return { p, w: weave(p) } }
const ring = Array.from({ length: 16 }, (_, i) => [Math.round(Math.cos((i * Math.PI) / 8) * 160), Math.round(Math.sin((i * Math.PI) / 8) * 160)])
const halls = Array.from({ length: 12 }, (_, i) => { const a = i * 2.4, l = 136 * Math.sqrt((i + 1) / 13); return { at: [Math.round(Math.cos(a) * l), Math.round(Math.sin(a) * l)], size: [16, 26], name: `H${i}` } })

describe('a compact small town', () => {
  it('has less land and more of it under houses', () => {
    const loose = town({}), tight = town({ compact: true })
    expect(tight.p.facts.hectares).toBeLessThan(0.55 * loose.p.facts.hectares)
    expect(tight.w.facts.built).toBeGreaterThan(1.5 * loose.w.facts.built)
    expect(tight.w.facts.people).toBeLessThan(7)
    expect([...faults(tight.p), ...flaws(tight.p, tight.w)]).toEqual([])
  })
  it('meets the usual norm without a jump', () => {
    expect(landFor({ population: ROOMY, compact: true })).toBeCloseTo(hectares(ROOMY), 6)
    expect(landFor({ population: 30000, compact: true })).toBe(hectares(30000))
    expect(landFor({ population: 1000 })).toBe(hectares(1000))
    for (const population of [400, 1000, 5000, 20000]) expect(peopleFor(landFor({ population, compact: true }), true)).toBeCloseTo(population, 0)
  })
  it('leaves a large town as it is', () => {
    const own = town({ population: 9000 }), same = town({ population: 9000, compact: true })
    expect(same.p.stages).toEqual(own.p.stages)
    expect(same.w.houses).toEqual(own.w.houses)
  })
  it('stays the same as a draft', () => {
    const { p } = town({ compact: true }), b = settle(p)
    expect(b.compact).toBe(true)
    expect(buildPlan(b).stages).toEqual(p.stages)
  })
  it('keeps room for houses between great buildings', () => {
    // One town may differ little, so several are counted together.
    let loose = 0, tight = 0
    for (const seed of [2, 5, 8]) {
      const inside = { population: 1200, seed, castle: false, outline: [ring], halls }, t = town({ ...inside, compact: true })
      expect(t.p.halls).toHaveLength(12)
      loose += town(inside).w.facts.houses
      tight += t.w.facts.houses
    }
    expect(tight).toBeGreaterThan(1.1 * loose)
  })
})
