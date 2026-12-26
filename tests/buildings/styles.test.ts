import { describe, expect, it } from 'vitest'
import { buildCity } from '../../src/build/index.ts'
import { buildBuildings } from '../../src/build/buildings/index.ts'
import { crestLine } from '../../src/build/buildings/details.ts'
import { bend, makeRoof, problem, roofHeight } from '../../src/build/buildings/roof.ts'
import { profileAt } from '../../src/build/buildings/roofMesh.ts'
import type { Flavour } from '../../src/core/fantasy.ts'
import { noEdits, type Edits } from '../../src/core/edits.ts'
import { MeshSink, type MeshPart } from '../../src/core/mesh.ts'
import { defaultOptions, PRESETS, type StyleOptions } from '../../src/core/options.ts'
import { cleanEdits, cleanOptions } from '../../src/core/project.ts'
import { build, heights, loadCity, triangles } from './helpers.ts'

const town = loadCity('blackgrove'), large = loadCity('lowfair'), FLAVOURS: Flavour[] = ['elven', 'dwarven', 'arcane']
const print = (parts: MeshPart[]) => parts.map(p => [p.material, p.layer, p.cell, p.positions, p.colours, p.indices])
const preset = (id: string): StyleOptions => structuredClone(PRESETS.find(p => p.id === id)!.options)
const using = (o: StyleOptions) => (into: StyleOptions) => { Object.assign(into, o) }

/** Not finite numbers and triangles that look away from their normal. */
function broken(parts: readonly MeshPart[]): number {
  let bad = 0
  for (const { positions: q, normals: n, uvs, indices } of parts) {
    if (!q.every(Number.isFinite) || !uvs.every(Number.isFinite)) bad++
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [indices[i]! * 3, indices[i + 1]! * 3, indices[i + 2]! * 3], e = [0, 1, 2].map(k => q[b + k]! - q[a + k]!), f = [0, 1, 2].map(k => q[c + k]! - q[a + k]!)
      const x = [e[1]! * f[2]! - e[2]! * f[1]!, e[2]! * f[0]! - e[0]! * f[2]!, e[0]! * f[1]! - e[1]! * f[0]!], l = Math.hypot(...x)
      if (l > 1e-3 && (x[0]! * n[a]! + x[1]! * n[a + 1]! + x[2]! * n[a + 2]!) / l / 127 < 0.5) bad++
    }
  }
  return bad
}

describe('city styles', () => {
  it.each(PRESETS.map(p => p.id))('%s has sound models everywhere', id => {
    const m = buildCity(town.city, town.grid, preset(id), noEdits()), parts = [...m.houses, ...m.parts], total = triangles(parts)
    expect(broken(parts) / total).toBeLessThan(1e-4)
  })

  it('builds of brick, and temples of what was asked', () => {
    const brick = build(large, o => { o.buildings.brick = 1; o.buildings.stone = 0 })
    expect(brick.some(p => p.material === 'brick')).toBe(true)
    expect(build(large).some(p => p.material === 'brick')).toBe(false)
    const temple = large.city.houses.find(h => h.role === 'church' || h.role === 'cathedral')!, one = (kind: StyleOptions['landmarks']['temple']) => build(large, o => { o.landmarks.temple = kind }, id => id === temple.id)
    const [gothic, domed, minarets] = [one('gothic'), one('domed'), one('minarets')]
    expect(print(domed)).not.toEqual(print(minarets))
    for (const parts of [gothic, domed, minarets]) expect(heights(parts).max).toBeGreaterThan(large.ground.range(temple.ring).max + 12)
  })

  it('changes only the tree species with the flora', () => {
    const trees = (flora: StyleOptions['environment']['flora']) => { const o = defaultOptions(); o.environment.flora = flora; return buildCity(town.city, town.grid, o, noEdits()).trees }, count = (t: ReturnType<typeof trees>, kind?: string) => t.reduce((s, b) => s + (!kind || b.kind === kind ? b.data.length / 6 : 0), 0)
    const mixed = trees('mixed'), palms = trees('palms')
    expect(count(palms)).toBe(count(mixed))
    expect(count(palms, 'palm')).toBeGreaterThan(count(palms, 'broadleaf'))
    expect(count(mixed, 'palm')).toBe(0)
  })

  it('bends a roof without opening it', () => {
    const ring = [[0, 0], [14, 1], [13, 8], [7, 8.5], [6, 13], [-1, 12]] as const
    for (const type of ['gable', 'hip'] as const) {
      const flat = makeRoof(ring, { type, slope: 1.1, maxRise: 9 }), bent = bend(flat, 1)
      expect(bent).not.toBe(flat)
      expect(problem(ring, bent.faces, flat.rise + 0.01)).toBeNull()
      for (const p of [[3, 4], [10, 5], [2, 10]] as const) expect(roofHeight(bent, p)!.z).toBeLessThanOrEqual(roofHeight(flat, p)!.z + 0.01)
    }
  })

  it('keeps gable crests above the roof', () => {
    const line: [number, number][] = [[0, 0], [4, 5.5], [9, 0]]
    for (const style of ['stepped', 'bell'] as const) {
      const crest = crestLine(line, 9, style)
      for (const [x, z] of crest.slice(1, -1)) expect(z).toBeGreaterThan(profileAt(line, x))
      for (let i = 1; i < crest.length; i++) expect(crest[i]![0]).toBeGreaterThanOrEqual(crest[i - 1]![0] - 1e-9)
    }
  })
})

describe('fantasy', () => {
  const at = (kind: Flavour, degree: number, id = 'half-timbered') => { const o = preset(id); o.fantasy = { kind, degree }; return o }

  it('is absent at degree 0 whatever the character', () => {
    const plain = buildCity(town.city, town.grid, at('elven', 0), noEdits())
    for (const kind of FLAVOURS) { const m = buildCity(town.city, town.grid, at(kind, 0), noEdits()); expect(print([...m.houses, ...m.parts])).toEqual(print([...plain.houses, ...plain.parts])); expect(m.trees).toEqual(plain.trees) }
  })

  it.each(FLAVOURS)('%s grows with the degree and stays sound', kind => {
    let last = -1
    for (const degree of [0, 0.3, 0.6, 1]) {
      const m = buildCity(town.city, town.grid, at(kind, degree), noEdits()), parts = [...m.houses, ...m.parts], marks = triangles(parts.filter(p => p.material === 'glow' || p.material === 'metal'))
      expect(broken(parts) / triangles(parts)).toBeLessThan(1e-4)
      // Runes, crystals, spikes and gold: more with every step.
      expect(marks, String(degree)).toBeGreaterThan(last)
      last = marks
    }
  })

  it('lets a district and a house have a degree of their own', () => {
    const { city, ground } = town, o = at('arcane', 0), house = city.houses.find(h => h.role === 'house' && h.district >= 0)!, mine = (e: Partial<Edits>, id: number) => { const s = new MeshSink(); buildBuildings(city, ground, o, s, { edits: { ...noEdits(), ...e }, only: k => k === id }); return print(s.finish()) }
    const other = city.houses.find(h => h.role === 'house' && h.district !== house.district)!, district = { districts: { [house.district]: { fantasy: 1 } } }
    expect(mine(district, house.id)).not.toEqual(mine({}, house.id))
    expect(mine(district, other.id)).toEqual(mine({}, other.id))
    expect(mine({ ...district, houses: { [house.id]: { fantasy: 0 } } }, house.id)).toEqual(mine({}, house.id))
  })

  it('reads old projects and drops wrong values', () => {
    const { fantasy: _f, ...old } = preset('northern'), { brick: _b, openings: _o, ...buildings } = old.buildings
    expect(cleanOptions({ ...old, buildings })).toEqual(preset('northern'))
    const odd = cleanOptions({ ...old, fantasy: { kind: 'orcish', degree: 7 }, landmarks: { ...old.landmarks, temple: 'x' } })
    expect(odd.fantasy).toEqual({ kind: 'elven', degree: 1 })
    expect(odd.landmarks.temple).toBe('gothic')
    expect(cleanEdits({ houses: { 3: { fantasy: 0.4, openings: 'round', gables: 'odd' } } }).houses).toEqual({ 3: { fantasy: 0.4, openings: 'round' } })
  })

  it('stays within the triangle budget on a large city', () => {
    const big = loadCity('ashhill')
    for (const kind of FLAVOURS) {
      const parts = build(big, using(at(kind, 1, 'gothic')))
      expect(triangles(parts.filter(p => p.layer === 'base'))).toBeLessThan(800_000)
      expect(triangles(parts)).toBeLessThan(3_400_000)
    }
  }, 30_000)
})
