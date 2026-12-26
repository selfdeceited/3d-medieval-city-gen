import { describe, expect, it } from 'vitest'
import { readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { measure, measurePlan } from '../../src/plan/measure.ts'
import { buildPlan } from '../../src/plan/plan.ts'
import { TOWNS } from '../../src/plan/towns.ts'

it('measures an outline without units', () => {
  const box = (x: number, y: number, w: number, h: number) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] as const
  const m = measure({ stages: [[box(0, 0, 100, 100)], [box(0, 0, 400, 100)]], water: [box(200, -500, 100, 1000)], nuclei: [[50, 50], [350, 50]] })
  expect(m).toMatchObject({ parts: 2, nuclei: 2 })
  expect(m.main).toBeCloseTo(2 / 3)
  expect(m.core).toBeCloseTo(1 / 3)
  expect(m.full).toBeCloseTo(0.75)
  expect(measure({ stages: [[box(0, 0, 400, 100)]], water: [], nuclei: [[0, 0]] }).long).toBeCloseTo(4)
})

// The whole comparison with ranges is printed by tools/towns.ts.
describe('briefs after real towns', () => {
  for (const t of TOWNS) it(t.name, () => {
    const p = buildPlan(readBrief({ ...t.brief, population: Math.min(30000, t.brief.population), seed: 2 })), m = measurePlan(p)
    expect(faults(p)).toEqual([])
    expect(m.nuclei).toBe(t.real.nuclei)
    expect(Math.abs(m.parts - t.real.parts)).toBeLessThanOrEqual(1)
  })
})
