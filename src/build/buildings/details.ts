import { add, cross, dist, lerp, scale, sub, unit, type Pt, type Ring } from '../../core/geom.ts'
import { circle, GLASS_DARK, GLASS_LIT, shade, type MaterialId, type Rgb, type V3 } from '../../core/mesh.ts'
import type { Gables, Openings } from '../../core/options.ts'
import type { Rng } from '../../core/random.ts'
import { disc, frustum, sweep, vault, type Vault } from '../environment/frame.ts'
import { CANVAS, CLOTHS, IRON, TIMBER, TIMBER_DARK } from '../environment/palette.ts'
import { block, facade, panel, plate, point, strip, type Brush, type Facade } from './brush.ts'
import { archOutline } from './openings.ts'
import { mainAxis, Plan } from './plan.ts'
import { ridgeOf, type Roof } from './roof.ts'
import { profileAt } from './roofMesh.ts'

type Profile = readonly [number, number][]
export const apexOf = (p: Profile): [number, number] => p.reduce<[number, number]>((a, q) => (q[1] > a[1] ? [q[0], q[1]] : a), [0, 0])

/** Outline of the wall that hides the end of a gable roof, left to right: always above the roof line. */
export function crestLine(p: Profile, len: number, style: Exclude<Gables, 'plain' | 'dragon' | 'horses'>): [number, number][] {
  const [ax, top] = apexOf(p), out: [number, number][] = [[0, -0.1]]
  if (style === 'stepped' || style === 'horsehead') {
    const n = style === 'horsehead' ? (len > 6 ? 5 : 3) : Math.max(2, Math.min(5, Math.round(len / 2.6))) * 2 + 1, w = len / n
    for (let i = 0; i < n; i++) {
      const a = i * w, b = a + w, h = Math.max(profileAt(p, a), profileAt(p, b), ax >= a && ax <= b ? top : 0) + (style === 'horsehead' ? 0.6 : 0.35)
      out.push([a, h], [b, h])
    }
  } else {
    // Bulging shoulders, a ledge and a hollow neck under a round head, as on canal houses.
    const half: [number, number][] = [[0, 0.1], [0.12, 0.36], [0.28, 0.58], [0.44, 0.66], [0.5, 0.66], [0.62, 0.74], [0.74, 0.92], [0.78, 1.06], [0.88, 1.14]]
    const put = (side: 1 | -1) => half.map(([t, h]): [number, number] => {
      const x = side > 0 ? ax * t : len - (len - ax) * t
      return [x, Math.max(top * h, profileAt(p, x)) + 0.25]
    })
    out.push(...put(1), [ax, top * 1.18 + 0.25], ...put(-1).reverse())
  }
  out.push([len, -0.1])
  return out.filter((q, i) => !i || Math.abs(q[0] - out[i - 1]![0]) > 1e-3 || Math.abs(q[1] - out[i - 1]![1]) > 1e-3)
}

export function drawCrest(brush: Brush, f: Facade, line: readonly [number, number][], eave: number, material: MaterialId, colour: Rgb, coping: Rgb, /** How far tiles on the steps reach beyond the wall. */ cap = 0): void {
  const m = brush.base(material), front = 0.03, back = -0.36, at = (q: readonly [number, number], o: number) => point(f, q[0], eave + q[1], o)
  const up = (q: readonly [number, number], o: number) => point(f, q[0], eave + q[1] + cap * 1.1, o)
  // Counter-clockwise from the front: along the bottom to the right, then back over the top.
  m.polygon(line.slice().reverse().map(q => at(q, front)), colour)
  brush.detail(material).polygon(line.map(q => at(q, back)), shade(colour, 0.92))
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i]!, b = line[i + 1]!
    if (cap && Math.abs(b[0] - a[0]) > 0.02) {
      for (const [x, y, o, q] of [[a, b, front + cap, front], [b, a, back - cap, back]] as const) { plate(m, at(x, o), at(y, o), up(y, (front + back) / 2), up(x, (front + back) / 2), coping); plate(brush.detail(material), at(y, o), at(x, o), at(x, q), at(y, q), shade(coping, 0.7)) }
      continue
    }
    plate(m, at(b, front), at(b, back), at(a, back), at(a, front), Math.abs(b[0] - a[0]) > 0.02 ? coping : colour)
  }
}

/** Beam with a wheel and a rope above the loft window. */
export function drawHoist(brush: Brush, f: Facade, x: number, z: number): void {
  const m = brush.detail('planks')
  m.beam(point(f, x, z, 0), point(f, x, z, 1.15), 0.18, 0.22, TIMBER_DARK)
  m.beam(point(f, x, z - 0.05, 0.98), point(f, x, z - 1.7, 0.98), 0.04, 0.04, CANVAS)
}

/** Window bay closed with carved lattice. */
export function drawLattice(brush: Brush, f: Facade, x: number, z: number, width: number, height: number, depth: number, wood: Rgb): void {
  const m = brush.detail('planks'), w = width / 2 + 0.22, z0 = z - 0.3, z1 = z + height + 0.2, light = shade(wood, 1.25), dark = shade(wood, 0.5)
  block(m, f, x - w, x + w, z0, z1, depth, dark, true)
  block(m, f, x - w - 0.08, x + w + 0.08, z1, z1 + 0.1, depth + 0.1, light, true)
  for (let i = 0; i <= 4; i++) { const t = x - w + (w * i) / 2; strip(m, f, t, z0, t, z1, i % 4 ? 0.06 : 0.1, depth + 0.015, light) }
  for (const t of [0, 0.38, 0.62, 1]) strip(m, f, x - w, z0 + (z1 - z0) * t, x + w, z0 + (z1 - z0) * t, 0.08, depth + 0.02, light)
  if (depth > 0.3) for (const s of [-1, 1]) plate(m, point(f, x + s * w * 0.8 - 0.06, z0 - 0.4, 0), point(f, x + s * w * 0.8 + 0.06, z0 - 0.4, 0), point(f, x + s * w * 0.8 + 0.06, z0, depth * 0.85), point(f, x + s * w * 0.8 - 0.06, z0, depth * 0.85), wood)
}

/** Dome on a low drum. */
export function drawCupola(brush: Brush, at: Pt, r: number, z: number, drum: number, shape: Vault, look: { wall: Rgb; body: MaterialId; roof: Rgb; metal?: Rgb; windows?: boolean }): number {
  const m = brush.base(look.body), n = 14
  frustum(m, at, r * 1.05, z, r * 1.05, z + drum, n, look.wall)
  disc(m, at, r * 1.14, z + drum, n, shade(look.wall, 0.95)); disc(m, at, r * 1.14, z + drum - 0.16, n, shade(look.wall, 0.7), 0, 0, true); frustum(m, at, r * 1.14, z + drum - 0.16, r * 1.14, z + drum, n, look.wall)
  if (look.windows && drum > 1.3) {
    const ring = circle(at, r * 1.05, n)
    for (let i = 0; i < n; i += 2) { const f = facade(ring, i); brush.detail('glass').polygon(archOutline(f, f.len / 2, z + drum * 0.18, Math.min(0.9, f.len * 0.55), drum * 0.6, 0.05, false, 2), i % 4 ? GLASS_DARK : GLASS_LIT) }
  }
  const top = vault(brush.base('plaster'), at, r, z + drum, shape, look.roof, n), gold = look.metal ?? [214, 176, 88]
  sweep(brush.detail('metal'), at, Math.max(0.1, r * 0.05), top - 0.15, top + 0.5 + r * 0.22, 6, gold, 0)
  return top
}

/** Awning or pergola on a flat roof. */
export function drawTerrace(brush: Brush, ring: Ring, z: number, r: Rng, cloth: Rgb | null): void {
  const p = new Plan(ring, mainAxis(ring)), mid = (p.v[0] + p.v[1]) / 2, w = r.range(2.4, 3.6), l = r.range(3, 4.8), dv = (p.v[1] - p.v[0]) * 0.28, slot = p.bestBand(w, false, 0.7, mid - dv, mid + dv)
  if (!slot || slot.u1 - slot.u0 < l) return
  const u0 = r.chance(0.5) ? slot.u0 : slot.u1 - l, box = p.rect({ ...slot, u0, u1: u0 + l }), wood = brush.base('planks'), low = z + 2.15, high = z + 2.5
  const at = (i: number, h: number): V3 => [box[i]![0], box[i]![1], h], tops = [at(0, high), at(1, high), at(2, low), at(3, low)] as const
  box.forEach((q, i) => wood.beam([q[0], q[1], z], [q[0], q[1], tops[i]![2]], 0.12, 0.12, TIMBER))
  if (cloth) {
    const n = 5, m = brush.base('plaster')
    for (let i = 0; i < n; i++) {
      const c = i % 2 ? CANVAS : cloth, on = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2]], quad = [on(tops[0], tops[1], i / n), on(tops[0], tops[1], (i + 1) / n), on(tops[3], tops[2], (i + 1) / n), on(tops[3], tops[2], i / n)]
      m.polygon(quad, c); m.polygon(quad.reverse(), shade(c, 0.75))
    }
    return
  }
  // Pergola with a flowering vine.
  for (let i = 0; i <= 5; i++) { const t = i / 5, a = lerp(box[0]!, box[1]!, t), b = lerp(box[3]!, box[2]!, t); wood.beam([a[0], a[1], high], [b[0], b[1], low], 0.09, 0.12, TIMBER) }
  const leaf = brush.detail('plaster')
  for (let i = 0; i < 7; i++) {
    const q = lerp(lerp(box[0]!, box[1]!, r.next()), lerp(box[3]!, box[2]!, r.next()), r.range(0, 0.6)), s = r.range(0.4, 0.75)
    leaf.box(q, [r.range(-1, 1), 1], s, s * 0.8, high - 0.1, high + s * 0.4, i % 3 ? [196, 62, 128] : [92, 124, 64], { top: true, bottom: true })
  }
}

export interface TurretLook { wall: Rgb; body: MaterialId; roof: Rgb; cover: MaterialId; curve: number; tip: number; head: Openings; metal: Rgb }

/** Corner of the outline that sticks out into the open, with the way out of the house. */
export function openCorner(ring: Ring, clearance: readonly number[], room: number): { at: Pt; out: Pt } | null {
  let best: { at: Pt; out: Pt } | null = null, top = 0
  ring.forEach((p, i) => {
    const k = (i + ring.length - 1) % ring.length, a = ring[k]!, b = ring[(i + 1) % ring.length]!, d0 = unit(sub(p, a)), d1 = unit(sub(b, p)), air = Math.min(clearance[k]!, clearance[i]!), score = Math.min(12, air)
    if (cross(d0, d1) < 0.5 || air < room || dist(a, p) < 3 || dist(p, b) < 3 || score <= top) return
    top = score
    best = { at: p, out: unit(sub(d0, d1)) }
  })
  return best
}

/** Round turret hanging on a corner; its roof stands above the eaves. */
export function drawCornerTurret(brush: Brush, corner: { at: Pt; out: Pt }, r: number, z0: number, z1: number, look: TurretLook): number {
  const at = add(corner.at, scale(corner.out, -r * 0.25)), n = 10, phase = Math.atan2(corner.out[1], corner.out[0]) + Math.PI / n, m = brush.base(look.body), trim = shade(look.wall, 1.1)
  frustum(m, at, r * 0.18, z0 - r * 1.5, r * 0.7, z0 - r * 0.6, n, shade(look.wall, 0.85), phase); frustum(m, at, r * 0.7, z0 - r * 0.6, r, z0, n, shade(look.wall, 0.92), phase)
  frustum(m, at, r, z0, r, z1, n, look.wall, phase)
  frustum(m, at, r + 0.12, z1 - 0.25, r + 0.12, z1, n, trim, phase); disc(m, at, r + 0.12, z1 - 0.25, n, shade(trim, 0.6), phase, 0, true)
  const ring = circle(at, r, n, phase)
  for (const i of [n - 3, n - 1, 1]) for (let z = z0 + 0.7; z + 1.5 < z1; z += 2.8) {
    const f = facade(ring, i)
    brush.detail('masonry').polygon(archOutline(f, f.len / 2, z - 0.1, f.len * 0.8, 1.45, 0.03, look.head === 'pointed', 2), trim)
    brush.detail('glass').polygon(archOutline(f, f.len / 2, z, f.len * 0.55, 1.25, 0.05, look.head === 'pointed', 2), (i + Math.round(z)) % 2 ? GLASS_DARK : GLASS_LIT)
  }
  const tip = z1 + r * look.tip
  disc(brush.base(look.cover), at, r + 0.3, z1 - 0.02, n, shade(look.roof, 0.5), phase, 0, true)
  sweep(brush.base(look.cover), at, r + 0.3, z1 - 0.02, tip, n, look.roof, look.curve, phase)
  spike(brush, at, tip - 0.25, 1.2, look.metal)
  return tip
}

export function spike(brush: Brush, at: Pt, z: number, height: number, c: Rgb = IRON): void {
  const m = brush.detail('metal')
  frustum(m, at, 0.07, z, 0.05, z + height * 0.45, 4, c); frustum(m, at, 0.16, z + height * 0.45, 0, z + height * 0.62, 4, c); frustum(m, at, 0.05, z + height * 0.55, 0, z + height, 4, c)
}

/** Spikes at the ends of the ridge and iron points along it. */
export function drawFinials(brush: Brush, roof: Roof, eave: number, height: number, c: Rgb = IRON): void {
  const line = ridgeOf(roof)
  if (!line) return
  const [p, q] = line, l = dist([p[0], p[1]], [q[0], q[1]]), z = (t: number) => eave + p[2] + (q[2] - p[2]) * t, on = (t: number): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], m = brush.detail('metal')
  for (const t of [0.04, 0.96]) if (l > 1.2) spike(brush, on(t), z(t), height, c)
  if (l < 3 || Math.abs(p[2] - q[2]) > 0.4) return
  const n = Math.min(9, Math.floor(l / 0.9))
  m.beam([...on(0.05), z(0.05) + 0.24], [...on(0.95), z(0.95) + 0.24], 0.05, 0.05, c)
  for (let i = 1; i < n; i++) { const t = i / n; frustum(m, on(t), 0.05, z(t), 0, z(t) + 0.55, 3, c) }
}

export const clothFor = (r: Rng): Rgb => r.pick(CLOTHS)
/** Flat boards along both ends of a wall. */
export const cornerPost = (brush: Brush, f: Facade, z0: number, z1: number, w: number, off: number, c: Rgb): void => { const m = brush.detail('masonry'); panel(m, f, 0, w, z0, z1, off, c); panel(m, f, f.len - w, f.len, z0, z1, off, c) }
