import { bounds, dist, lineDistance, pointInRing, signedArea, type Pt, type Ring } from '../core/geom.ts'
import { noise2, Rng } from '../core/random.ts'
import type { Brief } from './brief.ts'
import { insideOf } from './field.ts'
import { areaOf, band, common, cut, edgeDistance, grow, inShape, join, lengthOf, pieces, simplify, soften, stretches, type Shape } from './poly.ts'
import { isMain, widthOf, type Bridge, type Road } from './roads.ts'
import { castleRoom, marshNear, NEAR, QUAY, SETBACK, type Site } from './site.ts'

/** A road over a marsh, on a bank of stone. */
export interface Dyke { line: Pt[]; width: number }
/** Wet land around the town: nobody builds there. */
export interface Marsh { land: Shape; /** Open water in it. */ pools: Ring[]; dykes: Dyke[] }

/** A marsh smaller than this is only a wet meadow, in square metres. */
export const LEAST_MARSH = 2500
/** Dry ground around the border of the town and around what is drawn in a marsh. */
const DRY = 14
/** Height of the wet land above the sea, and how much it varies. */
const LOW = 1, WAVE = 0.3
/** The land goes down to the marsh by one metre in so many. */
const FALL = 9
/** Most pools on one map, and the least way between two of them. */
const POOLS = 160, APART = 78
/** A border drawn this near to the edge of the map means the edge. */
const EDGE = 90
const facing = (r: readonly Pt[]): Ring => (signedArea(r) > 0 ? [...r] : [...r].reverse())
const round = ([x, y]: Pt, r: number): Shape => band([[x - 0.1, y], [x + 0.1, y]], 2 * r, true)

/** Lowers the land below the marshes of the brief and takes it from the building land. What else the brief gives a place stays dry. */
export function sink(site: Site, brief: Brief): Site {
  if (!brief.marshes) return site
  const { grid: g } = site, past = (v: number) => (Math.abs(v) > g.half - EDGE ? Math.sign(v) * (g.half + 50) : v), out = ([x, y]: Pt): Pt => [past(x), past(y)], free = !brief.outline
  // What the brief gives a place gets dry ground, but only where the marsh would come too near: a place the generator chose is never there.
  const wants: { at: Pt; near: number; dry: number }[] = [
    ...brief.pins.flatMap(p => (p.at && p.strength !== 'free' ? p.what === 'market' ? [{ at: p.at, near: free ? NEAR.market : 0, dry: free ? 0.35 * site.R : 0 }] : p.what === 'castle' ? [{ at: p.at, near: castleRoom(brief.population), dry: castleRoom(brief.population) }] : p.what === 'harbour' ? [{ at: p.at, near: NEAR.harbour, dry: 55 }] : [] : [])),
    ...(free ? brief.nuclei ?? [] : []).flatMap(n => (n.at ? [{ at: n.at, near: NEAR.nucleus, dry: 0.3 * site.R * Math.sqrt(n.share ?? 0.3) }] : [])),
  ].filter(o => o.dry)
  const dry = join([], ...(brief.outline ?? []).map(r => grow([facing(r)], DRY)), ...(brief.squares ?? []).map(r => grow([facing(r)], DRY)), ...(brief.halls ?? []).map(h => round(h.at, Math.hypot(...h.size) / 2 + DRY)), ...(brief.castles ?? []).map(o => grow([facing(o.line)], DRY)), ...(brief.greens ?? []).map(o => grow([facing(o.line)], 4)))
  let marsh = cut(common(join([], ...brief.marshes.map(r => [facing(r.map(out))])), site.firm), dry)
  // Without a border the town needs land in the middle of the map to grow on.
  const middle = common(round([0, 0], 1.2 * site.R), site.firm)
  if (free && areaOf(common(marsh, middle)) > 0.25 * areaOf(middle)) marsh = cut(marsh, middle)
  for (const o of wants) if (marshNear(marsh, o.at, o.near)) marsh = cut(marsh, round(o.at, o.dry))
  marsh = pieces(marsh).filter(p => areaOf(p) >= LEAST_MARSH).flat()
  if (!marsh.length) return { ...site, marsh }
  // Metres from the dry land; the edge of the map and the water are no land to come down from.
  // The outermost cells lie right on the edge, where no shape holds them.
  const b = bounds(marsh), rim = g.half - 1, inner = (v: number) => Math.max(-rim, Math.min(rim, v)), wet = new Uint8Array(g.size), sure = insideOf(g, marsh), far = g.make((x, y, k) => { const p: Pt = [inner(x), inner(y)]; if (p[0] === x && p[1] === y ? sure[k] : p[0] > b.minX && p[0] < b.maxX && p[1] > b.minY && p[1] < b.maxY && inShape(p, marsh)) { wet[k] = 1; return 1e5 } return site.sea[k]! > SETBACK && site.bank[k]! > QUAY ? 0 : 1e5 }), { nx, ny, cell } = g, slant = cell * Math.SQRT2
  const relax = (k: number, i: number, j: number, di: number, dj: number, w: number) => { const a = i + di, c = j + dj; if (a >= 0 && a < nx && c >= 0 && c < ny) far[k] = Math.min(far[k]!, far[c * nx + a]! + w) }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; relax(k, i, j, -1, 0, cell); relax(k, i, j, 0, -1, cell); relax(k, i, j, -1, -1, slant); relax(k, i, j, 1, -1, slant) }
  for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; relax(k, i, j, 1, 0, cell); relax(k, i, j, 0, 1, cell); relax(k, i, j, 1, 1, slant); relax(k, i, j, -1, 1, slant) }
  const height = site.height.map((h, k) => {
    if (!wet[k]) return h
    const [x, y] = g.at(k), low = Math.min(h, LOW + (noise2(x / 45 + 30, y / 45 + 30, brief.seed) - 0.5) * 2 * WAVE), t = Math.min(1, far[k]! / Math.max(18, (h - low) * FALL))
    return h + (low - h) * t * t * (3 - 2 * t)
  })
  const ponds = (brief.ponds ?? []).map(r => grow([facing(r)], 6))
  return { ...site, height, marsh, bog: wet, firm: cut(site.firm, ponds.length ? cut(marsh, join(...ponds)) : marsh) }
}

/** A road that goes on from the end of a main street is as wide as the street: they are one causeway. */
export function widen(site: Site, roads: readonly Road[]): void {
  if (site.bog) for (const r of roads) if (r.kind === 'trade') { const a = roads.find(o => o.kind === 'avenue' && [o.line[0]!, o.line.at(-1)!].some(q => dist(q, r.line.at(-1)!) < 2)); if (a) r.width = Math.max(widthOf(a), widthOf(r)) }
}

/** Every stretch of a main road that lies in a marsh. Bridges stand on their own feet. */
function dykesOf(site: Site, roads: readonly Road[], bridges: readonly Bridge[]): Dyke[] {
  // A dry spot of a few metres is not worth going down for.
  const bog = grow(grow(site.marsh, DRY), -DRY), b = bounds(bog)
  const all = roads.filter(isMain).flatMap(r => {
    const mine = bridges.filter(o => o.line.some(q => lineDistance(q, r.line) < 30))
    return stretches(r.line, q => q[0] > b.minX && q[0] < b.maxX && q[1] > b.minY && q[1] < b.maxY && inShape(q, bog) && !mine.some(o => lineDistance(q, o.line) < o.width / 2 + 3)).filter(l => lengthOf(l) > 24).map((line): Dyke => ({ line, width: widthOf(r) }))
  })
  // A road that goes on where another ends is one bank with it.
  for (let i = 0; i < all.length; i++) for (let k = i + 1; k < all.length; k++) {
    const a = all[i]!, o = all[k]!
    if (a.width !== o.width) continue
    const back = [...o.line].reverse(), end = a.line.at(-1)!, start = a.line[0]!, line = dist(end, o.line[0]!) < 2 ? [...a.line, ...o.line.slice(1)] : dist(end, back[0]!) < 2 ? [...a.line, ...back.slice(1)] : dist(start, o.line.at(-1)!) < 2 ? [...o.line, ...a.line.slice(1)] : dist(start, o.line[0]!) < 2 ? [...back, ...a.line.slice(1)] : null
    if (line) { a.line = line; all.splice(k, 1); k = i }
  }
  return all
}

/** Pools of open water, fewer and larger in a wide marsh, away from the roads and the edge. */
function poolsIn(site: Site, brief: Brief, roads: readonly Road[]): Ring[] {
  const { marsh, grid: g } = site, b = bounds(marsh), step = Math.max(APART, Math.sqrt(areaOf(marsh) / POOLS) * 1.05), out: Ring[] = [], half = g.half - 40, near = roads.map(r => ({ r, b: bounds([r.line]) }))
  for (let y = b.minY + step / 2; y < b.maxY; y += step) for (let x = b.minX + step / 2; x < b.maxX; x += step) {
    const r = new Rng(brief.seed, 28, Math.round(x), Math.round(y)), at: Pt = [x + r.range(-0.36, 0.36) * step, y + r.range(-0.36, 0.36) * step], size = r.range(0.09, 0.24) * Math.min(150, step), turn = r.range(0, Math.PI), long = r.range(1, 1.9), c = Math.cos(turn), s = Math.sin(turn)
    if (out.length >= POOLS || r.chance(0.2) || Math.max(Math.abs(at[0]), Math.abs(at[1])) > half || !inShape(at, marsh)) continue
    const ring = soften(Array.from({ length: 9 }, (_, i): Pt => { const a = (i / 9) * Math.PI * 2, d = size * r.range(0.62, 1.15), u = Math.cos(a) * d * long, v = Math.sin(a) * d; return [at[0] + u * c - v * s, at[1] + u * s + v * c] }), 1, true), reach = size * long * 1.2
    if (ring.some(q => !inShape(q, marsh)) || edgeDistance(at, marsh) < reach + 12) continue
    if (near.some(o => at[0] > o.b.minX - reach - 30 && at[0] < o.b.maxX + reach + 30 && at[1] > o.b.minY - reach - 30 && at[1] < o.b.maxY + reach + 30 && ring.some(q => lineDistance(q, o.r.line) < widthOf(o.r) / 2 + 12))) continue
    if (brief.ponds?.some(p => pointInRing(at, p) || ring.some(q => lineDistance(q, p, true) < 14 || pointInRing(q, p))) || out.some(o => dist(o[0]!, at) < step && ring.some(q => lineDistance(q, o, true) < 10))) continue
    out.push(simplify(ring, 0.4, true))
  }
  return out
}

/** What the town has around it on all sides it drains and builds on; the rest stays wet. */
export function layMarsh(whole: Site, brief: Brief, roads: readonly Road[], bridges: readonly Bridge[], town: Shape): Marsh {
  const site = areaOf(common(whole.marsh, town)) > 5 ? { ...whole, marsh: pieces(cut(whole.marsh, grow(town, 2))).filter(p => areaOf(p) >= LEAST_MARSH).flat() } : whole
  return site.marsh.length ? { land: site.marsh, pools: poolsIn(site, brief, roads), dykes: dykesOf(site, roads, bridges) } : { land: [], pools: [], dykes: [] }
}
