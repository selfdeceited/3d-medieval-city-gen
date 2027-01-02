import { describe, expect, it } from 'vitest'
import { barriersOf } from '../../src/build/barriers.ts'
import { sectionOf, tidied } from '../../src/build/section.ts'
import { kindsOf, noEdits, type Edits } from '../../src/core/edits.ts'
import { bounds, dist, lerp, type Pt, type Ring } from '../../src/core/geom.ts'
import { Ground, prepareGround } from '../../src/core/ground.ts'
import { interpret } from '../../src/core/interpret.ts'
import { MeshBuffer } from '../../src/core/mesh.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan } from '../../src/plan/plan.ts'
import { areaOf, inShape } from '../../src/plan/poly.ts'

const flat = () => 0, square = (x: number, r: number): Ring => [[x - r, -r], [x + r, -r], [x + r, r], [x - r, r]]
const drawn = (f: (m: MeshBuffer) => void) => { const m = new MeshBuffer(); f(m); return [m.finish()] }

describe('the ground plan of a model', () => {
  it('is the outline of a block, and nothing above or below it', () => {
    const block = drawn(m => m.prism(square(0, 5), 0, 3, [0, 0, 0]))
    expect(areaOf(sectionOf(block, flat, 1.3))).toBeCloseTo(100, 1)
    expect(sectionOf(block, flat, 3.5)).toEqual([])
    // On higher ground the same block is low.
    expect(sectionOf(block, () => 2, 1.3)).toEqual([])
  })
  it('grows blocks that stand in each other together and keeps yards open', () => {
    expect(areaOf(sectionOf(drawn(m => { m.prism(square(0, 5), 0, 3, [0, 0, 0]); m.prism(square(5, 3), 0, 3, [0, 0, 0]) }), flat, 1))).toBeCloseTo(118, 1)
    const yard = sectionOf(drawn(m => { m.prism(square(0, 5), 0, 3, [0, 0, 0], {}); const inner = square(0, 4); inner.forEach((a, i) => m.wall(inner[(i + 1) % 4]!, a, 0, 3, [0, 0, 0])) }), flat, 1)
    expect(areaOf(yard)).toBeCloseTo(36, 1)
    expect([inShape([0, 0], yard), inShape([4.5, 0], yard)]).toEqual([false, true])
  })
  it('closes a town wall that has only two faces', () => {
    const s = sectionOf(drawn(m => { m.wall([0, 0], [40, 0], 0, 5, [0, 0, 0]); m.wall([40, 3], [0, 3], 0, 5, [0, 0, 0]) }), flat, 1)
    expect(areaOf(s)).toBeCloseTo(120, 1)
  })
  it('loses posts and planks and shuts narrow gaps', () => {
    const post: Ring = square(20, 0.3), plank: Ring = [[0, 20], [30, 20], [30, 20.2], [0, 20.2]], pair = [square(0, 5), square(10.4, 5)]
    const s = tidied([post, plank, ...pair], 0.6, 1.5)
    expect(s).toHaveLength(1)
    expect(areaOf(s)).toBeGreaterThan(203)
  })
})

const brief = { site: 'ford', population: 4000, seed: 3, walls: 'land', works: true } as const
const city = interpret(parseCityText(writeMap(mapOf(buildPlan(readBrief(brief)), 'Проба')), 'x')), options = defaultOptions(), ground = new Ground(city, prepareGround(city), options)
const around = (at: Pt, r: number): Ring => [[at[0] - r, at[1] - r], [at[0] + r, at[1] - r], [at[0] + r, at[1] + r], [at[0] - r, at[1] + r]]
const of = (frame: Ring, edits: Edits = noEdits(), c = city) => barriersOf(c, { ground, options, edits, kinds: kindsOf(c, options, edits) }, frame)

describe('walls and doors of a town', () => {
  const e = city.extent, all = of([[e.minX, e.minY], [e.maxX, e.minY], [e.maxX, e.maxY], [e.minX, e.maxY]])
  it.each(['old', 'burnt'] as const)('lead into ruins through their gaps: %s', ruin => {
    const some = city.houses.filter(h => h.role === 'house' && !h.gone && h.area > 50).slice(0, 12), edits = { ...noEdits(), houses: Object.fromEntries(some.map(h => [h.id, { ruin }])) }
    const before = some.map(h => of(around(h.centre, 1), noEdits())), after = some.map(h => of(around(h.centre, 1), edits))
    const inside = (l: typeof before) => some.filter((h, i) => inShape(h.centre, [h.ring]) && inShape(h.centre, l[i]!.solids)).length, walls = after.reduce((s, b) => s + areaOf(b.solids), 0)
    expect(inside(before)).toBeGreaterThan(8); expect(inside(after)).toBeLessThan(3)
    expect(walls).toBeGreaterThan(20); expect(walls).toBeLessThan(before.reduce((s, b) => s + areaOf(b.solids), 0) * 0.8)
  })
  it('cover the houses and leave the main roads free', () => {
    const plain = city.houses.filter(h => h.role === 'house' && !h.gone)
    expect(plain.filter(h => !inShape(h.centre, all.solids) && inShape(h.centre, [h.ring])).length).toBe(0)
    // A road may come to a gate at a slant; the passage itself is checked below.
    const gates = city.circuits.flatMap(c => c.gates.map(g => g.pos))
    const blocked = city.roads.flatMap(r => r.pts.slice(1).flatMap((b, i) => [0.25, 0.5, 0.75].map(t => lerp(r.pts[i]!, b, t)))).filter(p => inShape(p, all.solids) && !gates.some(g => dist(g, p) < 12))
    expect(blocked).toEqual([])
  })
  it('keep every gate open from side to side', () => {
    const gates = city.circuits.flatMap(c => c.gates)
    expect(gates.length).toBeGreaterThan(1)
    for (const g of gates) for (const s of [-5, -2, 0, 2, 5]) expect(inShape([g.pos[0] + g.dir[0] * s, g.pos[1] + g.dir[1] * s], all.solids)).toBe(false)
    expect(all.gates.length).toBeGreaterThanOrEqual(gates.length)
  })
  it('stop at the towers and the wall between them', () => {
    for (const c of city.circuits) {
      expect(c.towers.filter(t => !inShape(t, all.solids))).toEqual([])
      const middle = c.spans.map(([a, b]) => lerp(a, b, 0.5))
      expect(middle.filter(p => !inShape(p, all.solids)).length).toBeLessThan(Math.max(1, middle.length * 0.1))
    }
  })
  it('take only what is near the frame', () => {
    const h = city.houses.find(q => q.role === 'house')!, few = of(around(h.centre, 20)), box = bounds(few.solids)
    expect(few.solids.length).toBeGreaterThan(0)
    expect(few.doors.length).toBeLessThan(all.doors.length / 4)
    expect(box.maxX - box.minX).toBeLessThan(160)
  })
  it('forget a house that is gone', () => {
    const h = city.houses.find(q => q.role === 'house')!, without = { ...city, houses: city.houses.map(q => (q === h ? { ...q, gone: true as const } : q)) }
    expect(inShape(h.centre, of(around(h.centre, 20)).solids)).toBe(true)
    expect(inShape(h.centre, of(around(h.centre, 20), noEdits(), without).solids)).toBe(false)
  })
  it('leave the ward of a castle open behind its gate', () => {
    const castle = city.houses.find(q => q.role === 'castle')
    expect(castle).toBeDefined()
    const s = of(around(castle!.centre, 60)).solids, b = bounds([castle!.ring]), inside: Pt[] = []
    for (let x = b.minX; x < b.maxX; x += 2) for (let y = b.minY; y < b.maxY; y += 2) if (inShape([x, y], [castle!.ring])) inside.push([x, y])
    const free = inside.filter(p => !inShape(p, s)).length / inside.length
    expect(free).toBeGreaterThan(0.2)
    expect(free).toBeLessThan(0.9)
  })
})
