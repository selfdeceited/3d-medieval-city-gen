import { describe, expect, it } from 'vitest'
import type { City, Line } from '../../src/core/city.ts'
import { dist, type Pt } from '../../src/core/geom.ts'
import { gradeStreets } from '../../src/core/grade.ts'
import { Ground, prepareGround } from '../../src/core/ground.ts'
import { interpret } from '../../src/core/interpret.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan } from '../../src/plan/plan.ts'
import { walkLine } from '../../src/plan/poly.ts'

const dry = () => 130
const line = (width: number, ...pts: Pt[]): Line => ({ pts, width }), roads = (...r: Line[]) => ({ roads: r })
const at = (s: ReturnType<typeof gradeStreets>, p: Pt) => s.at(p, 3)!.z
const none = () => false

describe('the height of streets', () => {
  it('stays close to the land where that is even', () => {
    const s = gradeStreets(roads(line(6, [-100, 0], [100, 0])), dry, p => 20 + p[0] * 0.04, none, [], [])
    for (const x of [-90, -60, 0, 60, 90]) expect(Math.abs(at(s, [x, 0]) - 20 - x * 0.04)).toBeLessThan(2)
    expect(at(s, [0, 0])).toBeCloseTo(20, 1)
    expect(at(s, [50, 0]) - at(s, [-50, 0])).toBeLessThanOrEqual(4)
  })
  it('is the same from side to side, and unknown away from streets', () => {
    const s = gradeStreets(roads(line(6, [-100, 0], [100, 0])), dry, p => 20 + p[1] * 0.3, none, [], [])
    expect(at(s, [0, 2.5])).toBeCloseTo(at(s, [0, -2.5]), 6)
    expect(s.at([0, 2], 3)!.off).toBeCloseTo(-1)
    expect(s.at([0, 20], 3)).toBeNull()
  })
  it('cuts off a hump, but not deeper than people dig', () => {
    const hump = (h: number) => (p: Pt) => 10 + h * Math.exp(-((p[0] / 15) ** 2)), way = roads(line(6, [-150, 0], [150, 0]))
    const steep = (s: ReturnType<typeof gradeStreets>) => Math.max(...Array.from({ length: 90 }, (_, i) => Math.abs(at(s, [i * 3 - 135, 0]) - at(s, [i * 3 - 132, 0])) / 3))
    const low = gradeStreets(way, dry, hump(6), none, [], [])
    expect(steep(low)).toBeLessThan(0.17)
    expect(at(gradeStreets(way, dry, hump(40), none, [], []), [0, 0])).toBeGreaterThan(45)
  })
  it('leans on a long square, and is level on a small one', () => {
    const land = (p: Pt) => 30 + p[0] * 0.06, wide = (l: number): Pt[] => [[-l, -30], [l, -30], [l, 30], [-l, 30]], way = roads(line(6, [-250, 0], [250, 0]))
    const s = gradeStreets(way, dry, land, none, [{ ring: wide(130) }], []), lean = s.leans[0]!
    expect(lean([130, 0]) - lean([-130, 0])).toBeCloseTo(260 * 0.06 - 3, 1)
    expect(lean([0, 30])).toBeCloseTo(lean([0, -30]), 3)
    expect(at(s, [100, 0])).toBeCloseTo(lean([100, 0]), 1)
    expect(gradeStreets(way, dry, land, none, [{ ring: wide(20) }], []).leans).toEqual([null])
  })
  it('is one where streets meet, and on squares and at gates', () => {
    const square: Pt[] = [[-20, 80], [20, 80], [20, 120], [-20, 120]], s = gradeStreets({ roads: [line(6, [0, -100], [0, 150])], own: [line(4, [3, 0], [90, 10])] } as Pick<City, 'roads' | 'own'>, dry, p => 30 + p[1] * 0.12 + p[0] * 0.2, none, [{ ring: square }], [[0, -60]])
    expect(Math.abs(at(s, [0, 0]) - at(s, [4, 0]))).toBeLessThan(0.3)
    expect(at(s, [0, 85])).toBeCloseTo(at(s, [0, 115]), 3)
    expect(at(s, [0, -63])).toBeCloseTo(at(s, [0, -58]), 1)
  })
  it('follows the land that the user made', () => {
    const land = (p: Pt) => 10 + (Math.abs(p[0]) < 20 ? 5 : 0), way = roads(line(6, [-100, 0], [100, 0]))
    expect(at(gradeStreets(way, dry, land, none, [], []), [0, 0])).toBeLessThan(14)
    expect(at(gradeStreets(way, dry, land, p => Math.abs(p[0]) < 20, [], []), [0, 0])).toBeGreaterThan(14.5)
  })
  it('stays with the bank and never goes below it', () => {
    const s = gradeStreets(roads(line(6, [-50, 0], [200, 0])), p => p[0], p => Math.max(0, p[0] * 0.2), none, [], [])
    expect(s.at([-30, 0], 3)).toBeNull()
    expect(at(s, [6, 0])).toBeLessThan(2.5)
    for (let x = 5; x < 200; x += 5) expect(at(s, [x, 0])).toBeGreaterThanOrEqual(0)
  })
})

describe('streets of a city on hills', () => {
  const city = interpret(mapOf(buildPlan(readBrief({ site: 'ridges', population: 2500, seed: 6 })), 'Склон')), g = new Ground(city, prepareGround(city), defaultOptions())
  const across: number[] = [], along: number[] = []
  for (const w of [...city.roads, ...city.given!.lanes]) {
    const p = walkLine(w.pts, 3)
    for (let i = 1; i + 1 < p.length; i++) {
      const a = p[i - 1]!, b = p[i + 1]!, m = p[i]!, l = dist(a, b), h = w.width / 2
      if (l < 1 || !city.houses.some(x => dist(x.centre, m) < 25)) continue
      const n: Pt = [((a[1] - b[1]) / l) * h, ((b[0] - a[0]) / l) * h]
      across.push(Math.abs(g.height(m[0] + n[0], m[1] + n[1]) - g.height(m[0] - n[0], m[1] - n[1])) / w.width)
      along.push(Math.abs(g.height(...a) - g.height(...b)) / l)
    }
  }
  const share = (a: number[], over: number) => a.filter(x => x > over).length / a.length
  it('lie level from house to house', () => expect(share(across, 0.06)).toBeLessThan(0.1))
  it('are seldom steep', () => expect(share(along, 0.15)).toBeLessThan(0.1))
})
