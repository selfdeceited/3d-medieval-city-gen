import { MeshBuffer, circle, mix, normalise, normalOf, shade, type MeshArrays, type Rgb, type V3 } from '../../core/mesh.ts'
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
  } else if (kind === 'palm') {
    const trunkTop: V3 = [0.12, 0.05, 1.3], path = [[0, 0, -0.05], [0.03, 0, 0.45], [0.075, 0.02, 0.9], trunkTop] as V3[]
    for (let i = 0; i < 3; i++) b.beam(path[i]!, path[i + 1]!, 0.075 - i * 0.012, 0.075 - i * 0.012, [150, 122, 88])
    for (let i = 0; i < 9; i++) frond(b, trunkTop, (i / 9) * Math.PI * 2 + (i % 2) * 0.2, i % 3 === 0 ? 0.26 : 0.12, mix([84, 122, 52], [142, 160, 78], (i % 4) / 3))
  } else if (kind === 'cypress') {
    trunk(b, 0.04, 0.035, 0.2, 5)
    blob(b, [0, 0, 0.62], [0.15, 0.15, 0.5], 1, 21, [46, 74, 44], [86, 116, 66])
    blob(b, [0.01, 0.01, 1.1], [0.105, 0.105, 0.5], 1, 22, [50, 78, 46], [96, 126, 72])
  } else if (kind === 'birch') {
    const white: Rgb = [226, 222, 210], mark: Rgb = [70, 64, 60], dark: Rgb = [104, 136, 62], light: Rgb = [176, 196, 100]
    for (const [r0, z0, r1, z1, c] of [[0.042, -0.06, 0.038, 0.22, white], [0.038, 0.22, 0.037, 0.25, mark], [0.037, 0.25, 0.033, 0.43, white], [0.033, 0.43, 0.032, 0.46, mark], [0.032, 0.46, 0.022, 0.8, white]] as const) ringed(b, r0, z0, r1, z1, c)
    blob(b, [0, 0, 1.02], [0.24, 0.24, 0.4], 1, 61, dark, light)
    blob(b, [0.15, 0.08, 0.74], [0.19, 0.19, 0.24], 0, 62, dark, light)
    blob(b, [-0.15, -0.09, 0.8], [0.18, 0.18, 0.25], 0, 63, dark, light)
  } else if (kind === 'cherry') {
    const wood: Rgb = [84, 62, 56], dark: Rgb = [214, 138, 162], light: Rgb = [250, 218, 226]
    b.beam([0, 0, -0.05], [0.04, 0.02, 0.32], 0.09, 0.09, wood)
    for (const [x, y] of [[0.3, 0.1], [-0.24, 0.2], [0, -0.3]] as const) b.beam([0.04, 0.02, 0.3], [x, y, 0.56], 0.05, 0.05, wood)
    blob(b, [0.02, 0, 0.78], [0.36, 0.36, 0.22], 1, 71, dark, light)
    blob(b, [0.3, 0.12, 0.62], [0.25, 0.25, 0.16], 0, 72, dark, light)
    blob(b, [-0.27, 0.2, 0.64], [0.25, 0.25, 0.16], 0, 73, dark, light)
    blob(b, [0, -0.3, 0.62], [0.24, 0.24, 0.16], 0, 74, dark, light)
  } else if (kind === 'bamboo') {
    for (let i = 0; i < 9; i++) {
      const r = new Rng(83, i), a = i * 2.4, d = 0.07 + 0.2 * Math.sqrt(i / 9), x = Math.cos(a) * d, y = Math.sin(a) * d, h = r.range(0.95, 1.45), lean = r.range(0.05, 0.16), tip: V3 = [x + Math.cos(a) * lean, y + Math.sin(a) * lean, h]
      b.beam([x, y, -0.05], tip, 0.022, 0.022, mix([122, 146, 72], [168, 172, 92], r.next()))
      // Tufts of narrow leaves that hang from the upper joints.
      for (let k = 0; k < 5; k++) {
        const t = 0.42 + k * 0.14, o: V3 = [x + (tip[0] - x) * t, y + (tip[1] - y) * t, h * t], c = mix([92, 130, 56], [172, 194, 98], r.next())
        for (let j = 0; j < 4; j++) {
          const q = r.range(0, 0.7) + (j * Math.PI) / 2, l = r.range(0.15, 0.24), w = 0.032, dx = Math.cos(q), dy = Math.sin(q), mid = (s: number): V3 => [o[0] + dx * l * 0.5 - dy * w * s, o[1] + dy * l * 0.5 + dx * w * s, o[2] + 0.03], end: V3 = [o[0] + dx * l, o[1] + dy * l, o[2] - 0.09]
          b.polygon([o, mid(-1), end, mid(1)], c); b.polygon([mid(1), end, mid(-1), o], mix(c, [40, 60, 24], 0.3))
        }
      }
    }
  } else if (kind === 'reed') {
    // A patch of blades, some with a brown head; it is seen from both sides.
    for (let i = 0; i < 44; i++) {
      const r = new Rng(91, i), a = i * 2.4, d = 0.5 * Math.sqrt((i + 0.5) / 44), x = Math.cos(a) * d, y = Math.sin(a) * d, h = r.range(0.28, 0.56) * (1.15 - d), q = r.range(0, Math.PI), w = 0.026, lean = r.range(0.03, 0.12), tip: V3 = [x + Math.cos(a) * lean, y + Math.sin(a) * lean, h], dx = Math.cos(q) * w, dy = Math.sin(q) * w, c = mix([134, 146, 74], [226, 208, 136], r.next())
      const l: V3 = [x - dx, y - dy, -0.03], m: V3 = [x + dx, y + dy, -0.03]
      b.polygon([l, m, tip], c); b.polygon([m, l, tip], shade(c, 0.86))
      if (i % 7 === 1) b.beam([tip[0], tip[1], h - 0.07], [tip[0], tip[1], h + 0.02], 0.016, 0.016, [104, 72, 44])
    }
  } else if (kind === 'bare') {
    const wood: Rgb = [92, 80, 72], limb = (p: V3, dir: V3, l: number, w: number, depth: number, k: number): void => {
      const q: V3 = [p[0] + dir[0] * l, p[1] + dir[1] * l, p[2] + dir[2] * l]
      b.beam(p, q, w, w, wood)
      if (!depth) return
      for (let i = 0; i < 3; i++) { const r = new Rng(31, k, depth, i), a = r.range(0, 1.2) + (i * Math.PI * 2) / 3, s = r.range(0.55, 0.95); limb(q, normalise([dir[0] * 0.7 + Math.cos(a) * s, dir[1] * 0.7 + Math.sin(a) * s, dir[2] * 0.8 + r.range(0.1, 0.4)]), l * r.range(0.6, 0.8), w * 0.58, depth - 1, k * 3 + i + 1) }
    }
    limb([0, 0, -0.05], [0.05, 0.02, 1], 0.42, 0.085, 3, 1)
  } else if (kind === 'giant') {
    const bark: Rgb = [196, 184, 160], leaf: Rgb = [58, 92, 66], light: Rgb = [146, 172, 108]
    for (const [r0, z0, r1, z1] of [[0.11, -0.04, 0.06, 0.1], [0.06, 0.1, 0.048, 0.45], [0.048, 0.45, 0.03, 0.8]] as const) { const low = circle([0, 0], r0, 9), up = circle([0, 0], r1, 9); low.forEach((p, i) => { const k = (i + 1) % 9; b.quad([...p, z0], [...low[k]!, z0], [...up[k]!, z1], [...up[i]!, z1], i % 2 ? bark : mix(bark, [150, 138, 120], 0.4)) }) }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3, c = Math.cos(a), s = Math.sin(a); b.beam([c * 0.03, s * 0.03, 0.42 + (i % 3) * 0.08], [c * 0.26, s * 0.26, 0.66 + (i % 2) * 0.08], 0.03, 0.03, bark); b.beam([c * 0.05, s * 0.05, 0.06], [c * 0.17, s * 0.17, -0.03], 0.045, 0.05, bark) }
    blob(b, [0, 0, 1.06], [0.24, 0.24, 0.17], 1, 41, leaf, light)
    for (const [n, far, z, size] of [[7, 0.33, 0.76, 0.17], [5, 0.2, 0.93, 0.19]] as const) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + far * 3, k = 0.85 + ((i * 3) % 5) * 0.08; blob(b, [Math.cos(a) * far * k, Math.sin(a) * far * k, z + (i % 3) * 0.045], [size * k, size * k, size * 0.62], 1, 42 + n * 10 + i, leaf, light) }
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

/** Piece of a round stem. */
function ringed(b: MeshBuffer, r0: number, z0: number, r1: number, z1: number, c: Rgb): void {
  const low = circle([0, 0], r0, 6), top = circle([0, 0], r1, 6)
  low.forEach((p, i) => { const k = (i + 1) % 6; b.quad([...p, z0], [...low[k]!, z0], [...top[k]!, z1], [...top[i]!, z1], c) })
}

/** Drooping leaf of a palm, seen from both sides. */
function frond(b: MeshBuffer, at: V3, turn: number, rise: number, c: Rgb): void {
  const d = [Math.cos(turn), Math.sin(turn)] as const, rows = [[0, 0, 0.015], [0.2, rise, 0.075], [0.4, rise * 0.6, 0.07], [0.56, rise * 0.2 - 0.2, 0.008]] as const
  const p = ([x, z, w]: readonly [number, number, number], s: number): V3 => [at[0] + d[0] * x - d[1] * w * s, at[1] + d[1] * x + d[0] * w * s, at[2] + z - w * 0.35]
  const mid = ([x, z]: readonly [number, number, number]): V3 => [at[0] + d[0] * x, at[1] + d[1] * x, at[2] + z + 0.015]
  for (let i = 0; i + 1 < rows.length; i++) for (const s of [1, -1]) {
    const f = [mid(rows[i]!), mid(rows[i + 1]!), p(rows[i + 1]!, s), p(rows[i]!, s)], k = mix(c, [190, 190, 110], i * 0.12)
    if (s < 0) f.reverse()
    b.polygon(f, k); b.polygon(f.slice().reverse(), mix(k, [30, 40, 20], 0.35))
  }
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
