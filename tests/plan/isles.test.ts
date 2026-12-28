import { describe, expect, it } from 'vitest'
import { dist, inWater, type Pt } from '../../src/core/geom.ts'
import { readMap, writeMap } from '../../src/core/ownMap.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { drawPlan } from '../../src/plan/draw.ts'
import { applyEdit, placesOf, settle } from '../../src/plan/edit.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan, type Plan } from '../../src/plan/plan.ts'

const make = (b: object) => buildPlan(readBrief({ population: 4000, ...b })), again = (p: Plan) => buildPlan(settle(p)), text = (p: Plan) => drawPlan(p, { labels: true })
const landAt = (p: Plan, q: Pt) => p.site.shores[p.site.grid.near(q)]!, partAt = (p: Plan, q: Pt) => p.site.parts[p.site.grid.near(q)]!

describe('islands', () => {
  it('hold a town that the mainland reaches by a bridge or a boat', () => {
    for (let seed = 1; seed < 5; seed++) for (const own of [{}, { bridges: [] }]) {
      const p = make({ site: 'isle', seed, ...own }), isle = p.site.isles[0]!
      expect(faults(p)).toEqual([])
      expect(landAt(p, p.anchors.market)).toBe(isle.land)
      expect(p.anchors.entries.every(q => landAt(p, q) !== isle.land)).toBe(true)
      // Nothing of it touches the edge of the map.
      const { grid: g, shores } = p.site
      expect(shores.every((l, k) => l !== isle.land || Math.max(...g.at(k).map(Math.abs)) < g.half - g.cell)).toBe(true)
      expect(p.bridges.length + p.ferries.length).toBeGreaterThan(0)
      if ('bridges' in own) expect([p.bridges.length, p.ferries.length]).toEqual([0, 1])
      expect(text(again(p))).toBe(text(p))
    }
  })
  it('part a river in two arms with bridges to both banks', () => {
    const p = make({ site: 'ait', seed: 4, population: 8000 })
    expect(p.site.courses).toHaveLength(1)
    expect(p.site.rivers).toHaveLength(2)
    expect(partAt(p, p.anchors.market)).toBe(p.site.isles[0]!.land)
    const reached = new Set(p.bridges.flatMap(b => b.line.map(q => partAt(p, q))))
    expect(reached.size).toBe(3)
    expect(faults(p)).toEqual([])
    expect(text(again(p))).toBe(text(p))
  })
  it('carry the castle', () => {
    for (const site of ['bay', 'ford']) {
      const p = make({ site, seed: 6, isles: [{ castle: true }] }), isle = p.site.isles[0]!
      expect(faults(p)).toEqual([])
      expect(dist(p.anchors.castle!.at, isle.at)).toBeLessThan(1)
      expect(p.castle!.every(q => (isle.river < 0 ? landAt : partAt)(p, q) === isle.land)).toBe(true)
      expect(p.bridges.length + p.ferries.length).toBeGreaterThan(0)
    }
  })
  it('say why there is no place for them', () => {
    expect(make({ site: 'plain', seed: 2, isles: [{ at: [0, 0] }] }).issues).toContainEqual({ what: 'isle', reason: 'there is no water nearby.', hard: true })
    expect(() => readBrief({ isles: [{ size: 3 }] })).toThrow(/isles\[0\]\.size/)
  })
  it('can be added, moved with everything on them, resized and removed', () => {
    const p = again(make({ site: 'bay', seed: 6 })), out = [Math.cos(p.site.facing), Math.sin(p.site.facing)] as const, at = (t: number): Pt => [out[0] * t, out[1] * t]
    let t = 0
    while (p.site.grid.read(p.site.sea, at(t)) > -120) t += 10
    const a = applyEdit(p, { do: 'add', kind: 'isle', at: at(t) }), b = applyEdit(a, { do: 'move', key: 'castle', at: at(t) }), others = (x: Plan) => [x.anchors.market, ...x.anchors.entries]
    expect(landAt(b, b.anchors.castle!.at)).toBe(b.site.isles[0]!.land)
    expect(faults(b)).toEqual([])
    expect(others(b)).toEqual(others(p))
    // Too far for a bridge, so a boat goes there.
    const far = applyEdit(b, { do: 'move', key: 'isle:0', at: [placesOf(b).find(o => o.key === 'isle:0')!.at[0] + out[0] * 260, placesOf(b).find(o => o.key === 'isle:0')!.at[1] + out[1] * 260] })
    expect(far.ferries).toHaveLength(1)
    expect(faults(far)).toEqual([])
    const mark = placesOf(b).find(o => o.key === 'isle:0')!, c = applyEdit(b, { do: 'move', key: 'isle:0', at: [mark.at[0] + out[0] * 60, mark.at[1] + out[1] * 60] })
    expect(dist(c.anchors.castle!.at, b.anchors.castle!.at)).toBeCloseTo(60, 3)
    expect(landAt(c, c.anchors.castle!.at)).toBe(c.site.isles[0]!.land)
    expect(others(c)).toEqual(others(p))
    expect(applyEdit(c, { do: 'set', key: 'isle:0', to: { radius: 140 } }).site.isles[0]!.radius).toBe(140)
    expect(() => applyEdit(c, { do: 'remove', key: 'isle:0' })).toThrow(/On the island there are: Castle/)
    expect(text(applyEdit(a, { do: 'remove', key: 'isle:0' }))).toBe(text(p))
  })
  it('stay dry land inside the sea of a saved map', () => {
    const p = make({ site: 'isle', seed: 3 }), map = readMap(JSON.parse(writeMap(mapOf(p, 'x'))), 'x', r => { throw new Error(r) }), isle = p.site.isles[0]!
    expect(inWater(isle.at, map.water)).toBe(false)
    expect(inWater([isle.at[0] + Math.cos(p.site.facing) * isle.radius * 1.5, isle.at[1] + Math.sin(p.site.facing) * isle.radius * 1.5], map.water)).toBe(true)
  })
})
