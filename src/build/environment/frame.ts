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
