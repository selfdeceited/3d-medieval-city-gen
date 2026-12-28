import { describe, expect, it } from 'vitest'
import { noEdits } from '../../src/core/edits.ts'
import { dist, lineDistance, type Pt, type Ring } from '../../src/core/geom.ts'
import { interpret } from '../../src/core/interpret.ts'
import { cleanEdits } from '../../src/core/project.ts'
import { goneOf, housesOn, leadWay, relaid, WayError, type Terrain } from '../../src/core/relay.ts'
import { restyle, type StreetChange } from '../../src/core/restyle.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { stairsOf } from '../../src/core/stairs.ts'
import { describeMarks, shapeOf, type Mark, type Under } from '../../src/core/marks.ts'
import { mapOf } from '../../src/plan/map.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { buildPlan } from '../../src/plan/plan.ts'
import { cities } from '../environment/cities.ts'

const box = (x: number, y: number, w = 8, h = 8): Ring => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
/** Two streets with houses between them. */
const land = (o: Partial<Terrain> = {}): Terrain => ({ streets: [{ pts: [[-50, 0], [50, 0]], width: 5 }, { pts: [[-50, 60], [50, 60]], width: 5 }], houses: [{ ring: box(-4, 26), role: 'house' }, { ring: box(20, 26), role: 'house' }], walls: [], rivers: [], water: [], bridges: [], citadel: null, ...o })

describe('a street drawn by hand', () => {
  it('joins the streets at its ends and goes around a house', () => {
    const w = leadWay(land(), [[0, 6], [0, 30], [1, 52]], 3)
    expect(w.loose).toEqual([])
    expect(w.line[0]![1]).toBe(0)
    expect(w.line.at(-1)![1]).toBe(60)
    expect(w.razed).toEqual([])
    expect(w.line.every(p => lineDistance(p, [[0, 0], [0, 60]]) < 9)).toBe(true)
  })
  it('takes a house down when there is no way around, but never a church', () => {
    const row = (role: string) => land({ houses: [-40, -30, -20, -10, 0, 10, 20, 30].map(x => ({ ring: box(x, 26, 10), role })) })
    expect(leadWay(row('house'), [[3, 0], [3, 60]], 3).razed.length).toBeGreaterThan(0)
    expect(leadWay(row('house'), [[3, 0], [3, 60]], 3).razed.length).toBeLessThan(3)
    expect(() => leadWay(row('church'), [[3, 0], [3, 60]], 3)).toThrow(WayError)
  })
  it('does not swim, and crosses a wall only by a street', () => {
    const river = { rivers: [{ pts: [[-90, 30], [90, 30]] as Pt[], width: 10 }], houses: [] }
    expect(() => leadWay(land(river), [[0, 0], [0, 60]], 3)).toThrow('water')
    expect(leadWay(land({ ...river, bridges: [{ pts: [[6, 22], [6, 38]], width: 5 }] }), [[2, 0], [2, 60]], 3).line.some(p => dist(p, [6, 30]) < 2.6)).toBe(true)
    expect(() => leadWay(land({ houses: [], walls: [{ pts: [[-90, 30], [90, 30]], width: 3 }] }), [[0, 0], [0, 60]], 3)).toThrow(WayError)
  })
  it('tells when an end hangs in the air', () => { expect(leadWay(land({ houses: [] }), [[0, 0], [0, 30]], 3).loose).toEqual([1]) })
})

describe('changes of a finished map', () => {
  const p = buildPlan(readBrief({ site: 'ridges', population: 2500, seed: 1 })), city = interpret(mapOf(p, 'Холмы')), o = defaultOptions(), slope = (x: number, y: number) => p.site.grid.read(p.site.height, [x, y])
  const flights = stairsOf(city, slope, o.roads.stairs), terrain = (): Terrain => ({ streets: [...city.roads, ...city.given!.lanes], houses: city.houses, walls: [], rivers: city.rivers, water: city.water, bridges: [], citadel: city.citadel })
  const scope = { radius: 300, houses: city.houses.length, districts: 3, thingsOf: () => [], blocked: () => null, terrain, flights: () => flights }, make = (edits: ReturnType<typeof noEdits>, ...streets: StreetChange[]) => restyle({ options: o, edits }, { streets }, scope)
  const a = city.houses.find(h => h.role === 'house' && h.centrality > 0.5)!
  it('keep the numbers of all houses and open the walls beside a gap', () => {
    const e = make(noEdits(), { do: 'raze', house: a.id }).edits, c = relaid(city, e.streets)
    expect(c.houses.map(h => h.id)).toEqual(city.houses.map(h => h.id))
    expect(c.houses.filter(h => h.gone).map(h => h.id)).toEqual([a.id])
    expect(c.buildings).toHaveLength(city.buildings.length - 1)
    expect(c.houses.every((h, i) => h.edges.every((s, k) => s.clearance >= city.houses[i]!.edges[k]!.clearance - 1e-6))).toBe(true)
    expect(make(e, { do: 'rebuild', house: a.id }).edits).toEqual(noEdits())
    expect(relaid(city, undefined)).toBe(city)
  })
  it('lay a lane through a fence and take it back', () => {
    const f = [...city.given!.fences].sort((x, y) => dist(y.pts[0]!, y.pts.at(-1)!) - dist(x.pts[0]!, x.pts.at(-1)!))[0]!, m: Pt = [(f.pts[0]![0] + f.pts[1]![0]) / 2, (f.pts[0]![1] + f.pts[1]![1]) / 2], d = [f.pts[1]![0] - f.pts[0]![0], f.pts[1]![1] - f.pts[0]![1]], l = Math.hypot(d[0]!, d[1]!), off = (k: number): Pt => [m[0] - (d[1]! / l) * k, m[1] + (d[0]! / l) * k]
    const r = make(noEdits(), { do: 'lay', line: [off(-25), m, off(25)] }), way = r.edits.streets!.ways[0]!, c = relaid(city, r.edits.streets)
    expect(c.given!.lanes).toHaveLength(city.given!.lanes.length + 1)
    expect(c.given!.fences.every(x => x.pts.every(q => lineDistance(q, way.line) > way.width / 2 - 0.05))).toBe(true)
    expect(c.houses.filter(h => h.gone).map(h => h.id)).toEqual([...goneOf(city.houses, r.edits.streets)].sort((x, y) => x - y))
    expect(housesOn(way, c.houses)).toEqual([])
    expect(cleanEdits(JSON.parse(JSON.stringify(r.edits)))).toEqual(r.edits)
    expect(make(r.edits, { do: 'close', at: way.line[way.line.length >> 1]! }).edits).toEqual(noEdits())
  })
  it('level one flight and leave the others', () => {
    expect(flights.length).toBeGreaterThan(5)
    const f = flights[3]!, e = make(noEdits(), { do: 'level', at: f.pts[2]! }).edits, left = stairsOf(relaid(city, e.streets), slope, o.roads.stairs)
    expect(left).toEqual(flights.filter(x => x !== f))
    expect(make(e, { do: 'steps', at: f.pts[2]! }).edits).toEqual(noEdits())
  })
  it.each<[StreetChange, string]>([[{ do: 'level', at: [5000, 0] }, 'no street stairs'], [{ do: 'close', at: [0, 0] }, 'laid by hand'], [{ do: 'raze', house: 1e6 }, 'no house'], [{ do: 'raze', house: 0 }, 'cannot be razed'], [{ do: 'lay', line: [[0, 0], [0, 0.1]] }, 'two different points'], [{ do: 'rebuild', house: a.id }, 'stands in its place']])('refuse %j', (c, why) => { expect(() => make(noEdits(), c)).toThrow(why) })
  it('work on a map of the other generator too', () => {
    const { city: m } = cities[0]!, c = relaid(m, { ways: [{ line: [[0, 0], [30, 0]], width: 3 }], razed: [], plain: [] })
    expect(c.own).toHaveLength(1)
    expect(c.buildings.length).toBe(m.buildings.length - c.houses.filter(h => h.gone).length)
  })
})

describe('marks in words', () => {
  const t = land(), u: Under = { streets: t.streets, main: 1, houses: t.houses.map(h => ({ ...h, door: h.ring[0]! })), name: id => `дом #${id}`, flights: [{ pts: [[-50, 10], [-50, 30]], width: 3 }], height: (_, y) => y / 5, things: [{ title: 'бочка', x: 24, y: 30 }], fences: [[[-10, 45], [12, 45]]], rivers: [], water: [] }
  const mark = (n: number, l: Pt[]): Mark => ({ n, strokes: [l.map(p => [...p, 0] as const)] }), ring = Array.from({ length: 24 }, (_, i): Pt => [24 + Math.cos(i / 4) * 9, 30 + Math.sin(i / 4) * 9])
  it('know a point, a ring and a line', () => { expect([shapeOf([[0, 0], [0.3, 0]]), shapeOf(ring), shapeOf([[0, 0], [20, 3], [40, 0]])]).toEqual(['point', 'loop', 'line']) })
  it('name what lies under them', () => {
    const s = describeMarks([mark(1, [[0, 1], [0, 30], [0, 59]]), mark(2, ring), mark(3, [[-50, 20], [-50, 20.2]])], u)
    expect(s).toContain('Mark 1: a line of 58 m')
    expect(s).toMatch(/start: main street, 5\.0 m wide/)
    expect(s).toContain('the line touches: дом #0')
    expect(s).toContain('fences crossed: 1')
    expect(s).toContain('houses inside (1): дом #1')
    expect(s).toContain('бочка')
    expect(s).toMatch(/Mark 3: a point .*stairs on a street, middle \[-50\.0, 30\.0\]/)
  })
  it('see a dead end', () => { expect(describeMarks([mark(1, [[49, 0], [49.1, 0]])], u)).toContain('a dead end here') })
  it('do not point at a house that is gone', () => { expect(describeMarks([mark(1, [[22, 28], [22, 28.1]])], { ...u, houses: u.houses.map(h => ({ ...h, gone: true })) })).not.toContain('#') })
})
