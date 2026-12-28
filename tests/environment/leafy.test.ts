import { expect, it } from 'vitest'
import { ACROSS, CELLS, ROWS, leafyGeometry } from '../../src/build/environment/leafyGeometry.ts'
import { treeGeometry } from '../../src/build/environment/treeGeometry.ts'
import type { TreeKind } from '../../src/build/result.ts'

const KINDS = ['broadleaf', 'oak', 'rowan', 'poplar', 'willow', 'birch', 'pine', 'conifer', 'apple', 'pear', 'plum', 'citrus', 'olive', 'cherry', 'cypress', 'palm', 'bush', 'berry', 'bloom', 'vine', 'flowers', 'reed', 'bare', 'bamboo', 'giant'] as const satisfies readonly TreeKind[]
const top = (p: ArrayLike<number>) => { let z = -9; for (let i = 2; i < p.length; i += 3) z = Math.max(z, p[i]!); return z }
const wide = (p: ArrayLike<number>) => { let r = 0; for (let i = 0; i < p.length; i += 3) r = Math.max(r, Math.hypot(p[i]!, p[i + 1]!)); return r }

it.each(KINDS)('grows leaves on a %s within the budget and in the shape of the simple one', kind => {
  const simple = treeGeometry(kind)
  for (const [fine, most] of [['near', 2400], ['far', 290]] as const) {
    const { positions, normals, uvs, indices } = leafyGeometry(kind, fine), n = positions.length / 3
    expect(indices.length / 3).toBeLessThanOrEqual(kind === 'giant' ? most * 3.5 : most)
    expect(indices.every(i => i < n)).toBe(true)
    expect([...positions, ...normals, ...uvs].every(Number.isFinite)).toBe(true)
    // It takes the place of the simple model, so neither may jump in size.
    expect(top(positions) / top(simple.positions)).toBeGreaterThan(0.7); expect(top(positions) / top(simple.positions)).toBeLessThan(1.45)
    expect(wide(positions) / wide(simple.positions)).toBeGreaterThan(0.7); expect(wide(positions) / wide(simple.positions)).toBeLessThan(1.5)
    // Every triangle stays inside one picture of the sheet.
    const cell = (i: number) => Math.floor(uvs[i * 2]! * ACROSS) + ACROSS * Math.floor(uvs[i * 2 + 1]! * ROWS)
    for (let t = 0; t < indices.length; t += 3) { const c = cell(indices[t]!); expect(c).toBeLessThan(CELLS.length); if (cell(indices[t + 1]!) !== c || cell(indices[t + 2]!) !== c) expect.fail(`${kind} ${fine}: a triangle crosses pictures`) }
  }
})
