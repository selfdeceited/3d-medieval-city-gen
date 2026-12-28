import { describe, expect, it } from 'vitest'
import type { Pt } from '../../src/core/geom.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { buildPlan } from '../../src/plan/plan.ts'
import { inShape, lengthOf } from '../../src/plan/poly.ts'

/** A coast along the west, the border traced close to it except for one narrow bite. */
const sea: Pt[] = [[-2600, -2600], [-260, -2600], [-260, 2600], [-2600, 2600]]
const border: Pt[] = [[-235, -220], [230, -230], [240, 230], [-235, 220], [-235, 30], [-190, 22], [-190, -22], [-235, -30]]
const town = (more: object) => buildPlan(readBrief({ site: 'plain', population: 4000, epochs: 1, castle: false, harbour: false, seed: 3, seas: [sea], outline: [border], ...more }))

describe('walls of a town with a drawn border', () => {
  const p = town({ walls: 'full' })
  it('does not cross itself beside the water', () => {
    expect(p.walls.some(w => w.shore)).toBe(true)
    expect(faults(p)).toEqual([])
  })
  it('goes past a narrow bite in the border beside the water', () => expect(inShape([-215, 0], p.stages.at(-1)!)).toBe(true))
  it('keeps a wide bay', () => {
    const bay: Pt[] = [[-235, -220], [230, -230], [240, 230], [-235, 220], [-235, 90], [-60, 80], [-60, -80], [-235, -90]]
    expect(inShape([-120, 0], town({ walls: 'full', outline: [bay] }).stages.at(-1)!)).toBe(false)
  })
  it('still runs down to the water where the shore has no wall', () => {
    const q = town({ walls: 'land' })
    expect(q.walls.every(w => !w.shore)).toBe(true)
    expect(faults(q)).toEqual([])
  })
})

it('a river drawn a little short of the sea ends in it', () => {
  const bay: Pt[] = [[-700, -300], [-300, -300], [-300, 300], [-700, 300]]
  const p = town({ walls: 'none', seas: [bay], outline: undefined, rivers: [{ width: 12, line: [[1900, 400], [600, 330], [-280, 150]] }] })
  const line = p.site.rivers[0]!.line
  expect(Math.min(...line.map(q => q[0]))).toBeGreaterThan(-420)
  expect(lengthOf(line)).toBeGreaterThan(800)
})

it('takes as many buildings, squares and hills as a large map of a city names', () => {
  const at = (n: number): Pt[] => Array.from({ length: n }, (_, i) => [(i % 10) * 60 - 270, Math.floor(i / 10) * 60 - 150])
  const b = readBrief({ halls: at(60).map(q => ({ at: q, size: [20, 20] })), hills: at(16).map(q => ({ at: q, radius: 60, height: 5 })), squares: at(20).map(([x, y]) => [[x, y], [x + 20, y], [x + 20, y + 20], [x, y + 20]]) })
  expect([b.halls!.length, b.hills!.length, b.squares!.length]).toEqual([60, 16, 20])
  expect(() => readBrief({ halls: at(61).map(q => ({ at: q, size: [20, 20] })) })).toThrow()
})
