import { lerp, type Pt, type Ring } from '../../core/geom.ts'
import type { Footing } from '../../core/ground.ts'
import { shade, type MaterialId, type Rgb, type V3 } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import type { Rng } from '../../core/random.ts'
import { VOID } from '../environment/palette.ts'
import { block, facade, plan, walls, type Brush, type Facade } from './brush.ts'
import { innermost } from './fittings.ts'
import { battlements } from './landmarks.ts'
import { archOutline, drawDoor, type WindowLook } from './openings.ts'
import { mainAxis, Plan } from './plan.ts'

// How people of one land build: yards inside, vaults, stairs outside, towers of the families.

/** For shacks and for the houses of an abbey, a mill or a quarry. */
export const NO_CUSTOMS = { courts: 0, vaults: 0, stairs: 0, towers: 0, undercroft: 0, galleries: 0, bays: 0 } as const
export const plainly = (o: StyleOptions): StyleOptions => ({ ...o, buildings: { ...o.buildings, ...NO_CUSTOMS } })

/** Rooms around a yard are at least this deep, metres. */
const ROOMS = 2.2
/** Outline of a yard inside the house, counter-clockwise, or null in a house too small for one. */
export function courtIn(ring: Ring): Ring | null {
  const { at, r } = innermost(ring), wide = Math.min(6, 2 * (r - ROOMS))
  if (wide < 2) return null
  const p = new Plan(ring, mainAxis(ring)), v = at[0] * p.side[0] + at[1] * p.side[1], u = at[0] * p.dir[0] + at[1] * p.dir[1], band = p.band(v, wide, false, ROOMS)
  if (!band || band[1] - band[0] < 2) return null
  const long = Math.min(band[1] - band[0], wide * 1.7), u0 = Math.max(band[0], Math.min(band[1] - long, u - long / 2))
  return p.rect({ u0, u1: u0 + long, v0: v - wide / 2, v1: v + wide / 2 })
}

/** Flat roof with an opening, the walls of the yard with their arches, and what is at the bottom. */
export function drawCourt(brush: Brush, rim: Ring, yard: Ring, floor: number, eave: number, storey: number, body: MaterialId, wall: Rgb, deck: Rgb, pointed: boolean, r: Rng): void {
  const at = (z: number) => ([x, y]: Pt): V3 => [x, y, z], hole = yard.slice().reverse()
  // One outline that runs in along a seam, around the opening and out again.
  let i0 = 0, j0 = 0, least = Infinity
  rim.forEach((p, i) => hole.forEach((q, j) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < least) { least = d; i0 = i; j0 = j } }))
  const turn = (ring: Ring, k: number): Ring => [...ring.slice(k), ...ring.slice(0, k), ring[k]!]
  brush.base('paving').polygon([...turn(rim, i0), ...turn(hole, j0)].map(at(eave + 0.04)), deck)
  walls(brush.base(body), hole, floor - 0.1, eave + 0.5, shade(wall, 0.97))
  brush.base('paving').polygon(yard.map(at(floor)), shade(deck, 1.04))
  hole.forEach((_, i) => {
    const f = facade(hole, i), n = Math.max(1, Math.round(f.len / 2.2)), w = f.len / n
    for (let z = floor; z + 2.4 < eave; z += storey) for (let k = 0; k < n; k++) brush.detail('plaster').polygon(archOutline(f, (k + 0.5) * w, z + (z > floor ? 0.5 : 0.02), w * 0.62, z > floor ? 1.7 : 2.1, 0.04, pointed), shade(VOID, 1.5))
  })
  const mid = lerp(yard[0]!, yard[2]!, 0.5), small = yard.map(p => lerp(mid, p, 0.3))
  if (r.chance(0.5)) {
    brush.detail('masonry').prism(small, floor, floor + 0.35, shade(deck, 1.1), { top: false })
    brush.detail('plaster').polygon(small.map(at(floor + 0.3)), [64, 132, 140])
  } else for (const [t, s, z] of [[0.36, 1.5, 0.9], [0.55, 1.9, 1.5], [0.66, 1.2, 0.7]] as const) brush.detail('plaster').box(lerp(yard[0]!, yard[2]!, t), [0.8, 0.6], s, s * 0.8, floor + 0.2, floor + 0.3 + z, [86, 122, 62], { top: true })
}

/** Barrel vaults side by side along the house; false where none fits. */
export function drawVaults(brush: Brush, ring: Ring, z: number, c: Rgb): boolean {
  let any = false
  const p = new Plan(ring, mainAxis(ring)), [v0, v1] = p.v, n = Math.max(1, Math.round((v1 - v0 - 0.8) / 4.2)), w = (v1 - v0 - 0.8) / n, m = brush.base('plaster'), SIDES = 8
  for (let i = 0; i < n; i++) {
    const mid = v0 + 0.4 + (i + 0.5) * w, wide = w - 0.25, band = wide > 1.8 && p.band(mid, wide, false, 0.35)
    if (!band || band[1] - band[0] < 2.5) continue
    any = true
    const arc = Array.from({ length: SIDES + 1 }, (_, k): [number, number] => [mid - (Math.cos((k / SIDES) * Math.PI) * wide) / 2, z + 0.35 + Math.sin((k / SIDES) * Math.PI) * wide * 0.42])
    const at = (u: number, [v, h]: readonly [number, number]): V3 => [...p.world(u, v), h], outline: [number, number][] = [[mid - wide / 2, z], ...arc, [mid + wide / 2, z]]
    for (let k = 0; k + 1 < outline.length; k++) m.polygon([at(band[0], outline[k + 1]!), at(band[0], outline[k]!), at(band[1], outline[k]!), at(band[1], outline[k + 1]!)], shade(c, 1.02))
    m.polygon(outline.map(q => at(band[1], q)).reverse(), c); m.polygon(outline.map(q => at(band[0], q)), c)
  }
  return any
}

export interface Flight { edge: number; x0: number; x1: number; /** The upper end is at x1. */ up: boolean; steps: number; low: number }
const TREAD = 0.27, LANDING = 1.25, DEEP = 0.95
/** Room for steps along a wall without a door, up to the floor at z. */
export function outerFlight(ring: Ring, edges: readonly { clearance: number }[], door: number, taken: readonly number[], z: number, ground: Footing): Flight | null {
  let best: Flight | null = null, most = 2.8
  edges.forEach((e, edge) => {
    const f = facade(ring, edge)
    if (edge === door || taken.includes(edge) || e.clearance <= most) return
    for (const up of [true, false]) {
      const level = (x: number) => Math.min(ground.height(...plan(f, x, 0.1)), ground.height(...plan(f, x, DEEP)))
      const steps = Math.ceil((z - level(f.len / 2)) / 0.2), long = steps * TREAD + LANDING
      if (steps < 6 || steps > 22 || long > f.len - 0.6) continue
      const x0 = up ? f.len - 0.3 - long : 0.3, x1 = x0 + long, low = Math.min(level(x0), level(x1), level((x0 + x1) / 2))
      best = { edge, x0, x1, up, steps, low }; most = e.clearance
      break
    }
  })
  return best
}

export function drawFlight(brush: Brush, f: Facade, { x0, x1, up, steps, low }: Flight, z: number, wall: Rgb, wood: Rgb, look: WindowLook, stone: Rgb): void {
  const m = brush.detail('plaster'), x = (t: number) => (up ? x0 + t : x1 - t), run = steps * TREAD
  for (let k = 0; k < steps; k++) {
    const [a, b] = [x(k * TREAD), x((k + 1) * TREAD)].sort((p, q) => p - q) as [number, number]
    block(m, f, a, b, low - 0.4, z - (steps - k) * 0.2, DEEP, shade(wall, k % 2 ? 0.98 : 0.94))
  }
  const [a, b] = [x(run), x(run + LANDING)].sort((p, q) => p - q) as [number, number]
  block(m, f, a, b, low - 0.4, z, DEEP, shade(wall, 0.98))
  drawDoor(brush, f, x(run + LANDING / 2), z, { way: 'out', steps: 0 }, z, 0.9, wood, look.frame, stone, look.head)
}

/** Slender tower of a family that wants to be seen. */
export function drawFamilyTower(brush: Brush, at: Pt, side: number, dir: Pt, z0: number, z1: number, stone: Rgb, r: Rng): void {
  const h = side / 2, n: Pt = [-dir[1], dir[0]], ring = ([[-h, -h], [h, -h], [h, h], [-h, h]] as const).map(([a, b]): Pt => [at[0] + dir[0] * a + n[0] * b, at[1] + dir[1] * a + n[1] * b])
  walls(brush.base('masonry'), ring, z0, z1, stone)
  brush.base('paving').polygon(ring.map(([x, y]): V3 => [x, y, z1 + 0.02]), shade(stone, 0.95))
  if (r.chance(0.5)) battlements(brush, ring, z1, shade(stone, 1.02), { wall: 0.4, merlon: 0.75, thickness: 0.35, pitch: 1.7 })
  else walls(brush.base('masonry'), ring, z1, z1 + 0.5, shade(stone, 1.06))
  ring.forEach((_, i) => {
    const f = facade(ring, i)
    for (let z = z0 + 4 + r.range(0, 2); z + 2.5 < z1; z += r.range(4.5, 7)) {
      brush.detail('masonry').polygon(archOutline(f, f.len / 2, z - 0.1, 1.15, 1.75, 0.04, false), shade(stone, 1.14))
      brush.detail('plaster').polygon(archOutline(f, f.len / 2, z, 0.7, 1.45, 0.06, false), VOID)
    }
  })
}
