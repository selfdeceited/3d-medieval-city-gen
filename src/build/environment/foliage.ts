import { MeshBuffer, circle, mix, normalise, normalOf, type Rgb, type V3 } from '../../core/mesh.ts'
import { Rng } from '../../core/random.ts'

const BARK: Rgb = [112, 84, 60]

/** A round stem or branch between two points. */
export interface Limb { a: V3; b: V3; ra: number; rb: number; c: Rgb }
export interface Crown { at: V3; size: V3; dark: Rgb; light: Rgb; seed: number }
/** A model of a plant that remembers what it is made of, so that a finer one can be grown on the same bones. */
export class TreeBuffer extends MeshBuffer {
  readonly limbs: Limb[] = []
  readonly crowns: Crown[] = []
  readonly fruits: { at: V3; r: number; c: Rgb }[] = []
  readonly fronds: { at: V3; turn: number; rise: number; c: Rgb }[] = []
  readonly skirts: { r: number; z0: number; z1: number; c: Rgb }[] = []
  override beam(a: V3, b: V3, width: number, height: number, c: Rgb): void {
    this.limbs.push({ a, b, ra: (width + height) / 4, rb: (width + height) / 4, c })
    super.beam(a, b, width, height, c)
  }
  /** A stem that grows thinner. */
  taper(a: V3, b: V3, ra: number, rb: number, c: Rgb, sides = ra > 0.03 ? 6 : ra > 0.012 ? 4 : 3): void {
    this.limbs.push({ a, b, ra, rb, c })
    const d = normalise([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), x = normalise(Math.abs(d[2]) > 0.9 ? [d[2], 0, -d[0]] : [d[1], -d[0], 0]), y: V3 = [d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]]
    const at = (p: V3, r: number, i: number): V3 => { const q = (i / sides) * Math.PI * 2; return [0, 1, 2].map(k => p[k]! + (x[k]! * Math.cos(q) + y[k]! * Math.sin(q)) * r) as unknown as V3 }
    for (let i = 0; i < sides; i++) this.quad(at(a, ra, i), at(a, ra, i + 1), at(b, rb, i + 1), at(b, rb, i), c)
  }
  berry(at: V3, r: number, c: Rgb): void { fruit(this, at, r, c) }
}

export function trunk(b: TreeBuffer, r0: number, r1: number, h: number, sides: number, c: Rgb = BARK): void {
  b.limbs.push({ a: [0, 0, -0.06], b: [0, 0, h], ra: r0, rb: r1, c })
  const low = circle([0, 0], r0, sides), top = circle([0, 0], r1, sides)
  low.forEach((p, i) => { const k = (i + 1) % sides; b.quad([...p, -0.06], [...low[k]!, -0.06], [...top[k]!, h], [...top[i]!, h], c) })
}

/** Piece of a round stem. */
export function ringed(b: TreeBuffer, r0: number, z0: number, r1: number, z1: number, c: Rgb): void {
  b.limbs.push({ a: [0, 0, z0], b: [0, 0, z1], ra: r0, rb: r1, c })
  const low = circle([0, 0], r0, 6), top = circle([0, 0], r1, 6)
  low.forEach((p, i) => { const k = (i + 1) % 6; b.quad([...p, z0], [...low[k]!, z0], [...top[k]!, z1], [...top[i]!, z1], c) })
}

/** Drooping leaf of a palm, seen from both sides. */
export function frond(b: TreeBuffer, at: V3, turn: number, rise: number, c: Rgb): void {
  b.fronds.push({ at, turn, rise, c })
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
export function skirt(b: TreeBuffer, r: number, z0: number, z1: number, turn: number, c: Rgb): void {
  b.skirts.push({ r, z0, z1, c })
  const n = 9, hem = Array.from({ length: n }, (_, i): V3 => { const a = turn + (i / n) * Math.PI * 2, k = i % 3 === 1 ? 0.82 : 1; return [Math.cos(a) * r * k, Math.sin(a) * r * k, z0 + (1 - k) * 0.25] })
  hem.forEach((p, i) => { const q = hem[(i + 1) % n]!; soft(b, [p, q, [0, 0, z1]], [0, 0, z0], [c, c, mix(c, [150, 180, 110], 0.35)], 0.45) })
  b.polygon(hem.slice().reverse(), mix(c, [20, 30, 20], 0.45))
}

const GOLD = (1 + Math.sqrt(5)) / 2
/** Corners on the unit ball and faces of an icosahedron. */
export const ICOSA = {
  points: ([[-1, GOLD, 0], [1, GOLD, 0], [-1, -GOLD, 0], [1, -GOLD, 0], [0, -1, GOLD], [0, 1, GOLD], [0, -1, -GOLD], [0, 1, -GOLD], [GOLD, 0, -1], [GOLD, 0, 1], [-GOLD, 0, -1], [-GOLD, 0, 1]] as V3[]).map(normalise),
  faces: [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]] as V3[],
}
/** Where a point of the unit ball lies on a crown: every crown has bumps of its own. */
export function lumpOf({ at, size, seed }: Pick<Crown, 'at' | 'size' | 'seed'>, p: V3): V3 {
  const k = 1 + new Rng(seed, p[0] * 997, p[1] * 997, p[2] * 997).range(-0.13, 0.13)
  return [at[0] + p[0] * size[0] * k, at[1] + p[1] * size[1] * k, at[2] + p[2] * size[2] * k]
}

/** Lumpy ball: an icosahedron, optionally split once. */
export function blob(b: TreeBuffer, at: V3, size: V3, splits: 0 | 1, seed: number, dark: Rgb, light: Rgb): void {
  b.crowns.push({ at, size, dark, light, seed })
  let faces = ICOSA.faces.map(f => f.map(i => ICOSA.points[i]!))
  if (splits) faces = faces.flatMap(([p, q, r]) => {
    const m = (a: V3, c: V3) => normalise([a[0] + c[0], a[1] + c[1], a[2] + c[2]]), a = m(p!, q!), c = m(q!, r!), d = m(r!, p!)
    return [[p!, a, d], [a, q!, c], [d, c, r!], [a, c, d]]
  })
  const lump = (p: V3): V3 => lumpOf({ at, size, seed }, p)
  for (const f of faces) soft(b, f.map(lump), at, f.map(p => mix(dark, light, Math.max(0, Math.min(1, p[2] * 0.6 + 0.45)))), 0.55)
}

/** Triangle whose normals lean towards the crown's round shape, so facets read as foliage and not as crystal. */
export function soft(b: MeshBuffer, f: readonly V3[], centre: V3, colours: readonly Rgb[], round: number): void {
  const n = normalOf(f)
  if (!n) return
  const ids = f.map((p, i) => {
    const o = normalise([p[0] - centre[0], p[1] - centre[1], p[2] - centre[2]])
    return b.vertex(p, normalise([0, 1, 2].map(k => n[k]! * (1 - round) + o[k]! * round) as unknown as V3), p[0], p[1], colours[i]!)
  })
  b.triangle(ids[0]!, ids[1]!, ids[2]!)
}

/** Fruits, berries or blossoms spread over a crown. */
export function fruits(b: TreeBuffer, at: V3, size: V3, n: number, r: number, seed: number, c: Rgb, other: Rgb = c): void {
  for (let i = 0; i < n; i++) {
    const q = new Rng(seed, i), a = i * 2.4 + q.range(-0.3, 0.3), z = 0.75 - (i / n) * 1.35, w = Math.sqrt(Math.max(0, 1 - z * z)), p: V3 = [at[0] + Math.cos(a) * w * size[0] * 0.96, at[1] + Math.sin(a) * w * size[1] * 0.96, at[2] + z * size[2] * 0.96], k = mix(c, other, q.next())
    fruit(b, p, r, k)
  }
}

function fruit(b: TreeBuffer, p: V3, r: number, k: Rgb): void {
    b.fruits.push({ at: p, r, c: k })
    const [e, f, g, h, up, low] = [[r, 0, 0], [0, r, 0], [-r, 0, 0], [0, -r, 0], [0, 0, r], [0, 0, -r]].map((d): V3 => [p[0] + d[0]!, p[1] + d[1]!, p[2] + d[2]!]) as [V3, V3, V3, V3, V3, V3]
    for (const [s, t] of [[e, f], [f, g], [g, h], [h, e]] as const) { soft(b, [s, t, up], p, [k, k, mix(k, [255, 255, 255], 0.18)], 0.7); soft(b, [t, s, low], p, [k, k, mix(k, [20, 20, 20], 0.25)], 0.7) }
}
