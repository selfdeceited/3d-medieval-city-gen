import { expect, it } from 'vitest'
import { readBrief, SITES } from '../../src/plan/brief.ts'
import { flaws, weave } from '../../src/plan/fabric.ts'
import { buildPlan } from '../../src/plan/plan.ts'

it.each(SITES.map(([s], i) => [s, i] as const))('houses and streets are sound at %s', (site, i) => {
  for (const core of ['lanes', 'grid'] as const) { const p = buildPlan(readBrief({ site, seed: 20 + i, core, epochs: 1 + (i % 3), population: 4000 })); expect(flaws(p, weave(p)), core).toEqual([]) }
})
