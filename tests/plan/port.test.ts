import { describe, expect, it } from 'vitest'
import { buildCity } from '../../src/build/index.ts'
import { ThingLayer, trunksOf, Ways } from '../../src/build/things/lay.ts'
import { noEdits } from '../../src/core/edits.ts'
import { dist, lineDistance, type Pt } from '../../src/core/geom.ts'
import { prepareGround, WATER_LEVEL } from '../../src/core/ground.ts'
import { interpret } from '../../src/core/interpret.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { streetMask } from '../../src/core/streets.ts'
import { circlesOf, thing } from '../../src/core/things.ts'
import { BriefError, readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { applyEdit, EditError, placesOf, settle } from '../../src/plan/edit.ts'
import { flaws, weave } from '../../src/plan/fabric.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan, type Plan } from '../../src/plan/plan.ts'
import { portFaults } from '../../src/plan/port.ts'
import { shoreGap } from '../../src/plan/site.ts'

/** A bay with a headland on each side. */
const bay: Pt[] = [[-4000, 260], [-420, 260], [-330, 300], [-260, 230], [-120, 170], [60, 150], [200, 190], [290, 280], [330, 420], [430, 470], [700, 430], [4000, 400], [4000, 4000], [-4000, 4000]]
const brief = (more: object = {}) => readBrief({ site: 'plain', relief: 'flat', epochs: 2, population: 4000, walls: 'land', castle: false, harbour: true, seed: 11, facing: 'n', seas: [bay], pins: [{ what: 'market', at: [0, -20] }, { what: 'harbour', at: [10, 150] }], ...more })
const all = { embankments: [[[-150, 180], [60, 150], [190, 185]]], docks: [[-330, 280]], moles: [{ line: [[-255, 235], [-215, 330], [-30, 420]], width: 9 }], forts: [{ at: [330, 380], radius: 20 }, { at: [40, 600], radius: 16 }], chains: [[[-30, 420], [330, 380]]] }
const sound = (p: Plan) => { const w = weave(p); expect(faults(p)).toEqual([]); expect(flaws(p, w)).toEqual([]); expect(portFaults(p.site, p, p.roads.map(r => r.line), w.houses.map(h => h.ring))).toEqual([]) }

describe('a large port that equips itself', () => {
  const wish = { site: 'bay', population: 10000, seed: 1006, epochs: 1, works: true }, p = buildPlan(readBrief(wish)), long = (l: readonly Pt[]) => l.reduce((s, q, i) => s + (i ? dist(q, l[i - 1]!) : 0), 0)
  it('gets an embankment at the harbour and a shipyard at the edge of the town', () => {
    expect([p.docks.length, p.banks.length > 0]).toEqual([1, true])
    expect(p.banks.flat().reduce((s, l) => s + long(l), 0)).toBeGreaterThan(150)
    expect(dist(p.docks[0]!.at, p.market.length ? p.market[0]! : [0, 0])).toBeGreaterThan(0.4 * p.site.R)
    sound(p)
  })
  it('writes down where they stand, and they can be taken away', () => {
    expect([p.brief.works, p.brief.docks!.length, placesOf(p).filter(o => o.kind === 'dock' || o.kind === 'embankment').length]).toEqual([undefined, 1, 1 + p.banks.length])
    const q = buildPlan(settle(p))
    expect([q.docks, q.banks, q.roads, q.districts]).toEqual([p.docks, p.banks, p.roads, p.districts])
    const r = applyEdit(p, { do: 'remove', key: 'dock:0' })
    expect([r.docks.length, r.banks.length, buildPlan(settle(r)).docks.length]).toEqual([0, p.banks.length, 0])
  })
  it('opens the wall along the shore where ships are launched', () => {
    const q = buildPlan(readBrief({ ...wish, site: 'mouth', walls: 'full', seed: 3006 }))
    expect([q.docks.length, q.walls.some(w => w.shore)]).toEqual([1, true])
    expect(Math.min(...q.towers.map(t => lineDistance(t, q.docks[0]!.ring, true)))).toBeGreaterThan(8)
    sound(q)
  })
  it('leaves other towns alone', () => {
    for (const more of [{ population: 3000 }, { harbour: false }, { site: 'ford' }, { works: false }]) { const q = buildPlan(readBrief({ ...wish, ...more })); expect([q.docks.length, q.banks.length]).toEqual([0, 0]); expect(q.issues.filter(i => i.what === 'dock' || i.what === 'embankment')).toEqual([]) }
  })
})

describe('a great port', () => {
  const p = buildPlan(brief(all))
  it('finds a place for everything', () => {
    sound(p)
    expect(p.issues).toEqual([])
    expect([p.docks.length, p.forts.length, p.chains.length, p.banks[0]!.length]).toEqual([1, 2, 1, 1])
    expect(p.forts.map(f => f.wet)).toEqual([false, true])
  })
  it('keeps the embankment in the water, to the right of its line', () => {
    const l = p.banks[0]![0]!, i = l.length >> 1, a = l[i - 1]!, b = l[i]!, m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n = dist(a, b), right: Pt = [m[0] + ((b[1] - a[1]) / n) * 8, m[1] - ((b[0] - a[0]) / n) * 8]
    expect(shoreGap(p.site, right)).toBeLessThan(shoreGap(p.site, m))
    for (const q of l) expect(shoreGap(p.site, q)).toBeLessThan(1)
  })
  it('leads a road to the shipyard', () => { const [d] = p.docks, back: Pt = [d!.at[0] - d!.out[0] * 50, d!.at[1] - d!.out[1] * 50]; expect(Math.min(...p.roads.map(r => lineDistance(back, r.line)))).toBeLessThan(6) })
  it('holds the chain by the breakwater and the fort, and by towers elsewhere', () => {
    expect(p.chains[0]!.towers).toEqual([false, false])
    expect(buildPlan(brief({ chains: [[[-200, 200], [230, 215]]] })).chains).toEqual([])
    expect(buildPlan(brief({ chains: [[[-150, 180], [220, 210]]] })).chains[0]!.towers).toEqual([true, true])
  })
  it('stays the same when it is written down', () => { const q = buildPlan(settle(p)); expect([q.docks, q.forts, q.chains, q.banks, q.roads]).toEqual([p.docks, p.forts, p.chains, p.banks, p.roads]) })
  it('goes into the scene and back, with big ships in deep water', () => {
    const c = interpret(parseCityText(writeMap(mapOf(p, 'Порт')), 'x')), o = defaultOptions(), t = c.town, box = { x0: t.minX, y0: t.minY, w: t.maxX - t.minX, h: t.maxY - t.minY }
    expect([c.given!.docks!.length, c.given!.forts!.length, c.given!.chains!.length, c.given!.banks!.length]).toEqual([1, 2, 1, 1])
    const { built, trees } = buildCity(c, prepareGround(c), o, noEdits()), layer = new ThingLayer(c, built.ground, new Ways(streetMask(c, box, 1024), box), o)
    o.things.amount = 2
    const things = layer.lay(built.kinds, o, noEdits(), trunksOf(trees)), big = things.filter(x => thing(x.kind).half[1] > 10)
    expect(big.length).toBeGreaterThan(1)
    for (const s of big) for (const { at } of circlesOf(s)) { expect(built.ground.height(...at)).toBeLessThan(WATER_LEVEL - 1); for (const q of c.piers) expect(lineDistance(at, q.pts)).toBeGreaterThan(1.9) }
    expect(things.filter(x => x.place[0] === 'e' && x.kind === 'lamp').length).toBeGreaterThan(3)
  })
})

describe('port works', () => {
  const p = buildPlan(brief())
  it('say why they cannot stand', () => {
    for (const [more, what] of [[{ embankments: [[[-100, -200], [100, -200]]] }, 'embankment'], [{ docks: [[0, -300]] }, 'dock'], [{ forts: [{ at: [0, -20] }] }, 'fort'], [{ chains: [[[-200, -300], [200, -300]]] }, 'chain']] as const) expect(buildPlan(brief(more)).issues.map(i => i.what)).toContain(what)
    expect(() => brief({ forts: [{ at: [0, 0], radius: 500 }] })).toThrow(BriefError)
    expect(() => brief({ docks: [{}] })).toThrow(BriefError)
  })
  it('are added, moved, changed and removed', () => {
    let q = applyEdit(p, { do: 'add', kind: 'embankment', line: [[-150, 180], [60, 150]] })
    q = applyEdit(q, { do: 'add', kind: 'fort', at: [330, 380] })
    q = applyEdit(q, { do: 'set', key: 'fort:0', to: { radius: 24 } })
    q = applyEdit(q, { do: 'add', kind: 'dock', at: [-330, 280] })
    expect(placesOf(q).filter(o => ['embankment', 'fort', 'dock'].includes(o.kind)).map(o => o.name)).toEqual(['Набережная', 'Верфь', 'Форт'])
    expect(q.forts[0]!.radius).toBe(24)
    q = applyEdit(q, { do: 'move', key: 'embankment:0:1', at: [190, 185] })
    expect(q.brief.embankments![0]![1]).toEqual([190, 185])
    for (const key of ['embankment:0', 'fort:0', 'dock:0']) q = applyEdit(q, { do: 'remove', key })
    expect(placesOf(q).some(o => ['embankment', 'fort', 'dock'].includes(o.kind))).toBe(false)
    expect(() => applyEdit(p, { do: 'add', kind: 'dock', at: [0, -300] })).toThrow(EditError)
    expect(() => applyEdit(p, { do: 'set', key: 'fort:0', to: { radius: 20 } })).toThrow(EditError)
  })
})
