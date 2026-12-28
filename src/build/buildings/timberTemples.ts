import { add, cross, dist, dot, pointInRing, scale, sub, unit, type Pt, type Ring } from '../../core/geom.ts'
import { circle, rectangle, shade, type MaterialId, type Rgb, type V3 } from '../../core/mesh.ts'
import { disc, frustum, sweep, vault } from '../environment/frame.ts'
import { block, facade, panel, plan, strip, walls } from './brush.ts'
import { innermost } from './fittings.ts'
import { bays, belltower, entrance, frontEdge, tip, towerSpot, type Site } from './landmarks.ts'
import type { TemplePlan } from '../../core/options.ts'
import { drawArchWindow, drawWindow } from './openings.ts'
import { mainAxis, Plan, safeOffset } from './plan.ts'
import { bend, makeRoof, roofHeight, wallProfiles, type Roof, type RoofSpec } from './roof.ts'
import { drawGables, drawRoof, profileAt, TUCK } from './roofMesh.ts'
import { drawBeasts, drawRidge, logEnds } from './timber.ts'

interface Tier { ring: Ring; z0: number; eave: number; body: MaterialId; wall: Rgb; spec: RoofSpec; reach: number; curve?: number; corners?: number; roof?: Rgb; free?: (i: number) => boolean }

/** Walls with a roof on them. */
export function tier(site: Site, t: Tier): Roof {
  const { brush, s } = site, over = (i: number) => (!t.free || t.free(i) ? t.reach : 0), roof = bend(makeRoof(t.ring, t.spec), t.curve ?? 0), c = t.roof ?? s.roof
  walls(brush.base(t.body), t.ring, t.z0, t.eave, t.wall, i => (over(i) ? TUCK : 0))
  drawRoof(brush, roof, t.eave, { cover: s.cover, colour: c, thickness: 0.22, overhang: over, ridge: true, corners: t.corners ?? 0 })
  drawGables(brush, roof, t.eave, t.body, t.wall, i => over(i) > 0)
  return roof
}

const inside = (ring: Ring, p: Pt): number => ring.reduce((m, a, i) => Math.min(m, cross(unit(sub(ring[(i + 1) % ring.length]!, a)), sub(p, a))), Infinity)
export const free = (site: Site) => (i: number) => site.clear[i]! > 0.9
/** Overhang that no neighbour is in the way of. */
export const reach = (site: Site, wish: number) => site.clear.reduce((m, c) => (c > 0.9 ? Math.min(m, Math.max(0.35, c * 0.42)) : m), wish)

/** A cross with two bars on the top of a head. */
export function cross3(site: Site, at: Pt, z: number, h: number): void {
  const m = site.brush.detail('metal'), c = site.s.metal, w = h * 0.07
  m.box(at, [1, 0], w, w, z - 0.3, z + h, c)
  m.box(at, [1, 0], h * 0.5, w, z + h * 0.62, z + h * 0.7, c, { top: true, bottom: true }); m.box(at, [1, 0], h * 0.26, w, z + h * 0.8, z + h * 0.86, c, { top: true, bottom: true })
}

/** Drum with an onion dome covered with wooden scales. */
function onion(site: Site, at: Pt, r: number, z: number, drum: number, turn = 0): number {
  const { brush, s } = site, n = 10
  frustum(brush.base('masonry'), at, r * 0.72, z, r * 0.72, z + drum, 8, s.stone, turn)
  disc(brush.base(s.cover), at, r * 0.98, z + drum, 8, shade(s.roof, 1.05), turn); frustum(brush.base(s.cover), at, r * 0.72, z + drum - 0.25, r * 0.98, z + drum, 8, shade(s.roof, 0.8), turn)
  const top = vault(brush.base(s.cover), at, r * 0.88, z + drum, 'onion', shade(s.roof, 1.12), n, turn)
  cross3(site, at, top - 0.1, r * 1.3)
  return top
}

/** Wooden church under a tall tent: an octagon grows out of the low log rooms that fill the plot. */
export function tentedTemple(site: Site, grand: boolean, plan: TemplePlan): void {
  const { ring, clear, floor, s, brush } = site, k = s.scale, axis = mainAxis(ring), door = frontEdge(site, axis)
  const eave = floor + (grand ? 6.4 : 4.6) * k, body = tier(site, { ring, z0: floor, eave, body: 'masonry', wall: s.stone, spec: { type: 'hip', slope: 0.85, maxRise: grand ? 7 : 5 }, reach: reach(site, 0.7), free: free(site) })
  logEnds(brush, ring, i => clear[i]! > 0.9, floor, eave - 0.3, s.stone)
  const x = entrance(site, door, grand ? 2.8 : 1.9, grand ? 4.2 : 3.1, false)
  ring.forEach((_, i) => {
    const f = facade(ring, i)
    if (clear[i]! > 1.6 && f.len > 3) bays(site, f, floor, eave, 4, { depth: 0, base: site.low, pointed: false, fill: 0.24, skip: i === door ? t => Math.abs(t - x) < (grand ? 2.8 : 2.1) : undefined })
  })
  const { at, r: room } = innermost(ring), r = Math.max(1.7, Math.min(grand ? 7.2 : 4.3, room * 0.7)), turn = Math.atan2(axis[1], axis[0]) + Math.PI / 8, low = eave + (roofHeight(body, at)?.z ?? 0)
  const m = brush.base('masonry'), high = low + (grand ? 6 : 4) * k, tent = r * (grand ? 3 : 3.3), roof = brush.base(s.cover), n: Pt = [-axis[1], axis[0]]
  /** A drum of logs under a head of its own, standing out of the roof. */
  const head = (q: Pt, size: number, rise: number): boolean => {
    const here = roofHeight(body, q)
    if (!here || inside(ring, q) < size) return false
    const base = eave + here.z
    frustum(m, q, size, base - size * 1.6, size, base + rise, 8, s.stone, turn)
    disc(roof, q, size * 1.35, base + rise - 0.05, 8, shade(s.roof, 0.5), turn, 0, true); sweep(roof, q, size * 1.35, base + rise - 0.05, base + rise - 0.05 + size * 1.1, 8, s.roof, 0, turn)
    onion(site, q, size * 0.86, base + rise + size * 0.45, size * 0.8, turn)
    return true
  }
  if (plan === 'crossing') {
    // Many heads instead of a tent: a great one in the middle and smaller ones around it.
    const big = r * 0.62
    head(at, big, (grand ? 7 : 4.5) * k)
    for (const [i, j, size, rise] of [[1, 1, 0.56, 4], [1, -1, 0.56, 4], [-1, 1, 0.56, 4], [-1, -1, 0.56, 4], ...(grand ? [[2.1, 0, 0.42, 2.4], [-2.1, 0, 0.42, 2.4], [0, 2.1, 0.42, 2.4], [0, -2.1, 0.42, 2.4]] as const : [])] as const) head(add(at, add(scale(axis, i * big * 1.75), scale(n, j * big * 1.75))), big * size, rise * k * (grand ? 1 : 0.7))
    return
  }
  frustum(m, at, r, eave - 0.5, r, high, 8, s.stone, turn)
  // The top courses spread out to carry the skirt of the tent.
  frustum(m, at, r, high, r * 1.18, high + r * 0.24, 8, shade(s.stone, 1.06), turn)
  const z = high + r * 0.24
  disc(roof, at, r * 1.36, z - 0.05, 8, shade(s.roof, 0.5), turn, 0, true)
  frustum(roof, at, r * 1.36, z - 0.05, r * 1.02, z + r * 0.32, 8, s.roof, turn)
  frustum(roof, at, r * 1.02, z + r * 0.32, r * 0.2, z + tent, 8, s.roof, turn)
  onion(site, at, Math.max(0.7, r * 0.34), z + tent - 0.2, r * 0.5, turn)
  const oct = circle(at, r, 8, turn)
  if (s.windows) for (let i = 0; i < 8; i += 2) { const f = facade(oct, i); drawArchWindow(brush, f, f.len / 2, Math.max(low, high - 3 * k), Math.min(0.9, f.len * 0.4), 1.9, s.stone, site.rng, false) }
  if (plan === 'twin') {
    // Two lesser tents beside the great one, along the church.
    for (const e of [1, -1]) {
      const small = r * 0.6, far = r + small * 1.45, q = add(at, scale(axis, e * far)), here = roofHeight(body, q)
      if (!here || inside(ring, q) < small * 0.9) continue
      const base = eave + here.z, up = base + (grand ? 3.4 : 2.2) * k
      frustum(m, q, small, base - small * 1.5, small, up, 8, s.stone, turn); disc(roof, q, small * 1.36, up - 0.05, 8, shade(s.roof, 0.5), turn, 0, true)
      frustum(roof, q, small * 1.36, up - 0.05, small * 1.02, up + small * 0.32, 8, s.roof, turn); frustum(roof, q, small * 1.02, up + small * 0.32, small * 0.2, up + small * 3.1, 8, s.roof, turn)
      onion(site, q, Math.max(0.55, small * 0.34), up + small * 3.1 - 0.2, small * 0.5, turn)
    }
    return
  }
  // Smaller heads around the tent of a cathedral.
  if (grand) for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    const q = add(at, add(scale(axis, i * r * 1.15), scale(n, j * r * 1.15))), small = r * 0.42, here = roofHeight(body, q)
    if (!here || inside(ring, q) < small) continue
    const base = eave + here.z
    frustum(m, q, small, base - small * 1.6, small, base + 2.6 * k, 8, s.stone, turn)
    disc(roof, q, small * 1.35, base + 2.55 * k, 8, shade(s.roof, 0.5), turn, 0, true); sweep(roof, q, small * 1.35, base + 2.55 * k, base + 2.55 * k + small * 1.6, 8, s.roof, 0, turn)
    onion(site, q, small * 0.62, base + 2.4 * k + small, small * 0.7, turn)
  }
  if (plan === 'hall') return
  const p = new Plan(ring, axis), side = grand ? 4.6 : 3.2, end = dot(facade(ring, door).n, p.dir) >= 0 ? 1 : -1
  for (const e of [end, -end] as (1 | -1)[]) {
    const q = towerSpot(site, p, side, e)
    if (!q || Math.hypot(q[0] - at[0], q[1] - at[1]) < r * (grand ? 1.8 : 1.36) + side * 0.8) continue
    belltower(site, q, axis, side, eave - 0.5, low + (grand ? 8 : 5) * k, 'pyramid', side * 3.2, false)
    return
  }
}

/** Stave church: steep roofs stand one above the other, each on a smaller body of upright boards. */
export function staveTemple(site: Site, grand: boolean, plan: TemplePlan): void {
  const { clear, floor, s, brush } = site, k = s.scale, axis = mainAxis(site.ring), door = frontEdge(site, axis), wood = shade(s.stone, 1), { at, r: room } = innermost(site.ring)
  let ring = site.ring, z0 = floor, eave = floor + (grand ? 4.6 : 3.4) * k, last: Roof | null = null
  const levels = grand ? 3 : 2, inset = Math.min(grand ? 4.5 : 3.2, room * (grand ? 0.3 : 0.38))
  for (let i = 0; i < levels; i++) {
    const end = i === levels - 1, narrow = innermost(ring).r
    last = tier(site, { ring, z0, eave, body: 'planks', wall: shade(wood, 1 - i * 0.05), spec: end ? { type: 'gable', slope: 1.5, maxRise: Math.min(10, narrow * 1.7) } : { type: 'hip', slope: 1.05, maxRise: 12 }, reach: i ? 0.55 : reach(site, 0.6), free: i ? undefined : free(site), curve: 0.25 })
    if (i) { ring.forEach((_, j) => { const f = facade(ring, j), n = Math.floor(f.len / 2.2); if (s.windows) for (let w = 0; w < n; w++) drawArchWindow(brush, f, ((w + 0.5) * f.len) / n, eave - 1.7, 0.6, 1.1, shade(wood, 1.3), site.rng, false) }) }
    if (end) {
      drawBeasts(brush, last, eave, 0.55, grand ? 1.7 : 1.35, shade(s.roof, 1.5))
      wallProfiles(last).forEach((p, j) => { const f = facade(ring, j), z = profileAt(p, f.len / 2); if (z > 3) for (const d of [-0.28, 0, 0.28]) strip(brush.detail('planks'), f, f.len * (0.5 + d), eave, f.len * (0.5 + d), eave + profileAt(p, f.len * (0.5 + d)) - 0.3, 0.2, 0.05, shade(wood, 1.35)) })
      break
    }
    const next = safeOffset(ring, () => -inset)
    if (!next || innermost(next).r < 1.6) { drawBeasts(brush, last, eave, 0.55, 1.2, shade(s.roof, 1.5)); break }
    // The next walls start under the roof and rise clear of it.
    ring = next
    z0 = eave - 0.3
    eave += Math.min(12, inset * 1.05) + (grand ? 3.4 : 2.7) * k
  }
  const x = entrance(site, door, grand ? 2.4 : 1.8, grand ? 3.8 : 2.9, false), f = facade(site.ring, door)
  site.ring.forEach((_, i) => {
    const g = facade(site.ring, i), n = Math.floor(g.len / 2.4)
    if (clear[i]! < 1) return
    for (let j = 0; j <= n; j++) { const t = (g.len * j) / Math.max(1, n); if (i !== door || Math.abs(t - x) > 1.9) strip(brush.detail('planks'), g, Math.max(0.12, Math.min(g.len - 0.12, t)), floor, Math.max(0.12, Math.min(g.len - 0.12, t)), floor + (grand ? 4.2 : 3) * k, 0.22, 0.05, shade(wood, 1.3)) }
  })
  // Porch with a gable of its own.
  if (clear[door]! > 4 && f.len > 5) {
    const m = brush.base('planks'), r = brush.base(s.cover), w = grand ? 2.3 : 1.7, h = floor + (grand ? 4.3 : 3.3), at2 = (a: number, o: number, z: number): V3 => [f.a[0] + f.d[0] * (x + a) + f.n[0] * o, f.a[1] + f.d[1] * (x + a) + f.n[1] * o, z], deep = 1.8, peak = h + w * 1.35
    for (const a of [-w, w]) m.beam(at2(a, deep - 0.15, site.low), at2(a, deep - 0.15, h), 0.22, 0.22, shade(wood, 1.2))
    r.polygon([at2(-w - 0.35, 0, h - 0.4), at2(-w - 0.35, deep + 0.3, h - 0.4), at2(0, deep + 0.3, peak), at2(0, 0, peak)], s.roof); r.polygon([at2(w + 0.35, deep + 0.3, h - 0.4), at2(w + 0.35, 0, h - 0.4), at2(0, 0, peak), at2(0, deep + 0.3, peak)], s.roof)
    r.polygon([at2(0, 0, peak - 0.12), at2(0, deep + 0.3, peak - 0.12), at2(-w - 0.35, deep + 0.3, h - 0.52), at2(-w - 0.35, 0, h - 0.52)], shade(s.roof, 0.5)); r.polygon([at2(0, deep + 0.3, peak - 0.12), at2(0, 0, peak - 0.12), at2(w + 0.35, 0, h - 0.52), at2(w + 0.35, deep + 0.3, h - 0.52)], shade(s.roof, 0.5))
    m.polygon([at2(-w, deep, h - 0.1), at2(w, deep, h - 0.1), at2(0, deep, peak - 0.25)], shade(wood, 1.25)); m.polygon([at2(w, deep - 0.05, h - 0.1), at2(-w, deep - 0.05, h - 0.1), at2(0, deep - 0.05, peak - 0.25)], wood)
  }
  // Turret with a spire over the middle.
  const here = last && roofHeight(last, at)
  if (!here) return
  const turn = Math.atan2(axis[1], axis[0]) + Math.PI / 4, reachOf = (e: number) => { let t = 0; while (t < 30 && inside(ring, add(at, scale(axis, e * (t + 0.5)))) > 1.4) t += 0.5; return t }, ends = [1, -1].map(e => add(at, scale(axis, e * reachOf(e)))), face = dot(f.n, axis) >= 0 ? 0 : 1
  const turretAt = (q: Pt, side: number, rise: number): void => {
    const h = roofHeight(last!, q); if (!h) return
    const z = eave + h.z, box = rectangle(q, axis, side, side), up = z + rise * k
    walls(brush.base('planks'), box, z - side * 1.6, up, shade(wood, 1.1))
    disc(brush.base(s.cover), q, side * 0.95, up - 0.02, 4, shade(s.roof, 0.5), turn, 0, true)
    sweep(brush.base(s.cover), q, side * 0.95, up - 0.02, up + side * 2.9, 4, s.roof, 0.35, turn)
    for (let i = 0; i < 4; i++) { const g = facade(box, i); panel(brush.detail('planks'), g, side * 0.28, side * 0.72, up - 1.5, up - 0.4, 0.04, [44, 38, 34]) }
    cross3(site, q, up + side * 2.8, 1.6)
  }
  const side = grand ? 3 : 2.1, rise = grand ? 3 : 2
  if (plan === 'west') turretAt(ends[face]!, side * 1.25, rise * 1.9)
  else if (plan === 'twin' && dist(ends[0]!, ends[1]!) > side * 2.4) for (const q of ends) turretAt(q, side * 0.85, rise)
  else if (plan === 'hall') turretAt(at, side * 0.6, rise * 0.4)
  else turretAt(at, side, rise)
}

/** Red double door under a beam, with studs and stone steps. */
function gateway(site: Site, i: number, width: number, height: number, red: Rgb): number {
  const f = facade(site.ring, i), x = f.len / 2, w = Math.min(width, f.len * 0.4) / 2, z = site.floor, m = site.brush.detail('planks'), stone = site.brush.detail('masonry'), p = plan(f, x, 2), low = Math.min(z, site.ground.height(p[0], p[1])), dark = shade(red, 0.62)
  panel(m, f, x - w - 0.3, x + w + 0.3, z, z + height + 0.3, 0.06, dark)
  for (const s of [-1, 1]) {
    panel(m, f, s < 0 ? x - w : x + 0.04, s < 0 ? x - 0.04 : x + w, z, z + height, 0.1, red)
    for (let k = 0; k < 4; k++) for (let j = 0; j < 2; j++) { const a = x + s * w * (0.3 + j * 0.4), h = z + height * (0.2 + k * 0.2); panel(site.brush.detail('metal'), f, a - 0.07, a + 0.07, h, h + 0.14, 0.13, site.s.metal) }
  }
  block(m, f, x - w - 0.7, x + w + 0.7, z + height + 0.3, z + height + 0.62, 0.5, dark, true)
  const steps = Math.min(8, Math.ceil((z - low) / 0.22))
  for (let k = 0; k < steps; k++) block(stone, f, x - w - 0.9 - k * 0.25, x + w + 0.9 + k * 0.25, low - 0.4, z - k * 0.22, 0.9 + k * 0.4, [176, 172, 162])
  return x
}

/** Hall under a wide curved roof with a tower of many roofs in its middle. */
export function pagodaTemple(site: Site, grand: boolean, plan: TemplePlan): void {
  const { ring, clear, floor, s, brush } = site, k = s.scale, axis = mainAxis(ring), door = frontEdge(site, axis), red: Rgb = [158, 52, 40], white = s.stone, eave = floor + (grand ? 6 : 4.4) * k, far = reach(site, grand ? 1.6 : 1.3)
  const hall = tier(site, { ring, z0: floor, eave, body: 'plaster', wall: white, spec: { type: 'hip', slope: 0.72, maxRise: grand ? 8 : 6 }, reach: far, free: free(site), curve: 0.75, corners: far * 0.55 })
  drawRidge(brush, hall, eave, shade(s.roof, 0.8))
  const x = gateway(site, door, grand ? 3.2 : 2.3, grand ? 3.9 : 3, red)
  /** Red posts and rails with latticed windows between them. */
  const dress = (r: Ring, z0: number, z1: number, step: number, at: (i: number) => boolean, skip?: (i: number, t: number) => boolean) => r.forEach((_, i) => {
    const f = facade(r, i), n = Math.max(1, Math.round(f.len / step)), w = f.len / n, m = brush.detail('timber')
    if (!at(i) || f.len < 1.2) return
    for (let j = 0; j <= n; j++) { const t = Math.max(0.15, Math.min(f.len - 0.15, j * w)); if (!skip?.(i, t)) block(m, f, t - 0.15, t + 0.15, z0, z1 - 0.15, 0.16, red) }
    strip(m, f, 0, z1 - 0.55, f.len, z1 - 0.55, 0.36, 0.08, red)
    if (s.windows && w > 1.3) for (let j = 0; j < n; j++) if (!skip?.(i, (j + 0.5) * w)) drawWindow(brush, f, (j + 0.5) * w, z0 + (z1 - z0) * 0.28, { frame: [120, 58, 42], shutters: null, width: Math.min(1.7, w * 0.5), height: (z1 - z0) * 0.4 }, site.rng.chance(0.3))
  })
  dress(ring, floor, eave, 3.2, i => clear[i]! > 1.2, (i, t) => i === door && Math.abs(t - x) < (grand ? 2.6 : 1.9))
  const { at, r: room } = innermost(ring), base = eave + (roofHeight(hall, at)?.z ?? 0)
  if (room < 2.2 || !pointInRing(at, ring)) return
  if (plan === 'hall' || plan === 'west') {
    // A second storey of the hall under a great roof of its own, and perhaps a slim tower at the end.
    const upper = safeOffset(ring, () => -Math.min(grand ? 5 : 3, room * 0.36))
    if (upper) {
      const { at: c } = innermost(upper), z0 = eave + Math.min(hall.rise, Math.min(grand ? 5 : 3, room * 0.36) * 0.72) * 0.9, top = z0 + (grand ? 4.6 : 3.2) * k, roof = tier(site, { ring: upper, z0: eave - 0.3, eave: top, body: 'plaster', wall: white, spec: { type: 'hip', slope: 0.95, maxRise: grand ? 10 : 7 }, reach: grand ? 2 : 1.5, curve: 0.8, corners: 1 })
      drawRidge(brush, roof, top, shade(s.roof, 0.8)); dress(upper, z0 + 0.3, top, 2.8, () => true)
      if (plan === 'west') { const p = new Plan(ring, axis), side = grand ? 5 : 3.6, q = towerSpot(site, p, side, dot(facade(ring, door).n, p.dir) >= 0 ? -1 : 1); if (q) pagoda(q, side, grand ? 5 : 4, (roofHeight(hall, q)?.z ?? 0) + eave) } else tip(site, c, top + roof.rise)
      return
    }
  }
  if (plan === 'twin') {
    const reachOf = (e: number) => { let t = 0; while (t < 40 && inside(ring, add(at, scale(axis, e * (t + 0.5)))) > (grand ? 3.4 : 2.4)) t += 0.5; return t }, two = [1, -1].map(e => add(at, scale(axis, e * reachOf(e)))), side = grand ? 5.2 : 3.6
    if (dist(two[0]!, two[1]!) > side * 2) { for (const q of two) pagoda(q, side, grand ? 4 : 3, eave + (roofHeight(hall, q)?.z ?? 0)); return }
  }
  pagoda(at, Math.min(grand ? 9.5 : 5.6, room * 1.15), grand ? 5 : 3, base)

  /** A tower of many roofs. */
  function pagoda(at: Pt, w: number, tiers: number, base: number): void {
  const high = (grand ? 4 : 3.2) * k
  let z = base - 0.6
  for (let i = 0; i < tiers; i++, w *= 0.86) {
    const box = rectangle(at, axis, w, w), top = z + high * (1 - i * 0.05), end = i === tiers - 1, over = Math.max(0.9, w * 0.24)
    // Every body starts inside the roof below.
    const roof = tier(site, { ring: box, z0: i ? z - w * 0.5 : eave - 0.5, eave: top, body: 'plaster', wall: white, spec: { type: 'pyramid', slope: end ? 0.95 : 0.7, maxRise: 9 }, reach: over, curve: 0.8, corners: over * 0.55 })
    dress(box, z + 0.3, top, w / 3, () => true)
    if (end) {
      const tip = top + roof.rise, m = brush.detail('metal'), mast = grand ? 5.5 : 3.6
      frustum(m, at, 0.12, tip - 0.4, 0.05, tip + mast, 6, s.metal)
      for (let j = 0; j < 5; j++) { const q = tip + mast * (0.25 + j * 0.12), u = 0.46 - j * 0.06; frustum(m, at, u, q, u, q + 0.12, 8, s.metal); disc(m, at, u, q + 0.12, 8, s.metal); disc(m, at, u, q, 8, s.metal, 0, 0, true) }
      return
    }
    // The gallery starts where the roof has narrowed to the next body.
    z = top + roof.rise * 0.32
  }
  }
}
