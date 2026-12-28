import { describe, expect, it } from 'vitest'
import { inWater, pointInRing, signedArea, type Pt } from '../../src/core/geom.ts'
import { interpret } from '../../src/core/interpret.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { mapOfKings } from '../../src/kings/map.ts'
import { isKings, readKings, RISE } from '../../src/kings/read.ts'
import { areaOf, common } from '../../src/plan/poly.ts'
import { drawing, item, path, plot, steam, town } from './drawing.ts'

const open = (text: string) => interpret(parseCityText(writeMap(mapOfKings(text, 'Drawn')), 'Drawn'))
const at = (text: string, p: Pt): number => { const l = mapOfKings(text, 'x').given.land!; return l.heights[Math.round((p[1] - l.y0) / l.cell) * l.nx + Math.round((p[0] - l.x0) / l.cell)]! }

describe('reading maps of Canvas of Kings', () => {
  it('knows them from others', () => {
    expect(isKings(town())).toBe(true)
    expect(isKings('{"type":"FeatureCollection"}')).toBe(false)
  })
  it('refuses damaged, foreign and empty ones', () => {
    expect(() => readKings('{"info":{"application_name":"Canvas of Kings"')).toThrow('damaged')
    expect(() => readKings('{"info":{"application_name":"Another"}}')).toThrow('not a Canvas of Kings')
    expect(() => mapOfKings(drawing([item('tree_a', 0, 0)]), 'x')).toThrow('no houses')
  })
  it('passes over nonsense inside', () => {
    const odd = [null, 7, { filename: 5 }, { filename: 'wo_hut_tiles_a.tscn', position_x: 1e9, position_z: 0 }, { filename: 'wo_hut_tiles_a.tscn', position_x: 'a', position_z: 0 }] as unknown as Record<string, unknown>[]
    expect(readKings(drawing([...odd, item('hut_tiles_a', 0, 0)], [{ filename: 'pa_road.tscn', main_points: [{ x: 1 }, null] }])).items).toHaveLength(1)
  })
  it('takes the houses of quarters, however deep they lie', () => {
    expect(readKings(town()).items.filter(o => o.of === 'craftmen')).toHaveLength(2)
  })
  it('keeps a bend as many short parts', () => {
    const [p] = readKings(drawing([], [path('pa_road', [[0, 0], [10, 0]], { in_out_handles: [{ point_idx: 0, out_x: 3, out_z: -3 }, { point_idx: 1, in_x: -3, in_z: -3 }] })])).paths
    expect(p!.line.length).toBeGreaterThan(5)
    expect(Math.max(...p!.line.map(q => q[1]))).toBeGreaterThan(8)
  })
})

describe('a drawn map as a city', () => {
  const city = open(town())
  it('has every house, apart from one another', () => {
    expect(city.houses.length).toBeGreaterThanOrEqual(20)
    const rings = city.houses.map(h => h.ring)
    rings.forEach((a, i) => rings.slice(i + 1).forEach(b => expect(areaOf(common([a], [b]))).toBeLessThan(1)))
    expect(city.given!.makes).toHaveLength(rings.length)
  })
  it('follows a bent roof', () => {
    expect(city.houses.some(h => h.ring.length >= 6 && signedArea(h.ring) > 500)).toBe(true)
  })
  it('puts the land under a terrace up with its cliff', () => {
    const low = at(town(), [-75, 45])
    expect(at(town(), [40, 80]) - low).toBeCloseTo(3 * RISE, 1)
    expect(at(town(), [40, 126]) - low).toBeCloseTo(0, 1)
  })
  it('lets stairs climb the cliff', () => {
    const steps = city.given!.lanes.find(l => Math.abs(l.pts[0]![0]) < 0.5)!, ends = [steps.pts[0]!, steps.pts.at(-1)!].map(p => at(town(), p))
    expect(Math.abs(ends[0]! - ends[1]!)).toBeGreaterThan(3)
  })
  it('opens a gate where the road crosses the wall', () => {
    const [wall] = city.given!.circuits.filter(c => c.gates.length)
    expect(wall!.gates[0]!.pos[0]).toBeCloseTo(140, 0)
    expect(wall!.towers).toHaveLength(2)
  })
  it('leaves an island dry and the sea wet', () => {
    expect(inWater([0, -200], city.water)).toBe(false)
    expect(inWater([60, -200], city.water)).toBe(true)
  })
  it('does not lead a bay through the land behind it', () => {
    const bay = open(drawing([item('hut_tiles_ab', -20, 0), item('hut_tiles_ab', 20, 60), item('hut_tiles_ab', 20, -60)], [plot('papw_ocean', 0, -90, 12, 0)]))
    expect(inWater([30, -100], bay.water)).toBe(true)
    expect(inWater([30, 100], bay.water)).toBe(false)
  })
  it('makes one bent house of two alike roofs', () => {
    const c = open(drawing([item('hut_tiles_b', 0, 0), item('hut_tiles_b', 0.7, 0.9, { rotation_y: 90 }), item('hut_tiles_b', 30, 0)]))
    expect(c.houses).toHaveLength(2)
    expect(Math.max(...c.houses.map(h => h.ring.length))).toBeGreaterThan(5)
  })
  it('knows buildings of the workshop by their titles', () => {
    const { makes } = mapOfKings(drawing([steam('Lighthouse 2', 0, 0), steam('Ruined House', 10, 0), steam('Something odd', 20, 0), item('hut_cottage_a', 30, 0)]), 'x').given
    expect([...makes!].sort()).toEqual(['beacon', 'ruin', 'straw'])
  })
  it('names the quarters', () => {
    expect(city.districts.map(d => d.name)).toContain('Craftsmen’s quarter')
    const q = mapOfKings(town(), 'x'), i = q.districts.findIndex(d => pointInRing([-150, 100], d.ring))
    expect(q.given.homes).toContain(i)
  })
})
