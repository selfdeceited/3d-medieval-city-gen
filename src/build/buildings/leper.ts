import { dist, lerp, sub, unit, type Pt, type Ring } from '../../core/geom.ts'
import type { Leper } from '../../core/leper.ts'
import { mix, shade, type Rgb, type V3 } from '../../core/mesh.ts'
import { Rng } from '../../core/random.ts'
import { disc, Frame, frustum } from '../environment/frame.ts'
import { IRON, TIMBER, TIMBER_DARK } from '../environment/palette.ts'
import { facade, plan } from './brush.ts'
import { bays, hall, tip, type Site } from './landmarks.ts'
import { drawPortal, drawRose } from './openings.ts'

/** A plain chapel without a tower; its bell hangs in a gable over the front. */
function chapelAt(site: Site, ring: Ring): void {
  const { s, brush, floor, low } = site, k = s.scale, eave = floor + 4.1 * k, f = facade(ring, 1), mid = f.len / 2, m = brush.base('masonry'), light = shade(s.stone, 1.08)
  m.prism(ring, low, floor, shade(s.stone, 0.8), {})
  const { roof } = hall(site, ring, floor, eave, { type: 'gable', slope: 1.35, maxRise: 6 }, i => (i % 2 ? 0.05 : 0.4))
  for (const i of [0, 2]) bays(site, facade(ring, i), floor, eave, 3.8, { depth: 0.55, base: low })
  drawPortal(brush, f, mid, floor, low, 1.3, 2.5, s.stone, s.wood)
  drawRose(brush, f, mid, eave + 0.4, 0.62, s.stone, false)
  // Two piers with a small roof stand on the front wall over the ridge.
  const top = eave + roof.rise, g = new Frame(plan(f, mid, -0.35), f.n), side = brush.base(s.cover)
  g.box(m, -0.35, 0.35, -1.05, 1.05, top - 1.5, top + 0.35, s.stone, true)
  for (const y of [-0.8, 0.8]) g.box(m, -0.33, 0.33, y - 0.25, y + 0.25, top + 0.35, top + 1.75, s.stone)
  g.box(m, -0.4, 0.4, -1.12, 1.12, top + 1.75, top + 2, light, true)
  for (const y of [1, -1]) { const q: V3[] = [[-0.5, y * 1.25, top + 1.98], [0.5, y * 1.25, top + 1.98], [0.5, 0, top + 2.9], [-0.5, 0, top + 2.9]]; g.poly(side, y < 0 ? q : q.reverse(), s.roof) }
  for (const x of [0.42, -0.42]) { const q: V3[] = [[x, -1.12, top + 2], [x, 1.12, top + 2], [x, 0, top + 2.8]]; g.poly(m, x > 0 ? q : q.reverse(), s.stone) }
  const bell = brush.detail('metal'), at = g.pt(0, 0); frustum(bell, at, 0.36, top + 0.75, 0.17, top + 1.4, 10, METAL); g.beam(bell, [0, -0.55, top + 1.5], [0, 0.55, top + 1.5], 0.1, 0.1, IRON)
  tip(site, at, top + 3)
}

const LEAF: readonly Rgb[] = [[92, 128, 62], [116, 146, 70], [140, 132, 74]], SOIL: Rgb = [92, 72, 54], WATER: Rgb = [70, 98, 110], METAL: Rgb = [176, 140, 70]

/** A house for lepers: a small chapel, low cabins around a green, beds, and a fence with a bell at its gate. */
export function drawLeper(site: Site, a: Leper, home: (ring: Ring, id: number, front: number) => void): void {
  const { s, brush, ground } = site, { lot } = a, z = (p: Pt) => ground.height(...p), chapel = lot.box(...a.chapel), wood = brush.base('timber'), boards = brush.detail('planks'), stone = brush.base('masonry'), r = new Rng(s.seed, 92, Math.round(lot.at[0]))
  chapelAt(site, chapel)
  a.cabins.forEach(({ box, front }, i) => home(lot.box(...box), i + 1, front))

  // A fence of split boards between posts, high enough to stop a neighbour from leaning over it.
  for (const [p, q] of a.walls) {
    const A = lot.p(...p), B = lot.p(...q), long = dist(A, B), n = Math.max(1, Math.round(long / 2.6)), d = unit(sub(B, A))
    if (long < 0.5) continue
    for (let i = 0; i <= n; i++) { const c = lerp(A, B, i / n); wood.box(c, d, 0.16, 0.16, z(c) - 0.4, z(c) + 1.75, TIMBER_DARK, { top: true }) }
    for (let i = 0; i < n; i++) {
      const e = lerp(A, B, i / n), f = lerp(A, B, (i + 1) / n), m = 7
      for (const h of [0.45, 1.3]) wood.beam([...e, z(e) + h], [...f, z(f) + h], 0.07, 0.1, TIMBER_DARK)
      for (let k = 0; k < m; k++) { const c = lerp(e, f, (k + 0.5) / m), h = z(c); boards.box(c, d, (long / n / m) * 0.86, 0.05, h + 0.12, h + r.range(1.4, 1.66), shade(TIMBER, r.range(0.82, 1.08)), { top: true }) }
    }
  }
  // Two posts with a lintel, a cross and a bell on it.
  const g = new Frame(lot.p(...a.gate), lot.d), h = Math.max(z(g.pt(0, -1.6)), z(g.pt(0, 1.6)))
  for (const y of [-1.6, 1.6]) wood.box(g.pt(0, y), g.dir, 0.3, 0.3, h - 0.6, h + 2.9, TIMBER_DARK, { top: true })
  g.beam(wood, [0, -2.1, h + 2.8], [0, 2.1, h + 2.8], 0.3, 0.26, TIMBER_DARK); g.beam(wood, [0, 0, h + 2.9], [0, 0, h + 4.1], 0.14, 0.14, TIMBER); g.beam(wood, [0, -0.38, h + 3.7], [0, 0.38, h + 3.7], 0.13, 0.13, TIMBER)
  const bell = g.pt(0, 1), metal = brush.detail('metal'); frustum(metal, bell, 0.2, h + 2.2, 0.1, h + 2.52, 9, METAL); g.beam(metal, [0, 1, h + 2.5], [0, 1, h + 2.68], 0.04, 0.04, IRON)
  g.poly(boards, [[-0.06, -1.42, h + 0.15], [-1.35, -1.55, h + 0.15], [-1.35, -1.55, h + 1.6], [-0.06, -1.42, h + 1.6]], TIMBER); g.poly(boards, [[-0.06, -1.42, h + 1.6], [-1.35, -1.55, h + 1.6], [-1.35, -1.55, h + 0.15], [-0.06, -1.42, h + 0.15]], TIMBER)
  // Alms are left on a stone outside, so that nobody has to come near.
  const alms = lot.p(...a.alms)
  if (ground.contains(...alms)) { const y = z(alms), c = shade(s.stone, 1.02); stone.box(alms, lot.d, 0.9, 1.3, y - 0.3, y + 0.75, c, { top: true }); stone.box(alms, lot.d, 1.05, 1.45, y + 0.75, y + 0.88, shade(c, 1.08), { top: true, bottom: true }); disc(brush.detail('plaster'), alms, 0.3, y + 0.9, 9, [120, 92, 60]); frustum(brush.detail('plaster'), alms, 0.2, y + 0.88, 0.32, y + 1, 9, [150, 112, 74]) }

  const w = lot.p(...a.well), y = z(w), m = brush.base('masonry'), rim = shade(s.stone, 1.02)
  frustum(m, w, 1, y - 0.3, 1, y + 0.8, 8, rim); disc(m, w, 1, y + 0.8, 8, rim, 0, 0.74); disc(brush.base('plaster'), w, 0.76, y + 0.45, 8, WATER)
  for (const t of [-0.95, 0.95]) wood.box([w[0] + lot.n[0] * t, w[1] + lot.n[1] * t], lot.d, 0.13, 0.13, y, y + 2.1, TIMBER_DARK, { top: true })
  wood.beam([w[0] - lot.n[0] * 1.1, w[1] - lot.n[1] * 1.1, y + 2.05], [w[0] + lot.n[0] * 1.1, w[1] + lot.n[1] * 1.1, y + 2.05], 0.15, 0.15, TIMBER_DARK)
  for (const [u0, u1, v0, v1] of a.beds) {
    const at = lot.p((u0 + u1) / 2, (v0 + v1) / 2), top = ground.range(lot.box(u0, u1, v0, v1)).max + 0.2, colour = r.pick(LEAF), herbs = brush.detail('thatch')
    brush.base('planks').box(at, lot.d, u1 - u0, v1 - v0, top - 0.6, top, TIMBER_DARK, {}); brush.base('soil').polygon(lot.box(u0 + 0.06, u1 - 0.06, v0 + 0.06, v1 - 0.06).map(([p, q]): V3 => [p, q, top - 0.03]), SOIL)
    for (let v = v0 + 0.4; v < v1 - 0.2; v += 0.6) for (const t of [0.28, 0.72]) frustum(herbs, lot.p(u0 + (u1 - u0) * t, v), r.range(0.2, 0.3), top - 0.04, 0.05, top + r.range(0.22, 0.5), 5, shade(colour, r.range(0.85, 1.12)), r.next() * 3)
  }
  for (const q of a.graves) { const p = lot.p(...q), t = z(p); wood.box(p, lot.n, 0.1, 0.1, t - 0.2, t + 1, mix(TIMBER, s.stone, 0.3), { top: true }); wood.box(p, lot.n, 0.55, 0.09, t + 0.62, t + 0.73, mix(TIMBER, s.stone, 0.3), { top: true, bottom: true }) }
}
