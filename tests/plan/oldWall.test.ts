import { describe, expect, it } from 'vitest'
import { dist, lineDistance } from '../../src/core/geom.ts'
import { gateNames } from '../../src/core/gates.ts'
import { interpret } from '../../src/core/interpret.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { WIDTH } from '../../src/plan/roads.ts'
import { readBrief, type Inner } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { applyEdit } from '../../src/plan/edit.ts'
import { weave } from '../../src/plan/fabric.ts'
import { mapOf } from '../../src/plan/map.ts'
import { FOOT } from '../../src/plan/oldWall.ts'
import { buildPlan } from '../../src/plan/plan.ts'
import { crossings, lengthOf } from '../../src/plan/poly.ts'

const town = (inner: Inner | undefined, more: object = {}) => buildPlan(readBrief({ site: 'plain', population: 8000, epochs: 2, walls: 'full', seed: 3, ...(inner ? { inner } : {}), ...more }))

describe('the wall of the old town', () => {
  const whole = town('whole')
  it('is a street unless the brief leaves it standing', () => {
    expect(town(undefined).old).toBeNull()
    expect(town('none').brief.inner).toBeUndefined()
    expect(town('whole', { epochs: 1 }).old).toBeNull()
    expect(town('whole', { walls: 'none' }).old).toBeNull()
  })
  it('stands between the old quarters and the new ones, with gates on the main roads', () => {
    expect(whole.facts.old).toBeGreaterThan(500); expect(whole.old!.gates.length).toBeGreaterThan(1)
    expect(faults(whole)).toEqual([])
    for (const l of whole.old!.lines) for (const r of whole.roads) for (const h of crossings(r.line, l)) expect(Math.min(...whole.old!.gates.map(g => dist(g.at, h.at)))).toBeLessThan(2)
  })
  it('has a street along its foot and no house in it', () => {
    const ring = whole.roads.filter(r => r.kind === 'ring')
    expect(ring.reduce((s, r) => s + lengthOf(r.line), 0)).toBeGreaterThan(0.5 * whole.facts.old!)
    for (const r of ring) for (const q of r.line) for (const l of whole.old!.lines) expect(lineDistance(q, l)).toBeGreaterThan(FOOT + WIDTH.ring / 2 - 2.5)
    for (const h of weave(whole).houses) for (const q of h.ring) for (const l of whole.old!.lines) expect(lineDistance(q, l)).toBeGreaterThan(FOOT - 0.3)
  })
  it('can be left in parts', () => {
    const parts = town('parts')
    expect(parts.facts.old).toBeGreaterThan(60); expect(parts.facts.old).toBeLessThan(0.85 * whole.facts.old!); expect(faults(parts)).toEqual([])
  })
  it('can be built and pulled down in an open draft, where everything else stays', () => {
    const bare = town(undefined), up = applyEdit(bare, { do: 'town', to: { inner: 'whole' } })
    expect(up.facts.old).toBeGreaterThan(500); expect(up.market).toEqual(bare.market); expect(up.walls).toEqual(bare.walls)
    expect(applyEdit(up, { do: 'town', to: { inner: 'none' } }).old).toBeNull()
  })
  it('comes into the scene as a wall of its own that gives no names to the signs', () => {
    const city = interpret(parseCityText(writeMap(mapOf(whole, 'X')), 'x')), inner = city.circuits.find(c => c.inner)!
    expect(inner.gates).toHaveLength(whole.old!.gates.length); expect(inner.spans.length).toBeGreaterThan(5)
    expect(gateNames(city)).toHaveLength(city.circuits.filter(c => c.role === 'city' && !c.inner).flatMap(c => c.gates).length)
  })
  it.each([['bay', 21], ['ford', 22], ['hill', 23], ['loop', 24], ['isle', 25], ['ridges', 26]])('is sound at other sites: %s', (site, seed) => { const p = town('whole', { site, seed, epochs: 3, walls: 'land', works: true }); expect(faults(p)).toEqual([]) })
})
