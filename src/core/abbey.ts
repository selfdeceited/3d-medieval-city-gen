import type { Ring } from './geom.ts'
import { Lot } from './halls.ts'

/** From the back to the front and from side to side, in metres from the middle of the lot. */
export type Box = readonly [u0: number, u1: number, v0: number, v1: number]
type Uv = readonly [number, number]
/** Everything inside the wall of a monastery. The scene, the ground and the plan draw it from here. */
export interface Abbey {
  lot: Lot
  /** 1 when the church stands at the greater `v`, -1 when it is the other way round. */
  side: 1 | -1
  church: Box
  /** The yard with the covered walk, and the grass in its middle. */
  cloister: Box
  garth: Box
  /** Behind, away from the church and in front: dormitory, refectory, cellars. */
  ranges: Box[]
  /** Where the gatehouse stands. */
  gate: Box
  barn: Box
  infirmary: Box | null
  beds: Box[]
  well: Uv
  graves: Uv[]
  trees: Uv[]
  /** Trodden ground: lines with a width. */
  paths: { line: Uv[]; width: number }[]
  /** Pieces of the wall around it all; the church and the gatehouse stand in its line. */
  walls: (readonly [Uv, Uv])[]
}

/** Width of the covered walk, and how far the wall stands inside the edge of the lot. */
export const WALK = 3.1, RIM = 0.6
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

export function abbeyOf(ring: Ring, seed: number): Abbey {
  const lot = new Lot(ring), { D, W } = lot, side = seed % 2 ? 1 : -1 as const
  // Counted with the church on the left, then turned over when it stands on the right.
  const box = (u0: number, u1: number, v0: number, v1: number): Box => (side > 0 ? [u0, u1, v0, v1] : [u0, u1, -v1, -v0]), at = (u: number, v: number): Uv => [u, side * v]
  const X = D - RIM, Y = W - RIM, wide = clamp(0.4 * W, 9.5, 17), long = clamp(1.24 * D, 26, 64), c1 = Y - 2, c0 = c1 - wide, back = X - long
  const deep = clamp(0.16 * W + 2.4, 6.5, 9), q = clamp(Math.min(0.8 * W, 0.62 * long, D + X - 33 - 2 * deep), 14, 30), u0 = Math.min(back + 2.5, X - 12 - deep - q), u1 = u0 + q, v0 = c0 - q
  const low = v0 - deep, court = (low + c0) / 2 - 1, gv = clamp(court, -Y + 9, c0 - 7), yard = -Y + 1.5
  const gate = box(X - 6, X + 0.4, gv - 4.2, gv + 4.2)
  const shed = Math.max(u0 + 2, X - 27), barn = box(shed, X - 5, yard, Math.min(yard + 8.5, low - 5)), room = low - 5 - yard
  const garden = u0 - deep - 2.5, rear = -X + 2, half = low + 2
  // Beds behind the kitchen, fruit trees behind the dormitory, graves behind the church.
  const beds: Box[] = [], trees: Uv[] = [], graves: Uv[] = []
  const bedU = Math.max(1, Math.floor((garden - rear - 1) / 6.2)), bedV = Math.max(1, Math.floor((half - yard - 1) / 3.4))
  for (let i = 0; i < Math.min(3, bedU); i++) for (let j = 0; j < Math.min(7, bedV); j++) beds.push(box(rear + 1 + i * 6.2, rear + 6 + i * 6.2, yard + 1 + j * 3.4, yard + 3.1 + j * 3.4))
  for (let u = rear + 3, i = 0; u < garden - 2; u += 6, i++) for (let v = yard + 1 + Math.min(7, bedV) * 3.4 + 4; v < c0 - 2; v += 6) trees.push(at(u + (i % 2 ? 0.6 : -0.4), v + (i % 2 ? 1.6 : 0)))
  for (let u = back - 5; u > rear; u -= 3.4) for (let v = c0 + 2; v < c1; v += 2.1) graves.push(at(u, v))
  // A few trees in the front yard, where nothing drives.
  if (c0 - gv > 15) trees.push(at(X - 5, (gv + c0) / 2 + 1.5))
  const sick = Math.max(garden, rear + 6.4) + 1, ward = Math.min(sick + 14, shed - 4), infirmary = room > 7 && ward - sick > 9 ? box(sick, ward, yard, yard + 7) : null
  // A wide side yard has an orchard of its own.
  if (room > 15) for (let u = ward + 4; u < X - 9; u += 6.5) for (let v = yard + 12; v < low - 6.5; v += 6) if (v < gv - 6 || u < u1 + deep - 1) trees.push(at(u, v))
  const kitchen = at(garden + 1.2, low - 2.2), paths: Abbey['paths'] = [
    { line: [at(X + 1, gv), at(X - 7, gv), at(u1 + deep + 3, gv), at(u1 + deep + 3, low - 2.4), kitchen, at(garden + 1.2, c0 - 1), at(back - 2.5, c0 + 1), at(back - 2.5, c1)], width: 3 },
    { line: [at(u1 + deep + 3, gv), at(u1 + deep + 3, c0 - 1.5)], width: 3 },
  ]
  const s = (a: Uv, b: Uv) => [at(...a), at(...b)] as const
  return {
    lot, side, church: box(back, X, c0, c1), cloister: box(u0, u1, v0, c0), garth: box(u0 + WALK, u1 - WALK, v0 + WALK, c0 - WALK),
    ranges: [box(u0 - deep, u0, low, c0 - 0.4), box(u0, u1, low, v0), box(u1, u1 + deep, low, c0 - 0.4)], gate, barn, infirmary, beds, trees, graves, paths, well: at((u0 + u1) / 2, (v0 + c0) / 2),
    walls: [s([X, -Y], [X, gv - 4.1]), s([X, gv + 4.1], [X, c0 - 0.2]), s([X, c1 + 0.2], [X, Y]), s([X, Y], [-X, Y]), s([-X, Y], [-X, -Y]), s([-X, -Y], [X, -Y])],
  }
}
