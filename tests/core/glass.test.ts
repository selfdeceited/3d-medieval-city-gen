import { describe, expect, it } from 'vitest'
import { GLASS_DARK, GLASS_LIT, GLASS_SHOP, litGlass } from '../../src/core/mesh.ts'

const linear = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
/** What the scene reads as warmth of the glass. */
const warm = ([r, , b]: readonly [number, number, number]) => linear(r) - linear(b)

describe('glass at night', () => {
  it('glows in windows, less in shops and not at all where nobody is', () => {
    expect(warm(GLASS_LIT)).toBeGreaterThan(0.06)
    expect(warm(GLASS_SHOP)).toBeGreaterThan(0.02)
    expect(warm(GLASS_SHOP)).toBeLessThan(0.042)
    expect(warm(GLASS_DARK)).toBeLessThan(0)
  })
  it('gives windows tints of their own that stay the same', () => {
    const all = Array.from({ length: 60 }, (_, i) => litGlass(i * 1.7, -i * 0.9, 3 + (i % 4)))
    for (const c of all) { expect(warm(c)).toBeCloseTo(warm(GLASS_LIT)); expect(Math.abs(c[1] - GLASS_LIT[1])).toBeLessThanOrEqual(4) }
    expect(new Set(all.map(c => c[1])).size).toBeGreaterThan(6)
    expect(litGlass(3, 4, 5)).toEqual(litGlass(3, 4, 5))
  })
})
