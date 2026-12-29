import { bounds, dist, lerp, pointInRing, signedArea, type Box, type Pt, type Ring } from '../core/geom.ts'
import type { Make } from '../core/makes.ts'
import { housesAlong } from '../core/longhouse.ts'
import { boxOf, cornerOf } from '../plan/faces.ts'
import { areaOf, common, cut, join, pieces, simplify } from '../plan/poly.ts'
import { UNIT, type Item, type Kings, type Path } from './read.ts'

/** A house as it goes into the map. */
export interface Home { ring: Ring; make: Make }

/** Eaves of the drawn roofs, units: the walls stand this far inside them. */
const EAVES = 0.07
/** Outlines of roofs in units, `[from, to]` along the house and across it. Measured on finished pictures, since the file only names the kind. */
type Roof = readonly (readonly [x0: number, x1: number, y0: number, y1: number])[]
const mid = (long: number, wide: number): Roof => [[-long / 2, long / 2, -wide / 2, wide / 2]]
const ROOFS: Record<string, Roof> = {
  cottage_a: mid(1.9, 1.3), cottage_b: mid(1.5, 1.05), cottage_c: mid(1.3, 0.9), cottage_cb: mid(1.2, 0.8),
  tiles_a: mid(1.1, 1.2), tiles_ab: mid(2, 1.85), tiles_b: [[-1.9, 1.7, -1, 1]], tiles_c: [[-1.9, 1.7, -1, 1]], tiles_cb: mid(1.9, 1.9), tiles_d: [[-1.7, 1.9, -0.95, 1.05], [-1.65, 0.4, -2, -0.9]],
  wooden_a: mid(1.6, 1.55), wooden_b: mid(2, 1.5), wooden_bb: mid(2, 1.7), wooden_c: [[-1, 1, -1.45, 0.8]], wooden_d: mid(2, 1.1), wooden_e: [[-1.7, 1.8, -0.85, 0.85]],
}
/** Objects of the workshop by their titles, as houses. The size is of one with the scale 1, in units. */
const STEAM: readonly (readonly [RegExp, Make, Roof | number])[] = [
  [/ruined house|burned ruin/, 'ruin', mid(2, 1.6)], [/tower in ruin|broken tower/, 'stump', 1], [/lighthouse(?!2)/, 'beacon', 0.9], [/moulin|windmill/, 'mill', 1.1],
  [/warehouse/, 'store', mid(3.4, 2)], [/manor|highborn/, 'manor', mid(3.6, 2.6)], [/arab house/, 'flat', mid(2, 1.8)], [/\bhouse\b|\bhut\b|cottage/, 'wood', mid(2, 1.6)],
]

const put = ({ at, turn, long, wide }: Item, [x0, x1, y0, y1]: Roof[number], inset: number): Ring => {
  const a = (turn * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), e = [x0 * long + inset, x1 * long - inset, y0 * wide + inset, y1 * wide - inset] as const
  return ([[e[0], e[2]], [e[1], e[2]], [e[1], e[3]], [e[0], e[3]]] as const).map(([x, y]): Pt => [at[0] + (x * c - y * s) * UNIT, at[1] + (x * s + y * c) * UNIT])
}
const round = ({ at, turn, long, wide }: Item, r: number, n = 8): Ring => Array.from({ length: n }, (_, i): Pt => { const a = (turn * Math.PI) / 180 + ((i + 0.5) * 2 * Math.PI) / n, by = (r * UNIT * (long + wide)) / 2; return [at[0] + Math.cos(a) * by, at[1] + Math.sin(a) * by] })

/** What a thing is when it is a house. */
export function homeOf(o: Item): Home | null {
  if (o.steam) {
    const known = STEAM.find(([r]) => r.test(o.kind))
    if (!known) return null
    return { ring: typeof known[2] === 'number' ? round(o, known[2]) : put(o, known[2][0]!, EAVES), make: known[1] }
  }
  if (o.kind === 'tavern_a') return { ring: put(o, mid(3.8, 2.1)[0]!, EAVES), make: 'inn' }
  const kind = /^hut_(.+)$/.exec(o.kind)?.[1]
  if (!kind) return null
  const make: Make = kind.startsWith('cottage') ? 'straw' : kind.startsWith('wooden') ? 'wood' : 'tiles', roof = ROOFS[kind] ?? mid(1.6, 1.3), parts = roof.map(r => put(o, r, EAVES))
  return { make, ring: parts.length > 1 ? pieces(join([], ...parts.map(r => [r])))[0]?.[0] ?? parts[0]! : parts[0]! }
}

/** Roofs drawn along a line. */
function strips(p: Path): Home[] {
  const make: Make | null = p.kind === 'roof_tiles' ? 'tiles' : p.kind === 'roof_wooden' ? 'wood' : p.kind === 'roof_thatched' ? 'straw' : null
  if (!make) return []
  const wide = p.pieces.length ? p.pieces.reduce((a, b) => a + b, 0) / p.pieces.length : 1
  return housesAlong(p.line, Math.max(3, Math.min(30, (2 * wide - 2 * EAVES) * UNIT)), p.closed).map(ring => ({ ring, make }))
}

/** Houses are smaller than this only by mistake, square metres. */
const LEAST = 13
const KEPT: ReadonlySet<Make> = new Set(['tower', 'dome', 'mill', 'beacon', 'stump', 'manor'])

/** Corners that a wall can stand on: no hair-thin steps. */
function sound(ring: Ring): Ring | null {
  let r = simplify(ring, 0.25, true)
  for (let i = 0; i < r.length && r.length > 3;) if (dist(r[i]!, r[(i + 1) % r.length]!) < 0.7) { const k = (i + 1) % r.length, m = lerp(r[i]!, r[k]!, 0.5); r = r.map((p, j) => (j === i ? m : p)).filter((_, j) => j !== k); i = 0 } else i++
  for (let i = 0; i < r.length && r.length > 3;) if (cornerOf(r, i) < 0.35 || cornerOf(r, i) > 3.1) { r = r.filter((_, j) => j !== i); i = 0 } else i++
  if (r.length < 3 || signedArea(r) < LEAST) return null
  return boxOf(r).wide > 2.4 ? r : null
}

/** Houses drawn over one another become one house where the roofs are alike, and otherwise the smaller one ends at the wall of the larger. */
/** `towers` stand there already. */
export function houses({ items, paths }: Kings, towers: readonly Home[] = []): Home[] {
  const drawn = [...towers, ...paths.flatMap(strips), ...items.flatMap(o => { const h = homeOf(o); return h ? [h] : [] })].filter(h => signedArea(h.ring) > LEAST)
  // Towers win the ground they stand on, then the largest.
  const order = drawn.map(h => ({ ...h, area: signedArea(h.ring), first: KEPT.has(h.make) })).sort((a, b) => Number(b.first) - Number(a.first) || b.area - a.area)
  const done: (Home & { box: Box; area: number })[] = [], cells = new Map<string, Set<number>>(), SIDE = 25
  const cellsOf = (b: Box): string[] => { const out: string[] = []; for (let i = Math.floor(b.minX / SIDE); i <= b.maxX / SIDE; i++) for (let j = Math.floor(b.minY / SIDE); j <= b.maxY / SIDE; j++) out.push(`${i},${j}`); return out }
  const note = (i: number) => { for (const c of cellsOf(done[i]!.box)) { const s = cells.get(c); if (s) s.add(i); else cells.set(c, new Set([i])) } }
  for (const h of order) {
    let ring: Ring | null = h.ring
    const box = bounds([ring]), beside = [...new Set(cellsOf(box).flatMap(c => [...(cells.get(c) ?? [])]))].filter(i => { const b = done[i]!.box; return b.minX < box.maxX && b.maxX > box.minX && b.minY < box.maxY && b.maxY > box.minY }).sort((a, b) => a - b)
    const over = beside.map(i => ({ i, by: areaOf(common([h.ring], [done[i]!.ring])) })).filter(o => o.by > 0.05)
    if (over.reduce((s, o) => s + o.by, 0) > 0.72 * h.area) continue
    const [most] = [...over].sort((a, b) => b.by - a.by)
    if (most && over.length === 1 && done[most.i]!.make === h.make && !h.first && most.by > 0.12 * h.area) {
      const one = pieces(join([done[most.i]!.ring], [ring])), whole = one.length === 1 && one[0]!.length === 1 ? sound(one[0]![0]!) : null
      if (whole && whole.length <= 10 && signedArea(whole) < 900) { const o = done[most.i]!; done[most.i] = { ...o, ring: whole, box: bounds([whole]), area: signedArea(whole) }; note(most.i); continue }
    }
    if (over.length) { const rest = pieces(cut([ring], join([], ...over.map(o => [done[o.i]!.ring])))).filter(s => s.length === 1).sort((a, b) => areaOf(b) - areaOf(a))[0]; ring = rest ? sound(rest[0]!) : null }
    if (!ring || ring.length > 14) continue
    done.push({ ring, make: h.make, box: bounds([ring]), area: signedArea(ring) })
    note(done.length - 1)
  }
  // A tidied corner may lean over a neighbour by a hand; what overlaps more than that goes.
  return done.map(({ ring, make }) => ({ ring, make }))
}

/** The wall with the door: the one that a way passes, with free ground before it. */
export function frontOf(ring: Ring, all: { find: (p: Pt) => boolean }, way: (p: Pt) => number): number {
  let best = -1, least = Infinity
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!, l = dist(a, b), m = lerp(a, b, 0.5), n: Pt = [(b[1] - a[1]) / l, (a[0] - b[0]) / l]
    if (l < 2.2 || [0.8, 2].some(d => all.find([m[0] + n[0] * d, m[1] + n[1] * d]))) return
    const d = way([m[0] + n[0], m[1] + n[1]]) - Math.min(l, 9) * 0.25
    if (d < least) { least = d; best = i }
  })
  return least < 30 ? best : -1
}

/** Finds whether a point lies in one of many outlines. */
export function lookup(rings: readonly Ring[]): { find: (p: Pt) => boolean } {
  const SIDE = 20, cells = new Map<string, Ring[]>()
  for (const r of rings) { const b = bounds([r]); for (let i = Math.floor(b.minX / SIDE); i <= b.maxX / SIDE; i++) for (let j = Math.floor(b.minY / SIDE); j <= b.maxY / SIDE; j++) { const k = `${i},${j}`, l = cells.get(k); if (l) l.push(r); else cells.set(k, [r]) } }
  return { find: p => (cells.get(`${Math.floor(p[0] / SIDE)},${Math.floor(p[1] / SIDE)}`) ?? []).some(r => pointInRing(p, r)) }
}
