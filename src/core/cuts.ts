import { dist, lerp, unit, type Pt } from './geom.ts'
import { Pit, type Quarry } from './quarry.ts'

/** A ditch dug along a line, before a wall or around a castle. A closed one ends where it begins. */
export interface Moat { pts: readonly Pt[]; width: number }
/** A piece of a ditch with one level of water, or a dry one whose floor follows the land. */
export interface Reach { pts: Pt[]; half: number; /** Height of the water; null when dry. */ water: number | null; /** A dam closes this end against the next piece; an open end runs out into the land. */ dams: [boolean, boolean] }

/** Metres from the lowest bank down to the water, from there to the bed, and the depth of a dry ditch. */
const FREE = 0.9, WET = 1.5, DRY = 2.8
/** Fall of the sides, metres per metre. */
const STEEP = 1.05
/** Banks may differ this much along one level of water, and across it before the ditch stays dry. */
const EVEN = 2.4, LEAST = 14, STEP = 4

/** Shares the ditches out into pieces with water of one level each. */
export function reachesOf(moats: readonly Moat[], height: (x: number, y: number) => number): Reach[] {
  const all = moats.flatMap(({ pts, width }) => {
    const half = width / 2, line: Pt[] = [pts[0]!], closed = pts.length > 3 && dist(pts[0]!, pts.at(-1)!) < 0.5
    for (let i = 1; i < pts.length; i++) { const a = pts[i - 1]!, b = pts[i]!, n = Math.max(1, Math.round(dist(a, b) / STEP)); for (let k = 1; k <= n; k++) line.push(lerp(a, b, k / n)) }
    const banks = line.map((p, i) => {
      const a = line[Math.max(0, i - 1)]!, b = line[Math.min(line.length - 1, i + 1)]!, [x, y] = unit([b[0] - a[0], b[1] - a[1]]), all = [height(...p), height(p[0] - y * half, p[1] + x * half), height(p[0] + y * half, p[1] - x * half)]
      return { low: Math.min(...all), high: Math.max(...all) }
    })
    const last = line.length - 1, pieces: { a: number; b: number; low: number }[] = []
    for (let a = 0; a < last;) {
      let { low, high } = banks[a]!, b = a
      while (b < last) { const next = banks[b + 1]!, l = Math.min(low, next.low), h = Math.max(high, next.high); if (h - l > EVEN) break; low = l; high = h; b++ }
      pieces.push({ a, b: Math.max(b, a + 1), low })
      a = Math.max(b, a + 1)
    }
    const out: Reach[] = []
    for (const { a, b, low } of pieces) {
      const part = line.slice(a, b + 1), long = (b - a) * STEP, before = out.at(-1), whole = long >= Math.min(LEAST, last * STEP) || (b === last && !!before && before.water !== null), water = whole ? Math.round((low - FREE) * 100) / 100 : null
      // Steep pieces in a row are one dry ditch, and a step no higher than a hand needs no dam.
      if (before && (water === null ? before.water === null : before.water !== null && Math.abs(before.water - water) < 0.12)) { before.pts.push(...part.slice(1)); if (water !== null) before.water = Math.min(before.water!, water); continue }
      if (before) before.dams[1] = true
      out.push({ pts: part, half, water, dams: [!!before, false] })
    }
    if (closed && out.length > 1) { out[0]!.dams[0] = true; out.at(-1)!.dams[1] = true }
    return out
  })
  // A ditch that runs into another one shares its water, or a dam holds the higher of the two.
  for (const r of all) for (const i of [0, 1] as const) {
    const end = r.pts.at(i ? -1 : 0)!, other = r.dams[i] ? undefined : all.find(o => o !== r && o.pts.some(p => dist(p, end) < STEP * 0.75))
    if (!other) continue
    if (r.water !== null && other.water !== null && Math.abs(r.water - other.water) < 0.12) r.water = other.water
    else if (r.water !== other.water && ![other.pts[0]!, other.pts.at(-1)!].some((p, k) => other.dams[k as 0 | 1] && dist(p, end) < STEP * 0.75)) r.dams[i] = true
  }
  return all
}

interface Frame { x0: number; y0: number; cell: number; nx: number; ny: number }
/** Everything dug into the ground more finely than its grid can show. Cells of the grid that it touches are drawn anew. */
export class Cuts {
  /** 1 for every cell of the grid with a cut in it, by its first vertex. */
  readonly marks: Uint8Array
  readonly reaches: readonly Reach[]
  private readonly cells = new Map<number, number[]>()
  private readonly legs: { a: Pt; b: Pt; r: Reach }[] = []
  readonly quarries: readonly Quarry[]
  readonly pits: readonly Pit[]
  private readonly holes = new Map<number, Pit>()

  constructor({ x0, y0, cell, nx, ny }: Frame, reaches: readonly Reach[], quarries: readonly Quarry[] = [], height: (x: number, y: number) => number = () => 0) {
    this.reaches = reaches
    this.quarries = quarries
    this.pits = quarries.map(q => new Pit(q, height))
    this.marks = new Uint8Array(nx * ny)
    for (const r of reaches) for (let i = 1; i < r.pts.length; i++) {
      const a = r.pts[i - 1]!, b = r.pts[i]!, n = this.legs.push({ a, b, r }) - 1, col = (x: number) => Math.max(0, Math.min(nx - 2, Math.floor((x - x0) / cell))), row = (y: number) => Math.max(0, Math.min(ny - 2, Math.floor((y - y0) / cell)))
      for (let j = row(Math.min(a[1], b[1]) - r.half); j <= row(Math.max(a[1], b[1]) + r.half); j++) for (let k = col(Math.min(a[0], b[0]) - r.half); k <= col(Math.max(a[0], b[0]) + r.half); k++) {
        const id = j * nx + k, all = this.cells.get(id)
        if (all) all.push(n); else this.cells.set(id, [n])
        this.marks[id] = 1
      }
    }
    for (const pit of this.pits) {
      const b = pit.box
      for (let j = Math.max(0, Math.floor((b.minY - y0) / cell)); j <= Math.min(ny - 2, Math.floor((b.maxY - y0) / cell)); j++) for (let k = Math.max(0, Math.floor((b.minX - x0) / cell)); k <= Math.min(nx - 2, Math.floor((b.maxX - x0) / cell)); k++) { this.holes.set(j * nx + k, pit); this.marks[j * nx + k] = 1 }
    }
  }

  /** The piece of a ditch at a point and how far the point lies from its middle; where two meet, the one that is deeper there. */
  private at(cell: number, x: number, y: number): { r: Reach; d: number } | null {
    let near = Infinity, deep = 0, best: Reach | null = null
    for (const n of this.cells.get(cell) ?? []) {
      const { a, b, r } = this.legs[n]!, dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0, u = x - a[0] - t * dx, v = y - a[1] - t * dy, d = Math.sqrt(u * u + v * v)
      if (r.half - d > deep) { deep = r.half - d; near = d; best = r }
    }
    return best && { r: best, d: near }
  }
  /** Height of the ground at a point of a marked cell, where the bare land has the height `z`. */
  floor(cell: number, x: number, y: number, z: number): number {
    const o = this.at(cell, x, y)
    if (!o) return this.holes.get(cell)?.floor([x, y], z) ?? z
    const bed = o.r.water === null ? z - DRY : Math.min(z, o.r.water - WET)
    return Math.max(bed, z - (o.r.half - o.d) * STEEP)
  }
  /** Level of the water at a point of a marked cell, null where there is none. */
  water(cell: number, x: number, y: number): number | null { return this.at(cell, x, y)?.r.water ?? null }
}
