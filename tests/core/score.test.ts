import { describe, expect, it } from 'vitest'
import { BAR, chordAt, compose } from '../../src/core/score.ts'

const SEEDS = [1, 7, 4242], bars = Array.from({ length: 200 }, (_, i) => i)

describe('music of the photo mode', () => {
  it('is the same for the same seed and different for another', () => {
    expect(bars.map(b => compose(7, b))).toEqual(bars.map(b => compose(7, b)))
    expect(compose(7, 9)).not.toEqual(compose(8, 9))
  })
  it('keeps every note inside its bar and in D major', () => {
    const scale = new Set([2, 4, 6, 7, 9, 11, 1])
    for (const s of SEEDS) for (const b of bars) for (const n of compose(s, b)) {
      expect(n.at).toBeGreaterThanOrEqual(0)
      expect(n.at).toBeLessThan(BAR)
      expect(n.force).toBeGreaterThan(0)
      expect(n.force).toBeLessThanOrEqual(1)
      expect(scale.has(n.pitch % 12), `${n.voice} ${n.pitch}`).toBe(true)
    }
  })
  it('has no loop that can be noticed', () => {
    for (const s of SEEDS) for (const step of [4, 8, 12, 16, 32, 64]) {
      const same = bars.slice(step).filter(b => JSON.stringify(compose(s, b)) === JSON.stringify(compose(s, b - step)))
      expect(same.length, `every ${step} bars`).toBeLessThan(6)
    }
    const phrases = new Set(bars.filter(b => b % 4 === 0).map(b => [0, 1, 2, 3].map(i => chordAt(1, b + i)).join()))
    expect(phrases.size).toBe(5)
  })
  it('stays calm', () => {
    for (const s of SEEDS) for (const b of bars) expect(compose(s, b).filter(n => n.voice === 'bell').length).toBeLessThanOrEqual(5)
  })
})
