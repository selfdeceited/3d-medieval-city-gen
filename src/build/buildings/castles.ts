import { add, cross, dist, dot, pointInRing, scale, sub, unit, type Pt, type Ring } from '../../core/geom.ts'
import { circle, mix, rectangle, shade, type V3 } from '../../core/mesh.ts'
import type { CastlePlan } from '../../core/options.ts'
import { block, facade, panel, plan as planPoint, type Facade } from './brush.ts'
import { banner, drawArms, innermost, pennant } from './fittings.ts'
import { band, battlements, cone, entrance, frontEdge, hall, terrace, tip, type Site } from './landmarks.ts'
import { drawArchWindow } from './openings.ts'
import { mainAxis, Plan, safeOffset, type Slot } from './plan.ts'
import { acropolis } from './pyramids.ts'
import { tier } from './timberTemples.ts'

const box = (ring: Ring, i: number) => ring[(i + ring.length) % ring.length]!

/** Castles share a lower ward with a gate and towers on its corners; what stands above it differs. */
export function castle(site: Site, plan: CastlePlan): void {
  const { ring, clear, floor, rng, s, brush } = site, k = s.scale, m = brush.base('masonry'), { at: heart, r: room } = innermost(ring)
  const p = new Plan(ring, mainAxis(ring)), old = s.temple === 'pyramid' && (plan === 'court' || plan === 'shell'), deck = floor + (old ? 6 : plan === 'shell' ? 8 : plan === 'court' ? 7.5 : 10.5) * k, trim = shade(s.stone, 1.05)
  brush.deck = deck
  // Lower ward: the whole outline, walled and paved on top.
  ring.forEach((a, i) => m.wall(a, box(ring, i + 1), floor, deck, s.stone))
  terrace(brush, battlements(brush, ring, deck, s.stone, { wall: 1.1, merlon: 0.9, thickness: 0.7, pitch: 2.3, stakes: s.stockade }), deck + 0.05, mix(s.stone, [150, 140, 120], 0.35))
  const gate = frontEdge(site, p.dir), gx = entrance(site, gate, 3.6, 5.4)
  ring.forEach((_, i) => {
    const f = facade(ring, i), n = Math.floor(f.len / 6)
    if (clear[i]! < 1.6) return
    panel(brush.detail('masonry'), f, 0, f.len, deck - (old ? 1.3 : 0.5), deck - 0.15, 0.08, old ? s.roof : trim)
    for (let j = 0; j < n; j++) {
      const x = ((j + 0.5) * f.len) / n
      if (i !== gate || Math.abs(x - gx) > 3.6) slit(site, f, x, floor + 2.6 * k)
      if (s.windows && f.len > 9 && !old) drawArchWindow(brush, f, x, floor + 6 * k, 1, 2.3, s.stone, rng, false)
    }
  })

  // The arms hang on both sides of the gate.
  const front = facade(ring, gate)
  for (const x of [gx - 4.2, gx + 4.2]) if (x > 1.2 && x < front.len - 1.2) banner(brush, front, x, floor + Math.min(7.4, (deck - floor) * 0.8), 1.5, 4.2, s.arms)
  drawArms(brush, front, gx, deck - 1.7, 1.5, 0.12, s.arms)

  // Round turrets on the outward corners, never two in one place.
  const used: Pt[] = []
  ring.forEach((a, i) => {
    const prev = box(ring, i - 1), next = box(ring, i + 1), turn = cross(unit(sub(a, prev)), unit(sub(next, a)))
    const r = 2.9 + rng.next() * 0.9, hat = rng.chance(0.55), extra = rng.range(4.5, 7.5) * k * (plan === 'shell' ? 0.6 : 1)
    if (turn < 0.35 || used.some(q => dist(q, a) < 11) || Math.min(clear[i]!, clear[(i + ring.length - 1) % ring.length]!) < 3) return
    used.push(a)
    const at = add(a, scale(unit(add(unit(sub(prev, a)), unit(sub(next, a)))), r * 0.45))
    const foot = Math.min(site.low, site.ground.height(a[0], a[1]) - 2)
    if (old) bastion(site, at, unit(sub(next, a)), r * 1.9, foot, deck + extra * 0.55, false)
    else if (plan === 'court' || s.flat) bastion(site, at, unit(sub(next, a)), r * 1.9, foot, deck + extra + (plan === 'court' ? 5 * k : 0), plan === 'court' && !s.flat)
    else turret(site, at, r, foot, deck + extra, hat)
  })

  // Great keep where the outline is widest, then roofed halls in what is left.
  if (old && acropolis(site, deck, front.n, plan === 'shell')) return
  if (plan === 'court' && court(site, deck, gate, gx)) return
  if (plan === 'shell' && shell(site, p, deck)) return
  const taken: Slot[] = [], breadth = Math.min(p.v[1] - p.v[0], p.u[1] - p.u[0]), size = Math.max(9, Math.min(17, breadth * 0.27))
  const clearOf = (t: Slot, gap: number) => taken.every(q => t.u0 > q.u1 + gap || t.u1 < q.u0 - gap || t.v0 > q.v1 + gap || t.v1 < q.v0 - gap)
  const um = (p.u[0] + p.u[1]) / 2, vm = (p.v[0] + p.v[1]) / 2, du = (p.u[1] - p.u[0]) * 0.28, dv = (p.v[1] - p.v[0]) * 0.28
  const yard = p.bestBand(size, false, 3, vm - dv, vm + dv)
  if (plan === 'donjon' && room > 7) {
    const r = Math.max(5, Math.min(9.5, room * 0.42)), u = dot(heart, p.dir), v = dot(heart, p.side)
    taken.push({ u0: u - r, u1: u + r, v0: v - r, v1: v + r })
    donjon(site, heart, r, deck, deck + (17 + r) * k)
  } else if (yard && yard.u1 - yard.u0 >= size) {
    const c = Math.max(yard.u0 + size * 0.6, Math.min(yard.u1 - size * 0.6, um + rng.range(-0.5, 0.5) * du)), half = Math.min(size * 0.6, (yard.u1 - yard.u0) / 2)
    const slot: Slot = { ...yard, u0: c - half, u1: c + half }
    taken.push(slot)
    if (s.temple === 'pagoda') storeys(site, p.rect(slot), deck, 4.6 * k)
    else keep(site, p, slot, deck, deck + 21 * k)
  }
  for (let round = 0; round < 5; round++) {
    let best: Slot | null = null, area = 75
    for (const across of [false, true]) for (const w of [11, 9, 7.5]) for (let i = 0; i <= 16; i++) {
      const [lo, hi] = across ? p.u : p.v, mid = lo + ((hi - lo) * i) / 16, r = p.band(mid, w, across, 2.4)
      if (!r) continue
      // Cut the band where a volume already stands and keep the longest rest.
      let runs: [number, number][] = [r]
      for (const q of taken) {
        const [a0, a1, b0, b1] = across ? [q.u0, q.u1, q.v0, q.v1] : [q.v0, q.v1, q.u0, q.u1]
        if (mid - w / 2 > a1 + 2.5 || mid + w / 2 < a0 - 2.5) continue
        runs = runs.flatMap(([a, b]): [number, number][] => [[a, Math.min(b, b0 - 2.5)], [Math.max(a, b1 + 2.5), b]]).filter(([a, b]) => b > a)
      }
      for (const [a, b0] of runs) {
        const b = Math.min(b0, a + w * 2.6), slot: Slot = across ? { u0: mid - w / 2, u1: mid + w / 2, v0: a, v1: b } : { u0: a, u1: b, v0: mid - w / 2, v1: mid + w / 2 }
        if (b - a > w * 1.15 && (b - a) * w > area && clearOf(slot, 2.4)) { area = (b - a) * w; best = slot }
      }
    }
    if (!best) break
    taken.push(best)
    const r = p.rect(best), eave = deck + [8, 6.2, 5.4, 4.6, 4][round]! * k
    hall(site, r, deck, eave, { type: round % 2 ? 'hip' : 'gable', slope: 1.35, maxRise: 9 }, () => 0.4, round >= 2 ? s.rubble : s.stone)
    r.forEach((_, i) => {
      const f = facade(r, i), n = Math.floor(f.len / 3.4)
      if (s.windows) for (let j = 0; j < n; j++) drawArchWindow(brush, f, ((j + 0.5) * f.len) / n, deck + 1.6, 1.15, (eave - deck) * 0.55, s.stone, rng, round === 0)
    })
  }
}

/** A square tower at a corner. */
function bastion(site: Site, at: Pt, dir: Pt, side: number, z0: number, z1: number, hat: boolean): void {
  const { brush, s } = site, ring = rectangle(at, dir, side, side), m = brush.base('masonry')
  ring.forEach((a, i) => m.wall(a, box(ring, i + 1), z0, z1, s.stone))
  for (let i = 0; i < 4; i++) { const f = facade(ring, i); for (const h of [4.2, 9]) if (z1 - h > site.floor) slit(site, f, f.len / 2, z1 - h) }
  if (!hat) { crown(site, ring, z1, 0.4, 0.9, 1.5); if (side > 4.6) standard(site, at, z1 + 0.2); return }
  band(brush, ring, z1 - 0.5, 0.5, 0.3, shade(s.stone, 1.07))
  cone(site, ring, z1, z1 + side * 1.25 * Math.max(0.6, s.pitch) * s.towerPitch, 0.45)
}

/** The flag of the town on a pole. */
const standard = ({ brush, s }: Site, at: Pt, z: number): void => pennant(brush, at, z, 5.2, (s.town % 7) * 0.4 - 1.2, s.arms)

/** One mighty round tower with a second, slimmer stage on its platform. */
function donjon(site: Site, at: Pt, r: number, z0: number, z1: number): void {
  const { brush, s, rng } = site, n = 24, ring = circle(at, r, n), m = brush.base('masonry'), light = shade(s.stone, 1.05)
  m.prism(circle(at, r * 1.14, n), z0, z0 + 2.4, shade(s.stone, 0.9), { top: true })
  ring.forEach((a, i) => m.wall(a, box(ring, i + 1), z0, z1, s.stone))
  for (const t of [0.36, 0.68]) band(brush, ring, z0 + (z1 - z0) * t, 0.4, 0.25, light)
  if (s.windows) for (let i = 0; i < n; i += 4) { const f = facade(ring, i); for (const t of [0.14, 0.44, 0.74]) drawArchWindow(brush, f, f.len / 2, z0 + (z1 - z0) * t, Math.min(1.1, f.len * 0.6), 2.5, s.stone, rng, false) }
  crown(site, ring, z1, 0.8, 1.1, 1.9)
  const top = circle(at, r * 0.62, 16), high = z1 + 5.5
  top.forEach((a, i) => m.wall(a, box(top, i + 1), z1, high, light))
  if (s.windows) for (let i = 1; i < 16; i += 4) { const f = facade(top, i); drawArchWindow(brush, f, f.len / 2, z1 + 2, Math.min(0.9, f.len * 0.6), 2, s.stone, rng, false) }
  cone(site, top, high, high + r * 1.9 * Math.max(0.55, s.pitch) * s.towerPitch, 0.6)
  standard(site, add(at, [r * 0.86, 0]), z1 + 0.2)
}

/** Ranges of rooms along the walls around an open yard, a tower over the gate. Says whether there was room. */
function court(site: Site, deck: number, gate: number, gx: number): boolean {
  const { ring, s, rng, brush } = site, k = s.scale, eave = deck + 6.4 * k, placed: Ring[] = [], deep = Math.max(6.5, Math.min(10, innermost(ring).r * 0.42))
  if (innermost(ring).r < 12) return false
  const order = ring.map((_, i) => i).sort((a, b) => facade(ring, b).len - facade(ring, a).len), away = (q: Pt, r: Ring) => !pointInRing(q, r) && r.every((a, i) => Math.abs(cross(unit(sub(box(r, i + 1), a)), sub(q, a))) > 0.2 || !between(q, a, box(r, i + 1)))
  for (const i of order) {
    const f = facade(ring, i), at = (x: number, o: number) => planPoint(f, x, o)
    let best: [number, number] | null = null
    // The longest piece of the wall behind which a range fits.
    for (let a = 1.6; a < f.len - 12; a += 1.5) for (let b = f.len - 1.6; b - a > Math.max(11, best ? best[1] - best[0] : 0); b -= 1.5) {
      const quad = [at(a, -1.3), at(b, -1.3), at(b, -1.3 - deep), at(a, -1.3 - deep)], n = Math.ceil((b - a) / 3), line = Array.from({ length: n + 1 }, (_, j) => a + ((b - a) * j) / n).flatMap(x => [at(x, -1.3), at(x, -1.3 - deep / 2), at(x, -1.3 - deep)])
      if (line.every(q => pointInRing(q, ring) && placed.every(r => away(q, r))) && placed.every(r => r.every(q => !pointInRing(q, quad)))) { best = [a, b]; break }
    }
    if (!best) continue
    const [a, b] = best, r = [at(a, -1.3), at(b, -1.3), at(b, -1.3 - deep), at(a, -1.3 - deep)]
    placed.push(r)
    const { roof } = hall(site, r, deck, eave, { type: 'gable', slope: 1.15, maxRise: 7.5 }, () => 0.35), g = facade([r[2]!, r[3]!, r[0]!, r[1]!], 0), count = Math.max(2, Math.round(g.len / 3.4))
    // Arches to the yard below, windows above and to the outside.
    for (let j = 0; j < count; j++) { const x = ((j + 0.5) * g.len) / count; brush.detail('planks').polygon(arch(g, x, deck + 0.05, Math.min(2, (g.len / count) * 0.64), 2.7), [58, 50, 44]); if (s.windows) drawArchWindow(brush, g, x, deck + 3.7 * k, 1, 1.9, s.stone, rng, false) }
    const o = facade(r, 0), m = Math.max(2, Math.round(o.len / 4.2)); if (s.windows) for (let j = 0; j < m; j++) drawArchWindow(brush, o, ((j + 0.5) * o.len) / m, deck + 3.4 * k, 1.1, 2.2, s.stone, rng, false)
    if (!s.flat) for (const t of [0.25, 0.75]) { const c = planPoint(o, o.len * t, -deep * 0.5); brush.base('masonry').box(c, o.d, 1.4, 0.9, eave, eave + roof.rise + 1.6, shade(s.stone, 0.94), { top: true }) }
  }
  const f = facade(ring, gate), side = Math.min(9, f.len * 0.4)
  if (side > 5) { const z = eave + 6 * k; bastion(site, planPoint(f, gx, -side / 2 - 0.4), f.d, side, deck - 0.5, z, !s.flat) }
  return placed.length > 0
}
const between = (q: Pt, a: Pt, b: Pt): boolean => { const d = unit(sub(b, a)), t = dot(sub(q, a), d); return t > -0.2 && t < dist(a, b) + 0.2 }
const arch = (f: Facade, x: number, z: number, w: number, h: number): V3[] => { const r = w / 2, P = (a: number, y: number): V3 => { const q = planPoint(f, x + a, 0.05); return [q[0], q[1], y] }; return [P(-r, z), P(r, z), ...Array.from({ length: 9 }, (_, i) => { const t = (Math.PI * i) / 8; return P(Math.cos(t) * r, z + h - r + Math.sin(t) * r) })] }

/** A second ring of walls, higher than the first, with towers of its own and a hall inside. Says whether there was room. */
function shell(site: Site, p: Plan, deck: number): boolean {
  const { ring, s, brush, rng } = site, k = s.scale, room = innermost(ring).r, inner = safeOffset(ring, () => -Math.min(9, room * 0.32))
  if (!inner || room < 11) return false
  const { at, r } = innermost(inner), top = deck + 8.5 * k, m = brush.base('masonry'), used: Pt[] = []
  inner.forEach((a, i) => { const b = box(inner, i + 1), f = facade(inner, i), n = Math.floor(f.len / 7); m.wall(a, b, deck, top, s.stone); for (let j = 0; j < n; j++) slit(site, f, ((j + 0.5) * f.len) / n, deck + 4 * k) })
  band(brush, inner, deck, 1, 0.4, shade(s.stone, 0.9))
  terrace(brush, battlements(brush, inner, top, s.stone, { wall: 1.1, merlon: 0.9, thickness: 0.6, pitch: 2.1, stakes: s.stockade }), top + 0.05, mix(s.stone, [150, 140, 120], 0.35))
  inner.forEach((a, i) => {
    const u = unit(sub(box(inner, i - 1), a)), v = unit(sub(box(inner, i + 1), a))
    if (cross(scale(u, -1), v) < 0.35 || used.some(q => dist(q, a) < 9)) return
    used.push(a)
    const w = 2.6, q = add(a, scale(unit(add(u, v)), w * 0.4)), high = top + rng.range(4, 6.5) * k
    if (s.flat) bastion(site, q, v, w * 1.9, deck, high, false); else turret(site, q, w, deck, high, rng.chance(0.8))
  })
  // A hall and a tall watch tower in the heart.
  const w = Math.min(13, r * 0.95), long = Math.min(24, r * 1.35), c = add(at, scale(p.dir, -w * 0.12)), house = rectangle(c, p.dir, long, w), side = Math.max(4.8, w * 0.46), eave = top + 5.6 * k
  const { roof } = hall(site, house, top, eave, { type: 'gable', slope: 1.35, maxRise: 8 }, () => 0.4)
  if (s.windows) house.forEach((_, i) => { const f = facade(house, i), n = Math.max(1, Math.round(f.len / 3.4)); for (let j = 0; j < n; j++) drawArchWindow(brush, f, ((j + 0.5) * f.len) / n, top + 1.6, 1.2, 2.9 * k, s.stone, rng, true) })
  bastion(site, add(c, add(scale(p.dir, long * 0.32), scale(p.side, w * 0.32))), p.dir, side, top, eave + roof.rise + 6 * k, !s.flat && !s.stockade && rng.chance(0.5))
  return true
}

/** The main tower of an eastern castle: white storeys, each smaller than the one below, under wide curved roofs. */
function storeys(site: Site, base: Ring, z0: number, high: number): void {
  const { s, brush } = site, n = 4
  let ring = base, z = z0
  for (let i = 0; i < n; i++) {
    const end = i === n - 1, eave = z + high * (1 - i * 0.06), narrow = innermost(ring).r, roof = tier(site, { ring, z0: i ? z - 1.6 : z, eave, body: 'plaster', wall: shade(s.stone, 1.03), spec: { type: end ? 'gable' : 'hip', slope: end ? 0.95 : 0.62, maxRise: 7 }, reach: 1.5, curve: 0.7, corners: 0.7 })
    ring.forEach((_, j) => { const f = facade(ring, j), c = Math.max(1, Math.round(f.len / 2.6)); if (s.windows) for (let t = 0; t < c; t++) panel(brush.detail('planks'), f, ((t + 0.5) * f.len) / c - 0.45, ((t + 0.5) * f.len) / c + 0.45, eave - 2.3, eave - 1.1, 0.06, [58, 50, 46]) })
    const next = end ? null : safeOffset(ring, () => -Math.min(2.1, narrow * 0.24))
    if (!next || innermost(next).r < 2) { tip(site, innermost(ring).at, eave + roof.rise); return }
    ring = next
    z = eave + Math.min(roof.rise, 2.1 * 0.62) * 0.75
  }
}

function slit(site: Site, f: Facade, x: number, z: number): void {
  panel(site.brush.detail('masonry'), f, x - 0.32, x + 0.32, z - 0.2, z + 1.9, 0.05, shade(site.s.stone, 1.08))
  panel(site.brush.detail('planks'), f, x - 0.1, x + 0.1, z, z + 1.7, 0.08, [36, 34, 34])
}

/** Corbelled fighting platform: the top is wider than the shaft. */
function crown(site: Site, ring: Ring, z: number, out: number, wall: number, pitch: number): void {
  const { brush, s } = site, wide = safeOffset(ring, () => out) ?? ring, m = brush.base('masonry'), c = shade(s.stone, 1.03)
  ring.forEach((a, i) => {
    const b = box(ring, i + 1), p = wide[i]!, q = box(wide, i + 1)
    m.polygon([[a[0], a[1], z - out * 1.6], [b[0], b[1], z - out * 1.6], [q[0], q[1], z], [p[0], p[1], z]], shade(s.stone, 0.86))
  })
  terrace(brush, battlements(brush, wide, z, c, { wall, merlon: 0.85, thickness: 0.5, pitch }), z + 0.25, shade(s.stone, 0.82))
}

export function turret(site: Site, at: Pt, r: number, z0: number, z1: number, hat: boolean): void {
  const { brush, s } = site, ring = circle(at, r, 14), m = brush.base('masonry')
  ring.forEach((a, i) => m.wall(a, box(ring, i + 1), z0, z1, s.stone))
  crown(site, ring, z1, 0.5, 0.9, 1.45)
  for (let i = 0; i < 14; i += 3) { const f = facade(ring, i); slit(site, f, f.len / 2, z1 - 4.2) }
  if (hat) cone(site, circle(at, r * 0.86, 14), z1 + 1.9, z1 + 1.9 + r * 2.5 * s.towerPitch, 0.25)
  if (hat) circle(at, r * 0.8, 14).forEach((a, i, all) => m.wall(a, box(all, i + 1), z1, z1 + 2, shade(s.stone, 0.92)))
}

function keep(site: Site, p: Plan, slot: Slot, z0: number, z1: number): void {
  const { brush, s, rng } = site, ring = p.rect(slot), m = brush.base('masonry')
  ring.forEach((a, i) => m.wall(a, box(ring, i + 1), z0, z1, s.stone))
  band(brush, ring, z0, 1.2, 0.35, shade(s.stone, 0.9))
  crown(site, ring, z1, 0.7, 1.1, 2)
  ring.forEach((a, i) => {
    const f = facade(ring, i), n = Math.max(2, Math.round(f.len / 4.4))
    // Shallow pilasters give the big walls relief.
    for (let j = 1; j < n; j++) block(m, f, (j * f.len) / n - 0.5, (j * f.len) / n + 0.5, z0, z1 - 1.8, 0.35, shade(s.stone, 1.03))
    if (s.windows) for (let j = 0; j < n; j++) {
      const x = ((j + 0.5) * f.len) / n
      drawArchWindow(brush, f, x, z0 + (z1 - z0) * 0.3, 1.1, 2.6, s.stone, rng, false)
      drawArchWindow(brush, f, x, z0 + (z1 - z0) * 0.6, 1.3, 3.2, s.stone, rng, false)
    }
    const r = 1.9, hat = add(a, [0, 0])
    const shaft = circle(hat, r, 12)
    shaft.forEach((q, j) => m.wall(q, box(shaft, j + 1), z0, z1 + 3.4, shade(s.stone, 1.02)))
    cone(site, shaft, z1 + 3.4, z1 + 3.4 + r * 3.4 * s.towerPitch, 0.35)
  })
  // Roofed lodge on the platform.
  const inner = safeOffset(ring, () => -2.6)
  if (inner) { const { roof } = hall(site, inner, z1, z1 + 2.6, { type: 'hip', slope: 1.3, maxRise: 6 }, () => 0.35); standard(site, innermost(inner).at, z1 + 2.4 + roof.rise) }
}

