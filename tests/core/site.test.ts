import { describe, expect, it } from 'vitest'
import { noEdits, type Edits } from '../../src/core/edits.ts'
import { centroid, dist, type Pt, type Ring } from '../../src/core/geom.ts'
import { Ground, prepareGround } from '../../src/core/ground.ts'
import { interpret } from '../../src/core/interpret.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { cleanEdits } from '../../src/core/project.ts'
import { relaid, type Terrain } from '../../src/core/relay.ts'
import { restyle, type SiteChange } from '../../src/core/restyle.ts'
import { overlap, settle, towersOf } from '../../src/core/site.ts'
import { assignKinds } from '../../src/core/trades.ts'
import { whatIsAt, type Under } from '../../src/core/marks.ts'
import { MeshSink } from '../../src/core/mesh.ts'
import { buildWalls } from '../../src/build/environment/walls.ts'
import { mapOf } from '../../src/plan/map.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { buildPlan } from '../../src/plan/plan.ts'
import { cities } from '../environment/cities.ts'

const box = (x: number, y: number, w = 8, h = 8): Ring => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
const town = (o: Partial<Terrain> = {}): Terrain => ({ streets: [{ pts: [[-50, 0], [50, 0]], width: 4 }, { pts: [[80, -50], [80, 50]], width: 4 }], houses: [{ ring: box(-4, 3), role: 'house' }, { ring: box(20, 3), role: 'house' }], walls: [], rivers: [], water: [], bridges: [], citadel: null, ...o })

describe('a place for a house', () => {
  it('is the point itself when it is free, and beside it otherwise', () => {
    const free = settle(town(), 0, undefined, [0, 30]), taken = settle(town(), 0, undefined, [24, 7])
    if ('why' in free || 'why' in taken) throw new Error('no place')
    expect(free.off).toBe(0)
    expect(taken.off).toBeGreaterThan(4)
    expect(taken.off).toBeLessThan(14)
    expect(overlap(taken.ring, box(20, 3))).toBe(false)
  })
  it('turns the house to the street it comes to', () => {
    const put = settle(town(), 0, undefined, [73, 0])
    if ('why' in put) throw new Error(put.why)
    // The wall that looked down to the first street looks right to the second one.
    const [a, b] = [put.ring[0]!, put.ring[1]!]
    expect(Math.min(a[0], b[0])).toBeGreaterThan(centroid(put.ring)[0] + 3)
    const kept = settle(town(), 0, undefined, [73, 0], 0)
    expect('move' in kept && kept.move.turn).toBe(0)
  })
  it('is never in a river or behind a wall', () => {
    expect(settle(town({ rivers: [{ pts: [[-90, 60], [90, 60]], width: 60 }] }), 0, undefined, [0, 60])).toEqual({ why: 'there is water' })
    const put = settle(town({ walls: [{ pts: [[-90, 30], [90, 30]], width: 3 }] }), 0, undefined, [0, 30])
    expect('off' in put && put.off).toBeGreaterThan(5)
  })
})

describe('changes of the place', () => {
  const plan = buildPlan(readBrief({ site: 'ford', population: 1800, seed: 5 })), city = interpret(mapOf(plan, 'Site')), grid = prepareGround(city), o = defaultOptions(), ground = new Ground(city, grid, o)
  const terrain = (): Terrain => ({ streets: [...city.roads, ...city.given!.lanes], houses: city.houses, walls: city.circuits.flatMap(c => c.spans.map(s => ({ pts: s, width: c.width }))), rivers: city.rivers, water: city.water, bridges: city.bridges.map(b => ({ pts: b.path, width: b.width })), citadel: city.citadel, towers: towersOf(city), box: city.extent })
  const scope = { radius: 300, houses: city.houses.length, districts: 3, thingsOf: () => [], blocked: () => null, terrain, height: (x: number, y: number) => ground.height(x, y) }
  const make = (edits: Edits, ...site: SiteChange[]) => restyle({ options: o, edits }, { site }, scope), made = (e: Edits) => relaid(city, e.streets, e.site)
  const a = city.houses.find(h => h.role === 'house')!, id = a.id, far = city.houses.filter(h => h.role === 'house' && dist(h.centre, a.centre) > 60).sort((x, y) => dist(x.centre, a.centre) - dist(y.centre, a.centre))[0]!
  it('move one house and nothing else', () => {
    const r = make({ ...noEdits(), places: { [`h${id}`]: [{ kind: 'barrel', x: a.centre[0] + 5, y: a.centre[1], turn: 0, v: 1 }] } }, { do: 'move', house: id, to: far.centre }), c = made(r.edits), h = c.houses[id]!
    expect(dist(h.centre, far.centre)).toBeLessThan(14.1)
    expect(c.houses.filter((x, i) => x.ring !== city.houses[i]!.ring).map(x => x.id)).toEqual([id])
    expect(c.buildings.filter(b => b !== h.ring && overlap(b, h.ring))).toEqual([])
    expect(assignKinds(c, 1, o.trades)).toEqual(assignKinds(city, 1, o.trades))
    const thing = r.edits.places[`h${id}`]![0]!
    expect(dist([thing.x, thing.y], h.centre)).toBeCloseTo(5, 1)
    // The hills follow from the map, not from the first house.
    const moved = new Ground(c, grid, o), away = city.houses.filter(x => dist(x.centre, a.centre) > 90 && dist(x.centre, h.centre) > 90)
    expect(away.every(x => Math.abs(moved.height(...x.centre) - ground.height(...x.centre)) < 1e-6)).toBe(true)
    const back = make(r.edits, { do: 'unmove', house: id }).edits
    expect(back.site).toBeUndefined()
    expect(dist([back.places[`h${id}`]![0]!.x, back.places[`h${id}`]![0]!.y], a.centre)).toBeCloseTo(5, 1)
  })
  it('refuse what cannot be, and say why', () => {
    expect(() => make(noEdits(), { do: 'move', house: 99999, by: [1, 1] })).toThrow('no house')
    expect(() => make(noEdits(), { do: 'move', house: id })).toThrow('where to')
    expect(() => make(noEdits(), { do: 'raze_tower', at: [city.extent.minX, city.extent.minY] })).toThrow('The nearest')
    expect(() => make(noEdits(), { do: 'land', how: 'raise', at: [0, 0], by: 900 })).toThrow('raised')
    expect(() => make(noEdits(), { do: 'unland', at: [0, 0] })).toThrow('as in the city')
  })
  it('keep the old place free only until it is taken', () => {
    const gone = make(noEdits(), { do: 'move', house: id, to: far.centre }).edits, b = city.houses.find(h => h.id !== id && h.role === 'house' && dist(h.centre, a.centre) < 40)!
    const other = make(gone, { do: 'move', house: b.id, to: a.centre, turn: 0 }).edits
    if (overlap(made(other).houses[b.id]!.ring, a.ring)) expect(() => make(other, { do: 'unmove', house: id })).toThrow('is taken')
  })
  it('raise, level and smooth the land, but not the water', () => {
    const at = far.centre, up = new Ground(made(make(noEdits(), { do: 'land', how: 'raise', at, radius: 20, by: 5 }).edits), grid, o)
    expect(up.height(...at) - ground.height(...at)).toBeCloseTo(5, 0)
    expect(up.heights.every((z, k) => grid.shore[k]! >= 1 || z === ground.heights[k])).toBe(true)
    const flat = new Ground(made(make(noEdits(), { do: 'land', how: 'level', at, radius: 25, to: 9 }).edits), grid, o)
    for (const p of [at, [at[0] + 10, at[1]], [at[0], at[1] - 10]] as Pt[]) expect(Math.abs(flat.height(...p) - 9)).toBeLessThan(0.8)
    const steep = (g: Ground) => { let m = 0; for (let x = -21; x <= 21; x += 3) for (let y = -21; y <= 21; y += 3) if (Math.hypot(x, y) < 21) m = Math.max(m, g.slope(at[0] + x, at[1] + y)); return m }
    const spike = make(noEdits(), { do: 'land', how: 'raise', at, radius: 5, by: 12 }).edits, sharp = new Ground(made(spike), grid, o), even = new Ground(made(make(spike, { do: 'land', how: 'smooth', at, radius: 34 }).edits), grid, o)
    expect(steep(even)).toBeLessThan(steep(sharp) * 0.4)
  })
  it('take a tower off a wall and off a gate, and leave no gap', () => {
    const walled = cities.map(c => c.city).find(c => c.circuits.some(k => k.role === 'city' && k.towers.length > 3 && k.gates.length))!, all = towersOf(walled), tops = (c: typeof walled) => { const g = new Ground(c, prepareGround(c), o), s = new MeshSink(); buildWalls(c, g, o, s); return s.finish().flatMap(p => [...p.positions]).filter((_, i) => i % 3 === 2) }
    for (const of of ['city', 'gate'] as const) {
      const t = all.find(x => x.of === of)!, c = relaid(walled, undefined, { moved: {}, towers: [t.at], land: [] })
      expect(towersOf(c)).toHaveLength(all.length - 1)
      expect(c.circuits.map(k => k.spans)).toEqual(walled.circuits.map(k => k.spans))
      expect(tops(c).every(Number.isFinite)).toBe(true)
      expect(tops(c).length).not.toBe(tops(walled).length)
    }
  })
  it('give one tower a height, a width, a roof and a steepness of its own', () => {
    const walled = cities.map(c => c.city).find(c => c.circuits.some(k => k.role === 'city' && k.towers.length > 3 && k.gates.length))!, all = towersOf(walled), t = all.find(x => x.of === 'city')!, gate = all.find(x => x.of === 'gate')!
    const near = { ...scope, terrain: (): Terrain => ({ ...terrain(), towers: all }) }, does = (edits: Edits, ...site: SiteChange[]) => restyle({ options: o, edits }, { site }, near)
    const g = new Ground(walled, prepareGround(walled), o), high = (at: Pt, e?: Edits) => { const s = new MeshSink(); buildWalls(relaid(walled, undefined, e?.site), g, o, s); let top = -Infinity; for (const { positions: p } of s.finish()) for (let i = 0; i < p.length; i += 3) if (dist([p[i]!, p[i + 1]!], at) < 3) top = Math.max(top, p[i + 2]!); return top }
    const first = does(noEdits(), { do: 'tower', at: [t.at[0] + 1, t.at[1]], height: 1.8, size: 1.3 }), then = does(first.edits, { do: 'tower', at: t.at, roof: 'cone', pitch: 1.6 })
    expect(then.edits.site!.looks).toEqual([{ at: t.at, height: 1.8, size: 1.3, roof: 'cone', pitch: 1.6 }])
    expect(first.said.join()).toContain('height 180%')
    expect(cleanEdits(JSON.parse(JSON.stringify(then.edits)))).toEqual(then.edits)
    expect(high(t.at, first.edits)).toBeGreaterThan(high(t.at) + 4)
    const low = does(then.edits, { do: 'tower', at: t.at, pitch: 0.5 }).edits
    expect(high(t.at, then.edits)).toBeGreaterThan(high(t.at, low) + 2)
    expect(towersOf(relaid(walled, undefined, then.edits.site)).find(x => x.at === t.at)!.r).toBeCloseTo(t.r * 1.3)
    expect(high(gate.at, does(noEdits(), { do: 'tower', at: gate.at, height: 1.6 }).edits)).toBeGreaterThan(high(gate.at) + 3)
    expect(does(then.edits, { do: 'usual_tower', at: t.at }).edits).toEqual(noEdits())
    expect(() => does(noEdits(), { do: 'tower', at: gate.at, size: 1.2 })).toThrow('gate')
    expect(() => does(noEdits(), { do: 'tower', at: t.at })).toThrow('what to change')
    expect(() => does(noEdits(), { do: 'usual_tower', at: t.at })).toThrow('already')
  })
  it('live in the file, and bad ones are dropped', () => {
    const e = make(noEdits(), { do: 'move', house: id, to: far.centre }, { do: 'land', how: 'smooth', at: [0, 0] }).edits
    expect(cleanEdits(JSON.parse(JSON.stringify(e)))).toEqual(e)
    expect(cleanEdits({ site: { moved: { x: { at: [1, 1] }, 3: { at: ['a', 1] } }, land: [{ ring: [[0, 0]], how: 'smooth' }, { ring: [[0, 0], [1, 0], [1, 1]], how: 'raise' }], towers: 5 } })).toEqual(noEdits())
  })
  it('are named under a mark', () => {
    const under = { streets: [], main: 0, houses: [], name: () => '', flights: [], height: () => 0, things: [], fences: [], rivers: [], water: [], towers: [{ at: [10, 10], r: 3, of: 'city' }] } satisfies Under
    expect(whatIsAt([12, 10], under)).toContain('tower of the city wall [10.0, 10.0]')
  })
})
