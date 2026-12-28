import { expect, it } from 'vitest'
import { EDGE, RINGS, reachOf } from '../../src/app/grass.ts'

it('lays rings of grass that follow each other without a gap', () => {
  for (const [i, ring] of RINGS.entries()) {
    // A tuft keeps its place in the grid while the grid moves, so both sides must be even.
    expect(ring.side % 2).toBe(0)
    const next = RINGS[i + 1]
    if (!next) continue
    expect(reachOf(next)).toBeGreaterThan(reachOf(ring) * 1.8)
    // Where one begins to end, the next already grows, and it is still there from a greater height.
    expect(reachOf(next) * EDGE).toBeGreaterThan(reachOf(ring))
    expect(next.sight).toBeGreaterThan(ring.sight)
  }
  expect(reachOf(RINGS.at(-1)!)).toBeGreaterThan(150)
  expect(RINGS.reduce((n, r) => n + r.side ** 2, 0)).toBeLessThan(100_000)
})
