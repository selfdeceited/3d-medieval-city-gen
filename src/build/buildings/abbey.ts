import { type Abbey, type Box } from '../../core/abbey.ts'
import { dist, lerp, sub, unit, type Pt, type Ring } from '../../core/geom.ts'
import type { Lot } from '../../core/halls.ts'
import { mix, rgb, shade, type Rgb, type V3 } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import { Rng } from '../../core/random.ts'
import { disc, frustum } from '../environment/frame.ts'
import { TIMBER, TIMBER_DARK } from '../environment/palette.ts'
import { facade, plate, point, type Facade } from './brush.ts'
import type { Mansion, Storey } from './halls.ts'
import { drawLandmark, hall, type Site } from './landmarks.ts'
import { building } from './halls.ts'
import { drawArchWindow } from './openings.ts'

/** A house of the town on this ring; `front` is the number of the wall with the door. */
type House = (ring: Ring, id: number, front: number, kind: 'house' | 'stable', floors: number) => void

const LEAF: readonly Rgb[] = [[92, 128, 62], [116, 146, 70], [78, 112, 66], [140, 132, 74]], SOIL: Rgb = [92, 72, 54], WATER: Rgb = [70, 98, 110]

/** A monastery: a church, a cloister with three wings, a gatehouse, a garden and a wall around it all. */
export function drawAbbey(site: Site, house: Mansion, a: Abbey, o: StyleOptions, home: House): void {
  const { s, brush, ground } = site, { lot } = a, k = s.scale, ring = (b: Box) => lot.box(...b)
  // Its sides: at the cloister, the front, at the wall. Buttresses stand only where nothing else does.
  const church = ring(a.church), inner = a.side > 0 ? 0 : 2, big = a.church[1] - a.church[0] > 46
  drawLandmark({ ...building(site.s.seed % 997, church), edges: church.map((_, i) => ({ clearance: i === 1 ? 12 : i === inner ? 0.95 : 1.7, open: 1 })) }, ground, s, brush, big ? 'cathedral' : 'church')

  const [back, side, front] = a.ranges as [Box, Box, Box], storeys: Storey[] = [[4.3 * k, 'low'], [3.3 * k, 'small']], blind = (_: number, j: number) => j === 0
  // The walls inside have the covered walk below; those are 1, 2 or 0, and 3 of the wings behind, beside and in front.
  for (const [b, i] of [[back, 1], [side, inner === 0 ? 2 : 0], [front, 3]] as const) house.wing(ring(b), storeys, 0.95, { type: b === side ? 'hip' : 'gable', skip: n => (n === i ? blind : () => false) })
  walk(site, a)
  gatehouse(site, ring(a.gate), k)

  yardWall(site, lot, a.walls, shade(rgb(o.buildings.stoneColour), 0.97))
  home(ring(a.barn), 1, a.side > 0 ? 2 : 0, 'stable', 1)
  if (a.infirmary) home(ring(a.infirmary), 2, a.side > 0 ? 2 : 0, 'house', 1)
  garden(site, a)
}

/** A wall around a yard, with a cap that sheds the rain. */
export function yardWall(site: Site, lot: Lot, all: Abbey['walls'], stone: Rgb = shade(site.s.stone, 0.97)): void {
  const { s, brush, ground } = site, m = brush.base('masonry'), z = (p: Pt) => ground.height(...p)
  for (const [p, q] of all) {
    const A = lot.p(...p), B = lot.p(...q), long = dist(A, B), n = Math.max(1, Math.round(long / 9)), d = unit(sub(B, A))
    if (long < 0.4) continue
    for (let i = 0; i < n; i++) {
      const e = lerp(A, B, i / n), f = lerp(A, B, (i + 1) / n), c = lerp(e, f, 0.5), lo = Math.min(z(e), z(f)), hi = Math.max(z(e), z(f)) + 2.9
      m.box(c, d, long / n, 0.6, lo - 0.6, hi, stone, { top: true })
      // Its cap sheds the rain to both sides.
      const g = facade([lerp(e, f, 0), f, f], 0), roof = (x: number, off: number, h: number) => point(g, x, hi + h, off), cap = brush.base(s.cover), l = g.len
      plate(cap, roof(0, 0.5, 0), roof(l, 0.5, 0), roof(l, 0, 0.42), roof(0, 0, 0.42), s.roof); plate(cap, roof(l, -0.5, 0), roof(0, -0.5, 0), roof(0, 0, 0.42), roof(l, 0, 0.42), s.roof)
      if (i) m.box(e, d, 0.7, 1, lo - 0.6, hi - 0.5, shade(stone, 0.94), { top: true })
    }
  }
}

/** The covered walk around the yard: arches on short columns under a lean-to roof. */
function walk({ s, brush, floor, low }: Site, { lot, cloister, garth, well }: Abbey): void {
  const out = lot.box(...cloister), into = lot.box(...garth), m = brush.base('masonry'), trim = shade(s.stone, 1.08), high = floor + 3.6, eave = floor + 2.7, deck = floor - 0.12
  for (let i = 0; i < 4; i++) {
    const a = into[i]!, b = into[(i + 1) % 4]!, A = out[i]!, B = out[(i + 1) % 4]!, V = ([x, y]: Pt, z: number): V3 => [x, y, z]
    plate(brush.base(s.cover), V(b, eave - 0.1), V(a, eave - 0.1), V(A, high), V(B, high), s.roof)
    plate(brush.base('planks'), V(a, eave - 0.25), V(b, eave - 0.25), V(B, high - 0.15), V(A, high - 0.15), TIMBER)
    brush.base('paving').polygon([V(A, deck), V(B, deck), V(b, deck), V(a, deck)], mix(s.stone, [150, 142, 126], 0.4))
    // Seen from the yard the columns stand in front.
    const f = facade([b, a, a], 0), n = Math.max(3, Math.round(f.len / 2.3)), w = f.len / n, mid = n % 2 ? [n >> 1] : [n / 2 - 1, n / 2]
    for (let j = 0; j < n; j++) {
      const x0 = j * w, open = mid.includes(j), sill = floor + 0.55, spring = floor + 1.55, r = w / 2 - 0.13
      if (!open) m.box(spot(f, x0 + w / 2, -0.2), f.d, w, 0.4, low, sill, trim, { top: true })
      else m.box(spot(f, x0 + w / 2, -0.2), f.d, w, 0.4, low, deck + 0.02, trim, { top: true })
      frustum(m, spot(f, x0, -0.2), 0.15, open || mid.includes(j - 1) ? deck : sill, 0.13, spring, 8, trim)
      m.box(spot(f, x0, -0.2), f.d, 0.42, 0.42, spring - 0.14, spring + 0.1, trim, { top: true, bottom: true })
      // The arch, cut into flat steps too small to see.
      const N = 7
      for (let t = 0; t < N; t++) {
        const u0 = -1 + (2 * t) / N, u1 = -1 + (2 * (t + 1)) / N, zu = (u: number) => spring + 0.1 + Math.sqrt(Math.max(0, 1 - u * u)) * Math.min(r, eave - spring - 0.45), c = x0 + w / 2
        for (const off of [0, -0.4]) { const q: V3[] = [point(f, c + u0 * r, zu(u0), off), point(f, c + u1 * r, zu(u1), off), point(f, c + u1 * r, eave, off), point(f, c + u0 * r, eave, off)]; m.polygon(off ? q.reverse() : q, trim) }
        plate(m, point(f, c + u1 * r, zu(u1), 0), point(f, c + u0 * r, zu(u0), 0), point(f, c + u0 * r, zu(u0), -0.4), point(f, c + u1 * r, zu(u1), -0.4), shade(trim, 0.85))
      }
      m.box(spot(f, x0, -0.2), f.d, 0.27, 0.4, spring + 0.1, eave, trim)
    }
  }
  const at = lot.p(...well), stone = shade(s.stone, 1.02), z = floor - 0.35, water = brush.base('plaster')
  frustum(m, at, 1.5, z - 0.3, 1.5, z + 0.75, 8, stone); disc(m, at, 1.5, z + 0.75, 8, stone, 0, 1.15); disc(water, at, 1.2, z + 0.5, 8, WATER)
  frustum(m, at, 0.24, z, 0.18, z + 1.7, 8, stone); frustum(m, at, 0.2, z + 1.5, 0.7, z + 1.8, 8, stone); disc(water, at, 0.62, z + 1.82, 8, WATER)
}
const spot = (f: Facade, x: number, off: number): Pt => [f.a[0] + f.d[0] * x + f.n[0] * off, f.a[1] + f.d[1] * x + f.n[1] * off]

/** Two piers and an arch with a room above, open to people and carts. */
export function gatehouse(site: Site, ring: Ring, k: number): void {
  const { s, brush, low, floor } = site, m = brush.base('masonry'), f = facade(ring, 1), back = facade(ring, 3), deep = facade(ring, 0).len, half = 1.75, spring = floor + 2.1, top = floor + 4.2, mid = f.len / 2, trim = shade(s.stone, 1.08)
  for (const [x0, x1] of [[0, mid - half], [mid + half, f.len]] as const) m.prism([spot(f, x0, 0), spot(f, x1, 0), spot(f, x1, -deep), spot(f, x0, -deep)], low, top, s.stone, {})
  const N = 9, zu = (u: number) => spring + Math.sqrt(Math.max(0, 1 - u * u)) * half
  for (let t = 0; t < N; t++) {
    const u0 = -1 + (2 * t) / N, u1 = -1 + (2 * (t + 1)) / N
    for (const g of [f, back]) m.polygon([point(g, mid + u0 * half, zu(u0)), point(g, mid + u1 * half, zu(u1)), point(g, mid + u1 * half, top), point(g, mid + u0 * half, top)], s.stone)
    plate(m, point(f, mid + u1 * half, zu(u1), 0), point(f, mid + u0 * half, zu(u0), 0), point(f, mid + u0 * half, zu(u0), -deep), point(f, mid + u1 * half, zu(u1), -deep), shade(s.stone, 0.72))
  }
  const eave = top + 3.1 * k
  hall(site, ring, top, eave, { type: 'gable', slope: 1.25, maxRise: 7 }, i => (i % 2 ? 0.4 : 0.35))
  for (const g of [f, back]) {
    m.box(spot(g, mid, 0.06), g.d, g.len + 0.2, 0.2, top - 0.1, top + 0.2, trim, { top: true, bottom: true })
    if (s.windows) for (const x of [-1, 1]) drawArchWindow(brush, g, mid + x * 1.5, top + 0.9, 0.9, 1.6, s.stone, site.rng, false)
  }
  // The leaves of the gate stand open inside.
  for (const x of [-1, 1]) brush.base('planks').box(spot(f, mid + x * (half - 0.1), -1.6), f.n, 1.6, 0.12, floor - 0.3, spring + 0.6, shade(s.wood, 0.9), { top: true })
}

function garden({ s, brush, ground }: Site, { lot, beds, graves }: Abbey): void {
  const planks = brush.base('planks'), soil = brush.base('soil'), herbs = brush.detail('thatch'), m = brush.detail('masonry'), r = new Rng(s.seed, 91, Math.round(lot.at[0]))
  for (const [u0, u1, v0, v1] of beds) {
    const at = lot.p((u0 + u1) / 2, (v0 + v1) / 2), z = ground.range(lot.box(u0, u1, v0, v1)).max + 0.22, colour = r.pick(LEAF), step = r.pick([0.55, 0.75, 0.95])
    planks.box(at, lot.d, u1 - u0, v1 - v0, z - 0.7, z, TIMBER_DARK, {}); soil.polygon(lot.box(u0 + 0.06, u1 - 0.06, v0 + 0.06, v1 - 0.06).map(([x, y]): V3 => [x, y, z - 0.03]), SOIL)
    for (let u = u0 + 0.45; u < u1 - 0.3; u += step) for (const v of [0.25, 0.5, 0.75]) { const h = r.range(0.22, 0.55); frustum(herbs, lot.p(u, v0 + (v1 - v0) * v), r.range(0.2, 0.32), z - 0.04, 0.05, z + h, 5, shade(colour, r.range(0.85, 1.12)), r.next() * 3) }
  }
  for (const [u, v] of graves) {
    if (r.chance(0.18)) continue
    const p = lot.p(u, v), z = ground.height(...p), c = shade(s.stone, r.range(0.8, 0.98))
    if (r.chance(0.3)) { m.box(p, lot.n, 0.14, 0.14, z - 0.2, z + 1.15, c, { top: true }); m.box(p, lot.n, 0.62, 0.13, z + 0.72, z + 0.87, c, { top: true, bottom: true }) }
    else m.box(p, lot.n, 0.6, 0.14, z - 0.2, z + r.range(0.55, 0.85), c, { top: true })
  }
}
