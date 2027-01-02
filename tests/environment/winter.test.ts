import { describe, expect, it } from 'vitest'
import { leafyGeometry } from '../../src/build/environment/leafyGeometry.ts'
import { leanGeometry } from '../../src/build/environment/leanGeometry.ts'
import { treeGeometry } from '../../src/build/environment/treeGeometry.ts'
import { SHEDS } from '../../src/build/environment/winter.ts'
import type { TreeKind } from '../../src/build/result.ts'
import type { MeshArrays } from '../../src/core/mesh.ts'

const box = ({ positions }: MeshArrays) => { const lo = [9, 9, 9], hi = [-9, -9, -9]; positions.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3]!, v); hi[i % 3] = Math.max(hi[i % 3]!, v) }); return { lo, hi } }
const greens = ({ colours }: MeshArrays) => { let n = 0; for (let i = 0; i < colours.length; i += 3) if (colours[i + 1]! > colours[i]!) n++; return n }
const MODELS: [string, (k: TreeKind, winter: boolean) => MeshArrays][] = [['plain', treeGeometry], ['lean', leanGeometry], ['near', (k, w) => leafyGeometry(k, 'near', w)], ['far', (k, w) => leafyGeometry(k, 'far', w)]]

describe('plants in the snow', () => {
  it.each([...SHEDS])('%s loses its leaves and keeps its outline', kind => {
    for (const [name, model] of MODELS) {
      const bare = model(kind, true), a = box(bare), b = box(model(kind, false))
      expect(bare.positions.every(Number.isFinite), name).toBe(true)
      expect(Math.max(...bare.indices)).toBeLessThan(bare.positions.length / 3)
      expect(greens(bare), `green in ${name}`).toBe(0)
      for (let i = 0; i < 3; i++) { expect(a.hi[i]!, name).toBeLessThan(b.hi[i]! + 0.25); expect(a.lo[i]!, name).toBeGreaterThan(b.lo[i]! - 0.25) }
      if (kind !== 'flowers') expect(a.hi[2]!, name).toBeGreaterThan(b.hi[2]! * 0.7)
    }
    expect(leanGeometry(kind, true).indices.length / 3).toBeLessThan(260)
  })
  it.each(['conifer', 'pine', 'palm', 'cypress', 'olive', 'citrus', 'bamboo', 'reed', 'bare', 'giant'] as TreeKind[])('%s stays as it is', kind => {
    for (const [, model] of MODELS) expect(model(kind, true)).toEqual(model(kind, false))
  })
})
