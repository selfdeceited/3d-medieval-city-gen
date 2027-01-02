import { shade, type Rgb, type V3 } from '../../core/mesh.ts'
import type { ThingKind } from '../../core/things.ts'
import { CANVAS, IRON, TIMBER, TIMBER_DARK } from '../environment/palette.ts'
import type { Kit } from './kit.ts'

type Model = (k: Kit, v: number) => void
const WARES: readonly Rgb[] = [[186, 62, 44], [214, 160, 62], [112, 138, 66], [150, 92, 60], [206, 190, 150], [128, 70, 92]]
/** Posts, a counter with goods and the stock behind it. Every stall has the same size, the roof is its own. */
function booth(k: Kit, v: number, w: number, d: number, front: number, back: number): void {
  for (const x of [-d, d]) for (const y of [-w, w]) k.box(x - 0.05, x + 0.05, y - 0.05, y + 0.05, -0.25, x > 0 ? front : back, TIMBER)
  k.box(d - 0.75, d - 0.05, -w, w, -0.2, 0.9, shade(TIMBER, 1.1))
  for (let i = 0; i < 5; i++) { const y = -w + 0.35 + i * ((2 * w - 0.7) / 4), c = at(WARES, i + v * 2); if ((i + v) % 3 === 2) k.crate(d - 0.4, y, 0.9, 0.5, 0.16); else k.basket(d - 0.4, y, 0.23, 0.18, c, 0.9) }
  k.barrel(-0.6, 1.05, 0, 0.8); k.sack(-0.6, -1); k.sack(-0.25, -1.25, 0, 0.8)
}
const WOOD = shade(TIMBER, 1.2), PALE: Rgb = [196, 156, 104], ROPE: Rgb = [198, 178, 134], STONE: Rgb = [166, 160, 148], LEAF: Rgb = [96, 132, 62], CLAY: Rgb = [192, 112, 72], GOLD: Rgb = [206, 164, 78], BRONZE: Rgb = [156, 110, 62], BONE: Rgb = [232, 226, 210], SNOW: Rgb = [238, 236, 230], RED: Rgb = [172, 48, 40], INK: Rgb = [40, 36, 38]
const at = <T>(list: readonly T[], i: number): T => list[i % list.length]!
const TAU = Math.PI * 2

/** Turned on a lathe: rows of radius and height, from the bottom up. */
function turned(k: Kit, x: number, y: number, rows: readonly (readonly [number, number])[], c: Rgb, n = 9, lid: Rgb | null = c): void {
  k.plain(() => rows.slice(1).forEach(([r, z], i) => k.tube(x, y, rows[i]![0], rows[i]![1], r, z, c, n, i === rows.length - 2 ? lid : null)))
}
const pot = (k: Kit, x: number, y: number, s: number, c: Rgb, z = 0) => turned(k, x, y, [[0.14, z], [0.29, z + 0.32], [0.3, z + 0.5], [0.15, z + 0.78], [0.13, z + 0.86], [0.19, z + 0.93]].map(([r, h]) => [r! * s, z + (h! - z) * s] as const), c, 9, INK)
/** Planter with soil. */
const tub = (k: Kit, r: number, h: number, c: Rgb, n = 9) => k.plain(() => { k.tube(0, 0, r * 0.8, -0.05, r, h, c, n, null); k.rim(0, 0, r, 0, h - 0.02, [84, 64, 48], n) })
const leaves = (k: Kit, z: number, r: number, count: number, tones: readonly Rgb[], size = 0.14) => k.plain(() => { for (let i = 0; i < count; i++) { const a = i * 2.4, d = r * Math.sqrt(i / count), h = z + ((i * 5) % 4) * size * 0.5; k.tube(Math.cos(a) * d, Math.sin(a) * d, size, h, size * 0.35, h + size * 1.5, at(tones, i), 5) } })

interface Beast { legs: number; body: number; long: number; coat: Rgb; neck: number; reach: number; head: number; width?: number }
/** Four-legged animal that looks along +y. */
export function beast(k: Kit, b: Beast): V3 {
  const { legs, body: r, long, coat, width = 1 } = b, dark = shade(coat, 0.82), z = legs + r * 0.8, h = long / 2
  k.plain(() => {
    k.bar([0, -h, z], [0, -h * 0.4, z], r * 0.72, r * width, coat, 8); k.bar([0, -h * 0.4, z], [0, h * 0.5, z], r * width, r * 0.96 * width, coat, 8, null); k.bar([0, h * 0.5, z], [0, h, z + r * 0.12], r * 0.96 * width, r * 0.62, coat, 8)
    for (const y of [-h * 0.75, h * 0.72]) for (const s of [-1, 1]) { k.bar([s * r * 0.5, y, z - r * 0.4], [s * r * 0.48, y + 0.02, legs * 0.45], r * 0.27, r * 0.17, coat, 5, null); k.bar([s * r * 0.48, y + 0.02, legs * 0.45], [s * r * 0.48, y, -0.04], r * 0.15, r * 0.15, dark, 5) }
  })
  const top: V3 = [0, h + b.reach, z + b.neck]
  k.plain(() => {
    k.bar([0, h * 0.82, z + r * 0.2], top, r * 0.5, r * 0.32, coat, 7)
    k.bar([0, top[1] - b.head * 0.25, top[2] + 0.02], [0, top[1] + b.head, top[2] - b.head * 0.35], b.head * 0.36, b.head * 0.2, coat, 7, dark)
    for (const s of [-1, 1]) k.bar([s * b.head * 0.22, top[1] - b.head * 0.1, top[2] + b.head * 0.25], [s * b.head * 0.42, top[1] - b.head * 0.25, top[2] + b.head * 0.62], b.head * 0.1, 0.01, dark, 4)
    k.bar([0, -h, z + r * 0.3], [0, -h - 0.08, z - r * 0.9], r * 0.1, r * 0.13, dark, 4)
  })
  return top
}
/** Boat hull with a high stem and stern, along y. */
function longHull(k: Kit, long: number, wide: number, tone: Rgb, rise: number, high: number): void {
  const n = 8, rib = (i: number): [V3, V3, V3, V3] => { const t = (i / n) * 2 - 1, w = wide * Math.max(0.03, 1 - Math.abs(t) ** 2.4), up = rise * Math.abs(t) ** 3; return [[-w, t * long, high + up], [-w * 0.55, t * long * 0.94, -0.3 + up * 0.7], [w * 0.55, t * long * 0.94, -0.3 + up * 0.7], [w, t * long, high + up]] }
  for (let i = 0; i < n; i++) {
    const a = rib(i), b = rib(i + 1)
    k.poly([a[1], b[1], b[0], a[0]].reverse() as V3[], tone); k.poly([b[2], a[2], a[3], b[3]].reverse() as V3[], tone)
    k.poly([a[0], b[0], b[1], a[1]].reverse() as V3[], shade(tone, 0.7)); k.poly([a[3], b[3], b[2], a[2]] as V3[], shade(tone, 0.7))
    if (i && i < n - 1) k.poly([[a[0][0] * 0.8, a[0][1], 0.1], [a[3][0] * 0.8, a[3][1], 0.1], [b[3][0] * 0.8, b[3][1], 0.1], [b[0][0] * 0.8, b[0][1], 0.1]], shade(TIMBER, 1.1))
  }
}
/** Two posts with a bar between them. */
const rail = (k: Kit, half: number, z: number, c: Rgb = TIMBER) => { for (const s of [-1, 1]) { k.beam([-0.26, s * half, -0.1], [0, s * half, z], 0.07, c); k.beam([0.26, s * half, -0.1], [0, s * half, z], 0.07, c) } k.bar([0, -half - 0.1, z], [0, half + 0.1, z], 0.045, 0.045, shade(c, 1.15), 6) }
/** Low table with cushions around it. */
function lowTable(k: Kit, top: Rgb, seat: readonly Rgb[], mat: Rgb): void {
  k.plain(() => { k.box(-0.85, 0.85, -0.9, 0.9, -0.05, 0.03, mat); k.box(-0.76, 0.76, -0.81, 0.81, 0.03, 0.036, shade(mat, 1.2)) })
  k.box(-0.36, 0.36, -0.42, 0.42, 0.34, 0.4, top, true)
  for (const x of [-0.28, 0.28]) for (const y of [-0.34, 0.34]) k.box(x - 0.04, x + 0.04, y - 0.04, y + 0.04, 0, 0.34, shade(top, 0.8))
  k.plain(() => [[-0.6, 0], [0.6, 0.05], [0, -0.66], [0.04, 0.66]].forEach(([x, y], i) => { k.tube(x!, y!, 0.18, 0.03, 0.22, 0.09, at(seat, i), 8, null); k.tube(x!, y!, 0.22, 0.09, 0.15, 0.16, at(seat, i), 8) }))
}
const plinth = (k: Kit, r: number, h: number, c: Rgb = STONE) => k.plain(() => { k.box(-r, r, -r, r, -0.25, h * 0.5, shade(c, 0.9)); k.box(-r * 0.82, r * 0.82, -r * 0.82, r * 0.82, h * 0.5, h, c) })
/** Tray on legs with a front that is lower than the back. */
function tray(k: Kit, half: number, fill: (y: number, i: number) => void, n: number): void {
  for (const y of [-half + 0.12, half - 0.12]) for (const x of [-0.32, 0.32]) k.beam([x, y, -0.1], [x, y, 0.62], 0.08, TIMBER_DARK)
  k.box(-0.42, 0.42, -half, half, 0.6, 0.68, WOOD, true)
  for (const x of [-0.42, 0.38]) k.box(x, x + 0.04, -half, half, 0.68, 0.76, PALE)
  for (let i = 0; i < n; i++) fill(-half + (half * 2 * (i + 0.5)) / n, i)
}
/** Standing slab with letters cut into its face. */
function slab(k: Kit, v: number, c: Rgb, cut: Rgb): void {
  const h = v ? 2 : 1.65, side: [number, number][] = [[-0.26, -0.3], [0.26, -0.3], [0.29, h * 0.55], [0.18, h * 0.92], [-0.04, h], [-0.23, h * 0.86], [-0.29, h * 0.4]], face = (x: number) => side.map(([y, z]): V3 => [x, y, z])
  k.plain(() => {
    k.poly(face(0.12), c); k.poly(face(-0.12).reverse(), shade(c, 0.85))
    side.forEach(([y, z], i) => { const [b, w] = at(side, i + 1); k.poly([[0.12, y, z], [-0.12, y, z], [-0.12, b, w], [0.12, b, w]], shade(c, 0.95)) })
    for (let i = 0; i < 4; i++) { const z = h * (0.28 + i * 0.15), s = (i + v) % 2 ? 1 : -1; k.beam([0.125, -0.06, z], [0.125, -0.06, z + 0.18], 0.025, cut); k.beam([0.125, -0.06, z + 0.17], [0.125, 0.09, z + 0.17 - 0.07 * (1 + s)], 0.025, cut); k.beam([0.125, -0.06, z + 0.08], [0.125, 0.08, z + 0.08 + 0.05 * s], 0.025, cut) }
  })
}
const handles = (k: Kit) => { for (const s of [-1, 1]) k.beam([s * 0.27, 0.4, 0.5], [s * 0.25, -1.1, 0.66], 0.06, TIMBER) }

export const LOCAL_MODELS = {
  // ---- desert and islands ----
  jar: (k, v) => pot(k, 0, 0, 1.15, at([CLAY, [214, 166, 112], [70, 112, 128], [138, 74, 52]] as Rgb[], v)),
  amphorae: k => {
    for (const [x, y, s, i] of [[-0.42, -0.58, 1.1, 0], [-0.4, 0.05, 1.2, 1], [-0.42, 0.62, 1, 2], [0.3, -0.3, 0.9, 1], [0.34, 0.36, 1.05, 0]] as const) {
      const c = at([CLAY, [212, 150, 98], [170, 92, 62]] as Rgb[], i)
      turned(k, x, y, [[0.05, -0.02], [0.2, 0.34], [0.22, 0.56], [0.08, 0.8], [0.07, 1], [0.1, 1.04]].map(([r, z]) => [r! * s, z! * s] as const), c, 8, INK)
      k.plain(() => { for (const q of [-1, 1]) k.beam([x, y + q * 0.17 * s, 0.68 * s], [x, y + q * 0.08 * s, 0.98 * s], 0.035, shade(c, 0.85)) })
    }
  },
  rugs: (k, v) => {
    rail(k, 1.75, 1.75)
    const wide = 1.05
    k.hang(1.8, () => [-1.15, 0, 1.15].forEach((y, i) => {
      const c = at([RED, [44, 82, 122], [188, 128, 52], [98, 52, 92], [60, 104, 84]] as Rgb[], i + v), low = 0.35 + ((i + v) % 3) * 0.12, a = y - wide / 2, b = y + wide / 2
      k.sheet([[0.07, a, low], [0.07, b, low], [0.02, b, 1.8], [0.02, a, 1.8]], c)
      k.sheet([[-0.07, b, low + 0.3], [-0.07, a, low + 0.3], [-0.02, a, 1.8], [-0.02, b, 1.8]], shade(c, 0.85))
      for (const [q, t, x] of [[0.1, at([GOLD, CANVAS], i), 0.02], [0.24, shade(c, 0.6), 0.035]] as const) k.sheet([[0.07 + x, a + q, low + q], [0.07 + x, b - q, low + q], [0.03 + x, b - q, 1.8 - q], [0.03 + x, a + q, 1.8 - q]], t)
      const mid = (low + 1.8) / 2; k.sheet([[0.125, y, mid - 0.32], [0.115, y + 0.2, mid], [0.105, y, mid + 0.32], [0.115, y - 0.2, mid]], GOLD)
    }))
  },
  lowtable: k => { lowTable(k, shade(TIMBER, 1.05), [RED, [52, 96, 118], GOLD, [112, 60, 100]], [150, 58, 46]); turned(k, 0.02, 0.02, [[0.06, 0.4], [0.11, 0.48], [0.05, 0.6], [0.02, 0.68]], GOLD, 7); k.plain(() => { for (const [x, y] of [[-0.2, -0.2], [0.2, 0.22], [0.18, -0.22]] as const) k.tube(x, y, 0.03, 0.4, 0.045, 0.47, SNOW, 6) }) },
  camel: (k, v) => {
    const c: Rgb = v ? [186, 146, 98] : [204, 170, 122]
    beast(k, { legs: 1.05, body: 0.42, long: 1.55, coat: c, neck: 0.75, reach: 0.38, head: 0.42 })
    k.plain(() => { k.tube(0, -0.1, 0.36, 1.62, 0.12, 2.12, shade(c, 0.92), 8); k.box(-0.47, 0.47, -0.45, 0.3, 1.45, 1.78, at([RED, [58, 92, 122]] as Rgb[], v)); for (const s of [-1, 1]) { k.box(s * 0.53 - 0.13, s * 0.53 + 0.13, -0.42, 0.28, 0.95, 1.5, [178, 142, 96], true); k.box(s * 0.53 - 0.14, s * 0.53 + 0.14, -0.1, -0.03, 0.94, 1.52, GOLD, true) } })
  },
  palmpot: k => { tub(k, 0.3, 0.42, CLAY); k.beam([0, 0, 0.35], [0.03, 0.02, 1.25], 0.09, [132, 104, 74]); k.plain(() => { for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, c = Math.cos(a), s = Math.sin(a), up = 1.55 + (i % 3) * 0.1, g = shade(LEAF, 0.85 + (i % 3) * 0.12), p: V3[] = [[0.03, 0.02, 1.24], [c * 0.34 + s * 0.09, s * 0.34 - c * 0.09, up], [c * 0.62, s * 0.62, up - 0.3], [c * 0.34 - s * 0.09, s * 0.34 + c * 0.09, up]]; k.poly(p, g); k.poly(p.slice().reverse(), shade(g, 0.8)) } }) },
  spices: k => tray(k, 1.22, (y, i) => { k.basket(-0.17, y, 0.17, 0.12, null, 0.68); k.basket(0.17, y, 0.17, 0.12, null, 0.68); k.plain(() => { for (const x of [-0.17, 0.17]) k.tube(x, y, 0.15, 0.78, 0.01, 0.99, at([[206, 88, 36], [222, 172, 48], [150, 46, 34], [126, 132, 62], [196, 142, 82], [104, 60, 40]] as Rgb[], i * 2 + (x > 0 ? 3 : 0)), 8) }) }, 6),
  donkey: (k, v) => { const c: Rgb = v ? [120, 104, 92] : [150, 142, 134]; beast(k, { legs: 0.6, body: 0.29, long: 1.15, coat: c, neck: 0.42, reach: 0.14, head: 0.33 }); k.plain(() => k.box(-0.3, 0.3, -0.3, 0.25, 0.98, 1.14, at([[58, 92, 130], RED] as Rgb[], v))); for (const s of [-1, 1]) k.basket(s * 0.36, -0.02, 0.18, 0.4, at([[222, 160, 58], [118, 146, 66]] as Rgb[], v), 0.68) },
  blooms: (k, v) => { tub(k, 0.28, 0.46, SNOW); const c: Rgb = v ? [206, 58, 60] : [198, 62, 132]; leaves(k, 0.42, 0.24, 13, [LEAF, c, c], 0.15); leaves(k, 0.72, 0.14, 7, [c, shade(c, 1.15), LEAF], 0.13) },
  octopus: k => { rail(k, 1.3, 1.6); k.plain(() => { for (let i = 0; i < 6; i++) { const y = -1.05 + i * 0.42, c: Rgb = shade([188, 112, 104], 0.9 + (i % 3) * 0.1); k.tube(0.02, y, 0.05, 1.36, 0.1, 1.55, c, 6); for (let j = 0; j < 5; j++) { const a = (j / 5) * TAU; k.beam([0.02 + Math.cos(a) * 0.05, y + Math.sin(a) * 0.05, 1.38], [0.02 + Math.cos(a) * 0.09, y + Math.sin(a) * 0.12, 0.92 + (j % 2) * 0.1], 0.03, c) } } }) },
  column: k => { const c: Rgb = [226, 218, 200]; plinth(k, 0.29, 0.24, c); turned(k, 0, 0, [[0.24, 0.24], [0.21, 0.36], [0.19, 1.15], [0.18, 1.42]], c, 12); k.plain(() => k.poly([[0.18, -0.02, 1.42], [0.02, 0.18, 1.42], [-0.1, 0.02, 1.62], [0.02, -0.15, 1.5]], shade(c, 0.92))) },

  // ---- port and gothic ----
  herring: k => { const open = (x: number, y: number, s: number) => { k.barrel(x, y, 0, s, [120, 134, 140]); k.plain(() => { for (let i = 0; i < 6; i++) { const a = i * 1.05; k.bar([x + Math.cos(a) * 0.06, y + Math.sin(a) * 0.06, 0.93 * s], [x + Math.cos(a) * 0.24, y + Math.sin(a) * 0.24, 0.96 * s], 0.045, 0.015, at([[176, 190, 200], [140, 156, 170]] as Rgb[], i), 5) } }) }; open(-0.38, -0.5, 1); open(-0.4, 0.34, 1); k.barrel(0.36, -0.1, 0, 0.92); k.cask(0.42, 0.62, 0.3, 0.3, 0.6) },
  chest: k => { const c = shade(TIMBER, 0.95); k.box(-0.26, 0.26, -0.42, 0.42, -0.02, 0.36, c); k.at(0, 0, 0, () => { const n = 5, arc = (y: number) => Array.from({ length: n + 1 }, (_, i): V3 => { const a = (i / n) * Math.PI; return [Math.cos(a) * 0.27, y, 0.36 + Math.sin(a) * 0.17] }), a = arc(-0.43), b = arc(0.43); for (let i = 0; i < n; i++) k.poly([a[i]!, b[i]!, b[i + 1]!, a[i + 1]!], shade(c, 1.12)); k.poly(b, c); k.poly(a.slice().reverse(), c) }); k.plain(() => { for (const y of [-0.28, 0.28]) k.box(-0.275, 0.275, y - 0.03, y + 0.03, -0.02, 0.37, IRON); k.box(0.26, 0.29, -0.06, 0.06, 0.26, 0.42, GOLD, true) }) },
  tulips: (k, v) => { k.box(-0.27, 0.27, -0.27, 0.27, -0.05, 0.36, [226, 222, 210]); k.plain(() => { k.box(-0.24, 0.24, -0.24, 0.24, 0.3, 0.37, [84, 64, 48]); for (let i = 0; i < 13; i++) { const a = i * 2.4, d = 0.21 * Math.sqrt(i / 13), x = Math.cos(a) * d, y = Math.sin(a) * d, z = 0.6 + (i % 4) * 0.04, c = at([[204, 48, 48], [236, 190, 62], [226, 118, 150]] as Rgb[], v + (i % 5 ? 0 : 1)); k.beam([x, y, 0.36], [x, y, z], 0.025, LEAF); k.tube(x, y, 0.035, z, 0.055, z + 0.1, c, 5, shade(c, 0.6)) } }) },
  cheese: k => tray(k, 1.22, (y, i) => k.plain(() => { const c = at([[232, 186, 78], [214, 146, 56], [196, 62, 48], [238, 206, 120]] as Rgb[], i); for (let j = 0; j < 1 + ((i * 2) % 3); j++) { k.tube(-0.16, y, 0.17, 0.68 + j * 0.15, 0.19, 0.75 + j * 0.15, c, 10, null); k.tube(-0.16, y, 0.19, 0.75 + j * 0.15, 0.17, 0.82 + j * 0.15, c, 10) } k.tube(0.2, y + 0.04, 0.14, 0.68, 0.13, 0.8, at([[238, 206, 120], [196, 62, 48]] as Rgb[], i), 10) }), 5),
  cannon: k => { k.box(-0.24, 0.24, -0.85, 0.25, 0.28, 0.44, WOOD, true); for (const s of [-1, 1]) { k.box(s * 0.27 - 0.05, s * 0.27 + 0.05, -0.85, 0.25, 0.3, 0.7, WOOD, true); for (const y of [-0.68, 0.08]) k.bar([s * 0.33, y, 0.2], [s * 0.45, y, 0.2], 0.22, 0.22, TIMBER_DARK, 9) } k.plain(() => { k.bar([0, -0.8, 0.74], [0, 0.35, 0.84], 0.21, 0.16, IRON, 10); k.bar([0, 0.35, 0.84], [0, 1.1, 0.9], 0.14, 0.12, IRON, 10, null); k.bar([0, 1.08, 0.9], [0, 1.18, 0.91], 0.17, 0.17, IRON, 10, INK); k.bar([0, -0.95, 0.73], [0, -0.8, 0.74], 0.05, 0.09, IRON, 6); for (const [x, y, z] of [[0.35, 0.75, 0.09], [0.35, 0.95, 0.09], [0.5, 0.85, 0.09], [0.4, 0.85, 0.23]] as const) turned(k, x, y, [[0.03, z - 0.09], [0.09, z], [0.03, z + 0.09]], IRON, 7) }) },
  bollard: k => turned(k, 0, 0, [[0.2, -0.2], [0.17, 0.55], [0.25, 0.62], [0.25, 0.74], [0.1, 0.84]], [72, 74, 80], 9),
  gargoyle: k => {
    const c: Rgb = [126, 124, 128]; plinth(k, 0.42, 1.2, c)
    k.plain(() => {
      k.bar([-0.2, 0, 1.35], [0.12, 0, 1.75], 0.24, 0.2, c, 7); k.bar([0.12, 0, 1.75], [0.3, 0, 1.95], 0.13, 0.17, c, 6); k.bar([0.3, 0, 1.96], [0.5, 0, 1.86], 0.15, 0.07, c, 6)
      for (const s of [-1, 1]) {
        k.bar([-0.05, s * 0.2, 1.5], [0.2, s * 0.26, 1.2], 0.13, 0.08, c, 5); k.bar([0.12, s * 0.16, 1.68], [0.32, s * 0.16, 1.22], 0.07, 0.06, c, 5); k.bar([0.28, s * 0.09, 2.05], [0.18, s * 0.17, 2.26], 0.05, 0.005, c, 4)
        const wing: V3[] = [[-0.05, s * 0.14, 1.75], [-0.3, s * 0.42, 2.45], [-0.42, s * 0.66, 2.05], [-0.36, s * 0.52, 1.75], [-0.3, s * 0.4, 1.5]]; k.poly(wing, shade(c, 0.9)); k.poly(wing.slice().reverse(), shade(c, 0.8))
      }
    })
  },
  gibbet: k => { k.plain(() => k.box(-0.7, 0.7, -0.7, 0.7, -0.2, 0.25, STONE)); k.beam([-0.45, 0, 0.2], [-0.45, 0, 3.6], 0.2, TIMBER_DARK); k.beam([-0.55, 0, 3.5], [0.75, 0, 3.5], 0.16, TIMBER_DARK); k.beam([-0.45, 0, 2.8], [0.1, 0, 3.45], 0.1, TIMBER_DARK); k.plain(() => { k.beam([0.5, 0, 3.45], [0.5, 0, 3], 0.03, IRON); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, p = (r: number, z: number): V3 => [0.5 + Math.cos(a) * r, Math.sin(a) * r, z]; k.beam(p(0.03, 3), p(0.27, 2.7), 0.03, IRON); k.beam(p(0.27, 2.7), p(0.27, 1.7), 0.03, IRON); k.beam(p(0.27, 1.7), p(0.03, 1.55), 0.03, IRON) } for (const z of [2.68, 2.2, 1.7]) k.tube(0.5, 0, 0.285, z, 0.285, z + 0.05, IRON, 8, null) }) },
  coffins: k => { const one = (x: number, z: number, t: number, c: Rgb) => k.at(x, 0, t, () => { const o: [number, number][] = [[-0.14, -0.95], [0.14, -0.95], [0.24, 0.45], [0.13, 0.95], [-0.13, 0.95], [-0.24, 0.45]]; k.poly(o.map(([a, b]): V3 => [a, b, z + 0.36]), shade(c, 1.12)); o.forEach(([a, b], i) => { const [d, e] = at(o, i + 1); k.poly([[a, b, z], [d, e, z], [d, e, z + 0.36], [a, b, z + 0.36]], c) }); k.plain(() => { k.box(-0.025, 0.025, -0.3, 0.6, z + 0.36, z + 0.375, IRON); k.box(-0.11, 0.11, 0.25, 0.3, z + 0.36, z + 0.375, IRON) }) }); one(-0.2, 0, 0.03, [92, 70, 54]); one(0.26, 0, -0.04, [74, 58, 48]); one(0, 0.38, 0.12, [104, 82, 62]) },
  ravens: k => { k.beam([0, 0, -0.3], [0.02, 0.03, 2.1], 0.13, TIMBER_DARK); k.beam([0, -0.45, 1.75], [0.02, 0.45, 1.85], 0.08, TIMBER_DARK); k.plain(() => { for (const [y, z, s] of [[0.02, 2.1, 1], [-0.36, 1.82, -1]] as const) { k.bar([0, y - 0.14 * s, z + 0.09], [0, y + 0.1 * s, z + 0.2], 0.05, 0.085, INK, 6); k.bar([0, y + 0.1 * s, z + 0.23], [0, y + 0.19 * s, z + 0.27], 0.065, 0.05, INK, 6); k.bar([0, y + 0.19 * s, z + 0.27], [0, y + 0.29 * s, z + 0.24], 0.03, 0.005, [70, 66, 62], 4); k.bar([0, y - 0.12 * s, z + 0.09], [0, y - 0.32 * s, z + 0.02], 0.05, 0.03, INK, 4) } }) },
  tomb: k => { const c: Rgb = [176, 172, 166]; k.plain(() => { k.box(-0.62, 0.62, -1.1, 1.1, -0.2, 0.18, shade(c, 0.85)); k.box(-0.48, 0.48, -0.95, 0.95, 0.18, 0.78, c); k.box(-0.56, 0.56, -1.03, 1.03, 0.78, 0.92, shade(c, 1.08), true); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) k.box(s > 0 ? 0.48 : -0.52, s > 0 ? 0.52 : -0.48, -0.78 + i * 0.44, -0.54 + i * 0.44, 0.28, 0.68, shade(c, 0.8)); k.bar([0, -0.8, 1], [0, 0.4, 1.02], 0.13, 0.2, c, 7); k.tube(0, 0.66, 0.13, 0.92, 0.1, 1.14, c, 7); k.box(-0.17, 0.17, 0.5, 0.86, 0.92, 0.97, shade(c, 0.9)); k.beam([0, 0.15, 1.24], [0, -0.55, 1.12], 0.05, shade(c, 0.8)) }) },
  thorns: k => { tub(k, 0.29, 0.44, [96, 92, 96], 6); k.plain(() => { for (let i = 0; i < 11; i++) { const a = i * 2.4, r = 0.1 + (i % 4) * 0.05, p: V3 = [Math.cos(a) * r, Math.sin(a) * r, 0.75 + (i % 3) * 0.12], q: V3 = [Math.cos(a + 0.5) * (r + 0.13), Math.sin(a + 0.5) * (r + 0.13), 1.05 + (i % 5) * 0.09]; k.beam([0, 0, 0.4], p, 0.035, [70, 56, 52]); k.beam(p, q, 0.025, [70, 56, 52]); if (i % 3 === 0) k.tube(q[0], q[1], 0.05, q[2] - 0.03, 0.03, q[2] + 0.06, [136, 28, 44], 5) } }) },

  // ---- wooden town, fjord, mountains ----
  sledge: k => { for (const s of [-1, 1]) { k.box(s * 0.32 - 0.03, s * 0.32 + 0.03, -0.95, 0.75, -0.02, 0.06, WOOD); k.beam([s * 0.32, 0.72, 0.02], [s * 0.32, 1.02, 0.24], 0.06, WOOD); k.beam([s * 0.32, 1.02, 0.24], [s * 0.3, 0.98, 0.52], 0.05, WOOD); for (const y of [-0.7, 0, 0.6]) k.beam([s * 0.32, y, 0.03], [s * 0.3, y, 0.34], 0.05, TIMBER) } k.box(-0.38, 0.38, -0.92, 0.72, 0.34, 0.4, PALE, true); k.poly([[-0.38, -0.92, 0.4], [0.38, -0.92, 0.4], [0.38, -1.05, 0.85], [-0.38, -1.05, 0.85]], WOOD); k.poly([[0.38, -0.92, 0.4], [-0.38, -0.92, 0.4], [-0.38, -1.05, 0.85], [0.38, -1.05, 0.85]], WOOD); k.sack(-0.08, -0.45, 0.4, 0.9); k.sack(0.1, 0.05, 0.4, 0.85, [196, 180, 146]); k.beam([-0.3, 0.98, 0.52], [0.3, 0.98, 0.52], 0.05, TIMBER) },
  samovar: k => { k.box(-0.36, 0.36, -0.85, 0.85, 0.7, 0.77, WOOD, true); for (const y of [-0.6, 0.6]) k.box(-0.26, 0.26, y - 0.05, y + 0.05, -0.12, 0.7, TIMBER); for (const s of [-0.7, 0.7]) { k.box(s - 0.14, s + 0.14, -0.82, 0.82, 0.4, 0.46, WOOD, true); for (const y of [-0.6, 0.6]) k.box(s - 0.1, s + 0.1, y - 0.05, y + 0.05, -0.12, 0.4, TIMBER) } k.plain(() => { k.box(-0.2, 0.2, -0.86, 0.86, 0.77, 0.776, SNOW); for (const s of [-1, 1]) k.box(-0.2, 0.2, s * 0.8 - 0.03, s * 0.8 + 0.03, 0.776, 0.78, RED) }); turned(k, 0, 0, [[0.11, 0.78], [0.07, 0.86], [0.16, 0.98], [0.17, 1.14], [0.08, 1.24], [0.09, 1.3], [0.03, 1.38]], GOLD, 10); k.plain(() => { k.beam([0.15, 0, 0.98], [0.26, 0, 0.95], 0.035, GOLD); for (const [x, y] of [[0.2, -0.4], [-0.2, 0.35], [0.18, 0.45], [-0.2, -0.45]] as const) k.tube(x, y, 0.05, 0.78, 0.055, 0.88, at([RED, SNOW], y > 0 ? 0 : 1), 6, [120, 70, 40]); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.tube(Math.cos(a) * 0.09, 0.62 + Math.sin(a) * 0.09, 0.045, 0.78, 0.035, 0.84, [196, 138, 72], 5) } }) },
  idol: (k, v) => { const c: Rgb = v ? [122, 92, 64] : [146, 112, 76]; k.tube(0, 0, 0.23, -0.3, 0.2, 1.25, c, 8, null); k.tube(0, 0, 0.24, 1.25, 0.24, 1.33, shade(c, 0.7), 8); k.tube(0, 0, 0.2, 1.33, 0.19, 1.95, shade(c, 1.1), 8); k.tube(0, 0, 0.25, 1.95, 0.05, 2.3, shade(c, 0.75), 8); k.plain(() => { for (const s of [-1, 1]) { k.box(0.17, 0.2, s * 0.08 - 0.03, s * 0.08 + 0.03, 1.72, 1.76, INK, true); k.beam([0.19, s * 0.02, 1.83], [0.19, s * 0.13, 1.8], 0.035, shade(c, 0.6)) } k.bar([0.18, 0, 1.78], [0.24, 0, 1.6], 0.025, 0.04, c, 5); k.poly([[0.2, -0.1, 1.5], [0.24, 0, 1.12], [0.2, 0.1, 1.5]], shade(c, 0.7)); for (const z of [0.35, 0.75]) k.tube(0, 0, 0.225, z, 0.222, z + 0.07, v ? RED : shade(c, 0.65), 8, null) }) },
  mushrooms: k => { rail(k, 1.75, 1.7); k.plain(() => { for (let i = 0; i < 9; i++) { const y = -1.5 + i * 0.375, low = 0.75 + ((i * 3) % 4) * 0.1; k.beam([0, y, 1.7], [0, y, low], 0.015, ROPE); for (let z = low; z < 1.6; z += 0.17) k.tube(0, y, 0.09, z, 0.03, z + 0.07, at([[150, 98, 60], [186, 138, 88], [120, 74, 48]] as Rgb[], i + Math.round(z * 6)), 6, null) } }) },
  birch: k => { for (const [x, y, r, h, i] of [[-0.12, -0.42, 0.21, 0.5, 0], [-0.05, 0.12, 0.25, 0.42, 1], [0.12, 0.47, 0.17, 0.34, 2]] as const) k.plain(() => { k.tube(x, y, r, 0, r, h, [226, 212, 184], 10, null); for (const z of [0.02, h - 0.07]) k.tube(x, y, r + 0.012, z, r + 0.012, z + 0.05, [156, 104, 62], 10, null); k.tube(x, y, r * 0.96, h - 0.03, r * 0.4, h + r * 0.35, at([[176, 36, 48], [62, 60, 104], [214, 142, 52]] as Rgb[], i), 8); k.beam([x, y - r, h - 0.05], [x, y - r * 0.6, h + 0.26], 0.03, [156, 104, 62]); k.beam([x, y - r * 0.6, h + 0.26], [x, y + r * 0.6, h + 0.26], 0.03, [156, 104, 62]); k.beam([x, y + r * 0.6, h + 0.26], [x, y + r, h - 0.05], 0.03, [156, 104, 62]) }) },
  drakkar: (k, v) => {
    longHull(k, 3.9, 0.95, shade(TIMBER, 1.1), 0.9, 0.5)
    k.box(-0.07, 0.07, -0.07, 0.07, 0, 4.9, TIMBER); k.beam([-1.25, 0.05, 4.4], [1.25, 0.05, 4.4], 0.1, TIMBER_DARK)
    const c = at([RED, [52, 78, 112], [184, 142, 58]] as Rgb[], v)
    for (let i = 0; i < 6; i++) { const a = -1.2 + i * 0.4, b = a + 0.4; k.sheet([[a, 0.32, 1.9], [b, 0.32, 1.9], [b, 0.1, 4.36], [a, 0.1, 4.36]], i % 2 ? CANVAS : c) }
    k.plain(() => { for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const y = -1.5 + i * 0.75, x = s * 0.95 * (1 - Math.abs(y / 3.9) ** 2.4); k.bar([x + s * 0.02, y, 0.5], [x + s * 0.07, y, 0.5], 0.25, 0.25, at([c, GOLD, CANVAS], i), 9); k.bar([x + s * 0.07, y, 0.5], [x + s * 0.11, y, 0.5], 0.07, 0.04, IRON, 6) } })
    // Dragon head and a curled tail.
    const neck: V3[] = [[0, 3.75, 1.2], [0, 4.12, 1.75], [0, 4.1, 2.3], [0, 4.3, 2.6]], tail: V3[] = [[0, -3.75, 1.2], [0, -4.1, 1.7], [0, -4.05, 2.15], [0, -3.75, 2.2]]
    for (const p of [neck, tail]) for (let i = 0; i < 3; i++) k.bar(p[i]!, p[i + 1]!, 0.13 - i * 0.02, 0.11 - i * 0.02, TIMBER, 6)
    k.bar([0, 4.2, 2.62], [0, 4.62, 2.5], 0.15, 0.08, TIMBER, 6); for (const s of [-1, 1]) k.beam([s * 0.07, 4.2, 2.7], [s * 0.12, 3.98, 2.95], 0.05, TIMBER_DARK)
  },
  shields: k => { for (const y of [-0.9, 0.9]) { k.beam([-0.25, y, -0.1], [-0.05, y, 1.3], 0.09, TIMBER_DARK); k.beam([0.25, y, -0.1], [-0.05, y, 1.1], 0.07, TIMBER_DARK) } for (const z of [0.4, 1.15]) k.beam([0, -0.98, z], [0, 0.98, z], 0.08); k.plain(() => { [-0.62, 0, 0.62].forEach((y, i) => { const c = at([RED, [58, 86, 116], [196, 156, 70]] as Rgb[], i); k.bar([0.1, y, 0.62], [0.15, y, 0.64], 0.3, 0.3, c, 12); k.bar([0.152, y, 0.64], [0.158, y, 0.641], 0.2, 0.2, CANVAS, 12); k.bar([0.15, y, 0.64], [0.22, y, 0.66], 0.08, 0.05, IRON, 7) }) }); for (const y of [-0.32, 0.32]) { k.beam([0.2, y, 0], [0.02, y, 1.5], 0.045, PALE); k.plain(() => { const p: V3[] = [[0.05, y, 1.28], [0.02, y + 0.24, 1.16], [0, y + 0.24, 1.56], [0.02, y, 1.44]]; k.poly(p, [176, 180, 186]); k.poly(p.slice().reverse(), [150, 154, 160]) }) } },
  stockfish: k => { for (const y of [-1.35, 0, 1.35]) { k.beam([-0.42, y, -0.1], [0.06, y, 2.4], 0.09); k.beam([0.42, y, -0.1], [-0.06, y, 2.4], 0.09) } for (const [x, z] of [[0, 2.3], [-0.2, 1.4], [0.2, 1.4]] as const) { k.beam([x, -1.45, z], [x, 1.45, z], 0.06, WOOD); k.plain(() => { for (let i = 0; i < 11; i++) { const y = -1.25 + i * 0.25, c = at([[214, 200, 168], [196, 180, 146]] as Rgb[], i); k.bar([x, y, z - 0.04], [x + 0.02, y + 0.03, z - 0.42], 0.03, 0.07, c, 5); k.bar([x + 0.02, y + 0.03, z - 0.42], [x + 0.02, y + 0.03, z - 0.62], 0.07, 0.02, c, 5) } }) } },
  furs: k => { rail(k, 1, 1.65); k.hang(1.67, () => [-0.62, 0, 0.62].forEach((y, i) => { const c = at([[124, 88, 60], [206, 198, 186], [84, 68, 58]] as Rgb[], i), low = 0.55 + (i % 2) * 0.2; k.sheet([[0.08, y - 0.12, low], [0.09, y + 0.12, low], [0.07, y + 0.27, low + 0.25], [0.04, y + 0.22, 1.67], [0.04, y - 0.22, 1.67], [0.07, y - 0.27, low + 0.25]], c); k.sheet([[-0.07, y + 0.2, low + 0.5], [-0.07, y - 0.2, low + 0.5], [-0.03, y - 0.22, 1.67], [-0.03, y + 0.22, 1.67]], shade(c, 0.85)) })) },
  runestone: (k, v) => slab(k, v, [140, 138, 134], [96, 44, 36]),
  orecart: (k, v) => { for (const s of [-1, 1]) for (const y of [-0.45, 0.45]) k.at(s * 0.36, y, Math.PI / 2, () => k.plain(() => k.bar([0, -0.04, 0.17], [0, 0.04, 0.17], 0.17, 0.17, IRON, 9))); const a: V3[] = [[-0.26, -0.62, 0.22], [0.26, -0.62, 0.22], [0.26, 0.62, 0.22], [-0.26, 0.62, 0.22]], b: V3[] = [[-0.38, -0.8, 0.82], [0.38, -0.8, 0.82], [0.38, 0.8, 0.82], [-0.38, 0.8, 0.82]]; for (let i = 0; i < 4; i++) k.poly([a[i]!, at(a, i + 1), at(b, i + 1), b[i]!], shade(WOOD, 0.9 + (i % 2) * 0.12)); k.poly(b, [66, 58, 54]); k.plain(() => { for (const y of [-0.45, 0.45]) for (const s of [-1, 1]) k.beam([s * 0.29, y, 0.24], [s * 0.4, y, 0.83], 0.05, IRON); for (let i = 0; i < 12; i++) { const x = -0.2 + (i % 3) * 0.2, y = -0.58 + Math.floor(i / 3) * 0.38, r = 0.13 + ((i * 5) % 4) * 0.02, c = v ? at([[212, 172, 74], [112, 106, 104], [104, 176, 190], [124, 116, 110]] as Rgb[], i) : at([[118, 104, 94], [146, 96, 66], [98, 94, 96]] as Rgb[], i); k.tube(x, y, r, 0.78, r * 0.45, 0.98 + ((i * 7) % 3) * 0.05, c, 5) } }) },
  cairn: k => k.plain(() => { let z = -0.1; [0.29, 0.26, 0.22, 0.19, 0.14, 0.09].forEach((r, i) => { const h = 0.2 - i * 0.015, x = Math.sin(i * 2.1) * 0.03, y = Math.cos(i * 2.7) * 0.03, c = shade(STONE, 0.78 + ((i * 3) % 4) * 0.09); k.tube(x, y, r * 0.8, z, r, z + h * 0.5, c, 7, null); k.tube(x, y, r, z + h * 0.5, r * 0.75, z + h, c, 7); z += h }) }),
  goat: (k, v) => { const c = at([[226, 218, 202], [132, 100, 74], [92, 86, 84]] as Rgb[], v), top = beast(k, { legs: 0.4, body: 0.2, long: 0.75, coat: c, neck: 0.3, reach: 0.06, head: 0.22 }); k.plain(() => { for (const s of [-1, 1]) { k.bar([s * 0.04, top[1], top[2] + 0.07], [s * 0.08, top[1] - 0.1, top[2] + 0.24], 0.028, 0.018, [88, 78, 66], 5); k.bar([s * 0.08, top[1] - 0.1, top[2] + 0.24], [s * 0.12, top[1] - 0.22, top[2] + 0.22], 0.018, 0.004, [88, 78, 66], 5) } k.bar([0, top[1] + 0.15, top[2] - 0.12], [0, top[1] + 0.14, top[2] - 0.25], 0.03, 0.005, shade(c, 0.8), 4) }) },
  picks: k => { rail(k, 0.85, 1.05); for (let i = 0; i < 5; i++) { const y = -0.62 + i * 0.31; k.beam([0.3, y, 0], [0.02, y, 1.35], 0.045, PALE); k.plain(() => { if (i % 2) { const p: V3[] = [[0.02, y - 0.12, 1.32], [0.02, y + 0.12, 1.32], [0, y + 0.11, 1.62], [0, y, 1.68], [0, y - 0.11, 1.62]]; k.poly(p, [134, 138, 144]); k.poly(p.slice().reverse(), [112, 116, 122]) } else for (const s of [-1, 1]) k.bar([0.02, y, 1.34], [0.02, y + s * 0.24, 1.26], 0.035, 0.008, [134, 138, 144], 5) }) } },

  // ---- Mesoamerica ----
  stela: (k, v) => {
    const c: Rgb = v ? [196, 182, 152] : [178, 170, 152], h = v ? 2.1 : 2.5, red: Rgb = [158, 72, 54]
    k.plain(() => {
      k.box(-0.33, 0.33, -0.48, 0.48, -0.25, 0.22, shade(c, 0.9)); k.box(-0.17, 0.17, -0.36, 0.36, 0.22, h, c)
      // A lord in a tall headdress between columns of signs.
      k.box(0.17, 0.21, -0.13, 0.13, 0.4, h * 0.56, shade(c, 1.08)); k.box(0.17, 0.25, -0.1, 0.1, h * 0.56, h * 0.7, shade(c, 1.14)); k.box(0.17, 0.22, -0.22, 0.22, h * 0.7, h * 0.78, red); k.box(0.17, 0.21, -0.15, 0.15, h * 0.78, h * 0.94, shade(c, 1.1))
      for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.box(0.17, 0.195, s * 0.27 - 0.055, s * 0.27 + 0.055, 0.45 + i * (h - 0.8) / 6, 0.45 + (i + 0.72) * (h - 0.8) / 6, (i + v) % 3 ? shade(c, 0.78) : red)
    })
  },
  chacmool: k => k.plain(() => {
    const c: Rgb = [172, 164, 148], d = shade(c, 0.88)
    k.box(-0.42, 0.42, -0.7, 0.7, -0.25, 0.22, d)
    // Lies on the back, knees up, the head turned to those who come, a bowl on the belly.
    k.bar([0, -0.3, 0.45], [0, 0.22, 0.52], 0.24, 0.27, c, 8); k.bar([0, 0.22, 0.5], [0, 0.42, 0.78], 0.2, 0.14, c, 7)
    k.box(-0.13, 0.19, 0.34, 0.6, 0.8, 1.12, c); k.box(-0.17, 0.21, 0.32, 0.62, 1.12, 1.22, d); k.box(0.19, 0.215, 0.4, 0.54, 0.9, 0.94, INK)
    for (const s of [-1, 1]) { k.beam([s * 0.17, -0.3, 0.4], [s * 0.19, -0.48, 0.82], 0.16, c); k.beam([s * 0.19, -0.48, 0.82], [s * 0.18, -0.62, 0.25], 0.14, c); k.beam([s * 0.28, 0.25, 0.6], [s * 0.3, 0.3, 0.24], 0.13, c); k.beam([s * 0.3, 0.3, 0.3], [s * 0.16, -0.02, 0.74], 0.1, c) }
    k.tube(0, -0.04, 0.17, 0.7, 0.21, 0.82, d, 9, [92, 48, 40])
  }),
  skullrack: k => {
    const c: Rgb = [184, 174, 152]
    k.plain(() => { k.box(-0.38, 0.38, -0.98, 0.98, -0.25, 0.5, c); k.box(-0.4, 0.4, -1, 1, 0.5, 0.58, shade(c, 1.1)); for (let i = 0; i < 6; i++) k.box(0.38, 0.4, -0.85 + i * 0.3, -0.65 + i * 0.3, 0.12, 0.4, [158, 72, 54]) })
    for (const y of [-0.86, 0, 0.86]) k.beam([0, y, 0.5], [0, y, 2.1], 0.09, TIMBER_DARK)
    for (let j = 0; j < 3; j++) { const z = 0.95 + j * 0.45; k.bar([0, -0.95, z], [0, 0.95, z], 0.025, 0.025, TIMBER, 5); k.plain(() => { for (let i = 0; i < 6; i++) { const y = -0.72 + i * 0.29 + (Math.abs(-0.72 + i * 0.29) < 0.08 ? 0.09 : 0), b = shade(BONE, 0.92 + ((i * 5 + j * 3) % 4) * 0.03); k.tube(0.02, y, 0.07, z - 0.13, 0.115, z + 0.02, b, 6, null); k.tube(0.02, y, 0.115, z + 0.02, 0.05, z + 0.13, b, 6); for (const s of [-1, 1]) k.box(0.1, 0.135, y + s * 0.045 - 0.022, y + s * 0.045 + 0.022, z - 0.02, z + 0.03, INK) } }) }
  },
  firebowl: k => {
    k.plain(() => { k.box(-0.19, 0.19, -0.19, 0.19, -0.2, 0.18, [176, 168, 148]); k.box(-0.11, 0.11, -0.11, 0.11, 0.18, 1.3, [196, 186, 162]); k.box(-0.125, 0.125, -0.125, 0.125, 0.62, 0.86, [158, 72, 54]); k.tube(0, 0, 0.08, 1.3, 0.2, 1.52, [150, 96, 70], 9, [64, 40, 32]) })
    k.glow(() => { k.tube(0, 0, 0.13, 1.5, 0.02, 1.92, [255, 176, 72], 6); k.tube(0.04, -0.03, 0.08, 1.5, 0.01, 1.76, [255, 226, 140], 5) })
  },
  metate: k => {
    const c: Rgb = [112, 108, 106]
    k.plain(() => { for (const [x, y, h] of [[-0.22, -0.16, 0.36], [-0.22, 0.16, 0.36], [0.22, 0, 0.16]] as const) k.tube(x, y, 0.045, -0.05, 0.06, h, c, 5); k.poly([[0.32, -0.2, 0.18], [0.32, 0.2, 0.18], [-0.32, 0.2, 0.42], [-0.32, -0.2, 0.42]], shade(c, 1.15)); k.poly([[0.32, 0.2, 0.1], [0.32, -0.2, 0.1], [-0.32, -0.2, 0.34], [-0.32, 0.2, 0.34]], shade(c, 0.7)); for (const s of [-1, 1]) { const side: V3[] = [[0.32, s * 0.2, 0.1], [-0.32, s * 0.2, 0.34], [-0.32, s * 0.2, 0.42], [0.32, s * 0.2, 0.18]]; k.poly(s > 0 ? side.reverse() : side, c) } k.poly([[0.32, -0.2, 0.1], [0.32, 0.2, 0.1], [0.32, 0.2, 0.18], [0.32, -0.2, 0.18]], c); k.bar([0, -0.27, 0.35], [0, 0.27, 0.35], 0.05, 0.05, shade(c, 1.3), 7); k.tube(0.14, 0, 0.1, 0.24, 0.02, 0.31, [238, 218, 150], 6) })
    k.basket(0.2, 0.33, 0.11, 0.14, [226, 190, 84])
  },
  mats: (k, v) => {
    k.plain(() => { k.box(-0.46, 0.46, -1.18, 1.18, -0.05, 0.03, [204, 180, 120]); for (let i = 0; i < 5; i++) k.box(-0.46, 0.46, -1.05 + i * 0.5, -1 + i * 0.5, 0.03, 0.034, [158, 96, 62]) })
    const goods: [Rgb, number][] = [[[232, 190, 70], 1], [[186, 44, 34], 0], [[98, 58, 40], 0], [[214, 74, 48], 0], [[92, 128, 58], 1], [[60, 54, 72], 0]]
    for (let i = 0; i < 4; i++) {
      const y = -0.86 + i * 0.57, [c, cobs] = at(goods, i + v * 2)
      if (cobs) k.plain(() => { for (let j = 0; j < 7; j++) { const a = j * 0.9, x = Math.cos(a) * 0.14 * (j % 3), q = y + Math.sin(a) * 0.1, z = 0.07 + (j > 4 ? 0.08 : 0); k.bar([x - 0.13, q - 0.03, z], [x + 0.13, q + 0.04, z], 0.045, 0.025, j % 4 ? c : shade(c, 0.75), 5) } })
      else if ((i + v) % 2) k.basket(-0.05, y, 0.2, 0.18, c, 0.03); else k.heap(0, y, 0.22, 0.2, c, 7)
    }
    k.plain(() => pot(k, -0.3, 1, 0.42, CLAY, 0.03))
  },
  clothstall: (k, v) => {
    const w = 1.65, d = 1.05, c: Rgb = at([[226, 212, 180], [206, 184, 142], [214, 190, 168], [190, 184, 158]] as Rgb[], v), n = 6
    booth(k, v, w, d, 1.98, 2.38)
    // The cloth sags between its posts.
    const z = (t: number, s: number) => 2.02 + (1 - t) * 0.5 - 0.2 * (1 - s * s) * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)), x = (t: number) => -d - 0.15 + t * (2 * d + 0.55)
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const a = (i / n) * 2 - 1, b = ((i + 1) / n) * 2 - 1, p = j / 3, q = (j + 1) / 3, y = w + 0.15; k.sheet([[x(q), a * y, z(q, a)], [x(q), b * y, z(q, b)], [x(p), b * y, z(p, b)], [x(p), a * y, z(p, a)]], shade(c, 1 - 0.05 * (j % 2))) }
    for (let i = 0; i < n; i++) { const a = (i / n) * 2 - 1, b = ((i + 1) / n) * 2 - 1, y = w + 0.15; k.sheet([[x(1), a * y, z(1, a) - 0.16], [x(1), b * y, z(1, b) - 0.16], [x(1), b * y, z(1, b)], [x(1), a * y, z(1, a)]], shade(c, 0.88)) }
  },
  sailstall: (k, v) => {
    const w = 1.6, d = 1, c: Rgb = at([[214, 176, 118], [188, 96, 62], [226, 208, 168], [92, 128, 128]] as Rgb[], v), up: V3[] = [[d + 0.3, -w - 0.2, 2.75], [d + 0.3, w + 0.2, 2.1], [-d - 0.3, w + 0.2, 2.8], [-d - 0.3, -w - 0.2, 2.15]], mid: V3 = [0, 0, 2.3]
    for (const [x, y, z] of up) k.beam([x * 0.96, y * 0.98, -0.25], [x, y, z + 0.1], 0.09, TIMBER)
    k.sheet([up[0]!, up[1]!, mid], c); k.sheet([up[1]!, up[2]!, mid], shade(c, 0.94)); k.sheet([up[2]!, up[3]!, mid], c); k.sheet([up[3]!, up[0]!, mid], shade(c, 0.94))
    k.box(d - 0.7, d, -w + 0.1, w - 0.1, -0.2, 0.75, shade(TIMBER, 1.15))
    for (let i = 0; i < 5; i++) { const y = -1.25 + i * 0.62; if (i % 2) pot(k, d - 0.35, y, 0.4, CLAY, 0.75); else k.basket(d - 0.35, y, 0.24, 0.14, at(WARES, i + v), 0.75) }
    k.plain(() => k.box(-d + 0.1, 0.1, -w + 0.2, w - 0.2, -0.05, 0.03, at([[158, 62, 48], [62, 92, 112], [176, 128, 62]] as Rgb[], v))); for (const y of [-0.9, 0, 0.9]) k.sack(-0.5, y, 0.02, 0.8)
  },
  boardstall: (k, v) => {
    const w = 1.6, d = 1, tone = shade(TIMBER, 1.05 + v * 0.12)
    booth(k, v, w, d, 2.05, 2.05)
    for (const x of [-d, d]) k.beam([x, -w - 0.25, 2.05], [x, w + 0.25, 2.05], 0.11, TIMBER_DARK)
    k.roof(d + 0.42, w + 0.3, 1.94, 0.85, tone)
    // Battens over the joints of the planks.
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const y = -w - 0.15 + i * ((2 * w + 0.3) / 6); k.beam([s * (d + 0.42), y, 1.97], [0, y, 2.82], 0.05, shade(tone, 0.8)) }
    k.beam([0, -w - 0.34, 2.82], [0, w + 0.34, 2.82], 0.1, TIMBER_DARK)
  },
  curtainstall: (k, v) => {
    const w = 1.6, d = 1, c: Rgb = at([[48, 64, 104], [140, 48, 44], [70, 92, 74], [218, 206, 178]] as Rgb[], v), tile: Rgb = [88, 92, 98]
    booth(k, v, w, d, 2.12, 2.12)
    for (const x of [-d, d]) k.beam([x, -w - 0.2, 2.12], [x, w + 0.2, 2.12], 0.1, TIMBER_DARK)
    k.roof(d + 0.42, w + 0.3, 2.06, 0.62, tile); k.beam([0, -w - 0.34, 2.69], [0, w + 0.34, 2.69], 0.14, shade(tile, 0.8))
    for (let i = 0; i < 5; i++) { const a = -w + 0.06 + i * ((2 * w - 0.08) / 5); k.sheet([[d + 0.07, a, 1.56], [d + 0.07, a + 0.58, 1.56], [d + 0.07, a + 0.58, 2.08], [d + 0.07, a, 2.08]], i === 2 && c[0] < 200 ? [222, 212, 188] : c) }
  },
  palmstall: (k, v) => {
    const w = 1.6, d = 1, straw: Rgb = at([[178, 150, 92], [164, 140, 84], [190, 164, 106]] as Rgb[], v)
    for (const x of [-d, d]) for (const y of [-w, w]) k.beam([x, y, -0.25], [x, y, 2.05], 0.1, TIMBER)
    for (const x of [-d, d]) k.beam([x, -w - 0.2, 2.02], [x, w + 0.2, 2.02], 0.08, TIMBER)
    // Two layers of leaves, the upper one shorter.
    k.at(0, 0, 0, () => { k.roof(d + 0.35, w + 0.4, 2, 0.95, straw); k.roof(d * 0.72, w + 0.5, 2.36, 0.68, shade(straw, 1.12)) })
    k.plain(() => {
      k.box(-d + 0.1, d - 0.1, -w + 0.1, w - 0.1, -0.05, 0.03, [206, 184, 128]); for (let i = 0; i < 4; i++) k.box(-d + 0.1, d - 0.1, -1.3 + i * 0.8, -1.22 + i * 0.8, 0.03, 0.034, [158, 72, 54])
      for (let i = 0; i < 4; i++) pot(k, -0.55, -1.15 + i * 0.75, 0.3 + ((i + v) % 3) * 0.14, i % 2 ? CLAY : [196, 150, 104], 0.03)
    })
    for (let i = 0; i < 5; i++) { const c = at([[232, 190, 70], [186, 44, 34], [92, 128, 58], [98, 58, 40], [214, 110, 60]] as Rgb[], i + v); if (i % 2) k.basket(0.3, -1.2 + i * 0.6, 0.24, 0.24, c, 0.03); else k.heap(0.35, -1.2 + i * 0.6, 0.27, 0.24, c, 7) }
  },
  agave: (k, v) => k.plain(() => {
    const c: Rgb = v ? [92, 132, 112] : [122, 148, 92]
    for (let i = 0; i < 15; i++) { const a = i * 2.4, r = 0.34 - i * 0.017, h = 0.24 + i * 0.045, w = 0.055, x = Math.cos(a), y = Math.sin(a), tone = shade(c, 0.85 + (i % 5) * 0.07), tip: V3 = [x * r, y * r, h], mid = (s: number): V3 => [x * r * 0.55 - y * s * w, y * r * 0.55 + x * s * w, h * 0.5]
      k.sheet([[x * 0.03 + y * w * 0.5, y * 0.03 - x * w * 0.5, 0], mid(-1), tip, mid(1), [x * 0.03 - y * w * 0.5, y * 0.03 + x * w * 0.5, 0]], tone) }
  }),
  turkeys: (k, v) => k.plain(() => {
    for (const [x, y, turn, big] of [[-0.08, -0.3, 0.5, 1], [0.1, 0.28, -2.2, v ? 0.8 : 0.9]] as const) k.at(x, y, turn, () => {
      const b = big * 0.9, c: Rgb = at([[74, 54, 44], [96, 72, 54]] as Rgb[], v + (big < 1 ? 1 : 0)), red: Rgb = [178, 58, 46]
      for (const s of [-1, 1]) k.beam([0, s * 0.06 * b, 0], [0, s * 0.05 * b, 0.2 * b], 0.025, [150, 104, 70])
      k.bar([-0.14 * b, 0, 0.32 * b], [0.02, 0, 0.33 * b], 0.09 * b, 0.14 * b, c, 7); k.bar([0.02, 0, 0.33 * b], [0.14 * b, 0, 0.38 * b], 0.14 * b, 0.06 * b, c, 7); k.bar([0.12 * b, 0, 0.38 * b], [0.18 * b, 0, 0.58 * b], 0.04 * b, 0.03 * b, [108, 128, 150], 5); k.box(0.16 * b, 0.27 * b, -0.025, 0.025, 0.56 * b, 0.63 * b, red)
      // The cock spreads its tail.
      if (big === 1) { const fan: V3[] = Array.from({ length: 7 }, (_, i) => { const t = (i / 6) * Math.PI; return [-0.2 * b, Math.cos(t) * 0.2 * b, 0.34 * b + Math.sin(t) * 0.27 * b] }); k.sheet(fan, shade(c, 1.25)); k.sheet(fan.map(([, q, z]): V3 => [-0.19 * b, q * 0.7, 0.34 * b + (z - 0.34 * b) * 0.7]), [196, 150, 96]) } else k.beam([-0.12 * b, 0, 0.33 * b], [-0.3 * b, 0, 0.3 * b], 0.09, shade(c, 0.8), 0.03)
    })
  }),
  canoe: (k, v) => {
    k.plain(() => longHull(k, 2.75, 0.5, at([[122, 82, 52], [142, 96, 60], [104, 74, 52]] as Rgb[], v), 0.12, 0.34))
    k.beam([0.2, -0.6, 0.38], [0.34, 1.4, 0.42], 0.05, PALE, 0.04)
    if (v === 0) { k.basket(0, 0.7, 0.24, 0.3, [226, 190, 84], 0.1); k.basket(0, 0.1, 0.24, 0.28, [186, 44, 34], 0.1) } else if (v === 1) { k.sack(0, 0.6, 0.1, 0.9); k.plain(() => pot(k, 0, 0, 0.7, CLAY, 0.1)) }
  },
  // ---- the east ----
  paperlamp: k => { k.beam([0, 0, -0.2], [0, 0, 2.75], 0.1, [120, 40, 34]); k.beam([-0.05, 0, 2.6], [0.42, 0, 2.68], 0.07, [120, 40, 34]); k.plain(() => { k.tube(0, 0, 0.18, -0.15, 0.15, 0.14, STONE, 8); k.beam([0.36, 0, 2.66], [0.36, 0, 2.45], 0.02, IRON); k.tube(0.36, 0, 0.1, 2.42, 0.1, 2.47, IRON, 8); k.tube(0.36, 0, 0.1, 1.84, 0.1, 1.89, IRON, 8); k.beam([0.36, 0, 1.84], [0.36, 0, 1.62], 0.035, GOLD) }); k.glow(() => { k.tube(0.36, 0, 0.11, 1.89, 0.21, 2.05, [236, 92, 58], 9, null); k.tube(0.36, 0, 0.21, 2.05, 0.21, 2.27, [246, 112, 66], 9, null); k.tube(0.36, 0, 0.21, 2.27, 0.11, 2.42, [236, 92, 58], 9, null) }) },
  bonsai: k => { k.plain(() => { k.box(-0.28, 0.28, -0.32, 0.32, 0.08, 0.3, [62, 92, 112], true); for (const x of [-0.2, 0.2]) for (const y of [-0.24, 0.24]) k.box(x - 0.05, x + 0.05, y - 0.05, y + 0.05, -0.05, 0.08, [48, 74, 92]); k.box(-0.24, 0.24, -0.28, 0.28, 0.26, 0.31, [104, 116, 66]); const t: Rgb = [104, 78, 58]; k.beam([0, -0.1, 0.28], [0.05, 0.08, 0.55], 0.09, t); k.beam([0.05, 0.08, 0.55], [-0.02, -0.02, 0.85], 0.07, t); k.beam([0.05, 0.08, 0.55], [0.02, 0.28, 0.68], 0.05, t); for (const [x, y, z, r] of [[-0.02, -0.03, 0.82, 0.24], [0.02, 0.28, 0.64, 0.16], [0.02, -0.24, 0.62, 0.14]] as const) { k.tube(x, y, r * 0.6, z, r, z + 0.06, shade(LEAF, 0.75), 8, null); k.tube(x, y, r, z + 0.06, r * 0.4, z + 0.18, shade(LEAF, 0.9), 8) } }) },
  teatable: k => { lowTable(k, [92, 50, 40], [[70, 96, 120], [70, 96, 120], [168, 60, 48], [168, 60, 48]], [196, 186, 132]); turned(k, 0, 0, [[0.05, 0.4], [0.1, 0.45], [0.1, 0.5], [0.04, 0.56]], [70, 92, 86], 8); k.plain(() => { k.beam([0.08, 0, 0.47], [0.17, 0, 0.53], 0.025, [70, 92, 86]); for (const [x, y] of [[-0.22, -0.2], [0.2, 0.24], [0.2, -0.24], [-0.2, 0.22]] as const) k.tube(x, y, 0.03, 0.4, 0.045, 0.45, SNOW, 6, [126, 140, 70]) }) },
  lion: k => { const c: Rgb = [178, 172, 158]; plinth(k, 0.42, 0.75, c); k.plain(() => { k.bar([-0.2, 0, 0.95], [0.1, 0, 1.3], 0.24, 0.2, c, 8); for (const s of [-1, 1]) { k.bar([0.12, s * 0.13, 1.3], [0.24, s * 0.14, 0.76], 0.09, 0.09, c, 6); k.bar([-0.12, s * 0.2, 0.9], [0.12, s * 0.22, 0.8], 0.13, 0.08, c, 6) } k.tube(0.14, 0, 0.18, 1.28, 0.29, 1.44, shade(c, 0.88), 9, null); k.tube(0.14, 0, 0.29, 1.44, 0.24, 1.66, shade(c, 0.88), 9, null); k.tube(0.14, 0, 0.24, 1.66, 0.08, 1.8, shade(c, 0.88), 9); k.box(0.28, 0.5, -0.15, 0.15, 1.36, 1.6, c, true); k.box(0.47, 0.51, -0.12, 0.12, 1.42, 1.46, INK, true); for (const s of [-1, 1]) k.box(0.48, 0.52, s * 0.09 - 0.03, s * 0.09 + 0.03, 1.52, 1.57, INK, true); k.bar([-0.34, 0, 0.95], [-0.38, 0, 1.45], 0.1, 0.03, shade(c, 0.88), 6) }) },
  rickshaw: k => { handles(k); k.box(-0.3, 0.3, -0.25, 0.4, 0.45, 0.52, [92, 48, 40], true); k.box(-0.3, 0.3, 0.32, 0.4, 0.5, 1.05, [120, 44, 38], true); k.plain(() => k.box(-0.27, 0.27, -0.2, 0.32, 0.52, 0.64, [58, 80, 108])); for (const s of [-1, 1]) { k.box(s * 0.31 - 0.03, s * 0.31 + 0.03, -0.2, 0.4, 0.5, 0.8, [92, 48, 40], true); k.at(s * 0.42, 0.12, Math.PI / 2, () => k.wheel(0, 0, 0.46, 0.46, 0.05, [70, 42, 36])) } for (const [a, b, c, d] of [[0.42, 1.0, 0.36, 1.45], [0.36, 1.45, 0.05, 1.66], [0.05, 1.66, -0.35, 1.58]] as const) k.sheet([[-0.34, a, b], [0.34, a, b], [0.34, c, d], [-0.34, c, d]], INK) },
  ricebales: k => { const c: Rgb = [208, 180, 108]; for (const [x, z] of [[-0.42, 0.27], [0.14, 0.27], [-0.14, 0.74]] as const) for (const y of [-0.52, 0.5]) k.plain(() => { k.bar([x, y - 0.42, z], [x, y + 0.42, z], 0.26, 0.26, shade(c, z > 0.5 ? 1.08 : 0.95), 9, shade(c, 0.8)); for (const q of [-0.28, 0, 0.28]) k.bar([x, y + q - 0.025, z], [x, y + q + 0.025, z], 0.273, 0.273, [150, 118, 66], 9, null) }) },
  junk: (k, v) => {
    longHull(k, 3.9, 1.05, at([[112, 66, 48], [96, 82, 66], [132, 58, 44]] as Rgb[], v), 0.75, 0.55)
    k.box(-0.62, 0.62, -3, -1.6, 0.4, 1.35, shade(TIMBER, 1.05)); k.box(-0.75, 0.75, -3.1, -1.5, 1.35, 1.43, [92, 48, 40], true)
    const sail = (y: number, h: number, w: number) => { k.box(-0.07, 0.07, y - 0.07, y + 0.07, 0, h + 0.4, TIMBER); const n = 5, c = at([[176, 92, 56], [196, 164, 104], [160, 62, 48]] as Rgb[], v), row = (i: number): [number, number, number] => { const t = i / n; return [y - w * (0.35 - t * 0.1), y + w * (0.65 - t * t * 0.45), 1.35 + (h - 1.35) * t] }; for (let i = 0; i < n; i++) { const [a, b, z] = row(i), [d, e, q] = row(i + 1); k.sheet([[0.1, a, z], [0.1, b, z + 0.08], [0.1, e, q + 0.08], [0.1, d, q]], shade(c, 0.92 + (i % 2) * 0.12)); k.beam([0.13, a, z], [0.13, b, z + 0.08], 0.05, TIMBER_DARK) } }
    sail(0.4, 5.4, 2.6); sail(2.5, 3.9, 1.7)
  },
  gong: k => { const c: Rgb = [128, 42, 34]; for (const s of [-1, 1]) { k.beam([0, s * 0.52, -0.05], [0, s * 0.52, 1.6], 0.09, c); k.box(-0.24, 0.24, s * 0.52 - 0.06, s * 0.52 + 0.06, -0.05, 0.08, c) } k.beam([0, -0.66, 1.58], [0, 0.66, 1.58], 0.1, c); k.plain(() => { k.bar([-0.03, 0, 0.98], [0.03, 0, 0.98], 0.4, 0.37, BRONZE, 14, GOLD); k.bar([0.03, 0, 0.98], [0.07, 0, 0.98], 0.12, 0.09, BRONZE, 10); for (const s of [-1, 1]) k.beam([0, s * 0.22, 1.32], [0, s * 0.26, 1.55], 0.02, ROPE) }) },

  // ---- tales ----
  elfstatue: k => { const c: Rgb = [232, 232, 222]; plinth(k, 0.4, 0.7, c); turned(k, 0, 0, [[0.27, 0.7], [0.19, 1.15], [0.14, 1.6], [0.19, 1.95], [0.07, 2.12]], c, 9, null); k.plain(() => { k.tube(0, 0, 0.09, 2.1, 0.12, 2.26, c, 8, null); k.tube(0, 0, 0.12, 2.26, 0.05, 2.42, shade(c, 0.92), 8); k.bar([-0.05, 0, 2.3], [-0.14, 0, 1.6], 0.1, 0.05, shade(c, 0.9), 6); for (const s of [-1, 1]) { k.bar([0, s * 0.17, 1.92], [0.1, s * 0.27, 1.62], 0.055, 0.045, c, 6); k.bar([0.1, s * 0.27, 1.62], [0.3, s * 0.09, 1.72], 0.045, 0.035, c, 6); k.bar([0, s * 0.11, 2.22], [-0.03, s * 0.2, 2.34], 0.025, 0.003, c, 4) } }); turned(k, 0.32, 0, [[0.05, 1.7], [0.13, 1.78], [0.15, 1.84]], GOLD, 8) },
  swanboat: k => {
    const c: Rgb = [236, 234, 226]; longHull(k, 2.5, 0.72, c, 0.45, 0.42)
    const p: V3[] = [[0, 2.35, 0.75], [0, 2.62, 1.2], [0, 2.42, 1.65], [0, 2.3, 2], [0, 2.5, 2.2]]; k.plain(() => { for (let i = 0; i < 4; i++) k.bar(p[i]!, p[i + 1]!, 0.17 - i * 0.022, 0.15 - i * 0.022, c, 7); k.bar([0, 2.44, 2.22], [0, 2.7, 2.14], 0.12, 0.08, c, 7); k.bar([0, 2.7, 2.14], [0, 2.92, 2.06], 0.06, 0.01, [214, 142, 52], 5) })
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const y = 0.9 - i * 0.5, z = 0.45 + i * 0.12; k.sheet([[s * (0.71 + i * 0.03), y + 0.3, 0.12], [s * (0.72 + i * 0.03), y - 0.8, 0.15], [s * (0.86 + i * 0.03), y - 1.2, z + 0.4], [s * (0.76 + i * 0.03), y + 0.1, z + 0.12]], shade(c, 1 - i * 0.04)) }
    for (const y of [-0.8, 0.5]) k.box(-0.52, 0.52, y - 0.14, y + 0.14, 0.34, 0.41, GOLD, true)
  },
  leafarch: k => { const n = 9, p = (i: number): V3 => { const a = Math.PI * (i / n); return [0, -Math.cos(a) * 1.05, 1.2 + Math.sin(a) * 1.15] }; for (const s of [-1, 1]) k.beam([0, s * 1.05, -0.2], [0, s * 1.05, 1.22], 0.09, [206, 206, 190]); for (let i = 0; i < n; i++) k.beam(p(i), p(i + 1), 0.08, [206, 206, 190]); k.plain(() => { for (let i = 0; i < 26; i++) { const t = i / 25, q: V3 = t < 0.22 ? [0, -1.05, t * 5.4] : t > 0.78 ? [0, 1.05, (1 - t) * 5.4] : p(((t - 0.22) / 0.56) * n), r = 0.13 + (i % 3) * 0.03; k.tube(q[0] + Math.sin(i * 2) * 0.07, q[1] + Math.cos(i * 3) * 0.06, r, q[2] - 0.08, r * 0.4, q[2] + 0.14, i % 4 ? shade(LEAF, 0.9 + (i % 3) * 0.12) : SNOW, 5) } }) },
  harp: k => { const c: Rgb = GOLD; k.plain(() => { k.box(-0.2, 0.2, -0.36, 0.3, -0.05, 0.12, shade(c, 0.85)); k.beam([0, -0.32, 0.1], [0, -0.42, 1.55], 0.08, c); k.beam([0, 0.26, 0.1], [0, 0.44, 1.2], 0.11, c); const top: V3[] = [[0, -0.42, 1.55], [0, -0.15, 1.42], [0, 0.12, 1.2], [0, 0.44, 1.24]]; for (let i = 0; i < 3; i++) k.beam(top[i]!, top[i + 1]!, 0.09, c); for (let i = 0; i < 8; i++) { const t = (i + 0.7) / 8.5, y = -0.36 + t * 0.72; k.beam([0, y - 0.04, 1.46 - t * 0.28], [0, 0.26 + (1 - t) * 0.16 * (1 - t), 0.2 + (1 - t) * 0.75], 0.012, BONE) } }) },
  deer: (k, v) => { const c: Rgb = v ? [234, 230, 220] : [168, 118, 76], top = beast(k, { legs: 0.72, body: 0.24, long: 1.05, coat: c, neck: 0.62, reach: 0.12, head: 0.26 }); k.plain(() => { const h: Rgb = v ? GOLD : [134, 108, 78]; for (const s of [-1, 1]) { const a: V3 = [s * 0.05, top[1], top[2] + 0.08], b: V3 = [s * 0.2, top[1] - 0.16, top[2] + 0.36], e: V3 = [s * 0.3, top[1] - 0.02, top[2] + 0.72]; k.beam(a, b, 0.035, h); k.beam(b, e, 0.03, h); k.beam(b, [s * 0.16, top[1] + 0.12, top[2] + 0.48], 0.022, h); k.beam([s * 0.25, top[1] - 0.09, top[2] + 0.54], [s * 0.4, top[1] - 0.2, top[2] + 0.68], 0.022, h) } }) },
  dwarfidol: k => { const c: Rgb = [138, 128, 120]; plinth(k, 0.42, 0.45, c); k.plain(() => { k.box(-0.24, 0.24, -0.36, 0.36, 0.45, 1.3, c); k.box(-0.27, 0.27, -0.38, 0.38, 0.85, 0.97, GOLD); k.box(-0.19, 0.2, -0.22, 0.22, 1.3, 1.72, shade(c, 1.12)); const b: V3[] = [[0.3, -0.2, 1.5], [0.36, 0, 0.72], [0.3, 0.2, 1.5]]; k.poly(b, shade(c, 1.2)); k.poly([[0.3, -0.2, 1.5], [0.2, -0.22, 1.5], [0.36, 0, 0.72]], shade(c, 1.1)); k.poly([[0.2, 0.22, 1.5], [0.3, 0.2, 1.5], [0.36, 0, 0.72]], shade(c, 1.1)); k.box(0.19, 0.28, -0.05, 0.05, 1.46, 1.58, shade(c, 1.15), true); for (const s of [-1, 1]) { k.box(0.2, 0.215, s * 0.11 - 0.035, s * 0.11 + 0.035, 1.58, 1.63, INK, true); k.box(-0.2, 0.2, s * 0.43 - 0.09, s * 0.43 + 0.09, 0.75, 1.3, shade(c, 0.9), true) } k.tube(-0.02, 0, 0.34, 1.66, 0.27, 1.8, GOLD, 8, null); k.tube(-0.02, 0, 0.27, 1.8, 0.03, 2.08, GOLD, 8) }) },
  runeanvil: k => k.plain(() => { k.box(-0.3, 0.3, -0.34, 0.34, -0.1, 0.32, [120, 112, 106]); k.box(-0.14, 0.14, -0.2, 0.2, 0.32, 0.56, IRON); k.box(-0.2, 0.2, -0.32, 0.36, 0.56, 0.8, shade(IRON, 1.35), true); k.bar([0, -0.32, 0.7], [0, -0.6, 0.72], 0.1, 0.02, shade(IRON, 1.35), 6); for (let i = 0; i < 3; i++) { const y = -0.18 + i * 0.2; k.beam([0.205, y, 0.6], [0.205, y, 0.76], 0.02, GOLD); k.beam([0.205, y, 0.76], [0.205, y + 0.08, 0.7], 0.02, GOLD) } k.beam([-0.05, -0.05, 0.86], [0.1, 0.42, 0.86], 0.05, TIMBER); k.box(-0.14, 0.02, -0.16, 0.02, 0.8, 0.93, [150, 152, 158]) }),
  alekeg: k => { for (const y of [-0.8, 0.8]) k.box(-0.46, 0.46, y - 0.08, y + 0.08, -0.1, 0.3, TIMBER_DARK); k.cask(0, 0, 0.78, 0.53, 2.3); k.plain(() => { for (const s of [-1, 1]) k.bar([0, s * 0.3 - 0.05, 0.78], [0, s * 0.3 + 0.05, 0.78], 0.545, 0.545, GOLD, 9, null); k.beam([0.5, 0, 0.45], [0.66, 0, 0.42], 0.06, GOLD); k.beam([0.6, 0, 0.42], [0.6, 0, 0.56], 0.04, GOLD) }) },
  boiler: k => { turned(k, 0, 0, [[0.6, -0.1], [0.6, 0.2]], [120, 112, 106], 10); turned(k, 0, 0, [[0.5, 0.2], [0.54, 0.4], [0.54, 1.2], [0.36, 1.5], [0.12, 1.6]], BRONZE, 12); turned(k, -0.05, 0.1, [[0.11, 1.5], [0.11, 2.5], [0.17, 2.54], [0.17, 2.66]], IRON, 8, INK); k.plain(() => { for (const z of [0.42, 1.12]) k.tube(0, 0, 0.56, z, 0.56, z + 0.07, IRON, 12, null); k.box(0.5, 0.6, -0.17, 0.17, 0.3, 0.6, IRON, true); k.bar([0.5, 0, 0.92], [0.58, 0, 0.92], 0.12, 0.12, GOLD, 10, SNOW); k.beam([0.58, 0, 0.92], [0.585, 0.05, 0.99], 0.02, RED); k.beam([0.1, 0.5, 0.9], [0.1, 0.72, 0.9], 0.09, BRONZE); k.beam([0.1, 0.7, 0.92], [0.1, 0.7, 0], 0.09, BRONZE) }) },
  ingots: k => { k.box(-0.34, 0.34, -0.42, 0.42, -0.05, 0.1, TIMBER_DARK); k.plain(() => { for (let row = 0; row < 3; row++) for (let i = 0; i < 3 - row; i++) for (const y of [-0.21, 0.21]) { const x = -0.21 + i * 0.21 + row * 0.105, z = 0.1 + row * 0.12, c = at([GOLD, GOLD, [186, 190, 196]] as Rgb[], row + (y > 0 ? 1 : 0)), a: V3[] = [[x - 0.095, y - 0.18, z], [x + 0.095, y - 0.18, z], [x + 0.095, y + 0.18, z], [x - 0.095, y + 0.18, z]], b = a.map(([p, q]): V3 => [x + (p - x) * 0.7, y + (q - y) * 0.88, z + 0.115]); for (let j = 0; j < 4; j++) k.poly([a[j]!, at(a, j + 1), at(b, j + 1), b[j]!], shade(c, 0.92)); k.poly(b, shade(c, 1.1)) } }) },
  books: k => { const C: Rgb[] = [[124, 46, 44], [46, 74, 108], [66, 96, 66], [150, 112, 56], [92, 60, 104]]; for (const [x, y, n, o] of [[-0.12, -0.24, 7, 0], [0.12, 0.16, 5, 2], [-0.2, 0.3, 3, 1]] as const) for (let i = 0; i < n; i++) k.at(x + Math.sin(i * 2 + o) * 0.02, y, Math.sin(i * 3 + o) * 0.3, () => k.plain(() => { const z = i * 0.095, c = at(C, i + o); k.box(-0.125, 0.135, -0.175, 0.175, z + 0.012, z + 0.078, BONE); k.box(-0.14, 0.14, -0.19, 0.19, z, z + 0.014, c, true); k.box(-0.14, 0.14, -0.19, 0.19, z + 0.076, z + 0.09, c, true); k.box(-0.145, -0.125, -0.19, 0.19, z, z + 0.09, shade(c, 0.85)) })) },
  potions: k => tray(k, 1.18, (y, i) => { const c = at([[126, 70, 160], [66, 142, 112], [188, 62, 72], [62, 112, 172], [206, 160, 62]] as Rgb[], i); turned(k, -0.17, y, [[0.1, 0.68], [0.14, 0.76], [0.13, 0.84], [0.035, 0.94], [0.035, 1.02]], c, 8, [150, 112, 72]); turned(k, 0.18, y + 0.03, [[0.075, 0.68], [0.075, 0.82], [0.03, 0.87], [0.03, 0.93]], at([[206, 160, 62], [126, 70, 160], [66, 142, 112]] as Rgb[], i), 7, [150, 112, 72]) }, 6),
  alembic: k => { turned(k, 0, -0.15, [[0.32, -0.05], [0.3, 0.42]], [150, 92, 72], 9, [52, 44, 42]); k.plain(() => k.box(0.24, 0.32, -0.27, -0.03, 0.02, 0.24, INK)); turned(k, 0, -0.15, [[0.16, 0.42], [0.28, 0.62], [0.24, 0.84], [0.08, 0.98], [0.08, 1.12], [0.17, 1.22], [0.05, 1.4]], [190, 112, 66], 10); k.plain(() => { k.bar([0, -0.05, 1.3], [0, 0.42, 0.72], 0.05, 0.025, [190, 112, 66], 6); k.box(-0.18, 0.18, 0.26, 0.6, -0.05, 0.3, TIMBER) }); turned(k, 0, 0.43, [[0.11, 0.3], [0.14, 0.42], [0.04, 0.58], [0.04, 0.72]], [92, 158, 128], 8) },
  telescope: k => { for (const a of [0.5, 2.6, 4.7]) k.beam([Math.cos(a) * 0.62, Math.sin(a) * 0.62, -0.05], [0, 0, 1.25], 0.07, TIMBER); k.plain(() => { k.tube(0, 0, 0.09, 1.2, 0.09, 1.36, GOLD, 8); k.bar([-0.62, 0, 1.12], [0.05, 0, 1.52], 0.075, 0.1, BRONZE, 9); k.bar([0.05, 0, 1.52], [0.85, 0, 2], 0.12, 0.13, [52, 62, 96], 10); k.bar([0.8, 0, 1.97], [0.9, 0, 2.03], 0.155, 0.155, GOLD, 10, [150, 178, 196]); k.bar([-0.68, 0, 1.085], [-0.6, 0, 1.132], 0.05, 0.095, GOLD, 8); k.bar([0.02, 0, 1.5], [0.08, 0, 1.54], 0.145, 0.145, GOLD, 10) }) },
  armillary: k => { const c: Rgb = [180, 172, 190]; plinth(k, 0.42, 0.5, c); turned(k, 0, 0, [[0.16, 0.5], [0.1, 0.8], [0.18, 1]], c, 8); k.plain(() => { const z = 1.6, r = 0.52, ring = (f: (a: number) => V3, w: number) => { for (let i = 0; i < 14; i++) k.beam(f((i / 14) * TAU), f(((i + 1) / 14) * TAU), w, GOLD) }; ring(a => [Math.cos(a) * r, 0, z + Math.sin(a) * r], 0.045); ring(a => [0, Math.cos(a) * r * 0.94, z + Math.sin(a) * r * 0.94], 0.04); ring(a => [Math.cos(a) * r * 0.88, Math.sin(a) * r * 0.88, z + Math.cos(a) * 0.18], 0.05); k.beam([-0.22, 0, 1.12], [0.22, 0, 2.08], 0.025, GOLD) }); turned(k, 0, 0, [[0.05, 1.48], [0.13, 1.54], [0.13, 1.66], [0.05, 1.72]], [70, 104, 160], 9) },
  brooms: k => { rail(k, 1.1, 0.95); for (let i = 0; i < 6; i++) { const y = -0.85 + i * 0.34, c = at([[196, 156, 84], [168, 124, 66]] as Rgb[], i); k.beam([0.22, y, 0], [-0.02, y + 0.02, 1.35], 0.04, PALE); k.plain(() => { k.bar([-0.02, y + 0.02, 1.32], [-0.05, y + 0.02, 1.5], 0.035, 0.09, c, 6, null); k.bar([-0.05, y + 0.02, 1.5], [-0.09, y + 0.03, 1.82], 0.09, 0.05, c, 6); k.bar([-0.022, y + 0.02, 1.35], [-0.03, y + 0.02, 1.4], 0.06, 0.07, RED, 6, null) }) } },
} satisfies Partial<Record<ThingKind, Model>>
