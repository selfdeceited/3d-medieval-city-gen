import { GATED, type GreenKind } from '../core/city.ts'
import { gateSpots } from '../core/grounds.ts'
import { tr } from '../core/lang.ts'
import { bounds, centroid, dist, lineDistance, pointInRing, signedArea, type Pt, type Ring } from '../core/geom.ts'
import { riverGap, type Issue } from './anchors.ts'
import type { Lane } from './blocks.ts'
import { greenHome } from './citadel.ts'
import type { Brief, GreenWish, Way } from './brief.ts'
import type { Plan } from './plan.ts'
import { largest, type Plazas } from './plazas.ts'
import { areaOf, band, common, cut, grow, inShape, join, lengthOf, pieces, simplify, soften, stretches, walkLine, type Shape } from './poly.ts'
import { widthOf, type Road } from './roads.ts'
import { oxbowRing } from './oxbows.ts'
import { glacis, SETBACK, type Site } from './site.ts'
import type { Town } from './town.ts'

/** A park, a meadow or a graveyard, without what the town has taken from it. */
export interface Green extends GreenWish { /** Its number in the brief. */ wish: number; shape: Shape }
export interface Pond { /** Its number in the brief; -1 and below for the oxbows. */ wish: number; ring: Ring }
/** Land that nobody builds on because the brief says so. Greens still hold the ponds inside them. */
export interface Open { greens: Green[]; ponds: Pond[] }

/** Smaller ones are not worth a place, in square metres. */
export const LEAST = { green: 150, pond: 60 } as const
/** Bank of a pond, and the path around a green. */
const BANK = 4
export const RIM = 3.4
const facing = (r: readonly Pt[]): Ring => (signedArea(r) > 0 ? r : [...r].reverse())
const sound = (s: Shape): Shape => pieces(s).filter(p => areaOf(p) >= LEAST.green).flat()

/** Ponds and the oxbows, which are ponds of a given shape. */
export const pondsOf = ({ ponds = [], oxbows = [] }: Pick<Brief, 'ponds' | 'oxbows'>): Pond[] => [...oxbows.map((o, i) => ({ wish: -1 - i, ring: oxbowRing(o) })), ...ponds.map((ring, wish) => ({ wish, ring: [...ring] }))]

/** Whether a place lies in a green or a pond of the brief; parts of the town start elsewhere if they can choose. */
export const inOpen = ({ greens, ponds, oxbows }: Pick<Brief, 'greens' | 'ponds' | 'oxbows'>): ((p: Pt) => boolean) => {
  const all = [...(greens ?? []).map(o => o.line), ...pondsOf({ ponds, oxbows }).map(o => o.ring)]
  return all.length ? p => all.some(r => pointInRing(p, r)) : () => false
}

/** Greens and ponds on dry ground. They give way to everything that is drawn as well: squares, buildings, the castle and main streets. */
export function layOpen(site: Site, brief: Brief, issues: Issue[], castles: readonly Ring[], { squares, halls, yards }: Plazas, avenues: readonly Way[], /** Castles that lay the greens inside them themselves. */ homes: readonly { ring: Ring }[] = []): Open {
  const greens: Green[] = [], ponds: Pond[] = []
  if (!brief.greens && !brief.ponds && !brief.oxbows) return { greens, ponds }
  const taken = join(site.water, site.banks, ...castles.map(r => grow([r], glacis(brief))), ...[...squares, ...yards].map(r => [r]), ...halls.map(h => grow([h.ring], 5))), streets = (more: number) => avenues.map(w => band(w.line, w.width + more, true))
  const beside = join(grow(taken, 2), ...streets(2 * BANK))
  for (const { ring: r, wish } of pondsOf(brief)) {
    const ring = largest(cut(common([facing(r)], site.firm), join(beside, ...ponds.map(o => grow([o.ring], 3)))))
    if (!ring || signedArea(ring) < LEAST.pond) issues.push({ what: wish < 0 ? 'oxbow' : 'pond', reason: tr('there is already water, a street or a building in this place.'), hard: true })
    else ponds.push({ wish, ring: soften(simplify(ring, 0.4, true), 2, true) })
  }
  const built = join(taken, ...streets(0))
  brief.greens?.forEach((g, wish) => {
    if (greenHome(homes, g.line)) return
    const shape = sound(cut(common([facing(g.line)], site.firm), join(built, ...greens.map(o => o.shape))))
    if (shape.length) greens.push({ ...g, wish, shape })
    else if (g.line.every(q => Math.max(Math.abs(q[0]), Math.abs(q[1])) > site.grid.half)) issues.push({ what: 'green', reason: `${g.name ? `${tr('“{0}”', g.name)}: ` : ''}${tr('the place is beyond the edge of the map.')}`, hard: true })
    else issues.push({ what: 'green', reason: tr('{0}there is water, a square, the castle or other greenery in this place.', g.name ? `${tr('“{0}”', g.name)}: ` : ''), hard: true })
  })
  return { greens, ponds }
}

/** A camp or a tournament ground does not lie on both sides of a road or a wall. */
const whole = (kind: GreenKind, s: Shape): Shape => (GATED.has(kind) ? pieces(s).sort((a, b) => areaOf(b) - areaOf(a))[0] ?? [] : s)

/** What is left of them after the roads, the walls and the markets came. */
export function leaveOpen({ greens, ponds }: Open, brief: Brief, town: Town, roads: readonly Road[], issues: Issue[]): Open {
  if (!greens.length && !ponds.length) return { greens, ponds }
  const near = bounds([...greens.flatMap(g => g.shape), ...ponds.map(o => o.ring)]), by = roads.filter(r => { const b = bounds([r.line]); return b.minX < near.maxX && b.maxX > near.minX && b.minY < near.maxY && b.maxY > near.minY })
  const built = join([town.market], ...town.squares.map(s => [s]), ...town.walls.map(w => band(w.line, 13, true)), ...town.gates.map(g => band([[g.at[0] - 0.1, g.at[1]], [g.at[0] + 0.1, g.at[1]]], 28, true)), town.castle ? grow([town.castle], glacis(brief)) : [])
  const land = join(built, ...by.map(r => band(r.line, widthOf(r), true))), wide = join(grow(built, BANK), ...by.map(r => band(r.line, widthOf(r) + 2 * BANK, true)))
  return {
    greens: greens.flatMap(g => { const shape = whole(g.kind, sound(cut(g.shape, land))); if (!shape.length) issues.push({ what: 'green', reason: tr('{0}streets and squares took all of it.', g.name ? `${tr('“{0}”', g.name)}: ` : ''), hard: true }); return shape.length ? [{ ...g, shape }] : [] }),
    ponds: ponds.flatMap(o => { const left = cut([o.ring], wide), ring = areaOf(left) > signedArea(o.ring) - 1 ? o.ring : largest(left); if (!ring || signedArea(ring) < LEAST.pond) { issues.push({ what: o.wish < 0 ? 'oxbow' : 'pond', reason: tr('streets and squares took its place.'), hard: true }); return [] } return [{ ...o, ring }] }),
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

/** A green as the scene gets it. Those with a gate know where the road is. */
export interface GreenRing { kind: GreenKind; name: string; ring: Ring; gate?: Pt }
const known = new WeakMap<Plan, GreenRing[]>()
export function greenRings(p: Plan): GreenRing[] {
  let out = known.get(p)
  if (!out) known.set(p, (out = p.greens.flatMap(o => {
    const inner = grow(o.shape, -RIM), gated = GATED.has(o.kind)
    // A camp goes round what stands in it instead of falling apart.
    return (gated ? pieces(inner).map(s => s[0]!).sort((a, b) => signedArea(b) - signedArea(a)).slice(0, 1) : ringsOf(inner)).filter(r => signedArea(r) > 60).map((r): GreenRing => { const ring = simplify(r, 0.15, true); return { kind: o.kind, name: o.name ?? '', ring, ...(gated ? { gate: gateOf(p, ring) } : {}) } })
  })))
  return out
}
/** The point of the outline that is nearest to a road, or else to the market. */
function gateOf(p: Plan, ring: Ring): Pt {
  const near = p.roads.filter(r => { const a = bounds([r.line]), b = bounds([ring]); return a.minX < b.maxX + 45 && a.maxX > b.minX - 45 && a.minY < b.maxY + 45 && a.maxY > b.minY - 45 }), c = centroid(p.market)
  const best = walkLine([...ring, ring[0]!], 4).map(q => ({ q, d: Math.min(45, ...near.map(r => lineDistance(q, r.line) - widthOf(r) / 2)), far: dist(q, c) })).sort((a, b) => a.d - b.d || a.far - b.far)[0]!
  return [Math.round(best.q[0] * 10) / 10, Math.round(best.q[1] * 10) / 10]
}

/** Where a road has to come to: just outside every camp and tournament ground, on the side of the market. */
export function gatedHomes(site: Site, greens: readonly Green[], market: Pt): { at: Pt; land: Ring }[] {
  return greens.filter(g => GATED.has(g.kind)).flatMap(g => pieces(g.shape).flatMap(s => {
    const line = largest(grow(s, 6)), land = largest(grow(s, 15)), at = line && gateSpots(line, 6).filter(({ at: q }) => site.grid.read(site.sea, q) > 24 && site.grid.read(site.bank, q) > 14 && Math.max(Math.abs(q[0]), Math.abs(q[1])) < site.grid.half - 30).sort((a, b) => dist(a.at, market) + a.price - dist(b.at, market) - b.price)[0]?.at
    return at && land ? [{ at, land }] : []
  }))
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
