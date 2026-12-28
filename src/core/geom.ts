/** Map coordinates: x east, y north, metres. Rings are counter-clockwise and not closed. */
export type Pt = readonly [number, number]
export type Ring = readonly Pt[]

export const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]]
export const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]]
export const scale = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k]
export const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
export const dot = (a: Pt, b: Pt): number => a[0] * b[0] + a[1] * b[1]
export const cross = (a: Pt, b: Pt): number => a[0] * b[1] - a[1] * b[0]
export const dist = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1])
/** The same as `dist(a, b) < r`, but the root is taken only when it is a close call. */
export const closer = (a: Pt, b: Pt, r: number): boolean => {
  if (!(r > 0)) return false
  const x = a[0] - b[0], y = a[1] - b[1], q = x * x + y * y, m = r * r
  return q < m * (1 - 1e-9) || (q < m * (1 + 1e-9) && Math.hypot(x, y) < r)
}
export const unit = (a: Pt): Pt => {
  const l = Math.hypot(a[0], a[1])
  return l > 1e-9 ? [a[0] / l, a[1] / l] : [1, 0]
}
/** Outward normal of a directed edge of a counter-clockwise ring. */
export const outward = (a: Pt, b: Pt): Pt => unit([b[1] - a[1], a[0] - b[0]])

export function signedArea(r: Ring): number {
  let s = 0
  // Written out here and below: browsers take their time over many small calls.
  for (let i = 0, n = r.length; i < n; i++) { const a = r[i]!, b = r[i + 1 < n ? i + 1 : 0]!; s += a[0] * b[1] - a[1] * b[0] }
  return s / 2
}

/** A ring that is asked about very often: which way it runs and its edges by level strips, so that a question looks at a few of them. */
class Shore {
  readonly sea: boolean
  private readonly ring: Ring
  private readonly low: number
  private readonly high: number
  private readonly left: number
  private readonly right: number
  private readonly k: number
  private readonly strips: number[][] = []
  constructor(r: Ring) {
    const b = bounds([r]), n = Math.min(512, Math.ceil(r.length / 3))
    this.ring = r
    this.sea = signedArea(r) > 0
    this.low = b.minY; this.high = b.maxY; this.left = b.minX; this.right = b.maxX
    this.k = b.maxY > b.minY ? (n - 1e-6) / (b.maxY - b.minY) : 0
    for (let i = 0; i < n; i++) this.strips.push([])
    r.forEach((a, i) => { const y = r.at(i - 1)![1], s = Math.floor((Math.min(a[1], y) - this.low) * this.k), t = Math.floor((Math.max(a[1], y) - this.low) * this.k); for (let j = s; j <= t; j++) this.strips[j]!.push(i) })
  }
  /** The same answer as `pointInRing`. */
  has(p: Pt): boolean {
    const [x, y] = p
    if (!(y >= this.low && y <= this.high && x <= this.right + 1e-6)) return false
    if (x < this.left - 1e-6 && y > this.low && y < this.high) return false
    const r = this.ring
    let inside = false
    for (const i of this.strips[Math.floor((y - this.low) * this.k)]!) {
      const a = r[i]!, b = r[i ? i - 1 : r.length - 1]!
      if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside
    }
    return inside
  }
}
const shores = new WeakMap<Ring, Shore>()
const shoreOf = (r: Ring): Shore => { let s = shores.get(r); if (!s) shores.set(r, (s = new Shore(r))); return s }

/** Water with islands in it: outlines of islands run the other way round. */
export function inWater(p: Pt, water: readonly Ring[]): boolean {
  let wet = false
  for (const r of water) {
    const s = shoreOf(r)
    if (s.sea === wet || !s.has(p)) continue
    if (!s.sea) return false
    wet = true
  }
  // An island may come before the sea around it.
  return wet && !water.some(r => { const s = shoreOf(r); return !s.sea && s.has(p) })
}

export function centroid(r: Ring): Pt {
  const o = r[0]!
  let a = 0, x = 0, y = 0
  for (let i = 0; i < r.length; i++) {
    const p = sub(r[i]!, o), q = sub(r[(i + 1) % r.length]!, o), c = cross(p, q)
    a += c
    x += (p[0] + q[0]) * c
    y += (p[1] + q[1]) * c
  }
  if (Math.abs(a) < 1e-9) return o
  return [o[0] + x / (3 * a), o[1] + y / (3 * a)]
}

export function pointInRing(p: Pt, r: Ring): boolean {
  const x = p[0], y = p[1], n = r.length
  if (!n) return false
  let inside = false, b = r[n - 1]!, high = b[1] > y
  for (let i = 0; i < n; i++) {
    const a = r[i]!, up = a[1] > y
    if (up !== high && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside
    b = a
    high = up
  }
  return inside
}

export function segmentDistance(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy
  const t = l > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)
}

export function lineDistance(p: Pt, line: readonly Pt[], closed = false): number {
  // Asked millions of times. Squares tell which segments may be the nearest, and only those are measured properly.
  const n = line.length, x = p[0], y = p[1]
  let m = Infinity, near = Infinity, a = closed ? line[n - 1] : line[0]
  for (let i = closed ? 0 : 1; i < n; i++) {
    const b = line[i]!, ax = a![0], ay = a![1], dx = b[0] - ax, dy = b[1] - ay, l = dx * dx + dy * dy, s = l > 0 ? ((x - ax) * dx + (y - ay) * dy) / l : 0, t = s > 0 ? (s < 1 ? s : 1) : 0, u = x - ax - t * dx, v = y - ay - t * dy, q = u * u + v * v
    if (q < near) { const d = Math.hypot(u, v); if (d < m) m = d; near = q * (1 + 1e-9) }
    a = b
  }
  return m
}

/** `lineDistance` less half the width to the nearest of many lines, for a question at every cell of a grid. Runs of segments lie in boxes, and a box farther than the best so far is passed over. */
export function nearestOf(lines: readonly { line: readonly Pt[]; width: number; closed?: boolean }[]): (x: number, y: number) => number {
  const RUN = 6, runs: { half: number; line: readonly Pt[]; from: number; to: number; x0: number; y0: number; x1: number; y1: number }[] = []
  for (const { line: l, width, closed } of lines) for (const line of [closed ? [...l, l[0]!] : l]) for (let from = 0; from < line.length - 1; from += RUN) {
    const to = Math.min(line.length - 1, from + RUN), part = line.slice(from, to + 1), xs = part.map(p => p[0]), ys = part.map(p => p[1])
    runs.push({ half: width / 2, line, from, to, x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) })
  }
  // Neighbouring cells mostly have the same nearest run, so the last one is asked first.
  let last = 0
  return (x, y) => {
    let best = Infinity
    const p: Pt = [x, y], first = last
    const ask = (k: number) => {
      const r = runs[k]!, dx = Math.max(r.x0 - x, 0, x - r.x1), dy = Math.max(r.y0 - y, 0, y - r.y1), most = best + r.half
      if (most < 0 || dx * dx + dy * dy > most * most) return
      for (let i = r.from; i < r.to; i++) { const d = segmentDistance(p, r.line[i]!, r.line[i + 1]!) - r.half; if (d < best) { best = d; last = k } }
    }
    if (runs.length) ask(first)
    for (let k = 0; k < runs.length; k++) if (k !== first) ask(k)
    return best
  }
}

export interface Box { minX: number; minY: number; maxX: number; maxY: number }

export function bounds(rings: Iterable<readonly Pt[]>): Box {
  const b: Box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  for (const r of rings) for (const [x, y] of r) {
    if (x < b.minX) b.minX = x
    if (x > b.maxX) b.maxX = x
    if (y < b.minY) b.minY = y
    if (y > b.maxY) b.maxY = y
  }
  return b
}

/** Uniform hash grid over line segments, for nearest-edge and ray queries. */
export class SegmentIndex {
  private cells = new Map<number, number[]>()
  readonly segments: { a: Pt; b: Pt; owner: number }[] = []
  private readonly size: number
  constructor(size = 16) { this.size = size }

  private key(cx: number, cy: number): number { return (cx + 32768) * 65536 + (cy + 32768) }

  add(a: Pt, b: Pt, owner: number): void {
    const id = this.segments.push({ a, b, owner }) - 1, s = this.size
    const x0 = Math.floor(Math.min(a[0], b[0]) / s), x1 = Math.floor(Math.max(a[0], b[0]) / s)
    const y0 = Math.floor(Math.min(a[1], b[1]) / s), y1 = Math.floor(Math.max(a[1], b[1]) / s)
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const k = this.key(x, y), c = this.cells.get(k)
      if (c) c.push(id); else this.cells.set(k, [id])
    }
  }

  /** Ids of segments whose cells touch the square of half-size r around p. May contain duplicates. */
  near(p: Pt, r: number): number[] {
    const s = this.size, out: number[] = []
    for (let x = Math.floor((p[0] - r) / s); x <= Math.floor((p[0] + r) / s); x++)
      for (let y = Math.floor((p[1] - r) / s); y <= Math.floor((p[1] + r) / s); y++) {
        const c = this.cells.get(this.key(x, y))
        if (c) out.push(...c)
      }
    return out
  }

  /** Asks about the segments of `near` one by one until the test holds. */
  some(p: Pt, r: number, test: (s: { a: Pt; b: Pt; owner: number }) => boolean): boolean {
    const s = this.size, x1 = Math.floor((p[0] + r) / s), y0 = Math.floor((p[1] - r) / s), y1 = Math.floor((p[1] + r) / s)
    for (let x = Math.floor((p[0] - r) / s); x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const c = this.cells.get(this.key(x, y))
      if (c) for (const id of c) if (test(this.segments[id]!)) return true
    }
    return false
  }

  /** The same as `distance(p, r) < r`, but the first segment that is close enough is the answer. */
  within(p: Pt, r: number): boolean {
    const m = r * r, x = p[0], y = p[1]
    return r > 0 && this.some(p, r, ({ a, b }) => {
      const ax = a[0], ay = a[1], dx = b[0] - ax, dy = b[1] - ay, l = dx * dx + dy * dy, k = l > 0 ? ((x - ax) * dx + (y - ay) * dy) / l : 0, t = k > 0 ? (k < 1 ? k : 1) : 0, u = x - ax - t * dx, v = y - ay - t * dy, q = u * u + v * v
      return q < m * (1 - 1e-9) || (q < m * (1 + 1e-9) && Math.hypot(u, v) < r)
    })
  }

  /** Distance to the nearest segment within r, or Infinity. */
  distance(p: Pt, r: number): number {
    const s = this.size, px = p[0], py = p[1], x1 = Math.floor((px + r) / s), y0 = Math.floor((py - r) / s), y1 = Math.floor((py + r) / s)
    // Squares first, as in `lineDistance`.
    let m = Infinity, near = Infinity
    for (let x = Math.floor((px - r) / s); x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const c = this.cells.get(this.key(x, y))
      if (c) for (const id of c) {
        const { a, b } = this.segments[id]!, ax = a[0], ay = a[1], dx = b[0] - ax, dy = b[1] - ay, l = dx * dx + dy * dy, k = l > 0 ? ((px - ax) * dx + (py - ay) * dy) / l : 0, t = k > 0 ? (k < 1 ? k : 1) : 0, u = px - ax - t * dx, v = py - ay - t * dy, q = u * u + v * v
        if (q < near) { const d = Math.hypot(u, v); if (d < m) m = d; near = q * (1 + 1e-9) }
      }
    }
    return m <= r ? m : Infinity
  }

  /** Free distance from p along unit direction d, ignoring segments of one owner; capped at max. */
  ray(p: Pt, d: Pt, max: number, ignoreOwner: number): number {
    let best = max
    const mid: Pt = [p[0] + (d[0] * max) / 2, p[1] + (d[1] * max) / 2]
    for (const id of this.near(mid, max / 2 + 1)) {
      const { a, b, owner } = this.segments[id]!
      if (owner === ignoreOwner) continue
      const e = sub(b, a), den = cross(d, e)
      if (Math.abs(den) < 1e-9) continue
      const ap = sub(a, p), t = cross(ap, e) / den, u = cross(ap, d) / den
      if (t >= -0.5 && t < best && u >= -0.001 && u <= 1.001) best = Math.max(0, t)
    }
    return best
  }
}

/** Middle of a graveyard or an orchard and the direction of its rows, along the longest side. */
export function rowsOf(ring: Ring): { c: Pt; d: Pt; n: Pt; at: (u: number, v: number) => Pt; box: [u0: number, u1: number, v0: number, v1: number] } {
  let d: Pt = [1, 0], best = 0
  ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]!, l = dist(a, b); if (l > best) { best = l; d = unit(sub(b, a)) } })
  const c = centroid(ring), n: Pt = [-d[1], d[0]], u = ring.map(p => dot(sub(p, c), d)), v = ring.map(p => dot(sub(p, c), n))
  return { c, d, n, at: (a, b) => [c[0] + d[0] * a + n[0] * b, c[1] + d[1] * a + n[1] * b], box: [Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)] }
}
