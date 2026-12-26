import { describe, expect, it } from 'vitest'
import { signedArea, type Pt, type Ring } from '../../src/core/geom.ts'
import type { RoofType } from '../../src/core/options.ts'
import { tidy } from '../../src/build/buildings/plan.ts'
import { makeRoof, wallProfiles, type Roof } from '../../src/build/buildings/roof.ts'
import { straightSkeleton } from '../../src/build/buildings/skeleton.ts'
import { allCities } from './helpers.ts'

const TYPES: RoofType[] = ['gable', 'hip', 'pyramid', 'flat']
const projected = (r: Roof) => r.faces.reduce((s, f) => s + signedArea(f.pts.map((p): Pt => [p[0], p[1]])), 0)

describe('roofs of real footprints', () => {
  const outlines = allCities().flatMap(c => c.houses)

  it.each(TYPES)('%s covers every footprint', type => {
    let fallbacks = 0
    const bad: string[] = []
    for (const h of outlines) {
      const { ring } = tidy(h.ring, h.edges), roof = makeRoof(ring, { type, slope: 1.1, maxRise: 9 })
      if (roof.fallback) fallbacks++
      if (Math.abs(projected(roof) / h.area - 1) > 0.01) bad.push(`${h.id}: area ${projected(roof)} of ${h.area}`)
      if (roof.faces.some(f => !(f.normal[2] > 0.05) || f.pts.flat().some(v => !Number.isFinite(v)))) bad.push(`${h.id}: plane`)
      if (roof.rise > 9.01) bad.push(`${h.id}: rise ${roof.rise}`)
      // Walls reach the roof along the whole outline, so there is no open side.
      wallProfiles(roof).forEach((p, i) => {
        const a = ring[i]!, b = ring[(i + 1) % ring.length]!, l = Math.hypot(b[0] - a[0], b[1] - a[1])
        if (!p.length || p[0]![0] > 0.02 || p.at(-1)![0] < l - 0.02) bad.push(`${h.id}: open edge ${i}`)
      })
    }
    expect(bad).toEqual([])
    expect(fallbacks).toBeLessThan(outlines.length * 0.01)
  })
})

describe('roof forms', () => {
  const l: Ring = [[0, 0], [20, 0], [20, 8], [8, 8], [8, 22], [0, 22]]
  const t: Ring = [[0, 0], [30, 0], [30, 8], [19, 8], [19, 20], [11, 20], [11, 8], [0, 8]]
  const box: Ring = [[0, 0], [16, 0], [16, 8], [0, 8]]

  it('puts the ridge of a gable along the longer side', () => {
    const roof = makeRoof(box, { type: 'gable', slope: 1, maxRise: 9 })
    expect(roof.faces).toHaveLength(2)
    expect(roof.rise).toBeCloseTo(4)
    const top = roof.faces.flatMap(f => f.pts).filter(p => p[2] > 3.9)
    expect(top.every(p => Math.abs(p[1] - 4) < 1e-6)).toBe(true)
    expect(wallProfiles(roof)[1]!.some(q => q[1] > 3.9)).toBe(true)
  })

  it.each([['L', l], ['T', t]] as const)('gives a non-convex %s outline gables at its ends', (_, ring) => {
    const hip = makeRoof(ring, { type: 'hip', slope: 1, maxRise: 9 }), gable = makeRoof(ring, { type: 'gable', slope: 1, maxRise: 9 })
    expect([hip.fallback, gable.fallback]).toEqual([false, false])
    expect(hip.faces).toHaveLength(ring.length)
    expect(gable.faces.length).toBeLessThan(ring.length)
    expect(projected(gable)).toBeCloseTo(signedArea(ring), 6)
  })

  it('handles simultaneous events of symmetric outlines', () => {
    const plus: Ring = [[4, 0], [8, 0], [8, 4], [12, 4], [12, 8], [8, 8], [8, 12], [4, 12], [4, 8], [0, 8], [0, 4], [4, 4]]
    for (const ring of [plus, [[0, 0], [10, 0], [10, 10], [0, 10]] as Ring]) {
      const roof = makeRoof(ring, { type: 'hip', slope: 1, maxRise: 9 })
      expect(roof.fallback).toBe(false)
      expect(projected(roof)).toBeCloseTo(signedArea(ring), 3)
    }
    expect(straightSkeleton(box)).toHaveLength(4)
  })

  it('caps the height of huge outlines', () => {
    expect(makeRoof([[0, 0], [90, 0], [90, 70], [0, 70]], { type: 'gable', slope: 1.5, maxRise: 9 }).rise).toBeLessThanOrEqual(9)
  })
})
