import { describe, expect, it } from 'vitest'
import type { Pt } from '../../src/core/geom.ts'
import { along, even, tour, type Move, type Sights } from '../../src/core/tour.ts'

/** Blocks of houses 12 m high with streets every 40 m, and a tower. */
const top = (x: number, y: number) => (Math.hypot(x - 100, y) < 8 ? 50 : Math.abs(x) < 300 && Math.abs(y) < 300 && Math.abs(((x + 1020) % 40) - 20) < 14 && Math.abs(((y + 1020) % 40) - 20) < 14 ? 12 : 0)
const heights = { ground: () => 0, top }
const town: Sights = { centre: [0, 0], radius: 300, streets: [[[-280, 20], [280, 20]]], rivers: [[[-400, -320], [400, -320]]], landmarks: [{ at: [100, 0], size: 12 }], squares: [[0, 0]] }
const first = (s: Sights, n: number, seed = 1) => { const out: Move[] = [], all = tour(s, heights, seed); while (out.length < n) { const m = all.next().value; if (m) out.push(m) } return out }

describe('flight of the camera', () => {
  it('shows every kind of view', () => { expect(new Set(first(town, 7).map(m => m.kind)).size).toBe(6) })
  it('never passes through a house', () => {
    for (let seed = 0; seed < 5; seed++) for (const m of first(town, 14, seed)) for (let t = 0; t <= 1; t += 0.01) { const [x, y, z] = along(m.eye, t); expect(z, `${m.kind} at ${Math.round(x)},${Math.round(y)}`).toBeGreaterThan(top(x, y) + 1) }
  })
  it('moves slowly and without jumps', () => {
    for (const m of first(town, 14)) {
      expect(m.look.length).toBe(m.eye.length)
      expect(m.seconds).toBeGreaterThan(8)
      let was = along(m.eye, 0)
      for (let t = 0.005; t <= 1; t += 0.005) { const now = along(m.eye, t); expect(Math.hypot(...now.map((v, i) => v - was[i]!)) / (m.seconds * 0.005), m.kind).toBeLessThan(45); was = now }
    }
  })
  it('does without streets, water and landmarks', () => { expect(first({ ...town, streets: [], rivers: [], landmarks: [], squares: [] }, 6).map(m => m.kind)).toEqual(['around', 'roofs', 'rise', 'around', 'roofs', 'rise']) })
  it('repeats itself for the same seed', () => { expect(first(town, 7, 3)).toEqual(first(town, 7, 3)) })
  it('walks a line in even steps', () => { const p = even([[0, 0], [10, 0], [10, 10]] as Pt[], 4); expect(p).toEqual([[0, 0], [4, 0], [8, 0], [10, 2], [10, 6], [10, 10]]) })
})
