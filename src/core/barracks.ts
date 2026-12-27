import type { Box } from './abbey.ts'
import { Lot } from './halls.ts'
import type { Ring } from './geom.ts'

type Uv = readonly [number, number]
/** Barracks: three wings around a parade ground, and a wall with a gatehouse in front. The scene, the ground and the plan draw it from here. */
export interface Barracks {
  lot: Lot
  /** The wings in one outline; the walls to the yard are 2, 3 and 4. */
  wings: Uv[]
  deep: number
  yard: Box
  gate: Box
  walls: (readonly [Uv, Uv])[]
  pole: Uv
  /** Straw targets, racks for weapons, posts to hack at, and guns; all along the sides of the yard. */
  targets: Uv[]
  racks: Uv[]
  posts: Uv[]
  guns: Uv[]
  well: Uv
}

export function barracksOf(ring: Ring, seed: number): Barracks {
  const lot = new Lot(ring), X = lot.D - 0.6, Y = lot.W - 0.6, deep = Math.max(6.6, Math.min(9.5, 0.36 * Math.min(X, Y))), v = Y - deep, u = -X + deep, side = seed % 2 ? 1 : -1
  const gate: Box = [X - 6.5, X + 0.3, -4.4, 4.4], along = (a: number, b: number, step: number) => Array.from({ length: Math.max(0, Math.floor((b - a) / step) + 1) }, (_, i) => a + i * step)
  return {
    lot, deep, yard: [u, X, -v, v], gate, wings: [[-X, -Y], [X, -Y], [X, -v], [u, -v], [u, v], [X, v], [X, Y], [-X, Y]],
    walls: v > 5.5 ? [[[X, -v - 0.2], [X, -4.3]], [[X, 4.3], [X, v + 0.2]]] : [], pole: [u + 0.42 * (X - u), 0],
    targets: along(u + 5, u + 13, 2.7).map(x => [x, side * (v - 2.3)] as const), posts: along(u + 15, X - 9, 2.4).slice(0, 4).map(x => [x, side * (v - 2.6)] as const),
    racks: along(u + 6, X - 10, 6).slice(0, 3).map(x => [x, -side * (v - 1.9)] as const), guns: v > 9 ? [[X - 3.4, -side * (v - 2.6)], [X - 3.4, -side * (v - 5)]] : [], well: [u + 3, -side * (v - 3)],
  }
}
