import { circle, mix, normalise, shade, type MeshArrays, type Rgb, type V3 } from '../../core/mesh.ts'
import { Rng } from '../../core/random.ts'
import type { TreeKind } from '../result.ts'
import { blob, frond, fruits, ringed, skirt, TreeBuffer, trunk } from './foliage.ts'
import { SHEDS, winterModel } from './winter.ts'

/** One tree about 1 unit wide and standing on z = 0; instances scale it in metres. */
export const treeGeometry = (kind: TreeKind, winter = false): MeshArrays => treeModel(kind, winter).finish()

/** In `winter` some of them stand without leaves. */
export const treeModel = (kind: TreeKind, winter = false): TreeBuffer => (winter && SHEDS.has(kind) ? winterModel(kind, summerModel(kind)) : summerModel(kind))

function summerModel(kind: TreeKind): TreeBuffer {
  const b = new TreeBuffer()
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
  } else if (kind === 'oak') {
    const wood: Rgb = [98, 78, 60], dark: Rgb = [60, 86, 40], light: Rgb = [130, 150, 72]
    trunk(b, 0.105, 0.07, 0.4, 7, wood)
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.5, x = Math.cos(a), y = Math.sin(a); b.beam([x * 0.03, y * 0.03, 0.3], [x * 0.27, y * 0.27, 0.56], 0.055, 0.055, wood); blob(b, [x * 0.31, y * 0.31, 0.58 + (i % 2) * 0.08], [0.25, 0.25, 0.19], 0, 101 + i, dark, light) }
    blob(b, [0, 0, 0.76], [0.4, 0.4, 0.29], 1, 100, dark, light)
  } else if (kind === 'rowan') {
    const dark: Rgb = [82, 112, 54], light: Rgb = [158, 178, 92]
    trunk(b, 0.045, 0.035, 0.5, 6, [134, 118, 100])
    blob(b, [0, 0, 0.88], [0.29, 0.29, 0.36], 1, 111, dark, light)
    blob(b, [0.17, 0.1, 0.68], [0.18, 0.18, 0.18], 0, 112, dark, light); blob(b, [-0.16, -0.1, 0.72], [0.18, 0.18, 0.18], 0, 113, dark, light)
    fruits(b, [0, 0, 0.86], [0.29, 0.29, 0.35], 11, 0.042, 114, [206, 62, 34], [226, 106, 40])
  } else if (kind === 'poplar') {
    const dark: Rgb = [74, 108, 50], light: Rgb = [152, 176, 90]
    trunk(b, 0.05, 0.04, 0.3, 6, [126, 112, 94])
    blob(b, [0, 0, 0.74], [0.17, 0.17, 0.54], 1, 121, dark, light)
    blob(b, [0.01, -0.01, 1.3], [0.12, 0.12, 0.5], 1, 122, dark, light)
  } else if (kind === 'willow') {
    const dark: Rgb = [104, 128, 62], light: Rgb = [180, 192, 112]
    trunk(b, 0.09, 0.06, 0.55, 7, [104, 88, 68])
    blob(b, [0, 0, 0.86], [0.38, 0.38, 0.2], 1, 131, dark, light); blob(b, [0, 0, 0.66], [0.33, 0.33, 0.2], 0, 133, shade(dark, 0.9), dark)
    // Long hanging branches, seen from both sides.
    for (let i = 0; i < 26; i++) {
      const r = new Rng(132, i), a = i * 2.4 + r.range(-0.1, 0.1), far = i % 4 ? 0.42 : 0.31, w = r.range(0.07, 0.11), low = r.range(0.08, 0.36), c = mix(dark, light, r.range(0.15, 0.8)), x = Math.cos(a), y = Math.sin(a)
      const at = (d: number, z: number, s: number): V3 => [x * d - y * s, y * d + x * s, z], rows = [[far * 0.78, 0.92, w], [far, 0.72, w * 1.05], [far * 1.04, low + 0.14, w * 0.8]] as const, tip = at(far * 1.02, low, 0)
      for (let k = 0; k < 2; k++) { const [d0, z0, w0] = rows[k]!, [d1, z1, w1] = rows[k + 1]!, f = [at(d0, z0, -w0), at(d1, z1, -w1), at(d1, z1, w1), at(d0, z0, w0)], t = shade(c, 1 - k * 0.1); b.polygon(f, t); b.polygon(f.slice().reverse(), shade(t, 0.72)) }
      const e = [at(rows[2][0], rows[2][1], -rows[2][2]), tip, at(rows[2][0], rows[2][1], rows[2][2])]; b.polygon(e, shade(c, 0.84)); b.polygon(e.slice().reverse(), shade(c, 0.6))
    }
  } else if (kind === 'pine') {
    const low: Rgb = [112, 84, 66], high: Rgb = [186, 122, 78], dark: Rgb = [50, 82, 54], light: Rgb = [108, 136, 80]
    ringed(b, 0.05, -0.06, 0.042, 0.4, low); ringed(b, 0.042, 0.4, 0.024, 1.12, high)
    for (const [x, y, z, k] of [[0.2, 0.08, 0.84, 0.2], [-0.2, 0.1, 0.94, 0.22], [0.05, -0.2, 1.02, 0.21]] as const) { b.beam([0, 0, z - 0.12], [x, y, z], 0.022, 0.022, high); blob(b, [x, y, z + 0.03], [k, k, k * 0.45], 0, 141 + z * 10, dark, light) }
    blob(b, [0, 0, 1.18], [0.27, 0.27, 0.15], 1, 140, dark, light)
  } else if (kind === 'apple') {
    const wood: Rgb = [104, 84, 68], dark: Rgb = [84, 116, 54], light: Rgb = [160, 182, 98]
    trunk(b, 0.055, 0.045, 0.34, 6, wood)
    blob(b, [0, 0, 0.6], [0.4, 0.4, 0.29], 1, 151, dark, light)
    blob(b, [0.24, -0.16, 0.5], [0.22, 0.22, 0.19], 0, 152, dark, light)
    fruits(b, [0, 0, 0.59], [0.4, 0.4, 0.29], 15, 0.03, 153, [200, 44, 36], [224, 120, 60])
  } else if (kind === 'pear') {
    const wood: Rgb = [96, 80, 66], dark: Rgb = [74, 110, 48], light: Rgb = [146, 174, 84]
    trunk(b, 0.05, 0.04, 0.34, 6, wood)
    blob(b, [0, 0, 0.74], [0.27, 0.27, 0.44], 1, 161, dark, light)
    blob(b, [0.12, 0.1, 0.55], [0.2, 0.2, 0.2], 0, 162, dark, light)
    fruits(b, [0, 0, 0.7], [0.28, 0.28, 0.42], 13, 0.03, 163, [214, 196, 84], [186, 188, 74])
  } else if (kind === 'plum') {
    const wood: Rgb = [82, 66, 58], dark: Rgb = [70, 94, 58], light: Rgb = [132, 150, 92]
    trunk(b, 0.05, 0.035, 0.36, 6, wood)
    blob(b, [0, 0, 0.66], [0.34, 0.34, 0.31], 1, 171, dark, light)
    blob(b, [-0.2, 0.14, 0.55], [0.2, 0.2, 0.18], 0, 172, dark, light)
    fruits(b, [0, 0, 0.64], [0.35, 0.35, 0.31], 15, 0.027, 173, [86, 54, 118], [122, 70, 130])
  } else if (kind === 'citrus') {
    const dark: Rgb = [40, 82, 42], light: Rgb = [96, 140, 62]
    trunk(b, 0.045, 0.04, 0.32, 6, [122, 106, 84])
    blob(b, [0, 0, 0.62], [0.36, 0.36, 0.35], 1, 181, dark, light)
    fruits(b, [0, 0, 0.61], [0.36, 0.36, 0.34], 18, 0.035, 183, [240, 138, 34], [246, 178, 52])
  } else if (kind === 'olive') {
    const wood: Rgb = [132, 118, 98], dark: Rgb = [104, 118, 88], light: Rgb = [182, 188, 152]
    b.beam([0, 0, -0.05], [0.06, 0.03, 0.26], 0.13, 0.11, wood)
    for (const [i, [x, y, z]] of ([[0.24, 0.12, 0.6], [-0.2, 0.16, 0.66], [0.02, -0.24, 0.58]] as const).entries()) { b.beam([0.05, 0.02, 0.2], [x * 0.8, y * 0.8, z - 0.1], 0.055, 0.055, wood); blob(b, [x, y, z], [0.24, 0.24, 0.19], 0, 191 + i, dark, light) }
    blob(b, [0, 0.02, 0.76], [0.28, 0.28, 0.18], 1, 194, dark, light)
  } else if (kind === 'vine') {
    // One length of a row, along x: two stakes, a wire and the leaves on it.
    const wood: Rgb = [122, 98, 70], dark: Rgb = [78, 108, 46], light: Rgb = [156, 176, 82]
    for (const x of [-0.46, 0.04]) b.beam([x, 0, -0.03], [x, 0, 0.44], 0.02, 0.02, wood)
    for (const x of [-0.3, 0.2]) b.beam([x, 0.01, -0.03], [x + 0.03, 0, 0.2], 0.02, 0.02, [92, 70, 54])
    for (let i = 0; i < 4; i++) blob(b, [-0.375 + i * 0.25, 0, 0.28 + (i % 2) * 0.03], [0.16, 0.09, 0.13], 0, 201 + i, dark, light)
    fruits(b, [0, 0, 0.24], [0.44, 0.1, 0.09], 10, 0.02, 205, [88, 46, 104], [128, 60, 110])
  } else if (kind === 'flowers') {
    const tones: Rgb[] = [[238, 234, 222], [236, 196, 62], [206, 58, 44], [104, 116, 196], [214, 128, 176]]
    for (let i = 0; i < 38; i++) {
      const r = new Rng(211, i), a = i * 2.4, d = 0.5 * Math.sqrt((i + 0.5) / 38), x = Math.cos(a) * d, y = Math.sin(a) * d, h = r.range(0.07, 0.17), q = r.range(0, Math.PI), w = 0.013, dx = Math.cos(q) * w, dy = Math.sin(q) * w, green = mix([92, 122, 56], [146, 164, 84], r.next()), l: V3 = [x - dx, y - dy, -0.02], m: V3 = [x + dx, y + dy, -0.02], tip: V3 = [x, y, h]
      b.polygon([l, m, tip], green); b.polygon([m, l, tip], shade(green, 0.86))
      // One colour keeps together in a patch.
      const s = r.range(0.014, 0.024), c = shade(tones[Math.floor((a % 6.28) / 1.2566 + r.range(0, 1.3)) % 5]!, r.range(0.9, 1.05)), z = (u: number, v: number) => h + (u + v) * 0.3
      if (i % 5) { b.polygon([[x - s, y - s, z(-s, -s)], [x + s, y - s, z(s, -s)], [x + s, y + s, z(s, s)], [x - s, y + s, z(-s, s)]], c); b.polygon([[x - s, y + s, z(-s, s)], [x + s, y + s, z(s, s)], [x + s, y - s, z(s, -s)], [x - s, y - s, z(-s, -s)]], shade(c, 0.7)) }
    }
  } else {
    const dark: Rgb = [80, 108, 50], light: Rgb = [146, 168, 80]
    blob(b, [0.02, 0, 0.27], [0.4, 0.38, 0.33], 0, 11, dark, light)
    blob(b, [-0.24, 0.16, 0.2], [0.25, 0.25, 0.22], 0, 12, dark, light)
    blob(b, [0.22, -0.2, 0.18], [0.24, 0.26, 0.2], 0, 13, dark, light)
    if (kind === 'berry') fruits(b, [0.02, 0, 0.26], [0.4, 0.38, 0.33], 16, 0.027, 14, [196, 40, 44], [150, 32, 60])
    if (kind === 'bloom') { fruits(b, [0.02, 0, 0.27], [0.4, 0.38, 0.33], 16, 0.05, 15, [244, 226, 232], [224, 138, 172]); fruits(b, [0.22, -0.2, 0.18], [0.24, 0.26, 0.2], 6, 0.045, 16, [244, 226, 232], [224, 138, 172]) }
  }
  return b
}
