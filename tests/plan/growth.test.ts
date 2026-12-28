import { describe, expect, it } from 'vitest'
import { dist, type Pt } from '../../src/core/geom.ts'
import { landOf, readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { buildPlan } from '../../src/plan/plan.ts'
import { areaOf, cut, pieces } from '../../src/plan/poly.ts'

const make = (b: object) => buildPlan(readBrief({ population: 5000, ...b }))

describe('dominants', () => {
  it('change one at a time', () => {
    expect(landOf(readBrief({ site: 'gorge', relief: 'hill' }))).toEqual({ sea: 'none', river: 'ford', relief: 'hill', springs: true })
    expect(() => readBrief({ sea: 'lake' })).toThrow(/sea.*lake.*bay/)
  })
  it('bring a river to the sea beside a harbour town', () => {
    for (let seed = 1; seed <= 3; seed++) {
      const p = make({ site: 'mouth', seed }), { grid: g, sea, rivers, R } = p.site, end = rivers[0]!.line.at(-1)!
      expect(g.read(sea, end)).toBeLessThan(0)
      expect(Math.min(...rivers[0]!.line.map(q => Math.hypot(...q)))).toBeLessThan(R)
      expect(p.harbours).toHaveLength(1)
      expect(faults(p)).toEqual([])
    }
  })
})

describe('centres', () => {
  it('stand on both banks of a wide river with a bridge between', () => {
    const p = make({ site: 'twin', seed: 4 }), parts = pieces(cut(p.stages.at(-1)!, p.site.water)).map(areaOf).sort((a, b) => b - a)
    expect(p.nuclei.length).toBeGreaterThan(1)
    expect(parts[1]! / parts[0]!).toBeGreaterThan(0.1)
    expect(p.bridges.length).toBeGreaterThan(0)
  })
  it('need a boat over a strait', () => {
    const p = make({ site: 'straits', seed: 2 }), over = p.nuclei.filter(n => n.overseas)
    expect(over).toHaveLength(2)
    expect(p.ferries).toHaveLength(2)
    expect(p.bridges).toHaveLength(0)
  })
  it('are exactly those of the brief', () => {
    const p = make({ site: 'ford', epochs: 3, nuclei: [{ kind: 'market' }, { kind: 'abbey', name: 'Скит', side: 'n' }, { kind: 'planned', stage: 3 }, { kind: 'harbour' }], harbour: false })
    expect(p.nuclei.map(n => [n.name, n.stage])).toEqual([['Marketplace', 1], ['Скит', 1], ['Planned new town', 3]])
    expect(p.issues).toEqual([{ what: 'harbour', hard: true, reason: 'the city has no harbour.' }])
    expect(make({ site: 'plain', centres: 1 }).nuclei).toHaveLength(1)
    expect(make({ site: 'plain', centres: 4, epochs: 3 }).nuclei).toHaveLength(4)
    expect(() => readBrief({ nuclei: [{ kind: 'abbey' }] })).toThrow(/nuclei\[0\].*market/)
    expect(() => readBrief({ nuclei: [{ kind: 'market' }, { kind: 'mall' }] })).toThrow(/nuclei\[1\]\.kind.*mall/)
  })
  it('take the place they are given', () => {
    const at: Pt = [330, 120], p = make({ site: 'plain', nuclei: [{ kind: 'market' }, { kind: 'planned', at }] })
    expect(dist(p.nuclei[1]!.at, at)).toBe(0)
  })
})

it('the old core has smaller quarters than the new town', () => {
  let less = 0, all = 0
  for (const site of ['plain', 'ford', 'bay', 'straits', 'bowl']) {
    const p = make({ site, seed: 21, population: 12000, epochs: 2 }), mean = (stage: number) => { const d = p.districts.filter(o => o.stage === stage && o.kind !== 'suburb'); return d.reduce((s, o) => s + o.area, 0) / d.length }
    all++
    if (mean(0) < 0.7 * mean(1)) less++
  }
  expect(less).toBe(all)
})
