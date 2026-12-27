import { add, dist, lineDistance, pointInRing, scale, sub, unit, type Pt } from '../core/geom.ts'
import { STREET } from './avenues.ts'
import type { Brief } from './brief.ts'
import { areaOf, common, crossings, cut, grow, inShape, join, pieces, simplify, walkLine, type Shape } from './poly.ts'
import { isMain, type Road } from './roads.ts'
import { QUAY, type River, type Site } from './site.ts'
import type { Town } from './town.ts'

/** Metres along a canal between bridges, about as in Amsterdam. */
const EVERY = 100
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
  const pts = walkLine(line, STEP), out: Pt[][] = [[]], { grid: g } = site
  pts.forEach((p, i) => {
    const d = unit(sub(pts[Math.min(pts.length - 1, i + 2)]!, pts[Math.max(0, i - 2)]!)), n: Pt = [-d[1] * side, d[0] * side], q = add(p, scale(n, width / 2 + off))
    const ok = Math.max(Math.abs(q[0]), Math.abs(q[1])) < g.half - 12 && built(add(p, scale(n, width / 2 + QUAY + 3)), q) && g.read(site.sea, q) > off && site.rivers.every(o => lineDistance(q, o.line) > o.width / 2 + off - 0.6)
    if (ok) out.at(-1)!.push(q); else if (out.at(-1)!.length) out.push([])
  })
  return out.filter(l => l.length > 4)
}

/** Edges of the canals inside the town, with the water to the right: here the banks are of stone. */
export const quaysOf = (site: Site, now: Shape): Pt[][] => canalsOf(site).flatMap(c => ([1, -1] as const).flatMap(side => along(site, c, side, 0, p => inShape(p, now)).map(l => { const s = simplify(l, 0.15); return side > 0 ? s : s.reverse() })))

/** Lays streets along the canals and bridges over them, so that no island is cut off. They are added to `roads`. */
export function crossCanals(site: Site, town: Town, roads: Road[], { bridges = [], ways = [] }: Brief): void {
  const all = canalsOf(site), now = town.stages.at(-1) ?? [], main = roads.filter(isMain).map(r => r.line), drawn = roads.filter(r => r.kind === 'avenue').map(r => r.line), { grid: g } = site
  if (!all.length) return
  const built = (p: Pt) => inShape(p, now) && !(town.castle && (pointInRing(p, town.castle) || lineDistance(p, town.castle, true) < 7))
  for (const c of all) for (const side of [1, -1] as const) for (const l of along(site, c, side, STREET, (p, q) => built(p) && !main.some(m => lineDistance(q, m) < 4) && !drawn.some(m => lineDistance(q, m) < 9))) roads.push({ kind: 'street', line: simplify(l, 0.4) })
  for (const c of all) {
    const pts = walkLine(c.line, STEP), off = c.width / 2 + STREET
    /** Straight over the water from quay to quay, when both ends are in the town. */
    const over = (k: number): Pt[] | null => {
      const d = unit(sub(pts[Math.min(pts.length - 1, k + 2)]!, pts[Math.max(0, k - 2)]!)), n: Pt = [-d[1], d[0]], ends = [1, -1].map(s => add(pts[k]!, scale(n, s * off)))
      const sound = [1, -1].every(s => built(add(pts[k]!, scale(n, s * (c.width / 2 + QUAY + 3))))) && ends.every(q => g.read(site.sea, q) > 8) && crossings(ends, c.line).length === 1
      return sound && site.rivers.every(o => o === c || (ends.every(q => lineDistance(q, o.line) > o.width / 2 + 3) && !crossings(ends, o.line).length)) ? ends : null
    }
    const near = (p: Pt) => pts.reduce((b, q, k) => (dist(q, p) < dist(pts[b]!, p) ? k : b), 0), taken = [...roads.map(r => r.line), ...ways.map(w => w.line)].flatMap(l => crossings(l, c.line)).map(h => near(h.at))
    const lay = (k: number) => { const line = over(k); if (line) { roads.push({ kind: 'street', line }); taken.push(k) } }
    for (const b of bridges) { const k = near(b.at); if (dist(pts[k]!, b.at) < c.width / 2 + 30 && !taken.some(t => Math.abs(t - k) * STEP < 25)) lay(k) }
    if (c.given) continue
    const free = pts.map((_, k) => over(k) !== null)
    for (let a = 0; a < pts.length; a++) {
      if (!free[a]) continue
      let b = a
      while (free[b + 1]) b++
      // Bridges that are there already part the stretch, and every gap gets its share.
      const stops = taken.filter(k => k >= a - 8 && k <= b + 8).sort((x, y) => x - y), put = (from: number, to: number, n: number, first: number, all: number) => { for (let j = 0; j < n; j++) { const k = Math.round(from + ((to - from) * (j + first)) / all); if (free[k]) lay(k) } }
      const share = (from: number, to: number) => (Math.abs(to - from) * STEP) / EVERY
      if (!stops.length) { const n = Math.max(1, Math.round(share(a, b))); put(a, b, n, 0.5, n) } else {
        for (let j = 0; j + 1 < stops.length; j++) { const n = Math.round(share(stops[j]!, stops[j + 1]!)) - 1; put(stops[j]!, stops[j + 1]!, n, 1, n + 1) }
        for (const [from, to] of [[stops[0]!, a], [stops.at(-1)!, b]] as const) { const n = Math.round(share(from, to) - 0.2); put(from, to, n, 1, n + 0.5) }
      }
      a = b
    }
  }
}

/** Islands of the town without a bridge. */
export const lonely = (site: Site, now: Shape, bridges: readonly { line: readonly [Pt, Pt] }[]): Shape[] => site.plots.filter(o => { const wide = grow(o, QUAY + 4); return areaOf(common(o, now)) > 1500 && !bridges.some(b => b.line.some(p => inShape(p, wide))) })
