import { describe, expect, it } from 'vitest'
import { add, dist, dot, lineDistance, pointInRing, scale, signedArea, sub, unit, type Pt } from '../../src/core/geom.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { applyEdit, settle } from '../../src/plan/edit.ts'
import { flaws, weave } from '../../src/plan/fabric.ts'
import { boxOf, isWedge, standing } from '../../src/plan/faces.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan, type Plan } from '../../src/plan/plan.ts'
import { areaOf, band, common, crossings, walkLine } from '../../src/plan/poly.ts'

const make = (b: object) => buildPlan(readBrief({ population: 4000, ...b }))
/** The town from a report: a castle beside the main street, on a slope over a river. */
const REPORT = { site: 'gorge', seed: 7622, facing: 's', widths: [50], entries: 5, density: 1.4, nuclei: [{ kind: 'market' }, { kind: 'springs', at: [49.56, -159.31] }, { kind: 'abbey', at: [-34, 300.2] }, { kind: 'castle', at: [77, 290] }] }
const wayOf = (p: Plan) => p.roads.find(r => r.kind === 'castle')!.line

describe('the way out of the castle', () => {
  it('is free of houses and fences', () => {
    for (const b of [REPORT, { site: 'plain', seed: 1 }, { site: 'bay', seed: 2, epochs: 3 }, { site: 'hill', seed: 3, population: 9000 }, { site: 'fork', seed: 4, density: 1.8 }]) {
      const p = make(b), w = weave(p), m = mapOf(p, '', w), { at, out } = p.castleGate!, court = band([add(at, out), add(at, scale(out, 15))], 7), road = band(wayOf(p), 4)
      const name = `${b.site} ${b.seed}`
      expect([...faults(p), ...flaws(p, w)], name).toEqual([])
      for (const h of w.houses) if (h.role !== 'castle') expect(areaOf(common([h.ring], court)) + areaOf(common([h.ring], road)), name).toBeLessThan(0.5)
      for (const f of m.given.fences) expect(walkLine(f.pts, 1).some(q => lineDistance(q, wayOf(p)) < 2.5), name).toBe(false)
    }
  })
  it('starts in the gate, straight, and never comes back through the wall', () => {
    for (let seed = 1; seed < 7; seed++) {
      const p = make({ site: 'ford', seed }), line = wayOf(p), { at, out, side } = p.castleGate!, a = p.castle![side]!, b = p.castle![(side + 1) % p.castle!.length]!
      expect(lineDistance(at, [a, b])).toBeLessThan(0.01)
      expect(lineDistance(at, line)).toBeLessThan(0.1)
      expect(Math.abs(dot(out, unit(sub(b, a))))).toBeLessThan(1e-9)
      expect(pointInRing(add(at, scale(out, 3)), p.castle!)).toBe(false)
      expect(dot(unit(sub(line[1]!, line[0]!)), out)).toBeGreaterThan(0.999)
      expect(crossings(line, p.castle!, true)).toHaveLength(1)
      const gate = mapOf(p, '').given.circuits.find(c => c.role === 'citadel')!.gates[0]!
      expect(dist(gate.pos, at)).toBeLessThan(0.01)
    }
  })
  it('is there after the castle has moved', () => {
    const p = settle(make({ site: 'plain', seed: 5 })), q = applyEdit(buildPlan(p), { do: 'move', key: 'castle', at: [-150, 160] })
    expect(faults(q)).toEqual([])
    expect(flaws(q, weave(q))).toEqual([])
  })
})

describe('houses on crooked lots', () => {
  it('are no wedges', () => {
    for (const b of [REPORT, { site: 'loop', seed: 8, epochs: 3 }]) { const homes = weave(make(b)).houses.filter(h => h.role === 'house'); expect(homes.filter(h => isWedge(h.ring)).length).toBeLessThanOrEqual(0.01 * homes.length) }
  })
  it('stand on the street with the largest rectangle that fits', () => {
    const lot: Pt[] = [[0, 0], [20, 0], [0, 20]], r = standing(lot, [0, 0], [1, 0], [13, 13])!, b = boxOf(r)
    expect(signedArea(r)).toBeCloseTo(b.long * b.wide, 3)
    expect(signedArea(r)).toBeGreaterThan(90)
    expect(r.every(q => q[0] + q[1] <= 20.1 && q[0] >= -0.1 && q[1] >= 0)).toBe(true)
    expect(standing([[0, 0], [30, 0], [30, 2]], [0, 0], [1, 0], [13, 13])).toBeNull()
  })
})
