import { describe, expect, it } from 'vitest'
import { dist, lineDistance, pointInRing, signedArea, sub, unit, type Pt, type Ring } from '../../src/core/geom.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { middle } from '../../src/plan/districts.ts'
import { applyEdit, placesOf, settle } from '../../src/plan/edit.ts'
import { flaws, weave } from '../../src/plan/fabric.ts'
import { buildPlan } from '../../src/plan/plan.ts'
import { boxOf, halve, slice } from '../../src/plan/faces.ts'

const make = (b: object) => { const plan = buildPlan(readBrief({ population: 5000, ...b })); return { plan, w: weave(plan) } }
const median = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1]!

describe('exact cutting', () => {
  const l: Ring = [[0, 0], [30, 0], [30, 10], [10, 10], [10, 30], [0, 30]]
  it('keeps the whole area', () => {
    const [a, b] = halve(l, [[0, 5], [15, 5], [30, 5]]), [c, d] = slice(l, [0, 20], [1, 0])
    expect(signedArea(a) + signedArea(b)).toBeCloseTo(500, 5)
    expect(signedArea(c!)).toBeCloseTo(100, 5)
    expect(signedArea(d!)).toBeCloseTo(400, 5)
  })
  it('finds the tightest box', () => {
    const b = boxOf([[0, 0], [8, 6], [5, 10], [-3, 4]])
    expect([b.long, b.wide].map(Math.round)).toEqual([10, 5])
  })
})

describe('streets and houses', () => {
  it('are the same for the same brief', () => {
    const b = { site: 'bay', seed: 4 }
    expect(weave(buildPlan(readBrief(b)))).toEqual(weave(buildPlan(readBrief(b))))
  })
  it('give a town of ten thousand a real number of houses', () => {
    for (const site of ['plain', 'mouth', 'hill']) { const { people } = make({ site, seed: 3, population: 10000 }).w.facts; expect(people).toBeGreaterThan(4); expect(people).toBeLessThan(9) }
  })
  it('are smaller in the old core than in the new part', () => {
    for (const seed of [2, 3, 5]) {
      const { w } = make({ site: 'ford', seed, epochs: 2, population: 9000 }), size = (old: boolean) => median(w.blocks.filter(b => b.district.kind !== 'suburb' && (b.age > 0) === old).map(b => signedArea(b.ring)))
      expect(size(true)).toBeLessThan(0.8 * size(false))
    }
  })
  it('stand wall to wall on the street at the market', () => {
    const { plan, w } = make({ site: 'plain', seed: 6, population: 9000 }), near = w.houses.filter(h => h.role === 'house').map(h => ({ h, d: dist(middle(h.ring), plan.anchors.market) })).sort((a, b) => a.d - b.d).slice(0, 80)
    const touching = near.filter(({ h }) => w.houses.some(o => o !== h && h.ring.some(p => lineDistance(p, o.ring, true) < 0.15)))
    expect(touching.length).toBeGreaterThan(50)
  })
  it('come with a cathedral, parish churches and fields', () => {
    const { w } = make({ site: 'fork', seed: 2, population: 8000 }), of = (role: string) => w.houses.filter(h => h.role === role)
    expect(of('cathedral')).toHaveLength(1)
    expect(of('church').length).toBeGreaterThan(1)
    for (const h of [...of('church'), ...of('cathedral')]) expect(w.closes.some(c => h.ring.every(p => pointInRing(p, c)))).toBe(true)
    expect(w.fields.length).toBeGreaterThan(10)
  })
  it('follow the density and the sizes, the skeleton stays', () => {
    const b = { site: 'ford', seed: 3, population: 6000 }, usual = make(b), dense = make({ ...b, density: 2 }), loose = make({ ...b, density: 0.3 }), big = make({ ...b, houses: 1.5 })
    for (const { plan: p } of [dense, loose, big]) { expect(p.roads).toEqual(usual.plan.roads); expect(p.walls).toEqual(usual.plan.walls); expect(p.districts.map(d => d.shape)).toEqual(usual.plan.districts.map(d => d.shape)) }
    expect(dense.w.facts.houses).toBeGreaterThan(usual.w.facts.houses)
    expect(dense.w.facts.built).toBeGreaterThan(1.5 * usual.w.facts.built)
    expect(dense.w.facts.backs).toBeGreaterThan(50)
    for (const { plan: p, w } of [dense, loose, big]) expect(flaws(p, w)).toEqual([])
    expect(loose.w.facts.houses).toBeLessThan(usual.w.facts.houses)
    expect(loose.w.facts.built).toBeLessThan(0.5 * usual.w.facts.built)
    expect(big.w.facts.size).toBeGreaterThan(1.3 * usual.w.facts.size)
  })
  it('far from an edit stay as they are', () => {
    const old = buildPlan(settle(make({ site: 'plain', seed: 8, epochs: 2, population: 8000 }).plan)), gate = placesOf(old).find(o => o.key.startsWith('entry'))!, m = old.anchors.market, away = unit(sub(gate.at, m))
    const next = applyEdit(old, { do: 'move', key: gate.key, at: [gate.at[0] - away[1] * 70, gate.at[1] + away[0] * 70] }), a = weave(old), b = weave(next), key = (r: Ring) => r.map(p => p.map(v => v.toFixed(1)).join()).sort().join(' '), kept = new Set(b.blocks.map(o => key(o.ring)))
    const behind = a.blocks.filter(o => { const c = middle(o.ring); return (c[0] - m[0]) * away[0] + (c[1] - m[1]) * away[1] < -60 })
    expect(behind.length).toBeGreaterThan(15)
    expect(behind.filter(o => kept.has(key(o.ring))).length / behind.length).toBeGreaterThan(0.85)
  })
})

describe('the straight grid of an old centre', () => {
  it('runs in two directions at right angles', () => {
    for (const site of ['plain', 'bay', 'twin']) {
      const { w } = make({ site, seed: 5, core: 'grid', epochs: 2, population: 8000 }), manner = w.blocks.map(b => b.district.manner).find(m => typeof m === 'object')
      expect(manner, site).toBeDefined()
      const old = w.blocks.filter(b => b.age > 0 && b.district.manner === manner), turn = typeof manner === 'object' ? manner.axis : 0, axis: Pt = [Math.cos(turn), Math.sin(turn)]
      let straight = 0, all = 0
      for (const l of w.lanes) for (let i = 1; i < l.line.length; i++) {
        const a = l.line[i - 1]!, b = l.line[i]!, n = dist(a, b)
        if (n < 5 || !old.some(o => lineDistance([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], o.ring, true) < 4)) continue
        const d = unit(sub(b, a)), c = Math.abs(d[0] * axis[0] + d[1] * axis[1])
        all += n
        if (c > 0.99 || c < 0.14) straight += n
      }
      expect(all, site).toBeGreaterThan(120)
      expect(straight / all, site).toBeGreaterThan(0.85)
    }
  })
})
