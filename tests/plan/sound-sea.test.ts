import { describe, expect, it } from 'vitest'
import { readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { buildPlan } from '../../src/plan/plan.ts'

// Hundreds of seeds are checked by tools/plans.ts.
describe('plans have no faults', () => {
  for (const site of ['bay', 'cape', 'mouth', 'straits', 'loop', 'gorge']) it(site, () => {
    for (let i = 0; i < 4; i++) {
      const b = { site, seed: 300 + i, population: [500, 2000, 10000, 3000][i % 4], epochs: 1 + (i % 3), walls: ['land', 'full', 'none'][i % 3] }
      expect(faults(buildPlan(readBrief(b))), JSON.stringify(b)).toEqual([])
    }
  })
})
