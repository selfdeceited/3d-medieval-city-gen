import earcut from 'earcut'
import { outward, unit, type Pt, type Ring } from './geom.ts'

/**
 * Model space is the map plane with z up: x east, y north, z height, metres.
 * The scene root rotates it to y-up, so builders never deal with that.
 * Triangles are counter-clockwise seen from outside. UVs are in metres.
 */
export type V3 = readonly [number, number, number]
export type Rgb = readonly [number, number, number]

/** Every id maps to one scene material. Colour comes from the vertices; the texture only adds grain. */
export type MaterialId =
  | 'plaster' | 'masonry' | 'planks' | 'timber' | 'logs'
  | 'tile' | 'slate' | 'thatch' | 'shingle' | 'turf'
  | 'glass' | 'metal' | 'paving' | 'soil' | 'brick'
  /** Shines in its own colour. u = phase and v = height of its slow bobbing, metres. */
  | 'glow'

/** `detail` is hidden when the camera is far: windows, beams, doors, small trim. Everything that shapes the silhouette is `base`. */
export type Layer = 'base' | 'detail'

export const CELL = 240

/** Map cell of an object: everything standing in one cell is drawn, culled and rebuilt together. */
export const cellOf = (p: Pt): string => `${Math.floor(p[0] / CELL)},${Math.floor(p[1] / CELL)}`

export class MeshBuffer {
  private pos = new Float32Array(3072)
  private nor = new Int8Array(3072)
  private uvs = new Float32Array(2048)
  private col = new Uint8Array(3072)
  private idx = new Uint32Array(3072)
  vertexCount = 0
  indexCount = 0

  vertex(p: V3, n: V3, u: number, v: number, c: Rgb): number {
    const i = this.vertexCount++, k = i * 3
    if (k + 3 > this.pos.length) {
      this.pos = grow(this.pos); this.nor = grow(this.nor); this.uvs = grow(this.uvs); this.col = grow(this.col)
    }
    this.pos[k] = p[0]; this.pos[k + 1] = p[1]; this.pos[k + 2] = p[2]
    this.nor[k] = n[0] * 127; this.nor[k + 1] = n[1] * 127; this.nor[k + 2] = n[2] * 127
    this.uvs[i * 2] = u; this.uvs[i * 2 + 1] = v
    this.col[k] = c[0]; this.col[k + 1] = c[1]; this.col[k + 2] = c[2]
    return i
  }

  triangle(a: number, b: number, c: number): void {
    if (this.indexCount + 3 > this.idx.length) this.idx = grow(this.idx)
    this.idx[this.indexCount++] = a; this.idx[this.indexCount++] = b; this.idx[this.indexCount++] = c
  }

  /** Gives all vertices from one on the same texture coordinates; see the material `glow`. */
  mark(from: number, u: number, v: number): void { for (let i = from; i < this.vertexCount; i++) { this.uvs[i * 2] = u; this.uvs[i * 2 + 1] = v } }

  /** Planar polygon with a flat normal. `u` is the texture's horizontal direction; default: horizontal within the plane. */
  polygon(pts: readonly V3[], c: Rgb, uDir?: V3): void {
    const n = normalOf(pts)
    if (!n) return
    const h = Math.hypot(n[0], n[1])
    const u: V3 = uDir ?? (h > 0.01 ? [-n[1] / h, n[0] / h, 0] : [1, 0, 0])
    const v: V3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]]
    const base = this.vertexCount
    const flat: number[] = []
    for (const p of pts) {
      const s = p[0] * u[0] + p[1] * u[1] + p[2] * u[2], t = p[0] * v[0] + p[1] * v[1] + p[2] * v[2]
      this.vertex(p, n, s, t, c)
      flat.push(s, t)
    }
    if (pts.length === 3) this.triangle(base, base + 1, base + 2)
    else {
      const t = earcut(flat)
      // (u, v, n) is right-handed, so the winding of the input is kept.
      for (let i = 0; i < t.length; i += 3) {
        const [a, b, d] = [t[i]!, t[i + 1]!, t[i + 2]!]
        const area = (flat[b * 2]! - flat[a * 2]!) * (flat[d * 2 + 1]! - flat[a * 2 + 1]!) - (flat[d * 2]! - flat[a * 2]!) * (flat[b * 2 + 1]! - flat[a * 2 + 1]!)
        if (area >= 0) this.triangle(base + a, base + b, base + d); else this.triangle(base + a, base + d, base + b)
      }
    }
  }

  quad(a: V3, b: V3, c: V3, d: V3, colour: Rgb, uDir?: V3): void { this.polygon([a, b, c, d], colour, uDir) }

  /** Vertical wall from a to b, seen from the right-hand side of a -> b. */
  wall(a: Pt, b: Pt, z0: number, z1: number, c: Rgb): void {
    if (z1 - z0 < 1e-3) return
    this.quad([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1], c)
  }

  /** Vertical extrusion of a counter-clockwise ring. */
  prism(ring: Ring, z0: number, z1: number, c: Rgb, cap: { top?: boolean; bottom?: boolean } = { top: true }): void {
    ring.forEach((a, i) => this.wall(a, ring[(i + 1) % ring.length]!, z0, z1, c))
    if (cap.top) this.polygon(ring.map(([x, y]): V3 => [x, y, z1]), c)
    if (cap.bottom) this.polygon(ring.map(([x, y]): V3 => [x, y, z0]).reverse(), c)
  }

  /** Box centred on `at` in plan, standing on z0; `dir` is the direction of its length. */
  box(at: Pt, dir: Pt, length: number, width: number, z0: number, z1: number, c: Rgb, cap?: { top?: boolean; bottom?: boolean }): void {
    this.prism(rectangle(at, dir, length, width), z0, z1, c, cap)
  }

  /** Straight beam with a rectangular section between two points in space. */
  beam(a: V3, b: V3, width: number, height: number, c: Rgb): void {
    const d = normalise([b[0] - a[0], b[1] - a[1], b[2] - a[2]])
    const side: V3 = Math.hypot(d[0], d[1]) > 1e-3 ? normalise([-d[1], d[0], 0]) : [1, 0, 0]
    const up: V3 = [d[1] * side[2] - d[2] * side[1], d[2] * side[0] - d[0] * side[2], d[0] * side[1] - d[1] * side[0]]
    const at = (p: V3, s: number, t: number): V3 => [0, 1, 2].map(k => p[k]! + side[k]! * s * (width / 2) + up[k]! * t * (height / 2)) as unknown as V3
    const [a0, a1, a2, a3] = [at(a, -1, -1), at(a, 1, -1), at(a, 1, 1), at(a, -1, 1)]
    const [b0, b1, b2, b3] = [at(b, -1, -1), at(b, 1, -1), at(b, 1, 1), at(b, -1, 1)]
    for (const f of [[a0, a1, b1, b0], [a1, a2, b2, b1], [a2, a3, b3, b2], [a3, a0, b0, b3], [a3, a2, a1, a0], [b0, b1, b2, b3]] as V3[][]) this.polygon(f, c)
  }

  finish(): MeshArrays {
    const n = this.vertexCount * 3
    return {
      positions: this.pos.slice(0, n), normals: this.nor.slice(0, n), colours: this.col.slice(0, n),
      uvs: this.uvs.slice(0, this.vertexCount * 2), indices: this.idx.slice(0, this.indexCount),
    }
  }
}

function grow<T extends Float32Array | Int8Array | Uint8Array | Uint32Array>(a: T): T {
  const b = new (a.constructor as new (n: number) => T)(a.length * 2)
  b.set(a as never)
  return b
}

export interface MeshArrays {
  positions: Float32Array
  /** Normalised signed bytes. */
  normals: Int8Array
  uvs: Float32Array
  /** sRGB bytes from the builders; the worker turns them into linear 16-bit values for the scene. */
  colours: Uint8Array | Uint16Array
  indices: Uint32Array
}

export interface MeshPart extends MeshArrays { material: MaterialId; layer: Layer; cell: string }

/** Something that turns: `at` is on its axle, `axis` lies level. Its parts are drawn around `at`. */
export interface Wheel { at: V3; axis: Pt; parts: MeshPart[] }

/** What parts a stream: a line through its middle from one face to the other, and half of its width. */
export interface Pier { from: Pt; to: Pt; half: number; /** Foams so much more than a plain pier in the same water. */ stir?: number }

/** Fire of a lighthouse: the middle of its lamp room and the radius of that room. */
export interface Beacon { at: V3; room: number }

/** Collects geometry of the whole city, split by material, layer and map cell for culling. */
export class MeshSink {
  private readonly parts: Map<string, { material: MaterialId; layer: Layer; cell: string; buffer: MeshBuffer }>
  private readonly swapped: Partial<Record<MaterialId, MaterialId>>
  /** What moves by itself, apart from the rest. */
  readonly wheels: Wheel[]
  readonly piers: Pier[]
  readonly beacons: Beacon[]
  constructor(of?: MeshSink, swapped: Partial<Record<MaterialId, MaterialId>> = {}) { this.parts = of?.parts ?? new Map(); this.wheels = of?.wheels ?? []; this.piers = of?.piers ?? []; this.beacons = of?.beacons ?? []; this.swapped = swapped }

  /** The same collection, where one material takes the place of another. */
  swap(from: MaterialId, to: MaterialId): MeshSink { return new MeshSink(this, { ...this.swapped, [from]: to }) }

  /** Buffer for an object standing at p. Use the same p for the whole object. */
  get(id: MaterialId, layer: Layer, p: Pt): MeshBuffer {
    const material = this.swapped[id] ?? id, cell = cellOf(p), key = `${material}|${layer}|${cell}`
    let part = this.parts.get(key)
    if (!part) this.parts.set(key, (part = { material, layer, cell, buffer: new MeshBuffer() }))
    return part.buffer
  }

  finish(): MeshPart[] {
    return [...this.parts.values()].filter(p => p.buffer.indexCount > 0)
      .map(({ material, layer, cell, buffer }) => ({ material, layer, cell, ...buffer.finish() }))
  }
}

export function normalise(a: V3): V3 {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}

/** Newell normal; null for degenerate polygons. */
export function normalOf(pts: readonly V3[]): V3 | null {
  let x = 0, y = 0, z = 0
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!, b = pts[(i + 1) % pts.length]!
    x += (a[1] - b[1]) * (a[2] + b[2])
    y += (a[2] - b[2]) * (a[0] + b[0])
    z += (a[0] - b[0]) * (a[1] + b[1])
  }
  const l = Math.hypot(x, y, z)
  return l > 1e-6 ? [x / l, y / l, z / l] : null
}

export function rectangle(at: Pt, dir: Pt, length: number, width: number): Ring {
  const d = unit(dir), l = length / 2, w = width / 2, n: Pt = [-d[1], d[0]]
  const p = (s: number, t: number): Pt => [at[0] + d[0] * l * s + n[0] * w * t, at[1] + d[1] * l * s + n[1] * w * t]
  return [p(-1, -1), p(1, -1), p(1, 1), p(-1, 1)]
}

export function circle(at: Pt, radius: number, sides: number, phase = 0): Ring {
  return Array.from({ length: sides }, (_, i): Pt => {
    const a = phase + (i / sides) * Math.PI * 2
    return [at[0] + Math.cos(a) * radius, at[1] + Math.sin(a) * radius]
  })
}

/** Moves every edge outwards by its own distance (negative = inwards). Mitres are limited to keep sharp corners sane. */
export function offsetRing(ring: Ring, by: (edge: number) => number): Ring {
  return ring.map((p, i): Pt => {
    const k = (i + ring.length - 1) % ring.length
    const n0 = outward(ring[k]!, p), n1 = outward(p, ring[(i + 1) % ring.length]!), d0 = by(k), d1 = by(i)
    const det = n0[0] * n1[1] - n0[1] * n1[0]
    if (Math.abs(det) < 0.05) return [p[0] + ((n0[0] + n1[0]) * (d0 + d1)) / 4, p[1] + ((n0[1] + n1[1]) * (d0 + d1)) / 4]
    const x = (d0 * n1[1] - d1 * n0[1]) / det, y = (d1 * n0[0] - d0 * n1[0]) / det, l = Math.hypot(x, y)
    const max = Math.max(Math.abs(d0), Math.abs(d1)) * 2.5, k2 = l > max ? max / l : 1
    return [p[0] + x * k2, p[1] + y * k2]
  })
}

export function rgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16)
  return [n >> 16, (n >> 8) & 255, n & 255]
}

/** Scales brightness; 1 keeps the colour. */
export const shade = (c: Rgb, k: number): Rgb => [0, 1, 2].map(i => Math.max(0, Math.min(255, Math.round(c[i]! * k)))) as unknown as Rgb
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map(i => Math.round(a[i]! + (b[i]! - a[i]!) * t)) as unknown as Rgb

/** The scene makes warm glass glow at night, so pick one of these per window. */
export const GLASS_LIT: Rgb = [104, 82, 50]
export const GLASS_DARK: Rgb = [44, 56, 68]
/** The inside of a shop: wide, so it glows far weaker than a window. */
export const GLASS_SHOP: Rgb = [60, 45, 27]
/** Lit glass at a place of its own: the green differs so little that no eye sees it, yet the scene reads from it how bright this window is and when it flickers. */
export const litGlass = (x: number, y: number, z: number): Rgb => { const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return [GLASS_LIT[0], 78 + Math.floor((h - Math.floor(h)) * 9), GLASS_LIT[2]] }
