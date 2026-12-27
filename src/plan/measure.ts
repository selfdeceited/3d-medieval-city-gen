import { cross, dist, sub, type Pt } from '../core/geom.ts'
import type { Plan } from './plan.ts'
import { areaOf, band, common, cut, join, pieces, type Shape } from './poly.ts'

/** What a plan and a map of a real town have in common: outlines, water and places of growth, in metres. */
export interface Outline { stages: readonly Shape[]; water: Shape; /** The main market first. */ nuclei: readonly Pt[]; }

/** Numbers without units, so that a town of any size can be compared with any other. */
export interface Measure {
  /** Separate parts: water or fields lie between them. */
  parts: number
  /** Share of the biggest part. */
  main: number
  /** Share of the town that its first stage covered. */
  core: number
  /** Length over width. */
  long: number
  /** How much of its convex hull the town fills: a star or a town in two parts fills little. */
  full: number
  /** Share of water in a circle around the town. */
  water: number
  nuclei: number
  /** Mean way from the market to the other nuclei; 1 is the radius of a round town of the same area. */
  spread: number
}

/** Convex hull, counter-clockwise. */
function hull(points: readonly Pt[]): Pt[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (l: readonly Pt[]) => { const h: Pt[] = []; for (const q of l) { while (h.length > 1 && cross(sub(h.at(-1)!, h.at(-2)!), sub(q, h.at(-1)!)) <= 0) h.pop(); h.push(q) } return h.slice(0, -1) }
  return [...half(p), ...half([...p].reverse())]
}
/** Area, middle and second moments of a shape. */
function moments(s: Shape): { a: number; c: Pt; xx: number; yy: number; xy: number } {
  let a = 0, x = 0, y = 0, xx = 0, yy = 0, xy = 0
  for (const r of s) r.forEach((p, i) => { const q = r[(i + 1) % r.length]!, k = cross(p, q); a += k / 2; x += ((p[0] + q[0]) * k) / 6; y += ((p[1] + q[1]) * k) / 6; xx += ((p[0] ** 2 + p[0] * q[0] + q[0] ** 2) * k) / 12; yy += ((p[1] ** 2 + p[1] * q[1] + q[1] ** 2) * k) / 12; xy += ((p[0] * q[1] + 2 * p[0] * p[1] + 2 * q[0] * q[1] + q[0] * p[1]) * k) / 24 })
  const c: Pt = [x / a, y / a]
  return { a, c, xx: xx / a - c[0] ** 2, yy: yy / a - c[1] ** 2, xy: xy / a - c[0] * c[1] }
}

export function measure({ stages, water, nuclei }: Outline): Measure {
  const dry = stages.map(s => cut(s, water)), now = dry.at(-1)!, m = moments(now), R = Math.sqrt(m.a / Math.PI), areas = pieces(now).map(areaOf).filter(a => a > 0.015 * m.a).sort((a, b) => b - a)
  const mid = (m.xx + m.yy) / 2, off = Math.hypot((m.xx - m.yy) / 2, m.xy), ring = Array.from({ length: 48 }, (_, i): Pt => [m.c[0] + Math.cos((i * Math.PI) / 24) * 1.5 * R, m.c[1] + Math.sin((i * Math.PI) / 24) * 1.5 * R]), others = nuclei.slice(1)
  return {
    parts: areas.length, main: areas[0]! / m.a, core: areaOf(dry[0]!) / m.a, long: Math.sqrt((mid + off) / (mid - off)), full: m.a / areaOf([hull(now.flat())]), water: areaOf(common([ring], water)) / areaOf([ring]),
    nuclei: nuclei.length, spread: others.length ? others.reduce((s, p) => s + dist(p, nuclei[0]!), 0) / others.length / R : 0,
  }
}

/** A brook does not part a town, so it does not count as water. */
const BROOK = 20
export const measurePlan = (p: Plan): Measure => measure({ stages: p.stages, water: cut(p.site.water, join(...p.site.rivers.filter(o => o.canal || o.width < BROOK).map(o => band(o.line, o.width + 1)))), nuclei: p.nuclei.map(n => n.at) })
