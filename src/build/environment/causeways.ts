import type { City, Line } from '../../core/city.ts'
import { add, dist, lineDistance, scale, sub, unit, type Pt } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'
import { mix, shade, type MeshSink, type Rgb, type V3 } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import { stoneColours } from './palette.ts'

/** Height of the road over the wet land, slope of the ways up, and the steepest one that is still fine. */
const RISE = 1.8, SLOPE = 0.06, STEEP = 0.1
/** Metres from one end where the bank has its whole height. */
const UP = RISE / SLOPE
const STEP = 4, KERB = 0.6, LIP = 0.16, BATTER = 0.28
/** Metres between the marker stones and between the culverts. */
const STONES = 6, CULVERTS = 18

export interface Bank { pts: Pt[]; /** Height of the road at every point. */ deck: number[]; half: number }

/** The road over every marsh, from the land up and down again. Where two of them meet they have one height. */
export function banksOf(city: City, ground: Ground, wider = 1): Bank[] {
  const out: Bank[] = []
  // The long ones first, and the others come to them.
  const length = (l: Line) => l.pts.reduce((s, p, i) => s + (i ? dist(p, l.pts[i - 1]!) : 0), 0)
  for (const line of [...(city.given?.dykes ?? [])].sort((a, b) => b.width - a.width || length(b) - length(a))) {
    const pts: Pt[] = [line.pts[0]!], half = (line.width / 2) * Math.max(1, wider)
    for (let i = 1; i < line.pts.length; i++) { const a = line.pts[i - 1]!, b = line.pts[i]!, n = Math.max(1, Math.round(dist(a, b) / STEP)); for (let k = 1; k <= n; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]) }
    // The map may end before the road does.
    const fits = ([x, y]: Pt) => { const r = half + KERB + 0.8; return ground.contains(x - r, y - r) && ground.contains(x + r, y + r) }
    while (pts.length && !fits(pts[0]!)) pts.shift()
    const beyond = pts.findIndex(p => !fits(p))
    if (beyond >= 0) pts.length = beyond
    if (pts.length < 3) continue
    const at = [0]
    for (let i = 1; i < pts.length; i++) at.push(at[i - 1]! + dist(pts[i - 1]!, pts[i]!))
    const long = at.at(-1)!, last = pts.length - 1
    const met = (p: Pt): number | null => { for (const o of out) { const k = o.pts.reduce((m, q, i) => (dist(q, p) < dist(o.pts[m]!, p) ? i : m), 0); if (dist(o.pts[k]!, p) < o.half + STEP) return o.deck[k]! } return null }
    const e = city.extent, off = (p: Pt) => Math.min(p[0] - e.minX, e.maxX - p[0], p[1] - e.minY, e.maxY - p[1]) < 30
    // At the edge of the map the bank goes on, it does not come down.
    const ends = [0, last].map(i => ({ i, z: met(pts[i]!), open: off(pts[i]!) }))
    const land = pts.map((p, i) => { const s = side(pts, i); return Math.max(...[-1, -0.5, 0, 0.5, 1].map(k => ground.height(...add(p, scale(s, k * half))))) + 0.07 })
    const lift = pts.map((_, i) => { const d = Math.min(ends[0]!.z !== null || ends[0]!.open ? Infinity : at[i]!, ends[1]!.z !== null || ends[1]!.open ? Infinity : long - at[i]!), t = Math.min(1, d / UP); return land[i]! + RISE * t * t * (3 - 2 * t) })
    // No dips: from every height the road goes down slowly on both sides.
    for (let i = 1; i <= last; i++) lift[i] = Math.max(lift[i]!, lift[i - 1]! - SLOPE * (at[i]! - at[i - 1]!))
    for (let i = last - 1; i >= 0; i--) lift[i] = Math.max(lift[i]!, lift[i + 1]! - SLOPE * (at[i + 1]! - at[i]!))
    for (const o of ends) if (!o.open || o.z !== null) { const z = o.z ?? land[o.i]!; lift.forEach((h, i) => { lift[i] = Math.max(land[i]!, Math.min(h, z + STEEP * Math.abs(at[i]! - at[o.i]!))) }) }
    out.push({ pts, deck: lift, half })
  }
  return out
}

/** To the left of the way, square to it. */
const side = (pts: readonly Pt[], i: number): Pt => { const d = unit(sub(pts[Math.min(pts.length - 1, i + 1)]!, pts[Math.max(0, i - 1)]!)); return [-d[1], d[0]] }

/** Roads over the marsh: a paved bank with stone sides, marker stones along the edge and culverts for the water. */
export function buildCauseways(city: City, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  const c = stoneColours(o), damp = mix(shade(c.stone, 0.62), [74, 84, 52], 0.4), banks = banksOf(city, ground, o.roads.width)
  banks.forEach(({ pts, deck, half }, n) => {
    // One lies a finger higher than the next, so that their stones do not flicker where they meet.
    const z = (i: number) => deck[i]! + 0.012 * (n % 5), across = pts.map((_, i) => side(pts, i)), at = (i: number, off: number): Pt => add(pts[i]!, scale(across[i]!, off)), edge = half + KERB
    const others = banks.filter(b => b.pts !== pts), hidden = (p: Pt) => others.some(b => lineDistance(p, b.pts) < b.half + KERB * 0.5)
    const foot = (i: number, s: number) => { const low = ground.height(...at(i, s * (edge + 0.6))) - 0.5; return { z: low, off: s * (edge + Math.max(0, z(i) - low) * BATTER) } }
    const v = (i: number, off: number, h: number): V3 => [...at(i, off), h]
    for (let i = 0; i + 1 < pts.length; i++) {
      const k = i + 1, mid = pts[i]!, paving = sink.get('paving', 'base', mid), stone = sink.get('masonry', 'base', mid), trim = sink.get('masonry', 'detail', mid), tone: Rgb = shade(c.stone, 0.9 + 0.08 * ((i * 7) % 4) / 3)
      paving.quad(v(i, -half, z(i)), v(k, -half, z(k)), v(k, half, z(k)), v(i, half, z(i)), shade(c.stone, 1.02))
      // The bank is solid: a layer inside tells the walker that there is no room below a high road.
      if (z(i) - ground.height(...mid) > 1.6) stone.quad(v(i, -half, z(i) - 1.2), v(k, -half, z(k) - 1.2), v(k, half, z(k) - 1.2), v(i, half, z(i) - 1.2), damp)
      for (const s of [-1, 1]) {
        if (hidden(at(i, s * edge)) && hidden(at(k, s * edge))) continue
        const a = foot(i, s), b = foot(k, s), up = (j: number) => z(j) + LIP
        const quad = (buf: typeof stone, p: V3, q: V3, r: V3, t: V3, colour: Rgb) => (s < 0 ? buf.quad(p, q, r, t, colour) : buf.quad(q, p, t, r, colour))
        // The lower part is always wet and mossy.
        const m = (j: number, f: typeof a) => { const t = 0.42; return v(j, f.off + (s * edge - f.off) * t, f.z + (up(j) - f.z) * t) }
        quad(stone, v(i, a.off, a.z), v(k, b.off, b.z), m(k, b), m(i, a), damp)
        quad(stone, m(i, a), m(k, b), v(k, s * edge, up(k)), v(i, s * edge, up(i)), tone)
        quad(trim, v(i, s * edge, up(i)), v(k, s * edge, up(k)), v(k, s * half, up(k)), v(i, s * half, up(i)), c.trim)
        quad(trim, v(k, s * half, z(k)), v(i, s * half, z(i)), v(i, s * half, up(i)), v(k, s * half, up(k)), shade(c.trim, 0.85))
        const high = z(i) - ground.height(...at(i, s * (edge + 1)))
        if (i % STONES === 3 && high > 0.7) trim.box(at(i, s * (half + KERB / 2)), unit(sub(pts[k]!, pts[i]!)), 0.42, 0.42, z(i), z(i) + 0.95, c.trim, { top: true })
        if (i % CULVERTS === 9 && high > 1.2) culvert(i, s, high)
      }
    }
    /** A low arch in the side; the water goes through below the road. */
    function culvert(i: number, s: number, high: number): void {
      const d = unit(sub(pts[i + 1]!, pts[i]!)), base = ground.height(...at(i, s * (edge + 1))) - 0.3, top = z(i) + LIP, wide = 0.95, tall = Math.min(1.25, high * 0.72), dark = sink.get('masonry', 'detail', pts[i]!)
      const on = (u: number, h: number, out: number): V3 => { const zz = base + h, off = s * (edge + (top - zz) * BATTER + out), p = add(at(i, off), scale(d, u)); return [p[0], p[1], zz] }
      const arch = (r: number, h: number, out: number): V3[] => [on(-r, 0, out), on(r, 0, out), ...Array.from({ length: 7 }, (_, j) => { const a = (j / 6) * Math.PI; return on(Math.cos(a) * r, h * 0.35 + Math.sin(a) * h * 0.65, out) })]
      for (const [r, h, out, colour] of [[wide + 0.32, tall + 0.3, 0.05, c.trim], [wide, tall, 0.09, [30, 32, 30] as Rgb]] as const) { const face = arch(r, h, out); dark.polygon(s < 0 ? face : face.reverse(), colour) }
    }
    // Where the bank ends on land it has a face of its own.
    for (const [i, turn] of [[0, 1], [pts.length - 1, -1]] as const) { if (hidden(pts[i]!)) continue; const l = foot(i, 1), r = foot(i, -1), face = [v(i, r.off, r.z), v(i, -edge, z(i) + LIP), v(i, -half, z(i)), v(i, half, z(i)), v(i, edge, z(i) + LIP), v(i, l.off, l.z)]; sink.get('masonry', 'base', pts[i]!).polygon(turn > 0 ? face : face.reverse(), c.stone) }
  })
}
