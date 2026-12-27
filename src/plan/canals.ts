import { add, dist, lineDistance, nearestOf, pointInRing, scale, sub, unit, type Pt, type Ring } from '../core/geom.ts'
import { STREET } from './avenues.ts'
import type { Brief } from './brief.ts'
import { areaOf, common, crossings, cut, grow, inShape, join, pieces, simplify, walkLine, type Shape } from './poly.ts'
import { isMain, type Road } from './roads.ts'
import { QUAY, type River, type Site } from './site.ts'
import type { Town } from './town.ts'

/** Metres along a canal between bridges of its own, and where main streets drawn by hand cross it. */
const EVERY = 160, SPARSE = 400
const STEP = 4

const canalsOf = (s: Site): River[] => s.rivers.filter(o => o.canal)

/** An island between canals is taken whole or not at all: a strip of houses on its edge would be neither town nor field. */
export function wholeIsles(site: Site, shape: Shape, own: (land: Shape) => boolean, /** The border is given: it may part an island. */ given = false): Shape {
  const canals = canalsOf(site), kept: Shape[] = []
  if (!canals.length || !shape.length) return shape
  for (const land of pieces(cut(shape, site.banks))) {
    const isle = site.plots.find(o => areaOf(common(o, land)) > 1)
    if (!isle) kept.push(land)
    else if (given) { const share = areaOf(land) / areaOf(isle); if (share > 0.85) kept.push(isle); else if (share > 0.08 && areaOf(land) > 1200) kept.push(land) }
    else if (own(land) || areaOf(land) > 0.25 * areaOf(isle)) kept.push(isle)
  }
  if (!kept.length) return shape
  // Water belongs to the town only where it has the town on both sides.
  const dry = join(...kept), half = Math.max(...canals.map(o => o.width)) / 2 + QUAY + 2
  return grow(grow(join(dry, common(shape, cut(site.streams, site.canals)), common(common(grow(grow(dry, half), -half), site.canals), site.firm)), 0.6), -0.6)
}

/** The lines `off` metres from the water on one side of a canal, wherever the town stands behind it. */
function along(site: Site, { line, width }: River, side: 1 | -1, off: number, built: (behind: Pt, at: Pt) => boolean): Pt[][] {
  const pts = walkLine(line, STEP), out: Pt[][] = [[]], { grid: g } = site, water = nearestOf(site.rivers)
  pts.forEach((p, i) => {
    const d = unit(sub(pts[Math.min(pts.length - 1, i + 2)]!, pts[Math.max(0, i - 2)]!)), n: Pt = [-d[1] * side, d[0] * side], q = add(p, scale(n, width / 2 + off))
    const ok = Math.max(Math.abs(q[0]), Math.abs(q[1])) < g.half - 12 && built(add(p, scale(n, width / 2 + QUAY + 3)), q) && g.read(site.sea, q) > off && water(...q) > off - 0.6
    if (ok) out.at(-1)!.push(q); else if (out.at(-1)!.length) out.push([])
  })
  return out.filter(l => l.length > 4)
}

/** Edges of the canals inside the town, with the water to the right: here the banks are of stone. */
export const quaysOf = (site: Site, now: Shape, mills: readonly { ring: Ring }[] = []): Pt[][] => canalsOf(site).flatMap(c => ([1, -1] as const).flatMap(side => along(site, c, side, 0, (p, q) => inShape(p, now) && !mills.some(m => pointInRing(p, m.ring) || lineDistance(q, m.ring, true) < 1)).map(l => { const s = simplify(l, 0.15); return side > 0 ? s : s.reverse() })))

/** Lays streets along the canals and bridges over them, so that no island is cut off. They are added to `roads`. */
export function crossCanals(site: Site, town: Town, roads: Road[], { bridges = [], ways = [], spans: own }: Brief, mills: readonly { ring: Ring }[] = []): void {
  const all = canalsOf(site), now = town.stages.at(-1) ?? [], main = roads.filter(isMain).map(r => r.line), drawn = roads.filter(r => r.kind === 'avenue').map(r => r.line), { grid: g } = site
  if (!all.length) return
  const toMain = nearestOf(main.map(line => ({ line, width: 0 }))), toDrawn = nearestOf(drawn.map(line => ({ line, width: 0 })))
  const built = (p: Pt) => inShape(p, now) && !(town.castle && (pointInRing(p, town.castle) || lineDistance(p, town.castle, true) < 7)) && !mills.some(m => pointInRing(p, m.ring) || lineDistance(p, m.ring, true) < 4)
  for (const c of all) for (const side of [1, -1] as const) for (const l of along(site, c, side, STREET, (p, q) => built(p) && toMain(...q) >= 4 && toDrawn(...q) >= 9)) roads.push({ kind: 'street', line: simplify(l, 0.4) })
  const spans = all.map(c => {
    const pts = walkLine(c.line, STEP), off = c.width / 2 + STREET, across = (k: number): Pt => { const d = unit(sub(pts[Math.min(pts.length - 1, k + 2)]!, pts[Math.max(0, k - 2)]!)); return [-d[1], d[0]] }, others = site.rivers.filter(o => o !== c), apart = nearestOf(others)
    const banks = (k: number): Pt[] => [1, -1].map(s => add(pts[k]!, scale(across(k), s * (c.width / 2 + QUAY + 3))))
    /** Straight over the water from quay to quay, when both ends are in the town. */
    const over = (k: number): Pt[] | null => {
      const n = across(k), ends = [1, -1].map(s => add(pts[k]!, scale(n, s * off)))
      const sound = banks(k).every(built) && ends.every(q => g.read(site.sea, q) > 8) && crossings(ends, c.line).length === 1
      return sound && ends.every(q => apart(...q) > 3) && !others.some(o => crossings(ends, o.line).length) ? ends : null
    }
    const near = (p: Pt) => pts.reduce((b, q, k) => (dist(q, p) < dist(pts[b]!, p) ? k : b), 0), taken = [...roads.map(r => r.line), ...ways.map(w => w.line)].flatMap(l => crossings(l, c.line)).map(h => near(h.at))
    return { c, pts, banks, over, near, taken, lay: (k: number) => { const line = over(k); if (line) { roads.push({ kind: 'street', line }); taken.push(k) } } }
  })
  for (const { c, pts, over, near, taken, lay } of spans) {
    for (const b of bridges) { const k = near(b.at); if (dist(pts[k]!, b.at) < c.width / 2 + 30 && !taken.some(t => Math.abs(t - k) * STEP < 25)) lay(k) }
    if (c.given) continue
    const free = pts.map((_, k) => over(k) !== null), led = drawn.some(l => crossings(l, c.line).length > 0), every = own ?? (led ? SPARSE : EVERY)
    for (let a = 0; a < pts.length; a++) {
      if (!free[a]) continue
      let b = a
      while (free[b + 1]) b++
      // Bridges that are there already part the stretch, and every gap gets its share.
      const stops = taken.filter(k => k >= a - 8 && k <= b + 8).sort((x, y) => x - y), put = (from: number, to: number, n: number, first: number, all: number) => { for (let j = 0; j < n; j++) { const k = Math.round(from + ((to - from) * (j + first)) / all); if (free[k]) lay(k) } }
      const share = (from: number, to: number) => (Math.abs(to - from) * STEP) / every
      if (!stops.length) { const n = Math.max(taken.length ? 0 : 1, Math.round(share(a, b))); put(a, b, n, 0.5, n) } else {
        for (let j = 0; j + 1 < stops.length; j++) { const n = Math.round(share(stops[j]!, stops[j + 1]!)) - 1; put(stops[j]!, stops[j + 1]!, n, 1, n + 1) }
        for (const [from, to] of [[stops[0]!, a], [stops.at(-1)!, b]] as const) { const n = Math.round(share(from, to) - 0.2); put(from, to, n, 1, n + 0.5) }
      }
      a = b
    }
  }
  // Every island of the town can be reached from the market: where a bridge is missing, one more stands in the middle of its bank.
  const isles = site.plots.map(o => grow(o, 1)), group = isles.map((_, i) => i), root = (i: number): number => (group[i] === i ? i : root(group[i]!)), isleOf = (p: Pt) => isles.findIndex(o => inShape(p, o))
  const sides = ({ banks }: (typeof spans)[number], k: number) => { const [a, b] = banks(k).map(isleOf) as [number, number]; return a >= 0 && b >= 0 ? [root(a), root(b)] as const : null }
  for (const s of spans) for (const k of s.taken) { const ab = sides(s, k); if (ab) group[ab[0]] = ab[1] }
  for (const s of spans.filter(s => !s.c.given)) {
    for (let a = 0; a < s.pts.length; a++) {
      const ab = s.over(a) && sides(s, a)
      if (!ab || ab[0] === ab[1]) continue
      let b = a
      while (b + 1 < s.pts.length && s.over(b + 1) && sides(s, b + 1)?.join() === ab.join()) b++
      s.lay((a + b) >> 1)
      group[ab[0]] = ab[1]
      a = b
    }
  }
}

/** Islands of the town without a bridge. */
export const lonely = (site: Site, now: Shape, bridges: readonly { line: readonly [Pt, Pt] }[]): Shape[] => site.plots.filter(o => { const wide = grow(o, QUAY + 4); return areaOf(common(o, now)) > 1500 && !bridges.some(b => b.line.some(p => inShape(p, wide))) })
