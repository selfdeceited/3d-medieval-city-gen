import { add, cross, dist, dot, scale, sub, unit, type Pt } from '../../core/geom.ts'
import { circle, shade, type Rgb } from '../../core/mesh.ts'
import { disc, frustum, vault } from '../environment/frame.ts'
import { facade, type Brush } from './brush.ts'
import { drawCupola } from './details.ts'
import { innermost } from './fittings.ts'
import { band, bays, belltower, entrance, frontEdge, terrace, towerSpot, type Site } from './landmarks.ts'
import { drawArchWindow } from './openings.ts'
import { mainAxis, Plan } from './plan.ts'
import { drawParapet } from './roofMesh.ts'

/** Temple under a dome: the walls follow the plot, the dome stands where there is most room. */
export function domedTemple(site: Site, grand: boolean): void {
  const { ring, clear, floor, s, brush, rng } = site, k = s.scale, axis = mainAxis(ring), minarets = s.temple === 'minarets', m = brush.base('masonry')
  const eave = floor + (grand ? 9.5 : 6.2) * k, light = shade(s.stone, 1.05)
  ring.forEach((a, i) => m.wall(a, ring[(i + 1) % ring.length]!, floor, eave, s.stone))
  terrace(brush, drawParapet(brush, ring, eave, eave + 0.9, 0.45, 'masonry', s.stone, light), eave + 0.05, shade(s.stone, 0.96))
  const door = frontEdge(site, axis), x = entrance(site, door, grand ? 3.4 : 2.3, grand ? 6 : 4, minarets)
  ring.forEach((_, i) => {
    const f = facade(ring, i)
    if (clear[i]! > 1.6 && f.len > 3) bays(site, f, floor, eave, grand ? 5 : 4.2, { depth: 0, base: site.low, pointed: minarets, fill: 0.34, skip: i === door ? t => Math.abs(t - x) < (grand ? 3.4 : 2.4) : undefined })
  })

  const { at, r: room } = innermost(ring), r = Math.max(1.8, Math.min(grand ? 10.5 : 5.6, room * 0.66)), base = eave + (grand ? 3.4 : 1.8) * k, d = axis, n: Pt = [-d[1], d[0]]
  // Eight-sided body that carries the drum.
  const body = circle(at, r * 1.22, 8, Math.atan2(d[1], d[0]) + Math.PI / 8)
  m.prism(body, eave, base, s.stone)
  band(brush, body, base - 0.35, 0.35, 0.25, light)
  const top = drawCupola(brush, at, r, base, Math.max(1.5, r * 0.5), minarets ? 'pointed' : 'half', { wall: light, body: 'masonry', roof: s.roof, metal: s.metal, windows: s.windows })
  if (grand) for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    const q = add(at, add(scale(d, i * r * 1.12), scale(n, j * r * 1.12))), small = r * 0.3
    if (inside(site, q) > small * 1.2) drawCupola(brush, q, small, eave, 1.6 * k, minarets ? 'pointed' : 'half', { wall: light, body: 'masonry', roof: s.roof, metal: s.metal })
  }

  if (minarets) {
    // Thin towers in the corners that stand free and far from each other.
    const placed: Pt[] = [], w = grand ? 1.7 : 1.25, spots = ring.map((p, i) => {
      const a = ring[(i + ring.length - 1) % ring.length]!, b = ring[(i + 1) % ring.length]!, u = unit(sub(a, p)), v = unit(sub(b, p)), c = unit(add(u, v)), turn = cross(unit(sub(p, a)), v)
      // Far enough into the corner to touch neither wall.
      const away = Math.min(3.5, (w + 0.35) / Math.max(0.4, Math.sqrt((1 - dot(u, v)) / 2)))
      return { q: add(p, scale(c, away)), ok: turn > 0.5, air: Math.min(clear[i]!, clear[(i + ring.length - 1) % ring.length]!) }
    }).filter(p => p.ok && inside(site, p.q) > w * 0.9 && dist(p.q, at) > r * 1.05 + w).sort((a, b) => b.air - a.air)
    for (const { q } of spots) {
      if (placed.length >= (grand ? 4 : 1) || placed.some(p => dist(p, q) < 9)) continue
      placed.push(q)
      minaret(brush, q, w, eave - 0.5, Math.max(top + (grand ? 7 : 4), eave + 14 * k), light, s.roof, s.metal)
    }
    return
  }
  // Bell tower apart from the dome.
  const p = new Plan(ring, axis), side = grand ? 5.6 : 3.8, end = dot(facade(ring, door).n, p.dir) >= 0 ? 1 : -1
  for (const e of [end, -end] as (1 | -1)[]) {
    const q = towerSpot(site, p, side, e)
    if (!q || dist(q, at) < r * 1.22 + side * 0.6) continue
    belltower(site, q, axis, side, eave - 0.5, Math.max(top + 1, eave + 9 * k), 'cupola', 0, false)
    return
  }
  // No room for a tower: a gable wall with a bell over the door.
  const f = facade(ring, door)
  if (f.len > 3.4) { m.polygon([[-1.5, 0], [1.5, 0], [1.5, 2.4], [0.8, 3.6], [-0.8, 3.6], [-1.5, 2.4]].map(([a, z]) => [f.a[0] + f.d[0] * (x + a!) + f.n[0] * 0.06, f.a[1] + f.d[1] * (x + a!) + f.n[1] * 0.06, eave + z!] as const), light); m.polygon([[-1.5, 0], [-1.5, 2.4], [-0.8, 3.6], [0.8, 3.6], [1.5, 2.4], [1.5, 0]].map(([a, z]) => [f.a[0] + f.d[0] * (x + a!) - f.n[0] * 0.4, f.a[1] + f.d[1] * (x + a!) - f.n[1] * 0.4, eave + z!] as const), light); drawArchWindow(brush, f, x, eave + 1.1, 1, 1.6, light, rng, false) }
}

/** Distance from a point inside the outline to its nearest wall. */
function inside(site: Site, p: Pt): number {
  return site.ring.reduce((m, a, i) => { const d = unit(sub(site.ring[(i + 1) % site.ring.length]!, a)); return Math.min(m, cross(d, sub(p, a))) }, Infinity)
}

function minaret(brush: Brush, at: Pt, r: number, z0: number, z1: number, wall: Rgb, roof: Rgb, metal: Rgb): void {
  const m = brush.base('masonry'), n = 12, walk = z0 + (z1 - z0) * 0.72, dark: Rgb = [52, 46, 42]
  frustum(m, at, r * 1.15, z0, r * 1.15, z0 + 2.5, 8, wall); disc(m, at, r * 1.15, z0 + 2.5, 8, wall)
  frustum(m, at, r, z0 + 2.5, r * 0.8, walk - 1, n, wall)
  frustum(m, at, r * 0.8, walk - 1, r * 1.35, walk, n, shade(wall, 0.92)); disc(m, at, r * 1.35, walk, n, wall)
  frustum(m, at, r * 1.35, walk, r * 1.35, walk + 0.85, n, wall); frustum(m, at, r * 1.22, walk, r * 1.22, walk + 0.85, n, shade(wall, 0.85), 0, true); disc(m, at, r * 1.35, walk + 0.85, n, wall, 0, r * 1.22)
  const shaft = circle(at, r * 0.68, n), end = z1 - r * 1.6
  frustum(m, at, r * 0.68, walk, r * 0.62, end, n, wall)
  for (let i = 0; i < n; i += 3) { const f = facade(shaft, i), d = brush.detail('planks'); d.polygon([[0.12, 0], [0.88, 0], [0.88, 1.5], [0.5, 2.1], [0.12, 1.5]].map(([t, z]) => [f.a[0] + f.d[0] * f.len * t! + f.n[0] * 0.05, f.a[1] + f.d[1] * f.len * t! + f.n[1] * 0.05, walk + 0.1 + z!] as const), dark) }
  frustum(m, at, r * 0.62, end - 0.4, r * 0.9, end, n, shade(wall, 0.92)); disc(m, at, r * 0.9, end, n, wall)
  const top = vault(brush.base('plaster'), at, r * 0.78, end, 'onion', roof, n)
  frustum(brush.detail('metal'), at, 0.1, top - 0.2, 0, top + 1.6, 5, metal)
}
