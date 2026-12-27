import { describe, expect, it } from 'vitest'
import { buildCity, groupsOf } from '../../src/build/index.ts'
import { Guide } from '../../src/build/things/guide.ts'
import { ThingLayer, trunksOf, Ways } from '../../src/build/things/lay.ts'
import { noEdits } from '../../src/core/edits.ts'
import { dist, type Pt } from '../../src/core/geom.ts'
import { prepareGround } from '../../src/core/ground.ts'
import { formsFor, reformed } from '../../src/core/halls.ts'
import { interpret } from '../../src/core/interpret.ts'
import type { MeshPart } from '../../src/core/mesh.ts'
import { defaultOptions, PRESETS } from '../../src/core/options.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { cleanEdits, cleanOptions } from '../../src/core/project.ts'
import { relaid } from '../../src/core/relay.ts'
import { restyle, withPreset } from '../../src/core/restyle.ts'
import { streetMask } from '../../src/core/streets.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { flaws, weave } from '../../src/plan/fabric.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan } from '../../src/plan/plan.ts'
import { band, common, areaOf, join } from '../../src/plan/poly.ts'

const cityOf = (raw: object) => { const p = buildPlan(readBrief(raw)); return { p, w: weave(p), city: interpret(parseCityText(writeMap(mapOf(p, 'Проба')), 'x')) } }
const sound = (parts: readonly MeshPart[]) => { for (const m of parts) { expect(m.positions.every(Number.isFinite)).toBe(true); expect(m.uvs.every(Number.isFinite)).toBe(true) } }
const count = (parts: readonly MeshPart[]) => parts.reduce((n, m) => n + m.indices.length / 3, 0)
const ford = cityOf({ site: 'ford', population: 4000, seed: 1, epochs: 1, walls: 'land', moats: 'walls', works: true })
const port = cityOf({ site: 'plain', relief: 'flat', epochs: 1, population: 2500, walls: 'none', castle: false, harbour: false, seed: 5, facing: 'n', seas: [[[-4000, 150], [4000, 150], [4000, 4000], [-4000, 4000]]], forts: [{ at: [190, 230], radius: 18 }], chains: [[[60, 145], [190, 230]]], halls: [{ at: [-40, 40], size: [40, 44], name: 'Старый двор' }] })

describe('names of bridges', () => {
  const at = ford.p.bridges[0]!.line, mid: Pt = [(at[0][0] + at[1][0]) / 2, (at[0][1] + at[1][1]) / 2]
  const { city } = cityOf({ site: 'ford', population: 4000, seed: 1, epochs: 1, walls: 'land', bridges: [{ at: mid, name: 'Каменный мост' }] })
  it('reach the 3D city and stand on boards at both ends', () => {
    const b = city.bridges.find(o => o.name === 'Каменный мост')!
    expect(b).toBeDefined()
    const grid = prepareGround(city), o = defaultOptions(), { minX, minY, maxX, maxY } = city.town, box = { x0: minX, y0: minY, w: maxX - minX, h: maxY - minY }
    const { built, trees } = buildCity(city, grid, o, noEdits()), ways = new Ways(streetMask({ ...city, lanes: city.given!.lanes }, box, 1024), box), guide = new Guide(city, built.ground, ways)
    guide.aim(built.kinds)
    const list = new ThingLayer(city, built.ground, ways, o).lay(built.kinds, o, noEdits(), trunksOf(trees))
    guide.label(list)
    const boards = list.filter(t => t.place[0] === 't')
    expect(boards.length).toBe(2)
    expect(boards.map(t => t.arms!.map(a => a.text).join())).toEqual(['Каменный мост', 'Каменный мост'])
    for (const end of [b.path[0]!, b.path.at(-1)!]) expect(Math.min(...boards.map(t => dist([t.x, t.y], end)))).toBeLessThan(14)
    expect(guide.goals.some(g => g.title === 'Каменный мост')).toBe(true)
  })
  it('a bridge without a name has no boards', () => { expect(ford.city.bridges.some(b => b.name)).toBe(false) })
})

describe('looks of the big buildings on the 3D page', () => {
  const built = port.city.given!.built!, [hall] = built, scope = { radius: 300, houses: 100, districts: 3, thingsOf: () => [], blocked: () => null, halls: built }, now = () => ({ options: defaultOptions(), edits: noEdits() })
  it('only those that fit on the lot are offered', () => {
    const wide = formsFor(hall!.ring).map(([k]) => k), small = formsFor([[0, 0], [9, 0], [9, 9], [0, 9]]).map(([k]) => k)
    expect(wide).toContain('palace')
    expect(wide.length).toBeGreaterThan(small.length)
    expect(small.length).toBeGreaterThan(0)
    expect(reformed([{ ...hall!, ring: [[0, 0], [9, 0], [9, 9], [0, 9]] }], { 0: 'palace' })[0]!.form).toBe(hall!.form)
  })
  it('a look is chosen, stays in the file and can be taken back', () => {
    const r = restyle(now(), { halls: [{ hall: 0, form: 'arsenal' }] }, scope)
    expect(r.edits.halls).toEqual({ 0: 'arsenal' })
    expect(cleanEdits(JSON.parse(JSON.stringify(r.edits))).halls).toEqual({ 0: 'arsenal' })
    expect(relaid(port.city, undefined, undefined, r.edits.halls).given!.built![0]!.form).toBe('arsenal')
    expect(restyle(r, { halls: [{ hall: 0, form: null }] }, scope).edits.halls).toBeUndefined()
    expect(port.city.given!.built![0]!.form).toBe(hall!.form)
  })
  it('wrong numbers and looks are explained', () => {
    expect(() => restyle(now(), { halls: [{ hall: 7, form: 'arsenal' }] }, scope)).toThrow('Большого здания 7 нет')
    expect(() => restyle(now(), { halls: [{ hall: 0, form: 'zeppelin' }] }, scope)).toThrow('не подходит')
    expect(cleanEdits({ halls: { 0: 'zeppelin', x: 'arsenal' } }).halls).toBeUndefined()
  })
})

describe('what the watch closes', () => {
  const build = (city: typeof port.city, watch: { bridges: boolean; chains: boolean }) => buildCity(city, prepareGround(city), { ...defaultOptions(), watch }, noEdits()).parts
  it('leaves of the drawbridges stand up', () => {
    expect(ford.city.bridges.some(b => b.kind === 'draw')).toBe(true)
    const down = build(ford.city, { bridges: false, chains: true }), up = build(ford.city, { bridges: true, chains: true })
    sound(up)
    const heights = (parts: readonly MeshPart[]) => parts.reduce((s, m) => s + m.positions.reduce((n, v, i) => (i % 3 === 2 ? n + v : n), 0), 0)
    expect(heights(up)).toBeGreaterThan(heights(down) + 10)
  })
  it('the chain goes down to the bed', () => {
    const up = build(port.city, { bridges: false, chains: true }), down = build(port.city, { bridges: false, chains: false })
    sound(down)
    expect(count(down)).toBeLessThan(count(up))
  })
  it('stays when the style of the city changes', () => {
    const now = { ...defaultOptions(), watch: { bridges: true, chains: false } }
    for (const p of PRESETS) expect(withPreset(p.options, now).watch).toEqual(now.watch)
    expect(cleanOptions({ watch: { bridges: true } }).watch).toEqual({ bridges: true, chains: true })
  })
})

describe('wheels and groups', () => {
  const city = ford.city, built = buildCity(city, prepareGround(city), defaultOptions(), noEdits())
  it('every water mill has a wheel around its own axle', () => {
    expect(built.wheels.length).toBe(ford.p.mills.length)
    expect(built.wheels.length).toBeGreaterThan(0)
    for (const w of built.wheels) {
      sound(w.parts)
      expect(Math.hypot(...w.axis)).toBeCloseTo(1, 3)
      const all = w.parts.flatMap(p => [...p.positions]), box = [0, 1, 2].map(k => all.filter((_, i) => i % 3 === k)).map(v => [Math.min(...v), Math.max(...v)])
      for (const [a, b] of box) { expect(a! + b!).toBeCloseTo(0, 0); expect(b! - a!).toBeLessThan(9) }
    }
  })
  it('the groups of a file hold the same models as the scene', () => {
    const groups = groupsOf(city, built.built)
    expect(groups.map(g => g.group)).toEqual(expect.arrayContaining(['fortifications', 'bridges', 'mills']))
    expect(groups.reduce((n, g) => n + count(g.parts), 0)).toBe(count(built.parts))
  })
})

describe('sharp corners between streets', () => {
  const raw = { site: 'ridges', population: 6000, seed: 2, epochs: 1, walls: 'land' }, p = buildPlan(readBrief({ ...raw, works: true })), w = weave(p), aprons = w.lanes.filter(l => l.apron)
  it('are paved, and no house stands there', () => {
    expect(aprons.length).toBeGreaterThan(5)
    const paved = join([], ...aprons.map(l => band(l.line, l.width - 0.3)))
    expect(areaOf(common(paved, join([], ...w.houses.map(h => [h.ring]))))).toBeLessThan(1)
    expect(faults(p)).toEqual([])
    expect(flaws(p, w)).toEqual([])
  })
  it('are not ways, so they get no stairs', () => {
    const lanes = mapOf(p, 'x').given.lanes
    for (const a of aprons) expect(lanes.find(l => l.pts.length === 2 && dist(l.pts[0]!, a.line[0]!) < 0.1 && dist(l.pts[1]!, a.line[1]!) < 0.1)?.foot).toBe(false)
  })
  it('stay as they were in drafts from before', () => { expect(weave(buildPlan(readBrief(raw))).lanes.some(l => l.apron)).toBe(false) })
})
