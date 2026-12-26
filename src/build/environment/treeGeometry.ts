import { MeshBuffer, circle, mix, normalise, normalOf, type MeshArrays, type Rgb, type V3 } from '../../core/mesh.ts'
import { Rng } from '../../core/random.ts'
import type { TreeKind } from '../result.ts'

const BARK: Rgb = [112, 84, 60]

/** One tree about 1 unit wide and standing on z = 0; instances scale it in metres. */
export function treeGeometry(kind: TreeKind): MeshArrays {
  const b = new MeshBuffer()
  if (kind === 'broadleaf') {
    trunk(b, 0.075, 0.05, 0.5, 6)
    const dark: Rgb = [70, 104, 48], light: Rgb = [142, 172, 82]
    blob(b, [0, 0, 0.78], [0.42, 0.42, 0.4], 1, 3, dark, light)
    blob(b, [0.27, 0.14, 0.6], [0.24, 0.24, 0.21], 0, 5, dark, light)
    blob(b, [-0.22, 0.2, 0.66], [0.25, 0.25, 0.23], 0, 8, dark, light)
  } else if (kind === 'conifer') {
    trunk(b, 0.06, 0.05, 0.3, 5)
    const tiers = [[0.44, 0.2, 0.85], [0.36, 0.55, 1.2], [0.25, 0.92, 1.62]] as const
    tiers.forEach(([r, z0, z1], i) => skirt(b, r, z0, z1, i * 0.5, mix([46, 82, 56], [88, 124, 72], i / 2)))
  } else {
    const dark: Rgb = [80, 108, 50], light: Rgb = [146, 168, 80]
    blob(b, [0.02, 0, 0.27], [0.4, 0.38, 0.33], 0, 11, dark, light)
    blob(b, [-0.24, 0.16, 0.2], [0.25, 0.25, 0.22], 0, 12, dark, light)
    blob(b, [0.22, -0.2, 0.18], [0.24, 0.26, 0.2], 0, 13, dark, light)
  }
  return b.finish()
}

function trunk(b: MeshBuffer, r0: number, r1: number, h: number, sides: number): void {
  const low = circle([0, 0], r0, sides), top = circle([0, 0], r1, sides)
  low.forEach((p, i) => { const k = (i + 1) % sides; b.quad([...p, -0.06], [...low[k]!, -0.06], [...top[k]!, h], [...top[i]!, h], BARK) })
}

/** Cone with a jagged hem. */
function skirt(b: MeshBuffer, r: number, z0: number, z1: number, turn: number, c: Rgb): void {
  const n = 9, hem = Array.from({ length: n }, (_, i): V3 => { const a = turn + (i / n) * Math.PI * 2, k = i % 3 === 1 ? 0.82 : 1; return [Math.cos(a) * r * k, Math.sin(a) * r * k, z0 + (1 - k) * 0.25] })
  hem.forEach((p, i) => { const q = hem[(i + 1) % n]!; soft(b, [p, q, [0, 0, z1]], [0, 0, z0], [c, c, mix(c, [150, 180, 110], 0.35)], 0.45) })
  b.polygon(hem.slice().reverse(), mix(c, [20, 30, 20], 0.45))
}

/** Lumpy ball: an icosahedron, optionally split once. */
function blob(b: MeshBuffer, at: V3, size: V3, splits: 0 | 1, seed: number, dark: Rgb, light: Rgb): void {
  const t = (1 + Math.sqrt(5)) / 2
  const v = ([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]] as V3[]).map(normalise)
  let faces = ([[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]] as V3[]).map(f => f.map(i => v[i]!))
  if (splits) faces = faces.flatMap(([p, q, r]) => {
    const m = (a: V3, c: V3) => normalise([a[0] + c[0], a[1] + c[1], a[2] + c[2]]), a = m(p!, q!), c = m(q!, r!), d = m(r!, p!)
    return [[p!, a, d], [a, q!, c], [d, c, r!], [a, c, d]]
  })
  const lump = (p: V3): V3 => {
    const k = 1 + new Rng(seed, p[0] * 997, p[1] * 997, p[2] * 997).range(-0.13, 0.13)
    return [at[0] + p[0] * size[0] * k, at[1] + p[1] * size[1] * k, at[2] + p[2] * size[2] * k]
  }
  for (const f of faces) soft(b, f.map(lump), at, f.map(p => mix(dark, light, Math.max(0, Math.min(1, p[2] * 0.6 + 0.45)))), 0.55)
}

/** Triangle whose normals lean towards the crown's round shape, so facets read as foliage and not as crystal. */
function soft(b: MeshBuffer, f: readonly V3[], centre: V3, colours: readonly Rgb[], round: number): void {
  const n = normalOf(f)
  if (!n) return
  const ids = f.map((p, i) => {
    const o = normalise([p[0] - centre[0], p[1] - centre[1], p[2] - centre[2]])
    return b.vertex(p, normalise([0, 1, 2].map(k => n[k]! * (1 - round) + o[k]! * round) as unknown as V3), p[0], p[1], colours[i]!)
  })
  b.triangle(ids[0]!, ids[1]!, ids[2]!)
}
