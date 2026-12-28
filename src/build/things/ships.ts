import { shade, type Rgb, type V3 } from '../../core/mesh.ts'
import { CANVAS, CLOTHS, IRON, TIMBER, TIMBER_DARK } from '../environment/palette.ts'
import type { Kit } from './kit.ts'

const ROPE: Rgb = [126, 108, 82], DECK = shade(TIMBER, 1.35), PALE = shade(TIMBER, 1.5)
const at = <T>(list: readonly T[], i: number): T => list[i % list.length]!
const HULLS: Rgb[] = [shade(TIMBER, 1.05), [112, 78, 50], [96, 88, 80], shade(TIMBER, 0.86)]

/** A big hull: `x` runs from the stern to the bow, heights are above the water. */
interface Hull { /** Sections along the hull, 16 by itself. */ parts?: number; long: number; beam: number; /** Height of the rail amidships, and how much it rises to the bow and to the stern. */ rail: number; bow: number; stern: number; /** Below the rail. */ deck: number; /** 0 for a round stern, 1 for a flat one as wide as the ship. */ flat: number; /** The bow leans out by this much. */ rake: number }
const FRAME = [[0.3, -1], [0.78, -0.55], [1, 0.05], [1.02, 0.5], [0.94, 1]] as const
const DRAFT = 1.35

function loft(k: Kit, h: Hull, tone: Rgb, trim: Rgb): (t: number) => { half: number; rail: number; x: number } {
  const wide = (t: number) => (t > 0 ? Math.sqrt(Math.max(0.0004, 1 - t ** 2.2)) : h.flat ? 1 - (1 - 0.62 * h.flat) * (-t) ** 3 : Math.sqrt(Math.max(0.0004, 1 - (-t) ** 3))) * h.beam / 2
  const rail = (t: number) => h.rail + (t > 0 ? h.bow : h.stern) * t * t
  const p = (t: number, s: number, j: number): V3 => { const [w, z] = FRAME[j]!, top = rail(t), y = z < 0.05 ? z * DRAFT : z * top, lean = t > 0 ? h.rake * t ** 4 * Math.max(0, z + 0.6) : 0; return [t * h.long / 2 + lean, s * w * wide(t) * (z < 0 ? 1 - 0.25 * Math.abs(t) ** 3 : 1), y] }
  const n = h.parts ?? 16, ts = Array.from({ length: n + 1 }, (_, i) => { const a = -1 + (2 * i) / n; return Math.sign(a) * Math.abs(a) ** 0.85 })
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
    const [a, b] = [ts[i]!, ts[i + 1]!]
    for (let j = 0; j + 1 < FRAME.length; j++) { const q = [p(a, s, j), p(b, s, j), p(b, s, j + 1), p(a, s, j + 1)]; k.poly(s < 0 ? q : q.reverse(), j < 2 ? shade(tone, 0.6) : shade(tone, j === 2 ? 0.92 : 1.04)) }
    // Wales along the side, and the rail with the inner side of the planking.
    for (const j of [2, 3]) { const [u, v] = [p(a, s, j), p(b, s, j)]; k.beam([u[0], u[1] + s * 0.06, u[2]], [v[0], v[1] + s * 0.06, v[2]], 0.16, trim, 0.2) }
    const [u, v] = [p(a, s, 4), p(b, s, 4)], floor = (t: number) => rail(t) - h.deck, inn = [[u[0], u[1] * 0.97, floor(a)], [v[0], v[1] * 0.97, floor(b)], v, u] as V3[]
    k.poly(s < 0 ? inn.reverse() : inn, shade(tone, 0.82)); k.beam(u, v, 0.22, PALE, 0.14)
    if (s > 0) k.poly([[u[0], -u[1] * 0.97, floor(a)], [v[0], -v[1] * 0.97, floor(b)], [v[0], v[1] * 0.97, floor(b)], [u[0], u[1] * 0.97, floor(a)]], shade(DECK, 0.95 + (i % 2) * 0.08))
  }
  if (h.flat) k.poly([...FRAME.map((_, j) => p(-1, -1, FRAME.length - 1 - j)), ...FRAME.map((_, j) => p(-1, 1, j))], shade(tone, 0.95))
  return t => ({ half: wide(t) * 0.94, rail: rail(t), x: p(t, 1, 4)[0] })
}

/** A mast with its yard and the sail rolled up under it, and the ropes that hold it. */
function mast(k: Kit, x: number, foot: number, top: number, yard: number, side: number, v: number, nest = false): void {
  k.bar([x, 0, foot], [x, 0, top], 0.24 * (top / 16 + 0.4), 0.12, shade(TIMBER, 1.15), 8)
  const z = foot + (top - foot) * 0.8
  k.beam([x + 0.32, -yard, z], [x + 0.32, yard, z], 0.2, TIMBER_DARK)
  k.plain(() => {
    for (let i = 0; i < 8; i++) { const a = -yard * 0.92 + (yard * 1.84 * i) / 8, b = a + (yard * 1.84) / 8, fat = 0.5 - 0.22 * Math.abs((i - 3.5) / 3.5); k.beam([x + 0.36, a, z - 0.3], [x + 0.36, b, z - 0.3], fat, at([CANVAS, [214, 204, 182]] as Rgb[], i + v), fat * 0.9) }
    for (const s of [-1, 1]) { for (const d of [-1.5, -0.5, 0.5]) k.beam([x + d, s * side, foot + 0.9], [x, 0, top - 1.4], 0.05, ROPE); k.beam([x + 0.32, s * yard, z], [x, 0, top - 0.6], 0.04, ROPE) }
  })
  if (nest) { k.tube(x, 0, 0.55, top - 1.7, 0.85, top - 0.7, shade(TIMBER, 1.1), 9, null); k.hollow(x, 0, 0.78, top - 1.5, top - 0.72, shade(TIMBER, 0.8), shade(TIMBER, 0.9), 9) }
  const c = at(CLOTHS, v)
  k.hang(top + 0.9, () => k.sheet([[x, 0, top - 0.1], [x - 2.3, 0.1, top + 0.25], [x - 2.2, 0.1, top + 0.5], [x, 0, top + 0.9]], c))
  k.beam([x, 0, top], [x, 0, top + 1], 0.07, TIMBER_DARK)
}

/** A fighting platform on the deck: a floor with a fence of boards around it. */
function castle(k: Kit, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tone: Rgb, trim: Rgb, windows = 0): void {
  const side = (x: number) => y0 + ((y1 - y0) * (x - x0)) / (x1 - x0), lip = z1 + 0.95
  const ring: [number, number][] = [[x0, -y0], [x1, -y1], [x1, y1], [x0, y0]]
  ring.forEach(([ax, ay], i) => {
    const [bx, by] = ring[(i + 1) % 4]!
    k.poly([[ax, ay, z0], [bx, by, z0], [bx, by, lip], [ax, ay, lip]], tone); k.poly([[bx * 1, by * 0.95, z1], [ax, ay * 0.95, z1], [ax, ay, lip], [bx, by, lip]], shade(tone, 0.8))
    k.beam([ax, ay, lip], [bx, by, lip], 0.18, PALE, 0.14); k.beam([ax, ay, z1], [bx, by, z1], 0.14, trim, 0.2)
  })
  k.poly([[x0, -y0, z1], [x1, -y1, z1], [x1, y1, z1], [x0, y0, z1]], DECK)
  k.plain(() => {
    // Painted shields between the posts, small windows below.
    const n = Math.max(2, Math.round((x1 - x0) / 0.95))
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const x = x0 + ((x1 - x0) * (i + 0.5)) / n, y = s * (side(x) + 0.05); k.box(x - 0.3, x + 0.3, Math.min(y, y + s * 0.05), Math.max(y, y + s * 0.05), z1 + 0.16, z1 + 0.8, at(CLOTHS, i % 2 ? 1 : 4), true) }
    for (let i = 0; i < windows; i++) { const y = -y0 + ((2 * y0) * (i + 0.5)) / windows; k.box(x0 - 0.06, x0, y - 0.26, y + 0.26, z1 - 1.3, z1 - 0.6, [58, 62, 66], true) }
  })
}
const rudder = (k: Kit, x: number, top: number) => { k.box(x - 0.75, x, -0.08, 0.08, -1.3, top, TIMBER_DARK, true); for (const z of [0.3, top - 0.4]) k.plain(() => k.box(x - 0.6, x + 0.1, -0.12, 0.12, z, z + 0.1, IRON, true)) }
const goods = (k: Kit, x: number, z: number) => { k.crate(x, -0.7, z, 0.9, 0.75, 0.2); k.barrel(x + 0.9, -0.5, z); k.barrel(x + 0.95, 0.35, z); k.sack(x + 0.1, 0.5, z); k.sack(x - 0.5, 0.35, z) }

/** Round merchant ship of the northern seas, one mast, a castle at both ends. */
export const cog = (k: Kit, v: number): void => k.at(0, 0, Math.PI / 2, () => {
  const tone = at(HULLS, v), trim = shade(tone, 0.68), at_ = loft(k, { long: 18, beam: 6.2, rail: 2.5, bow: 1.5, stern: 1.1, deck: 1, flat: 0, rake: 1.3 }, tone, trim)
  mast(k, 0.6, 1.4, 16, 4.6, at_(0).half, v, true)
  castle(k, -8.4, -4.2, 1.75, 2.35, 2.7, 4.5, shade(tone, 1.12), trim); castle(k, 5.6, 8.8, 1.8, 1.1, 3, 4.4, shade(tone, 1.12), trim)
  for (const s of [-1, 1]) for (const x of [-8.2, -4.5]) k.beam([x, s * 1.6, 1.6], [x, s * 1.75, 3], 0.18, TIMBER_DARK)
  k.bar([8.4, 0, 3.6], [11.4, 0, 5.8], 0.17, 0.1, TIMBER); k.plain(() => { k.beam([11.2, 0, 5.6], [0.6, 0, 15], 0.05, ROPE); k.beam([-8.2, 0, 5.4], [0.6, 0, 15], 0.05, ROPE) })
  rudder(k, -8.95, 2.6); goods(k, 2.6, 1.55); k.box(-2.6, -0.7, -0.9, 0.9, 1.45, 1.68, shade(TIMBER, 0.9))
})

/** Ocean ship with three masts and high castles. */
export const carrack = (k: Kit, v: number): void => k.at(0, 0, Math.PI / 2, () => {
  const tone = at(HULLS, v + 1), trim = shade(tone, 0.62), at_ = loft(k, { long: 27, beam: 8.4, rail: 3.5, bow: 2.3, stern: 2.2, deck: 1.1, flat: 1, rake: 2 }, tone, trim)
  mast(k, 1, 2.6, 23, 6.4, at_(0).half, v, true); mast(k, 8.2, 6.9, 17, 4.2, 2.3, v + 2); mast(k, -9.4, 8.2, 17, 3.4, 1.9, v + 1)
  castle(k, -13.4, -4.6, 2.35, 3.7, 3.5, 6, shade(tone, 1.1), trim, 4); castle(k, -13.6, -8.8, 2.2, 2.75, 6, 8.2, shade(tone, 1.18), trim, 3)
  castle(k, 7.4, 14.4, 2.9, 0.9, 4.1, 6.9, shade(tone, 1.12), trim)
  k.bar([13.4, 0, 6], [20, 0, 9.4], 0.24, 0.12, TIMBER)
  k.plain(() => { k.beam([19.6, 0, 9.2], [8.2, 0, 16.2], 0.06, ROPE); k.beam([13, 0, 7.4], [1, 0, 22], 0.06, ROPE); k.beam([-13, 0, 8.8], [1, 0, 21], 0.05, ROPE); for (const s of [-1, 1]) for (const x of [-3, 0, 3]) k.box(x - 0.36, x + 0.36, s * (at_(0).half + 0.27) - 0.07, s * (at_(0).half + 0.27) + 0.07, 1.95, 2.55, [44, 38, 34], true) })
  rudder(k, -13.4, 3.8); goods(k, 3.6, 2.5); k.box(-3.4, -1, -1.1, 1.1, 2.4, 2.66, shade(TIMBER, 0.9))
})

/** Long low galley, its oars pulled in over the rail. */
export const galley = (k: Kit, v: number): void => k.at(0, 0, Math.PI / 2, () => {
  const tone = at(CLOTHS, v), wood = shade(TIMBER, 1.1), at_ = loft(k, { long: 31, beam: 4.6, rail: 1.45, bow: 0.7, stern: 1.5, deck: 0.55, flat: 0, rake: 1.4 }, wood, shade(tone, 0.95))
  // The outriggers and the oars, lifted from the water.
  for (const s of [-1, 1]) { k.beam([-9.5, s * 2.75, 1.55], [9, s * 2.75, 1.55], 0.18, TIMBER, 0.24); for (let i = 0; i < 17; i++) { const x = -9 + i * 1.08; k.beam([x, s * 1.5, 1.35], [x - 0.5, s * 4.3, 2.35], 0.09, PALE); k.beam([x - 0.5, s * 4.3, 2.35], [x - 0.62, s * 4.95, 2.58], 0.24, PALE, 0.06) } }
  for (let i = 0; i < 17; i++) for (const s of [-1, 1]) k.box(-9.2 + i * 1.08, -8.95 + i * 1.08, s > 0 ? 0.45 : -1.75, s > 0 ? 1.75 : -0.45, 0.95, 1.25, PALE, true)
  k.box(-10, 10.5, -0.35, 0.35, 0.9, 1.35, shade(TIMBER, 1.25))
  k.bar([2.5, 0, 1], [2.5, 0, 12], 0.22, 0.12, TIMBER); k.beam([-5.5, 0.3, 7.2], [9.5, 0.3, 14.6], 0.18, TIMBER_DARK)
  k.plain(() => { for (let i = 0; i < 10; i++) { const a = i / 10, b = (i + 1) / 10, p = (t: number): V3 => [-5.2 + 14.4 * t, 0.3, 7.05 + 7.2 * t]; k.beam(p(a), p(b), 0.4 - 0.16 * Math.abs(a - 0.45), CANVAS, 0.4) } for (const s of [-1, 1]) for (const x of [0.8, 2.5, 4]) k.beam([x, s * at_(0).half, 1.5], [2.5, 0, 11.4], 0.045, ROPE) })
  // Tent of the captain at the stern, the beak at the bow.
  for (const s of [-1, 1]) for (const x of [-14, -10.8]) k.beam([x, s * 1.35, 1.6], [x, s * 1.35, 3.9], 0.11, TIMBER_DARK)
  k.sheet([[-14.4, -1.55, 3.8], [-10.4, -1.55, 3.8], [-10.4, 0, 4.7], [-14.4, 0, 4.7]], tone); k.sheet([[-10.4, 1.55, 3.8], [-14.4, 1.55, 3.8], [-14.4, 0, 4.7], [-10.4, 0, 4.7]], tone)
  k.bar([14.6, 0, 1.6], [19, 0, 2.2], 0.2, 0.07, IRON); k.box(11.2, 13.4, -1.1, 1.1, 1.3, 2.3, wood); rudder(k, -15.45, 2.6)
})

/** Flat boat of the rivers: it carries its mast lying on the deck, so that it fits under any bridge. */
export const barge = (k: Kit, v: number): void => k.at(0, 0, Math.PI / 2, () => {
  const tone = at(HULLS, v), trim = shade(tone, 0.7), at_ = loft(k, { long: 14.6, beam: 3.9, rail: 0.95, bow: 0.5, stern: 0.45, deck: 0.5, flat: 0.6, rake: 0.7, parts: 8 }, tone, trim)
  // The load lies amidships under a cover, or open.
  if (v % 2) { for (let i = 0; i < 2; i++) { const x = -1 + i * 2.6; k.crate(x, -0.55, 0.45, 0.9, 0.7, 0.1 * i); if (i % 2) k.barrel(x, 0.6, 0.45); else k.sack(x, 0.6, 0.45) } } else {
    const c = at(CLOTHS, v + 2), n = 6
    k.plain(() => { for (let i = 0; i < n; i++) { const t = (j: number) => Math.PI * (j / n), p = (j: number, x: number): V3 => [x, Math.cos(t(j)) * 1.35, 0.45 + Math.sin(t(j)) * 1.25]; k.poly([p(i, -2.4), p(i, 3.4), p(i + 1, 3.4), p(i + 1, -2.4)].reverse(), i % 2 ? CANVAS : shade(c, 1.05)) } })
    for (const x of [-2.4, 3.4]) { const fan = Array.from({ length: n + 1 }, (_, j): V3 => { const t = Math.PI * (j / n); return [x, Math.cos(t) * 1.35, 0.45 + Math.sin(t) * 1.25] }); k.plain(() => k.poly(x > 0 ? fan : fan.reverse(), shade(CANVAS, 0.8))) }
  }
  k.bar([-5.6, 0.95, 1.5], [5.4, 0.95, 1.7], 0.13, 0.08, shade(TIMBER, 1.15)); for (const x of [-5, 4.9]) k.beam([x, 0.95, 0.4], [x, 0.95, 1.5], 0.12, TIMBER_DARK)
  // The cabin of the master at the stern, and a long oar to steer.
  k.box(-5.8, -3.6, -1, 0.7, 0.4, 1.7, shade(tone, 1.15)); k.poly([[-6, -1.15, 1.7], [-3.4, -1.15, 1.7], [-3.4, 0.85, 1.7], [-6, 0.85, 1.7]], shade(TIMBER, 0.8))
  k.beam([-6.2, 0, 1.6], [-9, 0, -0.2], 0.12, PALE); k.box(at_(0.9).x - 0.8, at_(0.9).x - 0.5, -0.12, 0.12, 0.6, 1.4, TIMBER_DARK)
})
