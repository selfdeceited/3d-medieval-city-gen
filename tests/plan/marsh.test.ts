import { describe, expect, it } from 'vitest'
import { buildCity } from '../../src/build/index.ts'
import { banksOf } from '../../src/build/environment/causeways.ts'
import { obstaclesOf } from '../../src/build/environment/obstacles.ts'
import { plantTrees } from '../../src/build/environment/trees.ts'
import { noEdits } from '../../src/core/edits.ts'
import { centroid, dist, lineDistance, pointInRing, type Pt } from '../../src/core/geom.ts'
import { prepareGround } from '../../src/core/ground.ts'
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
import { areaOf, common, inShape, join, lengthOf, walkLine } from '../../src/plan/poly.ts'
import { widthOf } from '../../src/plan/roads.ts'

const box = (x: number, y: number, a: number, b: number): Pt[] => [[x - a, y - b], [x + a, y - b], [x + a, y + b], [x - a, y + b]]
const brief = (more: object = {}) => readBrief({ site: 'plain', relief: 'flat', epochs: 2, population: 5000, walls: 'land', castle: false, harbour: false, seed: 21, ...more })
const town: Pt[] = [[-250, -220], [240, -240], [270, 200], [-230, 230]], outline = [town], all = [box(0, 0, 4000, 4000)]
const sound = (p: Plan) => { const w = weave(p); expect(faults(p)).toEqual([]); expect(flaws(p, w)).toEqual([]); return w }

describe('marshes of the brief', () => {
  const p = buildPlan(brief({ outline, marshes: all, avenues: [{ line: [[0, 230], [0, -230]], width: 14 }], pins: [{ what: 'entry', at: [30, 600] }, { what: 'entry', at: [30, -600] }] })), w = sound(p)
  it('gives way to the town and lies around it, low and even', () => {
    expect(p.issues).toEqual([])
    const now = p.stages.at(-1)!, { grid: g, height, marsh } = p.site
    expect(areaOf(now)).toBeGreaterThan(0.9 * 490 * 440)
    expect(areaOf(common(marsh, now))).toBe(0)
    expect(w.fields).toEqual([])
    const deep = Array.from({ length: g.size }, (_, k) => k).filter(k => { const q = g.at(k); return inShape(q, marsh) && lineDistance(q, town, true) > 200 })
    expect(deep.length).toBeGreaterThan(100)
    for (const k of deep) { expect(height[k]!).toBeGreaterThan(0.3); expect(height[k]!).toBeLessThan(1.5) }
  })
  it('leads every main road through it on a causeway, from the edge of the map', () => {
    const { dykes } = p.marsh, rim = p.site.grid.half - 30
    expect(dykes.length).toBeGreaterThanOrEqual(2)
    expect(p.facts.causeway!).toBeGreaterThan(300)
    expect(dykes.some(d => d.line.some(q => Math.max(...q.map(Math.abs)) > rim))).toBe(true)
    for (const r of p.roads.filter(r => r.kind === 'trade')) for (const q of walkLine(r.line, 6)) if (inShape(q, p.marsh.land)) expect(Math.min(...dykes.map(d => lineDistance(q, d.line)))).toBeLessThan(13)
    // The road that goes on from the great street is as wide.
    expect(p.roads.some(r => r.kind === 'trade' && widthOf(r) === 14)).toBe(true)
    // No road creeps along the edge of the map to save the way through the marsh.
    expect(lengthOf(p.roads.filter(r => r.kind === 'trade').flatMap(r => walkLine(r.line, 6)).filter(q => q.every(v => Math.abs(v) > rim)))).toBeLessThan(60)
  })
  it('has few ways over a wide marsh, and a main street out to the edge is one of them', () => {
    const wide = (more: object) => buildPlan(brief({ outline, marshes: all, ...more }))
    expect(wide({}).anchors.entries.length).toBeLessThanOrEqual(2)
    const own = wide({ avenues: [{ line: [[0, 4000], [0, 0]], width: 12 }, { line: [[0, 0], [30, -4000]], width: 12 }] })
    expect(own.anchors.entries).toEqual([])
    sound(own)
    expect(own.marsh.dykes.map(d => d.width)).toEqual([12, 12])
    expect(JSON.stringify(buildPlan(settle(own)).roads)).toBe(JSON.stringify(own.roads))
    expect(wide({ entries: 4, avenues: [{ line: [[0, 4000], [0, 0]], width: 12 }] }).anchors.entries.length).toBe(3)
  })
  it('has pools off the roads', () => {
    expect(p.marsh.pools.length).toBeGreaterThan(5)
    for (const o of p.marsh.pools) { expect(inShape(centroid(o), p.marsh.land)).toBe(true); for (const r of p.roads) expect(Math.min(...o.map(q => lineDistance(q, r.line)))).toBeGreaterThan(widthOf(r) / 2 + 8) }
  })
  it('keeps a town without a border out of the marsh too', () => {
    const q = buildPlan(brief({ marshes: [box(0, 420, 4000, 260)] })), f = sound(q), wet = q.marsh.land
    expect(wet.length).toBeGreaterThan(0)
    expect(areaOf(common(wet, join([], ...f.houses.map(h => [h.ring]))))).toBe(0)
    expect(areaOf(common(wet, join([], ...q.districts.map(d => d.shape))))).toBeLessThan(5)
  })
  it('stays the same when the choices of the generator are written down', () => {
    const q = buildPlan(settle(p))
    expect(JSON.stringify([q.marsh, q.roads, q.stages])).toBe(JSON.stringify([p.marsh, p.roads, p.stages]))
  })
  it('says when there is no room, and refuses nonsense', () => {
    expect(buildPlan(brief({ outline, marshes: [box(0, 0, 60, 60)] })).issues.map(i => i.what)).toEqual(['marsh'])
    expect(() => brief({ marshes: [[[0, 0], [1, 1]]] })).toThrow(BriefError)
    expect(() => brief({ marshes: Array.from({ length: 13 }, () => box(0, 0, 9, 9)) })).toThrow(BriefError)
  })
  it('is drawn, moved and removed', () => {
    const bare = buildPlan(brief({ outline })), one = applyEdit(bare, { do: 'add', kind: 'marsh', line: box(0, 420, 300, 150) }), mark = placesOf(one).find(o => o.key === 'marsh:0')!
    expect(mark.name).toBe('Болото 1')
    const moved = applyEdit(one, { do: 'move', key: 'marsh:0', at: [mark.at[0] + 40, mark.at[1] - 700] })
    expect(moved.brief.marshes![0]!.map(q => Math.round(q[1]))).toEqual(box(40, -280, 300, 150).map(q => q[1]))
    expect(() => applyEdit(one, { do: 'set', key: 'marsh:0', to: { width: 4 } })).toThrow(EditError)
    const none = applyEdit(one, { do: 'remove', key: 'marsh:0' })
    expect(none.marsh.land).toEqual([])
    expect(none.facts.causeway).toBeUndefined()
    expect(applyEdit(bare, { do: 'add', kind: 'marsh', at: [0, 420] }).marsh.land.length).toBeGreaterThan(0)
  })

  const city = interpret(parseCityText(writeMap(mapOf(p, 'x')), 'x')), o = defaultOptions(), { houses, parts, built: { ground } } = buildCity(city, prepareGround(city), o, noEdits()), banks = banksOf(city, ground)
  it('raises the road above the wet land and leads it down gently', () => {
    expect(banks.length).toBe(city.given!.dykes!.length)
    for (const { pts, deck, half } of banks) {
      expect(Math.max(...deck.map((z, i) => z - ground.height(...pts[i]!)))).toBeGreaterThan(1.4)
      deck.forEach((z, i) => {
        expect(z).toBeGreaterThan(ground.height(...pts[i]!))
        if (i) expect(Math.abs(z - deck[i - 1]!) / dist(pts[i]!, pts[i - 1]!)).toBeLessThan(0.17)
      })
      // The town end lies on the road.
      const town = dist(pts[0]!, city.centre) < dist(pts.at(-1)!, city.centre) ? 0 : pts.length - 1
      expect(deck[town]! - ground.height(...pts[town]!)).toBeLessThan(0.5)
      expect(half).toBeGreaterThan(3)
    }
  })
  it('carries a walker from the town to the far end', () => {
    const level = (x: number, y: number) => ground.height(x, y), solids = [...houses, ...parts].filter(m => m.layer === 'base').map(m => new Solid(m, level))
    const world: World = { level, shore: -0.9, inside: (x, y) => ground.contains(x, y), solids: (x, y) => solids.filter(s => s.near(x, y, 1)), trunks: () => [] }
    for (const { pts, deck } of banks) {
      const way = dist(pts[0]!, city.centre) < dist(pts.at(-1)!, city.centre) ? pts : [...pts].reverse(), top = way === pts ? deck : [...deck].reverse(), k = new Walker(world)
      k.place(way[0]!)
      for (const to of way.slice(1, -1)) for (let s = 0; s < 120 && dist(k.at, to) > 0.4; s++) { const l = dist(k.at, to); k.move(((to[0] - k.at[0]) / l) * 0.1, ((to[1] - k.at[1]) / l) * 0.1) }
      expect(dist(k.at, way.at(-2)!)).toBeLessThan(0.5)
      expect(k.z).toBeGreaterThan(top.at(-2)! - 0.1)
      // Someone who comes to it from nowhere stands on it, not inside.
      const mid = way.length >> 1
      expect(k.fits(way[mid]!)).toBe(true)
      k.place(way[mid]!)
      expect(Math.abs(k.z - top[mid]!)).toBeLessThan(0.1)
    }
  })
  it('grows reeds, few trees, and nothing on the causeway or in the water', () => {
    const plants = plantTrees(city, ground, o, obstaclesOf(city)).flatMap(t => Array.from({ length: t.data.length / 6 }, (_, i) => ({ kind: t.kind, at: [t.data[i * 6]!, t.data[i * 6 + 1]!] as Pt }))), wet = city.given!.marshes!, here = plants.filter(t => wet.some(r => pointInRing(t.at, r)))
    expect(here.filter(t => t.kind === 'reed').length).toBeGreaterThan(200)
    expect(plants.filter(t => t.kind === 'reed').length).toBe(here.filter(t => t.kind === 'reed').length)
    expect(here.filter(t => t.kind !== 'reed').length).toBeLessThan(0.3 * here.length)
    for (const t of plants) { for (const d of city.given!.dykes!) expect(lineDistance(t.at, d.pts)).toBeGreaterThan(d.width / 2); expect(city.given!.ponds!.some(r => pointInRing(t.at, r))).toBe(false) }
  })
})
