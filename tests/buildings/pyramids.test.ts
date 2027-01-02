import { describe, expect, it } from 'vitest'
import { barriersOf } from '../../src/build/barriers.ts'
import { buildBuildings } from '../../src/build/buildings/index.ts'
import { roomIn } from '../../src/build/buildings/pyramids.ts'
import { LOCAL } from '../../src/build/things/local.ts'
import { kindsOf, noEdits } from '../../src/core/edits.ts'
import { pointInRing, type Pt, type Ring } from '../../src/core/geom.ts'
import { Ground, prepareGround } from '../../src/core/ground.ts'
import { Lot } from '../../src/core/halls.ts'
import { interpret } from '../../src/core/interpret.ts'
import { MeshSink } from '../../src/core/mesh.ts'
import { defaultOptions, PRESETS, type StyleOptions } from '../../src/core/options.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { cleanOptions } from '../../src/core/project.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { applyEdit } from '../../src/plan/edit.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan } from '../../src/plan/plan.ts'
import { inShape } from '../../src/plan/poly.ts'
import { loadCity, triangles } from './helpers.ts'

const large = loadCity('lowfair'), style = (): StyleOptions => structuredClone(PRESETS.find(p => p.id === 'mesoamerican')!.options)
const drawn = (o: StyleOptions) => {
  const sink = new MeshSink(), facts = buildBuildings(large.city, large.ground, o, sink, { edits: noEdits() })
  return { facts: [...facts.values()], parts: sink.finish() }
}

describe('a Mesoamerican city', () => {
  it.each(['twin', 'west', 'crossing', 'hall'] as const)('builds its temples in the form %s', plan => {
    const o = style(); o.landmarks.cathedral = plan
    const { facts, parts } = drawn(o)
    expect(parts.every(p => p.positions.every(Number.isFinite) && p.normals.every(Number.isFinite))).toBe(true)
    expect(new Set(facts.filter(f => f.temple).map(f => f.style))).toEqual(new Set(['pyramid']))
    expect(facts.filter(f => f.kind === 'cathedral').map(f => f.temple)).toEqual([plan])
  })
  it.each(['court', 'shell', 'keep', 'donjon'] as const)('builds its castle in the form %s', plan => {
    const o = style(); o.landmarks.castle = plan
    const { facts, parts } = drawn(o)
    expect(parts.every(p => p.positions.every(Number.isFinite))).toBe(true)
    expect(facts.filter(f => f.castle).map(f => f.castle)).toEqual(facts.filter(f => f.castle).map(() => plan))
  })
  it('has a court for the ball game in place of an arena, and one can walk along its lane', () => {
    const plan = applyEdit(buildPlan(readBrief({ site: 'plain', relief: 'flat', seed: 3, population: 4000, walls: 'full', harbour: false })), { do: 'add', kind: 'hall', at: [620, -60], hall: { form: 'arena' } })
    const city = interpret(parseCityText(writeMap(mapOf(plan, 'x')), 'x')), options = style(), edits = noEdits(), ground = new Ground(city, prepareGround(city), options), l = new Lot(city.given!.built![0]!.ring)
    const { solids } = barriersOf(city, { ground, options, edits, kinds: kindsOf(city, options, edits) }, [[l.at[0] - 80, l.at[1] - 80], [l.at[0] + 80, l.at[1] - 80], [l.at[0] + 80, l.at[1] + 80], [l.at[0] - 80, l.at[1] + 80]])
    const wide = l.W > l.D, at = (along: number, across: number): Pt => (wide ? l.p(across, along) : l.p(along, across)), long = Math.max(l.D, l.W)
    for (let u = -long * 0.9; u <= long * 0.9; u += 2) for (const v of [-3, 0, 3]) expect(inShape(at(u, v), solids), `${u} ${v}`).toBe(false)
    for (const u of [-20, 0, 20]) for (const v of [-20, 20]) expect(inShape(at(u, v), solids), `${u} ${v}`).toBe(true)
  })
  it('brings nothing with wheels, iron or horses', () => {
    for (const kind of ['cart', 'wagon', 'wheels', 'plough', 'anvil', 'horse', 'ox', 'ship', 'cog', 'stall', 'lamp'] as const) expect(LOCAL.maya[kind]!.reduce((n, [, share]) => n + share, 0), kind).toBeCloseTo(1)
  })
})

describe('bands and roofs', () => {
  it('leaves files from before without bands and with dormers', () => {
    const old = structuredClone(defaultOptions()) as unknown as { buildings: Record<string, unknown> }
    delete old.buildings.bands; delete old.buildings.bandColours; delete old.buildings.rooftops
    const o = cleanOptions(old)
    expect([o.buildings.bands, o.buildings.rooftops]).toEqual([0, true])
  })
  it('paints bands on more houses as the share grows, and takes dormers and turrets away', () => {
    const size = (set: (o: StyleOptions) => void) => { const o = defaultOptions(); o.buildings.timber = 0; set(o); return triangles(drawn(o).parts) }
    const plain = size(() => {}), some = size(o => { o.buildings.bands = 0.5 }), all = size(o => { o.buildings.bands = 1 })
    expect(some).toBeGreaterThan(plain); expect(all).toBeGreaterThan(some)
    expect(size(o => { o.buildings.rooftops = false })).toBeLessThan(plain)
  })
})

describe('room for a pyramid', () => {
  it('is a rectangle inside the outline, on slanted lots too', () => {
    const lots: Ring[] = [[[0, 0], [30, 0], [30, 20], [0, 20]], [[0, 0], [40, 6], [34, 30], [4, 22]], [[0, 0], [30, 0], [30, 10], [12, 10], [12, 30], [0, 30]]]
    for (const ring of lots) for (const t of [0, 0.5, 1.2]) {
      const at: Pt = [7, 6], dir: Pt = [Math.cos(t), Math.sin(t)], [a, b, c, d] = roomIn(ring, at, dir, 34)
      for (const [u, v] of [[a, c], [a, -d], [-b, c], [-b, -d]] as const) expect(pointInRing([at[0] + dir[0] * u - dir[1] * v, at[1] + dir[1] * u + dir[0] * v], ring)).toBe(true)
    }
  })
})
