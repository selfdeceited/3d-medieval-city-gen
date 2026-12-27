import { dist, lerp, segmentDistance, sub, unit, dot, type Pt } from '../core/geom.ts'

/** Turns less than this need no tower; about 30 degrees. */
const BEND = 0.866
/** Wiggles of the outline that a builder would not follow. */
const WIGGLE = 3

function straight(l: readonly Pt[]): Pt[] {
  if (l.length < 3) return [...l]
  const a = l[0]!, b = l.at(-1)!, far = l.reduce((m, p, i) => { const d = segmentDistance(p, a, b); return d > m.d ? { d, i } : m }, { d: 0, i: 0 })
  return far.d <= WIGGLE ? [a, b] : [...straight(l.slice(0, far.i + 1)).slice(0, -1), ...straight(l.slice(far.i))]
}

/** Towers of a wall: on its ends and sharp corners, and between those, the gates and the banks at even distances of about `step`. */
export function towersAlong(line: readonly Pt[], step: number, gates: readonly Pt[]): Pt[] {
  const at = [0]
  line.forEach((p, i) => { if (i) at.push(at[i - 1]! + dist(p, line[i - 1]!)) })
  const total = at.at(-1)!, point = (s: number): Pt => { let i = 1; while (i < line.length - 1 && at[i]! < s) i++; const l = at[i]! - at[i - 1]!; return l ? lerp(line[i - 1]!, line[i]!, Math.max(0, Math.min(1, (s - at[i - 1]!) / l))) : line[i]! }
  const where = (p: Pt): number | null => { let best = 3, out: number | null = null; for (let i = 1; i < line.length; i++) { const a = line[i - 1]!, b = line[i]!, l = at[i]! - at[i - 1]!, t = l ? Math.max(0, Math.min(1, dot(sub(p, a), sub(b, a)) / (l * l))) : 0, d = dist(p, lerp(a, b, t)); if (d < best) { best = d; out = at[i - 1]! + t * l } } return out }
  const closed = dist(line[0]!, line.at(-1)!) < 0.5, fixed = gates.map(where).filter(s => s !== null), sharp = straight(line)
  const corners = sharp.slice(1, -1).filter((p, i) => dot(unit(sub(p, sharp[i]!)), unit(sub(sharp[i + 2]!, p))) < BEND).map(p => at[line.indexOf(p)]!)
  // A closed wall has no ends, and the distance over its seam counts too.
  const stops = [...fixed], away = (a: number, b: number) => { const d = Math.abs(a - b); return closed ? Math.min(d, total - d) : d }
  // The ends go first, then corners as long as there is room for them.
  for (const s of closed ? [0, ...corners] : [0, total, ...corners]) if (!stops.some(o => away(o, s) < step * 0.5)) stops.push(s)
  stops.sort((a, b) => a - b)
  const out = stops.filter(s => !fixed.includes(s))
  if (closed && stops.length) stops.push(stops[0]! + total)
  for (let i = 1; i < stops.length; i++) { const a = stops[i - 1]!, gap = stops[i]! - a, n = Math.max(1, Math.round(gap / step)); for (let k = 1; k < n; k++) out.push(a + (gap * k) / n) }
  return out.map(s => (s > total ? s - total : s)).sort((a, b) => a - b).map(point)
}
