import { add, cross, dist, dot, lerp, scale, segmentDistance, signedArea, sub, unit, type Pt, type Ring } from './geom.ts'

/** Longer rows of corners become several houses that share walls: a roof over more of them takes long to work out. */
const MOST = 5
/** The corner of a bent house goes no further out than this many half widths. */
const MITRE = 2.2

const left = (d: Pt): Pt => [-d[1], d[0]]
const lengthOf = (l: readonly Pt[]): number => l.reduce((s, p, i) => s + (i ? dist(p, l[i - 1]!) : 0), 0)

/** Fewer corners; none moves by more than `by` metres. */
function plain(line: readonly Pt[], by: number): Pt[] {
  if (line.length < 3) return [...line]
  let k = 0, far = by
  for (let i = 1; i < line.length - 1; i++) { const d = segmentDistance(line[i]!, line[0]!, line.at(-1)!); if (d > far) { far = d; k = i } }
  return k ? [...plain(line.slice(0, k + 1), by).slice(0, -1), ...plain(line.slice(k), by)] : [line[0]!, line.at(-1)!]
}

/** Walls of one house along an open line. */
function around(line: readonly Pt[], half: number): Ring | null {
  const n = line.length, ways = line.slice(1).map((p, i) => unit(sub(p, line[i]!)))
  const side = (s: 1 | -1): Pt[] => line.map((p, i) => {
    const a = ways[Math.max(0, i - 1)]!, b = ways[Math.min(n - 2, i)]!, m = unit(add(left(a), left(b))), k = dot(m, left(a))
    return add(p, scale(m, s * half * Math.min(MITRE, 1 / Math.max(0.05, k))))
  })
  const ring = [...side(-1), ...side(1).reverse()]
  return signedArea(ring) > 0 && sound(ring) ? ring : null
}

/** No wall crosses another one. */
function sound(r: Ring): boolean {
  const n = r.length, over = (a: Pt, b: Pt, c: Pt, d: Pt) => cross(sub(b, a), sub(c, a)) * cross(sub(b, a), sub(d, a)) < 0 && cross(sub(d, c), sub(a, c)) * cross(sub(d, c), sub(b, c)) < 0
  for (let i = 0; i < n; i++) for (let k = i + 2; k < n; k++) if (!(i === 0 && k === n - 1) && over(r[i]!, r[(i + 1) % n]!, r[k]!, r[(k + 1) % n]!)) return false
  return true
}

/** A line cut across at the middle of one of its straight parts. */
function halves(line: readonly Pt[]): [Pt[], Pt[]] {
  const mid = Math.floor((line.length - 1) / 2), spots = line.slice(1).map((p, i) => ({ i, l: dist(p, line[i]!) - 2 * Math.abs(i - mid) })), i = spots.reduce((a, b) => (b.l > a.l ? b : a)).i, c = lerp(line[i]!, line[i + 1]!, 0.5)
  return [[...line.slice(0, i + 1), c], [c, ...line.slice(i + 1)]]
}

/**
 * Outlines of the houses under a roof that runs along a line: long, bent at corners, or closed around a yard.
 * A closed line gives at least two houses, because an outline has no holes.
 */
export function housesAlong(points: readonly Pt[], width: number, closed = false): Ring[] {
  let line = points.filter((p, i) => !i || dist(p, points[i - 1]!) > 0.05)
  if (closed && line.length > 1 && dist(line[0]!, line.at(-1)!) < Math.max(0.5, width * 0.3)) line = line.slice(0, -1)
  if (closed && line.length > 2) {
    // It is cut in the middle of its longest side, where the walls meet straight.
    const k = line.map((p, i) => dist(p, line[(i + 1) % line.length]!)).reduce((best, l, i, all) => (l > all[best]! ? i : best), 0), c = lerp(line[k]!, line[(k + 1) % line.length]!, 0.5)
    line = [c, ...line.slice(k + 1), ...line.slice(0, k + 1), c]
  } else closed = false
  line = closed ? plain(line.slice(0, Math.ceil(line.length / 2) + 1), width * 0.08).slice(0, -1).concat(plain(line.slice(Math.ceil(line.length / 2)), width * 0.08)) : plain(line, width * 0.08)
  if (line.length < 2 || lengthOf(line) < 2) return []
  const out: Ring[] = [], put = (l: readonly Pt[], split: boolean): void => {
    const ring = split || l.length - 1 > MOST ? null : around(l, width / 2)
    if (ring) { out.push(ring); return }
    if (l.length === 3) {
      // One part is too short for this corner: a straight house goes over it, and the rest stands against its wall.
      const [a, b, c] = l as [Pt, Pt, Pt], d = unit(sub(b, a)), e = unit(sub(c, b)), rest = dist(b, c) - width / 2
      out.push(around([a, add(b, scale(d, width / 2))], width / 2)!)
      if (rest > 1 && Math.abs(cross(d, e)) > 0.7) out.push(around([add(b, scale(e, width / 2)), c], width / 2)!)
    } else if (l.length > 2 || split) { const [a, b] = halves(l); put(a, false); put(b, false) }
  }
  put(line, closed)
  return out
}
