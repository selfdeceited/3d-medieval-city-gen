import { describe, expect, it } from 'vitest'
import { buildCity } from '../../src/build/index.ts'
import { gateNames } from '../../src/core/gates.ts'
import { Guide } from '../../src/build/things/guide.ts'
import { ThingLayer, trunksOf, Ways } from '../../src/build/things/lay.ts'
import { noEdits } from '../../src/core/edits.ts'
import { dist, type Pt } from '../../src/core/geom.ts'
import { prepareGround } from '../../src/core/ground.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { streetMask } from '../../src/core/streets.ts'
import { city } from '../cities.ts'

const cache = new Map<string, ReturnType<typeof make>>()
function make(name: string) {
  const c = city(name), grid = prepareGround(c), o = defaultOptions(), t = c.town, box = { x0: t.minX, y0: t.minY, w: t.maxX - t.minX, h: t.maxY - t.minY }
  const { built, trees } = buildCity(c, grid, o, noEdits()), ways = new Ways(streetMask(c, box, 1024), box), guide = new Guide(c, built.ground, ways), start = performance.now()
  guide.aim(built.kinds)
  const ms = performance.now() - start, list = new ThingLayer(c, built.ground, ways, o).lay(built.kinds, o, noEdits(), trunksOf(trees))
  guide.label(list)
  return { c, built, ways, guide, list, signs: list.filter(t => t.kind === 'signpost'), ms }
}
const of = (name: string) => { let m = cache.get(name); if (!m) cache.set(name, (m = make(name))); return m }

describe.each(['lowfair', 'blackgrove', ...(process.env.ALL ? ['ashhill'] : [])])('signposts of %s', name => {
  it('stand at crossings and all have names on them', () => {
    const { signs } = of(name)
    expect(signs.filter(t => t.place[0] === 'w').length).toBeGreaterThan(4)
    for (const s of signs) { expect(s.arms!.length).toBeGreaterThan(0); expect(s.arms!.length).toBeLessThan(5); expect(new Set(s.arms!.map(a => a.text)).size).toBe(s.arms!.length) }
    expect(signs.filter(s => s.place[0] === 'w' && s.arms!.length < 3).length).toBeLessThan(signs.length * 0.1 + 1)
  }, 20_000) // the first test also builds the town

  it('lead there: following the boards gets closer until the goal is reached', () => {
    const { signs, guide, ways } = of(name)
    let walks = 0
    for (const s of signs.filter(s => ways.town([s.x, s.y])).slice(0, 25)) for (const a of s.arms!) {
      const first = guide.way([s.x, s.y], a.text)
      if (!first) continue
      let p: Pt = [s.x, s.y], left = first.metres
      for (let i = 0; i < 400 && left > 12; i++) { const w = guide.way(p, a.text)!; p = [p[0] + Math.cos(w.turn) * 4, p[1] + Math.sin(w.turn) * 4]; left = guide.way(p, a.text)?.metres ?? Infinity }
      expect(left, `${a.text} from ${s.x} ${s.y}`).toBeLessThan(30)
      const goal = guide.goals.find(g => g.title === a.text)!
      expect(Math.min(...goal.at.map(q => dist(q, p)))).toBeLessThan(110)
      walks++
    }
    expect(walks).toBeGreaterThan(20)
  })

  it('point along the street, not into a wall', () => {
    const { signs, ways } = of(name)
    let good = 0, all = 0
    for (const s of signs.filter(s => ways.town([s.x, s.y]))) for (const a of s.arms!) { all++; if ([2, 4, 6].every(d => ways.toHouse([s.x + Math.cos(a.turn) * d, s.y + Math.sin(a.turn) * d]) > 0)) good++ }
    expect(good / all).toBeGreaterThan(0.85)
  })
})

it('names gates by the side of the world and never twice', () => {
  for (const n of ['lowfair', 'blackgrove', 'ashhill']) { const names = gateNames(city(n)).map(g => g.title); expect(new Set(names).size).toBe(names.length) }
  const gate = (x: number, y: number) => ({ pos: [x, y] as Pt, dir: [1, 0] as Pt, jambs: [[0, 0], [0, 0]] as [Pt, Pt], roadWidth: 8 })
  const named = gateNames({ centre: [0, 0], circuits: [{ role: 'city', width: 3, spans: [], towers: [], gates: [gate(100, 5), gate(80, 60), gate(0, 100)] }] })
  expect(named.map(g => g.title).sort()).toEqual(['East Gate', 'North Gate', 'North-east Gate'])
})

it('sends people to a house that became a hospital', () => {
  const { c, built, guide } = of('lowfair'), old = guide.goals.find(g => g.title === 'Hospital')?.at.length ?? 0, id = c.houses.find(h => built.kinds[h.id] === 'house')!.id, kinds = built.kinds.slice()
  kinds[id] = 'hospital'
  guide.aim(kinds)
  expect(guide.goals.find(g => g.title === 'Hospital')!.at.length).toBe(old + 1)
  expect(guide.way(c.houses[id]!.centre, 'Hospital')!.metres).toBeLessThan(15)
  guide.aim(built.kinds)
})
