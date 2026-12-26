import { describe, expect, it } from 'vitest'
import { signedArea, type Pt } from '../../src/core/geom.ts'
import { MeshSink, type MeshPart } from '../../src/core/mesh.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { KINDS, type Kind } from '../../src/core/trades.ts'
import { buildBuildings } from '../../src/build/buildings/index.ts'
import { heights, loadCity, triangles } from './helpers.ts'

const lowfair = loadCity('lowfair'), kinds = Object.keys(KINDS) as Kind[], trades = kinds.filter(k => !['home', 'landmark'].includes(KINDS[k].group))

function one(id: number, kind: Kind, edit = (_: ReturnType<typeof defaultOptions>) => {}): MeshPart[] {
  const sink = new MeshSink(), options = defaultOptions(), all = lowfair.city.houses.map(() => 'house' as Kind)
  edit(options)
  all[id] = kind
  buildBuildings(lowfair.city, lowfair.ground, options, sink, { kinds: all, only: k => k === id })
  return sink.finish()
}
const sample = lowfair.city.houses.filter((_, i) => i % 6 === 0)

describe('trade models', () => {
  it.each(kinds)('%s stands on any plot', kind => {
    const bad: string[] = []
    let wrong = 0, total = 0
    for (const h of sample) {
      const parts = one(h.id, kind), g = lowfair.ground.range(h.ring), z = heights(parts)
      let up = 0
      for (const p of parts) {
        if (!p.positions.every(Number.isFinite)) bad.push(`${h.id}: NaN`)
        const q = p.positions, n = p.normals
        for (let i = 0; i < p.indices.length; i += 3) {
          const [a, b, c] = [p.indices[i]! * 3, p.indices[i + 1]! * 3, p.indices[i + 2]! * 3]
          if (p.layer === 'base') up += Math.max(0, signedArea([a, b, c].map((v): Pt => [q[v]!, q[v + 1]!])))
          const e = [0, 1, 2].map(k => q[b + k]! - q[a + k]!), f = [0, 1, 2].map(k => q[c + k]! - q[a + k]!)
          const x = [e[1]! * f[2]! - e[2]! * f[1]!, e[2]! * f[0]! - e[0]! * f[2]!, e[0]! * f[1]! - e[1]! * f[0]!], l = Math.hypot(...x)
          if (l < 1e-3) continue
          total++
          if ((x[0]! * n[a]! + x[1]! * n[a + 1]! + x[2]! * n[a + 2]!) / l / 127 < 0.8) wrong++
        }
      }
      if (up < h.area * 0.99) bad.push(`${h.id}: open roof`)
      if (z.min > g.min) bad.push(`${h.id}: floats`)
      if (z.max < g.max + 3.5) bad.push(`${h.id}: too low`)
      if (z.max > g.max + 90) bad.push(`${h.id}: too high`)
    }
    expect(bad).toEqual([])
    expect(wrong / total).toBeLessThan(1e-3)
  })

  it('gives every trade a look of its own', () => {
    const h = lowfair.city.houses.filter(h => h.role === 'house' && h.edges.some(e => e.clearance > 6)).sort((a, b) => b.area - a.area)[3]!
    const print = (k: Kind) => one(h.id, k).map(p => `${p.material}${p.layer}${p.indices.length}`).join()
    expect(new Set(['house' as Kind, ...trades].map(print)).size).toBe(trades.length + 1)
  })

  it('follows the switches for windows, chimneys and beams', () => {
    for (const kind of trades) for (const h of sample.slice(0, 12)) {
      const parts = one(h.id, kind, o => { o.buildings.windows = false; o.buildings.timber = 0 })
      expect(parts.some(p => p.material === 'glass' || p.material === 'timber')).toBe(false)
    }
    const h = sample[3]!
    expect(triangles(one(h.id, 'bakery', o => { o.buildings.chimneys = false }))).toBeLessThan(triangles(one(h.id, 'bakery')))
  })
})
