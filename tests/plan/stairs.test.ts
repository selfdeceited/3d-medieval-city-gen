import { describe, expect, it } from 'vitest'
import { stepsOf } from '../../src/build/environment/stairs.ts'
import { buildCity } from '../../src/build/index.ts'
import { noEdits } from '../../src/core/edits.ts'
import { dist, lineDistance, scale, sub, unit, type Pt } from '../../src/core/geom.ts'
import { prepareGround } from '../../src/core/ground.ts'
import { readMap, writeMap } from '../../src/core/ownMap.ts'
import { interpret } from '../../src/core/interpret.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { flightsOf, footways, NO_STAIRS, stairsOf, USUAL_STAIRS } from '../../src/core/stairs.ts'
import { Solid, Walker, type World } from '../../src/core/walk.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { drawPlan } from '../../src/plan/draw.ts'
import { weave } from '../../src/plan/fabric.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan } from '../../src/plan/plan.ts'

const town = (b: object) => { const p = buildPlan(readBrief({ population: 2500, ...b })), w = weave(p); return { p, w, map: mapOf(p, 'Холмы', w) } }
const slope = (x: number) => x * 0.25

describe('steep lanes', () => {
  it('get steps only where they climb', () => {
    const lane = { pts: [[0, 0], [60, 0]] as Pt[], width: 3 }, bent = (x: number) => (x < 20 ? 0 : (x - 20) * 0.25)
    const [f, ...rest] = flightsOf([lane], [], bent, 0.14)
    expect(rest).toEqual([])
    expect(f!.pts[0]![0]).toBeGreaterThan(17)
    expect(f!.pts.at(-1)![0]).toBeCloseTo(60, 3)
    expect(flightsOf([lane], [], x => x * 0.1, 0.14)).toEqual([])
    expect(flightsOf([lane], [], bent, NO_STAIRS)).toEqual([])
  })
  it('run uphill and leave crossings free', () => {
    const lane = { pts: [[60, 0], [0, 0]] as Pt[], width: 3 }, all = flightsOf([lane], [{ pts: [[30, -20], [30, 20]], width: 8 }], slope, 0.14)
    expect(all).toHaveLength(2)
    for (const { pts } of all) { expect(pts.at(-1)![0]).toBeGreaterThan(pts[0]![0]); expect(pts.every(p => Math.abs(p[0] - 30) >= 4)).toBe(true) }
  })
  it('have even risers', () => {
    const z = Array.from({ length: 21 }, (_, i) => i * 0.2), steps = stepsOf(z)
    expect(steps.at(-1)!.top).toBeCloseTo(4, 6)
    steps.slice(1).forEach((s, i) => { expect(s.top - steps[i]!.top).toBeCloseTo(4 / steps.length, 6); expect(s.from).toBeGreaterThan(steps[i]!.from) })
    expect(4 / steps.length).toBeLessThan(0.19)
  })
  it('are known in older maps too', () => {
    const old = [{ pts: [], width: 3 }, { pts: [], width: 4.4 }, { pts: [], width: 7 }]
    expect(footways(old).map(l => l.width)).toEqual([3, 4.4])
    expect(footways([{ pts: [], width: 7, foot: true }, { pts: [], width: 3, foot: false }]).map(l => l.width)).toEqual([7])
  })
})

describe('stairs of a town', () => {
  const { map, w, p } = town({ site: 'ridges', seed: 1 }), c = interpret(map), o = defaultOptions(), { houses, parts, built: { ground } } = buildCity(c, prepareGround(c), o, noEdits()), level = (x: number, y: number) => ground.height(x, y), flights = stairsOf(c, level, o.roads.stairs)
  it('can be walked up and down', () => {
    const solids = [...houses, ...parts].filter(q => q.layer === 'base').map(q => new Solid(q, level)), world: World = { level, shore: -0.9, inside: (x, y) => ground.contains(x, y), solids: (x, y) => solids.filter(s => s.near(x, y, 1)), trunks: () => [] }
    expect(flights.length).toBeGreaterThan(12)
    let stuck = 0
    for (const f of flights) for (const way of [f.pts, [...f.pts].reverse()]) {
      const k = new Walker(world)
      k.place(way[0]!)
      for (const to of way) for (let s = 0; s < 40 && dist(k.at, to) > 0.3; s++) k.move(...scale(unit(sub(to, k.at)), 0.1))
      if (dist(k.at, way.at(-1)!) > 1) stuck++
    }
    expect(stuck).toBeLessThanOrEqual(Math.floor(0.03 * 2 * flights.length))
  })
  it('stay off the streets for carts', () => {
    const wide = [...map.roads, ...map.given.lanes.filter(l => !l.foot)]
    for (const f of flights) for (const q of f.pts) for (const r of wide) expect(lineDistance(q, r.pts)).toBeGreaterThan(r.width / 2)
  })
  it('are drawn on the plan', () => {
    expect(drawPlan(p, { labels: false, fabric: w })).toContain('class="stairs"')
    const flat = town({ site: 'plain', seed: 1 })
    expect(stairsOf(flat.map, (x, y) => flat.p.site.grid.read(flat.p.site.height, [x, y]), USUAL_STAIRS)).toEqual([])
  })
  it('keep the marks of the lanes in a file', () => {
    const back = readMap(JSON.parse(writeMap(map)), 'Холмы', r => { throw new Error(r) })
    expect(back.given.lanes.map(l => l.foot)).toEqual(map.given.lanes.map(l => l.foot))
  })
})
