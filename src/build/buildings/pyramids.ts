import { dot, lineDistance, pointInRing, type Pt, type Ring } from '../../core/geom.ts'
import { mix, shade, type Rgb, type V3 } from '../../core/mesh.ts'
import type { TemplePlan } from '../../core/options.ts'
import { disc, Frame, frustum } from '../environment/frame.ts'
import { VOID } from '../environment/palette.ts'
import { block, facade, plan as planPoint, type Brush } from './brush.ts'
import { innermost } from './fittings.ts'
import { frontEdge, terrace, type Site } from './landmarks.ts'
import { mainAxis } from './plan.ts'
import { Lot } from '../../core/halls.ts'

/** The colour of the rain god beside the red of the sun. */
const SKY: Rgb = [58, 124, 142]
const STRAW: Rgb = [176, 146, 88]

/** A raised rectangle in the axes of a temple: half depth, half width. */
type Half = readonly [number, number]

/** Draws in the axes of one temple: x to the front, y to its left. */
class Mound {
  private readonly brush: Brush
  private readonly f: Frame
  readonly stone: Rgb
  readonly red: Rgb
  constructor(site: Site, f: Frame) { this.brush = site.brush; this.f = f; this.stone = site.s.stone; this.red = site.s.roof }
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: Rgb = this.stone): void { this.f.box(this.brush.base('masonry'), x0, x1, y0, y1, z0, z1, c, true) }
  /** Painted relief; small enough to vanish far away. */
  paint(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: Rgb): void { this.f.box(this.brush.detail('masonry'), x0, x1, y0, y1, z0, z1, c, true) }
  poly(pts: readonly V3[], c: Rgb): void { this.f.poly(this.brush.base('masonry'), pts, c) }
  /** Four leaning sides and a top. */
  slope([a, b]: Half, z0: number, [p, q]: Half, z1: number, c: Rgb, x = 0, y = 0, top = true): void {
    const low: V3[] = [[x - a, y - b, z0], [x + a, y - b, z0], [x + a, y + b, z0], [x - a, y + b, z0]], high: V3[] = [[x - p, y - q, z1], [x + p, y - q, z1], [x + p, y + q, z1], [x - p, y + q, z1]]
    low.forEach((v, i) => { const k = (i + 1) % 4; this.poly([v, low[k]!, high[k]!, high[i]!], c) })
    if (top) this.poly(high, shade(c, 1.03))
  }
  /** One step of a pyramid: a slope with a framed panel above it, or a slope alone. */
  tier([a, b]: Half, [p, q]: Half, z0: number, z1: number, panels: boolean, painted: Rgb): void {
    if (!panels) {
      // A steep face with a moulding under the edge of the ledge.
      const u = p + (a - p) * 0.5, v = q + (b - q) * 0.5, lip = Math.min(0.5, (z1 - z0) * 0.22), d = Math.min(0.14, (a - p) * 0.2)
      this.slope([a, b], z0, [u, v], z1 - lip, this.stone, 0, 0, false)
      this.f.box(this.brush.base('masonry'), -u - d, u + d, -v - d, v + d, z1 - lip, z1, shade(this.stone, 1.06), true)
      return
    }
    const mid = z0 + (z1 - z0) * 0.42, u = p + (a - p) * 0.55, v = q + (b - q) * 0.55, d = 0.04, h = z1 - mid
    this.slope([a, b], z0, [p, q], mid, shade(this.stone, 0.95), 0, 0, false)
    this.f.box(this.brush.base('masonry'), -u, u, -v, v, mid, z1, this.stone, true)
    for (const s of [-1, 1]) {
      this.paint(s > 0 ? u : -u - d, s > 0 ? u + d : -u, -v + 0.5, v - 0.5, mid + h * 0.24, z1 - h * 0.24, painted)
      this.paint(-u + 0.5, u - 0.5, s > 0 ? v : -v - d, s > 0 ? v + d : -v, mid + h * 0.24, z1 - h * 0.24, painted)
    }
  }
  /** Steps down from (x1, z1) to (x0, z0) with a ramp on both sides; the lower end lies further out. */
  stairs(x1: number, z1: number, x0: number, z0: number, y0: number, y1: number, ramp: number, c: Rgb, heads: boolean): void {
    const n = Math.max(2, Math.round((z1 - z0) / 0.36)), run = (x0 - x1) / n, rise = (z1 - z0) / n
    for (let i = 0; i < n; i++) {
      const xa = x1 + i * run, xb = xa + run, zb = z1 - (i + 1) * rise
      this.poly([[xa, y0, zb], [xb, y0, zb], [xb, y1, zb], [xa, y1, zb]], i % 2 ? c : shade(c, 0.97)); this.poly([[xa, y0, zb], [xa, y1, zb], [xa, y1, zb + rise], [xa, y0, zb + rise]], shade(c, 0.86))
    }
    if (ramp <= 0) return
    const up = 0.42
    for (const [a, b] of [[y0 - ramp, y0], [y1, y1 + ramp]] as const) {
      const side = (y: number): V3[] => [[x1, y, z0 - 0.5], [x0, y, z0 - 0.5], [x0, y, z0 + up], [x1, y, z1 + up]]
      this.poly(side(a), shade(this.stone, 1.04)); this.poly(side(b).reverse(), shade(this.stone, 1.04))
      this.poly([[x1, a, z1 + up], [x0, a, z0 + up], [x0, b, z0 + up], [x1, b, z1 + up]], shade(this.stone, 1.08)); this.poly([[x0, a, z0 - 0.5], [x0, b, z0 - 0.5], [x0, b, z0 + up], [x0, a, z0 + up]], this.stone)
      this.box(x1 - ramp * 0.9, x1 + 0.1, a, b, z1, z1 + up + 0.55, shade(this.stone, 1.08))
      if (!heads) continue
      // The heads of snakes lie at the foot of the ramps.
      const m = (a + b) / 2, w = ramp * 0.62
      this.box(x0 - 0.2, x0 + ramp * 0.9, m - w, m + w, z0 - 0.5, z0 + ramp * 0.5, shade(this.stone, 0.92)); this.box(x0 - 0.2, x0 + ramp * 1.3, m - w * 0.8, m + w * 0.8, z0 + ramp * 0.62, z0 + ramp * 1.05, shade(this.stone, 0.96))
      this.paint(x0, x0 + ramp * 0.95, m - w * 0.7, m + w * 0.7, z0 + ramp * 0.5, z0 + ramp * 0.62, this.red)
    }
  }
  /** Dark opening with a painted frame on the front (or another side) of a box. */
  door(x: number, y: number, z: number, w: number, h: number, c: Rgb = this.red): void {
    this.paint(x, x + 0.05, y - w / 2 - 0.28, y + w / 2 + 0.28, z, z + h + 0.34, c); this.paint(x + 0.05, x + 0.08, y - w / 2, y + w / 2, z, z + h, VOID)
  }
  /** A house of a god: thick walls with doors and a high upper part. Returns its top. */
  shrine(x: number, y: number, [a, b]: Half, z: number, h: number, doors: number, look: 'comb' | 'steep' | 'crest', c: Rgb): number {
    const wall = look === 'steep' ? shade(this.stone, 1.03) : this.stone, eave = z + h
    this.box(x - a, x + a, y - b, y + b, z, eave, wall)
    const w = Math.min(1.9, (b * 2 - 0.8) / (doors * 1.7)), step = (b * 2) / doors
    for (let i = 0; i < doors; i++) this.door(x + a, y - b + (i + 0.5) * step, z, w, h * 0.68, c)
    if (look === 'crest') {
      for (const s of [-1, 1]) for (const t of [0]) { this.paint(x + t - w / 2, x + t + w / 2, s > 0 ? y + b : y - b - 0.06, s > 0 ? y + b + 0.06 : y - b, z, z + h * 0.68, VOID) }
      this.paint(x - a - 0.06, x - a, y - w / 2, y + w / 2, z, z + h * 0.68, VOID)
      this.box(x - a - 0.22, x + a + 0.22, y - b - 0.22, y + b + 0.22, eave, eave + 0.35, shade(this.stone, 1.06))
      this.box(x - a, x + a, y - b, y + b, eave + 0.35, eave + 1.25, c); this.box(x - a - 0.18, x + a + 0.18, y - b - 0.18, y + b + 0.18, eave + 1.25, eave + 1.55, shade(this.stone, 1.06))
      this.merlons(x, y, [a + 0.1, b + 0.1], eave + 1.55)
      return eave + 2.3
    }
    if (look === 'steep') {
      // A tall straight roof, studded and painted in the colour of the god.
      const high = eave + h * 1.25, p = a * 0.72, q = b * 0.8
      this.box(x - a - 0.15, x + a + 0.15, y - b - 0.15, y + b + 0.15, eave, eave + 0.3, shade(this.stone, 1.07))
      this.slope([a, b], eave + 0.3, [p, q], high, c, x, y)
      for (const t of [0.3, 0.55]) { const at = a + (p - a) * t + 0.02; for (let i = 0, n = Math.max(3, Math.round(b * 1.6)); i < n; i++) { const v = y - b * 0.8 + ((i + 0.5) * b * 1.6) / n, z0 = eave + 0.3 + (high - eave) * t; this.paint(x + at - 0.1, x + at + 0.14, v - 0.13, v + 0.13, z0, z0 + 0.28, shade(this.stone, 1.1)) } }
      this.merlons(x, y, [p, q], high)
      return high + 0.75
    }
    // A sloping upper front in paint, and the comb that makes the temple taller than it is.
    this.box(x - a - 0.2, x + a + 0.2, y - b - 0.2, y + b + 0.2, eave, eave + 0.3, shade(this.stone, 1.06))
    const low = eave + h * 0.5; this.slope([a, b], eave + 0.3, [a * 0.78, b * 0.88], low, c, x, y)
    const comb = h * 1.5, d = Math.min(0.75, a * 0.3), back = x - a * 0.25
    for (const [t0, t1, k] of [[0, 0.45, 0.82], [0.45, 0.8, 0.66], [0.8, 1, 0.42]] as const) {
      const half = b * k, z0 = low + comb * t0, z1 = low + comb * t1
      this.box(back - d, back + d, y - half, y + half, z0, z1, this.stone)
      for (const s of [-1, 1]) for (let i = 0, n = Math.max(2, Math.round(half * 1.1)); i < n; i++) { const v = y - half + ((i + 0.5) * half * 2) / n, e = (half / n) * 0.5, at = back + s * d; this.paint(Math.min(at, at + s * 0.05), Math.max(at, at + s * 0.05), v - e, v + e, z0 + (z1 - z0) * 0.25, z1 - (z1 - z0) * 0.2, i % 2 ? shade(c, 0.75) : VOID) }
    }
    return low + comb
  }
  /** Small stepped blocks along the edge of a roof. */
  private merlons(x: number, y: number, [a, b]: Half, z: number): void {
    const row = (from: number, to: number, put: (t: number) => void) => { const n = Math.max(2, Math.round((to - from) / 1.3)); for (let i = 0; i < n; i++) put(from + ((i + 0.5) * (to - from)) / n) }
    const one = (u: number, v: number) => { const d = this.brush.detail('masonry'), c = shade(this.stone, 1.07); this.f.box(d, u - 0.34, u + 0.34, v - 0.34, v + 0.34, z, z + 0.4, c); this.f.box(d, u - 0.17, u + 0.17, v - 0.17, v + 0.17, z + 0.4, z + 0.75, c) }
    for (const s of [-1, 1]) { row(y - b, y + b, v => one(x + s * (a - 0.34), v)); row(x - a + 0.9, x + a - 0.9, u => one(u, y + s * (b - 0.34))) }
  }
  /** The round house of the wind god under a cone of straw. */
  round(r: number, z: number, h: number): number {
    const m = this.brush.base('masonry'), at = this.f.pt(0, 0), n = 20
    frustum(m, at, r, z, r, z + h, n, this.stone); frustum(m, at, r + 0.12, z + h - 0.7, r + 0.12, z + h, n, this.red)
    this.door(r - 0.05, 0, z, Math.min(1.7, r * 0.7), h * 0.66)
    const top = z + h + r * 1.5; frustum(this.brush.base('thatch'), at, r + 0.6, z + h - 0.25, 0, top, n, STRAW); disc(this.brush.base('thatch'), at, r + 0.6, z + h - 0.25, n, shade(STRAW, 0.5), 0, 0, true)
    return top
  }
  drum(r0: number, r1: number, z0: number, z1: number): void { const m = this.brush.base('masonry'), at = this.f.pt(0, 0); frustum(m, at, r0, z0, r1, z1, 24, shade(this.stone, 0.97)); disc(m, at, r1, z1, 24, shade(this.stone, 1.02)) }
}

/** The largest rectangle around a point that looks along `dir` and stays inside the outline: to the front, back, left and right. */
export function roomIn(ring: Ring, at: Pt, dir: Pt, most: number): [number, number, number, number] {
  const f = new Frame(at, dir), ends: [number, number, number, number] = [1, 1, 1, 1], free = (p: Pt) => pointInRing(p, ring) && lineDistance(p, ring, true) > 0.35
  const fits = ([a, b, c, d]: readonly number[]) => { for (let i = 0; i <= 6; i++) { const u = -b! + ((a! + b!) * i) / 6, v = -d! + ((c! + d!) * i) / 6; if (!free(f.pt(u, c!)) || !free(f.pt(u, -d!)) || !free(f.pt(a!, v)) || !free(f.pt(-b!, v))) return false } return true }
  const open = new Set([0, 1, 2, 3])
  while (open.size) for (const i of [...open]) {
    const next = [...ends] as typeof ends
    next[i] = next[i]! + 0.4
    if (next[i]! > most || next[i % 2 ? i - 1 : i + 1]! + next[i]! > most * 1.7 || !fits(next)) open.delete(i); else ends[i] = next[i]!
  }
  return ends
}

/** A temple on a stepped pyramid, on the paved ground of its plot. `twin`: two flights to two houses, red and blue. `west`: one steep pyramid with a high comb. `crossing`: steps on all four sides, or round for a small one. `hall`: a long house of many doors on a low base. */
export function pyramidTemple(site: Site, grand: boolean, plan: TemplePlan): void {
  const { ring, clear, floor, s, brush, ground } = site, k = s.scale, edge = frontEdge(site, mainAxis(ring)), front = facade(ring, edge), { at } = innermost(ring)
  terrace(brush, ring, floor + 0.01, shade(mix(s.stone, [196, 186, 164], 0.5), 0.97))
  const x = front.len / 2, street = planPoint(front, x, 1.2), low = Math.min(floor, ground.height(street[0], street[1])), wide = Math.min(front.len * 0.45, grand ? 6 : 3.6)
  brush.door = { at: planPoint(front, x), out: front.n, width: Math.min(wide, 3) }
  // Steps from the street up to the paved ground.
  const n = Math.ceil((floor - low) / 0.28), tread = Math.min(0.34, (Math.max(0.6, clear[edge]!) * 0.5) / Math.max(1, n))
  for (let i = 1; i < n; i++) block(brush.base('masonry'), front, x - wide / 2, x + wide / 2, low - 0.4, floor - i * 0.28, (i + 0.5) * tread, shade(s.stone, i % 2 ? 0.94 : 0.98))

  // On a long plot the pyramid stands at the back, behind a yard of its own; on a wide one in the middle.
  const [a, b, c, d] = roomIn(ring, at, front.n, grand ? 34 : 17), f = new Frame(at, front.n), full = (a + b) / 2, half0 = (c + d) / 2, long = plan === 'hall' ? 1 : plan === 'twin' ? 1.25 : 1.6
  const deep = Math.min(full, Math.max(3, half0 * long)), broad = plan === 'hall' ? half0 : Math.min(half0, Math.max(2.2, full * 1.5)), middle = f.pt(-b + deep, (c - d) / 2)
  const mound = new Mound(site, new Frame(middle, front.n)), red = s.roof, least = grand ? 2.9 : 1.9
  if (deep < 3 || broad < 2.2) { mound.shrine(0, 0, [Math.max(1, deep * 0.8), Math.max(1, broad * 0.8)], floor, 3.4, 1, 'crest', red); return }
  const two = plan === 'twin' && broad > (grand ? 6.4 : 5.4), flat = plan === 'hall', four = plan === 'crossing' && grand && Math.min(deep, broad) > 9
  if (plan === 'crossing' && !four) {
    const r = Math.min(deep * 0.86, broad), tiers = 3, h = Math.min(grand ? 3 : 1.9, r * 0.28) * k
    for (let i = 0; i < tiers; i++) mound.drum(r * (1 - i * 0.17), r * (0.95 - i * 0.17), floor + i * h, floor + (i + 1) * h)
    const top = floor + tiers * h, out = r * 0.61; mound.stairs(out - 0.3, top, r + 1, floor, -Math.min(1.7, r * 0.25), Math.min(1.7, r * 0.25), 0.5, s.stone, false)
    mound.round(r * 0.42, top, Math.min(4.2, r * 0.6) * k)
    return
  }
  // Steps jut out before the slope, so the pyramid stands a little further back.
  const jut = four ? 1.4 : Math.min(3, deep * 0.16), hx = four ? deep - jut : deep - jut / 2, hy = four ? broad - jut : broad, steep = (plan === 'west' ? 1.7 : four ? 1.2 : 1.45) * (grand ? 1.25 : 1)
  const size = Math.min(hx, hy), H = flat ? Math.min(grand ? 5 : 2.6, size * 0.45) * k : Math.min((grand ? 27 : 11) * k, steep * (size - least) * (two ? Math.min(1, hx / 9) : 1)), tiers = flat ? (grand ? 2 : 1) : Math.max(2, Math.min(9, Math.round(H / (grand ? 3 : 2.3))))
  const inset = flat ? H * 0.35 : Math.max(0.5, Math.min(H / steep, size - least)), side = Math.min(inset, hy - (two ? Math.min(least * 2, hy * 0.72) : least)), half = (i: number): Half => [hx - (inset * i) / tiers, hy - (side * i) / tiers], top = floor + H, shift = four ? 0 : -jut / 2
  const body = new Mound(site, new Frame(new Frame(middle, front.n).pt(shift, 0), front.n)), panels = plan !== 'west'
  for (let i = 0; i < tiers; i++) body.tier(half(i), half(i + 1), floor + (H * i) / tiers, floor + (H * (i + 1)) / tiers, panels, i % 2 && two ? SKY : red)
  const [px, py] = half(tiers), edgeX = panels ? px + (inset / tiers) * 0.55 : px, foot = hx + jut, ramp = Math.min(1.1, size * 0.07)
  const flight = (m: Mound, y0: number, y1: number, from: number, to: number, c: Rgb) => m.stairs(from, top, to, floor, y0, y1, ramp, c, grand && !flat)
  if (flat) {
    const w = Math.min(py * 0.45, 5)
    flight(body, -w, w, edgeX, foot, s.stone)
    palaceOn(body, [px, py], top, k, grand)
    return
  }
  if (two) {
    const w = py * 0.42, h = Math.min(4, py * 0.55) * k, deepness = Math.min(px * 0.6, 4)
    for (const [j, c] of [[1, SKY], [-1, red]] as const) {
      flight(body, j * (py * 0.52) - w * 0.72, j * (py * 0.52) + w * 0.72, edgeX, foot, mix(s.stone, c, 0.22))
      body.shrine(-px + deepness + 0.4, j * (py * 0.52), [deepness, w], top, h, 1, 'steep', c)
    }
    return
  }
  const w = Math.min(py * 0.62, (grand ? 4.2 : 2.2) * (four ? 1 : 0.9))
  if (four) {
    for (const turn of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
      const dir: Pt = [front.n[0] * turn[0] - front.n[1] * turn[1], front.n[1] * turn[0] + front.n[0] * turn[1]], along = turn[0] ? 0 : 1, m = new Mound(site, new Frame(middle, dir)), across = along ? px : py, wide2 = Math.min(w, across * 0.62)
      const sx = along ? py + (side / tiers) * 0.55 : edgeX; flight(m, -wide2, wide2, sx, (along ? hy : hx) + jut, s.stone)
    }
    body.shrine(0, 0, [px * 0.72, py * 0.72], top, Math.min(5.4, px) * k, 1, 'crest', red)
    return
  }
  flight(body, -w, w, edgeX, foot, s.stone)
  const a0 = Math.min(px - 0.5, 4.5), h = Math.min(grand ? 4.8 : 3.3, a0 * 1.5) * k
  body.shrine(-px + a0 + 0.35, 0, [a0, Math.min(py - 0.5, grand ? 6.5 : 4)], top, h, grand && py > 4.5 ? 3 : 1, 'comb', red)
}

/** The court of the ball game: a sunken lane between two sloping walls with a stone ring high on each, low walls around its ends. */
export function ballCourt(site: Site): void {
  const { s, brush, ground } = site, lot = new Lot(site.ring), long = Math.max(lot.D, lot.W) - 0.6, wide = Math.min(lot.D, lot.W) - 0.6, dir: Pt = lot.W > lot.D ? lot.n : lot.d, { min, max } = ground.range(site.ring), floor = max + 0.15
  const m = new Mound(site, new Frame(lot.at, dir)), F = new Frame(lot.at, dir), base = brush.base('masonry'), lane = Math.max(3.2, Math.min(wide * 0.34, 13)), wing = long * 0.66, high = Math.min(7.5, 2.6 + wide * 0.16) * s.scale, lean = Math.min(3.4, (wide - lane) * 0.3)
  F.box(base, -long, long, -wide, wide, min - 0.6, floor, shade(mix(s.stone, [190, 176, 150], 0.5), 0.96))
  for (const j of [-1, 1]) {
    const y = (v: number) => j * v, face = (pts: V3[], c: Rgb) => m.poly(j > 0 ? pts : pts.reverse(), c), b0 = floor + 0.9, b1 = floor + high * 0.45
    // Bench, slope, wall; the far side goes down in steps.
    face([[-wing, y(lane), floor], [-wing, y(lane), b0], [wing, y(lane), b0], [wing, y(lane), floor]], shade(s.stone, 0.92))
    face([[-wing, y(lane), b0], [-wing, y(lane + lean), b1], [wing, y(lane + lean), b1], [wing, y(lane), b0]], shade(s.stone, 1.04))
    const inner = lane + lean, outer = Math.min(wide - 1.2, inner + 12), step = Math.min(wide, outer + 5), [v0, v1] = j > 0 ? [inner, outer] : [-outer, -inner]
    m.box(-wing, wing, v0, v1, floor, floor + high)
    for (const e of [-1, 1]) { const pts: V3[] = [[e * wing, y(lane), floor], [e * wing, y(inner), floor], [e * wing, y(inner), b1], [e * wing, y(lane), b0]]; m.poly((e * j > 0) ? pts : pts.reverse(), shade(s.stone, 0.95)) }
    m.paint(-wing + 0.5, wing - 0.5, Math.min(y(inner), y(inner - 0.05)), Math.max(y(inner), y(inner - 0.05)), floor + high * 0.74, floor + high * 0.9, s.roof)
    // The ring stands out of the wall, its hole along the lane.
    const r = Math.min(0.95, high * 0.16), z = floor + high * 0.62, mid = y(inner - r * 0.85), stone = shade(s.stone, 0.85), N = 12
    for (let i = 0; i < N; i++) {
      const t0 = (i / N) * Math.PI * 2, t1 = ((i + 1) / N) * Math.PI * 2, p = (x: number, q: number, t: number): V3 => [x, mid + Math.cos(t) * q, z + Math.sin(t) * q]
      for (const x of [-0.18, 0.18]) { const f = [p(x, r, t0), p(x, r, t1), p(x, r * 0.45, t1), p(x, r * 0.45, t0)]; m.poly(x > 0 ? f : f.reverse(), stone) }
      m.poly([p(-0.18, r, t0), p(-0.18, r, t1), p(0.18, r, t1), p(0.18, r, t0)], stone); m.poly([p(0.18, r * 0.45, t0), p(0.18, r * 0.45, t1), p(-0.18, r * 0.45, t1), p(-0.18, r * 0.45, t0)], shade(stone, 0.7))
    }
    const house = Math.min(4.5, (outer - inner) * 0.42)
    if (house > 1.4) {
      const t = new Mound(site, new Frame(F.pt(0, y((inner + outer) / 2)), [-dir[1] * -j, dir[0] * -j])); t.shrine(0, 0, [house, Math.min(wing * 0.4, 10)], floor + high, 3.4, wing > 18 ? 5 : 3, 'crest', s.roof) }
    m.box(-wing, wing, j > 0 ? outer : -step, j > 0 ? step : -outer, floor, floor + high * 0.5, shade(s.stone, 0.96))
    m.paint(-wing + 0.5, wing - 0.5, j > 0 ? outer : -outer - 0.05, j > 0 ? outer + 0.05 : -outer, floor + high * 0.74, floor + high * 0.9, s.roof)
  }
  // Round stones mark the middle of the lane and its ends.
  for (const x of [-wing * 0.7, 0, wing * 0.7]) disc(base, F.pt(x, 0), Math.min(0.9, lane * 0.16), floor + 0.05, 14, shade(s.roof, x ? 1.15 : 0.95))
  F.box(base, -wing, wing, -lane, lane, floor - 0.1, floor + 0.03, shade(s.stone, 1.02))
  for (const e of [-1, 1]) {
    // One end is open to those who come in.
    const [x0, x1] = e > 0 ? [long - 1, long] : [-long, -long + 1]
    if (dot(F.dir, lot.d) * e > 0.5) { const gap = Math.min(3, wide * 0.3); m.box(x0, x1, gap, wide, floor, floor + 2.1); m.box(x0, x1, -wide, -gap, floor, floor + 2.1) } else m.box(x0, x1, -wide, wide, floor, floor + 2.1)
    for (const j of [-1, 1]) m.box(e > 0 ? wing : -long + 1, e > 0 ? long - 1 : -wing, j > 0 ? wide - 1 : -wide, j > 0 ? wide : -wide + 1, floor, floor + 2.1)
  }
}

/** A long house of many doors along the back of a terrace, with a second one on the roof of a large one. */
function palaceOn(m: Mound, [px, py]: Half, z: number, k: number, grand: boolean): void {
  const h = (grand ? 4.6 : 3.4) * k, doors = Math.max(3, Math.min(11, 2 * Math.floor(py / 2.6) + 1)), lot: Half = [Math.min(px * 0.62, 6.5), py - 0.7], back = -px + lot[0] + 0.5
  m.shrine(back, 0, lot, z, h, doors, 'crest', m.red)
  if (grand && lot[0] > 4) m.shrine(back - 0.8, 0, [lot[0] * 0.55, lot[1] * 0.45], z + h + 1.3, h * 0.8, 3, 'crest', m.red)
}

/** What stands on the walled height of a lord: houses around a court, or the steep temple of a citadel with two lower houses. Says whether there was room. */
export function acropolis(site: Site, deck: number, out: Pt, citadel: boolean): boolean {
  const { ring, s } = site, k = s.scale, { at } = innermost(ring), ends = roomIn(ring, at, out, 60), [a, b, c, d] = ends.map(v => v - 2.4) as typeof ends, deep = (a + b) / 2, broad = (c + d) / 2
  if (deep < 8 || broad < 8) return false
  const f = new Frame(at, out), mid = f.pt((a - b) / 2, (c - d) / 2), F = new Frame(mid, out), red = s.roof, px = Math.min(deep * 0.5, citadel ? broad * 0.55 : 15), base = citadel ? Math.min(13, px * 1.25) * k : 4 * k
  const m = new Mound(site, new Frame(F.pt(-deep + px, 0), out)), wide = citadel ? Math.min(broad * 0.62, px * 1.2) : broad * 0.82, tiers = citadel ? Math.max(3, Math.round(base / 2.4)) : 2, inset = citadel ? Math.min(px * 0.55, base / 1.5) : base * 0.3, half = (i: number): Half => [px - (inset * i) / tiers, wide - (inset * i) / tiers]
  for (let i = 0; i < tiers; i++) m.tier(half(i), half(i + 1), deck + (base * i) / tiers, deck + (base * (i + 1)) / tiers, !citadel, red)
  const [tx, ty] = half(tiers), w = Math.min(ty * 0.5, 4.5)
  m.stairs(tx, deck + base, px + Math.min(2.4, deep * 0.14), deck, -w, w, 0.8, s.stone, true)
  if (citadel) m.shrine(-tx + Math.min(tx - 0.5, 4) + 0.3, 0, [Math.min(tx - 0.5, 4), Math.min(ty - 0.5, 6)], deck + base, 4.2 * k, 3, 'comb', red)
  else palaceOn(m, [tx, ty], deck + base, k, true)
  // Lower houses on both sides look at the court.
  const free = 2 * deep - 2 * px - 2.6, lot: Half = [Math.min(4, broad * 0.24), free / 2 - 0.4]
  if (lot[1] > 2.6) for (const e of [-1, 1]) {
    const wing = new Mound(site, new Frame(F.pt(deep - free / 2, e * (broad - lot[0] - 0.9)), [out[1] * e, -out[0] * e]))
    wing.box(-lot[0] - 0.8, lot[0] + 0.8, -lot[1] - 0.3, lot[1] + 0.3, deck - 0.1, deck + 0.7); wing.shrine(0, 0, lot, deck + 0.7, 3.6 * k, Math.max(2, Math.round(lot[1] / 1.6)), 'crest', e > 0 ? SKY : red)
  }
  return true
}
