import { cross, dot, sub, unit, type Pt, type Ring } from '../../core/geom.ts'

/** Region swept by one footprint edge. `t` is the distance the edge has moved, i.e. the height at pitch 1. */
export interface SkeletonFace { edge: number; pts: { p: Pt; t: number }[] }

/** Wavefront vertex between the edges `a` and `b`, born at `node`. */
interface Front { p: Pt; node: number; a: number; b: number }

const EPS = 1e-5

/**
 * Straight skeleton: the outline shrinks at unit speed, and the paths of its corners become ridges, hips and valleys.
 * O(n^3), meant for a dozen vertices. Returns null when an outline is too degenerate; callers must verify the areas.
 */
export function straightSkeleton(ring: Ring): SkeletonFace[] | null {
  const n = ring.length
  const dirs = ring.map((a, i) => unit(sub(ring[(i + 1) % n]!, a)))
  const inward = dirs.map((d): Pt => [-d[1], d[0]])
  const nodes: { p: Pt; t: number }[] = ring.map(p => ({ p, t: 0 }))
  const arcs: [number, number][][] = ring.map((_, i) => [[i, (i + 1) % n]])

  const node = (p: Pt, t: number): number => {
    const k = nodes.findIndex(q => Math.abs(q.p[0] - p[0]) < 1e-3 && Math.abs(q.p[1] - p[1]) < 1e-3)
    return k >= 0 ? k : nodes.push({ p, t }) - 1
  }
  const arc = (from: number, to: number, a: number, b: number): void => {
    if (from === to || a === b) return
    arcs[a]!.push([from, to])
    arcs[b]!.push([from, to])
  }
  /** Null when the two edges face each other: they have met and leave a ridge. */
  const velocity = (v: Front): Pt | null => {
    const m = inward[v.a]!, k = inward[v.b]!, det = cross(m, k)
    if (Math.abs(det) < 1e-7) return dot(m, k) > 0 ? m : null
    return [(k[1] - m[1]) / det, (m[0] - k[0]) / det]
  }

  const work: { loop: Front[]; t: number }[] = [{ loop: ring.map((p, i) => ({ p, node: i, a: (i + n - 1) % n, b: i })), t: 0 }]
  for (let guard = 0; work.length; guard++) {
    if (guard > 40 * n) return null
    const { loop, t } = work.pop()!
    // Contract collapsed edges and folded corners first.
    let busy = true
    while (busy && loop.length > 2) {
      busy = false
      for (let i = 0; i < loop.length && loop.length > 2; i++) {
        const j = (i + 1) % loop.length, v = loop[i]!, w = loop[j]!
        if (Math.hypot(v.p[0] - w.p[0], v.p[1] - w.p[1]) < EPS) {
          const m = node(v.p, t)
          arc(v.node, m, v.a, v.b)
          arc(w.node, m, w.a, w.b)
          loop[i] = { p: v.p, node: m, a: v.a, b: w.b }
          loop.splice(j, 1)
          busy = true
          break
        }
        if (velocity(v)) continue
        const h = (i + loop.length - 1) % loop.length, u = loop[h]!, m = node(v.p, t)
        const back = Math.hypot(u.p[0] - v.p[0], u.p[1] - v.p[1]) < Math.hypot(w.p[0] - v.p[0], w.p[1] - v.p[1])
        const q = back ? u : w, k = node(q.p, t)
        arc(v.node, m, v.a, v.b)
        arc(m, k, v.a, v.b)
        arc(q.node, k, q.a, q.b)
        loop[i] = back ? { p: q.p, node: k, a: u.a, b: v.b } : { p: q.p, node: k, a: v.a, b: w.b }
        loop.splice(back ? h : j, 1)
        busy = true
        break
      }
    }
    if (loop.length <= 2) {
      const ends = loop.map(v => { const m = node(v.p, t); arc(v.node, m, v.a, v.b); return m })
      if (loop.length === 2) arc(ends[0]!, ends[1]!, loop[0]!.a, loop[0]!.b)
      continue
    }

    const m = loop.length, vel = loop.map(v => velocity(v)!)
    let best = Infinity, hit: [number, number] | null = null
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m, d = dirs[loop[i]!.b]!
      const closing = -dot(sub(vel[j]!, vel[i]!), d), gap = Math.max(0, dot(sub(loop[j]!.p, loop[i]!.p), d))
      if (closing > 1e-9 && gap / closing < best) { best = gap / closing; hit = [i, -1] }
    }
    for (let i = 0; i < m; i++) {
      const v = loop[i]!, s = vel[i]!
      if (cross(dirs[v.a]!, dirs[v.b]!) > -1e-9) continue
      for (let j = 0; j < m; j++) {
        const j1 = (j + 1) % m, e = loop[j]!.b
        if (j === i || j1 === i) continue
        const k = inward[e]!, gap = dot(sub(v.p, loop[j]!.p), k), speed = 1 - dot(s, k)
        if (gap < -EPS || speed < 1e-9) continue
        const dt = Math.max(0, gap) / speed
        if (dt >= best - 1e-9) continue
        const x = dot(v.p, dirs[e]!) + dot(s, dirs[e]!) * dt
        const lo = dot(loop[j]!.p, dirs[e]!) + dot(vel[j]!, dirs[e]!) * dt, hi = dot(loop[j1]!.p, dirs[e]!) + dot(vel[j1]!, dirs[e]!) * dt
        if (x > lo - EPS && x < hi + EPS) { best = dt; hit = [i, j] }
      }
    }
    if (!hit || !Number.isFinite(best)) return null
    const now = t + best
    const moved = loop.map((v, i): Front => ({ ...v, p: [v.p[0] + vel[i]![0] * best, v.p[1] + vel[i]![1] * best] }))
    const [i, j] = hit
    if (j < 0) {
      const w = moved[(i + 1) % m]!
      moved[(i + 1) % m] = { ...w, p: moved[i]!.p }
      work.push({ loop: moved, t: now })
      continue
    }
    const v = moved[i]!, e = moved[j]!.b, k = node(v.p, now)
    arc(v.node, k, v.a, v.b)
    const slice = (from: number, to: number) => { const out: Front[] = []; for (let q = from; q !== to; q = (q + 1) % m) out.push(moved[q]!); return out }
    work.push({ loop: [{ p: v.p, node: k, a: v.a, b: e }, ...slice((j + 1) % m, i)], t: now })
    work.push({ loop: [{ p: v.p, node: k, a: e, b: v.b }, ...slice((i + 1) % m, (j + 1) % m)], t: now })
  }

  const faces: SkeletonFace[] = []
  for (let e = 0; e < n; e++) {
    const left = arcs[e]!.slice(1), path = [e, (e + 1) % n]
    while (path.at(-1) !== e) {
      const at = path.at(-1)!, k = left.findIndex(a => a[0] === at || a[1] === at)
      if (k < 0) return null
      const [a] = left.splice(k, 1)
      path.push(a![0] === at ? a![1] : a![0])
    }
    path.pop()
    if (path.length < 3) return null
    faces.push({ edge: e, pts: path.map(k => nodes[k]!) })
  }
  return faces
}
