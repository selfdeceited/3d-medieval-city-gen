import { describe, expect, it } from 'vitest'
import { buildBuildings } from '../../src/build/buildings/index.ts'
import type { Building, City } from '../../src/core/city.ts'
import { bodyOf, bodyRadius, CROWNS, turretsOn, type Crown } from '../../src/core/crowns.ts'
import { noEdits, type HouseEdit } from '../../src/core/edits.ts'
import { signedArea, type Pt } from '../../src/core/geom.ts'
import { MeshSink, type MeshPart } from '../../src/core/mesh.ts'
import { cleanEdits } from '../../src/core/project.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { heights, loadCity } from './helpers.ts'

const town = loadCity('blackgrove'), o = defaultOptions(), quiet = structuredClone(o)
quiet.buildings.crowns = 0
const draw = (edits: Record<string, HouseEdit>, only: (id: number) => boolean, options = quiet) => { const sink = new MeshSink(), facts = buildBuildings(town.city, town.ground, options, sink, { edits: { ...noEdits(), houses: edits }, only }); return { parts: sink.finish(), facts } }
const top = (parts: readonly MeshPart[]) => heights(parts).max
/** Triangles that look away from their normal, and numbers that are none. */
const broken = (parts: readonly MeshPart[]): number => parts.reduce((bad, { positions: q, normals: n, indices }) => {
  if (!q.every(Number.isFinite)) bad++
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i]! * 3, indices[i + 1]! * 3, indices[i + 2]! * 3], e = [0, 1, 2].map(k => q[b + k]! - q[a + k]!), f = [0, 1, 2].map(k => q[c + k]! - q[a + k]!)
    const x = [e[1]! * f[2]! - e[2]! * f[1]!, e[2]! * f[0]! - e[0]! * f[2]!, e[0]! * f[1]! - e[1]! * f[0]!], l = Math.hypot(...x)
    if (l > 1e-3 && (x[0]! * n[a]! + x[1]! * n[a + 1]! + x[2]! * n[a + 2]!) / l / 127 < 0.5) bad++
  }
  return bad
}, 0)
const plain = draw({}, () => true), house = town.city.houses.filter(h => plain.facts.get(h.id)?.kind === 'house' && plain.facts.get(h.id)!.roof !== 'flat').reduce((a, b) => (b.area > a.area ? b : a)), id = house.id

describe('turrets on roofs', () => {
  it('have a roof as steep as is asked, one or all of them', () => {
    const tall = (form: Crown, turretPitch?: number, crownPitch = 1) => { const p = structuredClone(quiet); p.buildings.crownPitch = crownPitch; return top(draw({ [id]: { turret: form, ...(turretPitch ? { turretPitch } : {}) } }, i => i === id, p).parts) }
    for (const form of ['cone', 'skirt'] as const) { expect(tall(form, 1.8)).toBeGreaterThan(tall(form) + 0.5); expect(tall(form, 0.5)).toBeLessThan(tall(form)); expect(tall(form, undefined, 1.8)).toBeCloseTo(tall(form, 1.8), 4) }
  })
  it('have walls of the right shape', () => {
    for (const form of CROWNS) { const t = { at: [3, 4] as Pt, r: 2, turn: 0.4, form }; expect(signedArea(bodyOf(t))).toBeGreaterThan(0.1); for (const p of bodyOf(t)) expect(Math.hypot(p[0] - 3, p[1] - 4)).toBeCloseTo(bodyRadius(t), 6) }
  })
  it.each(CROWNS)('%s stands above the ridge with sound faces, on steep and flat roofs', form => {
    const bare = top(draw({}, i => i === id).parts)
    for (const roof of ['gable', 'flat'] as const) { const { parts, facts } = draw({ [id]: { turret: form, roof } }, i => i === id); expect(broken(parts)).toBe(0); expect(facts.get(id)).toMatchObject({ turret: form, turretSize: 1 }); if (roof === 'gable') expect(top(parts)).toBeGreaterThan(bare + 1) }
  })
  it('no two shapes are the same', () => {
    expect(new Set(CROWNS.map(form => draw({ [id]: { turret: form } }, i => i === id).parts.map(p => p.positions.join()).join())).size).toBe(CROWNS.length)
  })
  it('grow with the chosen size', () => {
    const of = (turretSize: number) => top(draw({ [id]: { turret: 'cone', turretSize } }, i => i === id).parts)
    expect(of(1.6)).toBeGreaterThan(of(0.6) + 0.5)
  })
  it('come by chance only where the settings ask for them, more often on large houses, and can be taken off', () => {
    expect([...plain.facts.values()].every(f => !f.turret || f.turret === 'none')).toBe(true)
    const many = structuredClone(o); many.buildings.crowns = 0.4
    const { facts } = draw({}, () => true, many), got = town.city.houses.filter(h => facts.get(h.id)?.turret && facts.get(h.id)!.turret !== 'none'), mean = (l: readonly Building[]) => l.reduce((s, h) => s + h.area, 0) / l.length
    expect(got.length).toBeGreaterThan(5)
    expect(new Set(got.map(h => facts.get(h.id)!.turret)).size).toBeGreaterThan(2)
    expect(mean(got)).toBeGreaterThan(mean(town.city.houses.filter(h => h.role === 'house')))
    expect(draw({ [got[0]!.id]: { turret: 'none' } }, i => i === got[0]!.id, many).facts.get(got[0]!.id)!.turret).toBe('none')
  })
  it('keep only sound choices in a file', () => {
    expect(cleanEdits({ houses: { 3: { turret: 'star', turretSize: 1.2 }, 4: { turret: 'odd', turretSize: 99 } } }).houses).toMatchObject({ 3: { turret: 'star', turretSize: 1.2 } })
    expect(cleanEdits({ houses: { 4: { turret: 'odd' } } }).houses).toEqual({})
  })
  it('go along with a moved house', () => {
    const ring: Pt[] = [[0, 0], [10, 0], [10, 6], [0, 6]], moved = ring.map(([x, y]): Pt => [100 - y, x]), base = { id: 0, edges: [], area: 60, role: 'house', district: -1, centrality: 0 } as unknown as Building
    const was = { ...base, ring, centre: [5, 3] as Pt }, city = { given: { turrets: [{ house: 0, at: [2, 3], r: 2, turn: 0, form: 'tent' as Crown }] } } as unknown as City
    const [t] = turretsOn(city, { ...base, ring: moved, centre: [97, 5], was })
    expect(t!.at[0]).toBeCloseTo(97); expect(t!.at[1]).toBeCloseTo(2); expect(t!.turn).toBeCloseTo(Math.PI / 2)
  })
})
