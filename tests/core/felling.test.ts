import { describe, expect, it } from 'vitest'
import { countEdits, noEdits } from '../../src/core/edits.ts'
import { felling, keyOf } from '../../src/core/felling.ts'
import type { Pt } from '../../src/core/geom.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { cleanEdits } from '../../src/core/project.ts'
import { restyle, type Restyle, type Scope } from '../../src/core/restyle.ts'

const woods: Pt[] = [[0, 0], [3, 0], [3.1, 4], [40, 40]]
const scope: Scope = { radius: 100, houses: 0, districts: 0, thingsOf: () => [], blocked: () => null, trees: () => woods }
const change = (trees: NonNullable<Restyle['trees']>, felled?: Pt[]) => restyle({ options: defaultOptions(), edits: { ...noEdits(), ...(felled ? { felled } : {}) } }, { trees }, scope)

describe('removed trees', () => {
  it('a tree is known by its place, whatever the precision of the number', () => {
    expect(keyOf(Math.fround(12.3), -0.01)).toBe(keyOf(12.3, 0))
    const once = felling(felling([], [[12.3, 5]], true), [[12.301, 5]], true)
    expect(once).toEqual([[12.3, 5]])
    expect(felling(once, [[12.3, 5]], false)).toEqual([])
  })
  it('the nearest one goes, or all around a point', () => {
    expect(change([{ do: 'fell', at: [1, 0] }]).edits.felled).toEqual([[0, 0]])
    expect(change([{ do: 'fell', at: [1, 1], radius: 6 }]).edits.felled).toHaveLength(3)
    // The next nearest, when the first is gone already.
    expect(change([{ do: 'fell', at: [1, 0] }], [[0, 0]]).edits.felled).toEqual([[0, 0], [3, 0]])
    expect(() => change([{ do: 'fell', at: [20, 20] }])).toThrow(/no tree within 5 m/)
  })
  it('they come back one by one or together', () => {
    expect(change([{ do: 'restore', at: [3, 0] }], [[0, 0], [3, 0]]).edits.felled).toEqual([[0, 0]])
    expect('felled' in change([{ do: 'restore' }], [[0, 0], [3, 0]]).edits).toBe(false)
    expect(() => change([{ do: 'restore', at: [40, 40] }], [[0, 0]])).toThrow(/no removed tree/)
  })
  it('they are kept in the file, without what makes no sense', () => {
    const e = cleanEdits({ felled: [[1.04, 2], [1, 2], ['x', 3], [7, 8]] })
    expect(e.felled).toEqual([[1, 2], [7, 8]])
    expect(countEdits(e).trees).toBe(2)
    expect('felled' in cleanEdits({ felled: [] })).toBe(false)
  })
})
