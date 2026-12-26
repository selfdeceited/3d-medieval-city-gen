import { describe, expect, it } from 'vitest'
import type { Pt } from '../../src/core/geom.ts'
import { BriefError, hectares, readBrief, SITES } from '../../src/plan/brief.ts'
import { drawPlan } from '../../src/plan/draw.ts'
import { buildPlan } from '../../src/plan/plan.ts'

const make = (b: object) => buildPlan(readBrief({ population: 3000, ...b }))
const middle = (r: readonly Pt[]): Pt => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length]

describe('brief', () => {
  it('names the wrong field and what is allowed', () => {
    expect(() => readBrief({ site: 'moon' })).toThrow(/site.*moon.*plain, ford/)
    expect(() => readBrief({ population: -5 })).toThrow(/population.*200/)
    expect(() => readBrief({ pins: [{ what: 'castle' }] })).toThrow(/pins\[0\].*at или side/)
    expect(() => readBrief({ pins: [{ what: 'inn', side: 'n' }] })).toThrow(/pins\[0\]\.what/)
    expect(() => readBrief({ towers: 3 })).toThrow(/towers.*неизвестно/)
    expect(() => readBrief(null)).toThrow(BriefError)
  })
})

describe('plan', () => {
  it('is the same for the same brief and different for another seed', () => {
    const text = (seed: number) => drawPlan(make({ site: 'bay', seed }), { labels: true })
    expect(text(5)).toBe(text(5))
    expect(text(5)).not.toBe(text(6))
  })
  it('covers the area of a real town of ten thousand', () => {
    const norm = hectares(10000)
    expect(norm).toBeCloseTo(85.5, 0)
    for (const [site] of SITES) expect(Math.abs(make({ site, population: 10000, seed: 3 }).facts.hectares / norm - 1)).toBeLessThan(0.25)
  })
  it('puts a cape into the sea with the castle on the high cliff', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const p = make({ site: 'cape', seed, population: 8000 }), { grid: g, sea, height, R } = p.site, c = middle(p.castle!)
      const sides = [0, 1, 2, 3, 4, 5, 6, 7].filter(k => { for (let t = 0; t < 1.9 * R; t += 20) if (g.read(sea, [Math.cos((k * Math.PI) / 4) * t, Math.sin((k * Math.PI) / 4) * t]) < 0) return true; return false })
      expect(sides.length, `sea around, seed ${seed}`).toBeGreaterThanOrEqual(5)
      expect(p.gates.length).toBeGreaterThan(0)
      expect(g.read(height, c), `height, seed ${seed}`).toBeGreaterThan(g.read(height, middle(p.market)) * 0.85)
      expect(g.read(height, c)).toBeGreaterThan(18)
    }
  })
  it('crosses the river only by bridges', () => {
    const p = make({ site: 'ford', seed: 12, entries: 4 })
    expect(p.bridges.length).toBeGreaterThan(0)
    for (const b of p.bridges) for (const e of b.line) expect(p.site.grid.read(p.site.bank, e)).toBeGreaterThan(0)
  })
  it('grows a ring street out of the old wall', () => {
    const p = make({ site: 'plain', seed: 2, population: 9000, epochs: 3 })
    expect(p.stages).toHaveLength(3)
    expect(p.remains.length).toBeGreaterThan(0)
    expect(p.districts.filter(d => d.stage === 0).length).toBeGreaterThan(0)
  })
})
