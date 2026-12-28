import { tr } from '../core/lang.ts'
import { dist, lineDistance, signedArea, type Pt, type Ring } from '../core/geom.ts'
import { Rng } from '../core/random.ts'
import type { Issue } from './anchors.ts'
import { VILLAGE, WORKS, type Brief, type VillageWish } from './brief.ts'
import { areaOf, band, common, cut, edgeDistance, grow, inShape, join, lengthOf, pieces, simplify, soften, stretches, walkLine, type Shape } from './poly.ts'
import { isMain, widthOf, type Road } from './roads.ts'
import { shoreGap, type Site } from './site.ts'
import { nearestOn } from './spans.ts'

/** Houses outside the walls. Without a number in the brief they came by themselves, along the roads before the gates. */
export interface Suburb { shape: Shape; wish?: number; name?: string }
/** A few yards at a road away from the town. */
export interface Village { wish: number; at: Pt; houses: number; name?: string; shape: Shape }

/** Less is not worth a suburb, in square metres. */
const LEAST = 700
/** A village stands so far from the town at least, and so far from the edge of the map. */
const AWAY = 60, RIM = 45
/** A road that passes so near is the street of the village. */
export const NEAR = 45
/** Land of one house with its yard, lanes and gaps, in square metres (a short street wastes less of it), and the depth of the yards at the street. */
const YARD = 1150, DEEP = 38

export const facing = (r: readonly Pt[]): Ring => (signedArea(r) > 0 ? [...r] : [...r].reverse())
const inMap = (site: Site, p: Pt, rim: number): boolean => Math.max(Math.abs(p[0]), Math.abs(p[1])) < site.grid.half - rim
const called = (name?: string): string => (name ? `${tr('“{0}”', name)}: ` : '')

/** The suburbs of the brief: what is left of their outlines beside the town, the water and everything in `taken`. */
export function ownSuburbs(site: Site, brief: Brief, town: Shape, taken: Shape, issues: Issue[]): Suburb[] {
  const out: Suburb[] = [], land = cut(site.firm, join(town, taken, site.banks))
  brief.suburbs?.forEach(({ line, name }, wish) => {
    const shape = pieces(common(cut([facing(line)], join([], ...out.map(o => o.shape))), land)).filter(p => areaOf(p) > LEAST).flat()
    if (shape.length) out.push({ shape, wish, ...(name ? { name } : {}) })
    else issues.push({ what: 'suburb', reason: tr('{0}there is water, the city or another building in this place.', called(name)), hard: true })
  })
  return out
}

/** Villages at the roads of a new town, for a town that has people enough: two or three, each at another road. */
export function pickVillages(site: Site, brief: Brief, roads: readonly Road[], town: Shape, taken: Shape): VillageWish[] {
  const out: VillageWish[] = [], n = brief.population >= 20000 ? 3 : brief.population >= 6000 ? 2 : 1, r = new Rng(brief.seed, 52), g = site.grid
  if (brief.population < WORKS.village) return out
  const spots = roads.filter(o => o.kind === 'trade').flatMap((o, road) => walkLine(o.line, 12).map(p => ({ p, road, far: edgeDistance(p, town) }))).filter(({ p, far }) => {
    if (far < 130 || inShape(p, town) || !inMap(site, p, 100) || shoreGap(site, p) < 45 || g.read(site.canal, p) < 40) return false
    const slope = Math.hypot(g.read(site.height, [p[0] + 30, p[1]]) - g.read(site.height, [p[0] - 30, p[1]]), g.read(site.height, [p[0], p[1] + 30]) - g.read(site.height, [p[0], p[1] - 30])) / 60
    return slope < 0.1 && (!taken.length || (!inShape(p, taken) && edgeDistance(p, taken) > 120))
  }).map(o => ({ ...o, k: Math.abs(o.far - 190) / 200 + r.range(0, 0.5) })).sort((a, b) => a.k - b.k), used = new Set<number>()
  for (const { p, road } of spots) {
    if (out.length === n) break
    if (used.has(road) || out.some(o => dist(o.at, p) < 320)) continue
    used.add(road)
    out.push({ at: [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10], houses: r.int(9, 20) })
  }
  return out
}

/** Villages along the roads that pass or end at their places. */
export function layVillages(site: Site, wishes: readonly VillageWish[], roads: readonly Road[], town: Shape, taken: Shape, issues: Issue[]): Village[] {
  const out: Village[] = [], main = roads.filter(isMain), shut = join(grow(town, 24), taken, site.banks)
  wishes.forEach(({ at: want, houses = VILLAGE.usual, name }, wish) => {
    const fail = (reason: string) => { issues.push({ what: 'village', reason: `${called(name)}${reason}`, hard: true }) }
    const near = main.map(r => nearestOn(want, r.line)).sort((a, b) => dist(a, want) - dist(b, want))[0]
    if (!inMap(site, want, RIM)) return fail(tr('the place is beyond the edge of the map.'))
    if (!near || dist(near, want) > NEAR) return fail(tr('no road can reach this place.'))
    if (inShape(near, town) || edgeDistance(near, town) < AWAY) return fail(tr('a village stands at least {0} m away from the city; a suburb can touch it.', AWAY))
    // The street grows both ways, and into every road that branches off, until all houses have room.
    const free = cut(common(site.firm, [[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]): Pt => [x! * (site.grid.half - 20), y! * (site.grid.half - 20)])]), join(shut, ...out.map(o => grow(o.shape, 30))))
    let shape: Shape = []
    const streets = main.map(r => ({ r, pts: walkLine(r.line, 4) })).filter(o => o.pts.some(p => dist(p, near) < 300)), goal = Math.max(600 * houses, YARD * houses - 4000), far = 80 + 2.2 * houses
    for (let reach = 26, deep = DEEP; deep < 120; reach < far ? (reach += 8) : (deep += 8)) {
      const parts = streets.flatMap(({ r, pts }) => stretches(pts, p => dist(p, near) < reach).map(line => ({ line, width: widthOf(r) }))).filter(o => lengthOf(o.line) > 12)
      if (parts.length) shape = pieces(common(join([], ...parts.map(o => band(o.line, o.width + 2 * deep, true))), free)).filter(p => areaOf(p) > LEAST && (inShape(near, p) || edgeDistance(near, p) < 30)).flat()
      if (areaOf(shape) >= goal) break
    }
    if (areaOf(shape) < 2 * LEAST) return fail(tr('there is no dry free land at the road.'))
    out.push({ wish, at: near, houses, ...(name ? { name } : {}), shape: shape.map(r => (r.length > 8 ? soften(simplify(r, 3, true), 1, true) : r)) })
  })
  return out
}

/** Everything that is wrong with them, in plain words. */
export function villageFaults(site: Site, suburbs: readonly Suburb[], villages: readonly Village[], town: Shape): string[] {
  const out: string[] = [], all = [...suburbs.filter(o => o.wish !== undefined).map(o => ({ ...o, what: 'Suburb' })), ...villages.map(o => ({ ...o, what: 'Village' }))]
  for (const [i, o] of all.entries()) {
    if (areaOf(common(o.shape, site.water)) > 5) out.push(`${o.what} in the water`)
    if (areaOf(common(o.shape, town)) > 5) out.push(`${o.what} inside the town`)
    if (all.slice(i + 1).some(q => areaOf(common(o.shape, q.shape)) > 5)) out.push(`${o.what} overlaps another`)
  }
  return out
}
export const villageAt = (villages: readonly Village[], p: Pt): Village | undefined => villages.find(o => inShape(p, o.shape) || lineDistance(p, o.shape[0]!, true) < 10)
