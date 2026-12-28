import type { Door } from '../../core/foundry.ts'
import { dist, outward, unit, sub, type Pt, type Ring } from '../../core/geom.ts'
import { normalise, type MaterialId, type MeshBuffer, type MeshSink, type Rgb, type V3 } from '../../core/mesh.ts'

/** Buffers of one building: all its geometry goes to the same map cell. */
export class Brush {
  private readonly bases: Partial<Record<MaterialId, MeshBuffer>> = {}
  private readonly details: Partial<Record<MaterialId, MeshBuffer>> = {}
  /** Mouths of the chimneys. */
  readonly smoke: V3[] = []
  /** The great door of a big building. */
  door: Door | null = null
  /** Height of the paved ward of a castle; its walls go on below. */
  deck: number | null = null
  private readonly sink: MeshSink
  private readonly home: Pt
  constructor(sink: MeshSink, home: Pt) { this.sink = sink; this.home = home }
  /** The same building with a material that the masonry of the city does not replace. */
  pure(m: MaterialId): Brush { return new Brush(this.sink.swap(m, m), this.home) }
  base(m: MaterialId): MeshBuffer { return (this.bases[m] ??= this.sink.get(m, 'base', this.home)) }
  detail(m: MaterialId): MeshBuffer { return (this.details[m] ??= this.sink.get(m, 'detail', this.home)) }
}

/** Vertical wall plane: x runs along the edge, z is the absolute height, `off` points out of the wall. */
export interface Facade { a: Pt; d: Pt; n: Pt; len: number }

export function facade(ring: Ring, i: number): Facade {
  const a = ring[i]!, b = ring[(i + 1) % ring.length]!
  return { a, d: unit(sub(b, a)), n: outward(a, b), len: dist(a, b) }
}

export const point = (f: Facade, x: number, z: number, off = 0): V3 => [f.a[0] + f.d[0] * x + f.n[0] * off, f.a[1] + f.d[1] * x + f.n[1] * off, z]
export const plan = (f: Facade, x: number, off = 0): Pt => [f.a[0] + f.d[0] * x + f.n[0] * off, f.a[1] + f.d[1] * x + f.n[1] * off]

/** Upright rectangle on a facade. Skips the triangulation that MeshBuffer.polygon would do. */
export function panel(m: MeshBuffer, f: Facade, x0: number, x1: number, z0: number, z1: number, off: number, c: Rgb): void {
  if (z1 - z0 < 1e-3 || x1 - x0 < 1e-3) return
  const n: V3 = [f.n[0], f.n[1], 0], u = f.a[0] * f.d[0] + f.a[1] * f.d[1]
  const a = m.vertex(point(f, x0, z0, off), n, u + x0, z0, c)
  m.vertex(point(f, x1, z0, off), n, u + x1, z0, c)
  m.vertex(point(f, x1, z1, off), n, u + x1, z1, c)
  m.vertex(point(f, x0, z1, off), n, u + x0, z1, c)
  m.triangle(a, a + 1, a + 2)
  m.triangle(a, a + 2, a + 3)
}

/** Flat beam on a facade; the wood grain follows its length. */
export function strip(m: MeshBuffer, f: Facade, x0: number, z0: number, x1: number, z1: number, width: number, off: number, c: Rgb): void {
  const l = Math.hypot(x1 - x0, z1 - z0)
  if (l < 0.05) return
  const px = (-(z1 - z0) / l) * (width / 2), pz = ((x1 - x0) / l) * (width / 2), n: V3 = [f.n[0], f.n[1], 0], u = x0 * 0.7 + z0
  const a = m.vertex(point(f, x0 - px, z0 - pz, off), n, u, 0, c)
  m.vertex(point(f, x1 - px, z1 - pz, off), n, u + l, 0, c)
  m.vertex(point(f, x1 + px, z1 + pz, off), n, u + l, width, c)
  m.vertex(point(f, x0 + px, z0 + pz, off), n, u, width, c)
  m.triangle(a, a + 1, a + 2)
  m.triangle(a, a + 2, a + 3)
}

/** Any four-cornered face, slightly twisted ones included; corners run counter-clockwise seen from the front. */
export function plate(m: MeshBuffer, a: V3, b: V3, c: V3, d: V3, colour: Rgb, along?: V3): void {
  const e: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], g: V3 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], h: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
  const p: V3 = [e[0] + h[0], e[1] + h[1], e[2] + h[2]], q: V3 = [g[0] + h[0], g[1] + h[1], g[2] + h[2]]
  const n = normalise([p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]])
  const u = along ?? normalise(Math.hypot(e[0], e[1], e[2]) > 1e-4 ? e : [c[0] - d[0], c[1] - d[1], c[2] - d[2]])
  const v: V3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]]
  const at = (r: V3) => m.vertex(r, n, r[0] * u[0] + r[1] * u[1] + r[2] * u[2], r[0] * v[0] + r[1] * v[1] + r[2] * v[2], colour)
  const i = at(a)
  at(b); at(c); at(d)
  m.triangle(i, i + 1, i + 2)
  m.triangle(i, i + 2, i + 3)
}

/** Upright walls around a closed outline, without a cap. `lower` shortens single walls at the top. */
export function walls(m: MeshBuffer, ring: Ring, z0: number, z1: number, c: Rgb, lower: (edge: number) => number = () => 0): void {
  for (let i = 0; i < ring.length; i++) { const f = facade(ring, i); panel(m, f, 0, f.len, z0, z1 - lower(i), 0, c) }
}

/** Box standing against a facade; the hidden back face is left out. */
export function block(m: MeshBuffer, f: Facade, x0: number, x1: number, z0: number, z1: number, depth: number, c: Rgb, bottom = false, from = 0): void {
  const p = (x: number, z: number, o: number) => point(f, x, z, o)
  plate(m, p(x0, z0, depth), p(x1, z0, depth), p(x1, z1, depth), p(x0, z1, depth), c)
  plate(m, p(x0, z0, from), p(x0, z0, depth), p(x0, z1, depth), p(x0, z1, from), c)
  plate(m, p(x1, z0, depth), p(x1, z0, from), p(x1, z1, from), p(x1, z1, depth), c)
  plate(m, p(x0, z1, depth), p(x1, z1, depth), p(x1, z1, from), p(x0, z1, from), c)
  if (bottom) plate(m, p(x0, z0, from), p(x1, z0, from), p(x1, z0, depth), p(x0, z0, depth), c)
}
