import { describe, expect, it } from 'vitest'
import { lineDistance } from '../../src/core/geom.ts'
import { interpret } from '../../src/core/interpret.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { applyEdit } from '../../src/plan/edit.ts'
import { flaws, weave } from '../../src/plan/fabric.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan } from '../../src/plan/plan.ts'

const start = { site: 'ford', population: 8000, seed: 1, epochs: 2, walls: 'land' }

describe('ditches of a town', () => {
  const p = buildPlan(readBrief({ ...start, moats: 'all' })), w = weave(p)
  it('runs outside the wall and around the castle, clear of roads and houses', () => {
    expect(faults(p)).toEqual([])
    expect(flaws(p, w)).toEqual([])
    expect(p.moats.some(m => m.castle) && p.moats.some(m => !m.castle)).toBe(true)
    for (const m of p.moats) for (const h of w.houses) for (const q of h.ring) expect(lineDistance(q, m.line)).toBeGreaterThan(m.width / 2)
  })
  it('has a bridge at every gate that it passes', () => {
    for (const g of p.gates) if (p.moats.some(m => lineDistance(g.at, m.line) < 20)) expect(Math.min(...p.draws.map(d => lineDistance(g.at, d.line)))).toBeLessThan(25)
    expect(p.draws.length).toBeGreaterThan(2)
  })
  it('comes to the scene', () => {
    const c = interpret(parseCityText(writeMap(mapOf(p, 'Проба')), 'x'))
    expect(c.given!.moats).toHaveLength(p.moats.length)
    expect(c.bridges.filter(b => b.kind === 'draw')).toHaveLength(p.draws.length)
  })
  it('is there only when asked for, and goes away again', () => {
    expect(buildPlan(readBrief(start)).moats).toEqual([])
    expect(applyEdit(p, { do: 'town', to: { moats: 'none' } }).moats).toEqual([])
    expect(applyEdit(p, { do: 'town', to: { moats: 'castle' } }).moats.every(m => m.castle)).toBe(true)
  })
})

describe('barracks and arsenal', () => {
  it('come by themselves to a walled town and stay in its draft', () => {
    const p = buildPlan(readBrief({ ...start, site: 'bay', population: 24000, seed: 5, works: true })), forms = p.halls.map(h => h.form)
    expect(forms).toContain('barracks')
    expect(forms).toContain('arsenal')
    expect(faults(p)).toEqual([])
    const q = buildPlan(readBrief(p.brief))
    expect(q.halls.map(h => h.at)).toEqual(p.halls.map(h => h.at))
    expect(q.moats).toEqual(p.moats)
  })
  it('get the room they need when set by hand', () => {
    const p = applyEdit(buildPlan(readBrief(start)), { do: 'add', kind: 'hall', at: [-114, -48], hall: { form: 'barracks' } })
    expect(p.halls[0]!.size).toEqual([50, 46])
  })
})
