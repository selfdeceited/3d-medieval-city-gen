import { describe, expect, it } from 'vitest'
import { dist, lineDistance, type Pt } from '../../src/core/geom.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { drawPlan } from '../../src/plan/draw.ts'
import { applyEdit, EditError, placesOf, settle } from '../../src/plan/edit.ts'
import { weave } from '../../src/plan/fabric.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan, type Plan } from '../../src/plan/plan.ts'
import { band, common, areaOf } from '../../src/plan/poly.ts'
import { wayFault } from '../../src/plan/ways.ts'

const p = applyEdit(buildPlan(readBrief({ site: 'ford', population: 3000, epochs: 1, castle: true, seed: 5 })), { do: 'town', to: {} }), before = weave(p), near = (e: Pt, w: typeof before) => Math.min(...[...p.roads.map(r => r.line), ...w.lanes.filter(l => !l.own).map(l => l.line)].map(l => lineDistance(e, l)))
/** A block with room for a street from one side to the other. */
const line = ((): Pt[] => {
  for (const b of [...before.blocks].sort((a, c) => c.ring.length - a.ring.length)) for (const [i, a] of b.ring.entries()) {
    const c = b.ring[(i + (b.ring.length >> 1)) % b.ring.length]!
    if (b.district.kind !== 'suburb' && dist(a, c) > 45 && dist(a, c) < 90 && !wayFault(p, [a, c]) && near(a, before) < 12 && near(c, before) < 12 && areaOf(common([b.ring], band([a, c], 3))) > 100) return [a, c]
  }
  throw new Error('no block')
})()
const add = (q: Plan, l: readonly Pt[]) => applyEdit(q, { do: 'add', kind: 'street', line: [...l] })

describe('own streets of a plan', () => {
  const q = add(p, line), after = weave(q), own = after.lanes.filter(l => l.own)
  it('lays one more street, joined to its neighbours, and builds no house on it', () => {
    expect(own).toHaveLength(1)
    for (const e of [own[0]!.line[0]!, own[0]!.line.at(-1)!]) expect(near(e, after)).toBeLessThan(1)
    expect(Math.max(...after.houses.map(h => areaOf(common([h.ring], band(own[0]!.line, own[0]!.width - 0.4)))))).toBeLessThan(0.5)
  })
  it('leaves the rest of the town alone', () => {
    const far = (hs: typeof after.houses) => new Set(hs.filter(h => lineDistance(h.ring[0]!, line) > 160).map(h => h.ring.map(r => r.map(v => v.toFixed(1))).join()))
    const a = far(before.houses), b = far(after.houses)
    expect(a.size).toBeGreaterThan(50)
    expect([...a].filter(k => !b.has(k)).length).toBeLessThanOrEqual(a.size * 0.02)
  })
  it('has a key, a width and points that move', () => {
    const o = placesOf(q).find(o => o.kind === 'street')!
    expect(o).toMatchObject({ key: 'street:0', width: 3.5, removable: true })
    const wide = applyEdit(q, { do: 'set', key: 'street:0', to: { width: 6 } })
    expect(weave(wide).lanes.find(l => l.own)!.width).toBe(6)
    expect(mapOf(wide, 'x').given.lanes.some(l => l.width === 6 && !l.foot)).toBe(true)
    const mid: Pt = [(line[0]![0] + line[1]![0]) / 2 + 4, (line[0]![1] + line[1]![1]) / 2]
    const bent = applyEdit(q, { do: 'move', key: 'street:0:0.5', at: mid })
    expect(placesOf(bent).find(o => o.kind === 'street')!.line).toHaveLength(3)
    expect(settle(applyEdit(bent, { do: 'remove', key: 'street:0' })).ways).toBeUndefined()
  })
  it('stays after other edits and is drawn', () => {
    const more = applyEdit(q, { do: 'town', to: { density: 0.8 } })
    expect(weave(more).lanes.filter(l => l.own)).toHaveLength(1)
    expect(drawPlan(q, { labels: true, fabric: after })).not.toBe(drawPlan(p, { labels: true, fabric: before }))
    expect(readBrief(JSON.parse(JSON.stringify(settle(q))))).toEqual(settle(q))
  })
  it('says why a street cannot go somewhere', () => {
    const w = p.walls[0]!.line, m = w[w.length >> 1]!, c = p.market[0]!, to: Pt = [m[0] + (m[0] - c[0]) * 0.3, m[1] + (m[1] - c[1]) * 0.3]
    expect(() => add(p, [c, to])).toThrow(EditError)
    const r = p.site.rivers[0]!.line, k = r.reduce((b, s, i) => (dist(s, c) < dist(r[b]!, c) ? i : b), 0)
    expect(() => add(p, [r[k]!, r[Math.min(r.length - 1, k + 4)]!])).toThrow(/water|wall|castle/)
    expect(() => add(p, [c, [c[0] + 2, c[1]]])).toThrow(/short/)
    expect(() => applyEdit(p, { do: 'add', kind: 'street' })).toThrow(/line/)
    expect(() => applyEdit(q, { do: 'set', key: 'street:0', to: { stage: 1 } })).toThrow(/width/)
    expect(() => applyEdit(q, { do: 'remove', key: 'street:4' })).toThrow(EditError)
  })
})
