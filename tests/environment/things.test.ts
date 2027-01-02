import { describe, expect, it } from 'vitest'
import { buildCity } from '../../src/build/index.ts'
import { doorOf } from '../../src/build/buildings/house.ts'
import { tidy } from '../../src/build/buildings/plan.ts'
import { ThingLayer, trunksOf, Ways } from '../../src/build/things/lay.ts'
import { FABLE, LOCAL, localKind, STALLS } from '../../src/build/things/local.ts'
import { thingModel } from '../../src/build/things/models.ts'
import { noEdits, type Edits } from '../../src/core/edits.ts'
import { bounds, dist, lineDistance, pointInRing } from '../../src/core/geom.ts'
import { prepareGround, WATER_LEVEL } from '../../src/core/ground.ts'
import { defaultOptions, type StyleOptions } from '../../src/core/options.ts'
import { streetMask } from '../../src/core/streets.ts'
import { circlesOf, isPlace, THING_KINDS, thing, type PlacedThing, type ThingKind, type UsualKind } from '../../src/core/things.ts'
import { readModel } from '../../src/core/models.ts'
import { isLandmark } from '../../src/core/trades.ts'
import { city } from '../cities.ts'

const made = new Map<string, ReturnType<typeof make>>()
function make(name: string) {
  const c = city(name), grid = prepareGround(c), o = defaultOptions(), t = c.town, box = { x0: t.minX, y0: t.minY, w: t.maxX - t.minX, h: t.maxY - t.minY }
  const { built, trees } = buildCity(c, grid, o, noEdits()), ways = new Ways(streetMask(c, box, 1024), box), layer = new ThingLayer(c, built.ground, ways, o), trunks = trunksOf(trees)
  const lay = (change: (o: StyleOptions) => void = () => {}, edits: Partial<Edits> = {}) => { const p = defaultOptions(); change(p); return layer.lay(built.kinds, p, { ...noEdits(), ...edits }, trunks) }
  return { c, built, ways, trunks, lay, usual: lay() }
}
const of = (name: string) => { let m = made.get(name); if (!m) made.set(name, (m = make(name))); return m }
const key = (t: PlacedThing) => `${t.kind} ${t.x} ${t.y} ${t.turn}`

// ALL=1 adds the big city, which takes a while.
describe.each(['lowfair', 'blackgrove', ...(process.env.ALL ? ['ashhill'] : [])])('things in %s', name => {
  it('stand clear of buildings, walls, roads, doors, trees and each other', () => {
    const { c, built, trunks, usual } = of(name), walls = c.circuits.flatMap(k => k.spans.map(s => ({ s, r: k.width / 2 }))), taken: { at: readonly [number, number]; r: number; t: PlacedThing }[] = []
    expect(usual.length).toBeGreaterThan(c.houses.length)
    const doors = c.houses.filter(h => !isLandmark(built.kinds[h.id]!)).flatMap(h => {
      const d = doorOf(h, defaultOptions().seed, built.kinds[h.id]!)
      if (!d) return []
      const { ring } = tidy(h.ring, h.edges), a = ring[d.edge]!, b = ring[(d.edge + 1) % ring.length]!, l = dist(a, b)
      return [[a[0] + ((b[0] - a[0]) * d.x) / l, a[1] + ((b[1] - a[1]) * d.x) / l] as const]
    })
    const wrong: string[] = [], houses = c.buildings.map(ring => ({ ring, b: bounds([ring]) }))
    for (const t of usual) for (const { at, r } of circlesOf(t)) {
      const say = (what: string) => wrong.push(`${key(t)} at ${t.place}: ${what}`)
      if (houses.some(({ ring, b }) => at[0] > b.minX - r && at[0] < b.maxX + r && at[1] > b.minY - r && at[1] < b.maxY + r && (pointInRing(at, ring) || lineDistance(at, ring, true) < r - 0.01))) say('building')
      if (walls.some(({ s, r: w }) => lineDistance(at, s) < w + r)) say('wall')
      if (c.roads.some(q => lineDistance(at, q.pts) < q.width / 2 + r)) say('road')
      if (trunks.some(q => dist(q.at, at) < q.r + r - 0.01)) say('tree')
      if (doors.some(d => dist(d, at) < 0.5 + r)) say('door')
      if (taken.some(o => o.t !== t && dist(o.at, at) < o.r + r - 0.01)) say('thing')
      taken.push({ at, r, t })
    }
    expect(wrong).toEqual([])
  }, 20000)

  it('float only on water and belong to known places', () => {
    for (const t of of(name).usual) {
      expect(isPlace(t.place)).toBe(true)
      expect(Number.isFinite(t.z)).toBe(true)
      if (thing(t.kind).water) { expect(t.z).toBe(WATER_LEVEL); expect(of(name).built.ground.height(t.x, t.y)).toBeLessThan(WATER_LEVEL) } else expect(t.z, key(t)).toBeGreaterThan(WATER_LEVEL)
    }
  })

  it('stay where they are when the amount changes', () => {
    const { lay, usual } = of(name), few = lay(o => { o.things.amount = 0.4 }), many = new Set(lay(o => { o.things.amount = 2 }).map(key)), all = new Set(usual.map(key))
    expect(lay()).toEqual(usual)
    expect(few.length).toBeLessThan(usual.length * 0.6)
    expect(many.size).toBeGreaterThan(usual.length * 1.3)
    // A thing may lose its spot to a new neighbour, but hardly any do.
    expect(few.filter(t => !all.has(key(t))).length).toBeLessThan(few.length * 0.03 + 2)
    expect(usual.filter(t => !many.has(key(t))).length).toBeLessThan(usual.length * 0.08)
    expect(lay(o => { o.things.amount = 0 })).toEqual([])
  })

  it('lose one kind without a change to the others', () => {
    const { lay, usual } = of(name), without = lay(o => { o.things.kinds.barrel = 0 }), left = new Set(without.map(key))
    expect(without.some(t => t.kind === 'barrel')).toBe(false)
    expect(usual.filter(t => t.kind !== 'barrel' && !left.has(key(t)))).toEqual([])
  })
})

describe('sense of place', () => {
  it('keeps barrels behind the tavern and tables before it', () => {
    let yards = 0, tables = 0
    for (const name of ['lowfair', 'blackgrove']) {
      const { c, built, ways, lay } = of(name), many = lay(o => { o.things.amount = 2 })
      for (const h of c.houses.filter(h => built.kinds[h.id] === 'tavern')) {
        const { ring, edges } = tidy(h.ring, h.edges), front = doorOf(h, defaultOptions().seed, 'tavern')?.edge ?? -1, mine = many.filter(t => t.place === `h${h.id}`)
        const nearest = (t: PlacedThing) => ring.map((a, i) => lineDistance([t.x, t.y], [a, ring[(i + 1) % ring.length]!])).reduce((best, d, i, all) => (d < all[best]! ? i : best), 0)
        if (edges.some((e, i) => i !== front && e.clearance > 4)) for (const t of mine.filter(t => t.kind === 'barrels' || t.kind === 'kegs')) { yards++; expect(nearest(t), key(t)).not.toBe(front); expect(ways.street([t.x, t.y])).toBeLessThan(2.5) }
        tables += mine.filter(t => t.kind === 'table' && nearest(t) === front).length
      }
    }
    expect(yards).toBeGreaterThan(2)
    expect(tables).toBeGreaterThan(0)
  })

  it('gives the harbour cranes, cargo and boats', () => {
    const port = of('lowfair').usual.filter(t => t.place[0] === 'p'), n = (...k: string[]) => port.filter(t => k.includes(t.kind)).length
    expect(n('crane', 'derrick')).toBeGreaterThan(0)
    expect(n('crates', 'bales', 'barrels', 'crate', 'barrel')).toBeGreaterThan(8)
    expect(n('boat', 'ship')).toBeGreaterThan(2)
  })
})

describe('edited places', () => {
  it('keep exactly the list the user left', () => {
    const { lay, usual } = of('lowfair'), place = usual.find(t => t.kind === 'barrels')!.place, list = usual.filter(t => t.place === place).map(({ place: _, z: _z, ...t }) => t)
    const left = list.slice(1), edits = { places: { [place]: left, s0: [] } }
    for (const amount of [0, 1, 2]) {
      const now = lay(o => { o.things.amount = amount }, edits)
      expect(now.filter(t => t.place === place).map(({ place: _, z: _z, ...t }) => t)).toEqual(left)
      expect(now.some(t => t.place === 's0')).toBe(false)
      if (!amount) expect(now.length).toBe(left.length)
    }
  })

  it('push generated things aside and remember their height', () => {
    const { lay, usual, built } = of('lowfair'), t = usual.find(t => t.place[0] === 'h')!, own = { kind: 'crane', x: t.x, y: t.y, turn: 0, v: 1, up: 3 } as const
    const now = lay(() => {}, { places: { x0: [own] } })
    expect(now.some(o => key(o) === key(t))).toBe(false)
    expect(now[0]!.z).toBeCloseTo(built.ground.height(t.x, t.y) + 3, 2)
  })

  it('follow the district only at its buildings', () => {
    const { c, lay, usual } = of('lowfair'), d = c.houses[200]!.district, now = lay(() => {}, { districts: { [d]: { things: 0 } } }), at = (t: PlacedThing) => (t.place[0] === 'h' ? c.houses[Number(t.place.slice(1))]!.district : -9)
    expect(usual.some(t => at(t) === d)).toBe(true)
    expect(now.some(t => at(t) === d)).toBe(false)
  })
})

describe('local things', () => {
  it('fit where the ordinary ones stood', () => {
    const reach = (k: ThingKind) => circlesOf({ kind: k, x: 0, y: 0, turn: 0, v: 0 })
    for (const set of [...Object.values(LOCAL), ...Object.values(FABLE)]) for (const [from, list] of Object.entries(set)) {
      const old = reach(from as ThingKind), r = old[0]!.r, far = Math.max(...old.map(c => Math.abs(c.at[1])))
      expect(list!.reduce((s, [, share]) => s + share, 0)).toBeLessThanOrEqual(1)
      for (const [to] of list!) {
        for (const c of reach(to)) { expect(c.r, `${from} > ${to}`).toBeLessThanOrEqual(r); expect(Math.abs(c.at[1]) + c.r, `${from} > ${to}`).toBeLessThanOrEqual(far + r + 1e-9) }
        expect(thing(to).water, `${from} > ${to}`).toBe(thing(from as ThingKind).water)
      }
    }
  })

  it('take places without moving anything', () => {
    const { lay, usual } = of('lowfair'), desert = lay(o => { o.environment.goods = 'desert' }), spot = (t: PlacedThing) => `${t.x} ${t.y} ${t.turn}`, now = new Map(desert.map(t => [spot(t), t.kind]))
    expect(desert.filter(t => thing(t.kind).group === 'south').length).toBeGreaterThan(40)
    expect(usual.filter(t => !now.has(spot(t)))).toEqual([])
    // Without jars the rest stays the same.
    const less = lay(o => { o.environment.goods = 'desert'; o.things.kinds.jar = 0 }), left = new Set(less.map(key))
    expect(less.some(t => t.kind === 'jar')).toBe(false)
    expect(desert.filter(t => t.kind !== 'jar' && !left.has(key(t)))).toEqual([])
  })

  it('market stalls look like the shops and keep their places and their amount', () => {
    const { lay, usual } = of('lowfair'), stalls = (l: PlacedThing[]) => l.filter(t => /stall$/.test(t.kind)), spots = (l: PlacedThing[]) => stalls(l).map(t => `${t.x} ${t.y}`).sort()
    expect(stalls(usual).length).toBeGreaterThan(3)
    for (const [fronts, kind] of Object.entries(STALLS)) {
      const now = lay(o => { o.trades.fronts = fronts as keyof typeof STALLS })
      expect(new Set(stalls(now).map(t => t.kind))).toEqual(new Set([kind]))
      expect(spots(now)).toEqual(spots(usual))
      expect(stalls(lay(o => { o.trades.fronts = fronts as keyof typeof STALLS; o.things.kinds.stall = 0 }))).toEqual([])
    }
  })

  it('of a tale grow with the degree and follow the house', () => {
    const { lay, usual, c } = of('lowfair'), tale = (kind: 'elven' | 'dwarven' | 'arcane', degree: number, edits: Partial<Edits> = {}) => lay(o => { o.fantasy = { kind, degree } }, edits).filter(t => t.place && thing(t.kind).group === 'fable')
    expect(tale('arcane', 0)).toEqual([])
    for (const kind of ['elven', 'dwarven', 'arcane'] as const) {
      const some = tale(kind, 0.4), all = new Set(tale(kind, 1).map(key))
      expect(some.length).toBeGreaterThan(3)
      expect(all.size).toBeGreaterThan(some.length)
      expect(some.filter(t => !all.has(key(t)))).toEqual([])
    }
    const d = c.houses[200]!.district, mine = tale('arcane', 0, { districts: { [d]: { fantasy: 1 } } })
    expect(mine.length).toBeGreaterThan(0)
    expect(mine.every(t => t.place[0] === 'h' && c.houses[Number(t.place.slice(1))]!.district === d)).toBe(true)
    expect(usual.every(t => localKind(t.kind as UsualKind, t.x, t.y, 1, 'common', 'arcane', 0) === t.kind)).toBe(true)
  })
})

it('draws every model within its footprint and budget', () => {
  for (const k of THING_KINDS) for (let v = 0; v < (thing(k).variants ?? 1); v++) {
    const m = thingModel(k, v), [deep, long] = thing(k).half
    // A ship as long as a street has more parts, and there are few of them.
    expect(m.indices.length / 3, k).toBeLessThan(long > 10 ? 6000 : 1400)
    let top = 0
    for (let i = 0; i < m.positions.length; i += 3) {
      const [x, y, z] = [m.positions[i]!, m.positions[i + 1]!, m.positions[i + 2]!]
      expect(Number.isFinite(x + y + z), k).toBe(true)
      top = Math.max(top, z)
      // Booms and awnings reach out overhead.
      if (z < 1.6 && z > 0.05 && k !== 'crane' && k !== 'derrick' && !thing(k).water) expect(Math.abs(x) < deep + 0.3 && Math.abs(y) < long + 0.3, `${k} ${x} ${y} ${z}`).toBe(true)
    }
    expect(top, k).toBeGreaterThan(0.1)
  }
})

it('puts an own model wherever the ordinary thing stood, clear of the walls', () => {
  const { c, usual, lay } = of('lowfair'), post = readModel({ id: 'post-9', title: 'Столб', sort: 'thing', parts: [{ shape: 'box', size: [0.9, 0.9, 3] }] }), own = lay(() => {}, { models: { 'post-9': post }, swaps: { lamp: 'post-9' } }), posts = own.filter(t => t.kind === 'own:post-9')
  expect(own.some(t => t.kind === 'lamp')).toBe(false)
  expect(posts.length).toBeGreaterThan(usual.filter(t => t.kind === 'lamp').length * 0.8)
  expect(posts.filter(t => c.houses.some(h => pointInRing([t.x, t.y], h.ring)))).toEqual([])
})
