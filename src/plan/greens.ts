import { tr } from '../core/lang.ts'
import { bounds, lineDistance, pointInRing, signedArea, type Pt, type Ring } from '../core/geom.ts'
import { riverGap, type Issue } from './anchors.ts'
import type { Lane } from './blocks.ts'
import { greenHome } from './citadel.ts'
import type { Brief, GreenWish, Way } from './brief.ts'
import type { Plan } from './plan.ts'
import { largest, type Plazas } from './plazas.ts'
import { areaOf, band, common, cut, grow, inShape, join, lengthOf, pieces, simplify, soften, stretches, type Shape } from './poly.ts'
import { widthOf, type Road } from './roads.ts'
import { glacis, SETBACK, type Site } from './site.ts'
import type { Town } from './town.ts'

/** A park, a meadow or a graveyard, without what the town has taken from it. */
export interface Green extends GreenWish { /** Its number in the brief. */ wish: number; shape: Shape }
export interface Pond { wish: number; ring: Ring }
/** Land that nobody builds on because the brief says so. Greens still hold the ponds inside them. */
export interface Open { greens: Green[]; ponds: Pond[] }

/** Smaller ones are not worth a place, in square metres. */
export const LEAST = { green: 150, pond: 60 } as const
/** Bank of a pond, and the path around a green. */
const BANK = 4
export const RIM = 3.4
const facing = (r: readonly Pt[]): Ring => (signedArea(r) > 0 ? r : [...r].reverse())
const sound = (s: Shape): Shape => pieces(s).filter(p => areaOf(p) >= LEAST.green).flat()

/** Whether a place lies in a green or a pond of the brief; parts of the town start elsewhere if they can choose. */
export const inOpen = ({ greens, ponds }: Pick<Brief, 'greens' | 'ponds'>): ((p: Pt) => boolean) => {
  const all = [...(greens ?? []).map(o => o.line), ...(ponds ?? [])]
  return all.length ? p => all.some(r => pointInRing(p, r)) : () => false
}

/** Greens and ponds on dry ground. They give way to everything that is drawn as well: squares, buildings, the castle and main streets. */
export function layOpen(site: Site, brief: Brief, issues: Issue[], castles: readonly Ring[], { squares, halls, yards }: Plazas, avenues: readonly Way[], /** Castles that lay the greens inside them themselves. */ homes: readonly { ring: Ring }[] = []): Open {
  const greens: Green[] = [], ponds: Pond[] = []
  if (!brief.greens && !brief.ponds) return { greens, ponds }
  const taken = join(site.water, site.banks, ...castles.map(r => grow([r], glacis(brief.population))), ...[...squares, ...yards].map(r => [r]), ...halls.map(h => grow([h.ring], 5))), streets = (more: number) => avenues.map(w => band(w.line, w.width + more, true))
  const beside = join(grow(taken, 2), ...streets(2 * BANK))
  brief.ponds?.forEach((r, wish) => {
    const ring = largest(cut(common([facing(r)], site.firm), join(beside, ...ponds.map(o => grow([o.ring], 3)))))
    if (!ring || signedArea(ring) < LEAST.pond) issues.push({ what: 'pond', reason: tr('there is already water, a street or a building in this place.'), hard: true })
    else ponds.push({ wish, ring: soften(simplify(ring, 0.4, true), 2, true) })
  })
  const built = join(taken, ...streets(0))
  brief.greens?.forEach((g, wish) => {
    if (greenHome(homes, g.line)) return
    const shape = sound(cut(common([facing(g.line)], site.firm), join(built, ...greens.map(o => o.shape))))
    if (shape.length) greens.push({ ...g, wish, shape })
    else issues.push({ what: 'green', reason: tr('{0}there is water, a square, the castle or other greenery in this place.', g.name ? `${tr('“{0}”', g.name)}: ` : ''), hard: true })
  })
  return { greens, ponds }
}

/** What is left of them after the roads, the walls and the markets came. */
export function leaveOpen({ greens, ponds }: Open, brief: Brief, town: Town, roads: readonly Road[], issues: Issue[]): Open {
  if (!greens.length && !ponds.length) return { greens, ponds }
  const near = bounds([...greens.flatMap(g => g.shape), ...ponds.map(o => o.ring)]), by = roads.filter(r => { const b = bounds([r.line]); return b.minX < near.maxX && b.maxX > near.minX && b.minY < near.maxY && b.maxY > near.minY })
  const built = join([town.market], ...town.squares.map(s => [s]), ...town.walls.map(w => band(w.line, 13, true)), ...town.gates.map(g => band([[g.at[0] - 0.1, g.at[1]], [g.at[0] + 0.1, g.at[1]]], 28, true)), town.castle ? grow([town.castle], glacis(brief.population)) : [])
  const land = join(built, ...by.map(r => band(r.line, widthOf(r), true))), wide = join(grow(built, BANK), ...by.map(r => band(r.line, widthOf(r) + 2 * BANK, true)))
  return {
    greens: greens.flatMap(g => { const shape = sound(cut(g.shape, land)); if (!shape.length) issues.push({ what: 'green', reason: tr('{0}streets and squares took all of it.', g.name ? `${tr('“{0}”', g.name)}: ` : ''), hard: true }); return shape.length ? [{ ...g, shape }] : [] }),
    ponds: ponds.flatMap(o => { const left = cut([o.ring], wide), ring = areaOf(left) > signedArea(o.ring) - 1 ? o.ring : largest(left); if (!ring || signedArea(ring) < LEAST.pond) { issues.push({ what: 'pond', reason: tr('streets and squares took its place.'), hard: true }); return [] } return [{ ...o, ring }] }),
  }
}

/** All land without houses, ponds with their banks. */
export const openLand = ({ greens, ponds }: Open): Shape => (greens.length || ponds.length ? join([], ...greens.map(g => g.shape), ...ponds.map(o => grow([o.ring], BANK))) : [])

/** A path along the edge of every green in the town, so that the houses around look at it. */
export function rims(p: Plan): Lane[] {
  if (!p.greens.length) return []
  const now = p.stages.at(-1) ?? [], out: Lane[] = []
  for (const g of p.greens) for (const ring of grow(g.shape, -RIM / 2)) {
    const b = bounds([ring]), roads = p.roads.filter(r => { const o = bounds([r.line]); return o.minX < b.maxX + 9 && o.maxX > b.minX - 9 && o.minY < b.maxY + 9 && o.maxY > b.minY - 9 })
    const ok = (q: Pt) => inShape(q, now) && riverGap(p.site, q) > SETBACK + 1 && !roads.some(r => lineDistance(q, r.line) < widthOf(r) / 2 + RIM) && !p.ponds.some(o => pointInRing(q, o.ring) || lineDistance(q, o.ring, true) < RIM / 2 + 0.5)
    for (const line of stretches(ring, ok, true)) if (lengthOf(line) > 12) out.push({ line, width: RIM })
  }
  return out
}

/** Outlines without holes, for those who know only rings. A hole is opened towards the side. */
export function ringsOf(s: Shape): Ring[] {
  const out: Ring[] = [], queue = pieces(s)
  while (queue.length) {
    const f = queue.pop()!
    if (f.length === 1) { out.push(f[0]!); continue }
    const y = bounds([f[1]!]), at = (y.minY + y.maxY) / 2 + 0.013, w = bounds([f[0]!]), halves = pieces(cut(f, band([[w.minX - 1, at], [w.maxX + 1, at]], 0.05)))
    // Should the cut miss, the hole is lost rather than the green.
    if (halves.reduce((n, h) => n + h.length - 1, 0) >= f.length - 1) out.push(f[0]!)
    else queue.push(...halves)
  }
  return out
}
