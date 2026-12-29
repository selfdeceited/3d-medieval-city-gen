import { describe, expect, it } from 'vitest'
import { kindsOf, noEdits } from '../../src/core/edits.ts'
import { signedArea, type Pt } from '../../src/core/geom.ts'
import { Ground } from '../../src/core/ground.ts'
import { readModel } from '../../src/core/models.ts'
import { MeshSink, type MeshPart } from '../../src/core/mesh.ts'
import { defaultOptions, PRESETS } from '../../src/core/options.ts'
import { buildCity, patchCity } from '../../src/build/index.ts'
import { buildBuildings } from '../../src/build/buildings/index.ts'
import { build, heights, loadCity, triangles } from './helpers.ts'

const lowfair = loadCity('lowfair'), fingerprint = (parts: MeshPart[]) => parts.map(p => [p.material, p.layer, p.cell, p.positions, p.normals, p.uvs, p.colours, p.indices])

describe('buildings', () => {
  it('gives every building a closed base over its whole footprint', () => {
    const bad: string[] = []
    const options = defaultOptions(), { ground } = lowfair, kinds = kindsOf(lowfair.city, options, noEdits())
    for (const h of lowfair.city.houses) {
      const sink = new MeshSink()
      buildBuildings(lowfair.city, ground, options, sink, { kinds, only: id => id === h.id })
      const parts = sink.finish().filter(p => p.layer === 'base'), g = ground.range(h.ring)
      let up = 0, broken = false
      for (const p of parts) {
        if (!p.positions.every(Number.isFinite)) broken = true
        for (let i = 0; i < p.indices.length; i += 3) {
          const [a, b, c] = [0, 1, 2].map((k): Pt => { const v = p.indices[i + k]! * 3; return [p.positions[v]!, p.positions[v + 1]!] }) as [Pt, Pt, Pt]
          up += Math.max(0, signedArea([a, b, c]))
        }
      }
      const z = heights(parts)
      if (broken) bad.push(`${h.id}: NaN`)
      if (up < h.area * 0.99) bad.push(`${h.id}: roof covers ${up} of ${h.area}`)
      if (z.min > g.min) bad.push(`${h.id}: floats`)
      if (z.max < g.max + 4) bad.push(`${h.id}: height`)
    }
    expect(bad).toEqual([])
  })

  it('has triangles wound like their normals', () => {
    let wrong = 0, total = 0
    for (const p of build(lowfair)) for (let i = 0; i < p.indices.length; i += 3) {
      const [a, b, c] = [p.indices[i]! * 3, p.indices[i + 1]! * 3, p.indices[i + 2]! * 3], q = p.positions, n = p.normals
      const e = [0, 1, 2].map(k => q[b + k]! - q[a + k]!), f = [0, 1, 2].map(k => q[c + k]! - q[a + k]!)
      const x = [e[1]! * f[2]! - e[2]! * f[1]!, e[2]! * f[0]! - e[0]! * f[2]!, e[0]! * f[1]! - e[1]! * f[0]!], l = Math.hypot(...x)
      if (l < 1e-3) continue
      total++
      if ((x[0]! * n[a]! + x[1]! * n[a + 1]! + x[2]! * n[a + 2]!) / l / 127 < 0.8) wrong++
    }
    expect(wrong / total).toBeLessThan(1e-4)
  })

  it('is deterministic', () => { expect(fingerprint(build(lowfair))).toEqual(fingerprint(build(lowfair))) })

  it('removes only the beams when timber is off', () => {
    const on = build(lowfair), off = build(lowfair, o => { o.buildings.timber = 0 })
    expect(on.some(p => p.material === 'timber')).toBe(true)
    expect(off.some(p => p.material === 'timber')).toBe(false)
    expect(fingerprint(off)).toEqual(fingerprint(on.filter(p => p.material !== 'timber')))
  })

  it('switches windows and chimneys off', () => {
    const on = build(lowfair), noWindows = build(lowfair, o => { o.buildings.windows = false }), noChimneys = build(lowfair, o => { o.buildings.chimneys = false })
    expect(noWindows.some(p => p.material === 'glass')).toBe(false)
    expect(triangles(noChimneys)).toBeLessThan(triangles(on))
    const beams = (parts: MeshPart[]) => fingerprint(parts.filter(p => p.material === 'timber'))
    expect(beams(noWindows)).toEqual(beams(on))
    expect(beams(noChimneys)).toEqual(beams(on))
  })

  it('builds higher near the centre than in the outskirts', () => {
    const { ground } = lowfair
    const height = (id: number) => heights(build(lowfair, o => { o.trades = { workshops: 0, shops: 0, civic: 0, fronts: 'striped' } }, k => k === id).filter(p => p.layer === 'base')).max - ground.range(lowfair.city.houses[id]!.ring).max
    const mean = (ids: number[]) => ids.reduce((s, id) => s + height(id), 0) / ids.length
    const houses = lowfair.city.houses.filter(h => h.role === 'house').sort((a, b) => b.centrality - a.centrality).map(h => h.id)
    expect(mean(houses.slice(0, 60))).toBeGreaterThan(mean(houses.slice(-60)) + 2)
  })

  it('makes landmarks stand out', () => {
    const top = (id: number) => heights(build(lowfair, () => {}, k => k === id)).max
    const find = (role: string) => lowfair.city.houses.find(h => h.role === role)!
    const cathedral = find('cathedral'), all = build(lowfair, () => {}, id => lowfair.city.houses[id]!.role === 'house')
    expect(top(cathedral.id)).toBeGreaterThan(heights(all).max + 15)
    expect(top(find('church').id)).toBeGreaterThan(heights(all).max)
    expect(top(find('castle').id)).toBeGreaterThan(heights(all).max)
  })

  // Details are hidden from afar, so the base is what costs frames; see the measurements in DECISIONS.md.
  it.each(PRESETS.map(p => [p.id, p.options] as const))('stays within the triangle budget on a large city: %s', (_id, options) => {
    const { city, grid } = loadCity('ashhill'), sink = new MeshSink()
    buildBuildings(city, new Ground(city, grid, options), options, sink)
    const parts = sink.finish()
    expect(triangles(parts.filter(p => p.layer === 'base'))).toBeLessThan(600_000)
    expect(triangles(parts)).toBeLessThan(3_000_000)
  }, 20_000)
})

it('stands an own model on a plot instead of the house, and patches only its cell', () => {
  const { city, grid } = loadCity('lowfair'), o = defaultOptions(), barn = readModel({ id: 'barn-7', title: 'Амбар', sort: 'building', parts: [{ shape: 'box', size: [5, 6, 4], skin: 'brick' }, { shape: 'sack', at: [2.9, 0, 0] }, { shape: 'box', at: [0, 0, 4], size: [0.3, 0.3, 0.3], skin: 'lamp' }] })
  const id = city.houses.find(h => h.role === 'house' && h.area > 90)!.id, edits = { ...noEdits(), models: { 'barn-7': barn }, houses: { [id]: { model: 'barn-7' } } }, first = buildCity(city, grid, o, noEdits()), patch = patchCity(city, first.built, o, edits)!, whole = buildCity(city, grid, o, edits)
  expect(patch.facts.get(id)!.model).toMatchObject({ id: 'barn-7', title: 'Амбар' })
  expect(patch.facts.get(id)!.model!.scale).toBeGreaterThanOrEqual(0.6)
  expect(patch.cells).toHaveLength(1)
  const count = (parts: readonly MeshPart[]) => parts.filter(p => p.cell === patch.cells[0]).reduce((n, p) => n + p.indices.length, 0)
  expect(count(patch.houses)).toBe(count(whole.houses))
  // The same edits with a changed model are another city.
  const taller = { ...edits, models: { 'barn-7': readModel({ ...barn, parts: [{ shape: 'box', size: [5, 6, 9] }] }) } }
  expect(patchCity(city, patch.built, o, taller)!.cells).toEqual(patch.cells)
  expect(patchCity(city, patch.built, o, noEdits())!.facts.get(id)!.model).toBeUndefined()
})
