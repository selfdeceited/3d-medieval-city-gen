import { add, dist, lineDistance, pointInRing, scale, sub, unit, type Pt, type Ring } from '../core/geom.ts'
import type { Crossing, Way } from './brief.ts'
import { crossings, lengthOf, simplify, soften, stretches, walkLine } from './poly.ts'
import { QUAY, SETBACK, type River, type Site } from './site.ts'
import { nearestOn } from './spans.ts'

/** Middle of the street along a canal, metres from the water. */
export const STREET = 4.4
const STEP = 4, SHORT = 30
/** Ends that come so near to another main street are joined to it: a line traced from a map is not exact. */
const JOIN = 26
/** Over this length side by side two streets are one. */
const BESIDE = 17, SAME = 45

/** Off the water where the line runs along it; a short way across stays, and gets a bridge. */
function seat(line: readonly Pt[], { line: course, width, canal }: River): Pt[] {
  const off = width / 2 + (canal ? STREET : SETBACK + 5), near = off + (canal ? QUAY : 6), pts = walkLine(line, STEP)
  const close = pts.map(p => lineDistance(p, course) < near)
  if (!close.includes(true)) return [...line]
  /** 1 to the left of the water, -1 to the right, and the way out of it. */
  const bank = (p: Pt): { foot: Pt; out: Pt } => {
    let foot = course[0]!, way: Pt = [1, 0], best = Infinity
    for (let i = 1; i < course.length; i++) { const q = nearestOn(p, [course[i - 1]!, course[i]!]), d = dist(p, q); if (d < best) { best = d; foot = q; way = unit(sub(course[i]!, course[i - 1]!)) } }
    return { foot, out: [-way[1], way[0]] }
  }
  const out: Pt[] = []
  for (let i = 0; i < pts.length;) {
    let k = i
    while (k < pts.length && close[k] === close[i]) k++
    const part = pts.slice(i, k)
    if (!close[i]) { out.push(...part); i = k; continue }
    const feet = part.map(bank), sides = part.map((p, j) => ((p[0] - feet[j]!.foot[0]) * feet[j]!.out[0] + (p[1] - feet[j]!.foot[1]) * feet[j]!.out[1] >= 0 ? 1 : -1))
    // A short way from bank to bank is a crossing.
    if ((part.length - 1) * STEP < 3.4 * near && sides[0] !== sides.at(-1)) { out.push(...part); i = k; continue }
    // A line that sways over the water and back stays on one bank: short stretches take the side of the one before.
    const runs: { from: number; to: number; side: number }[] = []
    sides.forEach((s, j) => { const last = runs.at(-1); if (last && last.side === s) last.to = j; else runs.push({ from: j, to: j, side: s }) })
    for (;;) {
      if (runs.length < 2) break
      const j = runs.reduce((b, r, n) => (r.to - r.from < runs[b]!.to - runs[b]!.from ? n : b), 0), r = runs[j]!
      if ((r.to - r.from) * STEP > 60) break
      const to = runs[j - 1] ?? runs[j + 1]!
      to.from = Math.min(to.from, r.from); to.to = Math.max(to.to, r.to)
      runs.splice(j, 1)
      for (let n = runs.length - 1; n > 0; n--) if (runs[n]!.side === runs[n - 1]!.side) { runs[n - 1]!.to = runs[n]!.to; runs.splice(n, 1) }
    }
    for (const r of runs) for (let j = r.from; j <= r.to; j++) out.push(add(feet[j]!.foot, scale(feet[j]!.out, r.side * off)))
    i = k
  }
  return simplify(ended(ended(out, course, width).reverse(), course, width).reverse(), 0.6)
}
/** A street does not end in the water. */
function ended(line: Pt[], course: readonly Pt[], width: number): Pt[] {
  const pts = walkLine(line, 2)
  while (pts.length > 2 && lineDistance(pts.at(-1)!, course) < width / 2 + 3.5) pts.pop()
  return pts
}

/** The parts of a street that need no bridge which the brief does not give. */
function shores(site: Site, line: Pt[], wanted: readonly Crossing[] | undefined): Pt[][] {
  const hits = site.rivers.filter(o => (o.canal ? o.given : wanted)).flatMap(o => crossings(line, o.line).map(h => ({ at: h.at, half: o.width / 2 + 9 }))).filter(h => !wanted?.some(w => dist(w.at, h.at) < 30))
  return hits.length ? stretches(line, p => hits.every(h => dist(h.at, p) > h.half)) : [line]
}

/** The main streets of the brief as they can stand: on the banks, out of the sea and the castle, joined to each other. */
export function ownAvenues(site: Site, avenues: readonly Way[], forts: readonly Ring[], wanted?: readonly Crossing[]): Way[] {
  const { grid: g, sea } = site, edge = g.half - 0.6 * g.cell, out: Way[] = []
  /** Up from the beach, so that a street along the shore keeps to it. */
  const ashore = (p: Pt): Pt => {
    let q = p
    for (let i = 0; i < 6 && g.read(sea, q) < 9; i++) { const d = g.cell, up = unit([g.read(sea, [q[0] + d, q[1]]) - g.read(sea, [q[0] - d, q[1]]), g.read(sea, [q[0], q[1] + d]) - g.read(sea, [q[0], q[1] - d])]); q = add(q, scale(up, Math.min(12, 10 - g.read(sea, q)))) }
    return dist(p, q) < 40 ? q : p
  }
  for (const { line: drawn, width } of avenues) {
    let line = soften(simplify(drawn, 1), 1)
    for (const r of site.rivers) line = seat(line, r)
    if (site.land.sea !== 'none') line = simplify(walkLine(line, 8).map(ashore), 0.8)
    const free = (p: Pt) => g.read(sea, p) > 4 && Math.max(Math.abs(p[0]), Math.abs(p[1])) < edge && !forts.some(r => pointInRing(p, r) || lineDistance(p, r, true) < 9)
    for (const dry of stretches(line, free)) for (const part of shores(site, dry, wanted)) for (const l of alone(part, out.map(o => o.line))) {
      // What was cut off at the castle or at the sea may have been the far end of a bridge.
      const whole = site.rivers.reduce((s, o) => (lineDistance(s[0]!, o.line) < o.width / 2 + 3 || lineDistance(s.at(-1)!, o.line) < o.width / 2 + 3 ? simplify(ended(ended(s, o.line, o.width).reverse(), o.line, o.width).reverse(), 0.4) : s), l)
      if (lengthOf(whole) >= SHORT) out.push({ line: whole, width })
    }
  }
  // Every end looks for a street of the others, whichever was drawn first.
  out.forEach((w, i) => {
    for (const last of [false, true]) {
      const tip = last ? w.line.at(-1)! : w.line[0]!, spots = out.filter((_, k) => k !== i).map(o => nearestOn(tip, o.line)).sort((a, b) => dist(a, tip) - dist(b, tip))
      const to = spots[0]
      if (!to || dist(to, tip) > JOIN || dist(to, tip) < 0.05 || g.read(site.bank, to) < 5 || site.rivers.some(r => crossings([tip, to], r.line).length)) continue
      w.line = last ? [...w.line, to] : [to, ...w.line]
    }
  })
  return out
}

/** Without the stretches that another street already covers. */
function alone(line: Pt[], others: readonly (readonly Pt[])[]): Pt[][] {
  if (!others.length) return [line]
  const pts = walkLine(line, STEP), close = pts.map(p => others.some(o => lineDistance(p, o) < BESIDE)), out: Pt[][] = [[]]
  for (let i = 0; i < pts.length;) {
    let k = i
    while (k < pts.length && close[k] === close[i]) k++
    if (close[i] && (k - i) * STEP > SAME) { if (out.at(-1)!.length) out.push([]) } else out.at(-1)!.push(...pts.slice(i, k))
    i = k
  }
  return out.length === 1 && out[0]!.length === pts.length ? [line] : out.filter(l => l.length > 1).map(l => simplify(l, 0.4))
}

/** Whether two streets meet: they cross, or one ends on the other. */
export const touch = (a: readonly Pt[], b: readonly Pt[], by = 1): boolean => [a[0]!, a.at(-1)!].some(p => lineDistance(p, b) < by) || [b[0]!, b.at(-1)!].some(p => lineDistance(p, a) < by) || crossings(a, b).length > 0

/** Groups of streets that hang together. */
export function nets(streets: readonly Way[]): Way[][] {
  const left = [...streets], out: Way[][] = []
  while (left.length) {
    const net = [left.shift()!]
    for (let i = 0; i < net.length; i++) for (let k = left.length - 1; k >= 0; k--) if (touch(net[i]!.line, left[k]!.line)) net.push(...left.splice(k, 1))
    out.push(net)
  }
  return out
}
