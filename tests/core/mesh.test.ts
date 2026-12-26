import { describe, expect, it } from 'vitest'
import { signedArea, type Ring } from '../../src/core/geom.ts'
import { CELL, circle, MeshBuffer, MeshSink, offsetRing, rectangle, rgb, type MeshArrays, type V3 } from '../../src/core/mesh.ts'

const white = [255, 255, 255] as const
const L: Ring = [[0, 0], [10, 0], [10, 4], [4, 4], [4, 9], [0, 9]]

/** Signed volume: positive and exact only for closed solids whose faces all point outwards. */
function volume({ positions: p, indices }: MeshArrays): number {
  let v = 0
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => indices[i + k]! * 3) as [number, number, number]
    v += p[a]! * (p[b + 1]! * p[c + 2]! - p[b + 2]! * p[c + 1]!) - p[a + 1]! * (p[b]! * p[c + 2]! - p[b + 2]! * p[c]!) + p[a + 2]! * (p[b]! * p[c + 1]! - p[b + 1]! * p[c]!)
  }
  return v / 6
}
/** Stored normals must agree with the winding. */
function normalsAgree({ positions: p, normals: n, indices }: MeshArrays): boolean {
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => indices[i + k]! * 3) as [number, number, number]
    const u = [0, 1, 2].map(k => p[b + k]! - p[a + k]!), v = [0, 1, 2].map(k => p[c + k]! - p[a + k]!)
    const x = u[1]! * v[2]! - u[2]! * v[1]!, y = u[2]! * v[0]! - u[0]! * v[2]!, z = u[0]! * v[1]! - u[1]! * v[0]!
    if (x * n[a]! + y * n[a + 1]! + z * n[a + 2]! <= 0) return false
  }
  return true
}
const built = (f: (b: MeshBuffer) => void) => { const b = new MeshBuffer(); f(b); return b.finish() }

describe('mesh', () => {
  it('closes a concave prism', () => {
    const m = built(b => b.prism(L, -1, 2, white, { top: true, bottom: true }))
    expect(volume(m)).toBeCloseTo(signedArea(L) * 3, 3)
    expect(normalsAgree(m)).toBe(true)
  })
  it.each<[V3, V3]>([[[0, 0, 0], [5, 0, 0]], [[1, 2, 3], [1, 2, 9]], [[0, 0, 0], [-3, 4, 2]], [[2, 2, 5], [2, 2, 1]]])('closes a beam %j -> %j', (a, b) => {
    const m = built(x => x.beam(a, b, 0.5, 0.3, white))
    expect(volume(m)).toBeCloseTo(0.15 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), 4)
    expect(normalsAgree(m)).toBe(true)
  })
  it('grows past its first allocation', () => {
    const m = built(b => { for (let i = 0; i < 500; i++) b.box([i * 2, 0], [1, 0], 1, 1, 0, 1, white, { top: true, bottom: true }) })
    expect(volume(m)).toBeCloseTo(500, 2)
  })
  it('offsets rings by edge', () => {
    expect(signedArea(offsetRing(rectangle([0, 0], [1, 0], 10, 4), () => 1))).toBeCloseTo(72, 5)
    expect(signedArea(offsetRing(rectangle([0, 0], [1, 0], 10, 4), i => (i === 0 ? 1 : 0)))).toBeCloseTo(50, 5)
    expect(signedArea(circle([3, 3], 2, 24))).toBeGreaterThan(12)
  })
  it('splits geometry by material, layer and cell', () => {
    const sink = new MeshSink()
    for (const [m, x] of [['tile', 1], ['tile', 2], ['tile', CELL + 1], ['slate', 1]] as const) sink.get(m, 'base', [x, 1]).box([x, 1], [1, 0], 1, 1, 0, 1, rgb('#ff8000'))
    sink.get('glass', 'detail', [0, 0])
    expect(sink.finish().map(p => `${p.material} ${p.cell}`).sort()).toEqual(['slate 0,0', 'tile 0,0', 'tile 1,0'])
  })
})
