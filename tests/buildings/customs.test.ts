import { describe, expect, it } from 'vitest'
import { buildBuildings } from '../../src/build/buildings/index.ts'
import { courtIn, outerFlight } from '../../src/build/buildings/customs.ts'
import { mainAxis } from '../../src/build/buildings/plan.ts'
import { towerPlans } from '../../src/build/environment/walls.ts'
import { noEdits } from '../../src/core/edits.ts'
import { dot, signedArea, type Pt, type Ring } from '../../src/core/geom.ts'
import { MeshSink } from '../../src/core/mesh.ts'
import { defaultOptions, PRESETS, type StyleOptions } from '../../src/core/options.ts'
import { cleanOptions } from '../../src/core/project.ts'
import { build, loadCity, triangles } from './helpers.ts'

const large = loadCity('lowfair'), preset = (id: string): StyleOptions => structuredClone(PRESETS.find(p => p.id === id)!.options)
const count = (id: string) => {
  const n: Record<string, number> = {}
  for (const f of buildBuildings(large.city, large.ground, preset(id), new MeshSink(), { edits: noEdits() }).values()) for (const c of f.customs ?? []) n[c] = (n[c] ?? 0) + 1
  return n
}
const box = (w: number, d: number): Ring => [[0, 0], [w, 0], [w, d], [0, d]]

describe('roofs and the street', () => {
  it('turns the ridge as asked where the outline allows it', () => {
    const along = (r: Ring, wish: Pt) => Math.abs(dot(mainAxis(r, undefined, wish), wish))
    expect(along(box(10, 8), [0, 1])).toBeCloseTo(1)
    expect(along(box(10, 8), [1, 0])).toBeCloseTo(1)
    // A long house does not get a ridge across it.
    expect(along(box(20, 6), [0, 1])).toBeCloseTo(0)
  })
  it('leaves the roofs of an old file as they were', () => {
    const o = JSON.parse(JSON.stringify(defaultOptions())) as { buildings: Record<string, unknown>; walls: Record<string, unknown> }
    for (const k of ['ridges', 'lowWindows', 'courts', 'vaults', 'stairs', 'towers', 'undercroft', 'galleries', 'bays']) delete o.buildings[k]
    delete o.walls.towerPlan
    const c = cleanOptions(o)
    expect(c.buildings.ridges).toBe('free')
    expect([c.buildings.lowWindows, c.buildings.courts, c.buildings.undercroft, c.walls.towerPlan]).toEqual([1, 0, 0, 'round'])
    expect(cleanOptions(JSON.parse(JSON.stringify(defaultOptions()))).buildings.ridges).toBe('gables')
  })
})

describe('customs of a land', () => {
  it.each([['desert', 'court', 100], ['islands', 'vaults', 50], ['islands', 'stairs', 15], ['southern', 'tower', 4], ['wooden', 'cellar', 80], ['fjord', 'galleries', 60], ['balkan', 'bays', 120], ['tuscan', 'tower', 20]] as const)('%s has its %s', (id, custom, least) => {
    expect(count(id)[custom]).toBeGreaterThanOrEqual(least)
  })
  it('gives none to the half-timbered town', () => { expect(count('half-timbered')).toEqual({}) })
  it('leaves rooms around a yard', () => {
    const yard = courtIn(box(14, 11))!
    expect(Math.abs(signedArea(yard))).toBeGreaterThan(8)
    for (const [x, y] of yard) { expect(Math.min(x, 14 - x)).toBeGreaterThan(2.1); expect(Math.min(y, 11 - y)).toBeGreaterThan(2.1) }
    expect(courtIn(box(6, 6))).toBeNull()
  })
  it('puts no steps before the door or into a narrow lane', () => {
    const wide = [5, 1, 1, 1].map(clearance => ({ clearance })), flat = { height: () => 0 } as never, ring = box(12, 9)
    expect(outerFlight(ring, wide, -1, [], 3.2, flat)?.edge).toBe(0)
    expect(outerFlight(ring, wide, 0, [], 3.2, flat)).toBeNull()
    expect(outerFlight(ring, wide.map(() => ({ clearance: 2 })), -1, [], 3.2, flat)).toBeNull()
  })
  it('shuts the ground floor to the street', () => {
    const at = (v: number) => triangles(build(large, o => { o.buildings.lowWindows = v }))
    expect(at(0)).toBeLessThan(at(1) * 0.97)
  })
})

describe('towers of the wall', () => {
  const plans = (id: string) => towerPlans(large.city, large.ground, preset(id)).map(p => p.spec)
  it('follow the style', () => {
    expect(new Set(plans('half-timbered').map(t => t.sides))).toEqual(new Set([16]))
    expect(new Set(plans('islands').map(t => t.sides))).toEqual(new Set([4]))
    expect(plans('desert').every(t => t.tapered)).toBe(true)
  })
})

describe('temples and gables of the new styles', () => {
  const facts = (id: string) => [...buildBuildings(large.city, large.ground, preset(id), new MeshSink(), { edits: noEdits() }).values()]
  it.each([['balkan', 'ottoman'], ['tuscan', 'basilica'], ['southern', 'basilica'], ['china', 'pagoda'], ['mesoamerican', 'pyramid']] as const)('%s builds %s', (id, style) => {
    const all = facts(id).filter(f => f.temple)
    expect(all.length).toBeGreaterThan(0)
    expect(new Set(all.map(f => f.style))).toEqual(new Set([style]))
  })
  it.each(['twin', 'west', 'crossing', 'hall'] as const)('builds a basilica and a mosque of the form %s', plan => {
    for (const temple of ['basilica', 'ottoman'] as const) {
      const o = preset('tuscan'); o.landmarks.temple = temple; o.landmarks.cathedral = plan
      const sink = new MeshSink(); buildBuildings(large.city, large.ground, o, sink, { edits: noEdits() })
      for (const p of sink.finish()) expect(p.positions.every(Number.isFinite)).toBe(true)
    }
  })
  it.each(['twin', 'west', 'crossing', 'hall'] as const)('gives every mosque of the form %s a minaret, on narrow plots too', plan => {
    const o = preset('balkan'); o.landmarks.cathedral = plan
    const sink = new MeshSink(), all = [...buildBuildings(large.city, large.ground, o, sink, { edits: noEdits() })].filter(([, f]) => f.temple && f.style === 'ottoman'), parts = sink.finish()
    expect(all.length).toBeGreaterThan(0)
    for (const [id] of all) {
      const ring = large.city.houses[id]!.ring, x = ring.map(p => p[0]), y = ring.map(p => p[1]), [x0, x1, y0, y1] = [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)]
      let low = Infinity, top = -Infinity
      for (const { positions: q } of parts) for (let i = 0; i < q.length; i += 3) if (q[i]! > x0 && q[i]! < x1 && q[i + 1]! > y0 && q[i + 1]! < y1) { low = Math.min(low, q[i + 2]!); top = Math.max(top, q[i + 2]!) }
      expect(top - low, `house ${id}`).toBeGreaterThan(18)
    }
  })
  it('puts fire walls between Chinese houses only', () => {
    expect(facts('china').filter(f => f.gables === 'horsehead').length).toBeGreaterThan(100)
    expect(facts('east').some(f => f.gables === 'horsehead')).toBe(false)
  })
})
