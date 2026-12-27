import type { City } from '../../core/city.ts'
import { add, dist, scale, type Pt } from '../../core/geom.ts'
import { grown, LOOKS } from '../../core/fantasy.ts'
import type { Ground } from '../../core/ground.ts'
import { circle, mix, rgb, shade, type MeshSink, type Rgb, type V3 } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import { Rng } from '../../core/random.ts'
import type { TreeBatch } from '../result.ts'
import { disc, Frame, frustum, sweep } from './frame.ts'
import { crystal, RUNES, shining } from './glow.ts'
import type { Obstacles } from './obstacles.ts'
import { wallColours } from './palette.ts'
import type { Post } from './trees.ts'

/** Parts of a wonder that stand on one spot. */
interface Spot { at: Pt; z: number; low: number; sink: MeshSink; stone: Rgb; light: Rgb; metal: Rgb; r: Rng }

/** Things no ordinary city has. Nothing here moves when the degree grows: there is only more of it. */
export function buildWonders(city: City, ground: Ground, o: StyleOptions, sink: MeshSink, obstacles: Obstacles): { trees: TreeBatch[]; posts: Post[] } {
  const { kind, degree } = o.fantasy, trees: number[] = [], giants: number[] = [], posts: Post[] = []
  if (degree <= 0) return { trees: [], posts }
  const c = wallColours(o), look = LOOKS[kind], light = rgb(look.light), metal = rgb(look.metal)
  const spot = (at: Pt, reach: number, r: Rng): Spot => { const { min, max } = ground.range(circle(at, reach, 8)); return { at, z: max, low: min - 0.6, sink, stone: c.stone, light, metal, r } }

  const gates = city.circuits.filter(k => k.role === 'city').flatMap(k => k.gates)
  if (kind === 'dwarven' && degree > 0.45) for (const g of gates) {
    const f = new Frame(g.pos, g.dir), size = 9 + 11 * grown(degree, 0.45, 1), off = g.roadWidth / 2 + size * 0.28 + 1.5
    for (const s of [-1, 1]) {
      const at = f.pt(6 + size * 0.45, s * off)
      if (!ground.contains(...at) || obstacles.houseEdges.distance(at, size * 0.3) < size * 0.3 || !obstacles.dry(at, size * 0.25)) continue
      posts.push({ at, r: size * 0.35 })
      guardian(spot(at, size * 0.26, new Rng(o.seed, 91, Math.round(at[0]))), new Frame(at, g.dir), size)
    }
  }
  if (kind === 'elven' && degree > 0.4) {
    const e = city.extent, step = 44, share = 0.34 * grown(degree, 0.4, 1), town = city.houses.map(h => h.centre), reach = town.map(p => dist(p, city.centre)).sort((a, b) => a - b)[Math.floor(town.length * 0.95)] ?? 200
    let n = 0
    for (let x = e.minX; x < e.maxX; x += step) for (let y = e.minY; y < e.maxY; y += step) {
      const r = new Rng(o.seed, 92, n++), roll = r.next(), size = r.range(26, 38) * (0.8 + 0.35 * degree), far = r.next()
      // The oldest trees stand in and around the town. Several places are tried, for free ground is rare there.
      let at: Pt | null = null
      for (let k = 0; k < 9 && !at; k++) { const p: Pt = [x + r.range(0, step), y + r.range(0, step)]; if (ground.contains(...p) && obstacles.free(p, 2.6) && ground.slope(...p) < 0.6 && !obstacles.fields.find(p)) at = p }
      if (!at || roll >= share || far * reach * 2.4 < dist(at, city.centre) - reach * 0.7) continue
      posts.push({ at, r: 5 })
      giants.push(at[0], at[1], ground.height(...at) - 0.2, size, r.range(0, 6.28), r.next())
    }
  }

  if (kind === 'arcane' && degree > 0.5) {
    const most = 7, count = Math.ceil(most * grown(degree, 0.5, 1)), tall = city.houses.filter(h => h.role !== 'house' && !h.gone)
    const reach = city.houses.map(h => dist(h.centre, city.centre)).sort((a, b) => a - b)[Math.floor(city.houses.length * 0.8)] ?? 120
    for (let i = 0; i < count; i++) {
      const r = new Rng(o.seed, 93, i), a = i * 2.4 + r.range(0, 0.7), size = r.range(9, 17)
      let at: Pt = city.centre
      for (let k = 0; k < 8; k++) { const d = reach * (0.35 + 0.1 * k + r.range(0, 0.25)); at = [city.centre[0] + Math.cos(a) * d, city.centre[1] + Math.sin(a) * d]; if (tall.every(h => dist(h.centre, at) > size + 24)) break }
      if (!ground.contains(...at)) continue
      island(sink, at, ground.height(...at) + r.range(48, 82), size, o, light, c, r, trees)
    }
  }
  const batch = (k: TreeBatch['kind'], data: number[]): TreeBatch[] => (data.length ? [{ kind: k, data: Float32Array.from(data) }] : [])
  return { trees: [...batch('giant', giants), ...batch('broadleaf', trees)], posts }
}

/** Glowing letters on an upright face at local x. */
function letters({ sink, at, light, r }: Spot, f: Frame, x: number, y: number, z: number, columns: number, rows: number, size: number): void {
  const b = sink.get('glow', 'detail', at)
  shining(b, 0, 0, () => {
    for (let i = 0; i < columns; i++) for (let j = 0; j < rows; j++) for (const [y0, z0, y1, z1] of r.pick(RUNES)) {
      const p = (u: number, v: number): V3 => [x, y + (i - columns / 2 + u) * size, z + (j * 1.25 + v) * size]
      f.beam(b, p(y0, z0), p(y1, z1), size * 0.12, 0.06, light)
    }
  })
}

/** Stands on a square in place of a fountain or a well. */
export function monument(at: Pt, r: number, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  const { kind, degree } = o.fantasy, c = wallColours(o), look = LOOKS[kind], light = rgb(look.light), metal = rgb(look.metal), m = sink.get('masonry', 'base', at), glow = sink.get('glow', 'base', at)
  const { min, max: z } = ground.range(circle(at, r + 0.6, 8)), n = kind === 'dwarven' ? 4 : 8, turn = Math.PI / n, tall = 0.7 + 0.6 * degree
  for (let i = 0; i < 3; i++) { const q = r + 0.6 - i * r * 0.2, top = z + 0.3 * (i + 1); frustum(m, at, q, i ? top - 0.32 : min - 0.6, q, top, n, i % 2 ? c.stone : c.trim, turn); disc(m, at, q, top, n, c.trim, turn) }
  const b = z + 0.9, s: Spot = { at, z, low: min, sink, stone: c.stone, light, metal, r: new Rng(o.seed, 59, Math.round(at[0])) }
  if (kind === 'dwarven') {
    const h = 8 * tall, gold = sink.get('metal', 'base', at)
    frustum(m, at, r * 0.42, b, r * 0.27, b + h, 4, c.stone, turn); frustum(gold, at, r * 0.34, b + h, r * 0.34, b + h + 0.35, 4, metal, turn); disc(gold, at, r * 0.34, b + h, 4, shade(metal, 0.6), turn, 0, true); frustum(gold, at, r * 0.34, b + h + 0.35, 0, b + h + 1.5, 4, metal, turn)
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; letters(s, new Frame(at, [Math.cos(a), Math.sin(a)]), r * 0.3, 0, b + h * 0.15, 1, Math.max(2, Math.round(h * 0.6)), 0.8) }
  } else if (kind === 'arcane') {
    frustum(m, at, r * 0.3, b, r * 0.2, b + 1.4, 8, c.stone); frustum(m, at, r * 0.2, b + 1.4, r * 0.42, b + 1.9, 8, c.trim); disc(m, at, r * 0.42, b + 1.9, 8, c.trim)
    crystal(glow, at, b + 2.7, 0.75 * tall, 4.6 * tall, light, 0, 0.35, 0.42)
    const small = 5
    for (let i = 0; i < small; i++) { const a = (i / small) * Math.PI * 2; crystal(glow, [at[0] + Math.cos(a) * r * 0.72, at[1] + Math.sin(a) * r * 0.72], b + 2 + (i % 2) * 0.6, 0.18, 0.95, light, a, 0.25, 0.45) }
  } else {
    const silver: Rgb = [212, 218, 204], b2 = sink.get('metal', 'base', at)
    disc(sink.get('glass', 'base', at), at, r * 0.58, b + 0.02, 8, mix(light, [190, 224, 230], 0.5), turn)
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2, f = new Frame(at, [Math.cos(a), Math.sin(a)]), p: V3[] = [[r * 0.55, 0, b - 0.1], [r * 0.62, 0.3, b + 1.6 * tall], [r * 0.4, 0.75, b + 3.2 * tall], [r * 0.12, 0.85, b + 4.6 * tall], [0.05, 0.4, b + 6 * tall]]
      for (let k = 0; k + 1 < p.length; k++) f.beam(b2, p[k]!, p[k + 1]!, 0.22 - k * 0.035, 0.22 - k * 0.035, silver)
    }
  }
}

/** Stone dwarf with an axe, watching the road. */
function guardian(s: Spot, f: Frame, H: number): void {
  const { sink, at, z, low, stone, metal, light } = s, m = sink.get('masonry', 'base', at), gold = sink.get('metal', 'base', at), of = (k: Rgb) => (k === metal ? gold : m), u = H / 10, base = z + 1.1 * u, c = stone, dark = shade(stone, 0.84), pale = shade(stone, 1.14)
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, k: Rgb) => f.box(of(k), x0 * u, x1 * u, y0 * u, y1 * u, base + z0 * u, base + z1 * u, k, true)
  /** Block that narrows upwards. */
  const wedge = (x0: number, x1: number, y: number, z0: number, X0: number, X1: number, Y: number, z1: number, k: Rgb) => {
    const p = (x: number, w: number, h: number): V3 => [x * u, w * u, base + h * u], a = [p(x0, -y, z0), p(x1, -y, z0), p(x1, y, z0), p(x0, y, z0)] as const, b = [p(X0, -Y, z1), p(X1, -Y, z1), p(X1, Y, z1), p(X0, Y, z1)] as const
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; f.poly(of(k), [a[i]!, a[j]!, b[j]!, b[i]!], shade(k, i % 2 ? 1 : 0.93)) }
    f.poly(m, b, shade(k, 1.08)); f.poly(m, a.slice().reverse(), shade(k, 0.7))
  }
  f.box(m, -2.3 * u, 2.3 * u, -2.4 * u, 2.4 * u, low, z + 0.7 * u, dark); f.box(m, -2 * u, 2 * u, -2.1 * u, 2.1 * u, z + 0.7 * u, base, c)
  for (const y of [-1, 1]) { box(-0.7, 1.15, y * 0.85 - 0.6, y * 0.85 + 0.6, 0, 1, dark) }
  wedge(-1.1, 1.1, 1.75, 0.9, -0.95, 0.95, 1.45, 3.6, c)
  box(-1.05, 1.05, -1.55, 1.55, 3.5, 4, metal)
  wedge(-0.95, 0.95, 1.5, 4, -1.05, 1.05, 2, 6.4, c)
  for (const y of [-1, 1]) { box(-0.75, 0.75, y * 2.3 - 0.55, y * 2.3 + 0.55, 5.4, 6.7, metal); box(-0.45, 0.55, y * 2.3 - 0.42, y * 2.3 + 0.42, 3.9, 5.5, dark); box(0.1, 1.75, y * 1.3 - 0.95, y * 1.3 + 0.95, 3.75, 4.55, dark) }
  // Head, beard and helmet.
  box(-0.75, 0.85, -0.85, 0.85, 6.5, 8.1, pale); wedge(0.5, 1.15, 0.35, 3.9, 0.55, 1.35, 1, 7.1, shade(pale, 1.05)); box(0.85, 1.15, -0.22, 0.22, 7.1, 7.6, pale)
  wedge(-0.95, 1.05, 1.05, 7.75, -0.5, 0.6, 0.6, 9, metal)
  for (const y of [-1, 1]) f.beam(m, [0, y * 0.95 * u, base + 8.2 * u], [0, y * 1.75 * u, base + 9.5 * u], 0.32 * u, 0.32 * u, pale)
  // Axe that stands on the plinth.
  box(1.5, 1.8, -0.15, 0.15, 0, 5, dark)
  for (const y of [-1, 1]) { const q: V3[] = [[1.4, y * 0.15, 0.7], [1.4, y * 1.35, 0.15], [1.4, y * 1.35, 2.35], [1.4, y * 0.15, 1.8]].map(([a, b, d]) => [a! * u, b! * u, base + d! * u] as V3), r: V3[] = q.map(([a, b, d]) => [a + 0.5 * u, b, d]); f.poly(gold, y > 0 ? r : r.slice().reverse(), metal); f.poly(gold, y > 0 ? q.slice().reverse() : q, metal); f.poly(gold, y > 0 ? [r[1]!, q[1]!, q[2]!, r[2]!] : [q[1]!, r[1]!, r[2]!, q[2]!], shade(metal, 1.2)) }
  const g = sink.get('glow', 'base', at)
  shining(g, 0, 0, () => { for (const y of [-1, 1]) f.box(g, 0.86 * u, 0.93 * u, (y * 0.42 - 0.14) * u, (y * 0.42 + 0.14) * u, base + 7.45 * u, base + 7.62 * u, light, true) })
  letters(s, f, 2.32 * u, 0, z - 0.1 * u, 4, 1, 0.65 * u)
}

/** Piece of land that hangs in the air, with a tower and a few trees on it. */
function island(sink: MeshSink, at: Pt, z: number, r: number, o: StyleOptions, light: Rgb, c: ReturnType<typeof wallColours>, rng: Rng, trees: number[]): void {
  const n = 13, rock = sink.get('masonry', 'base', at), brown: Rgb = [138, 122, 112], rows = [[1, 0], [0.94, -0.13], [0.7, -0.4], [0.46, -0.72], [0.2, -1.05], [0.03, -1.35]] as const
  const rough = Array.from({ length: n }, () => rng.range(0.78, 1.12)), jag = rows.map(() => Array.from({ length: n }, () => rng.range(-0.08, 0.08)))
  const p = (k: number, i: number): V3 => { const j = i % n, a = (j / n) * Math.PI * 2, q = r * rows[k]![0] * rough[j]! * (1 + jag[k]![j]! * (k ? 2 : 0)); return [at[0] + Math.cos(a) * q, at[1] + Math.sin(a) * q, z + r * (rows[k]![1] + (k > 1 ? jag[k]![j]! : 0))] }
  for (let k = 0; k + 1 < rows.length; k++) for (let i = 0; i < n; i++) {
    const [a, b, d, e] = [p(k, i), p(k + 1, i), p(k + 1, i + 1), p(k, i + 1)], tone = shade(brown, 0.8 + ((i * 7 + k * 3) % 5) * 0.08)
    rock.polygon([a, b, d], k ? tone : shade(rgb(o.environment.grassColour), 0.8)); rock.polygon([a, d, e], k ? shade(tone, 0.95) : shade(rgb(o.environment.grassColour), 0.75))
  }
  sink.get('soil', 'base', at).polygon(Array.from({ length: n }, (_, i) => p(0, i)), rgb(o.environment.grassColour))
  for (let i = 0; i < 4; i++) { const a = rng.range(0, 6.28), d = r * rng.range(0.1, 0.5), h = r * rng.range(0.25, 0.5); crystal(sink.get('glow', 'base', at), [at[0] + Math.cos(a) * d, at[1] + Math.sin(a) * d], z - r * (1.25 - (d / r) * 0.9) - h * 0.55, h * 0.16, h, light, 0, 0, 0.75) }
  const wall = c.trim, m = sink.get('masonry', 'base', at), t = Math.min(2.6, r * 0.2), h = r * rng.range(0.75, 1.1), roof = sink.get(c.cover, 'base', at)
  frustum(m, at, t * 1.15, z - 0.5, t * 0.85, z + h, 12, wall); frustum(m, at, t * 0.85, z + h, t * 1.3, z + h + 1, 12, shade(wall, 0.9)); frustum(m, at, t * 1.3, z + h + 1, t * 1.3, z + h + 3, 12, wall)
  disc(roof, at, t * 1.7, z + h + 3, 12, shade(c.roof, 0.5), 0, 0, true); sweep(roof, at, t * 1.7, z + h + 3, z + h + 3 + t * 4, 12, c.roof, 0.5)
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2, f = new Frame(at, [Math.cos(a), Math.sin(a)]), g = sink.get('glass', 'detail', at), x = t * 1.3 * Math.cos(Math.PI / 12) + 0.05; f.poly(g, [[x, -0.4, z + h + 1.3], [x, 0.4, z + h + 1.3], [x, 0.4, z + h + 2.6], [x, -0.4, z + h + 2.6]], [104, 82, 50]) }
  // A small house beside the tower.
  const a = rng.range(0, 6.28), f = new Frame(add(at, scale([Math.cos(a), Math.sin(a)], r * 0.5)), [-Math.sin(a), Math.cos(a)]), w = r * 0.15, l = r * 0.2, e = z + 2.8, top = e + w * 1.3
  f.box(sink.get('plaster', 'base', at), -l, l, -w, w, z - 0.4, e, shade(wall, 1.05))
  for (const s of [1, -1]) f.poly(roof, s > 0 ? [[l + 0.3, w + 0.3, e - 0.25], [-l - 0.3, w + 0.3, e - 0.25], [-l - 0.3, 0, top], [l + 0.3, 0, top]] : [[-l - 0.3, -w - 0.3, e - 0.25], [l + 0.3, -w - 0.3, e - 0.25], [l + 0.3, 0, top], [-l - 0.3, 0, top]], c.roof)
  for (const s of [1, -1]) f.poly(sink.get('plaster', 'base', at), s > 0 ? [[l, -w, e], [l, w, e], [l, 0, top - 0.2]] : [[-l, w, e], [-l, -w, e], [-l, 0, top - 0.2]], wall)
  for (let i = 0; i < 6; i++) { const q = rng.range(0, 6.28), d = r * rng.range(0.45, 0.78), b: Pt = [at[0] + Math.cos(q) * d, at[1] + Math.sin(q) * d]; if (dist(b, f.at) > r * 0.32) trees.push(b[0], b[1], z - 0.05, rng.range(3.5, 5.5), q, rng.next()) }
}
