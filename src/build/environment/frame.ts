import { circle, type MeshBuffer, type Rgb, type V3 } from '../../core/mesh.ts'
import { unit, type Pt } from '../../core/geom.ts'

/** Local axes of an object: x forward along `dir`, y to the left, z up in world heights. Right-handed, so winding is kept. */
export class Frame {
  readonly at: Pt
  readonly dir: Pt
  constructor(at: Pt, dir: Pt) { this.at = at; this.dir = unit(dir) }
  pt(x: number, y: number): Pt { return [this.at[0] + this.dir[0] * x - this.dir[1] * y, this.at[1] + this.dir[1] * x + this.dir[0] * y] }
  p(x: number, y: number, z: number): V3 { const [a, b] = this.pt(x, y); return [a, b, z] }
  poly(b: MeshBuffer, pts: readonly V3[], c: Rgb, along?: Pt): void {
    b.polygon(pts.map(([x, y, z]) => this.p(x, y, z)), c, along && [this.dir[0] * along[0] - this.dir[1] * along[1], this.dir[1] * along[0] + this.dir[0] * along[1], 0])
  }
  /** Axis-aligned box in local coordinates. */
  box(b: MeshBuffer, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: Rgb, bottom = false): void {
    b.prism([this.pt(x0, y0), this.pt(x1, y0), this.pt(x1, y1), this.pt(x0, y1)], z0, z1, c, { top: true, bottom })
  }
  beam(b: MeshBuffer, from: V3, to: V3, width: number, height: number, c: Rgb): void { b.beam(this.p(...from), this.p(...to), width, height, c) }
}

/** Side surface of a truncated cone, facing outwards, or inwards when `inside`. */
export function frustum(b: MeshBuffer, at: Pt, r0: number, z0: number, r1: number, z1: number, sides: number, c: Rgb, phase = 0, inside = false): void {
  const lower = circle(at, r0, sides, phase), upper = r1 > 0.01 ? circle(at, r1, sides, phase) : null
  for (let i = 0; i < sides; i++) {
    const k = (i + 1) % sides, a: V3 = [...lower[i]!, z0], d: V3 = [...lower[k]!, z0]
    const face: V3[] = upper ? [a, d, [...upper[k]!, z1], [...upper[i]!, z1]] : [a, d, [...at, z1]]
    b.polygon(inside ? face.reverse() : face, c)
  }
}

/** Cone that sweeps up like a tent; at curve 0 it is straight. */
export function sweep(b: MeshBuffer, at: Pt, r: number, z0: number, z1: number, sides: number, c: Rgb, curve: number, phase = 0): void {
  const ts = curve > 0.02 ? [0, 0.12, 0.3, 0.58, 1] : [0, 1], wide = (t: number) => (t === 1 ? 0 : r * (1 - t) ** (1 + curve * 1.3))
  for (let i = 0; i + 1 < ts.length; i++) frustum(b, at, wide(ts[i]!), z0 + (z1 - z0) * ts[i]!, wide(ts[i + 1]!), z0 + (z1 - z0) * ts[i + 1]!, sides, c, phase)
}

const VAULTS = {
  half: [[1, 0], [0.97, 0.22], [0.87, 0.46], [0.68, 0.68], [0.4, 0.86], [0, 0.96]],
  pointed: [[1, 0], [1.02, 0.22], [0.94, 0.5], [0.74, 0.78], [0.4, 1.04], [0, 1.28]],
  onion: [[0.9, 0], [1.1, 0.26], [1.12, 0.52], [0.9, 0.84], [0.48, 1.14], [0.17, 1.42], [0, 1.78]],
} as const
export type Vault = keyof typeof VAULTS

/** Dome over a circle; returns the height of its top. */
export function vault(b: MeshBuffer, at: Pt, r: number, z: number, shape: Vault, c: Rgb, sides = 14, phase = 0): number {
  const p = VAULTS[shape], last = p.length - 1, first = b.vertexCount
  // Normals follow the curve, so the light runs smoothly over few faces.
  p.forEach(([x, h], i) => {
    const a = p[Math.max(0, i - 1)]!, d = p[Math.min(last, i + 1)]!, l = Math.hypot(d[1] - a[1], d[0] - a[0]), out = i === last ? 0 : (d[1] - a[1]) / l, up = i === last ? 1 : (a[0] - d[0]) / l
    for (let k = 0; k <= sides; k++) { const t = phase + (k / sides) * Math.PI * 2, s = Math.sin(t), e = Math.cos(t); b.vertex([at[0] + e * x * r, at[1] + s * x * r, z + h * r], [e * out, s * out, up], (k / sides) * 6.28 * r, h * r, c) }
  })
  for (let i = 0; i < last; i++) for (let k = 0; k < sides; k++) { const q = first + i * (sides + 1) + k, w = q + sides + 1; if (i + 1 < last) b.triangle(q, q + 1, w + 1); b.triangle(q, i + 1 < last ? w + 1 : q + 1, w) }
  return z + p[last]![1] * r
}

/** Horizontal disc, or ring when `inner` is given. */
export function disc(b: MeshBuffer, at: Pt, r: number, z: number, sides: number, c: Rgb, phase = 0, inner = 0, down = false): void {
  const o = circle(at, r, sides, phase).map(([x, y]): V3 => [x, y, z])
  if (!inner) { b.polygon(down ? o.reverse() : o, c); return }
  const n = circle(at, inner, sides, phase).map(([x, y]): V3 => [x, y, z])
  o.forEach((p, i) => {
    const k = (i + 1) % sides, face = [p, o[k]!, n[k]!, n[i]!]
    b.polygon(down ? face.reverse() : face, c)
  })
}
