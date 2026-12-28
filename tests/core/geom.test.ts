import { describe, expect, it } from 'vitest'
import { closer, dist, inWater, lineDistance, nearestOf, pointInRing, SegmentIndex, segmentDistance, type Pt } from '../../src/core/geom.ts'
import { Rng } from '../../src/core/random.ts'

describe('nearestOf', () => {
  it('tells the same as asking every line', () => {
    const lines = Array.from({ length: 5 }, (_, i) => ({ width: 8 + 9 * i, line: Array.from({ length: 4 + 7 * i }, (_, k): Pt => [k * 30 - 200 + 40 * i, 90 * i - 150 + 50 * Math.sin(k + i)]) })), near = nearestOf(lines)
    for (let x = -300; x <= 300; x += 23) for (let y = -300; y <= 300; y += 29) expect(near(x, y)).toBeCloseTo(Math.min(...lines.map(o => lineDistance([x, y], o.line) - o.width / 2)), 9)
  })
})

describe('quick questions about places are answered like the plain ones', () => {
  const r = new Rng(5, 1), wavy = (n: number, big: number, back = false): Pt[] => { const l = Array.from({ length: n }, (_, i): Pt => { const a = (i / n) * Math.PI * 2, d = big * r.range(0.6, 1.1); return [Math.round(Math.cos(a) * d), Math.round(Math.sin(a) * d)] }); return back ? l.reverse() : l }
  const spots = Array.from({ length: 4000 }, (): Pt => [Math.round(r.range(-130, 130)), Math.round(r.range(-130, 130))])
  it('water with islands', () => {
    for (const n of [3, 7, 40, 700]) {
      const sea = wavy(n, 110), isle = wavy(Math.max(3, n >> 2), 40, true)
      for (const p of spots) expect(inWater(p, [sea, isle])).toBe(pointInRing(p, sea) && !pointInRing(p, isle))
    }
  })
  it('nearness and the nearest segment', () => {
    const index = new SegmentIndex(16), line = wavy(60, 110)
    line.forEach((a, i) => index.add(a, line[(i + 1) % line.length]!, i))
    for (const p of spots) for (const reach of [0, 1, 5, 20]) {
      const d = Math.min(...index.near(p, reach).map(id => segmentDistance(p, index.segments[id]!.a, index.segments[id]!.b)))
      expect(index.distance(p, reach)).toBe(d <= reach ? d : Infinity)
      expect(index.within(p, reach)).toBe(d < reach)
    }
    for (let i = 1; i < spots.length; i++) for (const m of [0, 5, 13]) expect(closer(spots[i]!, spots[i - 1]!, m)).toBe(dist(spots[i]!, spots[i - 1]!) < m)
  })
})
