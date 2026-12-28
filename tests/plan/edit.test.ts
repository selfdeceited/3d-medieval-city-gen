import { describe, expect, it } from 'vitest'
import { dist, lineDistance, type Pt } from '../../src/core/geom.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { drawPlan } from '../../src/plan/draw.ts'
import { applyEdit, placesOf, settle, type Edit } from '../../src/plan/edit.ts'
import { buildPlan, type Plan } from '../../src/plan/plan.ts'
import { walkLine } from '../../src/plan/poly.ts'

const make = (b: object) => { const p = buildPlan(readBrief({ population: 3000, ...b })); return buildPlan(settle(p)) }
const at = (p: Plan, key: string): Pt => placesOf(p).find(o => o.key === key)!.at
/** Keys of places that are not where they were. */
/** A gate stands where the road meets the wall, so it goes with them. */
const moved = (a: Plan, b: Plan) => placesOf(b).filter(o => { const old = placesOf(a).find(q => q.key === o.key); return old && !o.line && o.kind !== 'gate' && dist(old.at, o.at) > 0.01 }).map(o => o.key)

describe('a settled draft', () => {
  it.each<object>([{ site: 'mouth', seed: 3, epochs: 3 }, { site: 'straits', seed: 2, population: 6000 }, { site: 'loop', seed: 5, walls: 'full' }, { site: 'bowl', seed: 8, centres: 4, epochs: 3 }, { site: 'ford', seed: 4, nuclei: [{ kind: 'market' }, { kind: 'planned', apart: true, side: 'n' }] }])('is the same town: %j', b => {
    const p = buildPlan(readBrief(b)), again = buildPlan(settle(p))
    expect(drawPlan(again, { labels: true }), JSON.stringify(b)).toBe(drawPlan(p, { labels: true }))
    expect(settle(again)).toEqual(settle(p))
    // It survives an address.
    expect(readBrief(JSON.parse(JSON.stringify(settle(p))))).toEqual(settle(p))
  })
})

describe('edits', () => {
  const bay = make({ site: 'bay', seed: 11, epochs: 2, population: 6000 })
  it('add a second harbour with its own road', () => {
    const { out, at: first } = bay.harbours[0]!, shore = bay.site.water.flatMap(r => walkLine(r, 20)).filter(p => dist(p, first) > 260 && dist(p, first) < 420 && bay.site.grid.read(bay.site.cliff, p) < 0.1), p = applyEdit(bay, { do: 'add', kind: 'quay', at: shore[0]! })
    expect(out).toBeDefined()
    expect(p.harbours).toHaveLength(2)
    expect(p.harbours[1]!.piers.length).toBeGreaterThan(0)
    expect(dist(p.harbours[1]!.at, shore[0]!)).toBeLessThan(30)
    expect(Math.min(...p.roads.map(r => lineDistance(p.harbours[1]!.at, r.line)))).toBeLessThan(30)
    expect(moved(bay, p)).toEqual([])
    expect(faults(p)).toEqual([])
  })
  it('add a market with a square, change it and take it away', () => {
    const m = at(bay, 'market'), spot: Pt = [m[0] - 230 * Math.cos(bay.site.facing), m[1] - 230 * Math.sin(bay.site.facing)], p = applyEdit(bay, { do: 'add', kind: 'market', at: spot }), key = placesOf(p).filter(o => o.key.startsWith('nucleus')).at(-1)!.key
    expect(p.squares).toHaveLength(1)
    expect(dist(p.squares[0]![0]!, spot)).toBeLessThan(80)
    expect(moved(bay, p)).toEqual([])
    const named = applyEdit(p, { do: 'set', key, to: { name: 'Сенной', share: 0.8 } })
    expect(named.nuclei.at(-1)).toMatchObject({ name: 'Сенной', share: 0.8 })
    // The town is what it was before.
    expect(drawPlan(applyEdit(named, { do: 'remove', key }), { labels: true })).toBe(drawPlan(bay, { labels: true }))
  })
  it('move the market and leave the rest', () => {
    const m = at(bay, 'market'), to: Pt = [Math.round(m[0] - 70 * Math.cos(bay.site.facing)), Math.round(m[1] - 70 * Math.sin(bay.site.facing))], p = applyEdit(bay, { do: 'move', key: 'market', at: to })
    expect(at(p, 'market')).toEqual(to)
    expect(moved(bay, p)).toEqual(['market'])
  })
  it('bend a river but not the hills', () => {
    // The banks rise with the distance to the water, so a metre or two may change; a hill here is over fifty.
    const p = make({ site: 'gorge', seed: 2, population: 5000 }), river = placesOf(p).find(o => o.kind === 'river')!, k = river.line!.map((q, i) => [Math.hypot(...q), i]).sort((a, b) => a[0]! - b[0]!)[0]![1]!, old = river.line![k]!, far = Math.hypot(...old), to: Pt = [Math.round(old[0] * (1 + 60 / far)), Math.round(old[1] * (1 + 60 / far))], q = applyEdit(p, { do: 'move', key: `river:0:${k}`, at: to })
    expect(lineDistance(to, q.site.rivers[0]!.line)).toBeLessThan(1)
    let same = 0, all = 0
    for (let i = 0; i < p.site.grid.size; i += 7) if (Math.min(p.site.bank[i]!, q.site.bank[i]!) > 100) { all++; if (Math.abs(p.site.height[i]! - q.site.height[i]!) < 2) same++ }
    expect(same / all).toBeGreaterThan(0.95)
    // Only the quay and the bridge go along with the river.
    expect(moved(p, q)).toEqual(['harbour:0', 'bridge:0'])
  })
  it('raise a hill and pour a river on a plain', () => {
    const p = make({ site: 'plain', seed: 3 }), R = p.site.R, spot: Pt = [Math.round(1.3 * R), Math.round(1.3 * R)], high = applyEdit(applyEdit(p, { do: 'add', kind: 'hill', at: spot }), { do: 'set', key: 'hill:0', to: { height: 30, radius: 200 } })
    expect(high.site.grid.read(high.site.height, spot) - p.site.grid.read(p.site.height, spot)).toBeCloseTo(30, 0)
    const wet = applyEdit(high, { do: 'add', kind: 'river', line: [[-1.5 * R, -1.1 * R], [0, -1.2 * R], [1.5 * R, -1.1 * R]] })
    expect(wet.site.rivers).toHaveLength(1)
    // It crosses the whole map.
    expect(wet.site.rivers[0]!.line.every((q, i, l) => (i > 0 && i < l.length - 1) || Math.max(Math.abs(q[0]), Math.abs(q[1])) > wet.site.grid.half)).toBe(true)
    expect(applyEdit(wet, { do: 'remove', key: 'river:0' }).site.rivers).toHaveLength(0)
  })
  it('are refused with a reason and change nothing', () => {
    const before = JSON.stringify(settle(bay)), sea: Pt = [Math.round(Math.cos(bay.site.facing) * 1.5 * bay.site.R), Math.round(Math.sin(bay.site.facing) * 1.5 * bay.site.R)], no = (e: Edit, why: RegExp) => expect(() => applyEdit(bay, e)).toThrow(why)
    no({ do: 'move', key: 'castle', at: sea }, /Castle: there is water/)
    no({ do: 'move', key: 'market', at: sea }, /Market: there is water/)
    no({ do: 'add', kind: 'quay', at: [-sea[0], -sea[1]] }, /Harbour: there is no shore nearby/)
    no({ do: 'add', kind: 'quay', at: bay.harbours[0]!.at }, /too close/)
    no({ do: 'add', kind: 'keep', at: [0, 0] }, /already/)
    no({ do: 'remove', key: 'market' }, /without the main market/)
    no({ do: 'remove', key: 'nucleus:77' }, /nucleus:77/)
    no({ do: 'set', key: 'castle', to: { width: 5 } }, /no property width/)
    no({ do: 'town', to: { population: 150000 } }, /no room|has room for/)
    expect(JSON.stringify(settle(bay))).toBe(before)
  })
  it('change the town on the same land', () => {
    const p = applyEdit(bay, { do: 'town', to: { population: 9000 } })
    expect(p.facts.hectares).toBeGreaterThan(bay.facts.hectares * 1.2)
    expect([...p.site.height]).toEqual([...bay.site.height])
  })
})
