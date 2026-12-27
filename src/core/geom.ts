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
export const unit = (a: Pt): Pt => {
  const l = Math.hypot(a[0], a[1])
  return l > 1e-9 ? [a[0] / l, a[1] / l] : [1, 0]
}
/** Outward normal of a directed edge of a counter-clockwise ring. */
export const outward = (a: Pt, b: Pt): Pt => unit([b[1] - a[1], a[0] - b[0]])

export function signedArea(r: Ring): number {
  let s = 0
  for (let i = 0; i < r.length; i++) s += cross(r[i]!, r[(i + 1) % r.length]!)
  return s / 2
}

const facing = new WeakMap<Ring, boolean>()
/** Water with islands in it: outlines of islands run the other way round. */
export function inWater(p: Pt, water: readonly Ring[]): boolean {
  let wet = false
  for (const r of water) {
    let sea = facing.get(r)
    if (sea === undefined) facing.set(r, (sea = signedArea(r) > 0))
    if (sea === wet || !pointInRing(p, r)) continue
    if (!sea) return false
    wet = true
  }
  // An island may come before the sea around it.
  return wet && !water.some(r => !facing.get(r) && pointInRing(p, r))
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
  let inside = false
  for (let i = 0, k = r.length - 1; i < r.length; k = i++) {
    const a = r[i]!, b = r[k]!
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside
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
    b.minX = Math.min(b.minX, x); b.maxX = Math.max(b.maxX, x)
    b.minY = Math.min(b.minY, y); b.maxY = Math.max(b.maxY, y)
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

  /** Distance to the nearest segment within r, or Infinity. */
  distance(p: Pt, r: number): number {
    let m = Infinity
    for (const id of this.near(p, r)) { const g = this.segments[id]!; m = Math.min(m, segmentDistance(p, g.a, g.b)) }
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
