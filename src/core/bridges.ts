import type { Bridge, City } from './city.ts'
import { dist, type Pt } from './geom.ts'
import type { StyleOptions } from './options.ts'
import { Rng } from './random.ts'

/** What a bridge is built of and how: arches of stone or brick, the same with shops on it, planks on posts, those under a roof, a high timber arc, or a deck that hangs on ropes. */
export type BridgeKind = 'stone' | 'brick' | 'shops' | 'wood' | 'covered' | 'arched' | 'rope'

export const spanOf = ({ path }: Pick<Bridge, 'path'>): number => path.reduce((s, p, i) => (i ? s + dist(p, path[i - 1]!) : 0), 0)
/** Shops need room beside the carts, and a row of them needs some length. */
export const roomForShops = (b: Pick<Bridge, 'path' | 'width'>): boolean => b.width >= 4.5 && spanOf(b) >= 18
const middle = ({ path }: Pick<Bridge, 'path'>): Pt => path[path.length >> 1]!

/** What every bridge of the city is: chosen by hand, by the settings or, where these leave it open, by what the town is built of, how long the bridge is and where it lies. */
export function bridgeKinds(city: Pick<City, 'bridges' | 'centre'>, o: Pick<StyleOptions, 'seed' | 'bridges' | 'buildings' | 'walls'>, own: Readonly<Record<string, BridgeKind>> | undefined): BridgeKind[] {
  const { logs, planks, timber, stone, brick } = o.buildings, wooden = Math.min(0.9, 0.16 + Math.max(logs, planks) * 0.7 + timber * 0.25 - stone * 0.15), masonry: BridgeKind = brick > 0.45 || o.walls.material === 'brick' ? 'brick' : 'stone'
  // One bridge near the market may carry shops.
  let best = -1, near = 420
  if (o.bridges.main === 'mixed' && new Rng(o.seed, 8101).chance(0.7 * (1 - wooden))) city.bridges.forEach((b, i) => { const d = dist(middle(b), city.centre); if (b.kind === 'road' && roomForShops(b) && spanOf(b) < 110 && d < near) { near = d; best = i } })
  return city.bridges.map((b, i) => {
    const mine = own?.[i], asked = mine ?? o.bridges[b.kind === 'foot' ? 'foot' : 'main']
    if (asked !== 'mixed') return asked === 'shops' && !roomForShops(b) ? masonry : asked
    if (i === best) return 'shops'
    const r = new Rng(o.seed, 8102, i), long = spanOf(b)
    if (b.kind === 'foot') return r.chance(0.15) ? 'covered' : r.chance(0.2) ? 'arched' : 'wood'
    if (!r.chance(wooden * (long > 90 ? 0.5 : long < 20 ? 1.4 : 1))) return masonry
    return r.chance(long < 14 ? 0.1 : 0.4) ? 'covered' : 'wood'
  })
}
