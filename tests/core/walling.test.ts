import { describe, expect, it } from 'vitest'
import { noEdits, type Edits } from '../../src/core/edits.ts'
import { dist, inWater, lerp, lineDistance, pointInRing, type Pt } from '../../src/core/geom.ts'
import { interpret } from '../../src/core/interpret.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { cleanEdits } from '../../src/core/project.ts'
import { barriersOf, relaid, type Terrain } from '../../src/core/relay.ts'
import { restyle, RestyleError, type SiteChange } from '../../src/core/restyle.ts'
import { towersOf } from '../../src/core/site.ts'
import { addNode, allUnits, bent, dropNode, eased, fenceLook, fewerTowers, lengthOf, linedOf, moveNode, rewalled, towersAlong, turnLeg, turnTower, unitAt, unitNow, unitsOf, type Unit, type Walling } from '../../src/core/walling.ts'
import { mapOf } from '../../src/plan/map.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { buildPlan } from '../../src/plan/plan.ts'
import { cities } from '../environment/cities.ts'

const planned = (() => { let c: ReturnType<typeof interpret> | null = null; return () => (c ??= interpret(mapOf(buildPlan(readBrief({ seed: 3, population: 3000, site: 'ford' })), 'Walls'))) })()
const around = (c: ReturnType<typeof interpret>) => ({ streets: [...c.roads, ...(c.given?.lanes ?? [])], rivers: c.rivers, water: c.water })
const landOf = (c: ReturnType<typeof interpret>): Terrain => ({ ...around(c), houses: c.houses, walls: [], bridges: [], citadel: c.citadel, towers: towersOf(c), barriers: barriersOf(c) })
const longest = (c: ReturnType<typeof interpret>): Unit => unitsOf(barriersOf(c)).filter(u => u.sort === 'wall' && !u.castle).reduce((a, b) => (lengthOf(b) > lengthOf(a) ? b : a))
const change = (c: ReturnType<typeof interpret>, edits: Edits, ...site: SiteChange[]) => { const t = landOf(c); return restyle({ options: defaultOptions(), edits }, { site }, { radius: 900, houses: c.houses.length, districts: c.districts.length, thingsOf: () => [], blocked: () => null, terrain: () => t }) }
const total = (s: readonly (readonly [Pt, Pt])[]) => s.reduce((n, [a, b]) => n + dist(a, b), 0)

describe('lines of walls', () => {
  it('are read from every map whole, with their towers at corners', () => {
    for (const c of [planned(), cities.find(l => l.name === 'lowfair')!.city]) for (const [i, o] of c.circuits.entries()) {
      const mine = unitsOf(barriersOf(c)).filter(u => u.of === i)
      // Corners that hardly bend are left out, so nothing of the wall lies far from its line.
      for (const s of o.spans) for (const p of s) expect(Math.min(...mine.map(u => lineDistance(p, u.line, u.closed)))).toBeLessThan(1.6)
      for (const u of mine) for (const t of u.towers) expect(o.towers.some((p: Pt) => dist(p, u.line[t]!) < 1.1)).toBe(true)
    }
  })
  it('stay the same object without changes', () => {
    const c = planned(), w = barriersOf(c), r = rewalled(w, undefined, around(c))
    expect(r.circuits).toBe(w.circuits)
    expect(r.strips).toEqual([])
  })
  it('keep gates and length when only their look changes', () => {
    const c = planned(), w = barriersOf(c), u = longest(c), was = w.circuits[u.of!]!, r = rewalled(w, { [u.key]: { height: 1.5, material: 'brick', top: 'none' } }, around(c)), now = r.circuits.find(o => o.tall === 1.5)!
    expect(now.spans).toEqual(expect.arrayContaining([...was.spans].slice(0, 3)))
    expect(now).toMatchObject({ material: 'brick', top: 'none' })
    expect(r.circuits.flatMap(o => o.gates)).toHaveLength(w.circuits.flatMap(o => o.gates).length)
    expect(r.strips).toEqual([])
  })
  it('move with their corner and take the gates along', () => {
    const c = planned(), w = barriersOf(c), u = longest(c), i = u.towers[Math.floor(u.towers.length / 2)]!, p = u.line[i]!, d = dist(p, w.centre), to: Pt = [p[0] + ((p[0] - w.centre[0]) / d) * 40, p[1] + ((p[1] - w.centre[1]) / d) * 40], l = moveNode(linedOf(u, undefined), i, to)
    const r = rewalled(w, { [u.key]: { line: l.line, ...(l.closed ? { closed: true } : {}), towers: l.towers } }, around(c)), towers = r.circuits.flatMap(o => o.towers)
    expect(towers.some(t => dist(t, to) < 0.1)).toBe(true)
    expect(towers.some(t => dist(t, p) < 1)).toBe(false)
    expect(r.strips.length).toBeGreaterThan(0)
    const gates = r.circuits.flatMap(o => o.gates)
    expect(new Set(gates.map(g => g.no)).size).toBe(gates.length)
  })
  it('leave no street without a passage and no wall in the water', () => {
    const c = planned(), w = barriersOf(c), ring: Pt[] = Array.from({ length: 10 }, (_, i): Pt => [w.centre[0] + Math.cos((i * Math.PI) / 5) * 130, w.centre[1] + Math.sin((i * Math.PI) / 5) * 130]), a = around(c)
    for (const round of [0, 1]) {
      const own = rewalled(w, { n1: { sort: 'wall', line: ring, closed: true, towers: [0, 2, 4, 6, 8], round } }, a).circuits.at(-1)!
      expect(own.gates.length).toBeGreaterThan(1)
      for (const [p, q] of own.spans) {
        const m: Pt = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
        expect(inWater(m, a.water)).toBe(false)
        for (const r of a.rivers) expect(lineDistance(m, r.pts)).toBeGreaterThan(r.width / 2)
      }
      // The outer side of a gate looks out of the ring.
      for (const g of own.gates) if (!round) expect(pointInRing([g.pos[0] + g.dir[0] * 8, g.pos[1] + g.dir[1] * 8], ring)).toBe(false)
    }
  })
  it('go away in one stretch or whole', () => {
    const c = planned(), w = barriersOf(c), u = longest(c), l = turnLeg(linedOf(u, undefined), 1), all = total(w.circuits.flatMap(o => o.spans)), left = (e: Walling) => total(rewalled(w, e, around(c)).circuits.flatMap(o => o.spans))
    const one = left({ [u.key]: { line: l.line, ...(l.closed ? { closed: true } : {}), towers: l.towers, open: l.open } })
    expect(one).toBeLessThan(all - 3)
    expect(one).toBeGreaterThan(all - dist(u.line[1]!, u.line[2]!) - 40)
    expect(left({ [u.key]: { gone: true } })).toBeCloseTo(all - total(w.circuits[u.of!]!.spans), 0)
  })
})

describe('work on a line', () => {
  const l = { line: [[0, 0], [20, 0], [20, 20], [0, 20]] as Pt[], closed: true, towers: [0, 2], open: [2] }
  it('keeps towers and gaps at their corners', () => {
    expect(addNode(l, 1, [22, 10])).toMatchObject({ towers: [0, 3], open: [3] })
    expect(addNode(l, 2, [10, 22])).toMatchObject({ open: [2, 3] })
    expect(dropNode(l, 1)).toMatchObject({ line: [[0, 0], [20, 20], [0, 20]], towers: [0, 1], open: [1] })
    expect(dropNode({ ...l, line: l.line.slice(0, 3) }, 1)).toBeNull()
    expect(turnTower(l, 1).towers).toEqual([0, 1, 2])
    expect(turnTower(l, 2).towers).toEqual([0])
    const row = { line: Array.from({ length: 6 }, (_, i): Pt => [i * 30, 0]), towers: [0, 1, 2, 3, 4, 5], open: [], closed: false }
    expect(fewerTowers(row).towers).toEqual([0, 2, 4, 5])
    expect(fewerTowers({ ...row, closed: true }).towers).toEqual([0, 2, 4])
    expect(turnLeg(turnLeg(l, 0), 0)).toEqual(l)
  })
  it('bends through all corners', () => {
    const { pts, at } = bent(l.line, true, 1)
    expect(at.map(i => pts[i])).toEqual(l.line)
    expect(pts.length).toBeGreaterThan(12)
    // Rounder than the square, but it does not run away from it.
    expect(Math.max(...pts.map(p => lineDistance(p, l.line, true)))).toBeGreaterThan(1)
    expect(Math.max(...pts.map(p => lineDistance(p, l.line, true)))).toBeLessThan(6)
    expect(bent(l.line, true, 0).pts).toHaveLength(5)
  })
  it('cuts the corners of a fence round', () => {
    const e = eased([[0, 0], [20, 0], [20, 20]], 1)
    expect(e[0]).toEqual([0, 0])
    expect(e.at(-1)).toEqual([20, 20])
    expect(Math.min(...e.map(p => dist(p, [20, 0])))).toBeGreaterThan(3)
    expect(eased([[0, 0], [20, 0], [20, 20]], 0)).toHaveLength(3)
  })
  it('puts no two new towers side by side', () => {
    expect(towersAlong([[0, 0], [10, 0], [30, 0], [36, 0]], false)).toEqual([0, 3])
    expect(towersAlong([[0, 0], [40, 0], [40, 40], [0, 40]], true)).toEqual([0, 1, 2, 3])
  })
})

describe('towers of walls that are built or moved', () => {
  const clear = (c: ReturnType<typeof interpret>, e: Walling) => {
    const r = rewalled(barriersOf(c), e, around(c)), towers = towersOf({ circuits: r.circuits, towerRadius: c.towerRadius }), was = towersOf(c), old = (p: Pt) => was.some(t => dist(t.at, p) < 0.5)
    return { ...r, tight: towers.flatMap((a, i) => towers.slice(i + 1).filter(b => !(old(a.at) && old(b.at)) && dist(a.at, b.at) - a.r - b.r < 3.9).map(b => [a, b])) }
  }
  it('never run into each other, into gates or into other walls', () => {
    const c = planned(), at = barriersOf(c).centre, u = longest(c)
    for (let k = 0; k < 12; k++) {
      // From a tower of the map, through the town, with a corner every few metres.
      const from = u.line[u.towers[k % u.towers.length]!]!, a = (k * Math.PI) / 6, to: Pt = [at[0] + Math.cos(a) * 120, at[1] + Math.sin(a) * 120], n = 24, line = Array.from({ length: n + 1 }, (_, i): Pt => [from[0] + ((to[0] - from[0]) * i) / n, from[1] + ((to[1] - from[1]) * i) / n])
      const r = clear(c, { n1: { sort: 'wall', line, towers: line.map((_, i) => i) } })
      expect(r.tight).toEqual([])
      expect(r.crowded.some(p => dist(p, from) < 0.1)).toBe(true)
      expect(r.circuits.at(-1)!.towers.length).toBeGreaterThan(1)
      // The walls of the map keep theirs.
      expect(r.circuits.slice(0, -1).map(o => o.towers)).toEqual(c.circuits.map(o => o.towers))
    }
  })
  it('leave a gate without the tower that has no room', () => {
    const wall = (pts: Pt[], towers: Pt[]) => ({ role: 'city' as const, width: 7, spans: [[pts[0]!, pts[1]!] as const], gates: [], towers })
    const w = { circuits: [wall([[0, 0], [0, 100]], [[0, 50]])], fences: [], towerRadius: 6.4, centre: [-50, 50] as Pt }, near = { streets: [{ pts: [[12, 0], [12, 100]] as Pt[], width: 6 }], rivers: [], water: [] }
    const r = rewalled(w, { n1: { sort: 'wall', line: [[0, 50], [90, 50]], towers: [0, 1] } }, near), gate = r.circuits[1]!.gates[0]!
    expect(gate.bare).toHaveLength(1)
    expect(towersOf({ circuits: r.circuits, towerRadius: 6.4 }).filter(t => t.of === 'gate').map(t => t.at[0] > 12)).toEqual([true])
    expect(r.circuits[1]!.towers).toEqual([[90, 50]])
  })
  it('are named in the answer to the command', () => {
    const c = planned(), u = longest(c), p = u.line[u.towers[1]!]!, at = barriersOf(c).centre
    expect(change(c, noEdits(), { do: 'build', sort: 'wall', line: [p, lerp(p, at, 0.5), at] }).said.join()).toMatch(/another tower is too close/)
  })
})

describe('walls by command', () => {
  it('build, change, remove and give back', () => {
    const c = planned(), w = barriersOf(c), at = w.centre, line: Pt[] = [[at[0] - 60, at[1]], [at[0], at[1] + 40], [at[0] + 60, at[1]]]
    const built = change(c, noEdits(), { do: 'build', sort: 'wall', line }), key = Object.keys(built.edits.site!.walls!)[0]!
    expect(key).toBe('n1')
    expect(built.said.join()).toMatch(/new wall n1/)
    const now = relaid(c, built.edits.streets, built.edits.site), gone = now.houses.filter(h => h.gone).length
    expect(gone).toBeGreaterThan(0)
    for (const h of now.houses) if (!h.gone) expect(line.some(p => pointInRing(p, h.ring))).toBe(false)
    const higher = change(c, built.edits, { do: 'wall', key, set: { height: 2, top: 'swallow' } })
    expect(higher.edits.site!.walls!.n1).toMatchObject({ height: 2, top: 'swallow' })
    expect(change(c, higher.edits, { do: 'wall', key, set: { height: null } }).edits.site!.walls!.n1).not.toHaveProperty('height')
    expect(change(c, higher.edits, { do: 'raze_wall', key }).edits).toEqual(noEdits())
    const u = longest(c), razed = change(c, noEdits(), { do: 'raze_wall', key: u.key })
    expect(relaid(c, undefined, razed.edits.site).circuits.length).toBe(c.circuits.length - 1)
    expect(change(c, razed.edits, { do: 'rebuild_wall', key: u.key }).edits).toEqual(noEdits())
    expect(change(c, higher.edits, { do: 'wall', key: u.key, set: { round: 0.5 } }, { do: 'usual_wall', key: u.key }).edits).toEqual(higher.edits)
  })
  it('take the look of a tower along with it', () => {
    const c = planned(), u = longest(c), i = u.towers[1]!, p = u.line[i]!, to: Pt = [p[0] + 9, p[1] + 9], a = change(c, noEdits(), { do: 'tower', at: p, height: 1.5 }), b = change(c, a.edits, { do: 'wall', key: u.key, set: { line: moveNode(linedOf(u, undefined), i, to).line } })
    expect(dist(b.edits.site!.looks![0]!.at, to)).toBeLessThan(1)
  })
  it.each<[SiteChange, string]>([
    [{ do: 'wall', key: 'w99.0', set: { height: 1 } }, 'no wall or fence'], [{ do: 'wall', key: 'f0', set: { material: 'brick' } }, 'A fence has no material'], [{ do: 'wall', key: 'f0', set: { height: 9 } }, 'limit'],
    [{ do: 'build', sort: 'wall', line: [[0, 0], [1, 0]] }, 'needs'], [{ do: 'rebuild_wall', key: 'f0' }, 'stands already'], [{ do: 'usual_wall', key: 'f0' }, 'as on the map'],
  ])('refuse %j', (s, why) => {
    expect(() => change(planned(), noEdits(), s)).toThrow(RestyleError)
    expect(() => change(planned(), noEdits(), s)).toThrow(why)
  })
  it('come out of a file clean', () => {
    const walls = { 'w0.0': { height: 99, top: 'x', round: 0.4, towers: [1, 1, -2, 'a'] }, f3: { gone: true, kind: 'hedge' }, n1: { sort: 'fence', line: [[0, 0], [9, 9]], kind: 'iron' }, n2: { line: [[0, 0], [9, 9]] }, n3: { sort: 'wall', line: [[0, 0]] }, __proto__x: { gone: true }, 'w1.1': 5 }
    expect(cleanEdits({ ...noEdits(), site: { moved: {}, towers: [], land: [], walls } }).site!.walls).toEqual({ 'w0.0': { height: 2.5, round: 0.4, towers: [1] }, f3: { gone: true, kind: 'hedge' }, n1: { sort: 'fence', line: [[0, 0], [9, 9]], kind: 'iron' } })
  })
})

describe('fences', () => {
  it('are found by a click, moved, and look as they are told', () => {
    const c = planned(), w = barriersOf(c), f = unitsOf(w).find(u => u.sort === 'fence' && lengthOf(u) > 8)!, m: Pt = [(f.line[0]![0] + f.line[1]![0]) / 2, (f.line[0]![1] + f.line[1]![1]) / 2]
    expect(unitAt(w, undefined, m, { thick: 1, fence: 0.5 })?.unit.sort).toBe('fence')
    expect(unitAt(w, undefined, [m[0] + 5000, m[1]], { thick: 1, fence: 0.5 })).toBeNull()
    const r = rewalled(w, { [f.key]: { line: f.line, kind: 'hedge' } }, around(c))
    expect(r.fences).toHaveLength(w.fences.length - 1)
    expect(r.drawn).toEqual([expect.objectContaining({ kind: 'hedge' })])
    const o = defaultOptions(), all = { ...o, fences: { kind: 'none' as const, height: 1, round: 0 } }
    expect(fenceLook({ pts: f.line, stone: false }, o)?.kind).toBe('planks')
    expect(fenceLook({ pts: f.line, stone: false }, all)).toBeNull()
    expect(fenceLook({ ...r.drawn[0]! }, all)?.kind).toBe('hedge')
  })
  it('of the user stay out of streets and houses', () => {
    const c = planned(), at = barriersOf(c).centre, e = change(c, noEdits(), { do: 'build', sort: 'fence', line: [[at[0] - 90, at[1] - 7], [at[0] + 90, at[1] + 5]] }).edits, now = relaid(c, undefined, e.site)
    expect(allUnits(barriersOf(c), e.site!.walls).at(-1)).toMatchObject({ key: 'n1', sort: 'fence' })
    expect(unitNow(barriersOf(c), e.site!.walls, 'n1')?.kind).toBe('planks')
    expect(now.houses.filter(h => h.gone)).toHaveLength(0)
    for (const f of now.fences ?? []) for (const [i, p] of f.pts.entries()) { const a = f.pts[i - 1]; if (a) { const q: Pt = [(p[0] + a[0]) / 2, (p[1] + a[1]) / 2]; expect(now.houses.some(h => pointInRing(q, h.ring))).toBe(false); for (const s of c.roads) expect(lineDistance(q, s.pts)).toBeGreaterThan(s.width / 2 - 0.3) } }
  })
})
