import { add, scale, type Pt, type Ring } from '../../core/geom.ts'
import type { Lot } from '../../core/halls.ts'
import { mix, shade, type Rgb, type V3 } from '../../core/mesh.ts'
import { waving } from '../environment/flag.ts'
import { disc, Frame, frustum } from '../environment/frame.ts'
import { IRON, TIMBER, TIMBER_DARK } from '../environment/palette.ts'
import { block, facade, panel, plan as spot, plate, point, type Brush, type Facade } from './brush.ts'
import { drawCupola, drawHoist } from './details.ts'
import { arcade, banner, drawEmblem, hangingSign, type Emblem } from './fittings.ts'
import { Mansion, type Storey } from './halls.ts'
import { turret } from './castles.ts'
import { belltower, domeOf, gabled, hall, tip, type Site } from './landmarks.ts'
import { drawArchWindow } from './openings.ts'
import { bend, makeRoof } from './roof.ts'
import { drawRoof } from './roofMesh.ts'

const SACK: Rgb = [206, 188, 146], CLOTH: readonly Rgb[] = [[166, 52, 44], [52, 84, 132], [58, 108, 74], [186, 140, 50], [120, 62, 104]], GOODS: readonly Rgb[] = [[196, 62, 44], [214, 164, 60], [110, 142, 62], [150, 92, 54], [222, 206, 168], [128, 74, 112]]

const sack = (brush: Brush, at: Pt, z: number, size = 1, c = SACK): void => { const m = brush.detail('plaster'); frustum(m, at, 0.27 * size, z, 0.34 * size, z + 0.3 * size, 7, c); frustum(m, at, 0.34 * size, z + 0.3 * size, 0.12 * size, z + 0.72 * size, 7, shade(c, 1.05)); frustum(m, at, 0.12 * size, z + 0.72 * size, 0.19 * size, z + 0.86 * size, 7, shade(c, 0.9)) }
const crate = (brush: Brush, at: Pt, dir: Pt, z: number, size: number): void => { const m = brush.detail('planks'); m.box(at, dir, size, size, z, z + size * 0.85, TIMBER, { top: true }); for (const h of [0.04, 0.72]) m.box(at, dir, size + 0.06, size + 0.06, z + h * size, z + (h + 0.1) * size, TIMBER_DARK, { top: true, bottom: true }) }
const barrel = (brush: Brush, at: Pt, z: number, size = 1): void => { const m = brush.detail('planks'); frustum(m, at, 0.3 * size, z, 0.38 * size, z + 0.45 * size, 9, TIMBER); frustum(m, at, 0.38 * size, z + 0.45 * size, 0.3 * size, z + 0.9 * size, 9, TIMBER); disc(m, at, 0.29 * size, z + 0.88 * size, 9, shade(TIMBER, 1.15)); frustum(brush.detail('metal'), at, 0.37 * size, z + 0.2 * size, 0.38 * size, z + 0.27 * size, 9, IRON); frustum(brush.detail('metal'), at, 0.38 * size, z + 0.63 * size, 0.37 * size, z + 0.7 * size, 9, IRON) }

/** Double leaves of planks high in a wall, where goods are hauled in. */
function hatch(brush: Brush, f: Facade, x: number, z: number, w: number, h: number, frame: Rgb): void {
  const wood = brush.detail('planks'), iron = brush.detail('metal')
  panel(brush.detail('masonry'), f, x - w / 2 - 0.2, x + w / 2 + 0.2, z - 0.18, z + h + 0.2, 0.05, frame)
  panel(wood, f, x - w / 2, x + w / 2, z, z + h, 0.08, shade(TIMBER, 0.92)); panel(wood, f, x - 0.03, x + 0.03, z, z + h, 0.095, TIMBER_DARK)
  for (const t of [0.2, 0.76]) for (const s of [-1, 1]) panel(iron, f, Math.min(x + s * 0.14, x + s * w * 0.46), Math.max(x + s * 0.14, x + s * w * 0.46), z + h * t, z + h * t + 0.08, 0.1, IRON)
}

/** A tall store for grain: rows of small windows, hatches one over the other below a hoist, stepped gables. */
export function drawGranary(site: Site, house: Mansion, l: Lot): void {
  const { s, brush, ground } = site, k = s.scale, X = l.D - 0.9, Y = l.W - 0.9, ring = l.box(-X, X, -Y, Y), long = Y >= X, front = facade(ring, long ? 1 : 0), storeys: Storey[] = [[3.7 * k, 'low'], [2.8 * k, 'small'], [2.8 * k, 'small'], [2.6 * k, 'small']]
  const n = Math.max(1, Math.round(front.len / 13)), gates = Array.from({ length: n }, (_, i) => ((i + 0.5) * front.len) / n), hauled = (x: number) => gates.some(g => Math.abs(g - x) < 1.9), light = shade(s.stone, 1.07)
  const eave = house.wing(ring, storeys, 1.15, { type: 'gable', rise: 11, crest: 'stepped', skip: i => (i === (long ? 1 : 0) ? hauled : (x, j) => j === 0 && Math.round(x) % 2 === 0) })
  for (const x of gates) {
    house.door(front, x, 2.7, 3.1)
    let z = site.floor + storeys[0]![0]
    for (const [h] of storeys.slice(1)) { hatch(brush, front, x, z + 0.4, 1.5, h - 0.95, light); z += h }
    // The hoist hangs from a gable of its own.
    house.lucarneAt(front, x, eave); drawHoist(brush, front, x, gabled(s) ? eave + 1.75 : eave - 0.35)
  }
  const m = brush.base('masonry')
  for (const i of [0, 2].map(e => e + (long ? 1 : 0))) { const f = facade(ring, i), bays = n * 2; for (let b = 0; b <= bays; b++) { const x = Math.max(0.5, Math.min(f.len - 0.5, (b * f.len) / bays)); if (i === (long ? 1 : 0) && hauled(x)) continue; block(m, f, x - 0.45, x + 0.45, site.low, site.floor + storeys[0]![0], 0.8, shade(s.stone, 0.95)); plate(m, point(f, x - 0.45, site.floor + storeys[0]![0], 0.8), point(f, x + 0.45, site.floor + storeys[0]![0], 0.8), point(f, x + 0.45, site.floor + storeys[0]![0] + 0.9, 0), point(f, x - 0.45, site.floor + storeys[0]![0] + 0.9, 0), light) } }
  for (const [i, x] of gates.entries()) for (const [dx, off, size] of [[2.3, 0.9, 1], [2.9, 1, 1.05], [2.6, 1.6, 0.95]] as const) { const p = spot(front, x + (i % 2 ? -dx : dx), off); if (ground.contains(...p)) sack(brush, p, ground.height(...p), size) }
}

/** Houses of a guild with high gables side by side: arches below, a hall with tall windows, the sign of the craft over the door. */
export function drawGuild(site: Site, house: Mansion, l: Lot, seed: number): void {
  const { s, brush, ground, rng } = site, k = s.scale, X = l.D - 0.7, Y = l.W - 0.6, n = Math.max(1, Math.round((2 * Y) / Math.min(11, 1.6 * X))), w = (2 * Y) / n, heart = n >> 1, light = shade(s.stone, 1.12), storeys: Storey[] = [[4.3 * k, 'low'], [5.2 * k, 'tall'], [3.1 * k, 'small']]
  const signs: readonly Emblem[] = ['hammer', 'scissors', 'spool', 'barrel', 'loaf', 'anvil', 'jug', 'hide'], sign = signs[seed % signs.length]!, cloth = CLOTH[(seed >> 1) % CLOTH.length]!, style = seed % 2 ? 'bell' as const : 'stepped' as const
  for (let i = 0; i < n; i++) {
    const main = i === heart, ring = l.box(-X, X - (main ? 0 : 0.6), -Y + i * w, -Y + (i + 1) * w), high: Storey[] = main ? storeys.map(([h, t]) => [h * 1.06, t]) : storeys, f = facade(ring, 1), mid = f.len / 2, all = () => true
    const eave = house.wing(ring, high, 1.7, { type: 'gable', rise: 11, crest: style, pilasters: true, skip: e => (e === 0 && i || e === 2 && i < n - 1 ? all : e === 1 ? (_x, j) => j === 0 : () => false) })
    if (main) { arcade(brush, f, 0.5, mid - 1.8, site.floor, storeys[0]![0] - 0.7, s.stone); arcade(brush, f, mid + 1.8, f.len - 0.5, site.floor, storeys[0]![0] - 0.7, s.stone); house.door(f, mid, 2.2, 3.3) } else arcade(brush, f, 0.5, f.len - 0.5, site.floor, storeys[0]![0] - 0.7, s.stone)
    const rise = s.flat ? 0 : Math.min(11, w * 0.85 * s.pitch), dome = domeOf(s)
    if (s.windows && gabled(s) && rise > 3.6) { for (const x of w > 7 ? [mid - 1.3, mid + 1.3] : [mid]) drawArchWindow(brush, f, x, eave + 0.7, 1, Math.min(2.4, rise * 0.34), s.stone, rng, style === 'stepped') ; if (rise > 5) drawArchWindow(brush, f, mid, eave + rise * 0.52, 0.8, 1.3, s.stone, rng, style === 'stepped') }
    if (gabled(s)) tip(site, spot(f, mid, -0.2), eave + rise * (style === 'bell' && s.crests ? 1.18 : 1) + 0.5)
    // Under flat roofs the middle house wears a dome.
    else if (main && s.flat && dome) drawCupola(brush, l.p(-X * 0.1, -Y + (i + 0.5) * w), Math.min(w * 0.34, X * 0.55, 4.4), eave, 2.4, dome, { wall: light, body: 'masonry', roof: s.roof, metal: s.metal, windows: s.windows })
    if (!main) continue
    // The arms of the craft between the door and the great windows.
    const z = site.floor + high[0]![0] + 0.05, m = brush.detail('masonry')
    block(m, f, mid - 1.05, mid + 1.05, z - 0.55, z + 1.35, 0.32, light, true); panel(brush.detail('plaster'), f, mid - 0.85, mid + 0.85, z - 0.4, z + 1.2, 0.34, cloth); drawEmblem(brush, f, mid, z + 0.4, 1.5, 0.36, sign)
    for (const x of [mid - w * 0.36, mid + w * 0.36]) banner(brush, f, x, site.floor + high[0]![0] + high[1]![0] - 0.5, 0.95, 3.2, cloth)
    hangingSign(brush, f, f.len - 0.5, site.floor + 3.5, sign, cloth, 1.2)
  }
  const f = facade(ring4(l, X, Y), 1), p = spot(f, 0.9, 1.1); if (ground.contains(...p)) barrel(brush, p, ground.height(...p))
}
const ring4 = (l: Lot, X: number, Y: number): Ring => l.box(-X, X, -Y, Y)

/** Arches one can walk through, along a side of a hall. */
function openArches(brush: Brush, f: Facade, n: number, low: (p: Pt) => number, spring: number, top: number, pier: number, thick: number, c: Rgb): void {
  const m = brush.base('masonry'), w = f.len / n, light = shade(c, 1.08)
  for (let i = 0; i < n; i++) {
    const a = i * w + pier / 2, b = (i + 1) * w - pier / 2, r = (b - a) / 2, h = Math.min(top - spring - 0.35, r), arc = Array.from({ length: 11 }, (_, k): [number, number] => { const t = Math.PI * (1 - k / 10); return [(a + b) / 2 + Math.cos(t) * r, spring + Math.sin(t) * h] }), line: [number, number][] = [[i * w, top], [i * w, spring], ...arc, [(i + 1) * w, spring], [(i + 1) * w, top]]
    m.polygon(line.map(([x, z]) => point(f, x, z, 0)), c); m.polygon(line.slice().reverse().map(([x, z]) => point(f, x, z, -thick)), shade(c, 0.86))
    arc.slice(1).forEach((q, k) => { const p = arc[k]!; plate(m, point(f, q[0], q[1], -thick), point(f, q[0], q[1], 0), point(f, p[0], p[1], 0), point(f, p[0], p[1], -thick), shade(c, 0.8)) })
  }
  for (let i = 0; i <= n; i++) {
    const p = spot(f, Math.max(pier / 2, Math.min(f.len - pier / 2, i * w)), -thick / 2)
    m.box(p, f.d, pier, thick, low(p), spring, c); m.box(p, f.d, pier + 0.24, thick + 0.24, spring - 0.28, spring, light, { top: true, bottom: true }); m.box(p, f.d, pier + 0.24, thick + 0.24, low(p), low(p) + 0.9, light, { top: true })
  }
}
/** A table with goods under a cloth or in the open. */
function stall(brush: Brush, f: Frame, z: number, pick: (n: number) => number): void {
  const wood = brush.detail('planks'), m = brush.detail('plaster'), cloth = CLOTH[pick(CLOTH.length)]!
  for (const x of [-1.05, 1.05]) for (const y of [-0.38, 0.38]) f.box(wood, x - 0.05, x + 0.05, y - 0.05, y + 0.05, z, z + 0.8, TIMBER_DARK)
  f.box(wood, -1.2, 1.2, -0.5, 0.5, z + 0.8, z + 0.88, TIMBER, true)
  if (pick(2)) f.box(m, -1.22, 1.22, -0.52, 0.52, z + 0.45, z + 0.9, cloth)
  for (let i = 0; i < 4; i++) { const at = f.pt(-0.85 + i * 0.56, pick(2) * 0.2 - 0.1), kind = pick(3), c = GOODS[pick(GOODS.length)]!; if (kind) { frustum(wood, at, 0.17, z + 0.88, 0.24, z + 1.06, 8, TIMBER); frustum(m, at, 0.22, z + 1.04, 0.06, z + 1.2, 7, c) } else f.box(m, -1.05 + i * 0.56, -0.68 + i * 0.56, -0.26, 0.22, z + 0.88, z + 1.02 + pick(3) * 0.06, c) }
}

/** A market hall: a wide roof on posts or on arches, with a room for the council of trade above them, and stalls in its shade. */
export function drawMarket(site: Site, l: Lot, seed: number): void {
  const { s, brush, rng } = site, k = s.scale, X = l.D - 1.3, Y = l.W - 1.3, ring = l.box(-X, X, -Y, Y), z = site.floor, m = brush.base('masonry'), wood = brush.base('timber'), vaults = s.flat ? domeOf(s) : null, loft = !vaults && seed % 2 === 0, top = z + (loft ? 5.6 : 4.4) * k, nu = Math.max(2, Math.min(8, Math.round((2 * X) / 4.2))), nv = Math.max(2, Math.min(14, Math.round((2 * Y) / 4.2))), pick = (n: number) => rng.int(0, n - 1), eastern = s.temple === 'pagoda'
  // Steps all around lead to an even floor.
  m.prism(l.box(-X - 0.9, X + 0.9, -Y - 0.9, Y + 0.9), site.low, z - 0.16, shade(s.stone, 0.82), { top: true }); m.prism(l.box(-X - 0.5, X + 0.5, -Y - 0.5, Y + 0.5), z - 0.16, z, shade(s.stone, 0.9))
  brush.base('paving').polygon(l.box(-X - 0.5, X + 0.5, -Y - 0.5, Y + 0.5).map(([x, y]): V3 => [x, y, z]), mix(s.stone, [150, 142, 126], 0.4))
  const inner: Pt[] = []
  for (let i = 1; i < nu; i++) for (let j = 1; j < nv; j++) inner.push(l.p(-X + (2 * X * i) / nu, -Y + (2 * Y * j) / nv))
  const ceiling = (h: number) => brush.base('planks').polygon(ring.map(([x, y]): V3 => [x, y, h]).reverse(), shade(TIMBER, 0.62))
  let ridge: number
  if (vaults) {
    // Where roofs are flat: a bazaar behind arches, under a field of small domes.
    ring.forEach((_, i) => openArches(brush, facade(ring, i), i % 2 ? nv : nu, () => z, z + 2.7 * k, top, 0.8, 0.8, s.stone))
    for (const p of inner) { m.box(p, l.d, 0.6, 0.6, z, top, shade(s.stone, 1.03)); m.box(p, l.d, 0.9, 0.9, top - 0.5, top, shade(s.stone, 1.1), { bottom: true }) }
    hall({ ...site, floor: top }, ring, top - 0.05, top + 0.35, { type: 'hip', slope: 1, maxRise: 3 }, () => 0)
    brush.base('planks').polygon(ring.map(([x, y]): V3 => [x, y, top - 0.04]).reverse(), shade(s.stone, 0.7))
    const a = (2 * X) / nu, b = (2 * Y) / nv, r = Math.min(a, b) * 0.36
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) drawCupola(brush, l.p(-X + a * (i + 0.5), -Y + b * (j + 0.5)), r, top + 0.35, 0.55, vaults, { wall: shade(s.stone, 1.05), body: 'masonry', roof: nu * nv > 6 && (i + j) % 2 ? shade(s.stone, 1.04) : s.roof, metal: s.metal })
    ridge = top
  } else if (loft) {
    ring.forEach((_, i) => openArches(brush, facade(ring, i), i % 2 ? nv : nu, () => z, z + 2.9 * k, top, 0.9, 0.8, s.stone))
    for (const p of inner) { m.box(p, l.d, 0.6, 0.6, z, top, shade(s.stone, 1.03)); m.box(p, l.d, 0.9, 0.9, top - 0.5, top, shade(s.stone, 1.1), { bottom: true }) }
    ceiling(top - 0.02)
    const up: Site = { ...site, floor: top, low: top - 0.05 }, room = new Mansion(up, l, seed), eave = room.wing(ring, [[4.4 * k, 'tall']], 1.05, { rise: 9, pilasters: true })
    ridge = eave + Math.min(9, Math.min(X, Y) * 1.05 * s.pitch)
    // The way up is in a small tower at the back.
    turret(site, l.p(-X, (seed % 4 ? 1 : -1) * Y), 1.8, site.low, eave + 2.2 * k, true)
  } else {
    const post = (p: Pt) => { m.box(p, l.d, 0.7, 0.7, z, z + 0.55, s.stone, { top: true }); wood.box(p, l.d, 0.34, 0.34, z + 0.55, top, TIMBER) }, P = (i: number, j: number) => l.p(-X + 0.2 + ((2 * X - 0.4) * i) / nu, -Y + 0.2 + ((2 * Y - 0.4) * j) / nv), at = (p: Pt, h: number): V3 => [p[0], p[1], h]
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const p = P(i, j); post(p)
      for (const [a, b] of [[1, 0], [0, 1]] as const) if (i + a <= nu && j + b <= nv) { const q = P(i + a, j + b), t = 0.32; wood.beam(at(p, top - 0.16), at(q, top - 0.16), 0.26, 0.32, TIMBER); for (const [u, v] of [[p, q], [q, p]] as const) wood.beam(at(u, top - 1.5), at(add(scale(u, 1 - t), scale(v, t)), top - 0.3), 0.16, 0.16, TIMBER_DARK) }
    }
    const plain = makeRoof(ring, { type: 'hip', slope: eastern ? 0.75 : 1.05 * s.pitch, maxRise: 10 }), roof = eastern ? bend(plain, 0.7) : plain
    ceiling(top - 0.01)
    drawRoof(brush, roof, top, { cover: s.cover, colour: s.roof, thickness: 0.26, overhang: () => (eastern ? 2.2 : 1.25), ridge: true, corners: eastern ? 0.6 : 0 })
    ridge = top + roof.rise
  }
  const lantern = domeOf(s)
  if (lantern && !vaults) drawCupola(brush, l.p(0, 0), 1.35, ridge - 1, 2.6, lantern, { wall: shade(s.stone, 1.05), body: loft ? 'masonry' : 'planks', roof: s.roof, metal: s.metal, windows: true })
  // Trade between the posts, with free ways along the middle.
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const c = l.p(-X + (2 * X * (i + 0.5)) / nu, -Y + (2 * Y * (j + 0.5)) / nv)
    if (rng.chance(0.28)) { const f = new Frame(c, l.n); for (let q = 0; q < 2 + pick(3); q++) { const p = f.pt(rng.range(-1, 1), rng.range(-0.8, 0.8)); pick(3) ? pick(2) ? sack(brush, p, z, rng.range(0.85, 1.1)) : barrel(brush, p, z, rng.range(0.85, 1.05)) : crate(brush, p, l.d, z, rng.range(0.6, 0.85)) } continue }
    stall(brush, new Frame(c, rng.chance(0.8) ? l.n : l.d), z, pick)
  }
  if (loft && s.windows) { const f = facade(ring, 1); banner(brush, f, f.len / 2, top + 3.9 * k, 1.2, 3, s.arms) }
}

/** The house where goods are weighed and taxed: arches, a watch tower with a flag, a great balance before the door. */
export function drawCustoms(site: Site, house: Mansion, l: Lot, seed: number): void {
  const { s, brush, ground } = site, k = s.scale, side = seed % 2 ? 1 : -1, t = Math.max(4.4, Math.min(6.4, l.W * 0.5)), X = l.D - 1.2, Y = l.W - 1, ring = l.box(-X, X, -Y, Y), f = facade(ring, 1), storeys: Storey[] = [[4.6 * k, 'low'], [4.8 * k, 'tall']], cloth = CLOTH[seed % CLOTH.length]!
  // The tower stands in a corner of the front and a little before it.
  const v = side * (Y - t / 2 + 0.4), tower = l.box(X - t + 0.9, X + 0.9, v - t / 2, v + t / 2), a = side > 0 ? [0.6, 2 * Y - t - 0.1] as const : [t + 0.1, 2 * Y - 0.6] as const, mid = (a[0] + a[1]) / 2
  house.stands(tower, 90)
  const eave = house.wing(ring, storeys, 1, { rise: 8, skip: i => (i === 1 ? (_x, j) => j === 0 : () => false) })
  arcade(brush, f, a[0], mid - 1.6, site.floor, storeys[0]![0] - 0.7, s.stone); arcade(brush, f, mid + 1.6, a[1], site.floor, storeys[0]![0] - 0.7, s.stone); house.door(f, mid, 2.3, 3.4); house.lucarnes(f, eave, 6); house.lucarnes(facade(ring, 3), eave, 6)
  brush.base('masonry').prism(tower, site.low, site.floor, shade(s.stone, 0.8), { top: true })
  const crown = eave + (4.6 + t * 0.5) * k, at = l.p(X + 0.9 - t / 2, v)
  belltower(site, at, l.d, t, site.floor, crown, seed % 3 === 0 ? 'cupola' : 'battlements', t * 1.4, false)
  const pole = seed % 3 === 0 ? crown + t * 1.2 : crown + 1, metal = brush.base('metal')
  frustum(brush.base('timber'), at, 0.12, pole - 0.6, 0.06, pole + 5.6, 6, TIMBER); frustum(metal, at, 0.14, pole + 5.6, 0, pole + 6, 6, s.metal); waving(brush.base('plaster'), at, Math.atan2(l.n[1], l.n[0]), 3, [[0, -1.7, 0], [1, -1.55, -0.15]], pole + 5.4, s.arms)
  const g = facade(tower, 1); banner(brush, g, t / 2, site.floor + (storeys[0]![0] + 4) * k, 1.3, 3.4, s.arms)
  const z = site.floor + storeys[0]![0] + 0.1; block(brush.detail('masonry'), f, mid - 0.9, mid + 0.9, z - 0.5, z + 1.2, 0.28, shade(s.stone, 1.12), true); panel(brush.detail('plaster'), f, mid - 0.72, mid + 0.72, z - 0.36, z + 1.06, 0.3, cloth); drawEmblem(brush, f, mid, z + 0.35, 1.3, 0.32, 'crate')
  // The balance.
  const q = spot(f, side > 0 ? a[0] + 2 : a[1] - 2, 3.4)
  if (!ground.contains(...q)) return
  const w = new Frame(q, l.d), h = ground.height(...q), wood = brush.base('timber'), rope = brush.detail('timber')
  for (const y of [-1, 1]) w.beam(wood, [0, y * 0.9, h - 0.2], [0, 0, h + 3.7], 0.2, 0.2, TIMBER_DARK)
  w.beam(metal, [0, -2, h + 3.3], [0, 2, h + 3.42], 0.14, 0.2, IRON)
  for (const y of [-1.9, 1.9]) { const low = h + (y < 0 ? 0.75 : 0.95); for (const [x, e] of [[-0.55, -0.55], [0.55, -0.55], [0.55, 0.55], [-0.55, 0.55]] as const) w.beam(rope, [x, y + e, low], [0, y, h + 3.35], 0.04, 0.04, [196, 176, 132]); w.box(brush.base('planks'), -0.65, 0.65, y - 0.65, y + 0.65, low - 0.08, low, TIMBER, true); if (y < 0) { sack(brush, w.pt(-0.15, y), low, 1.1); sack(brush, w.pt(0.25, y + 0.2), low, 0.95) } else w.box(metal, -0.25, 0.25, y - 0.25, y + 0.25, low, low + 0.45, IRON) }
  for (const [x, y, size] of [[-0.6, 3.4, 0.95], [0.5, 3.5, 0.8], [-0.1, 4.4, 0.85]] as const) { const p = w.pt(x, y * side); if (ground.contains(...p)) crate(brush, p, l.d, ground.height(...p), size) }
  for (const [x, y] of [[1.4, 4.2], [0.9, 5.1]] as const) { const p = w.pt(x, y * side); if (ground.contains(...p)) barrel(brush, p, ground.height(...p)) }
}
