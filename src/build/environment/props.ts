import type { City, Line } from '../../core/city.ts'
import { add, centroid, dist, scale, sub, unit, type Pt } from '../../core/geom.ts'
import { WATER_LEVEL, BED_LEVEL, type Ground } from '../../core/ground.ts'
import { circle, mix, rgb, shade, type MeshSink, type Rgb, type V3 } from '../../core/mesh.ts'
import { grown } from '../../core/fantasy.ts'
import type { StyleOptions } from '../../core/options.ts'
import { Rng } from '../../core/random.ts'
import { disc, Frame, frustum } from './frame.ts'
import { CANVAS, TIMBER, TIMBER_DARK, stoneColours } from './palette.ts'
import { monument } from './wonders.ts'

export function buildProps(city: City, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  city.prisms.forEach(ring => {
    if (ring.length < 3) return
    const at = centroid(ring), size = ring.reduce((m, p) => Math.min(m, dist(p, at)), Infinity), r = new Rng(o.seed, 57, Math.round(at[0]), Math.round(at[1]))
    const kind = r.int(0, 2), make = [fountain, well, marketCross][kind]!
    if (new Rng(o.seed, 58, Math.round(at[0]), Math.round(at[1])).next() < grown(o.fantasy.degree, 0.05, 0.5)) return monument(at, Math.max(2.2, Math.min(4.5, size)), ground, o, sink)
    make(at, Math.max(2.2, Math.min(4.5, size)), ground, o, sink)
  })
}

function fountain(at: Pt, r: number, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  const c = stoneColours(o), b = sink.get('masonry', 'base', at), { min, max } = ground.range(circle(at, r + 0.8, 8)), z = max, water = mix(rgb(o.environment.waterColour), [190, 224, 230], 0.35)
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
  const c = stoneColours(o), b = sink.get('masonry', 'base', at), { min, max: z } = ground.range(circle(at, r + 0.4, 8)), k = Math.min(1.7, r * 0.6), wood = sink.get('timber', 'base', at), roof = sink.get(c.cover, 'base', at)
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
  const c = stoneColours(o), b = sink.get('masonry', 'base', at), { min, max: z } = ground.range(circle(at, r, 8)), turn = Math.PI / 8
  for (let i = 0; i < 4; i++) { const k = r * (1 - i * 0.2), top = z + 0.32 * (i + 1); frustum(b, at, k, i ? top - 0.34 : min - 0.6, k, top, 8, i % 2 ? c.stone : c.trim, turn); disc(b, at, k, top, 8, c.trim, turn) }
  const s = z + 1.28
  b.box(at, [1, 0], 1.1, 1.1, s, s + 1, c.trim); frustum(b, at, 0.34, s + 1, 0.24, s + 4.4, 8, c.stone, turn); frustum(b, at, 0.24, s + 4.4, 0.55, s + 4.8, 8, c.trim, turn); disc(b, at, 0.55, s + 4.8, 8, c.trim, turn)
  b.box(at, [1, 0], 0.34, 0.3, s + 4.8, s + 6.6, c.trim); b.box(at, [1, 0], 1.3, 0.3, s + 5.6, s + 5.95, c.trim, { top: true, bottom: true })
}

export function buildPiers(city: City, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  city.piers.forEach(pier => { if (!pier.pts.every(p => ground.contains(...p))) return; jetty(pier, ground, sink); if (isLanding(pierHalf(pier))) shelter(pier, ground, o, sink) })
}

/** Height of a pier over the sea end. */
export const DECK = 0.25
export const pierHalf = (pier: Line): number => (pier.width > 6.5 ? Math.min(3.2, pier.width / 2) : Math.min(1.9, pier.width / 2))
/** Wide enough for carts: a ferry lands there. */
export const isLanding = (half: number): boolean => half > 2.5
/** Where the shelter of a landing stands, along it and across. */
export const SHELTER = { from: 6.5, to: 12, wide: 2.4 } as const

/** Shore end first, moved inland until it touches dry ground. */
export function pierLine(pier: Line, ground: Ground): readonly [Pt, Pt] {
  const [p, q] = [pier.pts[0]!, pier.pts.at(-1)!], [land, sea] = ground.shore(...p) >= ground.shore(...q) ? [p, q] : [q, p], back = unit(sub(land, sea))
  // A part of a jetty that lies wholly over the water stays where it is.
  if (pier.over) return [land, sea]
  for (let t = 0; t < 14; t += 0.5) { const k = add(land, scale(back, t)); if (ground.height(...k) > -0.12) return [k, sea] }
  return [land, sea]
}

/** Height of the shore end: on the ground, or level with the rest when it stands in the water. */
export const footOf = (pier: Line, land: Pt, ground: Ground): number => (pier.over ? DECK : ground.height(...land) + 0.12)

/** A roof on posts for those who wait for the ferry, along one side of the landing. */
function shelter(pier: Line, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  const [land, sea] = pierLine(pier, ground), half = pierHalf(pier), { from, to, wide } = SHELTER
  if (dist(land, sea) < to + 4) return
  const c = stoneColours(o), f = new Frame(land, sub(sea, land)), wood = sink.get('timber', 'base', land), roof = sink.get(c.cover, 'base', land), boards = sink.get('planks', 'base', land), z = DECK, y0 = -half + 0.12, y1 = y0 + wide, high = z + 2.5, mid = (y0 + y1) / 2, ridge = high + 1, out = 0.4
  for (const x of [from, (from + to) / 2, to]) for (const y of [y0, y1]) f.box(wood, x - 0.1, x + 0.1, y - 0.1, y + 0.1, z - 0.1, high, TIMBER_DARK)
  for (const y of [y0, y1]) f.beam(wood, [from - 0.2, y, high], [to + 0.2, y, high], 0.18, 0.2, TIMBER)
  for (const x of [from, to]) { f.beam(wood, [x, y0, high], [x, y1, high], 0.16, 0.18, TIMBER); f.beam(wood, [x, mid, high], [x, mid, ridge], 0.14, 0.14, TIMBER) }
  const a = from - out, b = to + out, l = y0 - out, r = y1 + out, e = high - 0.02
  for (const s of [[[a, l, e], [b, l, e], [b, mid, ridge + 0.1], [a, mid, ridge + 0.1]], [[b, r, e], [a, r, e], [a, mid, ridge + 0.1], [b, mid, ridge + 0.1]]] as V3[][]) { f.poly(roof, s, c.roof); f.poly(wood, s.map(([x, y, w]): V3 => [x, y, w - 0.09]).reverse(), TIMBER_DARK) }
  // The back keeps the wind out, and a bench stands before it.
  f.box(boards, from, to, y0 - 0.05, y0 + 0.05, z, z + 1.5, shade(TIMBER, 1.15)); f.box(wood, from + 0.3, to - 0.3, y0 + 0.12, y0 + 0.52, z + 0.4, z + 0.48, shade(TIMBER, 1.3), true)
  for (const x of [from + 0.6, to - 0.6]) f.box(wood, x - 0.06, x + 0.06, y0 + 0.16, y0 + 0.48, z, z + 0.4, TIMBER_DARK)
}

function jetty(pier: Line, ground: Ground, sink: MeshSink): void {
  const [land, sea] = pierLine(pier, ground), L = dist(land, sea), f = new Frame(land, sub(sea, land)), half = pierHalf(pier)
  const boards = sink.get('planks', 'base', land), wood = sink.get('timber', 'base', land), small = sink.get('timber', 'detail', land), z0 = footOf(pier, land, ground), z1 = DECK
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
}
