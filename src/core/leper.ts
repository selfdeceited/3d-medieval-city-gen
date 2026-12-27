import type { Box } from './abbey.ts'
import { Lot } from './halls.ts'
import type { Ring } from './geom.ts'

type Uv = readonly [number, number]
/** A house for lepers: a chapel, cabins around a green with a well, garden beds and a fence. The scene, the ground and the plan draw it from here. */
export interface Leper {
  lot: Lot
  chapel: Box
  /** Which wall of a cabin has the door: 0 looks to the right, 1 to the front, 2 to the left. */
  cabins: { box: Box; front: 0 | 1 | 2 }[]
  green: Box
  well: Uv
  beds: Box[]
  graves: Uv[]
  trees: Uv[]
  /** Pieces of the fence; the gap in front is the gate. */
  walls: (readonly [Uv, Uv])[]
  gate: Uv
  /** Where passers-by leave alms, outside the gate. */
  alms: Uv
  paths: { line: Uv[]; width: number }[]
}

export function leperOf(ring: Ring, seed: number): Leper {
  const lot = new Lot(ring), X = lot.D - 0.6, Y = lot.W - 0.6, s = seed % 2 ? 1 : -1
  const box = (u0: number, u1: number, v0: number, v1: number): Box => (s > 0 ? [u0, u1, v0, v1] : [u0, u1, -v1, -v0]), at = (u: number, v: number): Uv => [u, s * v]
  // The chapel closes the green at one side, its front to the gate; cabins stand along the back and the other side.
  const long = Math.min(15, 0.95 * X), wide = Math.min(7.4, 0.5 * Y), chapel = box(X - 3 - long, X - 3, Y - 1.8 - wide, Y - 1.8), cabins: Leper['cabins'] = [], C = 4.8, L = 5.8
  for (let u = X - 5 - L; u > -X + C + 2; u -= L + 1.6) cabins.push({ box: box(u, u + L, -Y + 1.4, -Y + 1.4 + C), front: s > 0 ? 2 : 0 })
  for (let v = -Y + 1.6; v + L < Y - 1; v += L + 1.6) cabins.push({ box: box(-X + 1.4, -X + 1.4 + C, v, v + L), front: 1 })
  const u0 = -X + C + 3.4, v0 = -Y + C + 3.4, v1 = Y - wide - 4, gate = at(X, Math.max(-Y + 5, Math.min(Y - wide - 6, 0))), green = box(u0, X - 4, v0, v1)
  const beds: Box[] = [], graves: Uv[] = [], room = X - 3 - long - 1.6
  for (let u = u0 + 0.4; u + 1.5 < room && beds.length < 5; u += 2.7) beds.push(box(u, u + 1.5, Y - 1.6 - Math.min(6, wide), Y - 1.8))
  for (let u = X - 4 - long; u < X - 4 && v1 > v0 + 4; u += 2.6) graves.push(at(u, Y - wide - 3))
  const well = at((u0 + X - 4) / 2 - 1, (v0 + v1) / 2 - 1.2), g = gate[1], door = cabins.map(({ box: b, front }): Uv => (front === 1 ? [b[1] + 0.8, (b[2] + b[3]) / 2] : [(b[0] + b[1]) / 2, front === 2 ? b[3] + 0.8 : b[2] - 0.8]))
  return {
    lot, chapel, cabins, green, well, beds, graves, gate, alms: [X + 2.4, g - s * 3.4], trees: [at(X - 5.5, v0 - 0.4), at(u0 + 1, v1 - 0.6)],
    walls: [[[X, g + 1.6], [X, Y]], [[X, Y], [-X, Y]], [[-X, Y], [-X, -Y]], [[-X, -Y], [X, -Y]], [[X, -Y], [X, g - 1.6]]],
    paths: [{ line: [[X + 1, g], [X - 4, g], well], width: 2.2 }, { line: [[X - 4, g], [chapel[1] + 1, (chapel[2] + chapel[3]) / 2]], width: 1.6 }, ...door.map(q => ({ line: [q, well], width: 1.1 }))],
  }
}
