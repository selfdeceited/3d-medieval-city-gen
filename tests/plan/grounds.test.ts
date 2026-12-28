import { describe, expect, it } from 'vitest'
import { barriersOf } from '../../src/build/barriers.ts'
import { obstaclesOf } from '../../src/build/environment/obstacles.ts'
import { plantTrees } from '../../src/build/environment/trees.ts'
import { kindsOf, noEdits } from '../../src/core/edits.ts'
import { bounds, dist, lineDistance, pointInRing, signedArea, type Pt } from '../../src/core/geom.ts'
import { campOf, listsBox, tourneyOf } from '../../src/core/grounds.ts'
import { Ground, prepareGround } from '../../src/core/ground.ts'
import { interpret } from '../../src/core/interpret.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { applyEdit } from '../../src/plan/edit.ts'
import { greenRings } from '../../src/plan/greens.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan } from '../../src/plan/plan.ts'
import { inShape } from '../../src/plan/poly.ts'
import { widthOf } from '../../src/plan/roads.ts'

const box = (x: number, y: number, a: number, b: number): Pt[] => [[x - a, y - b], [x + a, y - b], [x + a, y + b], [x - a, y + b]]
const conditions = { site: 'plain', relief: 'flat', seed: 3, population: 5000, walls: 'full', harbour: false, greens: [
  { kind: 'camp', line: box(560, 60, 85, 75), name: 'Camp' }, { kind: 'tourney', line: box(-520, 0, 120, 130), name: 'Lists' }, { kind: 'wood', line: box(100, 580, 160, 90), name: 'Wood' }] }

describe('an army camp', () => {
  it('has a palisade with one gate and tents that do not touch, at any size', () => {
    for (const [a, b] of [[85, 75], [45, 40], [260, 200], [150, 50]] as const) {
      const ring = box(0, 0, a, b), c = campOf(ring, [a, 0]), what = `${a}×${b}`
      expect(c.wall, what).not.toBeNull()
      expect(dist(c.wall![0]!, c.wall!.at(-1)!), what).toBeCloseTo(2 * c.gate.half, 0)
      expect(c.gate.at[0], what).toBeGreaterThan(a - 8)
      expect(c.tents.length, what).toBeGreaterThan(10)
      expect(c.tents.length, what).toBeLessThanOrEqual(420)
      for (const t of c.tents) expect(pointInRing(t.at, c.wall!), what).toBe(true)
      for (const [i, t] of c.tents.entries()) for (const o of c.tents.slice(0, i)) if (dist(t.at, o.at) < 3) expect.fail(`${what}: ${t.at} on ${o.at}`)
      if (c.chief) for (const t of c.tents) expect(dist(t.at, c.chief.at), what).toBeGreaterThan(c.chief.r + 1.5)
    }
  })
  it('is only tents when it is small', () => { const c = campOf(box(0, 0, 18, 18), undefined); expect(c.wall).toBeNull(); expect(c.tents.length).toBeGreaterThan(2) })
})

describe('a tournament ground', () => {
  it('has lists inside its outline and no tent on them', () => {
    for (const [a, b] of [[120, 130], [60, 45], [200, 60]] as const) {
      const ring = box(0, 0, a, b), t = tourneyOf(ring, [a, 0]), what = `${a}×${b}`
      expect(t.lists, what).not.toBeNull()
      const all = listsBox(t.lists!, 0)
      for (const p of all) expect(pointInRing(p, ring), what).toBe(true)
      expect(t.tents.length, what).toBeGreaterThan(3)
      for (const o of t.tents) { expect(pointInRing(o.at, ring), what).toBe(true); expect(pointInRing(o.at, all), what).toBe(false) }
    }
  })
})

describe('the surroundings of a plan', () => {
  const p = buildPlan(readBrief(conditions)), city = interpret(parseCityText(writeMap(mapOf(p, 'x')), 'x')), o = defaultOptions(), ground = new Ground(city, prepareGround(city), o)
  it('are sound, and a road comes to each gate', () => {
    expect(p.issues).toEqual([])
    expect(faults(p)).toEqual([])
    const rings = greenRings(p)
    expect(rings.map(g => g.kind)).toEqual(['camp', 'tourney', 'wood'])
    for (const g of rings.slice(0, 2)) expect(Math.min(...p.roads.map(r => lineDistance(g.gate!, r.line) - widthOf(r) / 2)), g.kind).toBeLessThan(20)
    expect(rings[2]!.gate).toBeUndefined()
  })
  it('keep their kind, name and gate in the map file', () => {
    expect(city.given!.greens!.map(g => [g.kind, g.name, !!g.gate])).toEqual([['camp', 'Camp', true], ['tourney', 'Lists', true], ['wood', 'Wood', false]])
    expect(city.given!.greens![0]!.gate).toEqual(greenRings(p)[0]!.gate)
  })
  it('have a thick wood and no tree in the camp', () => {
    const at = plantTrees(city, ground, o, obstaclesOf(city)).flatMap(t => Array.from({ length: t.data.length / 6 }, (_, i): Pt => [t.data[i * 6]!, t.data[i * 6 + 1]!])), n = city.greens.map(r => at.filter(q => pointInRing(q, r)).length)
    expect(n[0]).toBe(0)
    expect(n[2]! / signedArea(city.greens[2]!)).toBeGreaterThan(0.008)
  })
  it('give the table walls round the camp with a way in', () => {
    const ring = city.greens[0]!, b = bounds([ring]), frame = box((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, 120, 120), edits = noEdits()
    const found = barriersOf(city, { ground, options: o, edits, kinds: kindsOf(city, o, edits) }, frame), gate = campOf(ring, city.given!.greens![0]!.gate).gate
    const at = (k: number): Pt => [gate.at[0] + gate.out[0] * k, gate.at[1] + gate.out[1] * k]
    for (const k of [-3, 0, 3]) expect(inShape(at(k), found.solids)).toBe(false)
    const wall = campOf(ring, city.given!.greens![0]!.gate).wall!, mid = wall.slice(1).map((q, i): Pt => [(q[0] + wall[i]![0]) / 2, (q[1] + wall[i]![1]) / 2])
    expect(campOf(ring, city.given!.greens![0]!.gate).tents.filter(t => inShape(t.at, found.solids)).length).toBeGreaterThan(100)
    expect(mid.filter(q => inShape(q, found.solids)).length).toBeGreaterThan(mid.length * 0.9)
  })
  it('are added by an edit, and one beyond the map says so', () => {
    const more = applyEdit(p, { do: 'add', kind: 'green', at: [-150, -560], green: { kind: 'camp' } })
    expect(more.greens.filter(g => g.kind === 'camp')).toHaveLength(2)
    const far = buildPlan(readBrief({ ...conditions, greens: [{ kind: 'wood', line: box(5000, 0, 100, 100), name: 'Far' }] }))
    expect(far.issues.map(i => i.reason).join()).toContain('beyond the edge of the map')
  })
  it('do not lie on both sides of a road', () => {
    const cutUp = buildPlan(readBrief({ ...conditions, greens: [{ kind: 'camp', line: box(0, -330, 260, 90) }] }))
    expect(greenRings(cutUp).length).toBeLessThanOrEqual(1)
    expect(faults(cutUp)).toEqual([])
  })
})
