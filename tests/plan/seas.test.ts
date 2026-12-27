import { describe, expect, it } from 'vitest'
import type { Pt } from '../../src/core/geom.ts'
import { BriefError, readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { applyEdit } from '../../src/plan/edit.ts'
import { buildPlan } from '../../src/plan/plan.ts'

/** A blunt cape towards the south-west, as on a drawn map. */
const sea: Pt[] = [[-4000, 4000], [-400, 4000], [-380, 600], [-330, 200], [-340, -100], [-200, -300], [50, -320], [300, -330], [520, -600], [700, -4000], [-4000, -4000]]
const brief = readBrief({ site: 'cape', facing: 'sw', population: 5000, epochs: 1, seed: 3, seas: [sea], rivers: [{ line: [[1300, 700], [560, 220], [400, -100], [380, -420]], width: 25 }], hills: [{ at: [-250, -40], radius: 200, height: 30 }], pins: [{ what: 'castle', at: [-220, -20] }] })

describe('a sea taken from a map', () => {
  const p = buildPlan(brief), wet = (q: Pt) => p.site.grid.read(p.site.sea, q)
  it('lies where it was drawn', () => {
    for (const q of [[-500, 0], [0, -450], [300, -500]] as Pt[]) expect(wet(q), String(q)).toBeLessThan(0)
    for (const q of [[-200, 0], [0, -200], [0, 400], [600, 200]] as Pt[]) expect(wet(q), String(q)).toBeGreaterThan(0)
    expect(Math.abs(wet([-340, -100]))).toBeLessThan(12)
  })
  it('gives a sound town with its river, castle and a cliff under the castle', () => {
    expect(faults(p)).toEqual([])
    expect(p.castle).toBeTruthy()
    expect(p.site.rivers).toHaveLength(1)
    expect(p.site.grid.read(p.site.cliff, [-335, -60])).toBeGreaterThan(0.5)
  })
  it('stays when a place is moved', () => {
    const next = applyEdit(p, { do: 'town', to: { density: 1.2 } })
    expect(next.site.sea).toEqual(p.site.sea)
  })
  it.each([[[[0, 0], [1, 1]]], ['x'], [[[[0, 0], [1, 1], ['a', 2]]]]])('refuses %j', seas => { expect(() => readBrief({ seas: seas === 'x' ? 'x' : seas })).toThrow(BriefError) })
})
