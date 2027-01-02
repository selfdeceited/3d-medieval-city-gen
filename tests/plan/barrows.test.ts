import { describe, expect, it } from 'vitest'
import { buildBarrows } from '../../src/build/environment/barrows.ts'
import { obstaclesOf } from '../../src/build/environment/obstacles.ts'
import { barrowsIn, barrowsOf } from '../../src/core/barrows.ts'
import { bounds, dist, lineDistance, pointInRing, type Pt } from '../../src/core/geom.ts'
import { Ground, prepareGround } from '../../src/core/ground.ts'
import { interpret } from '../../src/core/interpret.ts'
import { peakOf } from '../../src/core/land.ts'
import { MeshSink } from '../../src/core/mesh.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan } from '../../src/plan/plan.ts'

const box = (x: number, y: number, a: number, b: number): Pt[] => [[x - a, y - b], [x + a, y - b], [x + a, y + b], [x - a, y + b]]
const cityOf = (brief: object) => interpret(parseCityText(writeMap(mapOf(buildPlan(readBrief({ site: 'plain', relief: 'flat', seed: 3, population: 900, epochs: 1, walls: 'full', harbour: false, castle: false, compact: true, ...brief })), 'x')), 'x'))

describe('burial mounds', () => {
  it('stand apart inside their outline, in one row or in two', () => {
    for (const [a, b, rows] of [[60, 9, 1], [60, 22, 2], [22, 48, 2], [200, 40, 2], [14, 10, 1]] as const) {
      const ring = box(0, 0, a, b), { mounds, way } = barrowsOf(ring), what = `${a}×${b}`
      expect(mounds.length, what).toBeGreaterThan(0)
      expect(mounds.length, what).toBeLessThanOrEqual(48)
      expect(!!way, what).toBe(rows === 2)
      for (const m of mounds) { expect(pointInRing(m.at, ring), what).toBe(true); expect(lineDistance(m.at, ring, true), what).toBeGreaterThan(m.r) }
      for (const [i, m] of mounds.entries()) for (const o of mounds.slice(0, i)) expect(dist(m.at, o.at), what).toBeGreaterThan(m.r + o.r)
      if (way) for (const m of mounds) expect(lineDistance(m.at, way), what).toBeGreaterThan(m.r + 1.5)
    }
  })
  it('look at the road beside them when they stand in one row', () => {
    for (const side of [1, -1]) {
      const road: Pt[] = [[-100, side * 16], [0, side * 16], [100, side * 16]], { mounds } = barrowsOf(box(0, 0, 60, 9), [], [road])
      for (const m of mounds) expect(Math.sin(m.turn) * side).toBeGreaterThan(0.99)
    }
  })
  it('come into the scene, and nothing grows through them', () => {
    const city = cityOf({ greens: [{ kind: 'barrows', line: box(0, 330, 70, 20), name: 'Kings' }] }), o = defaultOptions(), ground = new Ground(city, prepareGround(city), o), sink = new MeshSink(), all = barrowsIn(city, 0)!
    buildBarrows(city, ground, o, sink)
    expect(all.mounds.length).toBeGreaterThan(6)
    const parts = sink.finish()
    expect(parts.some(p => p.material === 'turf')).toBe(true)
    expect(parts.every(p => p.positions.every(Number.isFinite) && p.normals.every(Number.isFinite))).toBe(true)
    for (const m of all.mounds) expect(obstaclesOf(city).free(m.at, 1)).toBe(false)
  })
})

describe('mountains of a plan', () => {
  const ridge = { line: [[-400, -560], [0, -620], [400, -560]], width: 400, height: 240, top: 'sharp' }
  it('are in the scene though they stand far from the town, and carry snow', () => {
    const bare = cityOf({ roomy: 5 }), city = cityOf({ roomy: 5, ridges: [ridge] })
    expect(bounds([city.walls[0]!.ring]).minY - bare.extent.minY).toBeLessThan(200)
    expect(city.extent.minY).toBeLessThan(-600)
    expect(peakOf(city)).toBeGreaterThan(150)
    expect(peakOf(bare)).toBe(0)
  })
  it('do not stretch the scene without end', () => {
    const city = cityOf({ roomy: 6, ground: 400, ridges: [{ ...ridge, line: [[-400, -2300], [400, -2300]] }] }), town = bounds([city.walls[0]!.ring])
    expect(town.minY - city.extent.minY).toBeLessThan(1000)
  })
})

describe('a town on a tall hill', () => {
  it('has no cliff around its foot, however large the level place on the top', () => {
    const city = cityOf({ roomy: 5, hills: [{ at: [0, 0], radius: 215, height: 80, steep: 1, rough: 0.2, top: 'round' }] }), o = defaultOptions(), ground = new Ground(city, prepareGround(city), o), wall = city.walls[0]!.ring
    let worst = 0
    for (let a = 0; a < 72; a++) {
      const d: Pt = [Math.cos(a * 0.0873), Math.sin(a * 0.0873)], at = (r: number): Pt => [d[0] * r, d[1] * r]
      for (let r = 40; r < 300; r += 6) if (!pointInRing(at(r), wall) && lineDistance(at(r), wall, true) > 12) worst = Math.max(worst, Math.abs(ground.bare(...at(r)) - ground.bare(...at(r + 6))) / 6)
    }
    expect(worst).toBeLessThan(1.2)
  })
})
