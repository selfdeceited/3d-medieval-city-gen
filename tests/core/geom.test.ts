import { describe, expect, it } from 'vitest'
import { lineDistance, nearestOf, type Pt } from '../../src/core/geom.ts'

describe('nearestOf', () => {
  it('tells the same as asking every line', () => {
    const lines = Array.from({ length: 5 }, (_, i) => ({ width: 8 + 9 * i, line: Array.from({ length: 4 + 7 * i }, (_, k): Pt => [k * 30 - 200 + 40 * i, 90 * i - 150 + 50 * Math.sin(k + i)]) })), near = nearestOf(lines)
    for (let x = -300; x <= 300; x += 23) for (let y = -300; y <= 300; y += 29) expect(near(x, y)).toBeCloseTo(Math.min(...lines.map(o => lineDistance([x, y], o.line) - o.width / 2)), 9)
  })
})
