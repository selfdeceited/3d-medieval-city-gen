import type { Pt } from '../../core/geom.ts'
import { MeshBuffer, normalise, shade, type MeshArrays, type Rgb, type V3 } from '../../core/mesh.ts'
import { disc, Frame, frustum } from '../environment/frame.ts'
import { IRON, TIMBER, TIMBER_DARK } from '../environment/palette.ts'

/** Texture coordinates that tell the material not to use the wood grain, and to glow at night. */
export const PLAIN = -200, GLOW = -400
/** Cloth that hangs free: no grain, and the second coordinate is the length below the line, metres. */
export const CLOTH = -280

/** Draws one thing around the origin: x is its front, y runs along the wall behind it, z = 0 is the ground. Wood grain by default. */
export class Kit {
  private readonly b = new MeshBuffer()
  private readonly marks: [from: number, to: number, mode: number][] = []
  private f = new Frame([0, 0], [1, 0])

  /** Everything drawn inside has no wood grain: cloth, metal, stone, hay. */
  plain(draw: () => void): void { this.marked(PLAIN, draw) }
  glow(draw: () => void): void { this.marked(GLOW, draw) }
  /** Everything drawn inside hangs from the height `top` and moves in the wind. */
  hang(top: number, draw: () => void): void { const from = this.b.vertexCount; draw(); this.hung.push([from, this.b.vertexCount, top]) }
  private readonly hung: [from: number, to: number, top: number][] = []
  private marked(mode: number, draw: () => void): void { const from = this.b.vertexCount; draw(); this.marks.push([from, this.b.vertexCount, mode]) }

  /** Hands the bare mesh to a builder that knows nothing of kits. Wood keeps its grain. */
  raw(kind: 'wood' | 'plain' | 'glow', draw: (b: MeshBuffer) => void): void { if (kind === 'wood') draw(this.b); else this.marked(kind === 'glow' ? GLOW : PLAIN, () => draw(this.b)) }

  /** Draws in axes moved and turned within the current ones. */
  at(x: number, y: number, turn: number, draw: () => void): void {
    const f = this.f, c = Math.cos(turn), s = Math.sin(turn)
    this.f = new Frame(f.pt(x, y), [f.dir[0] * c - f.dir[1] * s, f.dir[1] * c + f.dir[0] * s])
    draw()
    this.f = f
  }

  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: Rgb, bottom = false): void { this.f.box(this.b, x0, x1, y0, y1, z0, z1, c, bottom) }
  beam(a: V3, b: V3, w: number, c: Rgb = TIMBER, h = w): void { this.f.beam(this.b, a, b, w, h, c) }
  /** Upright cone or cylinder with a lid. */
  tube(x: number, y: number, r0: number, z0: number, r1: number, z1: number, c: Rgb, n = 8, lid: Rgb | null = c): void {
    frustum(this.b, this.f.pt(x, y), r0, z0, r1, z1, n, c)
    if (lid && r1 > 0.01) disc(this.b, this.f.pt(x, y), r1, z1, n, lid)
  }
  /** Inner side of a vessel with what is in it. */
  hollow(x: number, y: number, r: number, z0: number, z1: number, inside: Rgb, fill: Rgb, n = 8): void {
    frustum(this.b, this.f.pt(x, y), r, z0, r, z1, n, inside, 0, true); disc(this.b, this.f.pt(x, y), r, z0, n, fill)
  }
  rim(x: number, y: number, r: number, inner: number, z: number, c: Rgb, n = 8): void { disc(this.b, this.f.pt(x, y), r, z, n, c, 0, inner) }
  /** Round bar between any two points. */
  bar(a: V3, b: V3, r0: number, r1: number, c: Rgb, n = 7, ends: Rgb | null = c): void {
    const d = normalise([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), side: V3 = Math.hypot(d[0], d[1]) > 1e-3 ? normalise([-d[1], d[0], 0]) : [1, 0, 0]
    const up: V3 = [d[1] * side[2] - d[2] * side[1], d[2] * side[0] - d[0] * side[2], d[0] * side[1] - d[1] * side[0]]
    const ring = (p: V3, r: number) => Array.from({ length: n }, (_, i): V3 => { const t = (i / n) * Math.PI * 2, s = Math.cos(t) * r, u = Math.sin(t) * r; return [p[0] + side[0] * s + up[0] * u, p[1] + side[1] * s + up[1] * u, p[2] + side[2] * s + up[2] * u] })
    const A = ring(a, r0), B = ring(b, r1)
    for (let i = 0; i < n; i++) { const k = (i + 1) % n; this.poly([A[i]!, A[k]!, B[k]!, B[i]!], c) }
    if (ends) { this.poly(B, ends); this.poly(A.slice().reverse(), ends) }
  }
  poly(pts: readonly V3[], c: Rgb): void { this.f.poly(this.b, pts, c) }
  /** Cloth: seen from both sides. */
  sheet(pts: readonly V3[], c: Rgb): void { this.plain(() => { this.poly(pts, c); this.poly(pts.slice().reverse(), shade(c, 0.9)) }) }

  // ---- parts used by many things ----

  /** Spoked wheel standing in the plane of x and z. */
  wheel(x: number, y: number, r: number, z = r, width = 0.09, c: Rgb = TIMBER): void {
    const p = (a: number, k: number): V3 => [x + Math.cos(a) * r * k, y, z + Math.sin(a) * r * k], n = 9
    for (let i = 0; i < n; i++) this.beam(p((i / n) * 6.2832, 0.93), p(((i + 1) / n) * 6.2832, 0.93), width, c, r * 0.13)
    for (let i = 0; i < 3; i++) this.beam(p((i / 3) * Math.PI, 0.9), p((i / 3) * Math.PI + Math.PI, 0.9), width * 0.6, shade(c, 0.85), r * 0.1)
    this.bar([x, y - width, z], [x, y + width, z], r * 0.16, r * 0.16, TIMBER_DARK, 6)
  }
  barrel(x: number, y: number, z = 0, k = 1, top?: Rgb): void {
    const c = shade(TIMBER, 1.12)
    this.tube(x, y, 0.29 * k, z, 0.37 * k, z + 0.46 * k, c, 9, null); this.tube(x, y, 0.37 * k, z + 0.46 * k, 0.29 * k, z + 0.92 * k, c, 9, top ? null : shade(c, 0.78))
    if (top) this.plain(() => this.rim(x, y, 0.29 * k, 0, z + 0.9 * k, top, 9))
    this.plain(() => { for (const h of [0.2, 0.66]) this.tube(x, y, 0.345 * k + 0.008, z + h * k, 0.345 * k + 0.008, z + (h + 0.07) * k, IRON, 9, null) })
  }
  /** Barrel on its side along y. */
  cask(x: number, y: number, z: number, r: number, length: number): void {
    const c = shade(TIMBER, 1.12), h = length / 2, end = shade(c, 0.78)
    this.bar([x, y - h, z], [x, y, z], r * 0.8, r, c, 9, end); this.bar([x, y, z], [x, y + h, z], r, r * 0.8, c, 9, end)
    this.plain(() => { for (const s of [-0.55, 0.55]) this.bar([x, y + s * h - 0.035, z], [x, y + s * h + 0.035, z], r * 0.93, r * 0.93, IRON, 9, null) })
  }
  crate(x: number, y: number, z: number, w: number, h = w * 0.8, turn = 0, c: Rgb = shade(TIMBER, 1.3)): void {
    this.at(x, y, turn, () => {
      const k = w / 2, t = 0.045, d = shade(c, 0.78)
      this.box(-k + t, k - t, -k + t, k - t, z, z + h, c)
      for (const s of [z, z + h - 0.1]) for (const o of [-1, 1]) { this.box(o > 0 ? k - t : -k, o > 0 ? k : -k + t, -k, k, s, s + 0.1, d, true); this.box(-k + t, k - t, o > 0 ? k - t : -k, o > 0 ? k : -k + t, s, s + 0.1, d, true) }
      for (const a of [-1, 1]) for (const b of [-1, 1]) this.box(a > 0 ? k - t : -k, a > 0 ? k : -k + t, b > 0 ? k - 0.1 : -k, b > 0 ? k : -k + 0.1, z + 0.1, z + h - 0.1, d)
    })
  }
  sack(x: number, y: number, z = 0, k = 1, c: Rgb = [214, 198, 160]): void {
    this.plain(() => { this.tube(x, y, 0.25 * k, z, 0.3 * k, z + 0.28 * k, c, 7, null); this.tube(x, y, 0.3 * k, z + 0.28 * k, 0.11 * k, z + 0.62 * k, c, 7, null); this.tube(x, y, 0.08 * k, z + 0.6 * k, 0.15 * k, z + 0.76 * k, shade(c, 0.84), 7) })
  }
  basket(x: number, y: number, r: number, h: number, fill: Rgb | null, z = 0): void {
    const c: Rgb = [172, 132, 82]
    this.tube(x, y, r * 0.78, z, r, z + h, c, 9, null)
    if (fill) this.plain(() => { this.tube(x, y, r * 0.95, z + h - 0.02, r * 0.3, z + h + r * 0.42, fill, 7) }); else this.hollow(x, y, r * 0.92, z + 0.08, z + h, shade(c, 0.6), shade(c, 0.5), 9)
  }
  /** Rough heap. */
  heap(x: number, y: number, r: number, h: number, c: Rgb, n = 9): void { this.plain(() => { this.tube(x, y, r, -0.1, r * 0.72, h * 0.55, c, n, null); this.tube(x, y, r * 0.72, h * 0.55, r * 0.16, h, shade(c, 1.07), n) }) }
  roof(x: number, y: number, z: number, h: number, c: Rgb): void {
    // Ridge along y.
    for (const s of [1, -1]) { const p: V3[] = [[s * x, -y * s, z], [s * x, y * s, z], [0, y * s, z + h], [0, -y * s, z + h]]; this.poly(p, c); this.poly(p.map(([a, b, e]): V3 => [a, b, e - 0.06]).reverse(), shade(c, 0.6)) }
  }

  finish(): MeshArrays {
    const m = this.b.finish()
    for (const [from, to, mode] of this.marks) for (let i = from; i < to; i++) if (m.uvs[i * 2]! > PLAIN / 2) m.uvs[i * 2] = m.uvs[i * 2 + 1] = mode
    for (const [from, to, top] of this.hung) for (let i = from; i < to; i++) { m.uvs[i * 2] = CLOTH; m.uvs[i * 2 + 1] = Math.max(0, top - m.positions[i * 3 + 2]!) }
    return m
  }
}
export type { Pt }
