import { describe, expect, it } from 'vitest'
import { readBrief, SITES } from '../../src/plan/brief.ts'
import { flaws, weave } from '../../src/plan/fabric.ts'
import { buildPlan } from '../../src/plan/plan.ts'

it.each(SITES.map(([s], i) => [s, i] as const))('houses and streets are sound at %s', (site, i) => {
  for (const core of ['lanes', 'grid'] as const) { const p = buildPlan(readBrief({ site, seed: 20 + i, core, epochs: 1 + (i % 3), population: 4000 })); expect(flaws(p, weave(p)), core).toEqual([]) }
})

describe('long houses around yards', () => {
  const town = (courts: number, seed = 5) => buildPlan(readBrief({ site: 'ford', seed, population: 6000, relief: 'flat', courts }))
  it('are not built unless asked for', () => expect(weave(town(0)).houses.some(h => h.homes)).toBe(false))
  it.each([1, 2, 3, 4])('stand free of streets and each other, number %i', seed => {
    const p = town(1, seed), w = weave(p), long = w.houses.filter(h => h.homes)
    expect(flaws(p, w)).toEqual([])
    expect(long.length).toBeGreaterThan(10)
    expect(long.some(h => h.ring.length > 4)).toBe(true)
    expect(w.yards.filter(y => y.closed).length).toBeGreaterThan(5)
  })
})
