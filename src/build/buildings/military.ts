import { barracksOf } from '../../core/barracks.ts'
import type { Pt } from '../../core/geom.ts'
import type { Lot } from '../../core/halls.ts'
import { shade, type Rgb, type V3 } from '../../core/mesh.ts'
import { waving } from '../environment/flag.ts'
import { disc, Frame, frustum } from '../environment/frame.ts'
import { IRON, TIMBER, TIMBER_DARK } from '../environment/palette.ts'
import { gatehouse, yardWall } from './abbey.ts'
import { facade, plan as spot, type Brush } from './brush.ts'
import type { Mansion, Storey } from './halls.ts'
import { bays, type Site } from './landmarks.ts'

const STRAW: Rgb = [206, 178, 104], CLOTH: readonly Rgb[] = [[158, 44, 40], [44, 70, 122], [46, 98, 66], [172, 126, 38]], WATER: Rgb = [70, 98, 110]

/** A gun on a wooden carriage, its muzzle forward. */
export function gun(brush: Brush, f: Frame, z: number): void {
  const wood = brush.base('planks'), metal = brush.base('metal')
  for (const s of [-1, 1]) {
    f.beam(wood, [-1.9, s * 0.3, z + 0.18], [0.45, s * 0.32, z + 0.66], 0.12, 0.3, TIMBER_DARK)
    const c = f.pt(0, s * 0.58), n = 10, axle: Pt = [-f.dir[1], f.dir[0]]
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, q = (t: number): V3 => [c[0] + f.dir[0] * Math.cos(t) * 0.58, c[1] + f.dir[1] * Math.cos(t) * 0.58, z + 0.62 + Math.sin(t) * 0.58]; wood.beam(q(a), q(b), 0.12, 0.12, TIMBER); if (i % 2 === 0) wood.beam([c[0], c[1], z + 0.62], q(a), 0.08, 0.08, TIMBER) }
    wood.box(c, axle, 0.2, 0.2, z + 0.52, z + 0.72, TIMBER_DARK, { top: true, bottom: true })
  }
  f.beam(metal, [-0.75, 0, z + 0.72], [1.35, 0, z + 0.98], 0.36, 0.36, IRON); f.beam(metal, [-0.95, 0, z + 0.7], [-0.35, 0, z + 0.77], 0.46, 0.46, IRON); f.beam(metal, [1.2, 0, z + 0.96], [1.42, 0, z + 0.99], 0.46, 0.46, IRON)
}
/** Balls in a pyramid. */
function balls(brush: Brush, at: Pt, z: number): void {
  const m = brush.detail('metal')
  for (let h = 0; h < 3; h++) for (let i = 0; i < 3 - h; i++) for (let j = 0; j < 3 - h; j++) { const p: Pt = [at[0] + (i - (2 - h) / 2) * 0.32, at[1] + (j - (2 - h) / 2) * 0.32], b = z + h * 0.24; frustum(m, p, 0.09, b, 0.16, b + 0.15, 6, IRON); frustum(m, p, 0.16, b + 0.15, 0.06, b + 0.3, 6, IRON); disc(m, p, 0.07, b + 0.3, 6, IRON) }
}

export function drawBarracks(site: Site, house: Mansion, seed: number): void {
  const { s, brush, ground, rng } = site, b = barracksOf(site.ring, seed), { lot } = b, k = s.scale, z = (p: Pt) => ground.height(...p), storeys: Storey[] = [[3.9 * k, 'low'], [3.3 * k, 'small']], ring = b.wings.map(([u, v]) => lot.p(u, v))
  const eave = house.wing(ring, storeys, 0.95, { rise: 7, skip: i => (i === 0 || i > 5 ? (_x, j) => j === 0 : i === 3 ? (x, j) => j === 0 && Math.abs(x - facade(ring, 3).len / 2) < 2.6 : i === 2 || i === 4 ? (x, j) => j === 0 && Math.abs(x % 11 - 5.5) < 1.9 : () => false) })
  for (const i of [2, 4]) { const f = facade(ring, i); for (let x = 5.5; x < f.len - 3; x += 11) house.door(f, x, 1.7, 2.5) }
  const main = facade(ring, 3)
  house.door(main, main.len / 2, 2.6, 3.1)
  house.lucarnes(main, eave, 5.5)
  const { D, W } = lot
  for (const [u, v] of [[-D + b.deep / 2, -W * 0.4], [-D + b.deep / 2, W * 0.4], [D * 0.25, -W + b.deep / 2], [D * 0.25, W - b.deep / 2], [-D * 0.35, -W + b.deep / 2], [-D * 0.35, W - b.deep / 2]] as const) house.chimney(lot.p(u, v), eave, eave + b.deep * 0.48 + 1.6)
  yardWall(site, lot, b.walls)
  gatehouse(site, lot.box(...b.gate), k)

  const wood = brush.base('timber'), straw = brush.base('thatch'), cloth = rng.pick(CLOTH), pole = lot.p(...b.pole), foot = z(pole), top = foot + 13
  brush.base('masonry').box(pole, lot.d, 2.6, 2.6, foot - 0.5, foot + 0.35, s.stone, { top: true }); brush.base('masonry').box(pole, lot.d, 1.7, 1.7, foot + 0.35, foot + 0.7, shade(s.stone, 1.06), { top: true })
  frustum(wood, pole, 0.16, foot + 0.6, 0.08, top, 6, TIMBER); frustum(brush.base('metal'), pole, 0.16, top, 0, top + 0.5, 6, s.metal)
  waving(brush.base('plaster'), pole, Math.atan2(lot.n[1], lot.n[0]), 3.6, [[0, -2, 0], [1, -1.85, -0.15]], top - 0.2, cloth)
  const inward = (v: number): Pt => [lot.n[0] * -Math.sign(v), lot.n[1] * -Math.sign(v)]
  for (const q of b.targets) {
    const p = lot.p(...q), f = new Frame(p, inward(q[1])), h = z(p), c = f.p(0, 0, h + 1.25), n = 14
    for (const y of [-0.55, 0.55]) f.beam(wood, [-0.1, y, h], [0, y * 0.4, h + 2], 0.1, 0.1, TIMBER_DARK)
    f.beam(wood, [-0.9, 0, h], [-0.05, 0, h + 1.8], 0.1, 0.1, TIMBER_DARK)
    const round = (r: number, x: number, colour: Rgb, m = straw) => { const at = (t: number): V3 => [c[0] + f.dir[0] * x - f.dir[1] * Math.cos(t) * r, c[1] + f.dir[1] * x + f.dir[0] * Math.cos(t) * r, c[2] + Math.sin(t) * r]; m.polygon(Array.from({ length: n }, (_, i) => at((i / n) * Math.PI * 2)), colour) }
    round(0.72, 0.16, STRAW); round(0.5, 0.18, [228, 222, 204], brush.base('plaster')); round(0.3, 0.2, [168, 48, 40], brush.base('plaster')); round(0.1, 0.22, [40, 36, 34], brush.base('plaster'))
    f.box(straw, -0.12, 0.14, -0.7, 0.7, h + 0.6, h + 1.9, shade(STRAW, 0.9), true)
  }
  for (const q of b.posts) { const p = lot.p(...q), h = z(p), f = new Frame(p, inward(q[1])); wood.box(p, lot.d, 0.22, 0.22, h - 0.3, h + 1.9, TIMBER, { top: true }); f.beam(wood, [0, -0.6, h + 1.4], [0, 0.6, h + 1.4], 0.12, 0.12, TIMBER); frustum(straw, p, 0.26, h + 0.7, 0.3, h + 1.3, 8, STRAW); frustum(straw, p, 0.16, h + 1.8, 0.1, h + 2.15, 6, STRAW) }
  for (const q of b.racks) {
    const p = lot.p(...q), f = new Frame(p, inward(q[1])), h = z(p), metal = brush.detail('metal')
    for (const y of [-1.3, 1.3]) wood.box(f.pt(0, y), f.dir, 0.12, 0.12, h - 0.2, h + 1.5, TIMBER_DARK, { top: true })
    for (const t of [0.5, 1.35]) f.beam(wood, [0, -1.35, h + t], [0, 1.35, h + t], 0.1, 0.1, TIMBER_DARK)
    for (let i = 0; i < 7; i++) { const y = -1.05 + i * 0.35; f.beam(brush.detail('timber'), [0.35, y, h], [0.02, y, h + 2.3], 0.05, 0.05, TIMBER); f.beam(metal, [0.02, y, h + 2.3], [-0.03, y, h + 2.65], 0.07, 0.03, [150, 154, 160]) }
  }
  for (const q of b.guns) { const p = lot.p(...q); gun(brush, new Frame(p, lot.d), z(p)) }
  if (b.guns.length) { const p = lot.p(b.guns[0]![0] - 3.4, b.guns[0]![1]); balls(brush, p, z(p)) }
  const w = lot.p(...b.well), h = z(w), stone = shade(s.stone, 1.02), m = brush.base('masonry')
  frustum(m, w, 1.1, h - 0.3, 1.1, h + 0.85, 8, stone); disc(m, w, 1.1, h + 0.85, 8, stone, 0, 0.8); disc(brush.base('plaster'), w, 0.82, h + 0.5, 8, WATER)
  for (const y of [-1, 1]) wood.box([w[0] + lot.n[0] * y, w[1] + lot.n[1] * y], lot.d, 0.14, 0.14, h, h + 2.3, TIMBER_DARK, { top: true })
  wood.beam([w[0] - lot.n[0], w[1] - lot.n[1], h + 2.2], [w[0] + lot.n[0], w[1] + lot.n[1], h + 2.2], 0.16, 0.16, TIMBER_DARK)
}

/** A long store of two floors: buttresses, three great gates, a crane beam, and guns before the front. */
export function drawArsenal(site: Site, house: Mansion, l: Lot): void {
  const { s, brush, ground, low } = site, k = s.scale, X = l.D - 1.1, Y = l.W - 1.1, ring = l.box(-X, X, -Y, Y), storeys: Storey[] = [[5.4 * k, 'low'], [3.6 * k, 'small']], f = facade(ring, 1), n = f.len > 40 ? 5 : f.len > 24 ? 3 : 1, gates = Array.from({ length: n }, (_, i) => ((i + 0.5) * f.len) / n)
  const eave = house.wing(ring, storeys, 1.05, { rise: 9, skip: i => (i === 1 ? (x, j) => j === 0 && gates.some(g => Math.abs(g - x) < 2.6) : (_x, j) => j === 0) })
  gates.forEach((x, i) => { if (i % 2 === (n > 1 ? n >> 1 : 0) % 2 || n < 5) house.door(f, x, 3.4, 4.2 * k) })
  for (let i = 0; i < 4; i++) bays(site, facade(ring, i), site.floor, eave, 6.4, { depth: 0.9, base: low, skip: i === 1 ? x => gates.some(g => Math.abs(g - x) < 2.5) : () => false })
  house.lucarnes(f, eave, 8)
  // A gable over the middle gate with a beam to hoist powder and shot.
  const mid = f.len / 2, wood = brush.base('timber'), g = new Frame(spot(f, mid, 0), f.n), z = eave + 2.6
  g.beam(wood, [-2, 0, z], [2.3, 0, z], 0.26, 0.3, TIMBER_DARK); g.beam(wood, [2, 0, z - 0.1], [2, 0, z - 3.4], 0.05, 0.05, TIMBER)
  for (const x of gates.length > 1 ? [gates[0]! / 2 + 0.6, (gates[0]! + gates[1]!) / 2, (gates.at(-1)! + gates.at(-2)!) / 2, f.len - gates[0]! / 2 - 0.6] : [1.5]) {
    const p = spot(f, x, 3.1); if (!ground.contains(...p)) continue
    gun(brush, new Frame(p, f.n), ground.height(...p)); const q = spot(f, x + 1.7, 2.6); balls(brush, q, ground.height(...q))
  }
}
