import { mix, normalise, shade, type MeshArrays, type Rgb, type V3 } from '../../core/mesh.ts'
import { LOW, type TreeKind } from '../result.ts'
import { ICOSA, lumpOf, TreeBuffer, type Crown, type Limb } from './foliage.ts'
import { treeModel } from './treeGeometry.ts'
import { SHEDS } from './winter.ts'

/** Sides share their corners, so a crown costs the graphics card twelve points and not a hundred. */
class Lean extends TreeBuffer {
  /** Stem without ends. */
  stem({ a, b, ra, rb, c }: Limb, sides: number): void {
    const d = normalise([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), x = normalise(Math.abs(d[2]) > 0.9 ? [d[2], 0, -d[0]] : [d[1], -d[0], 0]), y: V3 = [d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]]
    const ring = (p: V3, r: number) => Array.from({ length: sides }, (_, i) => { const q = (i / sides) * Math.PI * 2, n: V3 = [0, 1, 2].map(k => x[k]! * Math.cos(q) + y[k]! * Math.sin(q)) as unknown as V3; return this.vertex([p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r], n, 0, 0, c) }), low = ring(a, ra), top = ring(b, rb)
    for (let i = 0; i < sides; i++) { const k = (i + 1) % sides; this.triangle(low[i]!, low[k]!, top[k]!); this.triangle(low[i]!, top[k]!, top[i]!) }
  }

  /** The same corners that the full crown has, without those in between. */
  crown(o: Crown): void {
    const ids = ICOSA.points.map(p => { const at = lumpOf(o, p); return this.vertex(at, normalise([p[0] / o.size[0], p[1] / o.size[1], p[2] / o.size[2]]), 0, 0, mix(o.dark, o.light, Math.max(0, Math.min(1, p[2] * 0.6 + 0.45)))) })
    for (const [a, b, c] of ICOSA.faces) this.triangle(ids[a]!, ids[b]!, ids[c]!)
  }

  /** Flat piece that is seen from both sides. */
  leaf(pts: readonly V3[], n: V3, c: readonly Rgb[]): void {
    const ids = pts.map((p, i) => this.vertex(p, n, 0, 0, c[i % c.length]!))
    for (let i = 1; i + 1 < ids.length; i++) { this.triangle(ids[0]!, ids[i]!, ids[i + 1]!); this.triangle(ids[0]!, ids[i + 1]!, ids[i]!) }
  }
}

/** A plant for the distance: the outline and the colours of the full one with a fraction of its points. */
export function leanGeometry(kind: TreeKind, winter = false): MeshArrays {
  const bald = winter && SHEDS.has(kind), full = treeModel(kind, winter), b = new Lean(), { limbs, crowns } = full, thick = Math.max(0, ...limbs.map(l => l.ra))
  // One of these stands in a whole city.
  if (kind === 'giant') return full.finish()
  if (bald) {
    // Boughs are flat slips, tilted so that they show from above and from the street.
    for (const [i, l] of limbs.entries()) {
      if (kind === 'vine' ? l.a[2] < 0 && l.ra < 0.0095 : false) continue
      if (l.ra >= thick * 0.5 && l.ra > 0.02) { b.stem(l, l.ra > thick * 0.9 ? 4 : 3); continue }
      if (l.ra < 0.008 && !LOW.has(kind) && i % 3) continue
      const d = normalise([l.b[0] - l.a[0], l.b[1] - l.a[1], l.b[2] - l.a[2]]), flat = Math.hypot(d[0], d[1]) || 1, side = normalise([-d[1] / flat, d[0] / flat, 0.7]), w = Math.max(0.008, l.ra * 1.5), p = (at: V3, s: number): V3 => [at[0] + side[0] * s, at[1] + side[1] * s, at[2] + side[2] * s], n = normalise([d[0] * 0.5, d[1] * 0.5, 1])
      if (l.ra > 0.011) b.leaf([p(l.a, -w), p(l.a, w), p(l.b, w * 0.6), p(l.b, -w * 0.6)], n, [l.c]); else b.leaf([p(l.a, -w), p(l.a, w), l.b], n, [l.c])
    }
    for (const f of full.fruits.filter((_, i) => i % 2 === 0)) { const s = f.r * 1.2, [x, y, z] = f.at; b.leaf([[x - s, y - s, z], [x + s, y, z], [x, y + s, z + s]], [0, 0, 1], [f.c]) }
  } else if (kind === 'vine') {
    const { dark, light } = crowns[0]!, ends = [-0.52, 0.52].map(x => ([[-0.05, 0.17, dark], [-0.085, 0.29, mix(dark, light, 0.5)], [0, 0.42, light], [0.085, 0.29, mix(dark, light, 0.5)], [0.05, 0.17, dark]] as const).map(([y, z, c]) => b.vertex([x, y, z], normalise([x * 0.4, y * 6, (z - 0.24) * 4]), 0, 0, c)))
    const [p, q] = ends as [number[], number[]]
    for (let i = 0; i < 5; i++) { const k = (i + 1) % 5; b.triangle(p[i]!, q[i]!, q[k]!); b.triangle(p[i]!, q[k]!, p[k]!) }
    for (let i = 1; i < 4; i++) { b.triangle(p[0]!, p[i]!, p[i + 1]!); b.triangle(q[0]!, q[i + 1]!, q[i]!) }
  } else if (kind === 'flowers') {
    const tones: Rgb[] = [[238, 234, 222], [236, 196, 62], [206, 58, 44], [104, 116, 196], [214, 128, 176]]
    for (let i = 0; i < 12; i++) { const a = i * 2.4, d = 0.5 * Math.sqrt((i + 0.5) / 12), x = Math.cos(a) * d, y = Math.sin(a) * d, z = 0.09 + (i % 3) * 0.035, s = 0.032; b.leaf([[x - s, y - s, z], [x + s, y - s * 0.4, z], [x, y + s, z + 0.02]], [0, 0, 1], [tones[Math.floor((a % 6.28) / 1.2566) % 5]!]) }
  } else if (kind === 'reed') {
    for (let i = 0; i < 13; i++) { const a = i * 2.4, d = 0.47 * Math.sqrt((i + 0.5) / 13), q = i * 1.9, w = 0.075, x = Math.cos(a) * d, y = Math.sin(a) * d, c = mix([134, 146, 74], [226, 208, 136], (i * 0.37) % 1); b.leaf([[x - Math.cos(q) * w, y - Math.sin(q) * w, -0.03], [x + Math.cos(q) * w, y + Math.sin(q) * w, -0.03], [x * 1.12, y * 1.12, (0.36 + (i % 4) * 0.06) * (1.15 - d)]], [0, 0, 1], [shade(c, 0.85), shade(c, 0.85), c]) }
  } else if (kind === 'bamboo') {
    for (const [i, l] of limbs.entries()) { b.stem({ ...l, ra: 0.014, rb: 0.01 }, 3); if (i % 2 === 0) { const t = 0.72, at: V3 = [l.a[0] + (l.b[0] - l.a[0]) * t, l.a[1] + (l.b[1] - l.a[1]) * t, l.b[2] * t]; b.crown({ at, size: [0.17, 0.17, 0.3], dark: [92, 130, 56], light: [172, 194, 98], seed: 400 + i }) } }
  } else {
    const least = kind === 'bare' ? 0.25 : 0.38
    for (const l of kind === 'birch' ? [{ ...limbs[0]!, b: limbs.at(-1)!.b, rb: limbs.at(-1)!.rb }] : limbs) if (l.ra >= thick * least) b.stem(l, l.ra > thick * 0.7 ? 4 : 3)
    for (const { r, z0, z1, c } of full.skirts) { const n = 7, tip = b.vertex([0, 0, z1], [0, 0, 1], 0, 0, mix(c, [150, 180, 110], 0.35)), hem = Array.from({ length: n }, (_, i) => { const q = (i / n) * Math.PI * 2 + z0, x = Math.cos(q), y = Math.sin(q); return b.vertex([x * r * 0.95, y * r * 0.95, z0], normalise([x, y, 0.35]), 0, 0, c) }); hem.forEach((p, i) => { b.triangle(p, hem[(i + 1) % n]!, tip) }) }
    for (const { at, turn, rise, c } of full.fronds) { const d = [Math.cos(turn), Math.sin(turn)] as const, p = (x: number, z: number, w: number): V3 => [at[0] + d[0] * x - d[1] * w, at[1] + d[1] * x + d[0] * w, at[2] + z]; b.leaf([p(0, 0, 0), p(0.26, rise * 0.9, -0.085), p(0.56, rise * 0.2 - 0.2, 0), p(0.26, rise * 0.9, 0.085)], normalise([d[0] * 0.4, d[1] * 0.4, 1]), [c]) }
    for (const o of crowns) b.crown(o)
    if (kind === 'willow') {
      const { dark, light } = crowns[0]!, n = 9
      for (let i = 0; i < n; i++) { const [q, k] = [i, i + 0.92].map(j => (j / n) * Math.PI * 2) as [number, number], p = (a: number, r: number, z: number): V3 => [Math.cos(a) * r, Math.sin(a) * r, z], low = 0.16 + (i % 3) * 0.1, c = mix(dark, light, 0.25 + (i % 4) * 0.15); b.leaf([p(q, 0.36, 0.86), p(q, 0.42, low + 0.08), p(k, 0.42, low), p(k, 0.36, 0.86)], normalise(p((q + k) / 2, 1, 0.3)), [c, shade(c, 0.85), shade(c, 0.85), c]) }
    }
  }
  return b.finish()
}
