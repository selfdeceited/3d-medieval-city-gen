import { describe, expect, it } from 'vitest'
import { dist, lineDistance, signedArea, type Pt } from '../../src/core/geom.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { drawPlan } from '../../src/plan/draw.ts'
import { applyEdit, placesOf, settle } from '../../src/plan/edit.ts'
import { weave } from '../../src/plan/fabric.ts'
import { buildPlan, type Plan } from '../../src/plan/plan.ts'
import { walkLine } from '../../src/plan/poly.ts'

const make = (b: object) => { const p = buildPlan(readBrief({ population: 3000, ...b })); return buildPlan(settle(p)) }
const at = (p: Plan, key: string): Pt => placesOf(p).find(o => o.key === key)!.at
/** Keys of places that are not where they were. */
/** A gate stands where the road meets the wall, so it goes with them. */
const moved = (a: Plan, b: Plan) => placesOf(b).filter(o => { const old = placesOf(a).find(q => q.key === o.key); return old && !o.line && o.kind !== 'gate' && dist(old.at, o.at) > 0.01 }).map(o => o.key)

describe('edits of bridges and districts', () => {
  it('put a bridge where it is wanted, with roads on both banks', () => {
    const p = make({ site: 'ford', seed: 12, population: 6000 }), old = p.bridges.length, line = walkLine(p.site.rivers[0]!.line, 10), m = at(p, 'market'), far = line.filter(q => placesOf(p).every(o => o.kind !== 'bridge' || dist(o.at, q) > 150)).sort((a, b) => dist(a, m) - dist(b, m))[0]!
    const q = applyEdit(p, { do: 'add', kind: 'bridge', at: [far[0] + 15, far[1]] }), added = placesOf(q).filter(o => o.kind === 'bridge').at(-1)!, middle = (b: (typeof q.bridges)[number]): Pt => [(b.line[0][0] + b.line[1][0]) / 2, (b.line[0][1] + b.line[1][1]) / 2], mine = q.bridges.find(b => dist(middle(b), added.at) < 15)!
    expect(q.bridges).toHaveLength(old + 1)
    expect(dist(added.at, far)).toBeLessThan(25)
    for (const e of mine.line) { expect(q.site.grid.read(q.site.bank, e)).toBeGreaterThan(0); expect(Math.min(...q.roads.map(r => lineDistance(e, r.line)))).toBeLessThan(2) }
    expect(faults(q)).toEqual([])
    expect(moved(p, q).filter(k => !k.startsWith('bridge'))).toEqual([])
    expect(drawPlan(buildPlan(settle(q)), { labels: true })).toBe(drawPlan(q, { labels: true }))
    expect(applyEdit(q, { do: 'set', key: added.key, to: { width: 16 } }).bridges.some(b => b.width === 16)).toBe(true)
    expect(applyEdit(q, { do: 'remove', key: added.key }).bridges).toHaveLength(old)
    expect(() => applyEdit(q, { do: 'add', kind: 'bridge', at: added.at })).toThrow(/closer than 60 m/)
    expect(() => applyEdit(q, { do: 'add', kind: 'bridge', at: [far[0] + 400, far[1] + 400] })).toThrow(/neither a river/)
  })
  it('do not take away the only bridge to a place', () => {
    const p = make({ site: 'twin', seed: 3, population: 6000 }), keys = placesOf(p).filter(o => o.kind === 'bridge').map(o => o.key)
    expect(keys).toHaveLength(1)
    expect(() => applyEdit(p, { do: 'remove', key: keys[0]! })).toThrow(/cannot be reached without a bridge/)
  })
  it('keep the bridges on a river that moves', () => {
    const p = make({ site: 'ford', seed: 12, population: 4000 }), wide = applyEdit(p, { do: 'set', key: 'bridge:0', to: { width: 12 } }), river = placesOf(wide).find(o => o.kind === 'river')!, m = at(wide, 'market'), k = river.line!.map((q, i) => [dist(q, m), i] as const).sort((a, b) => a[0] - b[0])[0]![1], c = river.line![k]!, d = dist(c, m)
    const q = applyEdit(wide, { do: 'move', key: `river:0:${k}`, at: [Math.round(c[0] + ((c[0] - m[0]) / d) * 40), Math.round(c[1] + ((c[1] - m[1]) / d) * 40)] })
    expect(q.bridges.length).toBe(q.brief.bridges!.length)
    for (const b of placesOf(q).filter(o => o.kind === 'bridge')) expect(lineDistance(b.at, q.site.rivers[0]!.line)).toBeLessThan(1)
  })
  it('change the density of one district', () => {
    const bay = make({ site: 'bay', seed: 11, epochs: 2, population: 6000 }), d = bay.districts.find(o => o.kind === 'new')!, q = applyEdit(bay, { do: 'set', key: `district:${d.id}`, to: { density: 2 } }), a = weave(bay), b = weave(q), of = (w: typeof a, mine: boolean) => w.houses.filter(h => h.role === 'house' && (h.district === d.id) === mine), land = (l: ReturnType<typeof of>) => l.reduce((s, h) => s + signedArea(h.ring), 0)
    expect(of(b, false)).toEqual(of(a, false))
    expect(land(of(b, true))).toBeGreaterThan(1.4 * land(of(a, true)))
    // The town may change around it, the district keeps what it was given.
    const loose = applyEdit(q, { do: 'town', to: { density: 0.5 } })
    expect(of(weave(loose), true)).toEqual(of(b, true))
    expect(weave(applyEdit(q, { do: 'set', key: `district:${d.id}`, to: { density: null } })).houses).toEqual(a.houses)
    expect(() => applyEdit(bay, { do: 'remove', key: `district:${d.id}` })).toThrow(/name, density/)
  })
})
