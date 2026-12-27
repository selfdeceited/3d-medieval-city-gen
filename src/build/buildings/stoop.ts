import type { City } from '../../core/city.ts'
import { SegmentIndex, segmentDistance, type Pt } from '../../core/geom.ts'
import type { Facade } from './brush.ts'

/** How people get from the street to a door whose floor lies above it. */
export type Stoop =
  /** Straight into the street. */
  | { way: 'out'; steps: number }
  /** Along the wall, from a landing in front of the door. */
  | { way: 'along'; side: 1 | -1; deep: number; steps: { x0: number; x1: number; top: number }[] }
  /** The door itself is lower, and the stairs are inside. */
  | { way: 'low'; floor: number }

const RISE = 0.2, TREAD = 0.28, MOST = 13
/** How far a flight of so many steps reaches. */
export const reachOf = (steps: number): number => (steps ? 0.55 + (steps - 1) * 0.32 : 0)
/** Two steps fit into any street. */
const LEAST = reachOf(2)

/** `level` gives the ground at a place along the wall and off it, `room` how much of the street the steps may take, `shop` the part of the wall with a shop window. */
export function stoopOf(f: Pick<Facade, 'len'>, door: { x: number; width: number; slot?: readonly [number, number] | null }, floor: number, level: (x: number, off: number) => number, room: number): Stoop {
  const straight = Math.max(0, Math.ceil((floor - Math.min(floor, level(door.x, 1))) / RISE - 1e-6)), deep = Math.min(1.1, Math.max(LEAST, room)), half = door.width / 2 + 0.3
  if (reachOf(straight) <= Math.max(LEAST, room) && straight <= 12) return { way: 'out', steps: straight }
  const flights = ([1, -1] as const).flatMap(side => {
    const from = door.x + side * half, to = side > 0 ? f.len : 0, steps: { x0: number; x1: number; top: number }[] = []
    for (let k = 1; k <= MOST; k++) {
      const a = from + side * TREAD * (k - 1), b = a + side * TREAD, top = floor - k * RISE
      if ((to - b) * side < 0) return []
      // The last one is a step above the street.
      const low = Math.min(level(b, deep / 2), level(b, deep))
      if (top <= low + 0.02) return [{ side, steps }]
      steps.push({ x0: Math.min(a, b), x1: Math.max(a, b), top })
      if (top - low <= RISE + 0.02) return [{ side, steps }]
    }
    return []
  })
  const shop = door.slot, over = (o: (typeof flights)[number]) => (shop && o.steps.some(s => s.x1 > shop[0] && s.x0 < shop[1]) ? 1 : 0)
  const best = flights.sort((a, b) => over(a) - over(b) || a.steps.length - b.steps.length)[0]
  if (best) return { way: 'along', deep, ...best }
  const under = [-1, 0, 1].map(s => level(door.x + (s * door.width) / 2, 0.3))
  return { way: 'low', floor: Math.min(floor, Math.max(...under) + 0.12) }
}

const cache = new WeakMap<City, (at: Pt, clearance: number) => number>()
/** Tells how far something in front of a wall may reach into the street, so that people still pass. */
export function roomBefore(city: City): (at: Pt, clearance: number) => number {
  const known = cache.get(city)
  if (known) return known
  const ways = [...city.roads, ...(city.given?.lanes ?? []), ...(city.own ?? [])], index = new SegmentIndex(24), widest = Math.max(0, ...ways.map(w => w.width))
  ways.forEach((w, k) => { for (let i = 1; i < w.pts.length; i++) index.add(w.pts[i - 1]!, w.pts[i]!, k) })
  const room = (at: Pt, clearance: number): number => {
    let r = clearance < 12 ? clearance * 0.35 : Infinity
    for (const id of index.near(at, widest / 2 + 4)) {
      const s = index.segments[id]!, w = ways[s.owner]!.width, d = segmentDistance(at, s.a, s.b)
      // From the wall to the far side of the street, without what a passer-by needs.
      if (d - w / 2 < 4) r = Math.min(r, d + w / 2 - Math.max(1.9, 0.62 * w))
    }
    return Math.max(LEAST, r)
  }
  cache.set(city, room)
  return room
}
