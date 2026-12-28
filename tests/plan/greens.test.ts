import { describe, expect, it } from 'vitest'
import { bounds, centroid, dist, lineDistance, pointInRing, signedArea, type Pt, type Ring } from '../../src/core/geom.ts'
import { Ground, prepareGround } from '../../src/core/ground.ts'
import { interpret } from '../../src/core/interpret.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { obstaclesOf } from '../../src/build/environment/obstacles.ts'
import { plantTrees } from '../../src/build/environment/trees.ts'
import { BriefError, readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { applyEdit, EditError, placesOf, settle } from '../../src/plan/edit.ts'
import { flaws, weave } from '../../src/plan/fabric.ts'
import { ringsOf } from '../../src/plan/greens.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan, type Plan } from '../../src/plan/plan.ts'
import { areaOf, common, cut, inShape } from '../../src/plan/poly.ts'
import { widthOf } from '../../src/plan/roads.ts'

const box = (x: number, y: number, a: number, b: number): Pt[] => [[x - a, y - b], [x + a, y - b], [x + a, y + b], [x - a, y + b]]
const brief = (more: object = {}) => readBrief({ site: 'plain', relief: 'flat', epochs: 2, population: 7000, walls: 'land', castle: true, harbour: false, seed: 21, ...more })
const park = box(130, 40, 60, 45), pond = box(125, 45, 20, 14), graves = box(-150, 90, 35, 30), meadow = box(-60, -170, 60, 40)
const some = { greens: [{ kind: 'park', name: 'Сад у пруда', line: park }, { kind: 'cemetery', line: graves }, { kind: 'meadow', line: meadow }], ponds: [pond, box(-60, -175, 9, 9)] }
const sound = (p: Plan) => { const w = weave(p); expect(faults(p)).toEqual([]); expect(flaws(p, w)).toEqual([]); return w }
const cityOf = (p: Plan) => { const city = interpret(parseCityText(writeMap(mapOf(p, 'x')), 'x')), grid = prepareGround(city), o = defaultOptions(); return { city, grid, o, ground: new Ground(city, grid, o) } }

describe('greens and ponds of the brief', () => {
  const p = buildPlan(brief(some)), w = sound(p)
  it('keeps the drawn land free of houses, and houses stand around it', () => {
    expect(p.issues).toEqual([])
    expect(p.greens.map(g => g.kind)).toEqual(['park', 'cemetery', 'meadow'])
    // Main streets may take a strip of it.
    for (const g of p.greens) expect(areaOf(g.shape) / signedArea(g.line)).toBeGreaterThan(0.75)
    for (const h of w.houses) for (const g of p.greens) expect(inShape(centroid(h.ring), g.shape)).toBe(false)
    expect(w.houses.filter(h => lineDistance(centroid(h.ring), park, true) < 25).length).toBeGreaterThan(10)
  })
  it('leads no street through a pond', () => {
    expect(p.ponds).toHaveLength(2)
    for (const o of p.ponds) for (const r of [...p.roads.map(r => ({ line: r.line, half: widthOf(r) / 2 })), ...w.lanes.map(l => ({ line: l.line, half: l.width / 2 }))]) for (const q of r.line) expect(pointInRing(q, o.ring) || lineDistance(q, o.ring, true) < r.half).toBe(false)
  })
  it('gives way to the market square and to main streets, and says when nothing is left', () => {
    const square = box(60, 20, 40, 30), q = buildPlan(brief({ squares: [square], avenues: [{ line: [[130, -200], [130, 250]], width: 12 }], greens: [{ kind: 'park', line: box(110, 20, 70, 50) }], pins: [{ what: 'market', at: [60, 20] }] }))
    sound(q)
    expect(areaOf(common(q.greens[0]!.shape, [square]))).toBeLessThan(1)
    expect(inShape([130, 20], q.greens[0]!.shape)).toBe(false)
    const none = buildPlan(brief({ squares: [square], pins: [{ what: 'market', at: [60, 20] }], greens: [{ kind: 'park', name: 'Лишний', line: box(60, 20, 20, 15) }], ponds: [box(60, 20, 10, 10)] }))
    expect(none.greens).toEqual([])
    expect(none.issues.map(i => i.what).sort()).toEqual(['green', 'pond'])
  })
  it('does not change how many people live in an outline by hand, but counts only built land', () => {
    const outline = [box(0, 0, 300, 300)], all = readBrief({ outline }), less = readBrief({ outline, greens: [{ kind: 'park', line: box(150, 0, 100, 200) }] })
    expect(less.population).toBeLessThan(all.population)
    expect(readBrief({ outline, greens: [{ kind: 'park', line: box(150, 0, 100, 200) }], ponds: [box(150, 0, 20, 20)] }).population).toBe(less.population)
  })
  it('refuses broken wishes', () => {
    for (const bad of [{ greens: [{ kind: 'forest', line: park }] }, { greens: [{ kind: 'park', line: park.slice(0, 2) }] }, { ponds: [[[0, 0], [1, 1]]] }, { greens: 'много' }]) expect(() => brief(bad)).toThrow(BriefError)
  })
  it('comes out the same from the settled draft', () => {
    const q = buildPlan(readBrief(JSON.parse(JSON.stringify(settle(p)))))
    expect([q.greens, q.ponds, q.roads]).toEqual([p.greens, p.ponds, p.roads])
  })
  it('opens a hole for those who know only rings', () => {
    const rings = ringsOf(cut([box(0, 0, 50, 50)], [box(0, 0, 10, 10)]))
    expect(rings.reduce((s, r) => s + signedArea(r), 0)).toBeGreaterThan(9500)
    for (const r of rings) expect(pointInRing([0, 0], r)).toBe(false)
  })
})

describe('changing greens and ponds by hand', () => {
  const p = buildPlan(brief(some))
  it('names them', () => {
    const named = placesOf(p).filter(o => o.kind === 'green' || o.kind === 'pond').map(o => [o.key, o.name])
    expect(named).toEqual([['green:0', 'Сад у пруда'], ['green:1', 'Graveyard 2'], ['green:2', 'Meadow 3'], ['pond:0', 'Pond 1'], ['pond:1', 'Pond 2']])
  })
  it('adds, changes and removes them', () => {
    const drawn = applyEdit(p, { do: 'add', kind: 'green', line: box(60, 160, 30, 30), green: { kind: 'cemetery', name: 'Старое' } })
    expect(drawn.brief.greens![3]).toMatchObject({ kind: 'cemetery', name: 'Старое' })
    const small = applyEdit(p, { do: 'add', kind: 'pond', at: [60, 160] }).brief
    expect(small.ponds).toHaveLength(3)
    expect(dist(centroid(small.ponds![2]!), [60, 160])).toBeLessThan(2)
    const set = applyEdit(p, { do: 'set', key: 'green:0', to: { green: 'meadow', name: '' } }).brief
    expect(set.greens![0]).toEqual({ line: p.brief.greens![0]!.line, kind: 'meadow' })
    expect(applyEdit(p, { do: 'remove', key: 'green:1' }).brief.greens!.map(g => g.kind)).toEqual(['park', 'meadow'])
    expect(applyEdit(p, { do: 'remove', key: 'pond:0' }).brief.ponds).toHaveLength(1)
  })
  it('moves a park with its pond, and one point alone', () => {
    const mark = placesOf(p).find(o => o.key === 'green:0')!.at, all = applyEdit(p, { do: 'move', key: 'green:0', at: [mark[0] - 20, mark[1] + 30] }).brief, one = applyEdit(p, { do: 'move', key: 'pond:0:1', at: [160, 25] }).brief
    expect(all.greens![0]!.line[0]![0]).toBeCloseTo(park[0]![0] - 20, 3)
    expect(all.ponds![0]![0]![1]).toBeCloseTo(pond[0]![1] + 30, 3)
    expect(all.ponds![1]).toEqual(p.brief.ponds![1])
    expect(one.ponds![0]).toEqual([pond[0], [160, 25], pond[2], pond[3]])
  })
  it('says what cannot be done', () => {
    for (const e of [{ do: 'add', kind: 'green' }, { do: 'add', kind: 'pond', line: [[0, 0], [9, 9]] }, { do: 'set', key: 'pond:0', to: { name: 'Омут' } }, { do: 'set', key: 'green:0', to: { width: 4 } }, { do: 'remove', key: 'pond:7' }] as const) expect(() => applyEdit(p, e as never)).toThrow(EditError)
  })
})

describe('greens and ponds in 3D', () => {
  const deep = (g: Ground, r: Ring) => { const o = g.pools.find(q => q.ring[0]![0] === r[0]![0])!; return o.z - g.height(...centroid(r)) }
  it('has water of its own height on a hill, held by its banks', () => {
    const p = buildPlan(brief({ site: 'hill', relief: 'hill', castle: false, population: 5000, ponds: [box(120, 60, 18, 12), box(-140, 90, 22, 14), box(60, -170, 14, 20)] }))
    sound(p)
    const { city, ground, grid } = cityOf(p)
    expect(ground.pools).toHaveLength(p.ponds.length)
    expect(Math.max(...ground.pools.map(o => o.z))).toBeGreaterThan(3)
    for (const [i, o] of ground.pools.entries()) {
      expect(deep(ground, city.given!.ponds![i]!)).toBeGreaterThan(0.4)
      // Around the sheet the land is never lower than the water.
      const wet = new Set(o.cells), { nx } = grid, h = ground.heights, own = (k: number) => [k, k - 1, k - nx, k - nx - 1].every(c => wet.has(c))
      for (const k of o.cells) for (const q of [k, k + 1, k + nx, k + nx + 1]) if (!own(q)) expect(h[q]!).toBeGreaterThanOrEqual(o.z - 1e-4)
    }
  })
  it('plants by what the land is, never in the water', () => {
    const p = buildPlan(brief(some)), { city, ground, o } = cityOf(p), obstacles = obstaclesOf(city), at = plantTrees(city, ground, o, obstacles).filter(t => t.kind !== 'flowers').flatMap(t => Array.from({ length: t.data.length / 6 }, (_, i): Pt => [t.data[i * 6]!, t.data[i * 6 + 1]!]))
    for (const r of city.given!.ponds!) expect(at.some(q => pointInRing(q, r))).toBe(false)
    const thick = city.greens.map(r => at.filter(q => pointInRing(q, r)).length / signedArea(r))
    expect(thick[0]!).toBeGreaterThan(2 * thick[1]!)
    expect(thick[0]!).toBeGreaterThan(2 * thick[2]!)
    expect(city.given!.greens!.map(g => g.kind)).toEqual(['park', 'cemetery', 'meadow'])
  })
  it('puts a wall with a way in around a graveyard', () => {
    const map = mapOf(buildPlan(brief(some)), 'x'), ring = map.greens[1]!, b = bounds([ring]), on = map.given.fences.filter(f => f.stone && f.pts.every(q => lineDistance(q, ring, true) < 0.05)), long = on.reduce((s, f) => s + dist(f.pts[0]!, f.pts[1]!), 0), all = ring.reduce((s, q, i) => s + dist(q, ring[(i + 1) % ring.length]!), 0)
    expect(b.maxX - b.minX).toBeGreaterThan(40)
    expect(all - long).toBeGreaterThan(2)
    expect(all - long).toBeLessThan(6)
  })
})
