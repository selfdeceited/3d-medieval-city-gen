import { add, centroid, cross, dist, dot, lerp, outward, pointInRing, scale, segmentDistance, signedArea, sub, unit, type Pt, type Ring } from '../../core/geom.ts'
import { normalOf, type V3 } from '../../core/mesh.ts'
import type { RoofType } from '../../core/options.ts'
import { hull, isConvex, mainAxis, midpoint } from './plan.ts'
import { straightSkeleton } from './skeleton.ts'

/** Roof plane. Heights are relative to the eaves; the outline is counter-clockwise seen from above. */
export interface RoofFace {
  pts: V3[]
  /** tags[i] is the footprint edge that pts[i] -> pts[i + 1] lies on, or below 0 inside the roof: -1 for a real edge of the form. */
  tags: number[]
  normal: V3
  /** Horizontal direction of the tile courses. */
  along: V3
}

export interface Roof {
  type: RoofType
  ring: Ring
  faces: RoofFace[]
  rise: number
  /** Set when the form chosen first failed its check. */
  fallback: boolean
}

export interface RoofSpec {
  type: RoofType
  /** Rise over run. */
  slope: number
  maxRise: number
  /** Edges shared with a neighbour; gables prefer them. */
  shared?: readonly boolean[]
  /** Share of the gable cut off by a small hip, 0 = plain gable. */
  clip?: number
  /** Direction that the ridge should take where the outline allows it. */
  along?: Pt
}

interface Draft { pts: V3[]; tags: number[]; edge: number }

export function makeRoof(ring: Ring, spec: RoofSpec): Roof {
  const flat: Draft[] = [{ pts: ring.map(([x, y]): V3 => [x, y, 0]), tags: ring.map((_, i) => i), edge: longest(ring) }]
  if (spec.type === 'flat') return finish(ring, 'flat', flat, false)
  const tries: [RoofType, () => Draft[] | null][] = []
  const hip = (): Draft[] | null => (isConvex(ring) ? (ring.length === 4 && quadRoof(ring, spec, true)) || envelope(ring, spec, false) : skeletonRoof(ring, spec, false))
  if (spec.type === 'pyramid') tries.push(['pyramid', () => pyramid(ring, spec)])
  if (spec.type === 'gable') tries.push(['gable', () => {
    if (isConvex(ring)) return (ring.length === 4 && quadRoof(ring, spec, false)) || envelope(ring, spec, true)
    return nearlyConvex(ring) ? envelope(ring, spec, true) : skeletonRoof(ring, spec, true)
  }])
  tries.push(['hip', hip], ['gable', () => envelope(ring, spec, true)], ['hip', () => envelope(ring, spec, false)])
  for (const [k, [type, make]] of tries.entries()) {
    const drafts = make()
    // An outline without a common centre cannot carry a pyramid; that is a choice, not a failure.
    if (!drafts && k === 0 && spec.type === 'pyramid') continue
    if (!drafts) continue
    limit(drafts, spec.maxRise)
    if (problem(ring, drafts, spec.maxRise)) continue
    return finish(ring, type, drafts, k > 0 && !(spec.type === 'pyramid' && k === 1))
  }
  return finish(ring, 'flat', flat, true)
}

/** Why a set of roof planes is unusable, or null. */
export function problem(ring: Ring, faces: readonly { pts: readonly V3[] }[], maxRise: number): string | null {
  let area = 0
  for (const { pts } of faces) {
    if (pts.some(p => !p.every(Number.isFinite))) return 'not finite'
    if (pts.some(p => p[2] < -1e-3 || p[2] > maxRise + 1e-3)) return 'height'
    const n = normalOf(pts)
    if (!n) return 'degenerate plane'
    if (n[2] < 0.05) return 'plane faces down'
    area += signedArea(pts.map((p): Pt => [p[0], p[1]]))
  }
  const want = signedArea(ring)
  return Math.abs(area - want) > want * 0.004 ? 'area' : null
}

function finish(ring: Ring, type: RoofType, drafts: Draft[], fallback: boolean): Roof {
  let rise = 0
  const faces = drafts.map(({ pts, tags, edge }): RoofFace => {
    for (const p of pts) rise = Math.max(rise, p[2])
    const normal = normalOf(pts)!, h = Math.hypot(normal[0], normal[1])
    const e = unit(sub(ring[(edge + 1) % ring.length]!, ring[edge]!))
    // Courses follow the contour lines, so they stay level even on slightly twisted planes.
    return { pts, tags, normal, along: h > 0.02 ? [-normal[1] / h, normal[0] / h, 0] : [e[0], e[1], 0] }
  })
  return { type, ring, faces, rise, fallback }
}

function limit(drafts: Draft[], maxRise: number): void {
  const top = Math.max(...drafts.flatMap(d => d.pts.map(p => p[2])))
  if (top <= maxRise) return
  for (const d of drafts) d.pts = d.pts.map((p): V3 => [p[0], p[1], (p[2] * maxRise) / top])
}

const longest = (ring: Ring): number => {
  let k = 0
  ring.forEach((a, i) => { if (dist(a, ring[(i + 1) % ring.length]!) > dist(ring[k]!, ring[(k + 1) % ring.length]!)) k = i })
  return k
}

/** Dents so shallow that one simple roof can span them. */
function nearlyConvex(ring: Ring): boolean {
  const h = hull(ring)
  return ring.every(p => h.some((a, i) => segmentDistance(p, a, h[(i + 1) % h.length]!) < 0.9))
}

/** Four corners: level ridge along the long side, even when the sides are not parallel. */
function quadRoof(ring: Ring, spec: RoofSpec, hipped: boolean): Draft[] | null {
  const axis = mainAxis(ring, spec.shared, spec.along), d0 = unit(sub(ring[1]!, ring[0]!)), d1 = unit(sub(ring[2]!, ring[1]!))
  const s = Math.abs(dot(d0, axis)) >= Math.abs(dot(d1, axis)) ? 0 : 1
  // Eaves are a -> b and c -> e; the gables stand on b -> c and e -> a.
  const id = [0, 1, 2, 3].map(i => (i + s) % 4), [a, b, c, e] = id.map(i => ring[i]!) as [Pt, Pt, Pt, Pt]
  const w0 = dist(e, a), w1 = dist(b, c)
  if (Math.min(w0, w1) < Math.max(w0, w1) * 0.5) return null
  const r0 = midpoint(e, a), r1 = midpoint(b, c), len = dist(r0, r1), dir = unit(sub(r1, r0))
  const half = (Math.abs(cross(sub(a, r0), dir)) + Math.abs(cross(sub(b, r1), dir)) + Math.abs(cross(sub(c, r1), dir)) + Math.abs(cross(sub(e, r0), dir))) / 4
  if (len < half) return null
  const z = Math.min(half * spec.slope, spec.maxRise), at = (p: Pt, h = 0): V3 => [p[0], p[1], h]
  const [ab, bc, ce, ea] = id as [number, number, number, number]
  if (hipped) {
    const back = Math.min(half * 0.85, len * 0.42), q0 = add(r0, scale(dir, back)), q1 = add(r1, scale(dir, -back))
    return [
      { pts: [at(a), at(b), at(q1, z), at(q0, z)], tags: [ab, -1, -1, -1], edge: ab },
      { pts: [at(b), at(c), at(q1, z)], tags: [bc, -1, -1], edge: bc },
      { pts: [at(c), at(e), at(q0, z), at(q1, z)], tags: [ce, -1, -1, -1], edge: ce },
      { pts: [at(e), at(a), at(q0, z)], tags: [ea, -1, -1], edge: ea },
    ]
  }
  const f = spec.clip ?? 0
  if (!f) return [
    { pts: [at(a), at(b), at(r1, z), at(r0, z)], tags: [ab, bc, -1, ea], edge: ab },
    { pts: [at(c), at(e), at(r0, z), at(r1, z)], tags: [ce, ea, -1, bc], edge: ce },
  ]
  const back = Math.min(half * f * 0.9, len * 0.3), q0 = add(r0, scale(dir, back)), q1 = add(r1, scale(dir, -back)), low = z * (1 - f)
  const [a1, b1, c1, e1] = [lerp(r0, a, f), lerp(r1, b, f), lerp(r1, c, f), lerp(r0, e, f)]
  return [
    { pts: [at(a), at(b), at(b1, low), at(q1, z), at(q0, z), at(a1, low)], tags: [ab, bc, -1, -1, -1, ea], edge: ab },
    { pts: [at(b1, low), at(c1, low), at(q1, z)], tags: [bc, -1, -1], edge: bc },
    { pts: [at(c), at(e), at(e1, low), at(q0, z), at(q1, z), at(c1, low)], tags: [ce, ea, -1, -1, -1, bc], edge: ce },
    { pts: [at(e1, low), at(a1, low), at(q0, z)], tags: [ea, -1, -1], edge: ea },
  ]
}

/**
 * Lowest of the planes rising from the hull edges, cut to the footprint. On convex outlines this equals the straight
 * skeleton and cannot fail; shallow dents just get a slightly higher eave. For gables the end walls carry no plane.
 */
function envelope(ring: Ring, spec: RoofSpec, gabled: boolean): Draft[] | null {
  const h = hull(ring), axis = mainAxis(ring, spec.shared, spec.along)
  let planes = h.map((a, i) => ({ a, n: scale(outward(a, h[(i + 1) % h.length]!), -1), len: dist(a, h[(i + 1) % h.length]!) }))
  if (gabled) {
    const side: Pt = [-axis[1], axis[0]], eaves = planes.filter(p => Math.abs(dot(p.n, side)) > 0.8)
    if (eaves.some(p => dot(p.n, side) > 0) && eaves.some(p => dot(p.n, side) < 0)) planes = eaves
  }
  planes = planes.filter(p => p.len > 0.3)
  const out: Draft[] = []
  for (const q of planes) {
    let pts = ring.slice(), tags = ring.map((_, i) => i)
    for (const o of planes) {
      if (o === q || !pts.length) continue
      // Keep the part where this plane is the lower one.
      const gx = o.n[0] - q.n[0], gy = o.n[1] - q.n[1], g0 = dot(q.a, q.n) - dot(o.a, o.n)
      const f = pts.map(p => p[0] * gx + p[1] * gy + g0), np: Pt[] = [], nt: number[] = []
      pts.forEach((p, i) => {
        const k = (i + 1) % pts.length, a = f[i]!, b = f[k]!
        if (a >= 0) { np.push(p); nt.push(b < 0 && a < 1e-9 ? -1 : tags[i]!) }
        if (a > 1e-9 && b < 0) { np.push(lerp(p, pts[k]!, a / (a - b))); nt.push(-1) }
        if (a < 0 && b > 1e-9) { np.push(lerp(p, pts[k]!, a / (a - b))); nt.push(tags[i]!) }
      })
      pts = np
      tags = nt
    }
    // Drop zero-length pieces, keeping the tag of the piece that follows.
    for (let i = 0; i < pts.length;) if (pts.length > 2 && dist(pts[i]!, pts[(i + 1) % pts.length]!) < 1e-4) { pts.splice(i, 1); tags.splice(i, 1) } else i++
    if (pts.length < 3 || signedArea(pts) < 0.01) continue
    const height = (p: Pt) => Math.max(0, (dot(p, q.n) - dot(q.a, q.n)) * spec.slope)
    const edge = tags.find(t => t >= 0 && dot(outward(ring[t]!, ring[(t + 1) % ring.length]!), q.n) < -0.99) ?? tags.find(t => t >= 0) ?? 0
    out.push({ pts: pts.map((p): V3 => [p[0], p[1], height(p)]), tags, edge })
  }
  return out.length > 1 ? out : null
}

function pyramid(ring: Ring, spec: RoofSpec): Draft[] | null {
  const c = centroid(ring)
  let reach = 0
  for (const [i, a] of ring.entries()) {
    const b = ring[(i + 1) % ring.length]!, h = cross(sub(b, a), sub(c, a)) / dist(a, b)
    if (h < 0.5) return null
    reach += h / ring.length
  }
  const z = Math.min(reach * spec.slope * 1.1, spec.maxRise)
  return ring.map((a, i) => { const b = ring[(i + 1) % ring.length]!; return { pts: [[a[0], a[1], 0], [b[0], b[1], 0], [c[0], c[1], z]], tags: [i, -1, -1], edge: i } })
}

function skeletonRoof(ring: Ring, spec: RoofSpec, gabled: boolean): Draft[] | null {
  for (let k = 0; k < 4; k++) {
    // Simultaneous events can confuse the wavefront; a nudge of a few millimetres separates them.
    const nudge = (i: number) => (k ? Math.sin(i * 12.9 + k * 4.1) * 0.002 * k : 0)
    const faces = straightSkeleton(k ? ring.map((p, i): Pt => [p[0] + nudge(i), p[1] + nudge(i + 50)]) : ring)
    if (!faces) continue
    const drafts = faces.map(({ edge, pts }): Draft => ({
      edge,
      pts: pts.map(({ p, t }, i): V3 => (i < 2 ? [...ring[(edge + i) % ring.length]!, 0] : [p[0], p[1], t * spec.slope])),
      tags: pts.map((_, i) => (i ? -1 : edge)),
    }))
    if (problem(ring, drafts, Infinity)) continue
    return gabled ? raiseGables(ring, drafts) : drafts
  }
  return null
}

/** Turns hipped ends into gables: the ridge runs on until it meets the end wall. */
function raiseGables(ring: Ring, hipped: Draft[]): Draft[] {
  const same = (a: V3, b: V3) => Math.abs(a[0] - b[0]) < 2e-3 && Math.abs(a[1] - b[1]) < 2e-3
  const drafts = hipped.map(d => ({ ...d, pts: d.pts.slice(), tags: d.tags.slice() })), n = ring.length
  for (const end of drafts.slice()) {
    if (end.pts.length !== 3) continue
    const x = end.pts[2]!, users = drafts.filter(d => d !== end && d.pts.some(p => same(p, x)))
    const before = users.find(d => d.edge === (end.edge + n - 1) % n), after = users.find(d => d.edge === (end.edge + 1) % n)
    if (users.length !== 2 || !before || !after) continue
    const i = before.pts.findIndex(p => same(p, x)), j = after.pts.findIndex(p => same(p, x))
    const y = before.pts[(i + 1) % before.pts.length]!, y2 = after.pts[(j + after.pts.length - 1) % after.pts.length]!
    if (!same(y, y2)) continue
    const a = end.pts[0]!, b = end.pts[1]!, e: Pt = [b[0] - a[0], b[1] - a[1]], d: Pt = [x[0] - y[0], x[1] - y[1]], den = cross(d, e)
    if (Math.abs(den) < 1e-6) continue
    const ay: Pt = [a[0] - y[0], a[1] - y[1]], s = cross(ay, e) / den, u = cross(ay, d) / den, z = y[2] + (x[2] - y[2]) * s
    if (s <= 1 || u < 0.2 || u > 0.8 || z > x[2] * 1.3 || z < x[2] * 0.6) continue
    const top: V3 = [a[0] + e[0] * u, a[1] + e[1] * u, z]
    // The end wall is the last footprint edge of one plane and the first of the other.
    before.pts[i] = top
    before.tags[(i + before.pts.length - 1) % before.pts.length] = end.edge
    after.pts[j] = top
    after.tags[j] = end.edge
    drafts.splice(drafts.indexOf(end), 1)
  }
  return drafts
}

/** Height of the roof surface above the eaves, or null outside of it. */
export function roofHeight(roof: Roof, p: Pt): { z: number; face: RoofFace } | null {
  for (const face of roof.faces) {
    if (!pointInRing(p, face.pts as unknown as Ring)) continue
    const o = face.pts[0]!, n = face.normal
    return { z: o[2] - (n[0] * (p[0] - o[0]) + n[1] * (p[1] - o[1])) / n[2], face }
  }
  return null
}

/** Top edge of the wall under the roof for every footprint edge: [distance along the edge, height above the eaves]. */
export function wallProfiles(roof: Roof): [number, number][][] {
  const out: [number, number][][] = roof.ring.map(() => [])
  for (const { pts, tags } of roof.faces) tags.forEach((t, i) => {
    if (t < 0) return
    const a = roof.ring[t]!, d = unit(sub(roof.ring[(t + 1) % roof.ring.length]!, a))
    for (const p of [pts[i]!, pts[(i + 1) % pts.length]!]) out[t]!.push([dot(sub([p[0], p[1]], a), d), p[2]])
  })
  return out.map(list => list.sort((a, b) => a[0] - b[0]).filter((p, i, all) => !i || p[0] - all[i - 1]![0] > 0.01 || Math.abs(p[1] - all[i - 1]![1]) > 0.01))
}

/** The longest high edge inside the roof, where chimneys and turrets stand. */
export function ridgeOf(roof: Roof): [V3, V3] | null {
  let best: [V3, V3] | null = null, top = 0
  for (const f of roof.faces) f.tags.forEach((t, i) => {
    const p = f.pts[i]!, q = f.pts[(i + 1) % f.pts.length]!, l = Math.hypot(q[0] - p[0], q[1] - p[1]) * (p[2] + q[2])
    if (t === -1 && l > top) { top = l; best = [p, q] }
  })
  return best
}

/** Tag of the level lines where a bent plane changes its pitch. */
const SEAM = -2
const KNOTS = [0, 0.3, 0.62, 1]

/** Lets the roof sweep up from flat eaves. Only heights change, and by the same rule everywhere, so all planes still meet. */
export function bend(roof: Roof, amount: number): Roof {
  if (amount < 0.02 || roof.rise < 1) return roof
  const k = Math.min(1, amount) * 0.62, zs = KNOTS.map(t => t * roof.rise), to = KNOTS.map(t => roof.rise * (t * (1 - k) + k * t ** 2.2)), faces: RoofFace[] = []
  const lift = (z: number, i: number) => to[i]! + ((to[i + 1]! - to[i]!) * (z - zs[i]!)) / (zs[i + 1]! - zs[i]!)
  for (const f of roof.faces) for (let i = 0; i + 1 < zs.length; i++) {
    const low = i ? cut(f.pts, f.tags, zs[i]!, 1) : f, part = i + 2 < zs.length ? cut(low.pts, low.tags, zs[i + 1]!, -1) : low
    if (part.pts.length < 3) continue
    const pts = part.pts.map((p): V3 => [p[0], p[1], lift(p[2], i)]), normal = normalOf(pts)
    if (normal && Math.abs(signedArea(pts.map((p): Pt => [p[0], p[1]]))) > 1e-4) faces.push({ pts, tags: part.tags, normal, along: f.along })
  }
  return problem(roof.ring, faces, roof.rise) ? roof : { ...roof, faces }
}

/** The part of a plane above (side 1) or below (side -1) a height. */
function cut(pts: readonly V3[], tags: readonly number[], z: number, side: 1 | -1): { pts: V3[]; tags: number[] } {
  const out: { pts: V3[]; tags: number[] } = { pts: [], tags: [] }, put = (p: V3, t: number) => { out.pts.push(p); out.tags.push(t) }
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length]!, raw = (p[2] - z) * side, a = Math.abs(raw) < 1e-6 ? 0 : raw, next = (q[2] - z) * side, b = Math.abs(next) < 1e-6 ? 0 : next
    const mid = (): V3 => { const t = a / (a - b); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, z] }
    if (a >= 0) put(p, a === 0 && b < 0 ? SEAM : tags[i]!)
    if (a > 0 && b < 0) put(mid(), SEAM)
    if (a < 0 && b > 0) put(mid(), tags[i]!)
  })
  return out
}
