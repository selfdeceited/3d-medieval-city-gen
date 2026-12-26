import { describe, expect, it } from 'vitest'
import { dist, lineDistance, type Pt } from '../../src/core/geom.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { buildPlan } from '../../src/plan/plan.ts'
import { inShape } from '../../src/plan/poly.ts'

const make = (b: object) => buildPlan(readBrief({ population: 3000, ...b }))
const middle = (r: readonly Pt[]): Pt => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length]

describe('pinned places', () => {
  const pins = (...p: object[]) => ({ pins: p })
  it('hold for every seed', () => {
    for (let seed = 1; seed <= 3; seed++) {
      const at: Pt = [150, 90], p = make({ site: 'hill', seed, ...pins({ what: 'castle', at }) })
      expect(p.issues).toEqual([])
      expect(inShape(at, [p.castle!])).toBe(true)
      const west = make({ site: 'plain', seed, ...pins({ what: 'castle', side: 'w' }, { what: 'market', at: [20, -30] }) }), c = middle(west.castle!)
      expect(c[0] - 20).toBeLessThan(-Math.abs(c[1] + 30) * 0.9)
      expect(dist(middle(west.market), [20, -30])).toBeLessThan(20)
    }
  })
  it('say why they cannot hold', () => {
    const dry = make({ site: 'plain', ...pins({ what: 'harbour', side: 'n' }) })
    expect(dry.harbours).toEqual([])
    expect(dry.issues).toEqual([{ what: 'harbour', hard: true, reason: expect.stringContaining('берега') }])
    const sunk = make({ site: 'cape', facing: 'w', ...pins({ what: 'castle', at: [-560, 0] }) })
    expect(sunk.issues.map(i => i.what)).toEqual(['castle'])
    const sea = make({ site: 'cape', facing: 'w', ...pins({ what: 'entry', side: 'w' }) })
    expect(sea.issues.map(i => i.what)).toEqual(['entry'])
  })
  it('put a road where it was asked', () => {
    const p = make({ site: 'plain', entries: 2, ...pins({ what: 'entry', side: 'ne' }) }), far = p.roads.filter(r => r.kind === 'trade').map(r => r.line[0]!)
    expect(far).toHaveLength(2)
    expect(Math.min(...far.map(([x, y]) => Math.abs(Math.atan2(y, x) - Math.PI / 4)))).toBeLessThan(0.5)
    expect(lineDistance(middle(p.market), p.roads[0]!.line)).toBeLessThan(20)
  })
})
