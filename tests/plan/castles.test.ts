import { describe, expect, it } from 'vitest'
import { centroid, dist, type Pt } from '../../src/core/geom.ts'
import { readMap, writeMap } from '../../src/core/ownMap.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { drawPlan } from '../../src/plan/draw.ts'
import { applyEdit, placesOf, settle } from '../../src/plan/edit.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan, type Plan } from '../../src/plan/plan.ts'
import { areaOf, common } from '../../src/plan/poly.ts'

const ring = (x: number, y: number, r: number, n: number, k = 1): Pt[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI; return [Math.round(x + Math.cos(a) * r * k), Math.round(y + Math.sin(a) * r)] })
const base = { population: 9000, epochs: 2, walls: 'land', castle: true, harbour: false, seed: 5, site: 'plain' }
const make = (more: object): Plan => buildPlan(readBrief({ ...base, ...more }))
const no = (e: () => unknown) => { try { e() } catch (x) { return (x as Error).message } return '' }

describe('a castle with an outline', () => {
  const big = [[-900, 100], [-620, 60], [-420, 200], [-380, 420], [-520, 560], [-800, 540], [-960, 360]], star = ring(280, 200, 150, 5)
  const one = make({ seed: 3, population: 20000, castles: [{ line: big, yards: 3 }] })
  const two = make({ seed: 8, population: 14000, castles: [{ line: star, bastions: true, name: 'Pentagon' }, { line: ring(-420, -160, 45, 6) }] })

  it('has yards one behind the other, with walls, gates and buildings', () => {
    const [c] = one.castles
    expect(c!.yards).toHaveLength(3)
    expect(c!.inner).toHaveLength(2)
    expect(c!.lodges.length).toBeGreaterThan(12)
    for (const l of c!.lodges) expect(areaOf(common([l.ring], [c!.ring])), l.name).toBeCloseTo(areaOf([l.ring]), 0)
    expect(faults(one)).toEqual([])
  })
  it('keeps the town, its roads and its market outside', () => {
    const { ring: r } = one.castles[0]!, map = mapOf(one, 'x'), lodges = one.castles[0]!.lodges.length
    expect(areaOf(common([one.market], [r]))).toBe(0)
    expect(map.given.halls!.length).toBeGreaterThanOrEqual(lodges)
    for (const d of one.districts) expect(areaOf(common(d.shape, [r])), d.id).toBeLessThan(1)
  })
  it('takes bastions instead of towers, and stands beside another castle', () => {
    expect(two.castles.map(c => c.name)).toEqual(['Pentagon', undefined])
    expect(two.castles[0]!.bastions.length).toBeGreaterThan(3)
    expect(two.castles[1]!.bastions).toEqual([])
    expect(two.castles[1]!.towers.length).toBeGreaterThan(3)
    expect(faults(two)).toEqual([])
  })
  it('chooses its yards by its size', () => {
    expect(two.castles[1]!.yards).toHaveLength(1)
    expect(two.castles[0]!.yards).toHaveLength(3)
  })
  it('puts its gate where the brief wants it', () => {
    const want: Pt = [280, 400], c = make({ seed: 8, population: 14000, castles: [{ line: star, gate: want }] }).castles[0]!
    expect(dist(c.gate.at, want)).toBeLessThan(110)
  })
  it('gives its walls and bastions to the scene', () => {
    const { given } = readMap(JSON.parse(writeMap(mapOf(two, 'x'))), 'x', r => { throw new Error(r) }), forts = given.circuits.filter(c => c.role !== 'city')
    expect(forts.some(c => (c.bastions?.length ?? 0) === two.castles[0]!.bastions.length)).toBe(true)
    expect(forts.some(c => !c.bastions?.length)).toBe(true)
  })
  it('refuses water, a dwarf and the market', () => {
    const said = (more: object) => make(more).issues.filter(i => i.what === 'castle').map(i => i.reason).join()
    expect(said({ castles: [{ line: ring(300, 0, 10, 4) }] })).toContain('900')
    expect(said({ pins: [{ what: 'market', at: [0, 0] }], castles: [{ line: ring(0, 0, 120, 6) }] })).toContain('market')
  })
  it('stays the same when it is settled', () => {
    for (const p of [one, two]) { const again = buildPlan(settle(p)); expect(drawPlan(again, { labels: true })).toBe(drawPlan(p, { labels: true })); expect(settle(again)).toEqual(settle(p)) }
  })
  it('does not come up in a brief without one', () => {
    const p = make({})
    expect(settle(p)).not.toHaveProperty('castles')
    expect(p.castle).not.toBeNull()
    expect(p.castles).toEqual([])
  })
})

describe('edits of a castle', () => {
  const town = buildPlan(settle(make({}))), kinds = (p: Plan) => placesOf(p).filter(o => o.kind === 'citadel' || o.kind === 'keep').map(o => o.key), drawn = applyEdit(town, { do: 'add', kind: 'citadel' })
  it('give the present castle an outline where it stands', () => {
    expect(kinds(town)).toEqual(['castle'])
    expect(kinds(drawn)).toEqual(['citadel:0'])
    expect(areaOf(common([drawn.castle!], [town.castle!])) / areaOf([town.castle!])).toBeGreaterThan(0.95)
    expect(faults(drawn)).toEqual([])
  })
  it('add one more beside it, or replace it', () => {
    const at = centroid(town.castle!), away = Math.hypot(...at), far: Pt = [(-at[0] / away) * 420, (-at[1] / away) * 420], more = applyEdit(town, { do: 'add', kind: 'citadel', line: ring(...far, 80, 6) })
    expect(kinds(more)).toEqual(['citadel:0', 'citadel:1'])
    expect(kinds(applyEdit(more, { do: 'remove', key: 'citadel:0' }))).toEqual(['citadel:0'])
    const over = applyEdit(town, { do: 'add', kind: 'citadel', line: ring((at[0] / away) * (away + 60), (at[1] / away) * (away + 60), 110, 7) })
    expect(kinds(over)).toEqual(['citadel:0'])
    expect(areaOf([over.castle!])).toBeGreaterThan(2 * areaOf([town.castle!]))
    const none = applyEdit(over, { do: 'remove', key: 'citadel:0' })
    expect([none.castle, none.brief.castle, none.brief.castles]).toEqual([null, false, undefined])
    expect(kinds(applyEdit(none, { do: 'add', kind: 'keep', at }))).toEqual(['castle'])
  })
  it('change its name, yards and corners', () => {
    const p = applyEdit(drawn, { do: 'set', key: 'citadel:0', to: { name: 'Red Keep', yards: 2, bastions: true } }), place = placesOf(p).find(o => o.key === 'citadel:0')!
    expect(place).toMatchObject({ name: 'Red Keep', yards: 2, bastions: true })
    expect(p.castles[0]!.bastions.length).toBeGreaterThan(0)
    const back = applyEdit(p, { do: 'set', key: 'citadel:0', to: { name: '', yards: null, bastions: false } })
    expect(back.brief.castles).toEqual([{ line: drawn.brief.castles![0]!.line, name: 'Red Keep' }].map(({ line }) => ({ line })))
    expect(no(() => applyEdit(p, { do: 'set', key: 'citadel:0', to: { radius: 5 } }))).toContain('yards')
  })
  it('move one corner or all of it', () => {
    const { line, at } = placesOf(drawn).find(o => o.key === 'citadel:0')!, c = centroid(line!), l = Math.hypot(...c), out: Pt = [(c[0] / l) * 40, (c[1] / l) * 40]
    const all = applyEdit(drawn, { do: 'move', key: 'citadel:0', at: [at[0] + out[0], at[1] + out[1]] })
    expect(dist(centroid(all.brief.castles![0]!.line), [c[0] + out[0], c[1] + out[1]])).toBeLessThan(2)
    const far = line!.reduce((a, q, i) => (dist(q, [0, 0]) > dist(line![a]!, [0, 0]) ? i : a), 0), q = line![far]!, to: Pt = [q[0] + out[0], q[1] + out[1]]
    expect(applyEdit(drawn, { do: 'move', key: `citadel:0:${far}`, at: to }).brief.castles![0]!.line[far]).toEqual(to)
    expect(applyEdit(drawn, { do: 'move', key: `citadel:0:${far}.5`, at: to }).brief.castles![0]!.line).toHaveLength(line!.length + 1)
  })
  it('say why they cannot be done', () => {
    expect(no(() => applyEdit(drawn, { do: 'add', kind: 'keep', at: [200, 200] }))).toBeDefined()
    expect(no(() => applyEdit(drawn, { do: 'remove', key: 'citadel:4' }))).toContain('citadel:4')
    expect(no(() => applyEdit(drawn, { do: 'add', kind: 'citadel' }))).toContain('outline')
    const m = drawn.anchors.market
    expect(no(() => applyEdit(drawn, { do: 'add', kind: 'citadel', line: ring(m[0], m[1], 100, 6) }))).not.toBe('')
  })
})
