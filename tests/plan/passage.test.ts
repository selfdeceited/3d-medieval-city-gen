import { expect, test } from 'vitest'
import type { WallCircuit } from '../../src/core/city.ts'
import { dist, dot, lineDistance, sub, unit, type Pt } from '../../src/core/geom.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { mapOf } from '../../src/plan/map.ts'
import { clearOfWalls, FLAT, Run, swirl } from '../../src/plan/passage.ts'
import { buildPlan } from '../../src/plan/plan.ts'
import { walkLine } from '../../src/plan/poly.ts'

test('a turn moves what is near, leaves what is far and keeps distances from the gate', () => {
  const at: Pt = [10, -4]
  expect(swirl(at, 1, 30, [45, -4])).toEqual([45, -4])
  const near = swirl(at, Math.PI / 2, 30, [16, -4])
  expect(near[0]).toBeCloseTo(10); expect(near[1]).toBeCloseTo(2)
  for (const d of [3, 12, 20, 29]) expect(dist(at, swirl(at, 1.2, 30, [10 + d, -4]))).toBeCloseTo(d)
})

test('a road that meets the wall at a flat angle goes straight through its gate', () => {
  const plan = buildPlan(readBrief({ site: 'ford', seed: 3, population: 4000, walls: 'land' } as never))
  for (const g of plan.gates) {
    const wall = plan.walls.map(w => new Run(w.line)).find(r => r.near(g.at).d < 1.5)
    if (!wall) continue
    const { s } = wall.near(g.at), along = unit(sub(wall.point(Math.min(wall.length, s + 5)), wall.point(Math.max(0, s - 5))))
    expect(Math.abs(dot(g.out, along))).toBeLessThanOrEqual(FLAT)
    const road = new Run(plan.roads[g.road]!.line), o = road.near(g.at), way = unit(sub(road.point(Math.min(road.length, o.s + 5)), road.point(Math.max(0, o.s - 5))))
    expect(o.d).toBeLessThan(0.5)
    expect(Math.abs(dot(way, g.out))).toBeGreaterThan(0.95)
  }
  expect(faults(plan)).toEqual([])
})

test('no lane runs through a wall or a tower', () => {
  for (const b of [{ site: 'ridges', seed: 1, population: 2500 }, { site: 'ford', seed: 4, population: 6000 }]) {
    const { given } = mapOf(buildPlan(readBrief({ ...b, walls: 'land' } as never)), 'x')
    expect(given.lanes.length).toBeGreaterThan(20)
    for (const l of given.lanes) for (const q of walkLine(l.pts, 1)) for (const c of given.circuits) {
      if (c.gates.some(g => dist(g.pos, q) < 9)) continue
      expect(Math.min(...c.spans.map(s => lineDistance(q, s)))).toBeGreaterThan(c.width / 2)
    }
  }
})

test('a lane that only touches a wall goes on beside it, one that meets it ends there', () => {
  const wall: WallCircuit = { role: 'city', width: 8, spans: [[[0, 0], [100, 0]]], towers: [], gates: [] }
  const beside = clearOfWalls([{ pts: [[10, 20], [50, 3], [90, 20]], width: 4 }], [wall])
  expect(beside).toHaveLength(1)
  expect(Math.min(...walkLine(beside[0]!.pts, 1).map(p => p[1]))).toBeGreaterThan(4)
  const across = clearOfWalls([{ pts: [[50, 40], [50, -40]], width: 4 }], [wall])
  expect(across).toHaveLength(2)
})
