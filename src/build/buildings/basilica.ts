import { add, dist, dot, lerp, scale, type Pt, type Ring } from '../../core/geom.ts'
import { circle, shade } from '../../core/mesh.ts'
import type { TemplePlan } from '../../core/options.ts'
import { disc, frustum } from '../environment/frame.ts'
import { facade } from './brush.ts'
import { band, bays, belltower, entrance, frontEdge, hall, towerSpot, type Site } from './landmarks.ts'
import { archOutline, drawArchWindow, drawRose } from './openings.ts'
import { mainAxis, Plan } from './plan.ts'
import { roofHeight } from './roof.ts'

/** Church with round arches: a nave over low aisles, a round apse, a bell tower with a low roof, courses of two colours. */
export function basilica(site: Site, grand: boolean, plan: TemplePlan): void {
  const { ring, clear, floor, s, brush, rng } = site, k = s.scale, axis = mainAxis(ring), p = new Plan(ring, axis), breadth = p.v[1] - p.v[0], dark = shade(s.roof, 0.72)
  const whole = plan === 'hall', eave = floor + (grand ? 7.5 : 4.6) * (whole ? 1.5 : 1) * k, door = frontEdge(site, axis), end: 1 | -1 = dot(facade(ring, door).n, p.dir) >= 0 ? 1 : -1
  const aisles = hall(site, ring, floor, eave, { type: whole ? 'gable' : 'hip', slope: whole ? 1 : 0.6, maxRise: whole ? 8 : 4 }, i => (clear[i]! > 0.9 ? 0.4 : 0))
  const stripes = (r: Ring, z0: number, z1: number) => { if (s.striped) for (let z = z0; z < z1 - 0.5; z += 1.5) band(brush, r, z, 0.4, 0.025, shade(s.stone, 0.72)) }
  if (ring.every((_, i) => clear[i]! > 0.3)) stripes(ring, floor + 1, eave - 0.5)
  const x = entrance(site, door, grand ? 3.2 : 2.1, grand ? 5 : 3.6, false)
  ring.forEach((_, i) => {
    const f = facade(ring, i)
    if (clear[i]! > 1.6 && f.len > 3) bays(site, f, floor, eave, grand ? 4.6 : 4, { depth: 0, base: site.low, pointed: false, fill: 0.24, skip: i === door ? t => Math.abs(t - x) < (grand ? 3.2 : 2.3) : undefined })
  })
  // One volume has no nave of its own.
  const width = Math.max(grand ? 8 : 5, Math.min(grand ? 14 : 8, breadth * 0.44)), mid = (p.v[0] + p.v[1]) / 2, slot = p.bestBand(width, false, 0.9, mid - breadth * 0.2, mid + breadth * 0.2)
  const high = eave + aisles.roof.rise * 0.6 + (grand ? 6 : 3.4) * k
  let at: Pt | null = null
  if (!whole && slot && slot.u1 - slot.u0 > width * 1.2) {
    // The round apse closes the far end.
    const r = width * 0.4, body = { ...slot, u0: slot.u0 + (end > 0 ? r : 0), u1: slot.u1 - (end > 0 ? 0 : r) }, rect = p.rect(body), v = (slot.v0 + slot.v1) / 2, apse = p.world(end > 0 ? body.u0 : body.u1, v)
    const nave = hall(site, rect, eave - 0.5, high, { type: 'gable', slope: 1.1, maxRise: width * 0.6 }, () => 0.4)
    stripes(rect, eave + 1, high - 0.4)
    frustum(brush.base('masonry'), apse, r, eave - 0.5, r, high - 1.6, 16, shade(s.stone, 1.03)); frustum(brush.base(s.cover), apse, r + 0.35, high - 1.6, 0.05, high - 1.6 + r * 0.6, 16, s.roof); disc(brush.detail('masonry'), apse, r + 0.35, high - 1.6, 16, dark, 0, 0, true)
    rect.forEach((_, i) => {
      const f = facade(rect, i), along = Math.abs(dot(f.n, p.dir))
      if (along > 0.9) { if (dot(f.n, p.dir) * end > 0 && s.windows) drawRose(brush, f, f.len / 2, high - width * 0.02, width * 0.16, s.stone, true); return }
      const n = Math.max(1, Math.round(f.len / 3.4)), w = f.len / n
      if (s.windows) for (let j = 0; j < n; j++) drawArchWindow(brush, f, (j + 0.5) * w, high - (grand ? 3.6 : 2.4) * k, 0.8, (grand ? 2.4 : 1.6) * k, s.stone, rng, false)
      // A row of little blind arches under the eaves.
      const many = Math.round(f.len / 1.1), step = f.len / many
      for (let j = 0; j < many; j++) brush.detail('masonry').polygon(archOutline(f, (j + 0.5) * step, high - 0.95, step * 0.66, 0.75, 0.03, false), shade(s.stone, 0.7))
    })
    const ridge = high + nave.roof.rise
    if (plan === 'crossing') {
      // Eight-sided lantern over the choir.
      const c = p.world(end > 0 ? lerp([body.u0, 0], [body.u1, 0], 0.3)[0] : lerp([body.u0, 0], [body.u1, 0], 0.7)[0], v), q = width * 0.46, phase = Math.atan2(p.dir[1], p.dir[0]) + Math.PI / 8, drum = circle(c, q, 8, phase), top = ridge + (grand ? 3.5 : 2) * k
      brush.base('masonry').prism(drum, high - 0.5, top, s.stone); band(brush, drum, top - 0.4, 0.4, 0.25, shade(s.stone, 1.06))
      frustum(brush.base(s.cover), c, q + 0.4, top, 0.04, top + q * 0.95, 8, s.roof, phase); disc(brush.detail('masonry'), c, q + 0.4, top, 8, dark, phase, 0, true)
      if (s.windows) drum.forEach((_, i) => { const f = facade(drum, i); drawArchWindow(brush, f, f.len / 2, ridge + 0.6, 0.8, 1.7 * k, s.stone, rng, false) })
    }
    const side = grand ? 5.4 : 3.6, across: Pt = p.side, spots = [1, -1].flatMap(j => { const q = add(p.world(end > 0 ? slot.u1 - side / 2 - 0.5 : slot.u0 + side / 2 + 0.5, v), scale(across, j * (width / 2 + side / 2 - 0.2))); return within(p, q, side) ? [q] : [] })
    // On a narrow plot a pair of towers stands on the corners of the nave.
    const slim = plan === 'twin' && spots.length < 2, thick = slim ? Math.min(side, width * 0.36) : side
    const chosen = slim ? [1, -1].map(j => add(p.world(end > 0 ? slot.u1 - thick / 2 : slot.u0 + thick / 2, v), scale(across, (j * (width - thick)) / 2))) : plan === 'twin' ? spots : spots.slice(0, 1)
    for (const q of chosen) belltower(site, q, axis, thick, eave - 1, ridge + (grand ? 11 : 6) * k, 'pyramid', thick * 0.9, false)
    if (chosen.length) return
    at = towerSpot(site, p, side, end)
    if (at && dist(at, apse) < side + r) at = null
  } else at = towerSpot(site, p, grand ? 5.4 : 3.4, end)
  const h = at && (roofHeight(aisles.roof, at)?.z ?? 0), side = Math.min(grand ? 5.4 : 3.6, breadth * 0.5)
  if (at && h !== null) belltower(site, at, axis, side, eave - 1, Math.max(high + 5 * k, eave + (grand ? 18 : 10) * k), 'pyramid', side * 0.9, false)
}

/** A tower of this side stands inside the outline here. */
function within(p: Plan, q: Pt, side: number): boolean {
  const u = dot(q, p.dir), b = p.band(dot(q, p.side), side, false, 0.3)
  return !!b && b[0] <= u - side / 2 && b[1] >= u + side / 2
}
