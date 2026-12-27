import { type Pt } from './geom.ts'

/** Body of the walker, metres. */
export const EYE = 1.7
const RADIUS = 0.35, STEP_UP = 0.55, STRIDE = 0.2
/** The body is checked at these heights above the feet; lower things are steps, higher ones pass overhead. */
const SLICES = [0.65, 1.1, 1.55]
const TILE = 2

export interface Triangles { positions: ArrayLike<number>; indices: ArrayLike<number> }

/** Triangles near the ground, sorted into map tiles. */
export class Solid {
  private readonly tiles = new Map<number, number[]>()
  private readonly p: ArrayLike<number>
  private readonly ix: ArrayLike<number>
  readonly box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }

  constructor({ positions: p, indices: ix }: Triangles, level: (x: number, y: number) => number) {
    this.p = p
    this.ix = ix
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t]! * 3, b = ix[t + 1]! * 3, c = ix[t + 2]! * 3
      const x0 = Math.min(p[a]!, p[b]!, p[c]!), x1 = Math.max(p[a]!, p[b]!, p[c]!), y0 = Math.min(p[a + 1]!, p[b + 1]!, p[c + 1]!), y1 = Math.max(p[a + 1]!, p[b + 1]!, p[c + 1]!)
      // Roofs are out of reach.
      if (Math.min(p[a + 2]!, p[b + 2]!, p[c + 2]!) > level((x0 + x1) / 2, (y0 + y1) / 2) + 9) continue
      this.box.minX = Math.min(this.box.minX, x0); this.box.maxX = Math.max(this.box.maxX, x1)
      this.box.minY = Math.min(this.box.minY, y0); this.box.maxY = Math.max(this.box.maxY, y1)
      for (let i = Math.floor(x0 / TILE); i <= Math.floor(x1 / TILE); i++) for (let j = Math.floor(y0 / TILE); j <= Math.floor(y1 / TILE); j++) {
        const k = key(i, j), list = this.tiles.get(k)
        if (list) list.push(t); else this.tiles.set(k, [t])
      }
    }
  }

  near(x: number, y: number, r: number): boolean { const b = this.box; return x > b.minX - r && x < b.maxX + r && y > b.minY - r && y < b.maxY + r }

  /** Highest walkable surface at a point that is not above `limit`. */
  floor(x: number, y: number, limit: number): number {
    let best = -Infinity
    const { p, ix } = this
    for (const t of this.tiles.get(key(Math.floor(x / TILE), Math.floor(y / TILE))) ?? []) {
      const a = ix[t]! * 3, b = ix[t + 1]! * 3, c = ix[t + 2]! * 3
      const ux = p[b]! - p[a]!, uy = p[b + 1]! - p[a + 1]!, uz = p[b + 2]! - p[a + 2]!, vx = p[c]! - p[a]!, vy = p[c + 1]! - p[a + 1]!, vz = p[c + 2]! - p[a + 2]!
      const nz = ux * vy - uy * vx
      if (nz < 1e-9 || nz < 0.6 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, nz)) continue
      const dx = x - p[a]!, dy = y - p[a + 1]!, s = (dx * vy - dy * vx) / nz, q = (ux * dy - uy * dx) / nz
      if (s < -1e-4 || q < -1e-4 || s + q > 1.0001) continue
      const z = p[a + 2]! + s * uz + q * vz
      if (z <= limit && z > best) best = z
    }
    return best
  }

  /** Moves a circle at height z out of the geometry. */
  push(at: [number, number], z: number, r: number): void {
    const { p, ix } = this, x0 = Math.floor((at[0] - r) / TILE), x1 = Math.floor((at[0] + r) / TILE), y0 = Math.floor((at[1] - r) / TILE), y1 = Math.floor((at[1] + r) / TILE)
    for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) for (const t of this.tiles.get(key(i, j)) ?? []) {
      // The slice of a triangle at height z is a segment.
      let n = 0, ax = 0, ay = 0, bx = 0, by = 0
      for (let e = 0; e < 3; e++) {
        const a = ix[t + e]! * 3, b = ix[t + ((e + 1) % 3)]! * 3, za = p[a + 2]! - z, zb = p[b + 2]! - z
        if (za > 0 === zb > 0) continue
        const k = za / (za - zb), x = p[a]! + (p[b]! - p[a]!) * k, y = p[a + 1]! + (p[b + 1]! - p[a + 1]!) * k
        if (n++) { bx = x; by = y } else { ax = x; ay = y }
      }
      if (n < 2) continue
      const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, k = l > 0 ? Math.max(0, Math.min(1, ((at[0] - ax) * dx + (at[1] - ay) * dy) / l)) : 0
      pushFrom(at, ax + dx * k, ay + dy * k, r)
    }
  }
}

const key = (i: number, j: number) => (i + 32768) * 65536 + j + 32768

function pushFrom(at: [number, number], x: number, y: number, r: number): void {
  const ox = at[0] - x, oy = at[1] - y, d = Math.hypot(ox, oy)
  if (d < r && d > 1e-6) { at[0] = x + (ox / d) * r; at[1] = y + (oy / d) * r }
}

export interface World {
  /** Terrain without buildings. */
  level: (x: number, y: number) => number
  /** Ground lower than this is under water. */
  shore: number
  inside: (x: number, y: number) => boolean
  /** Height of still water at a point, for ditches one crosses by a bridge. */
  still?: (x: number, y: number) => number
  solids: (x: number, y: number) => Iterable<Solid>
  /** Trees and, marked, things that stand about. */
  trunks: (x: number, y: number) => Iterable<{ x: number; y: number; r: number; thing?: boolean }>
}

/** Somebody on foot: slides along walls, climbs low steps, stays out of the water. */
export class Walker {
  at: Pt = [0, 0]
  /** Height of the feet. */
  z = 0
  private readonly world: World
  constructor(world: World) { this.world = world }

  place(at: Pt): void { this.at = at; this.z = this.stands(at) }

  /** Height of the feet at a place one comes to from nowhere: on top of what has no room for a person below it. */
  private stands(at: Pt): number {
    let z = this.floor(at, this.world.level(...at) + STEP_UP)
    for (let k = 0; k < 4; k++) { const above = this.floor(at, z + EYE + 0.4); if (above <= z) break; z = above }
    return z
  }

  /** True when a person can stand there without being pushed aside. */
  fits(at: Pt): boolean {
    const w = this.world
    if (!w.inside(...at) || w.level(...at) < Math.max(w.shore, w.still?.(...at) ?? -Infinity)) return false
    const p = this.settle(at, this.stands(at))
    return Math.hypot(p[0] - at[0], p[1] - at[1]) < 1e-3
  }

  clearOfTrees(at: Pt, air: number): boolean {
    for (const t of this.world.trunks(...at)) if (!t.thing && Math.hypot(t.x - at[0], t.y - at[1]) < air) return false
    return true
  }

  move(dx: number, dy: number): void {
    const n = Math.ceil(Math.hypot(dx, dy) / STRIDE)
    for (let i = 0; i < n; i++) {
      const [x, y] = this.at
      // In a corner or at the water's edge try to slide along one axis.
      if (!this.try([x + dx / n, y + dy / n]) && !this.try([x + dx / n, y]) && !this.try([x, y + dy / n])) return
    }
  }

  private try(to: Pt): boolean {
    const from = this.at, p = this.settle(to, this.z), w = this.world
    // Two walls that push against each other must not let anyone through.
    if (Math.hypot(p[0] - from[0], p[1] - from[1]) > STRIDE * 1.5 || !w.inside(...p)) return false
    const again = this.settle(p, this.z)
    if (Math.hypot(again[0] - p[0], again[1] - p[1]) > 0.02) return false
    const z = this.floor(p, this.z + STEP_UP)
    if (z < Math.max(w.shore, w.still?.(...p) ?? -Infinity)) return false
    this.at = p
    this.z = z
    return true
  }

  private floor(at: Pt, limit: number): number {
    let z = this.world.level(...at)
    for (const s of this.world.solids(...at)) if (s.near(at[0], at[1], 0)) z = Math.max(z, s.floor(at[0], at[1], limit))
    return z
  }

  private settle(at: Pt, z: number): Pt {
    const p: [number, number] = [at[0], at[1]]
    for (let pass = 0; pass < 3; pass++) {
      for (const s of this.world.solids(...at)) if (s.near(p[0], p[1], RADIUS)) for (const h of SLICES) s.push(p, z + h, RADIUS)
      for (const t of this.world.trunks(...at)) pushFrom(p, t.x, t.y, t.r + RADIUS)
    }
    return p
  }
}
