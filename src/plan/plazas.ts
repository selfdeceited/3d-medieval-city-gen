import { tr } from '../core/lang.ts'
import { add, bounds, centroid, dist, lineDistance, pointInRing, scale, signedArea, sub, unit, type Pt, type Ring } from '../core/geom.ts'
import { isPrecinct } from '../core/halls.ts'
import { leanOf } from '../core/grade.ts'
import type { Anchors, Issue } from './anchors.ts'
import { homeOf } from './citadel.ts'
import { pondsOf } from './greens.ts'
import { ROOMY, type Brief, type HallWish, type Way } from './brief.ts'
import { boxOf } from './faces.ts'
import { areaOf, band, common, cut, grow, join, pieces, simplify, type Shape } from './poly.ts'
import { widthOf, type Road } from './roads.ts'
import { shoreGap, type Site } from './site.ts'
import { nearestOn } from './spans.ts'

/** A building that somebody put on the plan, on ground kept free for it. */
export interface Hall extends HallWish { /** Its number in the brief. */ wish: number; /** Where its front looks, degrees from east to north. */ turn: number; ring: Ring }
export interface Plazas { /** Drawn squares, with the halls that stand on their edges. */ squares: Ring[]; halls: Hall[]; /** Paved ground around halls that stand on no square. */ yards: Ring[] }

/** A hall goes aside this far when its place is taken. */
const ASIDE = 40, YARD = 9, /** The same in a compact town. */ NARROW = 3.5, FRONT = 13
/** Ground in front of a building, as wide as it is. */
const strip = ([, b, c]: Ring, deep: number): Ring => { const d = unit(sub(c!, b!)), out: Pt = [d[1] * deep, -d[0] * deep]; return [b!, add(b!, out), add(c!, out), c!] }
export const MIN_SQUARE = 250

export function rectOf(at: Pt, turn: number, [deep, wide]: readonly [number, number], more = 0): Ring {
  const a = (turn * Math.PI) / 180, d: Pt = [Math.cos(a), Math.sin(a)], n: Pt = [-d[1], d[0]], u = deep / 2 + more, v = wide / 2 + more
  return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]): Pt => add(at, add(scale(d, x * u), scale(n, y * v))))
}
/** Makes the land below the drawn squares even, with a slope one can trade on, and quite level below the ponds. The dug and the filled ground runs out around them, so that the town beside a square stands on it as well. */
export function evenLand(site: Site, brief: Pick<Brief, 'squares' | 'ponds' | 'oxbows'>): Site {
  const { squares = [] } = brief, ponds = pondsOf(brief).map(o => o.ring)
  if (!squares.length && !ponds.length) return site
  const { grid: g } = site, height = site.height.slice(), smooth = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x) }
  for (const line of [...squares, ...ponds]) {
    const ring = facing(line), land = (p: Pt) => g.read(height, p), [gx, gy] = (ponds.includes(line) ? null : leanOf(ring, land, 0)) ?? [0, 0], c = centroid(ring), b = bounds([ring]), inside: number[] = []
    const gap = (k: number) => { const p = g.at(k); return pointInRing(p, ring) ? 0 : lineDistance(p, ring, true) }, plane = ([x, y]: Pt) => (x - c[0]) * gx + (y - c[1]) * gy, dry = (k: number) => height[k]! > 0 && Math.min(site.sea[k]!, site.bank[k]!) > 3
    const around = (r: number) => { const out: number[] = []; for (let j = Math.max(0, Math.ceil((b.minY - r - g.y0) / g.cell)); j <= Math.min(g.ny - 1, (b.maxY + r - g.y0) / g.cell); j++) for (let i = Math.max(0, Math.ceil((b.minX - r - g.x0) / g.cell)); i <= Math.min(g.nx - 1, (b.maxX + r - g.x0) / g.cell); i++) out.push(j * g.nx + i); return out }
    inside.push(...around(0).filter(k => dry(k) && gap(k) === 0))
    if (!inside.length) continue
    const mid = inside.reduce((s, k) => s + height[k]! - plane(g.at(k)), 0) / inside.length, most = Math.max(...inside.map(k => Math.abs(height[k]! - plane(g.at(k)) - mid))), skirt = Math.max(20, Math.min(160, most * 8))
    for (const k of around(skirt + 8)) {
      if (!dry(k)) continue
      const w = (1 - smooth((gap(k) - 8) / skirt)) * smooth((Math.min(site.sea[k]!, site.bank[k]!) - 3) / 20), p = g.at(k)
      height[k] = Math.max(0.3, height[k]! + (mid + plane(p) - height[k]!) * w)
    }
  }
  return { ...site, height }
}
export const largest = (s: Shape): Ring | null => pieces(s).map(p => p[0]!).sort((a, b) => signedArea(b) - signedArea(a))[0] ?? null
const facing = (r: readonly Pt[]): Ring => (signedArea(r) > 0 ? r : [...r].reverse())
const degrees = (d: Pt): number => Math.round(((Math.atan2(d[1], d[0]) * 180) / Math.PI + 360) % 360 * 10) / 10

/** Which way a building looks when nobody says: over its square, or at the nearest main street. */
function looks(at: Pt, squares: readonly Ring[], avenues: readonly Way[], market: Pt): number {
  const on = squares.find(r => pointInRing(at, r) || lineDistance(at, r, true) < 25)
  if (on) {
    const to = sub(centroid(on), at)
    if (Math.hypot(...to) > 12) { const { axis: a } = boxOf(on); return degrees(([a, [-a[1], a[0]], [-a[0], -a[1]], [a[1], -a[0]]] as Pt[]).sort((p, q) => q[0] * to[0] + q[1] * to[1] - p[0] * to[0] - p[1] * to[1])[0]!) }
  }
  const near = avenues.map(w => nearestOn(at, w.line)).sort((a, b) => dist(a, at) - dist(b, at))[0], to = near && dist(near, at) < 140 ? near : market
  return dist(to, at) > 1 ? degrees(unit(sub(to, at))) : 270
}

/** Squares and halls of the brief on dry ground, before the roads: those go around the halls. A second turn gets the roads, for the halls that one of them ran into. */
export function layPlazas(site: Site, brief: Brief, anchors: Anchors, castles: readonly Ring[], avenues: readonly Way[], roads: readonly Road[] = []): Plazas {
  if (roads.length) anchors.issues = anchors.issues.filter(i => i.what !== 'square' && i.what !== 'hall')
  const squares: Ring[] = [], halls: Hall[] = [], yards: Ring[] = [], tell = (what: Issue['what'], reason: string) => anchors.issues.push({ what, reason, hard: true })
  if (!brief.squares && !brief.halls) return { squares, halls, yards }
  const taken = join(site.water, site.banks, site.rough, ...castles.map(r => grow([r], 14))), dry = (s: Shape) => cut(common(s, site.firm), taken)
  for (const r of brief.squares ?? []) {
    const ring = largest(cut(dry([facing(r)]), join([], ...squares.map(s => grow([s], 4)))))
    if (!ring || signedArea(ring) < MIN_SQUARE) tell('square', tr('there is water, the castle or another square.'))
    else squares.push(simplify(ring, 0.4, true))
  }
  const streets = [...avenues.map(w => band(w.line, w.width + 2, true)), ...roads.filter(r => r.kind !== 'avenue').map(r => band(r.line, widthOf(r), true))]
  for (const [i, h] of (brief.halls ?? []).entries()) {
    // Inside a drawn castle the castle finds it a place.
    if (homeOf(anchors.castles, h.at)) continue
    const name = h.name ? tr('“{0}”', h.name) : tr('building {0}', i + 1), turn = h.turn ?? looks(h.at, squares, avenues, anchors.market), far = ASIDE + Math.hypot(...h.size), own = isPrecinct(h)
    const around: Ring = rectOf(h.at, 0, [2 * far, 2 * far]), shut = common(join(taken, ...streets, ...halls.map(o => grow([o.ring], 4)), ...(own ? squares.map(s => grow([s], 6)) : [])), [around]), free = (at: Pt) => { const r = rectOf(at, turn, h.size, 1.5); return r.every(p => site.grid.read(site.sea, p) > 5 && shoreGap(site, p) > 3) && areaOf(common([r], shut)) < 0.5 }
    let at: Pt | null = free(h.at) ? h.at : null
    for (let l = 3; !at && l <= ASIDE; l += 3) for (let k = 0, n = Math.max(8, Math.round(l * 1.6)); !at && k < n; k++) { const a = (2 * Math.PI * k) / n, p: Pt = [Math.round((h.at[0] + Math.cos(a) * l) * 10) / 10, Math.round((h.at[1] + Math.sin(a) * l) * 10) / 10]; if (free(p)) at = p }
    if (!at) { tell('hall', tr('{0}: there is water, a street, the castle or another building in this place, and no free land nearby.', name)); continue }
    const hall: Hall = { ...h, wish: i, at, turn, ring: rectOf(at, turn, h.size) }, k = squares.findIndex(s => areaOf(common([s], [hall.ring])) > 1)
    halls.push(hall)
    // On the edge of a square the ground reaches around the building. A monastery has grass inside its wall and a small square before its gate.
    if (own) { const f = largest(dry([strip(hall.ring, FRONT)])); if (f && signedArea(f) > 0.6 * h.size[1] * FRONT) yards.push(f) } else if (k >= 0) squares[k] = largest(join([squares[k]!], common(dry([rectOf(at, turn, h.size, 5)]), site.firm))) ?? squares[k]!
    else { const yard = largest(dry([rectOf(at, turn, h.size, brief.compact && brief.population < ROOMY ? NARROW : YARD)])); if (yard) yards.push(yard) }
    // Roads lead to the middle of a part of the town, so that is in front of the door.
    for (const n of anchors.nuclei) if (pointInRing(n.at, rectOf(at, turn, h.size, 5))) {
      const a = (turn * Math.PI) / 180, front = [0, 180, 90, -90].map((b): Pt => { const c = a + (b * Math.PI) / 180, l = h.size[b % 180 ? 1 : 0]! / 2 + 12; return [at![0] + Math.cos(c) * l, at![1] + Math.sin(c) * l] }).find(p => shoreGap(site, p) > 8 && !halls.some(o => pointInRing(p, o.ring)))
      if (front) { if (n.at === anchors.market) anchors.market = front; n.at = front }
    }
  }
  return { squares, halls, yards }
}

/** What is left of them in the town that has grown: a square outside it is no square. */
export function inTown({ squares, halls, yards }: Plazas, town: Shape, walls: boolean, issues: Issue[]): Plazas {
  const land = walls ? grow(town, -7) : town, kept = (r: Ring): Ring | null => { const s = common([r], land), a = areaOf(s); return a > signedArea(r) - 0.5 ? r : a > 0.6 * signedArea(r) ? largest(s) : null }
  const own = squares.map(kept), courts = yards.map(kept), all = [...own, ...courts].filter(r => !!r)
  for (const r of own) if (!r) issues.push({ what: 'square', reason: tr('this place is outside the city.'), hard: true })
  return {
    squares: own.filter(r => !!r), yards: courts.filter(r => !!r),
    halls: halls.filter(h => { const ok = isPrecinct(h) || all.some(r => areaOf(common([h.ring], [r])) > 0.98 * signedArea(h.ring)); if (!ok) issues.push({ what: 'hall', reason: tr('{0}: this place is outside the city.', h.name ? tr('“{0}”', h.name) : tr('building {0}', h.wish + 1)), hard: true }); return ok }),
  }
}

/** Joins a ring with every one that it touches; those are used up. */
export function absorb(ring: Ring, others: Ring[]): Ring {
  let out = ring
  for (let i = others.length - 1; i >= 0; i--) if (areaOf(common([out], [others[i]!])) > 0.5) { out = largest(join([out], [others[i]!])) ?? out; others.splice(i, 1) }
  return out
}

/** Roads that run through a hall; there should be none. */
export const through = (halls: readonly Hall[], roads: readonly Road[]): Hall[] => halls.filter(h => roads.some(r => areaOf(common([h.ring], band(r.line, widthOf(r) - 1))) > 1))
