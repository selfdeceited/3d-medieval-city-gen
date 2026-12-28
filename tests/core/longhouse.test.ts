import { describe, expect, it } from 'vitest'
import { signedArea, type Pt } from '../../src/core/geom.ts'
import { housesAlong } from '../../src/core/longhouse.ts'
import { furtherDoors } from '../../src/build/buildings/house.ts'
import { areaOf, join } from '../../src/plan/poly.ts'

const once = (rings: readonly (readonly Pt[])[]) => { const sum = rings.reduce((s, r) => s + signedArea(r), 0); expect(rings.every(r => signedArea(r) > 0)).toBe(true); expect(areaOf(join([], ...rings.map(r => [r])))).toBeCloseTo(sum, -1); return sum }

describe('houses along a roof line', () => {
  it('a straight line is one long house', () => { const h = housesAlong([[0, 0], [30, 0]], 8); expect(h).toHaveLength(1); expect(h[0]).toHaveLength(4); expect(once(h)).toBeCloseTo(240) })
  it('a bent one is a corner house with a whole corner', () => { const h = housesAlong([[0, 0], [30, 0], [30, 20]], 8); expect(h).toHaveLength(1); expect(h[0]).toHaveLength(6); expect(once(h)).toBeCloseTo(30 * 8 + 20 * 8) })
  it('a closed one leaves its yard free', () => { const h = housesAlong([[0, 0], [30, 0], [30, 30], [0, 30], [0, 0]], 8, true); expect(h.length).toBeGreaterThan(1); expect(once(h)).toBeCloseTo(38 * 38 - 22 * 22) })
  it('a long winding one is cut into houses that share walls', () => { const h = housesAlong(Array.from({ length: 12 }, (_, i): Pt => [i * 14, i % 2 ? 9 : 0]), 6); expect(h.length).toBeGreaterThan(1); expect(h.every(r => r.length <= 12)).toBe(true); once(h) })
  it('gives nothing for a point', () => expect(housesAlong([[1, 1], [1, 1]], 8)).toEqual([]))
})

it('a long house has a door for every household where the ground is level with its floor', () => {
  const ring: Pt[] = [[0, 0], [42, 0], [42, 8], [0, 8]], edges = ring.map(() => ({ clearance: 6 })), entry = { edge: 0, x: 20, width: 1, slot: null }
  const flat = furtherDoors(ring, edges, entry, null, { height: () => 0 }, 0.3), slope = furtherDoors(ring, edges, entry, null, { height: x => -x / 10 }, 0.3)
  expect(flat.filter(d => d.edge === 0).length).toBeGreaterThan(1)
  expect(flat.filter(d => d.edge === 0).every(d => Math.abs(d.x - 20) > 6)).toBe(true)
  expect(flat.some(d => d.edge === 1)).toBe(false)
  expect(slope.length).toBeLessThan(flat.length)
})
