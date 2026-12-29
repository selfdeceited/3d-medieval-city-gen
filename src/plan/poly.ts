import { differenceD, EndType, FillRule, inflatePathsD, intersectD, JoinType, unionD } from 'clipper2-ts'
import { bounds, dist, lerp, lineDistance, pointInRing, segmentDistance, signedArea, type Pt, type Ring } from '../core/geom.ts'

/** Any flat region: outer rings run counter-clockwise, holes clockwise. Coordinates are whole centimetres, so shared corners match exactly. */
export type Shape = readonly Ring[]
type Paths = { x: number; y: number }[][]

const toPaths = (s: readonly (readonly Pt[])[]): Paths => s.map(r => r.map(([x, y]) => ({ x, y })))
const toShape = (p: Paths): Shape => p.map(r => r.map(({ x, y }): Pt => [x, y])).filter(r => r.length > 2)

/** Boxes that do not touch need no clipper. Leaving out only the far rings would change the order of corners in the result, and with it saved towns. */
function apart(a: Shape, b: Shape): boolean {
  const p = bounds(a), q = bounds(b)
  return p.minX > q.maxX + 0.1 || p.maxX < q.minX - 0.1 || p.minY > q.maxY + 0.1 || p.maxY < q.minY - 0.1
}

export const join = (...s: Shape[]): Shape => toShape(unionD(toPaths(s.flat()), FillRule.NonZero, 2))
export const cut = (a: Shape, b: Shape): Shape => toShape(differenceD(toPaths(a), toPaths(b), FillRule.NonZero, 2))
export const common = (a: Shape, b: Shape): Shape => (apart(a, b) ? [] : toShape(intersectD(toPaths(a), toPaths(b), FillRule.NonZero, 2)))
export const grow = (a: Shape, by: number): Shape => toShape(inflatePathsD(toPaths(a), by, JoinType.Round, EndType.Polygon, 2, 2, 0.5))
/** The same with sharp corners, so that growing and shrinking by the same gives the shape back. */
export const swell = (a: Shape, by: number): Shape => toShape(inflatePathsD(toPaths(a), by, JoinType.Miter, EndType.Polygon, 4, 2, 0))
/** A strip along a line. */
export const band = (line: readonly Pt[], width: number, round = false): Shape => toShape(inflatePathsD(toPaths([line]), width / 2, JoinType.Round, round ? EndType.Round : EndType.Butt, 2, 2, 0.5))

export const areaOf = (s: Shape): number => s.reduce((a, r) => a + signedArea(r), 0)
export const inShape = (p: Pt, s: Shape): boolean => s.reduce((in_, r) => in_ !== pointInRing(p, r), false)
export const edgeDistance = (p: Pt, s: Shape): number => Math.min(Infinity, ...s.map(r => lineDistance(p, r, true)))

/** Separate regions, each with its own holes. */
export function pieces(s: Shape): Shape[] {
  const outer = s.filter(r => signedArea(r) > 0).map(r => [r] as Ring[])
  for (const h of s) {
    if (signedArea(h) > 0) continue
    const home = outer.filter(o => pointInRing(h[0]!, o[0]!)).sort((a, b) => signedArea(a[0]!) - signedArea(b[0]!))[0]
    home?.push(h)
  }
  return outer
}

/** Fewer points; none moves by more than `by` metres. */
export function simplify(line: readonly Pt[], by: number, closed = false): Pt[] {
  if (closed) {
    if (line.length < 5) return [...line]
    // Split at the two points farthest apart, so that the result does not depend on where the ring starts.
    let a = 0, b = 0, far = -1
    const c = line.reduce((s, p): Pt => [s[0] + p[0] / line.length, s[1] + p[1] / line.length], [0, 0] as Pt)
    line.forEach((p, i) => { const d = dist(p, c); if (d > far) { far = d; a = i } })
    far = -1
    line.forEach((p, i) => { const d = dist(p, line[a]!); if (d > far) { far = d; b = i } })
    const turn = (from: number, to: number) => { const out: Pt[] = []; for (let i = from; ; i = (i + 1) % line.length) { out.push(line[i]!); if (i === to) return out } }
    return [...simplify(turn(a, b), by).slice(0, -1), ...simplify(turn(b, a), by).slice(0, -1)]
  }
  if (line.length < 3) return [...line]
  let k = 0, far = by
  for (let i = 1; i < line.length - 1; i++) { const d = segmentDistance(line[i]!, line[0]!, line.at(-1)!); if (d > far) { far = d; k = i } }
  return k ? [...simplify(line.slice(0, k + 1), by).slice(0, -1), ...simplify(line.slice(k), by)] : [line[0]!, line.at(-1)!]
}

/** Rounds corners; the ends of an open line stay. */
export function soften(line: readonly Pt[], times: number, closed = false): Pt[] {
  let l = [...line]
  for (let t = 0; t < times; t++) {
    const out: Pt[] = closed ? [] : [l[0]!]
    for (let i = 0; i < l.length - (closed ? 0 : 1); i++) { const a = l[i]!, b = l[(i + 1) % l.length]!; out.push(lerp(a, b, 0.25), lerp(a, b, 0.75)) }
    if (!closed) out.push(l.at(-1)!)
    l = out
  }
  return l
}

export const lengthOf = (l: readonly Pt[], closed = false): number => l.reduce((s, p, i) => s + (i || closed ? dist(p, l.at(i - 1)!) : 0), 0)

/** Points at equal steps, both ends included. */
export function walkLine(l: readonly Pt[], step: number): Pt[] {
  const out: Pt[] = [l[0]!], n = Math.max(1, Math.round(lengthOf(l) / step)), each = lengthOf(l) / n
  let left = each
  for (let i = 1; i < l.length; i++) {
    let a = l[i - 1]!
    const b = l[i]!
    for (let d = dist(a, b); d >= left - 1e-6 && out.length < n; d = dist(a, b)) { a = lerp(a, b, left / d); out.push(a); left = each }
    left -= dist(a, b)
  }
  out.push(l.at(-1)!)
  return out
}

export interface Hit { at: Pt; /** Index of the segment and the share of it that is passed, on both lines. */ a: number; b: number }

/** Where two lines cross, in the order of the first one. */
export function crossings(a: readonly Pt[], b: readonly Pt[], closed = false): Hit[] {
  const out: Hit[] = []
  for (let i = 1; i < a.length; i++) {
    const p = a[i - 1]!, px = p[0], py = p[1], rx = a[i]![0] - px, ry = a[i]![1] - py
    for (let k = closed ? 0 : 1; k < b.length; k++) {
      const q = b[k ? k - 1 : b.length - 1]!, e = b[k]!, qx = q[0], qy = q[1], sx = e[0] - qx, sy = e[1] - qy, den = rx * sy - ry * sx
      if (Math.abs(den) < 1e-9) continue
      const x = qx - px, y = qy - py, t = (x * sy - y * sx) / den, u = (x * ry - y * rx) / den
      if (t >= 0 && t < 1 && u >= 0 && u < 1) out.push({ at: lerp(p, a[i]!, t), a: i - 1 + t, b: k - 1 + u })
    }
  }
  return out.sort((x, y) => x.a - y.a)
}

/** Stretches of a line where the test holds, cut to about a metre. */
export function stretches(line: readonly Pt[], ok: (p: Pt) => boolean, closed = false): Pt[][] {
  const l = closed ? [...line, line[0]!] : line, out: Pt[][] = []
  let now: Pt[] | null = null
  for (let i = 1; i < l.length; i++) {
    const a = l[i - 1]!, b = l[i]!, n = Math.max(1, Math.ceil(dist(a, b) / 2))
    for (let s = i === 1 ? 0 : 1; s <= n; s++) {
      const p = lerp(a, b, s / n)
      if (ok(p)) { if (!now) out.push(now = [p]); else if (s === n) now.push(p); else now[now.length] = p }
      else now = null
      // Points between corners are only needed at the end of a stretch.
      if (now && now.length > 2 && s > 1 && s < n) now.splice(-2, 1)
    }
  }
  // A ring has no start: join the last stretch to the first one.
  if (closed && out.length > 1 && dist(out[0]![0]!, out.at(-1)!.at(-1)!) < 0.01) out[0] = [...out.pop()!.slice(0, -1), ...out[0]!]
  return out.map(s => simplify(s, 0.05)).filter(s => s.length > 1)
}

/** A smooth curve through every point. */
export function through(p: readonly Pt[]): Pt[] {
  const out: Pt[] = [p[0]!]
  for (let i = 1; i < p.length; i++) {
    const [a, b, c, d] = [p[i - 2] ?? p[i - 1]!, p[i - 1]!, p[i]!, p[i + 1] ?? p[i]!], n = Math.max(2, Math.min(16, Math.ceil(dist(b, c) / 25)))
    for (let s = 1; s <= n; s++) { const t = s / n, k = (j: 0 | 1) => b[j] + 0.5 * t * (c[j] - a[j] + t * (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j] + t * (3 * (b[j] - c[j]) + d[j] - a[j]))); out.push([k(0), k(1)]) }
  }
  return out
}
