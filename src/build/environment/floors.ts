import { bounds, dist, pointInRing, type Pt, type Ring } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'

/** A platform or an open tower that something can stand on. */
export type Floor = { z: number } & ({ ring: Ring } | { at: Pt; r: number })
/** Height of the highest floor over a point. */
export function floorAt(floors: readonly Floor[]): (x: number, y: number) => number {
  const all = floors.map(f => ({ f, b: 'ring' in f ? bounds([f.ring]) : { minX: f.at[0] - f.r, maxX: f.at[0] + f.r, minY: f.at[1] - f.r, maxY: f.at[1] + f.r } }))
  return (x, y) => all.reduce((z, { f, b }) => (f.z > z && x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY && ('ring' in f ? pointInRing([x, y], f.ring) : dist([x, y], f.at) < f.r) ? f.z : z), -Infinity)
}
/** The ground with floors of stone laid over it. */
export function onFloors(ground: Ground, floors: readonly Floor[]): Ground {
  if (!floors.length) return ground
  const over = Object.create(ground) as Ground, floor = floorAt(floors)
  over.height = (x, y) => Math.max(ground.height(x, y), floor(x, y))
  return over
}
