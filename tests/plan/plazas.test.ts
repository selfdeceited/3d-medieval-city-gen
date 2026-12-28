import { describe, expect, it } from 'vitest'
import { centroid, dist, lineDistance, pointInRing, signedArea, type Pt } from '../../src/core/geom.ts'
import { Ground, prepareGround } from '../../src/core/ground.ts'
import { interpret } from '../../src/core/interpret.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { BriefError, readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { applyEdit, EditError, placesOf, settle } from '../../src/plan/edit.ts'
import { flaws, weave } from '../../src/plan/fabric.ts'
import { mapOf } from '../../src/plan/map.ts'
import { rectOf } from '../../src/plan/plazas.ts'
import { buildPlan, type Plan } from '../../src/plan/plan.ts'
import { areaOf, common } from '../../src/plan/poly.ts'

const long: Pt[] = [[-140, 10], [140, 40], [130, 110], [-150, 80]]
const brief = (more: object = {}) => readBrief({ site: 'plain', relief: 'flat', epochs: 2, population: 7000, walls: 'land', castle: true, harbour: false, seed: 21, squares: [long], ...more })
const two = [{ at: [-105, 50] as Pt, size: [30, 40], name: 'Дворец' }, { at: [95, 72] as Pt, size: [30, 40], model: 'town-hall-1' }]
const sound = (p: Plan) => { const w = weave(p); expect(faults(p)).toEqual([]); expect(flaws(p, w)).toEqual([]); return w }

describe('squares and buildings of the brief', () => {
  const p = buildPlan(brief({ halls: two }))
  it('gives the market the form that was drawn', () => {
    const w = sound(p)
    expect(p.issues).toEqual([])
    expect(areaOf(common([p.market], [long])) / signedArea(long)).toBeGreaterThan(0.98)
    expect(signedArea(p.market)).toBeLessThan(signedArea(long) * 1.12)
    expect(pointInRing(p.anchors.market, long)).toBe(true)
    // Houses stand around it.
    expect(w.houses.filter(h => lineDistance(centroid(h.ring), p.market, true) < 25).length).toBeGreaterThan(20)
  })
  it('keeps the ground of the buildings free and turns them to each other', () => {
    const [a, b] = p.halls
    expect(a!.at).toEqual([-105, 50])
    expect(Math.cos(((a!.turn - b!.turn) * Math.PI) / 180)).toBeCloseTo(-1, 3)
    expect(Math.abs(a!.turn < 180 ? a!.turn : a!.turn - 360)).toBeLessThan(15)
    const map = mapOf(p, 'x')
    for (const h of p.halls) for (const r of map.buildings) expect(areaOf(common([h.ring], [r]))).toBe(0)
    expect(map.given.halls).toEqual([{ at: a!.at, turn: a!.turn, name: 'Дворец' }, { at: b!.at, turn: b!.turn, model: 'town-hall-1' }])
  })
  it('gives a building in the quarters a yard and a way to it', () => {
    const q = buildPlan(brief({ squares: undefined, walls: 'none', castle: false, halls: [{ at: [170, -60], size: [40, 50] }] }))
    sound(q)
    const yard = q.squares.find(r => pointInRing(q.halls[0]!.at, r))!
    expect(signedArea(yard)).toBeGreaterThan(40 * 50 * 1.3)
    const w = weave(q), ways = [...q.roads.map(r => r.line), ...w.lanes.map(l => l.line)]
    expect(Math.min(...ways.flat().map(o => (pointInRing(o, yard) ? 0 : lineDistance(o, yard, true))))).toBeLessThan(6)
  })
  it('moves a building off the water and a street, or says that there is no room', () => {
    const line: Pt[] = [[-200, 150], [200, 150]], q = buildPlan(brief({ avenues: [{ line, width: 10 }], halls: [{ at: [40, 152], size: [24, 24] }] }))
    sound(q)
    expect(lineDistance(q.halls[0]!.at, line)).toBeGreaterThan(16)
    expect(dist(q.halls[0]!.at, [40, 152])).toBeLessThan(40)
    // Written down, it stays where it went.
    expect(buildPlan(settle(q)).halls).toEqual(q.halls)
    const far = buildPlan(brief({ halls: [{ at: [900, 900], size: [24, 24], name: 'Далёкий' }], squares: [long, [[800, 0], [860, 0], [860, 60], [800, 60]]] }))
    expect(far.halls).toEqual([])
    expect(far.issues.map(i => i.what).sort()).toEqual(['hall', 'square'])
  })
  it('refuses nonsense', () => {
    expect(() => brief({ squares: [[[0, 0], [1, 1]]] })).toThrow(BriefError)
    expect(() => brief({ halls: [{ at: [0, 0], size: [2, 30] }] })).toThrow(BriefError)
    expect(() => brief({ halls: [{ at: [0, 0], size: [20, 30], model: '../x' }] })).toThrow(BriefError)
    expect(() => brief({ halls: [{ at: [0, 0], size: [20, 30], height: 3 }] })).toThrow(BriefError)
  })
})

describe('edits of squares and buildings', () => {
  const p = buildPlan(brief({ halls: two }))
  it('moves a square with all that stands on it', () => {
    const at = placesOf(p).find(o => o.key === 'square:0')!.at, q = applyEdit(p, { do: 'move', key: 'square:0', at: [at[0] + 20, at[1] - 40] })
    expect(q.halls[0]!.at).toEqual([-85, 10])
    expect(q.anchors.market).toEqual([p.anchors.market[0] + 20, p.anchors.market[1] - 40])
    sound(q)
  })
  it('makes the land of a drawn square even, and the ground of its buildings level', () => {
    const line: Pt[] = [[-130, -32], [130, -32], [130, 32], [-130, 32]], q = buildPlan(brief({ relief: 'slope', seed: 9, castle: false, squares: [line], halls: [{ at: [-95, 0], size: [45, 50] }] }))
    const city = interpret(parseCityText(writeMap(mapOf(q, 'Склон')), 'Склон')), ground = new Ground(city, prepareGround(city), defaultOptions()), row = Array.from({ length: 14 }, (_, i) => ground.height(-60 + i * 14, 0))
    expect(sound(q).houses.length).toBeGreaterThan(300)
    // The land falls by dozens of metres here; the paving goes down with it, without humps.
    expect(row[0]! - row.at(-1)!).toBeGreaterThan(3)
    for (let i = 1; i < row.length; i++) expect(Math.abs(row[i]! - row[i - 1]!) / 14).toBeLessThan(0.1)
    const own = q.halls[0]!.ring.map(p => ground.height(...p))
    expect(Math.max(...own) - Math.min(...own)).toBeLessThan(0.3)
  })
  it('builds no houses in a pond inside the border', () => {
    const q = buildPlan(brief({ squares: undefined, pins: [{ what: 'market', at: [0, 0] }], outline: [rectOf([0, 0], 0, [600, 800])], seas: [rectOf([170, 160], 0, [90, 110])] })), w = weave(q)
    expect(areaOf(q.site.water)).toBeGreaterThan(5000)
    expect(w.houses.length).toBeGreaterThan(300)
    expect(areaOf(common(w.houses.map(h => h.ring), q.site.water))).toBeLessThan(20)
    expect(flaws(q, w)).toEqual([])
  })
  it('bends and removes a square, and draws another', () => {
    expect(applyEdit(p, { do: 'move', key: 'square:0:2', at: [150, 120] }).brief.squares![0]![2]).toEqual([150, 120])
    const one = applyEdit(p, { do: 'add', kind: 'square', line: rectOf([0, -110], 10, [50, 70]) as Pt[] })
    expect(one.squares).toHaveLength(p.squares.length + 1)
    sound(one)
    expect(applyEdit(one, { do: 'remove', key: 'square:1' }).squares).toHaveLength(p.squares.length)
    expect(() => applyEdit(p, { do: 'add', kind: 'square', line: rectOf([4000, 0], 0, [50, 70]) as Pt[] })).toThrow(EditError)
  })
  it('puts, turns, resizes and removes a building', () => {
    const one = applyEdit(p, { do: 'add', kind: 'hall', at: [60, -120], hall: { model: 'temple-x', size: [30, 20], name: 'Temple' } }), key = 'hall:2'
    expect(placesOf(one).find(o => o.key === key)).toMatchObject({ name: 'Temple', model: 'temple-x', size: [30, 20] })
    const turned = applyEdit(one, { do: 'set', key, to: { turn: 45, size: [36, 30] } })
    expect(turned.halls[2]).toMatchObject({ turn: 45, size: [36, 30] })
    expect(applyEdit(turned, { do: 'set', key, to: { turn: null, model: null } }).brief.halls![2]).toEqual({ at: turned.brief.halls![2]!.at, size: [36, 30], name: 'Temple' })
    expect(applyEdit(one, { do: 'remove', key }).halls).toHaveLength(2)
    expect(() => applyEdit(one, { do: 'set', key, to: { width: 5 } })).toThrow(EditError)
    expect(JSON.stringify(buildPlan(settle(one)).market)).toBe(JSON.stringify(one.market))
  })
})
