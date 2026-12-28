import { describe, expect, it } from 'vitest'
import { centroid, dist, lineDistance, type Pt } from '../../src/core/geom.ts'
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

describe('a castle laid out by the brief', () => {
  const line: Pt[] = [[-700, 60], [-380, 40], [-300, 220], [-360, 420], [-600, 460], [-740, 300]]
  const castle = { line, gate: [-340, 130], bare: true, towers: [[-700, 60], [-380, 40], [-300, 220], [-360, 420], [-600, 460], [-740, 300]], walls: [{ line: [[-450, 40], [-440, 200], [-480, 445]], gate: [-444, 130] }, { line: [[-445, 250], [-600, 230], [-725, 210]] }] }
  const halls = [{ at: [-640, 370], size: [50, 60], form: 'keep', name: 'Holdfast', turn: 300 }, { at: [-540, 130], size: [70, 30], form: 'great', name: 'Throne room', turn: 0 }, { at: [100, 250], size: [30, 40], form: 'inn', name: 'Outside', turn: 270 }]
  const greens = [{ line: [[-430, 260], [-380, 260], [-380, 340], [-430, 340]], kind: 'park', name: 'Godswood' }, { line: [[150, 100], [230, 100], [230, 180], [150, 180]], kind: 'park' }]
  const p = make({ seed: 3, population: 20000, castles: [castle], halls, greens }), [c] = p.castles, names = (o: Plan) => o.castles[0]!.lodges.map(l => l.name)
  it('has the walls, towers, buildings and gardens of the brief and nothing else', () => {
    expect(p.issues.filter(i => i.hard)).toEqual([])
    expect(faults(p)).toEqual([])
    expect(c!.yards).toHaveLength(3)
    expect(c!.towers).toHaveLength(6)
    expect(names(p)).toEqual(['Throne room'])
    expect(dist(centroid(c!.keep), [-640, 370])).toBeLessThan(21)
    expect(c!.greens.map(g => g.name)).toEqual(['Godswood'])
    expect(p.halls.map(h => h.name)).toEqual(['Outside'])
    expect(p.greens).toHaveLength(1)
    expect(dist(c!.inner[0]!.gate!.at, [-444, 130])).toBeLessThan(4)
  })
  it('joins the walls and leads a way through every gate to the keep', () => {
    for (const w of c!.inner) for (const q of [w.line[0]!, w.line.at(-1)!]) expect(Math.min(...[[...c!.ring, c!.ring[0]!], ...c!.inner.filter(o => o !== w).map(o => o.line)].map(l => lineDistance(q, l)))).toBeLessThan(0.5)
    for (const g of [c!.gate, ...c!.inner.map(w => w.gate!)]) expect(Math.min(...c!.ways.map(l => lineDistance(g.at, l)))).toBeLessThan(2)
  })
  it('builds the rest itself when it may', () => {
    const more = make({ seed: 3, population: 20000, castles: [{ ...castle, bare: undefined, walls: undefined, towers: 'corners' }], halls, greens })
    expect(more.castles[0]!.yards.length).toBeGreaterThan(1)
    expect(names(more).length).toBeGreaterThan(8)
    expect(names(more)).toContain('Throne room')
    expect(faults(more)).toEqual([])
  })
  it('opens every yard between walls that cross', () => {
    const x = make({ seed: 3, population: 20000, castles: [{ line, bare: true, walls: [{ line: [[-540, 30], [-480, 460]] }, { line: [[-740, 180], [-290, 260]] }] }] }), [k] = x.castles
    expect(faults(x)).toEqual([])
    expect(k!.yards).toHaveLength(4)
    expect(k!.inner).toHaveLength(4)
    expect(k!.inner.filter(w => w.gate)).toHaveLength(3)
  })
  it('tells what does not fit', () => {
    const bad = make({ seed: 3, population: 20000, castles: [castle], halls: [{ at: [-380, 150], size: [140, 140], form: 'court', name: 'Too big' }] })
    expect(bad.issues.some(i => i.hard && i.reason.includes('Too big'))).toBe(true)
  })
  const draft = buildPlan(settle(p))
  it('stays the same when it is settled', () => { expect(drawPlan(draft, { labels: true })).toBe(drawPlan(p, { labels: true })); expect(settle(draft)).toEqual(settle(p)) })
  it('moves with all that is inside', () => {
    const { at } = placesOf(draft).find(o => o.key === 'citadel:0')!, next = applyEdit(draft, { do: 'move', key: 'citadel:0', at: [at[0] - 20, at[1] + 10] }), b = next.brief
    expect(b.castles![0]!.walls![0]!.line[0]![0]).toBeCloseTo(-470, 0)
    expect(b.halls!.map(h => Math.round(h.at[0]))).toEqual(draft.brief.halls!.map((h, i) => Math.round(h.at[0]) - (i < 2 ? 20 : 0)))
    expect(b.greens!.map(g => Math.round(g.line[0]![0]))).toEqual([-450, 150])
  })
  it('takes one more wall, and loses one', () => {
    const more = applyEdit(draft, { do: 'add', kind: 'bailey', line: [[-560, 235], [-540, 440]] })
    expect(placesOf(more).filter(o => o.kind === 'bailey')).toHaveLength(3)
    expect(more.castles[0]!.yards).toHaveLength(4)
    expect(applyEdit(draft, { do: 'remove', key: 'bailey:1' }).castles[0]!.yards).toHaveLength(2)
    expect(no(() => applyEdit(draft, { do: 'add', kind: 'bailey', line: [[100, 0], [200, 0]] }))).toContain('inside a castle')
  })
  it('keeps the walls it chose itself when the first own one comes', () => {
    const auto = make({ seed: 3, population: 20000, castles: [{ line, yards: 2 }] }), next = applyEdit(buildPlan(settle(auto)), { do: 'add', kind: 'bailey', line: [auto.castles[0]!.inner[0]!.line[0]!, auto.castles[0]!.ring[0]!] })
    expect(next.brief.castles![0]!.walls).toHaveLength(2)
  })
})
