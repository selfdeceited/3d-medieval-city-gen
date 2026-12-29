import type { BuildingEdge } from '../../core/city.ts'
import { add, cross, dist, dot, lerp, outward, scale, segmentDistance, signedArea, sub, unit, type Pt, type Ring } from '../../core/geom.ts'
import { offsetRing } from '../../core/mesh.ts'

export interface Outline { ring: Ring; edges: BuildingEdge[] }

/** Drops duplicate and exactly collinear vertices; they only produce degenerate walls and roof planes. */
export function tidy(ring: Ring, edges: readonly BuildingEdge[]): Outline {
  const r = ring.slice(), e = edges.slice()
  for (let i = 0; i < r.length && r.length > 3;) {
    const k = (i + r.length - 1) % r.length, a = r[k]!, p = r[i]!, b = r[(i + 1) % r.length]!
    if (dist(p, b) > 0.15 && segmentDistance(p, a, b) > 0.03) { i++; continue }
    const l0 = dist(a, p), l1 = dist(p, b), t = l0 + l1 || 1
    e[k] = { clearance: Math.min(l0 > 0.2 ? e[k]!.clearance : 12, l1 > 0.2 ? e[i]!.clearance : 12), open: (e[k]!.open * l0 + e[i]!.open * l1) / t, ...(e[k]!.street || e[i]!.street ? { street: true as const } : {}) }
    r.splice(i, 1)
    e.splice(i, 1)
    i = Math.max(0, i - 1)
  }
  return { ring: r, edges: e }
}

export function isConvex(ring: Ring): boolean {
  return ring.every((p, i) => {
    const a = ring[(i + ring.length - 1) % ring.length]!, b = ring[(i + 1) % ring.length]!
    return cross(unit(sub(p, a)), unit(sub(b, p))) > -1e-6
  })
}

/** Convex hull, counter-clockwise. */
export function hull(ring: Ring): Ring {
  const s = ring.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (pts: Pt[]) => {
    const h: Pt[] = []
    for (const p of pts) {
      while (h.length > 1 && cross(sub(h.at(-1)!, h.at(-2)!), sub(p, h.at(-1)!)) <= 1e-9) h.pop()
      h.push(p)
    }
    return h.slice(0, -1)
  }
  return [...half(s), ...half(s.reverse())]
}

/** Extent of the ring along a direction. */
export function reach(ring: Ring, dir: Pt): [number, number] {
  let lo = Infinity, hi = -Infinity
  for (const p of ring) { const t = dot(p, dir); lo = Math.min(lo, t); hi = Math.max(hi, t) }
  return [lo, hi]
}

/** Offset ring, or null when an edge would collapse or turn around. */
export function safeOffset(ring: Ring, by: (edge: number) => number): Ring | null {
  const n = ring.length
  // Collinear neighbours with different offsets would make a slanted wall.
  const d = ring.map((_, i) => by(i))
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, p = ring[j]!
    if (Math.abs(cross(outward(ring[i]!, p), outward(p, ring[(j + 1) % n]!))) < 0.25) {
      const m = Math.abs(d[i]!) < Math.abs(d[j]!) ? d[i]! : d[j]!
      d[i] = d[j] = m
    }
  }
  if (d.every(v => v === 0)) return ring
  const out = offsetRing(ring, i => d[i]!)
  for (let i = 0; i < n; i++) {
    const a = ring[i]!, b = ring[(i + 1) % n]!
    if (dot(sub(out[(i + 1) % n]!, out[i]!), unit(sub(b, a))) < Math.min(0.1, dist(a, b) * 0.5)) return null
  }
  return signedArea(out) > 0 ? out : null
}

/** Rectangle aligned to a Plan, in its local coordinates. */
export interface Slot { u0: number; u1: number; v0: number; v1: number }

/** Footprint in a rotated frame, used to fit rectangular volumes into an irregular outline. */
export class Plan {
  readonly dir: Pt
  readonly side: Pt
  readonly ring: Ring
  readonly u: [number, number]
  readonly v: [number, number]

  constructor(ring: Ring, dir: Pt) {
    this.dir = unit(dir)
    this.side = [-this.dir[1], this.dir[0]]
    this.ring = ring.map((p): Pt => [dot(p, this.dir), dot(p, this.side)])
    this.u = reach(this.ring, [1, 0])
    this.v = reach(this.ring, [0, 1])
  }

  world(u: number, v: number): Pt { return add(scale(this.dir, u), scale(this.side, v)) }
  rect(s: Slot): Ring { return [this.world(s.u0, s.v0), this.world(s.u1, s.v0), this.world(s.u1, s.v1), this.world(s.u0, s.v1)] }

  /** Longest stretch along u (or along v when `across`) where a band of the given width stays inside the outline. */
  band(mid: number, width: number, across = false, margin = 0): [number, number] | null {
    const ring = across ? this.ring.map((p): Pt => [p[1], -p[0]]) : this.ring, m = across ? -mid : mid
    const lo = m - width / 2 - margin, hi = m + width / 2 + margin, lines = [lo + 1e-4, hi - 1e-4]
    for (const p of ring) if (p[1] > lo && p[1] < hi) lines.push(p[1] - 1e-4, p[1] + 1e-4)
    let free: [number, number][] = [[-Infinity, Infinity]]
    for (const y of lines) {
      if (y < lo || y > hi) continue
      const xs: number[] = []
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length]!
        if (a[1] > y !== b[1] > y) xs.push(a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]))
      })
      xs.sort((a, b) => a - b)
      const next: [number, number][] = []
      for (const [a, b] of free) for (let i = 0; i + 1 < xs.length; i += 2) {
        const s = Math.max(a, xs[i]!), e = Math.min(b, xs[i + 1]!)
        if (e > s) next.push([s, e])
      }
      free = next
    }
    let best: [number, number] | null = null
    for (const [a, b] of free) if (b - a > 2 * margin && (!best || b - a > best[1] - best[0])) best = [a, b]
    return best && [best[0] + margin, best[1] - margin]
  }

  /** Position with the longest band; stays close to the middle when several are similar. */
  bestBand(width: number, across: boolean, margin: number, from: number, to: number, ok: (mid: number, r: [number, number]) => boolean = () => true): Slot | null {
    let best: Slot | null = null, top = 0
    for (let i = 0; i <= 24; i++) {
      const mid = from + ((to - from) * i) / 24, r = this.band(mid, width, across, margin)
      if (!r || !ok(mid, r)) continue
      const score = (r[1] - r[0]) * (1 - 0.25 * Math.abs(i / 12 - 1))
      if (score > top) {
        top = score
        best = across ? { u0: mid - width / 2, u1: mid + width / 2, v0: r[0], v1: r[1] } : { u0: r[0], u1: r[1], v0: mid - width / 2, v1: mid + width / 2 }
      }
    }
    return best
  }
}

/** Long axis of the tightest box around the ring. Near-square outlines prefer an axis that ends in shared walls. */
export function mainAxis(ring: Ring, shared?: readonly boolean[], wish?: Pt): Pt {
  let best: Pt = [1, 0], min = Infinity, len: [number, number] = [1, 1]
  ring.forEach((a, i) => {
    const d = unit(sub(ring[(i + 1) % ring.length]!, a)), n: Pt = [-d[1], d[0]]
    const u = reach(ring, d), v = reach(ring, n), s = (u[1] - u[0]) * (v[1] - v[0])
    if (s < min - 1e-6) { min = s; best = d; len = [u[1] - u[0], v[1] - v[0]] }
  })
  const other: Pt = [-best[1], best[0]]
  // A wish counts unless the ridge would become a mere stub.
  if (wish) { const first = Math.abs(dot(best, wish)) >= Math.abs(dot(other, wish)); if (first ? len[0] > len[1] * 0.62 : len[1] > len[0] * 0.62) return first ? best : other }
  const weight = (d: Pt) => {
    let closed = 0, total = 0
    if (shared) ring.forEach((a, i) => {
      const e = sub(ring[(i + 1) % ring.length]!, a), l = Math.hypot(e[0], e[1])
      if (Math.abs(dot(e, d)) > l * 0.6) return
      total += l
      if (shared[i]) closed += l
    })
    return 1 + (total ? (closed / total) * 0.35 : 0)
  }
  return len[0] * weight(best) >= len[1] * weight(other) ? best : other
}

export const midpoint = (a: Pt, b: Pt): Pt => lerp(a, b, 0.5)
