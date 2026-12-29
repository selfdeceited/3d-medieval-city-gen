import { NO_CUSTOMS } from '../buildings/customs.ts'
import type { City } from '../../core/city.ts'
import type { Pt } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'
import { mix, rgb, shade, type MeshSink, type Rgb, type V3 } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import type { Pit } from '../../core/quarry.ts'
import { Rng } from '../../core/random.ts'
import { Brush } from '../buildings/brush.ts'
import { building } from '../buildings/halls.ts'
import { drawHouse, houseStyle } from '../buildings/house.ts'
import { disc, Frame, frustum } from './frame.ts'
import { IRON, TIMBER, TIMBER_DARK } from './palette.ts'

/** Numbers that no house of the town has. */
const IDS = 95_000
/** The town is built of the stone of its quarry. */
export const rockOf = (o: StyleOptions): Rgb => mix(rgb(o.buildings.stoneColour), [170, 160, 140], 0.45)

/** Quarries: faces of cut rock around the pit, a derrick at its edge, and a yard where masons dress the blocks. */
export function buildQuarries(city: City, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  if (city.given?.quarries?.length) ground.cuts?.pits.forEach((p, i) => quarry(p, i, ground, o, sink))
}

function quarry(pit: Pit, id: number, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  const f = new Frame(pit.at, pit.out), side = pit.side, z = (u: number, v: number) => ground.height(...f.pt(u, v))
  if (![[-39, -31], [39, -31], [39, 31], [-39, 31]].every(([u, v]) => ground.contains(...f.pt(u!, v!)))) return
  const rock = rockOf(o), raw = sink.get('plaster', 'base', pit.at), cut = sink.get('masonry', 'base', pit.at), wood = sink.get('timber', 'base', pit.at), planks = sink.get('planks', 'base', pit.at), fine = sink.get('timber', 'detail', pit.at), r = new Rng(o.seed, 93, id)
  const tone = () => shade(rock, r.range(0.84, 1.1)), clear = (u: number, v: number, by: number) => Math.abs(v - pit.ramp) > 3 + by || u < -8
  /** A block that lies on the ground here, turned a little. */
  const block = (at: Pt, turn: number, long: number, wide: number, high: number, c: Rgb, base = ground.height(...at)) => cut.box(at, [Math.cos(turn), Math.sin(turn)], long, wide, base - 0.25, base + high, c, { top: true })

  // Rock is split off in blocks, so every face stands in steps of its own.
  for (let i = 1; i <= pit.levels; i++) {
    const n = Math.round((2 * Math.PI * (pit.reach(0) - pit.foot(i))) / 2.7), low = pit.level(i)
    for (let k = 0; k < n; k++) {
      const t = ((k + r.range(-0.2, 0.2)) / n) * Math.PI * 2, R = pit.reach(t) - pit.foot(i), u = -10 + Math.cos(t) * R, v = Math.sin(t) * R
      if (!clear(u, v, 1.4)) continue
      const top = ground.height(...f.pt(-10 + Math.cos(t) * (R + 2.6), Math.sin(t) * (R + 2.6))), rise = top - low, d: Pt = [f.dir[0] * Math.cos(t) - f.dir[1] * Math.sin(t), f.dir[1] * Math.cos(t) + f.dir[0] * Math.sin(t)]
      if (rise < 1) continue
      const deep = r.range(1.3, 2.4), long = r.range(1.8, 3.4), at = f.pt(-10 + Math.cos(t) * (R + 0.9 - deep / 2 + 0.6), Math.sin(t) * (R + 0.9 - deep / 2 + 0.6))
      raw.box(at, d, deep, long, low - 0.4, low + rise * r.range(0.55, 1), tone(), { top: true })
      if (r.chance(0.45)) raw.box(f.pt(-10 + Math.cos(t) * (R - deep / 2), Math.sin(t) * (R - deep / 2)), d, deep * 0.9, long * 0.7, low - 0.4, low + Math.min(1.5, rise * r.range(0.2, 0.45)), tone(), { top: true })
    }
  }
  // Waste and squared blocks on the shelves.
  for (let k = 0; k < 34; k++) {
    const i = r.int(1, pit.levels), t = r.range(0, Math.PI * 2), R = pit.reach(t) - pit.foot(i) - r.range(1.8, i === pit.levels ? 9 : 4.8), u = -10 + Math.cos(t) * R, v = Math.sin(t) * R
    if (R < 0 || !clear(u, v, 1.2)) continue
    const p = f.pt(u, v)
    if (r.chance(0.4)) block(p, r.range(0, 3), r.range(1, 1.7), r.range(0.7, 1), r.range(0.5, 0.9), tone())
    else { const s = r.range(0.35, 1.1), h = ground.height(...p); frustum(raw, p, s, h - 0.2, s * 0.55, h + s * 0.7, 6, tone(), r.next() * 3); disc(raw, p, s * 0.55, h + s * 0.7, 6, tone(), 0) }
  }
  // Rain stands in the lowest place.
  const pool = f.pt(-15, -side * 3); disc(sink.get('plaster', 'detail', pit.at), pool, 2.6, ground.height(...pool) + 0.06, 11, [84, 108, 112], 0.4)
  // Ladders from shelf to shelf.
  for (let i = 1; i <= pit.levels; i++) {
    const t = Math.PI - side * (0.5 + i * 0.35), R = pit.reach(t) - pit.foot(i) - 0.3, q = (l: number): Pt => [-10 + Math.cos(t) * l, Math.sin(t) * l], a = q(R), b = q(R + 1.9), low = ground.height(...f.pt(...a)), top = Math.min(low + 7, ground.height(...f.pt(...q(R + 2.8)))) + 0.9, n: Pt = [-Math.sin(t) * 0.3, Math.cos(t) * 0.3]
    for (const s of [1, -1]) f.beam(wood, [a[0] + n[0] * s, a[1] + n[1] * s, low], [b[0] + n[0] * s, b[1] + n[1] * s, top], 0.09, 0.09, TIMBER_DARK)
    for (let h = 0.35; h < top - low; h += 0.38) { const k = h / (top - low), x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k; f.beam(fine, [x - n[0], y - n[1], low + h], [x + n[0], y + n[1], low + h], 0.05, 0.05, TIMBER) }
  }

  // The derrick: a mast on a cross of beams, a jib over the pit, and a windlass behind it.
  const cu = 19.4, cv = -side * 8.5, base = z(cu, cv), H = 9.5, tip: V3 = [cu - 8.6, cv, base + H + 1.2]
  for (const [du, dv] of [[2.6, 0], [0, 2.6], [0, -2.6]] as const) { f.beam(wood, [cu, cv, base + 0.12], [cu + du, cv + dv, z(cu + du, cv + dv) + 0.12], 0.34, 0.3, TIMBER_DARK); f.beam(wood, [cu + du * 0.92, cv + dv * 0.92, base + 0.2], [cu, cv, base + 4.4], 0.22, 0.22, TIMBER) }
  f.beam(wood, [cu, cv, base - 0.4], [cu, cv, base + H], 0.42, 0.42, TIMBER_DARK); f.beam(wood, [cu + 0.4, cv, base + 4.6], tip, 0.3, 0.34, TIMBER); f.beam(fine, [cu, cv, base + H], tip, 0.06, 0.06, [96, 82, 60])
  const load = z(tip[0], cv) + 5.2; f.beam(fine, tip, [tip[0], cv, load + 1.4], 0.06, 0.06, [96, 82, 60])
  f.box(cut, tip[0] - 0.75, tip[0] + 0.75, cv - 0.5, cv + 0.5, load - 0.4, load + 0.5, shade(rock, 1.08), true)
  for (const y of [-0.5, 0.5]) f.beam(fine, [tip[0] + y * 1.1, cv, load + 0.5], [tip[0], cv, load + 1.4], 0.05, 0.05, [96, 82, 60])
  const wx = cu + 4.4, wz = z(wx, cv)
  for (const y of [-1.1, 1.1]) { f.beam(wood, [wx - 0.6, cv + y, wz - 0.2], [wx, cv + y, wz + 1.25], 0.16, 0.16, TIMBER_DARK); f.beam(wood, [wx + 0.6, cv + y, wz - 0.2], [wx, cv + y, wz + 1.25], 0.16, 0.16, TIMBER_DARK) }
  f.beam(wood, [wx, cv - 1.3, wz + 1.2], [wx, cv + 1.3, wz + 1.2], 0.36, 0.36, TIMBER); f.beam(fine, [wx, cv, wz + 1.35], [cu, cv, base + H - 0.2], 0.05, 0.05, [96, 82, 60])
  for (const y of [-1.35, 1.35]) for (const a of [0, Math.PI / 2]) f.beam(fine, [wx + Math.cos(a) * 0.75, cv + y, wz + 1.2 + Math.sin(a) * 0.75], [wx - Math.cos(a) * 0.75, cv + y, wz + 1.2 - Math.sin(a) * 0.75], 0.08, 0.08, TIMBER_DARK)

  // The lodge of the masons: a roof on posts over their benches.
  const u0 = 26, u1 = 33, va = -side * 16, vb = -side * 28, v0 = Math.min(va, vb), v1 = Math.max(va, vb), floor = Math.max(z(u0, v0), z(u1, v0), z(u0, v1), z(u1, v1)), eave = floor + 2.7, back = floor + 4.3
  for (const v of [v0 + 0.3, (v0 + v1) / 2, v1 - 0.3]) { f.box(wood, u0 + 0.15, u0 + 0.4, v - 0.13, v + 0.13, z(u0, v) - 0.4, eave, TIMBER_DARK); f.box(wood, u1 - 0.4, u1 - 0.15, v - 0.13, v + 0.13, z(u1, v) - 0.4, back, TIMBER_DARK); f.beam(wood, [u0 - 0.2, v, eave + 0.02], [u1 + 0.1, v, back + 0.02], 0.16, 0.2, TIMBER) }
  for (const [u, h] of [[u0 + 0.28, eave], [u1 - 0.28, back]] as const) f.beam(wood, [u, v0, h - 0.05], [u, v1, h - 0.05], 0.22, 0.22, TIMBER_DARK)
  const roof = (h: number): V3[] => [[u0 - 0.7, v0 - 0.5, eave - 0.05 + h], [u1 + 0.5, v0 - 0.5, back + 0.22 + h], [u1 + 0.5, v1 + 0.5, back + 0.22 + h], [u0 - 0.7, v1 + 0.5, eave - 0.05 + h]]
  const straw = sink.get('thatch', 'base', pit.at), cover: Rgb = [150, 130, 84]
  f.poly(straw, roof(0.24), cover); f.poly(planks, roof(0.06).reverse(), TIMBER_DARK)
  const [a, b, c, d] = roof(0.24) as [V3, V3, V3, V3], low = (p: V3): V3 => [p[0], p[1], p[2] - 0.18]
  for (const [p, q] of [[a, b], [b, c], [c, d], [d, a]] as const) f.poly(straw, [low(p), low(q), q, p], shade(cover, 0.82))
  f.box(planks, u1 - 0.32, u1 - 0.22, v0 + 0.2, v1 - 0.2, floor - 0.2, back - 0.3, shade(TIMBER, 0.9))
  for (let i = 0; i < 4; i++) {
    const v = v0 + 1.8 + i * ((v1 - v0 - 3.6) / 3), u = u0 + 2.4 + (i % 2) * 1.3, h = z(u, v)
    if (i === 1) for (const t of [0, 1, 2]) { const p = f.pt(u, v), y = Math.max(h, floor - 0.1); frustum(cut, p, 0.52 - t * 0.03, y + t * 0.75, 0.52 - t * 0.03, y + t * 0.75 + 0.7, 12, shade(rock, 1.1)); disc(cut, p, 0.52, y + t * 0.75 + 0.7, 12, shade(rock, 1.12)) }
    else { f.box(cut, u - 0.7, u + 0.7, v - 0.45, v + 0.45, h - 0.2, h + 0.85, shade(rock, r.range(1, 1.12))); f.beam(fine, [u + 0.2, v - 0.1, h + 0.92], [u + 0.65, v + 0.1, h + 0.92], 0.05, 0.05, TIMBER); f.beam(sink.get('metal', 'detail', pit.at), [u + 0.12, v - 0.22, h + 0.93], [u + 0.28, v + 0.02, h + 0.93], 0.1, 0.1, IRON) }
  }
  // A house for the tools and the overseer.
  const hv = side * 23, ring = [[24, -3.6], [30.5, -3.6], [30.5, 3.6], [24, 3.6]].map(([u, v]) => f.pt(u!, hv + v!))
  drawHouse(building(IDS + id, ring, side > 0 ? 0 : 2), ground, houseStyle({ ...o, buildings: { ...o.buildings, ...NO_CUSTOMS, stone: 1, jetty: 0 } }, 90), new Brush(sink, pit.at), 'house', { floors: 1 })
  // Dressed blocks wait for the carts, by size.
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let h = 0; h < (i + j < 3 ? 2 : 1); h++) {
    const u = 33.4 + i * 1.75 - (h ? 0.4 : 0), v = -side * (5.5 + j * 1.3), g = z(33.4 + i * 1.75, v); f.box(cut, u - 0.75, u + 0.75, v - 0.52, v + 0.52, g - 0.2 + h * 0.8, g + 0.8 + h * 0.8, shade(rock, r.range(1, 1.14)))
  }
  // A sledge with a block on its way up the ramp.
  const su = 5, sv = pit.ramp, s0 = z(su - 1.4, sv), s1 = z(su + 1.4, sv)
  for (const y of [-0.55, 0.55]) f.beam(wood, [su - 1.5, sv + y, s0 + 0.12], [su + 1.7, sv + y, s1 + 0.2], 0.16, 0.18, TIMBER_DARK)
  f.beam(cut, [su - 0.9, sv, s0 + (s1 - s0) * 0.18 + 0.62], [su + 0.8, sv, s0 + (s1 - s0) * 0.79 + 0.62], 1, 0.8, shade(rock, 1.08)); f.beam(fine, [su + 1.7, sv, s1 + 0.3], [su + 5.5, sv, z(su + 5.5, sv) + 0.9], 0.05, 0.05, [96, 82, 60])
  // Heaps of waste behind the pit and beside the yard.
  for (const [u, v, size] of [[-31, side * 25, 4.6], [-35, side * 19, 3.4], [-33, -side * 26, 4], [14, side * 27, 3.2]] as const) {
    const p = f.pt(u, v), h = z(u, v), n = 11
    if (pit.outline(-1).some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < size * 0.8)) continue
    frustum(raw, p, size, h - 0.8, size * 0.5, h + size * 0.34, n, shade(rock, 0.92), r.next()); frustum(raw, p, size * 0.5, h + size * 0.34, 0.1, h + size * 0.52, n, shade(rock, 0.98), r.next())
    for (let i = 0; i < 9; i++) { const t = r.range(0, 6.3), l = size * r.range(0.7, 1.15), q: Pt = [p[0] + Math.cos(t) * l, p[1] + Math.sin(t) * l], s = r.range(0.25, 0.6), g = ground.height(...q); frustum(raw, q, s, g - 0.15, s * 0.5, g + s * 0.75, 5, tone(), r.next() * 3) }
  }
}
