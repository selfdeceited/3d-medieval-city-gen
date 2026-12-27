import type { City } from '../../core/city.ts'
import { bounds, pointInRing, type Pt } from '../../core/geom.ts'
import { Rng } from '../../core/random.ts'
import type { Obstacles } from './obstacles.ts'

export interface Yard { at: Pt; radius: number }

/** Open spots between the houses inside the walls: the paint makes them green and trees may grow there. */
function findYards(city: City, obstacles: Obstacles): Yard[] {
  const out: Yard[] = [], rings = city.walls.map(w => w.ring), STEP = 9
  if (!rings.length) return out
  const b = bounds(rings), r = new Rng(17, city.buildings.length)
  for (let x = b.minX; x < b.maxX; x += STEP) for (let y = b.minY; y < b.maxY; y += STEP) {
    const at: Pt = [x + r.range(0, STEP), y + r.range(0, STEP)], d = obstacles.houseEdges.distance(at, 14)
    if (d < 4.6 || d === Infinity || !rings.some(w => pointInRing(at, w)) || obstacles.houses.find(at) || !obstacles.free(at, 3)) continue
    if (city.citadel && pointInRing(at, city.citadel)) continue
    // Drawn greens grow by rules of their own.
    if (city.given?.greens && city.greens.some(g => pointInRing(at, g))) continue
    out.push({ at, radius: Math.min(d, 10) })
  }
  return out
}

const cache = new WeakMap<City, Yard[]>()
export function yardsOf(city: City, obstacles: Obstacles): Yard[] {
  let y = cache.get(city)
  if (!y) cache.set(city, (y = findYards(city, obstacles)))
  return y
}
