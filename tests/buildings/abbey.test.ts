import { describe, expect, it } from 'vitest'
import { abbeyOf, type Box } from '../../src/core/abbey.ts'
import { pointInRing, type Pt, type Ring } from '../../src/core/geom.ts'

const lot = (deep: number, wide: number): Ring => [[-deep / 2, -wide / 2], [deep / 2, -wide / 2], [deep / 2, wide / 2], [-deep / 2, wide / 2]]
const clash = (a: Box, b: Box) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > 0.6 && Math.min(a[3], b[3]) - Math.max(a[2], b[2]) > 0.6

describe('the ground of a monastery', () => {
  for (const [deep, wide] of [[46, 46], [46, 90], [68, 58], [96, 86], [120, 46], [140, 140]] as const) it(`holds everything within ${deep} × ${wide} m`, () => {
    for (let seed = 0; seed < 12; seed++) {
      const a = abbeyOf(lot(deep, wide), seed), blocks = { church: a.church, cloister: a.cloister, gate: a.gate, barn: a.barn, ...(a.infirmary ? { infirmary: a.infirmary } : {}), ...Object.fromEntries(a.beds.map((b, i) => [`bed ${i}`, b])) }, wrong: string[] = []
      for (const [n, b] of [...Object.entries(blocks), ...a.ranges.map((r, i) => [`range ${i}`, r] as const)]) if (b[0] < -deep / 2 - 0.1 || b[1] > deep / 2 + 0.1 || b[2] < -wide / 2 - 0.1 || b[3] > wide / 2 + 0.1 || b[1] - b[0] < 0.5 || b[3] - b[2] < 0.5) wrong.push(`${n} leaves the lot ${b.map(x => x.toFixed(1))}`)
      const list = Object.entries(blocks)
      for (const [i, r] of a.ranges.entries()) for (const [n, b] of list) if (n !== 'cloister' && clash(r, b)) wrong.push(`${n} on range ${i}`)
      list.forEach(([n, b], i) => list.slice(i + 1).forEach(([m, c]) => { if (clash(b, c)) wrong.push(`${n} on ${m}`) }))
      for (const [u, v] of [...a.trees, ...a.graves]) for (const [n, b] of [...list, ...a.ranges.map((r, i) => [`range ${i}`, r] as const)]) if (u > b[0] + 0.2 && u < b[1] - 0.2 && v > b[2] + 0.2 && v < b[3] - 0.2) wrong.push(`a tree or a grave on ${n}`)
      expect(wrong, `seed ${seed}`).toEqual([])
    }
  })
  it('opens to the front through its gate', () => {
    const ring = lot(68, 58), a = abbeyOf(ring, 3), [, u1, v0, v1] = a.gate, door: Pt = a.lot.p(u1, (v0 + v1) / 2)
    expect(u1).toBeCloseTo(34, 0)
    expect(pointInRing([door[0] - 1, door[1]], ring)).toBe(true)
    for (const [p, q] of a.walls) if (p[0] > 33 && q[0] > 33) expect(Math.min(Math.max(p[1], q[1]), v1) - Math.max(Math.min(p[1], q[1]), v0)).toBeLessThan(0.7)
  })
})
