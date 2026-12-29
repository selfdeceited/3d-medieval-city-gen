import { describe, expect, it } from 'vitest'
import { buildCity } from '../../src/build/index.ts'
import { noEdits } from '../../src/core/edits.ts'
import { dist, lineDistance, type Pt } from '../../src/core/geom.ts'
import { prepareGround } from '../../src/core/ground.ts'
import { interpret } from '../../src/core/interpret.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { flowOf } from '../../src/core/water.ts'
import { BriefError, MOST, readBrief, type Brief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { applyEdit, EditError, placesOf, settle } from '../../src/plan/edit.ts'
import { flaws, weave } from '../../src/plan/fabric.ts'
import { gullyOf, sectionsOf } from '../../src/plan/brooks.ts'
import { slopeOf } from '../../src/plan/hills.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan, type Plan } from '../../src/plan/plan.ts'
import { bendAt } from '../../src/plan/oxbows.ts'
import { areaOf, common, inShape, join, lengthOf, walkLine } from '../../src/plan/poly.ts'

const brief = (more: object = {}): Brief => readBrief({ site: 'plain', relief: 'flat', epochs: 1, population: 2500, walls: 'none', castle: false, harbour: false, seed: 21, ...more })
const high = (p: Plan, q: Pt) => p.site.grid.read(p.site.height, q)
const sound = (p: Plan) => { const w = weave(p); expect(faults(p)).toEqual([]); expect(flaws(p, w)).toEqual([]); return w }
const cityOf = (p: Plan) => interpret(parseCityText(writeMap(mapOf(p, 'Town')), 'Town'))

describe('forms of hills', () => {
  const at: Pt = [500, 0], ring = (p: Plan, r: number) => [0, 60, 120, 180, 240, 300].map(a => high(p, [at[0] + r * Math.cos((a * Math.PI) / 180), at[1] + r * Math.sin((a * Math.PI) / 180)]))
  const hill = (more: object) => buildPlan(brief({ hills: [{ at, radius: 150, height: 60, ...more }] }))
  it('falls from the top to the foot for every top and steepness', () => {
    for (const top of ['round', 'flat', 'sharp', 'crater'] as const) for (const steep of [0.5, 1, 3]) {
      const h = Array.from({ length: 41 }, (_, i) => slopeOf(i / 20, { top, steep })), peak = h.indexOf(Math.max(...h))
      expect(Math.max(...h)).toBeCloseTo(1, 1)
      for (let i = peak + 1; i < h.length; i++) expect(h[i]!).toBeLessThanOrEqual(h[i - 1]! + 1e-9)
      expect(h.at(-1)!).toBeLessThan(top === 'sharp' || steep < 1 ? 0.2 : 0.02)
    }
  })
  it('keeps a table on a flat top and a bowl in a crater', () => {
    const flat = hill({ top: 'flat' }), crater = hill({ top: 'crater' }), base = high(buildPlan(brief()), at)
    expect(Math.max(...ring(flat, 45)) - Math.min(...ring(flat, 45))).toBeLessThan(4)
    expect(high(flat, at) - base).toBeGreaterThan(54)
    expect(Math.min(...ring(crater, 70)) - high(crater, at)).toBeGreaterThan(8)
  })
  it('stretches a hill along its direction', () => {
    const p = hill({ long: 3, turn: 90 })
    expect(high(p, [500, 200])).toBeGreaterThan(high(p, [650, 0]) + 15)
  })
  it('is the same hill without a form as before there were any', () => {
    const plain = hill({}), same = hill({ long: 1 })
    expect([...same.site.height]).toEqual([...plain.site.height])
  })
  it('raises a ridge along its line, and the town keeps to its foot', () => {
    const line: Pt[] = [[-500, 420], [0, 480], [500, 420]], p = buildPlan(brief({ ridges: [{ line, width: 300, height: 120, top: 'sharp', rough: 0.7, name: 'Dragon Back' }] })), w = sound(p), base = high(p, [0, -100])
    const crest = walkLine(line, 20).slice(5, -5).map(q => high(p, q) - base)
    expect(Math.min(...crest)).toBeGreaterThan(40)
    expect(Math.max(...crest)).toBeGreaterThan(90)
    for (const h of w.houses) expect(lineDistance(h.ring[0]!, line)).toBeGreaterThan(60)
    expect(mapOf(p, 'Town').given.labels?.some(l => l.name === 'Dragon Back')).toBe(true)
  })
})

describe('ravines', () => {
  const line: Pt[] = [[-20, 500], [10, 200], [-10, -200], [20, -500]], want = { line, width: 40, depth: 12 }
  const p = buildPlan(brief({ relief: 'hill', ravines: [want], avenues: [{ line: [[-300, 0], [300, 0]], width: 9 }], pins: [{ what: 'market', at: [-110, 0] }] })), w = sound(p)
  it('is as deep as asked, and has no houses inside', () => {
    const dry = buildPlan(brief({ relief: 'hill', pins: [{ what: 'market', at: [-110, 0] }] }))
    for (const q of [[10, 200], [0, 100], [-10, -200]] as Pt[]) expect(high(dry, q) - high(p, q)).toBeGreaterThan(7)
    expect(areaOf(p.site.rough)).toBeGreaterThan(20000)
    expect(areaOf(common(join([], ...w.houses.map(h => [h.ring])), p.site.rough))).toBeLessThan(5)
  })
  it('is crossed by the main road on a tall bridge', () => {
    const over = p.bridges.filter(b => b.deep)
    expect(over.length).toBeGreaterThan(0)
    const city = cityOf(p), { parts } = buildCity(city, prepareGround(city), defaultOptions(), noEdits()), [a, b] = over[0]!.line, mid: Pt = [(a![0] + b![0]) / 2, (a![1] + b![1]) / 2], floor = Math.min(...walkLine([a!, b!], 2).map(q => high(p, q)))
    const tops = parts.flatMap(o => Array.from({ length: o.positions.length / 3 }, (_, i) => i * 3).filter(i => Math.abs(o.positions[i]! - mid[0]) < 12 && Math.abs(o.positions[i + 1]! - mid[1]) < 12).map(i => o.positions[i + 2]!))
    expect(Math.max(...tops) - floor).toBeGreaterThan(6)
  })
  it('gives a brook its water at the bottom', () => {
    const wet = buildPlan(brief({ ravines: [{ ...want, brook: true }] }))
    sound(wet)
    expect(wet.site.rivers.some(r => r.brook)).toBe(true)
    expect(high(wet, [10, 200])).toBeLessThan(1.5)
  })
  it('is steep outside its bends and gentle inside them', () => {
    // A quarter turn to the left: its inner side is the left one.
    const bend = { line: [[-120, 0], [-40, 4], [0, 40], [4, 120]] as Pt[], width: 40, depth: 14, water: 0, wish: 0, heads: [false, false] as const, face: [0, 0] as Pt }, section = sectionsOf(bend), inner = section(-34, 34).half, outer = section(-10, 10).half
    expect(inner).toBeGreaterThan(1.5 * outer)
    expect(inner + outer).toBeLessThan(48)
  })
  it('winds between its points as much as it is told to', () => {
    const at = (wind?: number) => gullyOf({ line: [[0, -250], [0, 250]], width: 40, depth: 10, ...(wind === undefined ? {} : { wind }) }, 0, [], () => 1e4, 1000, [1, 0]).line, long = (wind?: number) => lengthOf(at(wind)) / 500
    expect(long(0)).toBeCloseTo(1, 2)
    expect(long()).toBeGreaterThan(1.05)
    expect(long(1)).toBeGreaterThan(long() + 0.05)
    expect(long(1)).toBeLessThan(2)
  })
  it('has short side gullies when it is long', () => {
    const wishes = p.site.gullies.filter(g => g.wish === 0)
    expect(wishes.length).toBeGreaterThan(1)
    for (const g of wishes.slice(1)) { expect(g.width).toBeLessThan(wishes[0]!.width); expect(lineDistance(g.line[0]!, wishes[0]!.line)).toBeLessThan(1) }
  })
  it('comes by itself on the site of ravines, and an empty list leaves none', () => {
    const own = buildPlan(readBrief({ site: 'ravines', population: 4000, seed: 2 })), none = buildPlan(readBrief({ site: 'ravines', population: 4000, seed: 2, ravines: [] }))
    expect(own.brief.ravines!.length).toBeGreaterThan(0)
    expect(none.brief.ravines ?? []).toEqual([])
  })
})

describe('still water beside a river', () => {
  const river = { line: [[-2000, -260], [-160, -262], [2000, -260]] as Pt[], width: 24 }, oxbow = { at: [120, 10] as Pt, radius: 45, width: 12, turn: 270 }, backwater = { at: [-160, -225] as Pt, radius: 30 }
  const p = buildPlan(brief({ river: 'ford', rivers: [river], oxbows: [oxbow], backwaters: [backwater], pins: [{ what: 'market', at: [0, 0] }] })), w = sound(p)
  it('lays the oxbow as a pond that houses and roads go around', () => {
    const pond = p.ponds.find(o => o.wish === -1)!
    expect(pond).toBeDefined()
    const { given } = mapOf(p, 'Town')
    expect(given.oxbows).toBe(1)
    expect(areaOf(common([given.ponds![0]!], [pond.ring]))).toBeGreaterThan(0.85 * areaOf([pond.ring]))
    expect(areaOf(common(join([], ...w.houses.map(h => [h.ring])), [pond.ring]))).toBeLessThan(0.5)
    for (const r of p.roads) for (const q of walkLine(r.line, 3)) expect(inShape(q, [pond.ring])).toBe(false)
  })
  it('joins the backwater to the river, without a current of its own', () => {
    const still = p.site.rivers.filter(r => r.still)
    expect(still.length).toBeGreaterThan(0)
    expect(Math.min(...still.flatMap(r => r.line.map(q => dist(q, backwater.at))))).toBeLessThan(30)
    const city = cityOf(p), lines = city.rivers.filter(r => r.still), grid = { x0: -400, y0: -400, cell: 8, nx: 101, ny: 101 }
    expect(lines.length).toBe(still.length)
    expect([...flowOf(city, grid)]).toEqual([...flowOf({ ...city, rivers: city.rivers.filter(r => !r.still) }, grid)])
  })
  it('tells why a backwater has no place', () => {
    expect(buildPlan(brief({ backwaters: [backwater] })).issues.map(i => i.what)).toContain('backwater')
    expect(buildPlan(brief({ river: 'ford', rivers: [river], backwaters: [{ at: [0, 500], radius: 20 }] })).issues.map(i => i.what)).toContain('backwater')
  })
  it('takes the backwater along when the river moves, and away with it', () => {
    const moved = applyEdit(p, { do: 'move', key: 'river:0:1', at: [-160, -300] }), gone = applyEdit(p, { do: 'remove', key: 'river:0' })
    expect(settle(moved).backwaters![0]!.at[1]).toBeLessThan(backwater.at[1] - 20)
    expect(settle(gone).backwaters ?? []).toEqual([])
  })
  it('fits an oxbow to the river beside it: a narrow old bed whose ends look at the water', () => {
    for (const at of [[120, -60], [-300, -120], [400, -420], [0, 0]] as Pt[]) {
      const { line, width } = bendAt(at, p.site.rivers), long = lengthOf(line), ends = [line[0]!, line.at(-1)!].map(q => lineDistance(q, river.line)), far = Math.max(...line.map(q => lineDistance(q, river.line)))
      expect(width).toBeLessThan(0.7 * river.width)
      expect(long / width).toBeGreaterThan(8)
      expect(long / width).toBeLessThan(45)
      expect(Math.min(...ends)).toBeGreaterThan(river.width / 2 + width / 2)
      expect(Math.max(...ends)).toBeLessThan(far)
      expect(Math.min(...line.map(q => dist(q, at)))).toBeLessThan(60)
    }
  })
  it('still reads an oxbow given by its middle and radius', () => {
    const [o] = brief({ oxbows: [oxbow] }).oxbows!
    expect(o!.width).toBe(12)
    for (const q of o!.line) expect(dist(q, oxbow.at)).toBeCloseTo(39, -1)
  })
  it('lets a winding river leave them behind', () => {
    const all = [1, 2, 3, 4].map(seed => buildPlan(readBrief({ site: 'oxbows', population: 3000, seed })).brief)
    expect(all.some(b => b.oxbows?.length)).toBe(true)
    expect(all.some(b => b.backwaters?.length)).toBe(true)
    for (const b of all) for (const o of b.oxbows ?? []) expect(lengthOf(o.line) / o.width).toBeGreaterThan(6)
  })
})

describe('editing the shapes of the land', () => {
  const start = buildPlan(brief({ rivers: [{ line: [[-2000, -300], [2000, -300]], width: 24 }], river: 'ford' }))
  it('adds, changes, moves and removes each of them', () => {
    const cases = [
      { add: { kind: 'ridge', line: [[-300, 420], [300, 460]] as Pt[] }, set: { height: 80, width: 260, top: 'flat', steep: 2, rough: 0.2, name: 'Old Wall' }, point: ':0' },
      { add: { kind: 'ravine', line: [[320, 300], [330, -100]] as Pt[] }, set: { width: 50, depth: 15, wind: 0.8, brook: true }, point: ':0' },
      { add: { kind: 'oxbow', at: [-260, 60] as Pt }, set: { width: 14 }, point: '' },
      { add: { kind: 'backwater', at: [60, -262] as Pt }, set: { radius: 28 }, point: '' },
    ] as const
    for (const { add, set, point } of cases) {
      const key = `${add.kind}:0`, place = (p: Plan) => placesOf(p).find(o => o.key === key)
      const made = applyEdit(start, { do: 'add', ...add }), changed = applyEdit(made, { do: 'set', key, to: set }), was = place(changed)!, from = was.line?.[0] ?? was.at
      expect(place(changed), add.kind).toMatchObject(Object.fromEntries(Object.entries(set).filter(([k]) => k !== 'name')))
      const moved = applyEdit(changed, { do: 'move', key: key + point, at: [from[0] + 15, from[1] + 5] }), now = place(moved)!
      expect(dist(now.line?.[0] ?? now.at, from), add.kind).toBeGreaterThan(8)
      expect(place(applyEdit(moved, { do: 'remove', key })), add.kind).toBeUndefined()
      expect(() => applyEdit(made, { do: 'set', key, to: { houses: 4 } })).toThrow(EditError)
    }
  })
  it('gives a river steep banks and takes them away', () => {
    const tall = applyEdit(start, { do: 'set', key: 'river:0', to: { banks: 14 } })
    expect(settle(tall).rivers![0]!.banks).toBe(14)
    expect(high(tall, [400, -262])).toBeGreaterThan(high(start, [400, -262]) + 3)
    expect(settle(applyEdit(tall, { do: 'set', key: 'river:0', to: { banks: 0 } })).rivers![0]!.banks).toBeUndefined()
  })
  it('gives a hill a form of its own', () => {
    const made = applyEdit(start, { do: 'add', kind: 'hill', at: [0, 450] }), key = placesOf(made).filter(o => o.kind === 'hill').at(-1)!.key
    const shaped = applyEdit(made, { do: 'set', key, to: { top: 'crater', steep: 2, long: 2, turn: 30, rough: 0.5 } })
    expect(settle(shaped).hills!.at(-1)).toMatchObject({ top: 'crater', steep: 2, long: 2, turn: 30, rough: 0.5 })
    expect(settle(applyEdit(shaped, { do: 'set', key, to: { top: 'round', steep: 1, rough: 0 } })).hills!.at(-1)).not.toHaveProperty('top')
  })
  it('stops at the most there can be', () => {
    const full = buildPlan(brief({ oxbows: Array.from({ length: MOST.oxbows }, (_, i) => ({ at: [-900 + i * 150, 900], radius: 40, width: 10 })) }))
    expect(() => applyEdit(full, { do: 'add', kind: 'oxbow', at: [0, 600] })).toThrow(EditError)
  })
  it('refuses broken numbers', () => {
    for (const bad of [{ hills: [{ at: [0, 0], radius: 100, height: 20, top: 'cone' }] }, { ridges: [{ line: [[0, 0]], width: 200, height: 20 }] }, { ravines: [{ line: [[0, 0], [9, 9]], width: 2, depth: 5 }] }, { oxbows: [{ at: [0, 0], radius: 5, width: 10 }] }, { rivers: [{ line: [[0, 0], [90, 9]], width: 20, banks: 400 }] }]) expect(() => brief(bad)).toThrow(BriefError)
  })
})

describe('light of a lighthouse', () => {
  it('is told to the scene with its height and size', () => {
    const p = buildPlan(brief({ halls: [{ at: [0, 330], size: [16, 16], form: 'lighthouse', name: 'Lighthouse' }] })), city = cityOf(p)
    const built = buildCity(city, prepareGround(city), defaultOptions(), noEdits())
    expect(built.beacons).toHaveLength(1)
    const [b] = built.beacons
    expect(dist([b!.at[0], b!.at[1]], [0, 330])).toBeLessThan(25)
    expect(b!.at[2]).toBeGreaterThan(high(p, [0, 330]) + 10)
    expect(b!.room).toBeGreaterThan(0.5)
  })
})
