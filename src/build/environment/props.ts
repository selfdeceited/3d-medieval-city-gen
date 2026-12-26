import type { City, Line } from '../../core/city.ts'
import { add, centroid, dist, lineDistance, pointInRing, scale, sub, unit, type Pt } from '../../core/geom.ts'
import { WATER_LEVEL, BED_LEVEL, type Ground } from '../../core/ground.ts'
import { circle, GLASS_LIT, mix, rgb, shade, type MeshSink, type Rgb, type V3 } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import { Rng } from '../../core/random.ts'
import { disc, Frame, frustum } from './frame.ts'
import type { Obstacles } from './obstacles.ts'
import { CANVAS, CLOTHS, IRON, TIMBER, TIMBER_DARK, wallColours } from './palette.ts'

export function buildProps(city: City, ground: Ground, o: StyleOptions, sink: MeshSink, obstacles: Obstacles): void {
  city.prisms.forEach(ring => {
    if (ring.length < 3) return
    const at = centroid(ring), size = ring.reduce((m, p) => Math.min(m, dist(p, at)), Infinity), r = new Rng(o.seed, 57, Math.round(at[0]), Math.round(at[1]))
    const kind = r.int(0, 2), make = [fountain, well, marketCross][kind]!
    make(at, Math.max(2.2, Math.min(4.5, size)), ground, o, sink)
  })
  for (const [i, ring] of city.squares.entries()) {
    const r = new Rng(o.seed, 58, i), middle = centroid(ring), box = { a: Math.min(...ring.map(p => p[0])), b: Math.max(...ring.map(p => p[0])), c: Math.min(...ring.map(p => p[1])), d: Math.max(...ring.map(p => p[1])) }
    let left = 16
    for (let x = box.a; x < box.b; x += 7) for (let y = box.c; y < box.d; y += 7) {
      const p: Pt = [x + r.range(0, 1.6), y + r.range(0, 1.6)], yes = r.chance(0.62), cloth = r.pick(CLOTHS)
      if (!left || !yes || !pointInRing(p, ring) || lineDistance(p, ring, true) < 4 || !obstacles.free(p, 3, { squares: true })) continue
      left--
      stall(new Frame(p, sub(middle, p)), ground, sink, cloth, r)
    }
  }
}

function fountain(at: Pt, r: number, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  const c = wallColours(o), b = sink.get('masonry', 'base', at), { min, max } = ground.range(circle(at, r + 0.8, 8)), z = max, water = mix(rgb(o.environment.waterColour), [190, 224, 230], 0.35)
  const glass = sink.get('glass', 'base', at), n = 8, turn = Math.PI / 8
  frustum(b, at, r + 0.8, min - 0.6, r + 0.8, z + 0.18, n, c.trim, turn); disc(b, at, r + 0.8, z + 0.18, n, c.trim, turn)
  frustum(b, at, r + 0.1, z + 0.18, r, z + 0.95, n, c.stone, turn); disc(b, at, r + 0.12, z + 0.95, n, c.trim, turn, r - 0.38)
  frustum(b, at, r - 0.38, z + 0.3, r - 0.38, z + 0.95, n, c.stone, turn, true); disc(glass, at, r - 0.36, z + 0.78, n, water, turn)
  frustum(b, at, 0.55, z + 0.6, 0.38, z + 2, 8, c.stone); frustum(b, at, 0.38, z + 2, 1.35, z + 2.5, 10, c.trim)
  disc(b, at, 1.35, z + 2.5, 10, c.trim, 0, 1.12); disc(glass, at, 1.14, z + 2.47, 10, water)
  frustum(b, at, 0.3, z + 2.4, 0.2, z + 3.5, 8, c.stone); frustum(b, at, 0.2, z + 3.5, 0.5, z + 3.75, 8, c.trim); frustum(b, at, 0.5, z + 3.75, 0, z + 4.5, 8, c.trim)
  for (let i = 0; i < 4; i++) {
    const a = turn * 2 + (i * Math.PI) / 2, f = new Frame(at, [Math.cos(a), Math.sin(a)]), g = sink.get('glass', 'detail', at), foam: Rgb = [206, 228, 232]
    f.beam(g, [1.3, 0, z + 2.48], [1.62, 0, z + 2.2], 0.12, 0.06, foam); f.beam(g, [1.62, 0, z + 2.2], [1.85, 0, z + 0.78], 0.12, 0.06, foam)
  }
}

function well(at: Pt, r: number, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  const c = wallColours(o), b = sink.get('masonry', 'base', at), { min, max: z } = ground.range(circle(at, r + 0.4, 8)), k = Math.min(1.7, r * 0.6), wood = sink.get('timber', 'base', at), roof = sink.get(c.cover, 'base', at)
  frustum(b, at, r + 0.4, min - 0.6, r + 0.4, z + 0.16, 12, c.trim); disc(b, at, r + 0.4, z + 0.16, 12, c.walk)
  frustum(b, at, k + 0.08, z + 0.16, k, z + 1.05, 12, c.stone); disc(b, at, k + 0.12, z + 1.05, 12, c.trim, 0, k - 0.4)
  frustum(b, at, k - 0.4, z + 0.2, k - 0.4, z + 1.05, 12, shade(c.stone, 0.6), 0, true)
  disc(sink.get('glass', 'base', at), at, k - 0.38, z + 0.45, 12, shade(rgb(o.environment.waterColour), 0.6))
  const f = new Frame(at, [0.8, 0.6]), h = z + 3, e = k + 0.75
  for (const y of [-1, 1]) f.box(wood, -0.11, 0.11, y * (k + 0.1) - 0.11, y * (k + 0.1) + 0.11, z + 0.1, h + 0.6, TIMBER)
  f.beam(wood, [0, -k - 0.4, z + 2.1], [0, k + 0.4, z + 2.1], 0.2, 0.2, TIMBER_DARK)
  f.box(wood, -0.2, 0.2, -0.2, 0.2, z + 1.2, z + 1.6, TIMBER_DARK, true); f.beam(wood, [0, 0, z + 1.6], [0, 0, z + 2.1], 0.05, 0.05, CANVAS)
  const p: V3[] = [[1.35, -e, h - 0.4], [1.35, e, h - 0.4], [0, e, h + 0.85], [0, -e, h + 0.85]], q: V3[] = [[-1.35, e, h - 0.4], [-1.35, -e, h - 0.4], [0, -e, h + 0.85], [0, e, h + 0.85]]
  for (const s of [p, q]) { f.poly(roof, s, c.roof); f.poly(wood, s.map(([x, y, w]): V3 => [x, y, w - 0.1]).reverse(), TIMBER_DARK) }
}

function marketCross(at: Pt, r: number, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  const c = wallColours(o), b = sink.get('masonry', 'base', at), { min, max: z } = ground.range(circle(at, r, 8)), turn = Math.PI / 8
  for (let i = 0; i < 4; i++) { const k = r * (1 - i * 0.2), top = z + 0.32 * (i + 1); frustum(b, at, k, i ? top - 0.34 : min - 0.6, k, top, 8, i % 2 ? c.stone : c.trim, turn); disc(b, at, k, top, 8, c.trim, turn) }
  const s = z + 1.28
  b.box(at, [1, 0], 1.1, 1.1, s, s + 1, c.trim); frustum(b, at, 0.34, s + 1, 0.24, s + 4.4, 8, c.stone, turn); frustum(b, at, 0.24, s + 4.4, 0.55, s + 4.8, 8, c.trim, turn); disc(b, at, 0.55, s + 4.8, 8, c.trim, turn)
  b.box(at, [1, 0], 0.34, 0.3, s + 4.8, s + 6.6, c.trim); b.box(at, [1, 0], 1.3, 0.3, s + 5.6, s + 5.95, c.trim, { top: true, bottom: true })
}

function stall(f: Frame, ground: Ground, sink: MeshSink, cloth: Rgb, r: Rng): void {
  const wood = sink.get('timber', 'base', f.at), tent = sink.get('plaster', 'base', f.at), w = 1.7, d = 1.15
  const area = ground.range([f.pt(-d, -w), f.pt(d, -w), f.pt(d, w), f.pt(-d, w)]), z = area.max, foot = area.min - 0.2
  for (const x of [-d, d]) for (const y of [-w, w]) f.box(wood, x - 0.06, x + 0.06, y - 0.06, y + 0.06, foot, z + (x > 0 ? 2.06 : 2.6), TIMBER)
  f.box(sink.get('planks', 'base', f.at), d - 0.75, d - 0.05, -w, w, foot, z + 0.9, shade(TIMBER, 1.15))
  for (let i = 0; i < 6; i++) {
    const a = -w - 0.2 + (i * (w + 0.2)) / 3, b = a + (w + 0.2) / 3, c = i % 2 ? CANVAS : cloth
    const top: V3[] = [[d + 0.55, a, z + 2], [d + 0.55, b, z + 2], [-d - 0.2, b, z + 2.75], [-d - 0.2, a, z + 2.75]]
    f.poly(tent, top, c); f.poly(tent, top.map(([x, y, h]): V3 => [x, y, h - 0.03]).reverse(), shade(c, 0.8))
    f.poly(tent, [[d + 0.55, a, z + 1.72], [d + 0.55, b, z + 1.72], [d + 0.55, b, z + 2], [d + 0.55, a, z + 2]], c)
  }
  const goods = sink.get('plaster', 'detail', f.at)
  for (let i = 0; i < 5; i++) { const y = -w + 0.35 + i * 0.68; f.box(goods, d - 0.62, d - 0.18, y - 0.22, y + 0.22, z + 0.9, z + 1.05 + r.next() * 0.2, r.pick([[196, 88, 52], [214, 170, 70], [122, 148, 70], [150, 104, 70], [220, 206, 176]] as Rgb[])) }
}

export function buildPiers(city: City, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  city.piers.forEach((pier, i) => { if (pier.pts.every(p => ground.contains(...p))) jetty(pier, i, ground, o, sink) })
}

/** Shore end first, moved inland until it touches dry ground. */
export function pierLine(pier: Line, ground: Ground): readonly [Pt, Pt] {
  const [p, q] = [pier.pts[0]!, pier.pts.at(-1)!], [land, sea] = ground.shore(...p) >= ground.shore(...q) ? [p, q] : [q, p], back = unit(sub(land, sea))
  for (let t = 0; t < 14; t += 0.5) { const k = add(land, scale(back, t)); if (ground.height(...k) > -0.12) return [k, sea] }
  return [land, sea]
}

function jetty(pier: Line, id: number, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  const [land, sea] = pierLine(pier, ground), L = dist(land, sea), f = new Frame(land, sub(sea, land)), r = new Rng(o.seed, 61, id), half = Math.min(1.9, pier.width / 2)
  const boards = sink.get('planks', 'base', land), wood = sink.get('timber', 'base', land), small = sink.get('timber', 'detail', land), z0 = ground.height(...land) + 0.12, z1 = 0.25
  const deck = (x: number) => z0 + (z1 - z0) * Math.min(1, x / 4), tone = shade(TIMBER, 1.3), dir = f.dir
  for (const [a, b] of [[0, 4], [4, L]] as const) {
    boards.quad(f.p(a, -half, deck(a)), f.p(b, -half, deck(b)), f.p(b, half, deck(b)), f.p(a, half, deck(a)), tone, [dir[0], dir[1], 0])
    boards.quad(f.p(a, half, deck(a) - 0.16), f.p(b, half, deck(b) - 0.16), f.p(b, -half, deck(b) - 0.16), f.p(a, -half, deck(a) - 0.16), TIMBER_DARK)
    for (const y of [-half, half]) f.beam(wood, [a, y, deck(a) - 0.15], [b, y, deck(b) - 0.15], 0.24, 0.34, TIMBER)
  }
  f.beam(wood, [L, -half, z1 - 0.15], [L, half, z1 - 0.15], 0.24, 0.34, TIMBER)
  const bents = Math.max(2, Math.round((L - 4) / 4.5))
  for (let i = 0; i <= bents; i++) {
    const x = 4 + ((L - 4.2) * i) / bents
    for (const y of [-half - 0.1, half + 0.1]) f.box(wood, x - 0.17, x + 0.17, y - 0.17, y + 0.17, BED_LEVEL - 0.5, deck(x) + (i % 2 === 0 ? 0.75 : 0.02), TIMBER_DARK)
    f.beam(small, [x, -half - 0.1, WATER_LEVEL + 0.15], [x, half + 0.1, deck(x) - 0.3], 0.14, 0.14, TIMBER_DARK)
  }
  if (r.chance(0.75)) {
    const x = r.range(6, Math.max(7, L * 0.6)), side = r.chance(0.5) ? 1 : -1
    for (let i = 0, n = r.int(2, 4); i < n; i++) {
      const k = r.range(0.7, 1), y = side * (half - 0.65), a = x + i * 1.05
      if (r.chance(0.6)) small.box(f.pt(a, y), f.dir, k, k, z1, z1 + k, shade(TIMBER, r.range(1, 1.35)))
      else { const p = f.pt(a, y), b = small; frustum(b, p, 0.3, z1, 0.4, z1 + 0.5, 8, TIMBER); frustum(b, p, 0.4, z1 + 0.5, 0.3, z1 + 1, 8, TIMBER); disc(b, p, 0.3, z1 + 1, 8, TIMBER_DARK) }
    }
  }
  if (r.chance(0.6)) {
    f.box(small, L - 0.6, L - 0.45, -half + 0.15, -half + 0.3, z1, z1 + 2.5, TIMBER_DARK)
    f.box(sink.get('metal', 'detail', land), L - 0.72, L - 0.33, -half + 0.03, -half + 0.42, z1 + 2.86, z1 + 2.95, IRON, true)
    f.box(sink.get('glass', 'detail', land), L - 0.66, L - 0.39, -half + 0.09, -half + 0.36, z1 + 2.45, z1 + 2.87, GLASS_LIT, true)
  }
  for (const side of [-1, 1]) if (r.chance(0.55)) {
    const long = r.range(5.5, 8.5), x = r.range(Math.min(L - 4, 14), L - 3), y = side * (half + 0.55 + long * 0.17), at = f.pt(x, y)
    if ([-1, 0, 1].every(k => ground.height(...f.pt(x + (k * long) / 2, y)) < WATER_LEVEL - 0.6)) boat(new Frame(at, r.chance(0.5) ? dir : scale(dir, -1)), long, sink, r)
  }
}

const HULL: readonly Pt[] = [[-0.5, -0.62], [-0.2, -0.98], [0.12, -1], [0.36, -0.62], [0.52, 0], [0.36, 0.62], [0.12, 1], [-0.2, 0.98], [-0.5, 0.62]]

function boat(f: Frame, long: number, sink: MeshSink, r: Rng): void {
  const b = sink.get('planks', 'base', f.at), wood = sink.get('timber', 'base', f.at), beam = long * 0.17, z = WATER_LEVEL, tone = r.pick([TIMBER, shade(TIMBER, 1.3), [92, 104, 108], [150, 84, 60]] as Rgb[])
  const ring = (k: number, h: number, sheer: number): V3[] => HULL.map(([x, y]): V3 => f.p(x * long * k, y * beam * k, h + sheer * Math.abs(x) ** 2 * 4))
  const keel = ring(0.72, z - 0.35, 0), rail = ring(1, z + 0.62, 0.3), lip = ring(0.9, z + 0.62, 0.3), floor = ring(0.78, z + 0.14, 0)
  HULL.forEach((_, i) => {
    const k = (i + 1) % HULL.length
    b.polygon([keel[i]!, keel[k]!, rail[k]!, rail[i]!], tone)
    wood.polygon([rail[i]!, rail[k]!, lip[k]!, lip[i]!], shade(TIMBER, 1.4))
    b.polygon([lip[i]!, lip[k]!, floor[k]!, floor[i]!], shade(TIMBER, 0.9))
  })
  b.polygon(floor, shade(TIMBER, 1.1))
  for (const x of [-0.22, 0.12]) f.box(wood, x * long - 0.16, x * long + 0.16, -beam * 0.86, beam * 0.86, z + 0.42, z + 0.5, shade(TIMBER, 1.4), true)
  if (long < 6.8) return
  const h = z + long * 0.85, s = -0.9 * beam
  f.box(wood, 0.3, 0.46, -0.08, 0.08, z + 0.1, h, TIMBER)
  // Furled sail on its yard.
  f.beam(wood, [0.2, s * 1.6, h - 1], [0.2, -s * 1.6, h - 1], 0.12, 0.12, TIMBER_DARK)
  f.beam(sink.get('plaster', 'base', f.at), [0.2, s * 1.4, h - 1.18], [0.2, -s * 1.4, h - 1.18], 0.34, 0.3, CANVAS)
}
