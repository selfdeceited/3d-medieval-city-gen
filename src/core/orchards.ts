import type { City } from './city.ts'
import { centroid, dist, lineDistance, pointInRing, rowsOf, signedArea, type Pt, type Ring } from './geom.ts'
import { Rng } from './random.ts'

/** Most fruit trees and most lengths of vine rows in a city; larger lands have them wider apart. */
const MOST = { trees: 3000, vines: 4000 } as const
/** Metres between plants along a row and between rows. */
const APART = { trees: [5.8, 6.4], vines: [3.5, 2.9] } as const

export interface Orchard {
  ring: Ring
  /** Low rows on stakes instead of trees. */
  vines: boolean
  /** 0..1, tells which kind of fruit grows here. */
  sort: number
}
/** Where a plant stands and which way its row runs. */
export interface Row { at: Pt; turn: number }

/** Which fields are planted: the share of them, those near the town first. More never moves the ones there already. */
export function plantedFields(city: City, share: number, seed: number): ReadonlySet<number> {
  // On a drawn map a field is a field.
  if (share <= 0 || !city.fields.length || city.given?.drawn) return new Set()
  const far = city.fields.map(f => dist(centroid(f), city.centre)), most = Math.max(...far), least = Math.min(...far)
  const by = far.map((d, i) => ({ i, at: new Rng(seed, 87, i).next() * 0.65 + ((d - least) / Math.max(1, most - least)) * 0.35 })).sort((a, b) => a.at - b.at)
  return new Set(by.slice(0, Math.round(share * by.length)).map(o => o.i))
}

/** All orchards and vineyards: the planted fields and the greens drawn as orchards. */
export function orchardsOf(city: City, share: number, seed: number): Orchard[] {
  const planted = plantedFields(city, share, seed), sort = (r: Rng) => ({ vines: r.next() < 0.26, sort: r.next() })
  return [
    ...city.greens.flatMap((ring, i): Orchard[] => (city.given?.greens?.[i]?.kind === 'orchard' ? [{ ring, vines: false, sort: new Rng(seed, 88, i).next() }] : [])),
    ...city.fields.flatMap((ring, i): Orchard[] => (planted.has(i) ? [{ ring, ...sort(new Rng(seed, 89, i)) }] : [])),
  ]
}

/** How many times wider than usual the plants must stand, so that there are not too many: for trees and for vines. */
export function widths(all: readonly Orchard[]): { trees: number; vines: number } {
  const of = (vines: boolean, most: number, [a, b]: readonly [number, number]) => Math.max(1, Math.sqrt(all.reduce((s, o) => s + (o.vines === vines ? Math.abs(signedArea(o.ring)) : 0), 0) / (most * a * b)))
  return { trees: of(false, MOST.trees, APART.trees), vines: of(true, MOST.vines, APART.vines) }
}

/** Even rows along the longest side of a piece of land. Vines keep close along a row, however far the rows are apart. */
export function rowsIn({ ring, vines }: Pick<Orchard, 'ring' | 'vines'>, wide = 1): Row[] {
  const { d, at, box: [u0, u1, v0, v1] } = rowsOf(ring), [long, across] = APART[vines ? 'vines' : 'trees'], a = vines ? long : long * wide, b = across * (vines ? wide * wide : wide), rim = vines ? 1.9 : 2.8, turn = Math.atan2(d[1], d[0]), out: Row[] = []
  const nu = Math.floor((u1 - u0 - 2 * rim) / a), nv = Math.floor((v1 - v0 - 2 * rim) / b)
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const p = at((u0 + u1) / 2 + (i - nu / 2) * a, (v0 + v1) / 2 + (j - nv / 2) * b)
    if (pointInRing(p, ring) && lineDistance(p, ring, true) >= rim) out.push({ at: p, turn })
  }
  return out
}
