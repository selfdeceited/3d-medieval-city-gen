import { describe, expect, it } from 'vitest'
import { buildCity } from '../../src/build/index.ts'
import { banksOf } from '../../src/build/environment/moles.ts'
import { isLanding, pierHalf } from '../../src/build/environment/props.ts'
import { streetMask } from '../../src/core/streets.ts'
import { ThingLayer, trunksOf, Ways } from '../../src/build/things/lay.ts'
import { noEdits } from '../../src/core/edits.ts'
import { dist, lineDistance, type Pt } from '../../src/core/geom.ts'
import { prepareGround, WATER_LEVEL } from '../../src/core/ground.ts'
import { interpret } from '../../src/core/interpret.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { Solid, Walker, type World } from '../../src/core/walk.ts'
import { BriefError, readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { applyEdit, EditError, placesOf, settle } from '../../src/plan/edit.ts'
import { flaws, weave } from '../../src/plan/fabric.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan, type Plan } from '../../src/plan/plan.ts'
import { shoreGap } from '../../src/plan/site.ts'

/** A straight strait: the town in the south, another shore 160 m further north. */
const strait: Pt[] = [[-4000, 150], [4000, 150], [4000, 310], [-4000, 310]], bay: Pt[] = [[-4000, 150], [4000, 150], [4000, 4000], [-4000, 4000]]
const brief = (sea: Pt[], more: object = {}) => readBrief({ site: 'plain', relief: 'flat', epochs: 2, population: 3000, walls: 'none', castle: false, harbour: false, seed: 5, facing: 'n', seas: [sea], pins: [{ what: 'market', at: [0, 0] }], ...more })
const sound = (p: Plan) => { const w = weave(p); expect(faults(p)).toEqual([]); expect(flaws(p, w)).toEqual([]); return w }
const wharf: Pt[] = [[-200, 140], [200, 165]], mole: Pt[] = [[-260, 140], [-260, 220], [-200, 270]], ferry: Pt[] = [[60, 140], [60, 320]]

describe('jetties along a shore', () => {
  const p = buildPlan(brief(bay, { wharves: [wharf] })), all = p.wharves[0]!
  it('line the whole stretch, from the land into the water, apart from each other', () => {
    sound(p)
    expect(p.issues).toEqual([])
    expect(all.length).toBeGreaterThanOrEqual(11)
    expect(p.facts.jetties).toBe(all.length)
    expect(Math.min(...all.map(j => j[0][0]))).toBeLessThan(-180)
    expect(Math.max(...all.map(j => j[0][0]))).toBeGreaterThan(165)
    for (const [a, b] of all) { expect(shoreGap(p.site, a)).toBeGreaterThan(0); expect(shoreGap(p.site, b)).toBeLessThan(0) }
    all.forEach((a, i) => all.slice(i + 1).forEach(b => expect(dist(a[0], b[0])).toBeGreaterThan(14)))
  })
  it('leave room for the harbour, a breakwater and a ferry', () => {
    const q = buildPlan(brief(strait, { harbour: true, wharves: [wharf], moles: [{ line: [[-100, 140], [-100, 190]], width: 8 }], ferries: [ferry] }))
    sound(q)
    expect(q.harbours.length).toBe(1)
    expect(q.moles.length).toBe(1)
    expect(q.wharves[0]!.length).toBeGreaterThan(2)
    for (const j of q.wharves[0]!) { for (const h of q.harbours.flatMap(o => o.piers)) expect(lineDistance(j[1], h)).toBeGreaterThan(9); expect(lineDistance(j[1], q.moles[0]!.line)).toBeGreaterThan(10); expect(dist(j[0], q.ferries[0]!.line[0]!)).toBeGreaterThan(12) }
  })
  it('says when the line is far from any water', () => {
    const q = buildPlan(brief(bay, { wharves: [[[-100, -200], [100, -200]]] }))
    expect(q.issues.map(i => i.what)).toEqual(['wharf'])
    expect(q.wharves.flat()).toEqual([])
    expect(q.facts.jetties).toBe(0)
  })
  it('are not told of when nobody asked for them', () => { expect(buildPlan(brief(bay)).facts.jetties).toBeUndefined() })
})

describe('a breakwater', () => {
  it('begins at the shore and stays in the water', () => {
    const p = buildPlan(brief(bay, { moles: [{ line: [[-260, 0], ...mole], width: 8 }] })), [m] = p.moles
    sound(p)
    expect(p.issues).toEqual([])
    expect(m!.width).toBe(8)
    expect(shoreGap(p.site, m!.line[0]!)).toBeGreaterThan(0)
    expect(shoreGap(p.site, m!.line[0]!)).toBeLessThan(12)
    expect(shoreGap(p.site, m!.line.at(-1)!)).toBeLessThan(-60)
  })
  it('may stand apart from the land, but not on it', () => {
    expect(buildPlan(brief(bay, { moles: [{ line: [[-60, 260], [60, 260]], width: 8 }] })).moles[0]!.line).toEqual([[-60, 260], [60, 260]])
    const q = buildPlan(brief(bay, { moles: [{ line: [[-60, -260], [60, -260]], width: 8 }] }))
    expect(q.issues.map(i => i.what)).toEqual(['mole'])
    expect(q.moles).toEqual([])
  })
})

describe('a ferry', () => {
  const nuclei = [{ kind: 'market' }, { kind: 'colony', name: 'Overriver', at: [40, 460], across: true }]
  it('goes where it is drawn, with roads to both ends', () => {
    const p = buildPlan(brief(strait, { bridges: [], ferries: [ferry], nuclei }))
    sound(p)
    expect(p.issues).toEqual([])
    expect(p.ferries.length).toBe(1)
    const [a, b] = p.ferries[0]!.line as [Pt, Pt]
    expect(dist(a, [60, 150])).toBeLessThan(15)
    expect(dist(b, [60, 310])).toBeLessThan(15)
    for (const e of [a, b]) expect(Math.min(...p.roads.map(r => lineDistance(e, r.line)))).toBeLessThan(20)
  })
  it('may lead to a shore where nobody lives, and the road goes on from there', () => {
    const p = buildPlan(brief(strait, { ferries: [ferry] }))
    sound(p)
    expect(p.issues).toEqual([])
    expect(p.roads.some(r => r.line.some(q => q[1] > 600))).toBe(true)
  })
  it('is refused where there is no water between its ends', () => {
    const q = buildPlan(brief(bay, { ferries: [[[-150, 140], [150, 140]]] }))
    expect(q.issues.map(i => i.what)).toEqual(['ferry'])
    expect(q.ferries).toEqual([])
  })
})

describe('the shore as a whole', () => {
  const p = buildPlan(brief(strait, { wharves: [[[-200, 140], [0, 140]]], moles: [{ line: mole.slice(0, 2), width: 8 }], ferries: [ferry] }))
  it('stays the same when the choices of the generator are written down', () => {
    const q = buildPlan(settle(p))
    expect(JSON.stringify([q.wharves, q.moles, q.ferries, q.roads])).toBe(JSON.stringify([p.wharves, p.moles, p.ferries, p.roads]))
  })
  it('refuses nonsense', () => {
    for (const bad of [{ wharves: [[[0, 0]]] }, { ferries: [[[0, 0], [1, 1], [2, 2]]] }, { moles: [{ line: mole, width: 90 }] }, { ferries: Array.from({ length: 5 }, () => ferry) }]) expect(() => brief(strait, bad)).toThrow(BriefError)
  })
  it('is drawn, changed and removed', () => {
    const bare = buildPlan(brief(strait)), one = applyEdit(applyEdit(applyEdit(bare, { do: 'add', kind: 'wharf', line: [[-200, 140], [0, 140]] }), { do: 'add', kind: 'mole', line: mole.slice(0, 2) }), { do: 'add', kind: 'ferry', line: ferry })
    expect(placesOf(one).filter(o => ['wharf', 'mole', 'ferry'].includes(o.kind)).map(o => [o.key, o.name])).toEqual([['wharf:0', 'Jetties'], ['mole:0', 'Breakwater'], ['ferry:0', 'Ferry']])
    expect(applyEdit(one, { do: 'set', key: 'mole:0', to: { width: 12 } }).moles[0]!.width).toBe(12)
    const moved = applyEdit(one, { do: 'move', key: 'ferry:0:1', at: [120, 310] })
    expect(dist(moved.ferries[0]!.line[1]!, [120, 310])).toBeLessThan(15)
    expect(applyEdit(one, { do: 'move', key: 'wharf:0:1', at: [40, 140] }).facts.jetties!).toBeGreaterThanOrEqual(one.facts.jetties!)
    expect(() => applyEdit(one, { do: 'move', key: 'ferry:0:0.5', at: [60, 200] })).toThrow(EditError)
    expect(() => applyEdit(one, { do: 'set', key: 'wharf:0', to: { width: 4 } })).toThrow(EditError)
    expect(() => applyEdit(bare, { do: 'add', kind: 'ferry', line: [[0, 0], [10, 0]] })).toThrow(EditError)
    const none = ['wharf:0', 'mole:0', 'ferry:0'].reduce((q, key) => applyEdit(q, { do: 'remove', key }), one)
    expect([none.wharves.flat(), none.moles, none.ferries]).toEqual([[], [], []])
  })

  const city = interpret(parseCityText(writeMap(mapOf(p, 'x')), 'x')), o = defaultOptions(), { houses, parts, trees, built: { ground, kinds } } = buildCity(city, prepareGround(city), o, noEdits()), banks = banksOf(city, ground)
  const t = city.town, plan = { x0: t.minX, y0: t.minY, w: t.maxX - t.minX, h: t.maxY - t.minY }, ways = new Ways(streetMask(city, plan, 1024), plan), things = new ThingLayer(city, ground, ways, o).lay(kinds, o, noEdits(), trunksOf(trees))
  const level = (x: number, y: number) => ground.height(x, y), solids = [...houses, ...parts].filter(m => m.layer === 'base').map(m => new Solid(m, level))
  const world: World = { level, shore: -0.9, inside: (x, y) => ground.contains(x, y), solids: (x, y) => solids.filter(s => s.near(x, y, 1)), trunks: () => [] }
  it('lets a walker go from the shore along the breakwater to its beacon', () => {
    const [{ pts, deck, half, head }] = banks as [(typeof banks)[number]]
    expect(half).toBe(4)
    expect(head).not.toBeNull()
    expect(ground.height(...pts[0]!)).toBeGreaterThan(-0.5)
    expect(Math.abs(deck[0]! - ground.height(...pts[0]!))).toBeLessThan(0.3)
    const k = new Walker(world), goal = pts.findLast(q => dist(q, head!.at) > 3)!
    k.place(pts[0]!)
    for (const to of pts.slice(1, pts.indexOf(goal) + 1)) for (let s = 0; s < 120 && dist(k.at, to) > 0.4; s++) { const l = dist(k.at, to); k.move(((to[0] - k.at[0]) / l) * 0.1, ((to[1] - k.at[1]) / l) * 0.1) }
    expect(dist(k.at, goal)).toBeLessThan(0.5)
    expect(k.z).toBeGreaterThan(WATER_LEVEL + 1)
  })
  it('keeps boats at the jetties, no cranes, and one barge at the ferry', () => {
    const small = new Set(city.piers.flatMap((q, i) => (pierHalf(q) < 1.6 ? [`p${i}`] : []))), wide = new Set(city.piers.flatMap((q, i) => (isLanding(pierHalf(q)) ? [`p${i}`] : []))), here = things.filter(t => small.has(t.place))
    expect(small.size).toBe(p.facts.jetties)
    expect(wide.size).toBe(2)
    expect(here.some(t => t.kind === 'boat')).toBe(true)
    expect(here.some(t => t.kind === 'crane' || t.kind === 'derrick')).toBe(false)
    expect(things.filter(t => t.kind === 'ferry').map(t => wide.has(t.place))).toEqual([true])
    for (const t of things) expect(lineDistance([t.x, t.y], banks[0]!.pts)).toBeGreaterThan(4)
  })
})
