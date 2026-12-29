import { mix, shade, type MeshArrays, type Rgb, type V3 } from '../../core/mesh.ts'
import type { UsualKind } from '../../core/things.ts'
import { Frame } from '../environment/frame.ts'
import { drawLighthouse, type LighthouseLook, type Puts } from '../environment/lighthouse.ts'
import { CANVAS, CLOTHS, IRON, TIMBER, TIMBER_DARK } from '../environment/palette.ts'
import { Kit } from './kit.ts'
import { barge, carrack, cog, galley } from './ships.ts'
import { beast, LOCAL_MODELS } from './localModels.ts'

const WOOD = shade(TIMBER, 1.2), PALE: Rgb = [196, 156, 104], HAY: Rgb = [210, 176, 92], ROPE: Rgb = [198, 178, 134], STONE: Rgb = [166, 160, 148], WATER: Rgb = [84, 122, 134], SOIL: Rgb = [104, 78, 54], LEAF: Rgb = [96, 132, 62], FIRE: Rgb = [255, 158, 66]
const FRUIT: Rgb[] = [[186, 58, 44], [222, 160, 58], [118, 150, 66], [206, 106, 50], [146, 84, 120]], HULLS: Rgb[] = [TIMBER, shade(TIMBER, 1.3), [92, 104, 108], [150, 84, 60]], FLOWERS: Rgb[] = [[198, 64, 72], [226, 180, 72], [142, 104, 176]]
const at = <T>(list: readonly T[], i: number): T => list[i % list.length]!

const HULL: readonly (readonly [number, number])[] = [[-0.5, -0.62], [-0.2, -0.98], [0.12, -1], [0.36, -0.62], [0.52, 0], [0.36, 0.62], [0.12, 1], [-0.2, 0.98], [-0.5, 0.62]]
function hull(k: Kit, long: number, tone: Rgb): void {
  const wide = long * 0.17, ring = (s: number, h: number, sheer: number) => HULL.map(([x, y]): V3 => [x * long * s, y * wide * s, h + sheer * x * x * 4])
  const keel = ring(0.72, -0.35, 0), rail = ring(1, 0.62, 0.3), lip = ring(0.9, 0.62, 0.3), floor = ring(0.78, 0.14, 0)
  HULL.forEach((_, i) => {
    const n = (i + 1) % HULL.length
    k.poly([keel[i]!, keel[n]!, rail[n]!, rail[i]!], tone); k.poly([rail[i]!, rail[n]!, lip[n]!, lip[i]!], shade(TIMBER, 1.4)); k.poly([lip[i]!, lip[n]!, floor[n]!, floor[i]!], shade(TIMBER, 0.9))
  })
  k.poly(floor, shade(TIMBER, 1.1))
  for (const x of [-0.22, 0.12]) k.box(x * long - 0.16, x * long + 0.16, -wide * 0.86, wide * 0.86, 0.42, 0.5, shade(TIMBER, 1.4), true)
}

/** Two-wheeled bed; the shafts point along -y. */
function wagonBed(k: Kit, half: number, r: number, axles: readonly number[], c: Rgb): void {
  const z = r * 1.05
  k.box(-0.55, 0.55, -half, half, z, z + 0.08, c, true)
  for (const s of [-1, 1]) {
    k.box(s * 0.58 - 0.035, s * 0.58 + 0.035, -half, half, z + 0.04, z + 0.52, shade(c, 0.92), true)
    k.box(-0.55, 0.55, s * half - 0.035, s * half + 0.035, z + 0.04, z + 0.44, shade(c, 0.86), true)
  }
  for (const y of axles) { k.beam([-0.78, y, r], [0.78, y, r], 0.1, TIMBER_DARK); for (const s of [-1, 1]) k.at(s * 0.76, y, Math.PI / 2, () => k.wheel(0, 0, r)) }
}
const cloths = (k: Kit, v: number, from: number, to: number, z: number, drop: number, n: number) => k.hang(z, () => {
  for (let i = 0; i < n; i++) {
    const a = from + ((to - from) * (i + 0.12)) / n, b = from + ((to - from) * (i + 0.88)) / n, long = drop * (0.6 + ((i * 7 + v * 3) % 5) * 0.1)
    k.sheet([[0.03, a, z - long], [-0.05, b, z - long * 0.97], [0, b, z], [0, a, z]], v === 0 ? at([CANVAS, [226, 220, 208], [196, 206, 214]] as Rgb[], i) : at(CLOTHS, i + v))
  }
})
const flames = (k: Kit, z: number, r: number) => k.glow(() => { k.tube(0, 0, r, z, r * 0.7, z + r * 0.6, FIRE, 6, null); k.tube(0, 0, r * 0.7, z + r * 0.6, 0, z + r * 2, [255, 190, 92], 6) })

const LIGHTHOUSES: readonly LighthouseLook[] = [
  { stone: [232, 226, 212], trim: [204, 194, 174], roof: [150, 58, 44], band: [178, 66, 50] }, { stone: [176, 166, 148], trim: [206, 196, 176], roof: [92, 98, 108] }, { stone: [236, 232, 222], trim: [190, 184, 172], roof: [70, 84, 100] }, { stone: [230, 226, 216], trim: [190, 184, 172], roof: [62, 78, 96], band: [70, 92, 118] },
]
const lighthouse = (put: Puts, v: number) => drawLighthouse(put, new Frame([0, 0], [1, 0]), 3.1, 0, -2.6, at(LIGHTHOUSES, v), 0.9)
/** Where the fire of the lighthouse is. */
export const LAMP = lighthouse(() => {}, 0)
const MODELS: Record<UsualKind, (k: Kit, v: number) => void> = {
  ...LOCAL_MODELS,
  // ---- harbour ----
  /** Treadwheel crane: men walk in the two drums and wind the rope. */
  crane: k => {
    k.plain(() => k.box(-1.75, 1.75, -1.75, 1.75, -1.2, 0.35, STONE))
    k.box(-1.15, 1.15, -1.1, 1.1, 0.35, 4, WOOD)
    for (const x of [-1, 1]) for (const y of [-1, 1]) k.beam([x * 1.17, y * 1.12, 0.35], [x * 1.17, y * 1.12, 4], 0.24, TIMBER_DARK)
    for (const s of [-1, 1]) { k.beam([-1.17, s * 1.14, 0.5], [1.17, s * 1.14, 3.8], 0.16, TIMBER_DARK); k.wheel(0, s * 1.75, 1.62, 2.1, 0.62, shade(TIMBER, 1.05)) }
    k.beam([0, -2.2, 2.1], [0, 2.2, 2.1], 0.22, TIMBER_DARK)
    for (const [a, b, c, d] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]] as const) k.poly([[a * 1.5, b * 1.45, 3.95], [c * 1.5, d * 1.45, 3.95], [0, 0, 5.7]], [128, 98, 74])
    k.poly([[-1.5, -1.45, 3.95], [-1.5, 1.45, 3.95], [1.5, 1.45, 3.95], [1.5, -1.45, 3.95]], TIMBER_DARK)
    for (const s of [-1, 1]) k.beam([0.7, s * 0.5, 3.4], [5.5, s * 0.1, 8.6], 0.24, WOOD)
    k.beam([-0.2, 0, 5.2], [2.9, 0, 5.9], 0.18, TIMBER_DARK); k.beam([2.2, -0.42, 5], [2.2, 0.42, 5], 0.16, TIMBER_DARK)
    k.bar([5.4, -0.16, 8.5], [5.4, 0.16, 8.5], 0.3, 0.3, IRON, 9)
    k.plain(() => { k.beam([5.68, 0, 8.45], [5.68, 0, 3.1], 0.06, ROPE); k.beam([5.3, 0, 8.7], [0, 0, 5.75], 0.06, ROPE); for (const a of [-0.45, 0.45]) k.beam([5.68, 0, 3.1], [5.68 + a, a, 2.5], 0.04, ROPE) })
    k.crate(5.68, 0, 1.65, 1.05, 0.85, 0.3)
  },
  /** A tower of its own for any cape; its foot goes deep, for it stands on slopes and rocks. */
  lighthouse: (k, v) => { lighthouse((piece, draw) => k.raw(piece === 'glow' ? 'glow' : piece === 'wood' ? 'wood' : 'plain', draw), v) },
  derrick: k => {
    for (const a of [0.4, 2.5, 4.6]) k.beam([Math.cos(a) * 0.65, Math.sin(a) * 0.65, -0.1], [0, 0, 1.1], 0.14, TIMBER_DARK)
    k.beam([0, 0, 0], [0, 0, 4.2], 0.22, WOOD); k.beam([0.05, 0, 1.4], [2.7, 0, 4.7], 0.16, WOOD)
    k.bar([-0.1, -0.35, 1.2], [-0.1, 0.35, 1.2], 0.14, 0.14, TIMBER_DARK)
    k.plain(() => { k.beam([0, 0, 4.15], [2.7, 0, 4.7], 0.05, ROPE); k.beam([2.68, 0, 4.65], [2.68, 0, 2], 0.05, ROPE) })
    k.sack(2.68, 0, 1.3, 1)
  },
  ship: (k, v) => k.at(0, 0, Math.PI / 2, () => {
    const long = 8, h = long * 0.85, s = 1.22
    hull(k, long, at(HULLS, v)); k.box(0.3, 0.46, -0.08, 0.08, 0.1, h, TIMBER); k.beam([0.2, -s * 1.6, h - 1], [0.2, s * 1.6, h - 1], 0.12, TIMBER_DARK)
    k.plain(() => { k.beam([0.2, -s * 1.4, h - 1.18], [0.2, s * 1.4, h - 1.18], 0.34, CANVAS, 0.3); for (const x of [-3.6, 4]) k.beam([0.38, 0, h - 0.2], [x, 0, 1], 0.04, ROPE) })
    k.crate(-2, 0.1, 0.14, 0.7)
  }),
  barge, cog, carrack, galley,
  boat: (k, v) => k.at(0, 0, Math.PI / 2, () => { hull(k, 5.4, at(HULLS, v)); for (const s of [-1, 1]) k.beam([-1.5, s * 0.35, 0.56], [1.3, s * 0.5, 0.62], 0.07, PALE) }),
  /** Flat, with a ramp at both ends for carts. */
  ferry: k => k.at(0, 0, Math.PI / 2, () => {
    const w = 1.55, deck = 0.5, tone = shade(TIMBER, 0.95), end = (s: number) => {
      const p: V3[] = [[s * 3.5, -s * w, -0.45], [s * 3.5, s * w, -0.45], [s * 4.75, s * w, 0.62], [s * 4.75, -s * w, 0.62]], q: V3[] = [[s * 3.5, s * w, deck], [s * 3.5, -s * w, deck], [s * 4.75, -s * w, 0.68], [s * 4.75, s * w, 0.68]]
      k.poly(p, tone); k.poly(q.reverse(), shade(TIMBER, 1.25))
      for (const y of [-1, 1]) { const g: V3[] = [[s * 3.5, y * w, -0.45], [s * 4.75, y * w, 0.62], [s * 4.75, y * w, 0.68], [s * 3.5, y * w, deck]]; k.poly(s * y > 0 ? g.reverse() : g, tone) }
    }
    k.box(-3.5, 3.5, -w, w, -0.45, deck, tone); end(1); end(-1)
    for (let i = 0; i < 9; i++) k.box(-3.42 + i * 0.77, -2.72 + i * 0.77, -w + 0.1, w - 0.1, deck, deck + 0.035, shade(TIMBER, 1.2 + (i % 3) * 0.08))
    for (const y of [-1, 1]) { k.box(-3.5, 3.5, y * w - 0.08, y * w + 0.08, deck, deck + 0.14, TIMBER_DARK); for (const x of [-3.2, -1.1, 1.1, 3.2]) k.beam([x, y * w, deck], [x, y * w, deck + 1], 0.09, TIMBER_DARK); k.beam([-3.3, y * w, deck + 0.98], [3.3, y * w, deck + 0.98], 0.09, WOOD) }
    // The rope it is pulled along runs over a post at each end.
    for (const x of [-3.1, 3.1]) { k.beam([x, 1.25, deck], [x, 1.25, deck + 1.45], 0.16, TIMBER_DARK); k.bar([x, 1.1, deck + 1.35], [x, 1.42, deck + 1.35], 0.13, 0.13, IRON) }
    k.plain(() => k.beam([-3.1, 1.25, deck + 1.5], [3.1, 1.25, deck + 1.5], 0.05, ROPE))
    k.beam([-2.6, -1.3, deck + 0.1], [2.4, -1.2, deck + 0.2], 0.07, PALE); k.crate(-1.9, -0.75, deck + 0.03, 0.75, 0.6, 0.2); k.barrel(-1.05, -0.95, deck + 0.03, 0.9); k.sack(-1.2, -0.3, deck + 0.03)
  }),
  nets: k => {
    for (const y of [-1.6, 0, 1.6]) k.beam([0, y, -0.2], [0, y, 1.9], 0.1, TIMBER)
    k.beam([0, -1.7, 1.85], [0, 1.7, 1.85], 0.07, WOOD)
    const cord: Rgb = [120, 128, 112]
    k.plain(() => {
      for (let i = 0; i <= 12; i++) { const y = -1.55 + i * 0.258, x = 0.1 + (i % 3) * 0.06; k.beam([0, y, 1.85], [x, y + 0.05, 0.35 + (i % 4) * 0.08], 0.025, cord) }
      for (let j = 1; j < 6; j++) k.beam([0.02 * j, -1.55, 1.85 - j * 0.25], [0.02 * j, 1.55, 1.85 - j * 0.25 - 0.04], 0.025, cord)
      for (let i = 0; i < 5; i++) k.tube(0.16, -1.4 + i * 0.7, 0.07, 0.3, 0.05, 0.42, [196, 120, 70], 6)
    })
  },
  fishrack: k => {
    for (const y of [-1.4, 1.4]) { k.beam([-0.4, y, -0.1], [0, y, 1.8], 0.08); k.beam([0.4, y, -0.1], [0, y, 1.8], 0.08) }
    for (const [x, z] of [[0, 1.75], [-0.2, 1.1], [0.2, 1.1]] as const) {
      k.beam([x, -1.5, z], [x, 1.5, z], 0.05, WOOD)
      k.plain(() => { for (let i = 0; i < 9; i++) { const y = -1.2 + i * 0.3; k.box(x - 0.02, x + 0.03, y - 0.05, y + 0.05, z - 0.42, z - 0.03, i % 2 ? [172, 164, 146] : [150, 146, 136], true) } })
    }
  },
  creels: k => { k.basket(-0.05, -0.4, 0.34, 0.45, null); k.basket(0.05, 0.38, 0.32, 0.42, [150, 158, 160]); k.basket(-0.1, 0, 0.27, 0.35, null, 0.42) },
  ropes: k => k.plain(() => { for (const [x, y, r] of [[0, -0.28, 0.36], [0.02, 0.36, 0.26]] as const) for (let i = 0; i < 3; i++) { k.tube(x, y, r - i * 0.02, i * 0.09, r - i * 0.02, i * 0.09 + 0.08, shade(ROPE, 1 - i * 0.05), 10, null); k.rim(x, y, r - i * 0.02, r * 0.45, i * 0.09 + 0.08, ROPE, 10) } }),
  anchor: k => k.plain(() => {
    k.beam([-0.3, 0, 0.12], [0.25, 0, 1.25], 0.1, IRON); k.beam([0.1, -0.5, 0.98], [0.1, 0.5, 0.98], 0.08, TIMBER)
    for (const s of [-1, 1]) { k.beam([-0.3, 0, 0.12], [-0.22, s * 0.45, 0.2], 0.11, IRON); k.beam([-0.22, s * 0.45, 0.2], [-0.02, s * 0.62, 0.5], 0.09, IRON); k.box(-0.1, 0.06, s * 0.62 - 0.1, s * 0.62 + 0.1, 0.42, 0.56, IRON, true) }
  }),

  // ---- cargo ----
  crate: k => k.crate(0, 0, 0, 0.8, 0.64, 0.12),
  crates: k => { k.crate(-0.4, -0.55, 0, 1, 0.8, 0.04); k.crate(-0.35, 0.58, 0, 0.95, 0.8, -0.06, shade(TIMBER, 1.15)); k.crate(0.5, -0.35, 0, 0.78, 0.62, 0.25); k.crate(-0.38, -0.05, 0.8, 0.9, 0.72, 0.18, shade(TIMBER, 1.4)); k.crate(0.52, 0.6, 0, 0.55, 0.45, -0.4) },
  barrel: k => k.barrel(0, 0),
  barrels: k => { k.barrel(-0.4, -0.5); k.barrel(-0.42, 0.32, 0, 1.04); k.barrel(0.36, -0.12, 0, 0.94); k.cask(0.42, 0.62, 0.32, 0.32, 0.8) },
  kegs: k => {
    for (const x of [-0.28, 0.28]) k.beam([x, -1.3, 0.22], [x, 1.3, 0.22], 0.14, TIMBER_DARK)
    for (const y of [-1.1, 0, 1.1]) k.box(-0.42, 0.42, y - 0.06, y + 0.06, -0.1, 0.16, TIMBER_DARK)
    for (const y of [-0.84, 0, 0.84]) k.at(0, y, Math.PI / 2, () => k.cask(0, 0, 0.62, 0.38, 0.95))
    for (const y of [-0.42, 0.42]) k.at(0, y, Math.PI / 2, () => k.cask(0, 0, 1.24, 0.36, 0.9))
  },
  sacks: k => { k.sack(-0.1, -0.5); k.sack(-0.15, 0.08, 0, 1.05); k.sack(-0.1, 0.62, 0, 0.95, [196, 180, 146]); k.sack(0.24, -0.18, 0, 0.85); k.sack(-0.12, -0.2, 0.5, 0.85, [222, 208, 172]) },
  bales: (k, v) => {
    const c = at([[196, 178, 140], [168, 150, 124], [186, 160, 118]] as Rgb[], v)
    const bale = (x: number, y: number, z: number, t: number) => k.at(x, y, t, () => k.plain(() => { k.box(-0.42, 0.42, -0.55, 0.55, z, z + 0.62, c); for (const s of [-0.3, 0, 0.3]) k.box(-0.435, 0.435, s - 0.03, s + 0.03, z - 0.01, z + 0.635, shade(c, 0.6)) }))
    bale(-0.3, -0.42, 0, 0.05); bale(-0.3, 0.7, 0, -0.08); bale(-0.25, 0.1, 0.62, 0.12); bale(0.5, 0.2, 0, 1.4)
  },
  baskets: k => { k.basket(-0.05, -0.38, 0.32, 0.36, at(FRUIT, 1)); k.basket(0.05, 0.32, 0.34, 0.4, at(FRUIT, 2)); k.basket(-0.15, 0, 0.22, 0.28, null) },
  handcart: k => {
    k.box(-0.36, 0.36, -0.5, 0.55, 0.48, 0.54, WOOD, true)
    for (const s of [-1, 1]) { k.box(s * 0.38 - 0.03, s * 0.38 + 0.03, -0.5, 0.55, 0.5, 0.82, WOOD, true); k.beam([s * 0.3, 0.5, 0.5], [s * 0.26, -1.2, 0.72], 0.07, TIMBER); k.beam([s * 0.32, -0.42, 0.5], [s * 0.34, -0.45, -0.05], 0.07, TIMBER_DARK); k.at(s * 0.46, 0.35, Math.PI / 2, () => k.wheel(0, 0, 0.36, 0.36, 0.06)) }
    k.sack(0.02, 0.18, 0.52, 0.8)
  },
  cart: k => {
    wagonBed(k, 1.15, 0.62, [0.1], WOOD)
    for (const s of [-1, 1]) k.beam([s * 0.42, -1.1, 0.72], [s * 0.36, -2.1, 0.12], 0.1, TIMBER)
    k.plain(() => { k.box(-0.5, 0.5, -1, 0.3, 0.75, 1.24, HAY); k.box(-0.38, 0.38, -0.85, 0.12, 1.24, 1.5, shade(HAY, 1.06)) }); k.barrel(0, 0.72, 0.74, 0.85)
  },
  wagon: k => {
    wagonBed(k, 1.6, 0.56, [-1.05, 1.05], [124, 84, 60])
    k.beam([0, -1.6, 0.5], [0, -2.5, 0.2], 0.1, TIMBER)
    const n = 6, arch = (y: number) => Array.from({ length: n + 1 }, (_, i): V3 => { const a = (i / n) * Math.PI; return [Math.cos(a) * 0.68, y, 1.05 + Math.sin(a) * 1.15] }), a = arch(-1.55), b = arch(1.55)
    for (let i = 0; i < n; i++) k.sheet([a[i]!, b[i]!, b[i + 1]!, a[i + 1]!], i % 2 ? CANVAS : shade(CANVAS, 0.95))
    k.plain(() => k.poly(b.slice().reverse(), [92, 78, 62]))
  },

  // ---- crafts ----
  anvil: k => { k.tube(0, 0, 0.32, -0.1, 0.28, 0.5, TIMBER_DARK, 8, TIMBER); k.plain(() => { k.box(-0.1, 0.1, -0.16, 0.16, 0.5, 0.68, IRON); k.box(-0.13, 0.13, -0.24, 0.3, 0.68, 0.86, shade(IRON, 1.35), true); k.bar([0, -0.24, 0.79], [0, -0.45, 0.81], 0.08, 0.02, shade(IRON, 1.35), 6) }) },
  grindstone: k => { k.plain(() => k.bar([0, -0.07, 0.72], [0, 0.07, 0.72], 0.4, 0.4, [176, 168, 150], 12)); for (const s of [-1, 1]) { k.beam([-0.4, s * 0.24, -0.05], [0, s * 0.18, 0.74], 0.08); k.beam([0.4, s * 0.24, -0.05], [0, s * 0.18, 0.74], 0.08) } k.plain(() => { k.beam([0, 0.1, 0.72], [0, 0.42, 0.72], 0.05, IRON); k.beam([0, 0.42, 0.72], [0.18, 0.42, 0.6], 0.05, IRON) }); k.box(-0.3, 0.3, -0.1, 0.1, 0.12, 0.3, TIMBER_DARK, true) },
  coal: k => { k.heap(-0.05, -0.05, 0.68, 0.62, [44, 42, 44]); k.heap(0.2, 0.5, 0.38, 0.34, [54, 50, 50], 7); k.plain(() => k.beam([0.4, -0.7, 0.02], [0.1, -0.5, 1.1], 0.05, PALE)) },
  wheels: k => { for (const [y, x, r] of [[-0.35, 0.02, 0.55], [0.35, 0.12, 0.48]] as const) k.at(x, y, Math.PI / 2, () => k.wheel(0, 0, r)); k.beam([0.05, 0.85, 0], [-0.25, 0.8, 1.4], 0.08, PALE) },
  woodpile: k => {
    for (const y of [-1.32, 1.32]) for (const x of [-0.28, 0.28]) k.beam([x, y, -0.1], [x, y, 1.25], 0.09, TIMBER_DARK)
    for (let row = 0; row < 5; row++) for (let i = 0; i < 9 - (row === 4 ? 3 : 0); i++) { const y = -1.13 + i * 0.28 + (row % 2) * 0.05, c = shade(mix(TIMBER, PALE, 0.5), 0.82 + ((i * 7 + row * 5) % 5) * 0.08); k.bar([-0.34 + ((i + row) % 3) * 0.03, y, 0.13 + row * 0.24], [0.34 + ((i * row) % 3) * 0.03, y, 0.13 + row * 0.24], 0.13, 0.13, shade(c, 0.75), 6, shade(PALE, 1.05)) }
  },
  logs: k => { for (const [x, z] of [[-0.42, 0.22], [0, 0.2], [0.42, 0.22], [-0.21, 0.58], [0.2, 0.57], [0, 0.93]] as const) k.bar([x, -1.95 + z * 0.3, z], [x + 0.02, 1.9 - z * 0.2, z], 0.23, 0.19, [112, 86, 62], 8, [206, 170, 118]) },
  boards: k => { for (const y of [-1.2, 1.2]) k.box(-0.5, 0.5, y - 0.07, y + 0.07, -0.08, 0.1, TIMBER_DARK); for (let i = 0; i < 6; i++) { const o = ((i * 5) % 4) * 0.05; k.box(-0.5 + o * 0.6, 0.48 - o * 0.4, -1.6 + o, 1.55 + o * 0.6, 0.1 + i * 0.1, 0.18 + i * 0.1, shade(PALE, 0.9 + ((i * 3) % 4) * 0.06), true) } },
  sawhorse: k => { for (const y of [-0.5, 0.5]) { k.beam([-0.35, y, -0.05], [0.3, y, 0.95], 0.08); k.beam([0.35, y, -0.05], [-0.3, y, 0.95], 0.08) } k.beam([0, -0.5, 0.45], [0, 0.5, 0.45], 0.06); k.bar([0, -0.85, 0.82], [0, 0.85, 0.82], 0.13, 0.12, [124, 94, 66], 7, PALE); k.plain(() => k.poly([[0.32, 0.2, 0.9], [-0.42, 0.2, 1.02], [-0.42, 0.2, 1.12], [0.32, 0.2, 1.1]], [170, 172, 176])) },
  pots: k => k.plain(() => { for (const [x, y, s, i] of [[-0.15, -0.72, 1.2, 0], [0.05, -0.22, 0.9, 1], [-0.18, 0.28, 1.35, 2], [0.2, 0.05, 0.6, 3], [0.1, 0.72, 1, 1], [0.24, -0.55, 0.6, 2]] as const) { const c = at([[188, 100, 62], [206, 132, 84], [160, 84, 56], [92, 116, 118]] as Rgb[], i); k.tube(x, y, 0.13 * s, 0, 0.26 * s, 0.34 * s, c, 8, null); k.tube(x, y, 0.26 * s, 0.34 * s, 0.14 * s, 0.6 * s, c, 8, null); k.tube(x, y, 0.14 * s, 0.6 * s, 0.2 * s, 0.7 * s, shade(c, 0.85), 8, [48, 38, 34]) } }),
  bricks: k => k.plain(() => { for (let i = 0; i < 5; i++) k.box(-0.36 + i * 0.012, 0.34, -0.6 + (i % 2) * 0.04, 0.55 - (i === 4 ? 0.5 : 0), i * 0.15, i * 0.15 + 0.14, shade([168, 88, 64], 0.9 + (i % 3) * 0.08)); k.box(0.1, 0.35, 0.56, 0.68, 0, 0.13, [176, 94, 70]) }),
  vat: (k, v) => { k.tube(0, 0, 0.66, -0.1, 0.6, 0.82, shade(TIMBER, 1.05), 11, null); k.rim(0, 0, 0.6, 0.53, 0.82, WOOD, 11); k.plain(() => { k.hollow(0, 0, 0.53, 0.66, 0.82, TIMBER_DARK, at([[126, 74, 46], [168, 60, 66], [54, 88, 134], [200, 158, 70]] as Rgb[], v), 11); for (const z of [0.12, 0.6]) k.tube(0, 0, 0.665 - z * 0.06, z, 0.66 - z * 0.06, z + 0.07, IRON, 11, null) }); k.beam([0.2, 0.3, 0.7], [-0.3, -0.6, 1.5], 0.06, PALE) },
  hides: k => { for (const y of [-1.1, 0, 1.1]) k.beam([0, y, -0.1], [0, y, 1.75], 0.08); for (const z of [0.25, 1.7]) k.beam([0, -1.15, z], [0, 1.15, z], 0.07); [-0.55, 0.55].forEach((y, i) => k.sheet([[-0.42, 0.35], [-0.2, 0.5], [0.2, 0.5], [0.42, 0.35], [0.32, 0.95], [0.44, 1.5], [0.12, 1.4], [0, 1.62], [-0.12, 1.4], [-0.44, 1.5], [-0.32, 0.95]].map(([a, z]): V3 => [0.02, y + a!, z!]), at([[176, 126, 82], [206, 172, 128]] as Rgb[], i))) },
  cauldron: k => { for (const a of [0.3, 2.4, 4.5]) k.beam([Math.cos(a) * 0.65, Math.sin(a) * 0.65, 0], [0, 0, 1.7], 0.06, TIMBER_DARK); k.plain(() => { k.beam([0, 0, 1.65], [0, 0, 0.95], 0.03, IRON); k.tube(0, 0, 0.18, 0.42, 0.34, 0.62, IRON, 9, null); k.tube(0, 0, 0.34, 0.62, 0.3, 0.92, IRON, 9, [132, 112, 74]) }); for (const a of [0, 1.05, 2.1]) k.bar([-Math.cos(a) * 0.4, -Math.sin(a) * 0.4, 0.07], [Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0.09], 0.07, 0.06, [66, 50, 40], 5); flames(k, 0.1, 0.16) },

  // ---- yards ----
  trough: k => { for (const y of [-0.8, 0.8]) k.box(-0.3, 0.3, y - 0.08, y + 0.08, -0.1, 0.22, TIMBER_DARK); k.box(-0.33, 0.33, -1.05, 1.05, 0.2, 0.28, WOOD, true); for (const s of [-1, 1]) { k.box(s * 0.31 - 0.04, s * 0.31 + 0.04, -1.05, 1.05, 0.26, 0.62, WOOD); k.box(-0.27, 0.27, s * 1.01 - 0.04, s * 1.01 + 0.04, 0.26, 0.62, WOOD) } k.plain(() => k.box(-0.27, 0.27, -0.97, 0.97, 0.3, 0.52, WATER)) },
  haystack: k => { k.plain(() => { k.tube(0, 0, 0.86, -0.15, 0.97, 0.6, HAY, 11, null); k.tube(0, 0, 0.97, 0.6, 0.62, 1.35, shade(HAY, 1.05), 11, null); k.tube(0, 0, 0.62, 1.35, 0, 1.85, shade(HAY, 1.1), 11) }); k.beam([0.75, 0.6, 0.05], [0.35, 0.35, 1.5], 0.045, PALE); k.beam([0, 0, 1.6], [0, 0, 2.15], 0.06, TIMBER) },
  laundry: (k, v) => { for (const y of [-1.92, 1.92]) { k.beam([0, y, -0.2], [0, y, 2.05], 0.09); k.beam([-0.28, y, 1.95], [0.28, y, 1.95], 0.06) } k.plain(() => k.beam([0, -1.92, 1.97], [0, 1.92, 1.97], 0.025, ROPE)); cloths(k, v, -1.75, 1.75, 1.97, 1.3, 5) },
  block: k => { k.tube(0, -0.2, 0.32, -0.1, 0.3, 0.5, [112, 86, 62], 9, PALE); k.beam([0.02, -0.12, 0.62], [0.3, 0.3, 1.05], 0.045, PALE); k.plain(() => k.box(-0.08, 0.1, -0.22, -0.12, 0.46, 0.68, [150, 152, 158])); for (let i = 0; i < 4; i++) k.bar([-0.3 + i * 0.14, 0.3 + (i % 2) * 0.1, 0.07], [-0.1 + i * 0.12, 0.6, 0.07], 0.07, 0.07, shade(PALE, 0.85), 5) },
  coop: k => { for (const x of [-0.5, 0.5]) for (const y of [-0.85, 0.85]) k.beam([x, y, -0.1], [x, y, 0.6], 0.08, TIMBER_DARK); k.box(-0.55, 0.55, -0.95, 0.95, 0.5, 1.15, WOOD, true); k.at(0, 0, 0, () => k.roof(0.74, 1.08, 1.12, 0.5, [148, 118, 84])); for (const s of [-1, 1]) k.poly(s > 0 ? [[0.55, 0.95, 1.15], [-0.55, 0.95, 1.15], [0, 0.95, 1.55]] : [[-0.55, -0.95, 1.15], [0.55, -0.95, 1.15], [0, -0.95, 1.55]], WOOD); k.plain(() => k.poly([[0.56, -0.2, 0.55], [0.56, 0.2, 0.55], [0.56, 0.2, 0.98], [0.56, -0.2, 0.98]], [44, 36, 30])); k.beam([0.58, 0, 0.55], [0.74, 0, 0], 0.22, PALE, 0.04) },
  hives: k => { k.box(-0.32, 0.32, -1.15, 1.15, 0.42, 0.5, WOOD, true); for (const y of [-0.95, 0.95]) k.box(-0.25, 0.25, y - 0.05, y + 0.05, -0.1, 0.42, TIMBER_DARK); k.plain(() => { for (const y of [-0.75, 0, 0.75]) { k.tube(0, y, 0.27, 0.5, 0.28, 0.72, HAY, 9, null); k.tube(0, y, 0.28, 0.72, 0.2, 0.95, shade(HAY, 0.94), 9, null); k.tube(0, y, 0.2, 0.95, 0.05, 1.08, HAY, 9); k.box(0.25, 0.29, y - 0.05, y + 0.05, 0.52, 0.58, [50, 38, 28]) } }) },
  bed: (k, v) => { for (const s of [-1, 1]) { k.box(s * 0.66 - 0.04, s * 0.66 + 0.04, -1.55, 1.55, -0.1, 0.2, WOOD); k.box(-0.62, 0.62, s * 1.51 - 0.04, s * 1.51 + 0.04, -0.1, 0.2, WOOD) } k.plain(() => { k.box(-0.62, 0.62, -1.47, 1.47, -0.1, 0.15, SOIL); for (let i = 0; i < 3; i++) for (let j = 0; j < 7; j++) { const y = -1.25 + j * 0.42, c = shade(at([LEAF, [118, 146, 72], [84, 120, 70]] as Rgb[], i + v), 0.92 + ((i + j) % 3) * 0.08); k.tube(-0.4 + i * 0.4, y, 0.15, 0.14, 0.05, 0.32 + ((i * 2 + j) % 3) * 0.06, v && j % 2 ? at(FLOWERS, i) : c, 5) } }) },
  outhouse: k => { k.box(-0.55, 0.55, -0.55, 0.55, -0.15, 1.95, WOOD); const c: Rgb = [132, 102, 76], p: V3[] = [[0.78, -0.72, 1.95], [0.78, 0.72, 1.95], [-0.72, 0.72, 2.35], [-0.72, -0.72, 2.35]]; k.poly(p, c); k.poly(p.map(([x, y, z]): V3 => [x, y, z - 0.07]).reverse(), TIMBER_DARK); for (const s of [-1, 1]) k.poly(s > 0 ? [[0.55, 0.55, 1.95], [-0.55, 0.55, 1.95], [-0.55, 0.55, 2.28]] : [[-0.55, -0.55, 1.95], [0.55, -0.55, 1.95], [-0.55, -0.55, 2.28]], WOOD); k.poly([[-0.55, 0.55, 1.95], [-0.55, -0.55, 1.95], [-0.55, -0.55, 2.28], [-0.55, 0.55, 2.28]], WOOD); k.box(0.55, 0.59, -0.36, 0.36, 0.05, 1.75, shade(TIMBER, 0.9), true); k.plain(() => k.poly([[0.6, -0.09, 1.4], [0.6, 0.09, 1.4], [0.6, 0, 1.58]], [30, 26, 24])) },
  dung: k => { k.heap(0, -0.05, 0.78, 0.6, [96, 74, 50]); k.plain(() => { for (let i = 0; i < 7; i++) k.beam([Math.cos(i) * 0.5, Math.sin(i) * 0.5, 0.28], [Math.cos(i + 0.5) * 0.62, Math.sin(i + 0.5) * 0.62, 0.22], 0.04, HAY) }); k.beam([0.2, 0.75, 0], [0, 0.25, 1.35], 0.045, PALE) },
  kennel: k => { k.box(-0.42, 0.42, -0.36, 0.36, -0.05, 0.55, WOOD); k.at(0, 0, Math.PI / 2, () => k.roof(0.48, 0.5, 0.52, 0.34, [128, 74, 56])); for (const s of [1, -1]) k.poly(s > 0 ? [[0.42, -0.36, 0.55], [0.42, 0.36, 0.55], [0.42, 0, 0.82]] : [[-0.42, 0.36, 0.55], [-0.42, -0.36, 0.55], [-0.42, 0, 0.82]], WOOD); k.plain(() => k.poly([[0.43, -0.16, 0], [0.43, 0.16, 0], [0.43, 0.16, 0.35], [0.43, 0, 0.47], [0.43, -0.16, 0.35]], [36, 30, 26])) },
  well: k => {
    k.plain(() => { k.tube(0, 0, 1.2, -0.4, 1.2, 0.08, shade(STONE, 0.9), 10); k.tube(0, 0, 0.86, 0.08, 0.82, 0.88, STONE, 10, null); k.rim(0, 0, 0.88, 0.6, 0.9, shade(STONE, 1.1), 10); k.hollow(0, 0, 0.6, 0.42, 0.9, shade(STONE, 0.6), WATER, 10) })
    for (const y of [-0.96, 0.96]) k.box(-0.08, 0.08, y - 0.08, y + 0.08, 0, 2.3, WOOD)
    k.bar([0, -1.05, 1.6], [0, 1.05, 1.6], 0.1, 0.1, TIMBER_DARK, 7); k.beam([0, 1.05, 1.6], [0.28, 1.05, 1.6], 0.05, TIMBER_DARK); k.beam([0.28, 1.05, 1.6], [0.28, 1.25, 1.6], 0.05, TIMBER_DARK)
    k.plain(() => k.beam([0, 0, 1.55], [0, 0, 1.2], 0.035, ROPE)); k.tube(0, 0, 0.13, 0.95, 0.17, 1.24, WOOD, 8, shade(WOOD, 0.6)); k.roof(0.95, 1.2, 2.2, 0.75, [142, 78, 58])
    for (const s of [-1, 1]) k.poly(s > 0 ? [[0.8, 0.96, 2.3], [-0.8, 0.96, 2.3], [0, 0.96, 2.92]] : [[-0.8, -0.96, 2.3], [0.8, -0.96, 2.3], [0, -0.96, 2.92]], WOOD)
  },
  tub: (k, v) => { k.tube(0, 0, 0.25, -0.05, 0.31, 0.42, WOOD, 9, null); k.plain(() => { k.tube(0, 0, 0.3, 0.12, 0.29, 0.18, IRON, 9, null); k.rim(0, 0, 0.3, 0, 0.4, SOIL, 9); for (let i = 0; i < 7; i++) { const a = i * 2.4, r = i ? 0.18 : 0; k.tube(Math.cos(a) * r, Math.sin(a) * r, 0.13, 0.38, 0.04, 0.68 + (i % 3) * 0.06, i % 2 ? LEAF : at(FLOWERS, v), 5) } }) },

  // ---- streets ----
  bench: k => { k.box(-0.18, 0.18, -0.92, 0.92, 0.4, 0.47, WOOD, true); for (const y of [-0.7, 0.7]) k.box(-0.14, 0.14, y - 0.05, y + 0.05, -0.12, 0.4, TIMBER) },
  table: k => { k.box(-0.36, 0.36, -0.9, 0.9, 0.7, 0.77, WOOD, true); for (const y of [-0.65, 0.65]) k.box(-0.28, 0.28, y - 0.05, y + 0.05, -0.12, 0.7, TIMBER); for (const s of [-0.72, 0.72]) { k.box(s - 0.15, s + 0.15, -0.88, 0.88, 0.4, 0.46, WOOD, true); for (const y of [-0.65, 0.65]) k.box(s - 0.11, s + 0.11, y - 0.05, y + 0.05, -0.12, 0.4, TIMBER) } k.plain(() => { for (const [x, y] of [[0.15, -0.4], [-0.16, 0.1], [0.12, 0.5]] as const) k.tube(x, y, 0.055, 0.77, 0.06, 0.92, [150, 120, 84], 6, [236, 226, 196]); k.tube(-0.05, -0.1, 0.1, 0.77, 0.07, 1.02, [120, 86, 62], 7) }) },
  lamp: k => { k.plain(() => k.tube(0, 0, 0.2, -0.2, 0.15, 0.2, STONE, 8)); k.beam([0, 0, 0.1], [0, 0, 2.75], 0.12, TIMBER_DARK); k.plain(() => { k.beam([0, 0, 2.7], [0, 0, 2.8], 0.3, IRON); k.box(-0.18, 0.18, -0.18, 0.18, 3.18, 3.24, IRON, true); k.tube(0, 0, 0.17, 3.24, 0, 3.42, IRON, 4) }); k.glow(() => k.box(-0.12, 0.12, -0.12, 0.12, 2.8, 3.18, [255, 210, 140])) },
  // The boards carry names, so the scene makes them; see app/signs.ts.
  signpost: k => { k.plain(() => k.tube(0, 0, 0.24, -0.25, 0.17, 0.18, STONE, 7)); k.beam([0, 0, 0], [0, 0, 3.72], 0.13, TIMBER); k.plain(() => k.tube(0, 0, 0.13, 3.72, 0, 3.92, IRON, 4)) },
  board: k => { for (const y of [-0.85, 0.85]) k.beam([0, y, -0.2], [0, y, 2], 0.12, TIMBER_DARK); k.box(-0.03, 0.03, -0.8, 0.8, 0.85, 1.8, WOOD, true); k.at(0, 0, 0, () => k.roof(0.28, 1.05, 1.98, 0.2, [120, 84, 62])); k.plain(() => { for (const [y, z, w, h] of [[-0.5, 1.35, 0.3, 0.36], [-0.05, 1.45, 0.34, 0.26], [0.42, 1.25, 0.32, 0.44], [-0.1, 1.08, 0.26, 0.24]] as const) k.poly([[0.045, y - w / 2, z - h / 2], [0.045, y + w / 2, z - h / 2 + 0.02], [0.045, y + w / 2, z + h / 2], [0.045, y - w / 2, z + h / 2]], [236, 226, 200]) }) },
  stall: (k, v) => {
    const w = 1.7, d = 1.1, cloth = at(CLOTHS, v)
    for (const x of [-d, d]) for (const y of [-w, w]) k.box(x - 0.05, x + 0.05, y - 0.05, y + 0.05, -0.25, x > 0 ? 2.06 : 2.6, TIMBER)
    k.box(d - 0.75, d - 0.05, -w, w, -0.2, 0.9, shade(TIMBER, 1.15))
    for (let i = 0; i < 6; i++) {
      const a = -w - 0.2 + (i * (w + 0.2)) / 3, b = a + (w + 0.2) / 3, c = i % 2 ? CANVAS : cloth
      k.sheet([[d + 0.45, a, 2], [d + 0.45, b, 2], [-d - 0.2, b, 2.75], [-d - 0.2, a, 2.75]], c); k.sheet([[d + 0.45, a, 1.74], [d + 0.45, b, 1.74], [d + 0.45, b, 2], [d + 0.45, a, 2]], c)
    }
    for (let i = 0; i < 5; i++) k.at(d - 0.4, -w + 0.35 + i * 0.68, 0, () => { k.crate(0, 0, 0.9, 0.52, 0.14); k.plain(() => k.tube(0, 0, 0.24, 1.02, 0.1, 1.18, at(FRUIT, i + v), 6)) })
    k.barrel(-0.6, 1.1, 0, 0.8); k.crate(-0.55, -1.1, 0, 0.6)
  },
  produce: (k, v) => { for (const [x, z] of [[-0.22, 0.62], [0.24, 0.34]] as const) { k.box(x - 0.24, x + 0.24, -1.25, 1.25, z - 0.06, z, WOOD, true); for (let i = 0; i < 4; i++) { const y = -0.94 + i * 0.63; k.box(x - 0.21, x + 0.21, y - 0.27, y + 0.27, z, z + 0.16, PALE); k.plain(() => k.tube(x, y, 0.2, z + 0.15, 0.08, z + 0.3, at(FRUIT, i + v + (x > 0 ? 2 : 0)), 6)) } } for (const y of [-1.1, 1.1]) { k.box(-0.42, -0.34, y - 0.04, y + 0.04, -0.1, 0.58, TIMBER_DARK); k.box(0.36, 0.44, y - 0.04, y + 0.04, -0.1, 0.3, TIMBER_DARK) } },
  hitch: k => { for (const y of [-1.25, 0, 1.25]) k.beam([0, y, -0.25], [0, y, 1.05], 0.13, TIMBER_DARK); k.bar([0, -1.4, 1], [0, 1.4, 1], 0.06, 0.06, WOOD, 6); k.plain(() => { for (const y of [-0.6, 0.65]) k.tube(0, y, 0.09, 0.82, 0.08, 1.07, IRON, 8, null) }) },
  pillory: k => { k.box(-0.85, 0.85, -0.85, 0.85, -0.2, 0.5, TIMBER); k.box(-0.9, 0.9, -0.9, 0.9, 0.5, 0.58, WOOD, true); for (const y of [-0.6, 0.6]) k.beam([0, y, 0.55], [0, y, 2.05], 0.13, TIMBER_DARK); k.box(-0.05, 0.05, -0.72, 0.72, 1.6, 1.96, WOOD, true); k.plain(() => { for (const [y, r] of [[-0.38, 0.06], [0, 0.11], [0.38, 0.06]] as const) for (const s of [-1, 1]) k.bar([s * 0.05, y, 1.78], [s * 0.057, y, 1.78], r, r, [34, 28, 24], 8) }); k.box(0.9, 1.15, -0.35, 0.35, -0.2, 0.25, TIMBER) },
  graves: k => k.plain(() => { for (const [x, y, h, t] of [[-0.4, -0.95, 0.85, 0], [-0.42, 0, 0.7, 1], [-0.38, 0.92, 0.95, 0], [0.5, -0.5, 0.65, 2], [0.48, 0.5, 0.8, 1]] as const) { const c = shade(STONE, 0.86 + ((x * 10 + y * 7) & 3) * 0.06), w = 0.27; if (t === 1) { k.box(x - 0.06, x + 0.06, y - 0.07, y + 0.07, -0.15, h, c); k.box(x - 0.055, x + 0.055, y - 0.24, y + 0.24, h * 0.62, h * 0.62 + 0.13, c, true) } else { k.box(x - 0.07, x + 0.07, y - w, y + w, -0.15, h * 0.72, c); k.at(x, y, 0, () => { const top: V3[] = [[0.07, -w, h * 0.72], [0.07, w, h * 0.72], [0.07, w * 0.6, h * 0.94], [0.07, 0, h], [0.07, -w * 0.6, h * 0.94]]; k.poly(top, c); k.poly(top.map(([, b, z]): V3 => [-0.07, b, z]).reverse(), c); for (let i = 1; i < 5; i++) { const a = top[i]!, b = top[(i + 1) % 5]!; k.poly([a, b, [-0.07, b[1], b[2]], [-0.07, a[1], a[2]]], shade(c, 1.1)) } }) } } }),
  shrine: k => { k.plain(() => { k.box(-0.42, 0.42, -0.42, 0.42, -0.3, 0.22, STONE); k.box(-0.28, 0.28, -0.28, 0.28, 0.22, 0.5, shade(STONE, 1.08)); k.box(-0.1, 0.1, -0.1, 0.1, 0.5, 2.5, STONE); k.box(-0.09, 0.09, -0.5, 0.5, 1.75, 1.97, STONE, true) }) },

  // ---- guard ----
  brazier: k => { k.plain(() => { for (const a of [0.5, 2.6, 4.7]) k.beam([Math.cos(a) * 0.34, Math.sin(a) * 0.34, -0.05], [Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0.75], 0.05, IRON); k.tube(0, 0, 0.16, 0.7, 0.32, 0.95, IRON, 9, [70, 44, 36]) }); flames(k, 0.92, 0.2) },
  weapons: k => { for (const y of [-0.9, 0.9]) { k.beam([-0.25, y, -0.1], [-0.05, y, 1.3], 0.09, TIMBER_DARK); k.beam([0.25, y, -0.1], [-0.05, y, 1.1], 0.07, TIMBER_DARK) } for (const z of [0.45, 1.15]) k.beam([0, -0.98, z], [0, 0.98, z], 0.08); for (let i = 0; i < 5; i++) { const y = -0.72 + i * 0.32; k.beam([0.28, y, 0], [0, y, 2.15], 0.045, PALE); k.plain(() => k.bar([0, y, 2.12], [-0.05, y, 2.45], 0.06, 0.005, [186, 190, 196], 4)) } k.plain(() => { for (const [y, c] of [[-0.5, CLOTHS[1]!], [0.45, CLOTHS[0]!]] as const) { k.bar([0.12, y, 0.62], [0.17, y, 0.64], 0.3, 0.3, c, 10); k.bar([0.17, y, 0.64], [0.22, y, 0.66], 0.08, 0.05, IRON, 7) } }) },
  target: k => { for (const y of [-0.4, 0.4]) k.beam([0.1, y, 0], [-0.12, y * 0.3, 1.75], 0.07); k.beam([-0.5, 0, 0], [-0.12, 0, 1.6], 0.07); k.plain(() => { k.bar([0, 0, 1.1], [0.16, 0, 1.13], 0.55, 0.55, HAY, 12); ([[0.42, CLOTHS[0]!], [0.27, CANVAS], [0.12, CLOTHS[0]!]] as const).forEach(([r, c], i) => k.bar([0.15, 0, 1.13], [0.17 + i * 0.008, 0, 1.133], r, r, c, 12)) }); k.beam([0.12, 0.1, 1.2], [0.75, 0.16, 1.32], 0.02, PALE) },
  bunting: (k, v) => {
    const at_ = (y: number) => 2.9 + (y / 3.9) ** 2 * 0.75
    for (const y of [-3.95, 3.95]) k.beam([0, y, -0.3], [0, y, 3.8], 0.1)
    k.plain(() => { for (let i = 0; i < 10; i++) { const a = -3.9 + i * 0.78, b = a + 0.78; k.beam([0, a, at_(a)], [0, b, at_(b)], 0.03, ROPE) } })
    k.hang(3.6, () => { for (let i = 0; i < 15; i++) { const y = -3.64 + i * 0.52, z = at_(y); k.sheet([[0, y - 0.17, z], [0, y, z - 0.46], [0, y + 0.17, z]], at([...CLOTHS, CANVAS], i + v)) } })
  },
  /** A winged figure with folded hands on a pedestal. */
  statue: k => k.plain(() => {
    const c = shade(STONE, 1.16)
    k.box(-0.68, 0.68, -0.68, 0.68, -0.3, 0.3, shade(STONE, 0.92)); k.box(-0.5, 0.5, -0.5, 0.5, 0.3, 1.25, STONE); k.box(-0.6, 0.6, -0.6, 0.6, 1.25, 1.42, c, true)
    k.tube(0, 0, 0.36, 1.42, 0.2, 2.5, c, 9, null); k.tube(0, 0, 0.2, 2.5, 0.26, 3, c, 9, null); k.tube(0, 0, 0.26, 3, 0.09, 3.15, c, 9); k.tube(0, 0, 0.1, 3.12, 0.15, 3.3, c, 8, null); k.tube(0, 0, 0.15, 3.3, 0.06, 3.46, c, 8)
    for (const s of [-1, 1]) {
      k.bar([0, s * 0.27, 2.95], [0.26, s * 0.24, 2.6], 0.08, 0.07, c, 6); k.bar([0.26, s * 0.24, 2.6], [0.34, s * 0.02, 2.82], 0.07, 0.05, c, 6)
      const w: V3[] = [[-0.16, s * 0.08, 3], [-0.34, s * 0.55, 3.7], [-0.4, s * 0.82, 3.55], [-0.38, s * 0.72, 2.7], [-0.26, s * 0.4, 1.95], [-0.18, s * 0.1, 2.3]]
      k.poly(w, c); k.poly(w.slice().reverse(), shade(c, 0.9))
    }
  }),
  ballista: k => {
    for (const s of [-1, 1]) { k.beam([-0.5 * s, -0.9, 0], [0, 0, 0.95], 0.13, WOOD); k.beam([0.5 * s, 0.75, 0], [0, 0.1, 0.95], 0.13, WOOD) }
    k.box(-0.13, 0.13, -1.3, 1.2, 0.95, 1.13, WOOD, true); k.box(-0.42, 0.42, 0.68, 0.9, 0.9, 1.42, TIMBER_DARK, true)
    for (const s of [-1, 1]) { k.bar([s * 0.36, 0.8, 1.2], [s * 1.08, 0.42, 1.2], 0.07, 0.04, WOOD, 6); k.plain(() => { k.bar([s * 0.36, 0.8, 0.98], [s * 0.36, 0.8, 1.4], 0.1, 0.1, ROPE, 7); k.beam([s * 1.08, 0.42, 1.2], [0, -0.75, 1.2], 0.025, ROPE) }) }
    k.bar([0, -0.75, 1.2], [0, 1.15, 1.2], 0.035, 0.035, PALE, 6); k.plain(() => k.bar([0, 1.1, 1.2], [0, 1.36, 1.2], 0.08, 0.005, IRON, 5)); k.at(0, -1.05, Math.PI / 2, () => { for (const s of [-0.24, 0.24]) k.wheel(0, s, 0.22, 1.04, 0.05) })
  },
  barricade: k => { k.bar([0, -1.35, 0.55], [0, 1.35, 0.55], 0.1, 0.1, TIMBER, 7); for (let i = 0; i < 7; i++) { const y = -1.15 + i * 0.38, s = i % 2 ? 1 : -1; k.bar([-0.6 * s, y, 0], [0, y, 0.55], 0.055, 0.055, WOOD, 5); k.bar([0, y, 0.55], [0.6 * s, y, 1.1], 0.055, 0.005, WOOD, 5) } },

  // ---- country ----
  scarecrow: k => { k.beam([0, 0, -0.3], [0, 0, 1.9], 0.08); k.beam([0, -0.75, 1.4], [0, 0.75, 1.4], 0.07); k.plain(() => { k.tube(0, 0, 0.32, 0.65, 0.16, 1.5, CLOTHS[1]!, 7); for (const s of [-1, 1]) k.bar([0, s * 0.15, 1.4], [0, s * 0.68, 1.36], 0.13, 0.1, CLOTHS[1]!, 6, HAY); k.tube(0, 0, 0.13, 1.55, 0.14, 1.85, [222, 200, 150], 7); k.tube(0, 0, 0.3, 1.82, 0.28, 1.86, [120, 92, 58], 9); k.tube(0, 0, 0.15, 1.86, 0.08, 2.08, [120, 92, 58], 7) }) },
  sheaves: k => k.plain(() => { for (const [x, y, s] of [[-0.4, -0.6, 1], [0.35, -0.25, 1.08], [-0.35, 0.45, 1.05], [0.42, 0.68, 0.95]] as const) { k.tube(x, y, 0.33 * s, -0.05, 0.13 * s, 0.6 * s, HAY, 8, null); k.tube(x, y, 0.13 * s, 0.6 * s, 0.3 * s, 1.1 * s, shade(HAY, 1.08), 8); k.tube(x, y, 0.16 * s, 0.54 * s, 0.16 * s, 0.64 * s, [140, 104, 56], 8, null) } }),
  plough: k => { k.beam([0, -1.15, 0.55], [0, 0.6, 0.38], 0.12); for (const s of [-1, 1]) k.beam([s * 0.08, 0.45, 0.35], [s * 0.3, 1.2, 0.95], 0.06); k.plain(() => { k.poly([[0, -0.1, -0.02], [0.28, 0.35, 0], [0.2, 0.4, 0.4], [0.02, 0.1, 0.4]], [140, 142, 148]); k.poly([[0.02, 0.1, 0.4], [0.2, 0.4, 0.4], [0.28, 0.35, 0], [0, -0.1, -0.02]], [110, 112, 118]) }); k.at(0, -0.95, Math.PI / 2, () => { for (const s of [-0.28, 0.28]) k.wheel(0, s, 0.3, 0.3, 0.05) }) },
  milestone: k => k.plain(() => { k.tube(0, 0, 0.26, -0.3, 0.2, 0.75, STONE, 7, null); k.tube(0, 0, 0.2, 0.75, 0.08, 0.95, shade(STONE, 1.08), 7) }),
  tent: (k, v) => {
    const c = at([CANVAS, [186, 96, 78], [118, 140, 158]] as Rgb[], v), w = 1.35, l = 1.5, h = 2
    for (const x of [-l, l]) k.beam([x, 0, -0.1], [x, 0, h + 0.12], 0.08); k.beam([-l, 0, h], [l, 0, h], 0.07)
    for (const s of [-1, 1]) { k.sheet([[-l, s * w, 0], [l, s * w, 0], [l, 0, h], [-l, 0, h]], c); k.sheet([[l, s * w, 0], [l, s * 0.42, 0], [l, 0, h]], shade(c, 1.05)); k.plain(() => { for (const x of [-l, l]) k.beam([x, s * w * 0.9, 0.2], [x * 1.08, s * (w + 0.25), 0], 0.03, ROPE) }) }
    k.sheet([[-l, -w, 0], [-l, w, 0], [-l, 0, h]], shade(c, 0.95)); k.plain(() => k.poly([[-l + 0.2, -0.8, 0.02], [l - 0.9, -0.8, 0.02], [l - 0.9, 0.8, 0.02], [-l + 0.2, 0.8, 0.02]], [120, 92, 66]))
  },
  horse: (k, v) => {
    const c = at([[122, 82, 54], [84, 62, 48], [176, 158, 134], [148, 104, 66]] as Rgb[], v), top = beast(k, { legs: 0.82, body: 0.32, long: 1.5, coat: c, neck: 0.62, reach: 0.3, head: 0.4 }), mane = shade(c, 0.5)
    k.plain(() => { k.bar([0, 0.62, 1.28], [0, top[1] - 0.12, top[2] + 0.1], 0.1, 0.07, mane, 5); k.bar([0, -0.76, 1.2], [0, -0.98, 0.55], 0.08, 0.04, mane, 6) })
  },
  ox: (k, v) => {
    const c = at([[148, 104, 72], [206, 186, 158], [92, 74, 62]] as Rgb[], v), top = beast(k, { legs: 0.6, body: 0.42, long: 1.6, coat: c, neck: 0.18, reach: 0.18, head: 0.42 })
    k.plain(() => { for (const s of [-1, 1]) { k.bar([s * 0.1, top[1] - 0.02, top[2] + 0.1], [s * 0.36, top[1], top[2] + 0.18], 0.045, 0.035, CANVAS, 5); k.bar([s * 0.36, top[1], top[2] + 0.18], [s * 0.42, top[1] + 0.05, top[2] + 0.38], 0.035, 0.008, CANVAS, 5) } })
  },
  sheep: (k, v) => {
    const c: Rgb = v ? [96, 84, 76] : [228, 220, 204]
    beast(k, { legs: 0.3, body: 0.27, long: 0.72, coat: c, neck: 0.16, reach: 0.12, head: 0.2, width: 1.15 })
  },
  pig: (k, v) => {
    const c: Rgb = v ? [120, 96, 84] : [218, 164, 148], top = beast(k, { legs: 0.2, body: 0.24, long: 0.92, coat: c, neck: 0.02, reach: 0.04, head: 0.26 })
    k.plain(() => k.bar([0, top[1] + 0.2, top[2] - 0.08], [0, top[1] + 0.32, top[2] - 0.12], 0.07, 0.08, shade(c, 0.9), 7))
  },
  campfire: k => { k.plain(() => { for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.2832; k.tube(Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0.15, -0.05, 0.08, 0.16, shade(STONE, 0.75 + (i % 3) * 0.1), 5) } }); for (const a of [0.2, 1.3, 2.3]) k.bar([-Math.cos(a) * 0.38, -Math.sin(a) * 0.38, 0.05], [Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.2], 0.07, 0.06, [66, 50, 40], 5); flames(k, 0.08, 0.2) },
}

/** Model of a kind around the origin; `variant` changes colours only. */
export function thingModel(kind: UsualKind, variant = 0): MeshArrays { const k = new Kit(); MODELS[kind](k, variant); return k.finish() }
