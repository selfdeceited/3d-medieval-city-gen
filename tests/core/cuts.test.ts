import { describe, expect, it } from 'vitest'
import { Cuts, reachesOf } from '../../src/core/cuts.ts'

const frame = { x0: -100, y0: -100, cell: 5, nx: 41, ny: 41 }
const cellAt = (x: number, y: number) => Math.floor((y + 100) / 5) * 41 + Math.floor((x + 100) / 5)

describe('ditches', () => {
  it('has one level of water on flat land', () => {
    const [r, ...more] = reachesOf([{ pts: [[-80, 0], [80, 0]], width: 12 }], () => 5)
    expect(more).toEqual([])
    expect(r!.water).toBeCloseTo(4.1)
    const cuts = new Cuts(frame, [r!]), floor = (x: number, y: number) => cuts.floor(cellAt(x, y), x, y, 5)
    expect(floor(0, 0)).toBeLessThan(r!.water! - 1)
    expect(floor(0, 5.9)).toBeGreaterThan(4.7)
    expect(floor(0, 8)).toBe(5)
    expect(cuts.water(cellAt(0, 1), 0, 1)).toBe(r!.water)
    expect(cuts.water(cellAt(0, 20), 0, 20)).toBeNull()
    expect(cuts.marks[cellAt(0, 40)]).toBe(0)
  })
  it('steps down a gentle slope with dams and stays dry on a steep one', () => {
    const gentle = reachesOf([{ pts: [[-90, 0], [90, 0]], width: 12 }], x => 10 + x * 0.05)
    expect(gentle.length).toBeGreaterThan(2)
    expect(gentle.every(r => r.water !== null)).toBe(true)
    // No water stands above its lower bank.
    for (const r of gentle) for (const p of r.pts) expect(r.water!).toBeLessThan(10 + p[0] * 0.05)
    expect(gentle.slice(1).every(r => r.dams[0])).toBe(true)
    const steep = reachesOf([{ pts: [[-90, 0], [90, 0]], width: 12 }], x => 60 + x * 0.4)
    expect(steep.map(r => r.water)).toEqual([null])
  })
})
