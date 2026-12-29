import { INKS as TINTS, piecesOf, SHIELD, type Arms } from '../../core/arms.ts'
import { waving } from '../environment/flag.ts'
import { lineDistance, pointInRing, type Ring } from '../../core/geom.ts'
import { GLASS_LIT, shade, type MaterialId, type Rgb, type V3 } from '../../core/mesh.ts'
import type { Rng } from '../../core/random.ts'
import { disc, Frame, frustum, vault } from '../environment/frame.ts'
import { CANVAS, IRON, TIMBER, TIMBER_DARK, VOID } from '../environment/palette.ts'
import { block, panel, plan, plate, point, strip, type Brush, type Facade } from './brush.ts'
import { archOutline } from './openings.ts'

/** Height of the ground at a point in plan. */
export type Level = (p: readonly [number, number]) => number

type Shape = readonly [colour: 0 | 1 | 2, ...points: [number, number][]]
const round = (x: number, y: number, r: number, n = 10, squash = 1): [number, number][] => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * r, y + Math.sin((i / n) * Math.PI * 2) * r * squash])
const rect = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]

/** Sign pictures inside a unit square, readable from across a street. 0 = gold, 1 = light, 2 = dark. */
export const EMBLEMS = {
  anvil: [[1, [-0.38, 0.2], [-0.14, 0.02], [0.3, 0.02], [0.3, 0.26], [-0.38, 0.26]], [1, [-0.08, -0.16], [0.14, -0.16], [0.1, 0.02], [-0.04, 0.02]], [1, ...rect(-0.2, -0.3, 0.26, -0.16)]],
  hammer: [[0, ...rect(-0.05, -0.36, 0.05, 0.16)], [1, ...rect(-0.26, 0.12, 0.26, 0.34)]],
  jug: [[0, [-0.14, -0.34], [0.14, -0.34], [0.26, -0.04], [0.1, 0.2], [0.14, 0.34], [-0.14, 0.34], [-0.1, 0.2], [-0.26, -0.04]], [1, ...rect(-0.23, -0.08, 0.23, 0)]],
  spool: [[1, ...rect(-0.18, -0.2, 0.18, 0.2)], [0, ...rect(-0.3, 0.2, 0.3, 0.34)], [0, ...rect(-0.3, -0.34, 0.3, -0.2)]],
  hide: [[0, [-0.34, -0.32], [-0.12, -0.2], [0.12, -0.2], [0.34, -0.32], [0.22, 0], [0.34, 0.3], [0.1, 0.22], [0, 0.36], [-0.1, 0.22], [-0.34, 0.3], [-0.22, 0]]],
  barrel: [[0, [-0.2, -0.34], [0.2, -0.34], [0.29, 0], [0.2, 0.34], [-0.2, 0.34], [-0.29, 0]], [2, ...rect(-0.27, 0.1, 0.27, 0.17)], [2, ...rect(-0.27, -0.17, 0.27, -0.1)]],
  loaf: [[0, ...round(0, 0, 0.38, 12, 0.62)], [1, [-0.2, -0.1], [-0.12, -0.12], [-0.04, 0.14], [-0.12, 0.16]], [1, [0.06, -0.14], [0.14, -0.12], [0.22, 0.1], [0.14, 0.12]]],
  cleaver: [[1, ...rect(-0.36, -0.04, 0.12, 0.28)], [0, ...rect(0.12, 0.12, 0.38, 0.24)]],
  apple: [[0, ...round(0, -0.06, 0.28, 12)], [1, [0, 0.2], [0.2, 0.26], [0.26, 0.38], [0.06, 0.34]]],
  scissors: [[1, [-0.22, -0.02], [-0.14, -0.06], [0.24, 0.36], [0.12, 0.36]], [1, [0.14, -0.06], [0.22, -0.02], [-0.12, 0.36], [-0.24, 0.36]], [0, ...round(-0.22, -0.2, 0.13, 8)], [0, ...round(0.22, -0.2, 0.13, 8)]],
  mortar: [[0, [-0.12, -0.34], [0.12, -0.34], [0.28, 0.04], [-0.28, 0.04]], [1, [0.02, 0.04], [0.12, 0.04], [0.32, 0.36], [0.22, 0.4]]],
  mug: [[0, ...rect(-0.26, -0.32, 0.14, 0.16)], [0, ...rect(0.14, -0.18, 0.32, -0.1)], [0, ...rect(0.24, -0.1, 0.32, 0.06)], [0, ...rect(0.14, 0.06, 0.32, 0.12)], [1, ...round(-0.06, 0.2, 0.22, 8, 0.6)]],
  cross: [[1, ...rect(-0.11, -0.36, 0.11, 0.36)], [1, ...rect(-0.36, -0.11, -0.11, 0.11)], [1, ...rect(0.11, -0.11, 0.36, 0.11)]],
  book: [[1, [-0.38, -0.2], [-0.02, -0.28], [-0.02, 0.2], [-0.38, 0.28]], [1, [0.02, -0.28], [0.38, -0.2], [0.38, 0.28], [0.02, 0.2]]],
  shield: [[0, [0, -0.38], [0.24, -0.14], [0.3, 0.32], [-0.3, 0.32], [-0.24, -0.14]], [2, ...rect(-0.05, -0.2, 0.05, 0.28)]],
  horseshoe: [[1, [-0.3, 0.02], [-0.17, 0.02], [-0.13, 0.17], [0, 0.23], [0.13, 0.17], [0.17, 0.02], [0.3, 0.02], [0.22, 0.28], [0, 0.38], [-0.22, 0.28]], [1, [-0.3, 0.02], [-0.22, -0.32], [-0.1, -0.32], [-0.17, 0.02]], [1, [0.17, 0.02], [0.1, -0.32], [0.22, -0.32], [0.3, 0.02]]],
  drop: [[1, [0, 0.38], [-0.2, 0], [-0.22, -0.16], [-0.1, -0.32], [0.1, -0.32], [0.22, -0.16], [0.2, 0]]],
  crate: [[0, ...rect(-0.3, -0.3, 0.3, 0.3)], [2, [-0.26, -0.3], [-0.18, -0.3], [0.3, 0.22], [0.3, 0.3], [0.22, 0.3], [-0.3, -0.22], [-0.3, -0.3]]],
} satisfies Record<string, Shape[]>
export type Emblem = keyof typeof EMBLEMS

const INKS: readonly Rgb[] = [[226, 178, 78], [244, 238, 222], [44, 38, 36]]

export function drawEmblem(brush: Brush, f: Facade, x: number, z: number, size: number, off: number, e: Emblem): void {
  const m = brush.detail('plaster')
  EMBLEMS[e].forEach(([ink, ...pts], i) => m.polygon((pts as [number, number][]).map(([a, b]) => point(f, x + a * size, z + b * size, off + i * 0.008)), INKS[ink]!))
}

/** The arms of the town on a wall; a shield is `size` wide. */
export function drawArms(brush: Brush, f: Facade, x: number, z: number, size: number, off: number, arms: Arms, outline = SHIELD): void {
  const m = brush.detail('plaster')
  piecesOf(arms, outline).forEach((q, i) => m.polygon(q.pts.map(([a, b]) => point(f, x + a * size, z + b * size, off + i * 0.006)), TINTS[q.colour]))
}

/** Board on an iron bracket, square to the wall, painted on both sides. z is the bracket. */
export function hangingSign(brush: Brush, f: Facade, x: number, z: number, e: Emblem, field: Rgb, size = 1.05, tall = 1): void {
  const iron = brush.detail('metal'), from = 0.35, mid = from + size / 2, at = plan(f, x, mid)
  iron.beam(point(f, x, z, 0), point(f, x, z, from + size + 0.1), 0.07, 0.07, IRON)
  iron.beam(point(f, x, z - 0.55, 0), point(f, x, z, 0.5), 0.05, 0.05, IRON)
  brush.detail('planks').box(at, f.n, size, 0.07, z - 0.12 - size * tall, z - 0.12, shade(field, 0.7), { top: true, bottom: true })
  for (const s of [1, -1]) {
    const side: Facade = { a: plan(f, x, s > 0 ? from : from + size), d: [f.n[0] * s, f.n[1] * s], n: [-f.d[0] * s, -f.d[1] * s], len: size }
    panel(brush.detail('plaster'), side, 0.06, size - 0.06, z - 0.06 - size * tall, z - 0.18, 0.045, field)
    drawEmblem(brush, side, size / 2, z - 0.12 - size / 2, size * 0.86, 0.055, e)
  }
}

/** Striped cloth over a shop front. */
export function awning(brush: Brush, f: Facade, x0: number, x1: number, z: number, depth: number, cloth: Rgb, other: Rgb = CANVAS): void {
  const m = brush.base('plaster'), n = Math.max(3, Math.round((x1 - x0) / 0.8)), w = (x1 - x0) / n, drop = depth * 0.42
  for (let i = 0; i < n; i++) {
    const a = x0 + i * w, b = a + w, c = i % 2 ? other : cloth
    plate(m, point(f, a, z - drop, depth), point(f, b, z - drop, depth), point(f, b, z, 0.04), point(f, a, z, 0.04), c)
    plate(brush.detail('plaster'), point(f, a, z - drop - 0.24, depth), point(f, b, z - drop - 0.24, depth), point(f, b, z - drop, depth), point(f, a, z - drop, depth), shade(c, 0.94))
  }
  plate(m, point(f, x1, z - drop - 0.01, depth), point(f, x0, z - drop - 0.01, depth), point(f, x0, z - 0.03, 0.04), point(f, x1, z - 0.03, 0.04), shade(cloth, 0.62))
  for (const x of [x0 + 0.06, x1 - 0.06]) brush.detail('metal').beam(point(f, x, z - drop - 0.05, depth - 0.05), point(f, x, z - drop - 0.35, 0), 0.05, 0.05, IRON)
}

/** Wide window with a counter for the goods. */
export function shopFront(brush: Brush, f: Facade, x0: number, x1: number, floor: number, frame: Rgb, goods: readonly Rgb[], r: Rng, glass: Rgb | null): void {
  const wood = brush.detail('planks'), z0 = floor + 0.85, z1 = floor + 2.25, n = Math.max(1, Math.round((x1 - x0) / 1.2)), w = (x1 - x0) / n
  panel(wood, f, x0 - 0.12, x1 + 0.12, floor, z1 + 0.16, 0.06, frame)
  panel(brush.detail(glass ? 'glass' : 'plaster'), f, x0, x1, z0, z1, 0.075, glass ?? VOID)
  for (let i = 1; i < n; i++) panel(wood, f, x0 + i * w - 0.05, x0 + i * w + 0.05, z0, z1, 0.09, frame)
  block(wood, f, x0 - 0.05, x1 + 0.05, z0 - 0.1, z0, 0.6, shade(frame, 1.15), true)
  const pile = brush.detail('plaster'), items = Math.floor((x1 - x0) / 0.68)
  for (let i = 0; i < items; i++) {
    const x = x0 + (i + 0.5) * ((x1 - x0) / items)
    if (r.chance(0.8)) block(pile, f, x - 0.24, x + 0.24, z0, z0 + r.range(0.12, 0.3), 0.5, r.pick(goods), false, 0.14)
  }
}

/** Arched openings with heaps of goods on a masonry counter. */
export function archedShop(brush: Brush, f: Facade, x0: number, x1: number, floor: number, pointed: boolean, stone: Rgb, goods: readonly Rgb[], r: Rng): void {
  const m = brush.detail('plaster'), n = Math.max(1, Math.round((x1 - x0) / 2)), w = (x1 - x0) / n
  for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * w, wide = Math.min(1.6, w * 0.8)
    m.polygon(archOutline(f, x, floor, wide + 0.34, 2.5, 0.05, pointed), shade(stone, 1.1))
    m.polygon(archOutline(f, x, floor, wide, 2.32, 0.07, pointed), VOID)
    block(m, f, x - wide / 2 - 0.1, x + wide / 2 + 0.1, floor, floor + 0.75, 0.55, shade(stone, 0.98), true)
    for (let k = 0; k < 3; k++) if (r.chance(0.85)) { const at = x + (k - 1) * wide * 0.33; block(m, f, at - wide * 0.14, at + wide * 0.14, floor + 0.75, floor + 0.75 + r.range(0.14, 0.34), 0.5, r.pick(goods), false, 0.12) }
  }
}

/** Picture painted on the wall, on a round field with a light rim. */
export function flatSign(brush: Brush, f: Facade, x: number, z: number, size: number, e: Emblem, field: Rgb, rim: Rgb): void {
  const m = brush.detail('plaster'), ring = (r: number, off: number) => Array.from({ length: 16 }, (_, i) => point(f, x + Math.cos((i / 8) * Math.PI) * r, z + Math.sin((i / 8) * Math.PI) * r, off))
  m.polygon(ring(size * 0.6, 0.05), shade(rim, 1.12)); m.polygon(ring(size * 0.52, 0.06), field)
  drawEmblem(brush, f, x, z, size * 0.78, 0.07, e)
}

/** Dyed cloth stretched from the wall to two poles. */
export function sail(brush: Brush, f: Facade, x0: number, x1: number, z: number, depth: number, c: Rgb, level: Level): void {
  const m = brush.base('plaster'), mid = (x0 + x1) / 2, low = z - 0.3, sag = low - 0.16
  const [a, b, k] = [point(f, x0, z, 0.03), point(f, x1, z, 0.03), point(f, mid, z - 0.1, 0.03)], [p, q, t] = [point(f, x0, low, depth), point(f, x1, low, depth), point(f, mid, sag, depth)]
  plate(m, p, t, k, a, c); plate(m, t, q, b, k, shade(c, 0.94)); plate(m, t, p, a, k, shade(c, 0.6)); plate(m, q, t, k, b, shade(c, 0.6))
  for (const x of [x0 + 0.05, x1 - 0.05]) { const at = plan(f, x, depth); brush.detail('planks').box(at, f.d, 0.09, 0.09, level(at) - 0.2, low + 0.25, TIMBER) }
}

/** Small roof on brackets over a shop front. */
export function hood(brush: Brush, f: Facade, x0: number, x1: number, z: number, depth: number, cover: MaterialId, c: Rgb, steep: number): void {
  const m = brush.base(cover), low = z - depth * steep, along: V3 = [f.d[0], f.d[1], 0], t = 0.09, wood = brush.detail('planks')
  plate(m, point(f, x0, low, depth), point(f, x1, low, depth), point(f, x1, z, 0), point(f, x0, z, 0), c, along)
  plate(m, point(f, x1, low - t, depth), point(f, x0, low - t, depth), point(f, x0, z - t, 0), point(f, x1, z - t, 0), shade(c, 0.5), along)
  plate(m, point(f, x0, low - t, depth), point(f, x1, low - t, depth), point(f, x1, low, depth), point(f, x0, low, depth), shade(c, 0.72), along)
  for (const [x, s] of [[x0, 0], [x1, 1]] as const) { const q = [point(f, x, z - t, 0), point(f, x, low - t, depth), point(f, x, low, depth), point(f, x, z, 0)]; m.polygon(s ? q.reverse() : q, shade(c, 0.72)) }
  const n = Math.max(1, Math.round((x1 - x0) / 2.6))
  for (let i = 0; i <= n; i++) { const x = x0 + 0.12 + ((x1 - x0 - 0.24) * i) / n; wood.beam(point(f, x, z - 0.75, 0), point(f, x, low - t, depth - 0.12), 0.09, 0.09, TIMBER_DARK) }
}

/** Short curtains, split so that people can pass, before a front of thin bars. */
export function curtains(brush: Brush, f: Facade, x0: number, x1: number, z: number, c: Rgb): void {
  const m = brush.detail('plaster'), n = Math.max(2, Math.round((x1 - x0) / 0.75)), w = (x1 - x0) / n, wood = brush.detail('planks')
  for (let i = 0; i < n; i++) panel(m, f, x0 + i * w + 0.03, x0 + (i + 1) * w - 0.03, z - 0.62, z, 0.2, i === n >> 1 ? shade(c, 1.25) : c)
  panel(wood, f, x0 - 0.05, x1 + 0.05, z, z + 0.07, 0.21, TIMBER_DARK)
  for (let x = x0 + 0.15; x < x1; x += 0.3) panel(wood, f, x - 0.025, x + 0.025, z - 1.4, z - 0.62, 0.1, TIMBER_DARK)
}

/** Double gate with iron straps; `open` shows the dark inside between turned leaves. */
export function gate(brush: Brush, f: Facade, x0: number, x1: number, floor: number, ground: number, h: number, wood: Rgb, open: Rgb | null): void {
  const m = brush.detail('planks'), mid = (x0 + x1) / 2, frame = shade(wood, 0.62), iron = brush.detail('metal')
  panel(m, f, x0 - 0.2, x1 + 0.2, floor, floor + h + 0.24, 0.06, frame)
  if (open) {
    panel(brush.detail('plaster'), f, x0, x1, floor, floor + h, 0.075, VOID)
    // The glow of the hearth deep inside.
    const w = (x1 - x0) * 0.24
    panel(brush.detail(open === GLASS_LIT ? 'glass' : 'plaster'), f, mid - w, mid + w, floor + 0.5, floor + 1.25, 0.085, open)
    const leaf = Math.min(1.1, (x1 - x0) / 2)
    for (const [x, s] of [[x0, -1], [x1, 1]] as const) {
      const a = (z: number) => point(f, x, z, 0.08), b = (z: number) => point(f, x + s * leaf * 0.35, z, leaf * 0.94), lo = floor, hi = floor + h - 0.05
      plate(m, a(lo), b(lo), b(hi), a(hi), wood)
      plate(m, b(lo), a(lo), a(hi), b(hi), wood)
    }
  } else {
    panel(m, f, x0, x1, floor, floor + h, 0.08, wood)
    panel(m, f, mid - 0.03, mid + 0.03, floor, floor + h, 0.09, frame)
    for (const z of [floor + h * 0.2, floor + h * 0.78]) for (const s of [-1, 1]) panel(iron, f, s < 0 ? x0 : mid + 0.3, s < 0 ? mid - 0.3 : x1, z, z + 0.09, 0.095, IRON)
  }
  if (floor - ground > 0.05) {
    // Ramp for carts and barrows.
    const run = Math.min(1.6, (floor - ground) * 3), s = brush.detail('masonry'), c: Rgb = [150, 142, 128]
    plate(s, point(f, x0, ground - 0.1, run), point(f, x1, ground - 0.1, run), point(f, x1, floor, 0), point(f, x0, floor, 0), c)
    s.polygon([point(f, x0, ground - 0.1, 0), point(f, x0, ground - 0.1, run), point(f, x0, floor, 0)], c)
    s.polygon([point(f, x1, ground - 0.1, run), point(f, x1, ground - 0.1, 0), point(f, x1, floor, 0)], c)
  }
}

/** Row of arches on pillars, dark behind. */
export function arcade(brush: Brush, f: Facade, x0: number, x1: number, floor: number, h: number, stone: Rgb, back: Rgb = VOID): void {
  const m = brush.detail('masonry'), n = Math.max(1, Math.round((x1 - x0) / 2.2)), w = (x1 - x0) / n
  for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * w
    m.polygon(archOutline(f, x, floor, w * 0.94, h + 0.2, 0.06, false), shade(stone, 1.12))
    brush.detail('plaster').polygon(archOutline(f, x, floor, w * 0.68, h - 0.1, 0.09, false), back)
  }
  for (let i = 0; i <= n; i++) block(m, f, x0 + i * w - 0.17, x0 + i * w + 0.17, floor, floor + h * 0.62, 0.22, shade(stone, 1.05))
}

/** Lean-to roof on posts along a wall. */
export function leanTo(brush: Brush, f: Facade, x0: number, x1: number, z: number, depth: number, cover: MaterialId, colour: Rgb, level: Level): void {
  const m = brush.base(cover), low = z - depth * 0.38, along: V3 = [f.d[0], f.d[1], 0]
  plate(m, point(f, x0, low, depth), point(f, x1, low, depth), point(f, x1, z, 0), point(f, x0, z, 0), colour, along)
  plate(m, point(f, x1, low - 0.14, depth), point(f, x0, low - 0.14, depth), point(f, x0, z - 0.14, 0), point(f, x1, z - 0.14, 0), shade(colour, 0.5), along)
  plate(m, point(f, x0, low - 0.14, depth), point(f, x1, low - 0.14, depth), point(f, x1, low, depth), point(f, x0, low, depth), shade(colour, 0.72), along)
  for (const [x, s] of [[x0, 0], [x1, 1]] as const) {
    const c = [point(f, x, z - 0.14, 0), point(f, x, low - 0.14, depth), point(f, x, low, depth), point(f, x, z, 0)]
    m.polygon(s ? c.reverse() : c, shade(colour, 0.72))
  }
  const n = Math.max(1, Math.round((x1 - x0) / 3))
  for (let i = 0; i <= n; i++) {
    const x = x0 + 0.15 + ((x1 - x0 - 0.3) * i) / n, p = plan(f, x, depth - 0.2)
    brush.base('planks').box(p, f.d, 0.18, 0.18, level(p) - 0.3, low - 0.05, TIMBER, { top: false })
  }
}

export function lantern(brush: Brush, f: Facade, x: number, z: number, lit: Rgb | null): void {
  brush.detail('metal').beam(point(f, x, z + 0.42, 0), point(f, x, z + 0.42, 0.5), 0.05, 0.05, IRON)
  const at = plan(f, x, 0.45)
  brush.detail(lit ? 'glass' : 'plaster').box(at, f.d, 0.22, 0.22, z, z + 0.32, lit ?? CANVAS)
  brush.detail('metal').box(at, f.d, 0.3, 0.3, z + 0.32, z + 0.4, IRON, { top: true, bottom: true })
}

/** Cloth or hide hanging from a pole that sticks out of the wall. */
export function hanging(brush: Brush, f: Facade, x: number, z: number, reach: number, length: number, c: Rgb): void {
  const m = brush.base('plaster')
  brush.detail('planks').beam(point(f, x, z, 0), point(f, x, z, reach + 0.15), 0.08, 0.08, TIMBER)
  const face = [point(f, x, z - length, 0.25), point(f, x, z - length * 0.94, reach), point(f, x, z, reach), point(f, x, z, 0.25)]
  m.polygon(face, c); m.polygon(face.slice().reverse(), shade(c, 0.94))
}

/** Banner flat against the wall. */
export function banner(brush: Brush, f: Facade, x: number, z: number, width: number, length: number, c: Rgb | Arms, e?: Emblem): void {
  const m = brush.detail('plaster'), w = width / 2
  if ('field' in c) drawArms(brush, f, x, z, 1, 0.14, c, [[-w, -length], [0, w * 0.8 - length], [w, -length], [w, 0], [-w, 0]])
  else m.polygon([point(f, x - w, z - length, 0.14), point(f, x, z - length + w * 0.8, 0.14), point(f, x + w, z - length, 0.14), point(f, x + w, z, 0.14), point(f, x - w, z, 0.14)], c)
  brush.detail('planks').beam(point(f, x - w - 0.12, z, 0.14), point(f, x + w + 0.12, z, 0.14), 0.09, 0.09, TIMBER_DARK)
  if (e) drawEmblem(brush, f, x, z - length * 0.4, width * 0.95, 0.15, e)
}

export function pennant(brush: Brush, at: readonly [number, number], z: number, height: number, turn: number, c: Rgb | Arms): void {
  const top = z + height
  frustum(brush.base('planks'), at, 0.08, z, 0.05, top + 0.2, 5, TIMBER)
  waving(brush.base('plaster'), at, turn, 1.9, [[0, -1.1, 0], [1, -0.62, -0.62]], top, c)
}

// ---- roof pieces ----

/** Tapering brick chimney of a hearth, oven or kiln. */
export function stack(brush: Brush, at: readonly [number, number], z0: number, z1: number, r: number, c: Rgb, glow: Rgb | null = null): void {
  const m = brush.base('masonry')
  brush.smoke.push([at[0], at[1], z1 + 0.35])
  frustum(m, at, r, z0, r * 0.68, z1, 8, c)
  frustum(m, at, r * 0.86, z1 - 0.1, r * 0.86, z1 + 0.25, 8, shade(c, 0.8)); disc(m, at, r * 0.86, z1 + 0.25, 8, shade(c, 0.7)); disc(m, at, r * 0.86, z1 - 0.1, 8, shade(c, 0.6), 0, 0, true)
  disc(brush.detail(glow === GLASS_LIT ? 'glass' : 'plaster'), at, r * 0.5, z1 + 0.27, 8, glow ?? VOID)
}

/** Small open tower on the ridge with a bell, a clock or louvres. Returns the height of its tip. */
export function turret(brush: Brush, at: readonly [number, number], dir: readonly [number, number], side: number, z0: number, z1: number, look: { wall: Rgb; body: MaterialId; roof: Rgb; cover: MaterialId; spire: number; top: 'bell' | 'louvre'; clock?: boolean; /** Under a small dome instead of a spire. */ dome?: boolean }): number {
  const f = new Frame(at, dir), h = side / 2, m = brush.base(look.body), open = side * 0.95, z2 = z1 + open, e = h + side * 0.14, trim = shade(look.wall, 0.82)
  f.box(m, -h, h, -h, h, z0, z1, look.wall)
  f.box(m, -h - 0.1, h + 0.1, -h - 0.1, h + 0.1, z1 - 0.14, z1 + 0.06, trim, true)
  if (look.top === 'bell') {
    const p = side * 0.1
    for (const x of [-1, 1]) for (const y of [-1, 1]) f.box(m, x * (h - p) - p, x * (h - p) + p, y * (h - p) - p, y * (h - p) + p, z1, z2, look.wall)
    const gold: Rgb = [176, 136, 62], b = brush.detail('metal')
    frustum(b, at, side * 0.26, z1 + open * 0.22, side * 0.15, z1 + open * 0.62, 8, gold); frustum(b, at, side * 0.15, z1 + open * 0.62, 0, z1 + open * 0.78, 8, gold)
  } else {
    f.box(brush.base('planks'), -h * 0.86, h * 0.86, -h * 0.86, h * 0.86, z1, z2, [62, 52, 44])
    for (let k = 0; k < 3; k++) { const z = z1 + (k + 0.5) * (open / 3.4); f.box(brush.detail('planks'), -h, h, -h, h, z, z + 0.08, look.wall, true) }
  }
  const roof = brush.base(look.cover)
  if (look.dome) f.box(m, -e, e, -e, e, z2, z2 + 0.22, look.wall, true)
  const tip = look.dome ? vault(brush.base('plaster'), at as [number, number], h * 0.98, z2 + 0.22, 'half', look.roof, 12) : z2 + look.spire
  if (!look.dome) for (const [a, b] of [[[-e, -e], [e, -e]], [[e, -e], [e, e]], [[e, e], [-e, e]], [[-e, e], [-e, -e]]] as const) f.poly(roof, [[a[0], a[1], z2], [b[0], b[1], z2], [0, 0, tip]], look.roof, [b[0] - a[0], b[1] - a[1]])
  if (!look.dome) f.poly(roof, [[-e, -e, z2], [-e, e, z2], [e, e, z2], [e, -e, z2]], shade(look.roof, 0.5))
  brush.detail('metal').box(at, dir, 0.1, 0.1, tip - 0.3, tip + 0.7, [214, 176, 88])
  if (look.clock) for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2, n: [number, number] = [f.dir[0] * Math.cos(a) - f.dir[1] * Math.sin(a), f.dir[1] * Math.cos(a) + f.dir[0] * Math.sin(a)], d: [number, number] = [-n[1], n[0]]
    const face: Facade = { a: [at[0] + n[0] * h - d[0] * h, at[1] + n[1] * h - d[1] * h], d, n, len: side }
    dial(brush, face, h, z1 - h - 0.15, h * 0.72)
  }
  return tip
}

export function dial(brush: Brush, f: Facade, x: number, z: number, r: number): void {
  const ring = (k: number, off: number) => Array.from({ length: 14 }, (_, i) => point(f, x + Math.cos((i / 7) * Math.PI) * k, z + Math.sin((i / 7) * Math.PI) * k, off)), m = brush.detail('plaster')
  m.polygon(ring(r * 1.14, 0.05), [176, 138, 66]); m.polygon(ring(r, 0.07), [240, 234, 216])
  strip(m, f, x, z, x + r * 0.5, z + r * 0.22, r * 0.12, 0.09, [40, 36, 40]); strip(m, f, x, z, x - r * 0.1, z + r * 0.8, r * 0.09, 0.1, [40, 36, 40])
}

export function dome(brush: Brush, at: readonly [number, number], r: number, z: number, c: Rgb, drum: Rgb): void {
  const m = brush.base('masonry'), s = brush.base('slate'), n = 14, h = r * 0.3
  frustum(m, at, r * 1.04, z, r * 1.04, z + h, n, drum); disc(m, at, r * 1.08, z + h, n, shade(drum, 0.92))
  let r0 = r, z0 = z + h
  for (let i = 1; i <= 4; i++) { const a = (i * Math.PI) / 8, r1 = Math.cos(a) * r, z1 = z + h + Math.sin(a) * r * 0.82; frustum(s, at, r0, z0, i === 4 ? r * 0.16 : r1, z1, n, c); r0 = r1; z0 = z1 }
  frustum(m, at, r * 0.18, z0 - 0.05, r * 0.16, z0 + r * 0.22, 8, drum); frustum(s, at, r * 0.24, z0 + r * 0.22, 0, z0 + r * 0.45, 8, c)
}

/** Round windmill tower with a cap and four sails facing `towards`. */
export function windmill(brush: Brush, at: readonly [number, number], towards: readonly [number, number], r: number, z0: number, z1: number, reach: number, look: { wall: Rgb; roof: Rgb; cover: MaterialId; turn: number }): void {
  const m = brush.base('plaster'), wood = brush.base('planks'), f = new Frame(at, towards)
  frustum(m, at, r, z0, r * 0.74, z1, 12, look.wall)
  frustum(wood, at, r * 0.84, z1 - 0.1, r * 0.84, z1 + 0.25, 12, TIMBER_DARK); disc(wood, at, r * 0.84, z1 - 0.1, 12, TIMBER_DARK, 0, 0, true)
  frustum(brush.base(look.cover), at, r * 0.92, z1 + 0.2, r * 0.5, z1 + r * 0.7, 12, look.roof); frustum(brush.base(look.cover), at, r * 0.5, z1 + r * 0.7, 0, z1 + r * 1.05, 12, look.roof)
  disc(brush.base(look.cover), at, r * 0.92, z1 + 0.2, 12, shade(look.roof, 0.5), 0, 0, true)
  const hub = z1 + 0.3, x = r + 0.75
  f.beam(wood, [0, 0, hub], [x + 0.25, 0, hub], 0.36, 0.36, TIMBER_DARK)
  for (let i = 0; i < 4; i++) {
    const a = look.turn + (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a), p = (u: number, v: number): V3 => [x, u * c - v * s, hub + u * s + v * c]
    f.beam(wood, p(0, 0), p(reach, 0), 0.2, 0.16, TIMBER)
    const cloth = [p(reach * 0.2, 0.06), p(reach * 0.98, 0.06), p(reach * 0.98, reach * 0.26), p(reach * 0.2, reach * 0.2)]
    f.poly(m, cloth, CANVAS); f.poly(m, cloth.slice().reverse(), CANVAS)
    for (let k = 0; k < 5; k++) { const u = reach * (0.24 + k * 0.18); f.beam(brush.detail('planks'), [p(u, 0)[0] + 0.05, p(u, 0)[1], p(u, 0)[2]], [x + 0.05, p(u, reach * (0.21 + k * 0.012))[1], p(u, reach * (0.21 + k * 0.012))[2]], 0.07, 0.07, TIMBER_DARK) }
  }
}

/** Widest circle inside an outline, on a coarse grid. */
export function innermost(ring: Ring): { at: [number, number]; r: number } {
  const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  let best: { at: [number, number]; r: number } = { at: [(x0 + x1) / 2, (y0 + y1) / 2], r: -Infinity }
  for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) {
    const p: [number, number] = [x0 + ((x1 - x0) * i) / 12, y0 + ((y1 - y0) * j) / 12]
    const r = lineDistance(p, ring, true)
    if (r > best.r && pointInRing(p, ring)) best = { at: p, r }
  }
  return best.r > 0 ? best : { ...best, r: 0 }
}
