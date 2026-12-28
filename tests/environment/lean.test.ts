import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { leanGeometry } from '../../src/build/environment/leanGeometry.ts'
import { treeGeometry } from '../../src/build/environment/treeGeometry.ts'
import type { TreeKind } from '../../src/build/result.ts'

const KINDS = ['broadleaf', 'oak', 'rowan', 'poplar', 'willow', 'birch', 'pine', 'conifer', 'apple', 'pear', 'plum', 'citrus', 'olive', 'cherry', 'cypress', 'palm', 'bush', 'berry', 'bloom', 'vine', 'flowers', 'reed', 'bare', 'bamboo'] as const satisfies readonly TreeKind[]
const box = (p: ArrayLike<number>) => { let r = 0, z = 0; for (let i = 0; i < p.length; i += 3) { r = Math.max(r, Math.hypot(p[i]!, p[i + 1]!)); z = Math.max(z, p[i + 2]!) } return { r, z } }

it.each(KINDS)('draws a %s in the distance with few points and the same outline', kind => {
  const lean = leanGeometry(kind), full = treeGeometry(kind), a = box(lean.positions), b = box(full.positions)
  expect(lean.positions.length / 3).toBeLessThanOrEqual(120)
  expect(lean.indices.length).toBeLessThanOrEqual(full.indices.length)
  expect([...lean.positions, ...lean.normals].every(Number.isFinite)).toBe(true)
  expect(lean.indices.every(i => i < lean.positions.length / 3)).toBe(true)
  // A bare tree loses its thinnest twigs.
  expect(a.z / b.z).toBeGreaterThan(kind === 'bare' ? 0.68 : 0.75); expect(a.z / b.z).toBeLessThan(1.15)
  expect(a.r / b.r).toBeGreaterThan(kind === 'bare' ? 0.6 : 0.75); expect(a.r / b.r).toBeLessThan(1.25)
})

it('keeps slow flat values out of the shaders', () => {
  // On Windows the browser sends such triangles through a geometry shader: a frame took twice as long.
  for (const f of readdirSync('src/app').filter(f => f.endsWith('.ts'))) expect(/\bflat\s+(varying|in|out)\b/.test(readFileSync(`src/app/${f}`, 'utf8')), f).toBe(false)
})
