import { describe, expect, it } from 'vitest'
import { buildBridges } from '../../src/build/environment/bridges.ts'
import { bridgeKinds, roomForShops, type BridgeKind } from '../../src/core/bridges.ts'
import { Ground, prepareGround, WATER_LEVEL } from '../../src/core/ground.ts'
import { interpret } from '../../src/core/interpret.ts'
import { MeshSink } from '../../src/core/mesh.ts'
import { CHOICES, defaultOptions, PRESETS, type StyleOptions } from '../../src/core/options.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { cleanEdits, cleanOptions } from '../../src/core/project.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan } from '../../src/plan/plan.ts'

const KINDS = CHOICES.bridge.map(([k]) => k)
const city = interpret(parseCityText(writeMap(mapOf(buildPlan(readBrief({ site: 'ford', seed: 11, population: 9000, walls: 'full' })), 'x')), 'x')), ground = new Ground(city, prepareGround(city), defaultOptions()), no = city.bridges.findIndex(b => b.kind === 'road'), bridge = city.bridges[no]!

describe('kinds of bridges', () => {
  it.each(KINDS)('%s reaches from bank to bank and leaves the way over it free', kind => {
    const o = defaultOptions(), sink = new MeshSink()
    o.bridges = { main: kind, foot: kind }
    buildBridges({ ...city, bridges: [bridge] }, ground, o, sink)
    const parts = sink.finish(), [a, e] = [bridge.path[0]!, bridge.path.at(-1)!], L = Math.hypot(e[0] - a[0], e[1] - a[1]), d = [(e[0] - a[0]) / L, (e[1] - a[1]) / L]
    expect(parts.length).toBeGreaterThan(2)
    const tops = Array.from({ length: 19 }, () => -Infinity), heads = tops.map(() => Infinity), split = WATER_LEVEL + (kind === 'arched' ? 6 : 4.6)
    for (const p of parts) for (let i = 0; i < p.indices.length; i += 3) {
      const t = [0, 1, 2].map(k => { const j = p.indices[i + k]! * 3, x = p.positions[j]! - a[0], y = p.positions[j + 1]! - a[1]; return [x * d[0]! + y * d[1]!, y * d[0]! - x * d[1]!, p.positions[j + 2]!] as const })
      expect(t.flat().every(Number.isFinite)).toBe(true)
      // What lies over the middle line, a step to the side of it: boards to walk on and nothing at the height of a head.
      // Two places each, as there may be a slit between two boards.
      for (let m = 0; m < 38; m++) {
        const n = m >> 1, s = ((n + 0.5) / 19) * L + 0.07 + (m % 2) * 0.3, l = 0.31, [A, B, C] = t as unknown as [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]], D = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1])
        if (Math.abs(D) < 1e-9) continue
        const u = ((B[1] - C[1]) * (s - C[0]) + (C[0] - B[0]) * (l - C[1])) / D, v = ((C[1] - A[1]) * (s - C[0]) + (A[0] - C[0]) * (l - C[1])) / D
        if (u < 0 || v < 0 || u + v > 1) continue
        const z = u * A[2] + v * B[2] + (1 - u - v) * C[2]
        if (z < split && z > tops[n]!) tops[n] = z
        if (z >= split) heads[n] = Math.min(heads[n]!, z)
      }
    }
    tops.forEach((z, n) => { expect(z, `no deck at ${n} of 19`).toBeGreaterThan(WATER_LEVEL + 0.4) })
    tops.forEach((z, n) => { expect(heads[n]! - z, `too low at ${n} of 19`).toBeGreaterThan(1.9) })
  })

  it('follow the hand of the user, then the settings, then the town', () => {
    const o = defaultOptions(), of = (main: BridgeKind | 'mixed', own?: Record<string, BridgeKind>) => bridgeKinds(city, { ...o, bridges: { main, foot: 'wood' } }, own)[no]
    expect(of('rope')).toBe('rope')
    expect(of('rope', { [no]: 'brick' })).toBe('brick')
    expect(KINDS).toContain(of('mixed'))
    const many = { centre: city.centre, bridges: Array.from({ length: 60 }, () => ({ ...bridge, kind: 'road' as const })) }, share = (id: string) => { const p = PRESETS.find(q => q.id === id)!.options; return bridgeKinds(many, { ...p, bridges: { main: 'mixed', foot: 'wood' } }, undefined).filter(k => k === 'wood' || k === 'covered').length }
    expect(share('wooden')).toBeGreaterThan(share('stone-capital') + 15)
  })

  it('shops on a bridge are houses of the town: they follow its style and keep the carts their way', () => {
    const size = (set: (o: StyleOptions) => void, main: BridgeKind = 'shops') => { const o = defaultOptions(), sink = new MeshSink(); o.bridges = { main, foot: 'wood' }; set(o); buildBridges({ ...city, bridges: [bridge] }, ground, o, sink); return sink.finish() }
    const top = (parts: ReturnType<typeof size>) => Math.max(...parts.map(p => p.positions.reduce((m, z, i) => (i % 3 === 2 ? Math.max(m, z) : m), -Infinity))), of = (parts: ReturnType<typeof size>, material: string) => parts.filter(p => p.material === material).reduce((n, p) => n + p.indices.length, 0)
    const low = size(o => { o.buildings.maxFloors = 1; o.buildings.minFloors = 1 }), high = size(o => { o.buildings.maxFloors = 3 })
    expect(top(high)).toBeGreaterThan(top(low) + 2)
    expect(of(size(o => { o.buildings.brick = 1; o.buildings.stone = 0 }), 'brick')).toBeGreaterThan(of(size(o => { o.buildings.brick = 0 }), 'brick'))
    expect(of(size(o => { o.buildings.roofCover = 'thatch' }), 'thatch')).toBeGreaterThan(0)
    expect([...high.flatMap(p => [...p.positions])].every(Number.isFinite)).toBe(true)
  })

  it('a narrow or short bridge carries no shops', () => {
    const small = { ...bridge, width: 3 }
    expect(roomForShops(small)).toBe(false)
    expect(bridgeKinds({ ...city, bridges: [small] }, { ...defaultOptions(), bridges: { main: 'shops', foot: 'wood' } }, undefined)).toEqual(['stone'])
  })

  it('stay of stone in files from before, and a file cannot bring unknown kinds', () => {
    expect(cleanOptions({ walls: {} }).bridges).toEqual({ main: 'stone', foot: 'wood' })
    expect(cleanOptions({ bridges: { main: 'covered', foot: 'glass' } }).bridges).toEqual({ main: 'covered', foot: 'wood' })
    expect(cleanEdits({ bridges: { 0: 'rope', 1: 'glass', x: 'wood' } }).bridges).toEqual({ 0: 'rope' })
  })
})
