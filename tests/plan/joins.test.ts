import { describe, expect, it } from 'vitest'
import { Ground, prepareGround } from '../../src/core/ground.ts'
import { dist, lineDistance, pointInRing, signedArea, type Pt } from '../../src/core/geom.ts'
import { interpret } from '../../src/core/interpret.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { stairsOf } from '../../src/core/stairs.ts'
import { streetMask } from '../../src/core/streets.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { flaws, weave } from '../../src/plan/fabric.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan } from '../../src/plan/plan.ts'
import { TRAIL } from '../../src/plan/outskirts.ts'
import { widthOf } from '../../src/plan/roads.ts'

const make = (raw: object) => { const p = buildPlan(readBrief({ epochs: 1, walls: 'land', works: true, ...raw })), w = weave(p); return { p, w, c: interpret(parseCityText(writeMap(mapOf(p, 'x', w)), 'x')) } }
const ford = make({ site: 'ford', population: 8000, seed: 1, moats: 'all' }), bay = make({ site: 'bay', population: 10000, seed: 1006 })
const both = [['ford', ford], ['bay', bay]] as const

describe.each(both)('the outskirts of a town at a %s', (_, { p, w, c }) => {
  it('have no faults', () => { expect(faults(p)).toEqual([]); expect(flaws(p, w)).toEqual([]) })
  it('have fields with few corners', () => {
    const corners = w.fields.map(f => f.length).sort((a, b) => a - b)
    expect(corners[corners.length >> 1]!).toBeLessThanOrEqual(7)
    for (const f of w.fields) expect(signedArea(f)).toBeGreaterThan(500)
  })
  it('have a trodden way to every shack and from the camp to a road', () => {
    expect(p.camps.length).toBeGreaterThan(0)
    expect(c.given!.trails).toHaveLength(p.camps.flatMap(k => k.paths).length)
    const lead = p.camps.filter(k => k.paths.some(l => [l[0]!, l.at(-1)!].some(e => p.roads.some(r => lineDistance(e, r.line) < widthOf(r) / 2 + 4))))
    expect(lead.length).toBe(p.camps.length)
    for (const k of p.camps) for (const h of k.huts) expect(Math.min(...k.paths.flatMap(l => [...l, ...l].map(() => lineDistance([(h.ring[1]![0] + h.ring[2]![0]) / 2, (h.ring[1]![1] + h.ring[2]![1]) / 2], l))))).toBeLessThan(TRAIL)
  })
  it('have roads that end in the yard of a quarry, not in its pit', () => {
    const ends = p.roads.flatMap(r => [r.line[0]!, r.line.at(-1)!])
    expect(p.quarries.length).toBeGreaterThan(0)
    for (const q of p.quarries) { const end = ends.reduce((a, b) => (dist(b, q.at) < dist(a, q.at) ? b : a)); expect(pointInRing(end, q.ring)).toBe(true); expect(lineDistance(end, q.ring, true)).toBeLessThan(12) }
  })
})

it('ditches of the town and its castle hold together', () => {
  const { moats } = ford.p, open = (m: typeof moats[number]) => dist(m.line[0]!, m.line.at(-1)!) > 1
  expect(moats.some(m => m.castle) && moats.some(m => !m.castle)).toBe(true)
  for (const m of moats.filter(m => !m.castle && open(m))) for (const e of [m.line[0]!, m.line.at(-1)!]) {
    const gap = Math.min(...moats.filter(o => o !== m).map(o => lineDistance(e, o.line)), ...ford.p.site.rivers.map(r => lineDistance(e, r.line) - r.width / 2 - 13))
    expect(gap, e.map(Math.round).join()).toBeLessThan(1)
  }
})

it.each([bay, ford, make({ site: 'ford', population: 9000, seed: 11, epochs: 2 })])('no stairs are a ladder on a steep hill', ({ c }) => {
  const o = defaultOptions(); Object.assign(o.land, { shape: 'hill', height: 60, castle: 15, steep: 0.38 }); o.environment.relief = 0.72
  const g = new Ground(c, prepareGround(c), o), h = (q: Pt) => g.height(...q), all = stairsOf(c, (x, y) => g.height(x, y), o.roads.stairs)
  expect(all.length).toBeGreaterThan(20)
  for (const { pts } of all) for (let i = 0; i + 2 < pts.length; i++) expect((h(pts[i + 2]!) - h(pts[i]!)) / dist(pts[i]!, pts[i + 2]!), pts[i]!.map(Math.round).join()).toBeLessThan(0.7)
}, 40000)

it('pavement of the town thins out along a road instead of ending at a line', () => {
  const { c } = ford, t = c.town, box = { x0: t.minX - 60, y0: t.minY - 60, w: t.maxX - t.minX + 120, h: t.maxY - t.minY + 120 }, m = streetMask(c, box, 512), soft = m.around.filter((v, i) => i % 4 === 2 && v > 20 && v < 235).length, all = m.around.length / 4
  expect(soft / all).toBeGreaterThan(0.01)
  expect(m.around.length).toBe(m.zones.length)
})
