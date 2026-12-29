import type { Bridge, City } from '../../core/city.ts'
import { add, dist, scale, sub, unit, type Pt } from '../../core/geom.ts'
import { BED_LEVEL, WATER_LEVEL, type Ground } from '../../core/ground.ts'
import { shade, type MeshBuffer, type MeshSink, type V3 } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import { Frame } from './frame.ts'
import { TIMBER, TIMBER_DARK, stoneColours } from './palette.ts'

export function buildBridges(city: City, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  for (const b of city.bridges) {
    if (!b.path.every(p => ground.contains(...p))) continue
    if (b.kind === 'draw') continue
    if (b.kind === 'road') stoneBridge(b, ground, o, sink); else footBridge(b, ground, sink)
  }
}

/** A path measured by distance, with sideways offsets that stay parallel round bends. */
class Track {
  readonly length: number
  private readonly pts: readonly Pt[]
  private readonly at: number[] = [0]
  constructor(pts: readonly Pt[]) {
    this.pts = pts
    for (let i = 1; i < pts.length; i++) this.at.push(this.at[i - 1]! + dist(pts[i - 1]!, pts[i]!))
    this.length = this.at.at(-1)!
  }
  dir(s: number): Pt { const i = this.leg(s); return unit(sub(this.pts[i + 1]!, this.pts[i]!)) }
  private leg(s: number): number { let i = 0; while (i < this.pts.length - 2 && s > this.at[i + 1]!) i++; return i }
  /** Offset to the left of the direction of travel. */
  point(s: number, left = 0): Pt {
    const i = this.leg(s), a = this.pts[i]!, d = this.dir(s), n: Pt = [-d[1], d[0]], p = add(a, scale(d, s - this.at[i]!))
    if (!left) return p
    let k = 1, m = n
    for (const j of [i, i + 1]) if (j > 0 && j < this.pts.length - 1 && Math.abs(s - this.at[j]!) < 1e-6) {
      const e = unit(sub(this.pts[j + 1]!, this.pts[j]!)), f = unit(sub(this.pts[j]!, this.pts[j - 1]!))
      m = unit([-(e[1] + f[1]), e[0] + f[0]])
      k = 1 / Math.max(0.5, m[0] * n[0] + m[1] * n[1])
    }
    return add(p, scale(m, left * k))
  }
  corners(): number[] { return this.at }
}

/** Moves both ends inland until they stand on proper ground. */
function onLand(path: readonly Pt[], ground: Ground): Pt[] {
  const reach = (end: Pt, before: Pt): Pt => {
    const d = unit(sub(end, before))
    for (let t = 0; t <= 14; t += 0.5) { const p = add(end, scale(d, t)); if (ground.height(...p) > -0.12) return p }
    return end
  }
  const out = path.slice()
  out[0] = reach(path[0]!, path[1]!)
  out[out.length - 1] = reach(path.at(-1)!, path.at(-2)!)
  return out
}

/** A bridge this high above the ground is a viaduct. */
const TALL = 5.5

function stoneBridge(b: Bridge, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  const t = new Track(onLand(b.path, ground)), L = t.length, mid = t.point(L / 2), c = stoneColours(o)
  const stone = sink.get('masonry', 'base', mid), trim = sink.get('masonry', 'detail', mid), paving = sink.get('paving', 'base', mid)
  const half = b.width / 2, edge = half + 0.55, bed = BED_LEVEL - 0.6, TAIL = 2.5, PIER = 2.4
  const z0 = ground.height(...t.point(0)) + 0.05, z1 = ground.height(...t.point(L)) + 0.05
  // Over a ravine it stands on tall pillars, and its deck is nearly level.
  const below = (s: number) => Math.max(WATER_LEVEL, ground.height(...t.point(s))), straight = (s: number) => z0 + ((z1 - z0) * s) / L, spans = Array.from({ length: Math.ceil(L) + 1 }, (_, i) => Math.min(L, i)), drop = Math.max(...spans.map(s => straight(s) - below(s))), tall = drop > TALL, rise = tall ? Math.min(0.9, L * 0.012) : Math.min(2.8, L * 0.052)
  const deck = (s: number) => {
    if (s < 0) return z0 + s * 0.14
    if (s > L) return z1 - (s - L) * 0.14
    const u = s / L
    return z0 + (z1 - z0) * u + rise * 4 * u * (1 - u)
  }

  let wetA = L / 2, wetB = L / 2
  for (let s = 0; s <= L; s += 0.5) if (tall ? straight(s) - below(s) > 2.6 : ground.height(...t.point(s)) < WATER_LEVEL) { wetA = Math.min(wetA, s); wetB = Math.max(wetB, s) }
  const count = Math.max(1, Math.round((wetB - wetA) / (tall ? Math.max(9, Math.min(15, 5 + drop * 0.6)) : 13))), open = (wetB - wetA - (count - 1) * PIER) / count
  const arches = Array.from({ length: open > 2 ? count : 0 }, (_, i) => ({ a: wetA + i * (open + PIER), b: wetA + i * (open + PIER) + open }))
  const spring = tall ? Math.min(...arches.flatMap(k => [straight(k.a), straight(k.b)])) - 1.1 - open / 2 : WATER_LEVEL - 0.3
  /** Where the masonry begins below the ground or the water. */
  const foot = (s: number) => (tall ? Math.min(...[-edge, edge].map(l => ground.height(...t.point(s, l)))) - 0.9 : bed)
  const soffit = (s: number, k: { a: number; b: number }) => {
    const u = ((s - k.a) / (k.b - k.a)) * 2 - 1, crown = deck((k.a + k.b) / 2) - 0.8
    return Math.min(deck(s) - 0.5, spring + Math.max(0.4, crown - spring) * Math.sqrt(Math.max(0, 1 - u * u)))
  }

  const stops = new Set<number>([-TAIL, L + TAIL, ...t.corners()])
  for (let s = 0; s < L; s += 1.6) stops.add(s)
  for (const k of arches) for (let i = 0; i <= 10; i++) stops.add((k.a + k.b) / 2 - ((k.b - k.a) / 2) * Math.cos((Math.PI * i) / 10))
  const line = [...stops].sort((p, q) => p - q).filter((s, i, all) => i === 0 || s - all[i - 1]! > 0.02 || t.corners().includes(s))
  const v = (s: number, left: number, z: number): V3 => [...t.point(s, left), z]
  const strip = (buf: MeshBuffer, s: number, e: number, la: number, lb: number, za: (s: number) => number, zb: (s: number) => number, colour: typeof c.stone) =>
    buf.quad(v(s, la, za(s)), v(e, la, za(e)), v(e, lb, zb(e)), v(s, lb, zb(s)), colour)
  const rail = (s: number) => deck(s) + 1
  for (let i = 0; i + 1 < line.length; i++) {
    const s = line[i]!, e = line[i + 1]!, m = (s + e) / 2, k = arches.find(a => m > a.a && m < a.b)
    const low = k ? (x: number) => Math.max(foot(x), soffit(x, k)) : foot
    strip(paving, s, e, -half, half, deck, deck, shade(c.stone, 1.02))
    // Right side seen from the right, left side mirrored.
    strip(stone, s, e, -edge, -edge, low, rail, c.stone); strip(stone, e, s, edge, edge, low, rail, c.stone)
    strip(stone, s, e, -edge, -half, rail, rail, c.trim); strip(stone, s, e, half, edge, rail, rail, c.trim)
    strip(stone, s, e, -half, -half, rail, deck, c.stone); strip(stone, e, s, half, half, rail, deck, c.stone)
    if (k) {
      strip(stone, s, e, edge, -edge, low, low, shade(c.stone, 0.8))
      const band = (x: number) => low(x) + 0.5
      strip(trim, s, e, -edge - 0.08, -edge - 0.08, low, band, c.trim); strip(trim, e, s, edge + 0.08, edge + 0.08, low, band, c.trim)
    }
    const cord = (x: number) => deck(x) - 0.1, over = (x: number) => deck(x) + 0.12
    strip(trim, s, e, -edge - 0.14, -edge - 0.14, cord, over, c.trim); strip(trim, e, s, edge + 0.14, edge + 0.14, cord, over, c.trim)
    strip(trim, s, e, -edge - 0.14, -edge, over, over, c.trim); strip(trim, s, e, edge, edge + 0.14, over, over, c.trim)
  }
  for (const { a, b: e } of arches) {
    const [p, q] = [foot(a), foot(e)]
    if (p < spring) stone.quad(v(a, edge, p), v(a, edge, spring), v(a, -edge, spring), v(a, -edge, p), c.base)
    if (q < spring) stone.quad(v(e, edge, q), v(e, -edge, q), v(e, -edge, spring), v(e, edge, spring), c.base)
  }
  arches.slice(1).forEach((k, i) => {
    const m = (arches[i]!.b + k.a) / 2
    // On dry ground nothing has to part the water.
    if (ground.height(...t.point(m)) > WATER_LEVEL) return
    const z = Math.max(0.1, Math.min(deck(m) - 1.4, 0.9)), [p, q] = [t.point(m, 1), t.point(m, -1)], across = unit(sub(q, p))
    sink.piers.push({ from: t.point(m, edge + 2), to: t.point(m, -edge - 2), half: PIER / 2 })
    for (const side of [-1, 1]) {
      const f = new Frame(t.point(m), scale(across, -side)), ring = [f.pt(edge - 0.3, -PIER / 2), f.pt(edge + 2, 0), f.pt(edge - 0.3, PIER / 2)]
      stone.prism(ring, bed, z, c.base, {})
      const tip = f.p(edge - 0.3, 0, z + 1.1), [u, v, w] = ring.map(([x, y]): V3 => [x, y, z]) as [V3, V3, V3]
      stone.polygon([u, v, tip], c.trim); stone.polygon([v, w, tip], c.trim)
    }
  })
  for (const s of [-TAIL + 0.4, L + TAIL - 0.4]) for (const side of [-1, 1]) {
    const p = t.point(s, side * (half + 0.28)), z = ground.height(...p)
    stone.box(p, t.dir(s), 1, 1, z - 1, Math.max(z, deck(s)) + 1.45, c.stone)
    trim.box(p, t.dir(s), 1.25, 1.25, Math.max(z, deck(s)) + 1.4, Math.max(z, deck(s)) + 1.62, c.trim, { top: true, bottom: true })
  }
}

function footBridge(b: Bridge, ground: Ground, sink: MeshSink): void {
  const ends = onLand(b.path, ground), t = new Track(ends), L = t.length, mid = t.point(L / 2), half = Math.min(1.6, b.width / 2)
  const boards = sink.get('planks', 'base', mid), wood = sink.get('timber', 'base', mid), small = sink.get('timber', 'detail', mid)
  const z0 = ground.height(...t.point(0)) + 0.12, z1 = ground.height(...t.point(L)) + 0.12, rise = Math.min(1.7, L * 0.045)
  const deck = (s: number) => z0 + ((z1 - z0) * s) / L + rise * Math.sin((Math.PI * s) / L) ** 0.8
  const v = (s: number, left: number, z: number): V3 => [...t.point(s, left), z], n = Math.max(4, Math.round(L / 2.4))
  for (let i = 0; i < n; i++) {
    const s = (i * L) / n, e = ((i + 1) * L) / n, a = deck(s), c = deck(e), d = t.dir((s + e) / 2), tone = shade(TIMBER, 1.25)
    boards.quad(v(s, -half, a), v(e, -half, c), v(e, half, c), v(s, half, a), tone, [d[0], d[1], 0])
    boards.quad(v(s, half, a - 0.14), v(e, half, c - 0.14), v(e, -half, c - 0.14), v(s, -half, a - 0.14), TIMBER_DARK)
    for (const side of [-1, 1]) {
      wood.beam(v(s, side * half, a - 0.16), v(e, side * half, c - 0.16), 0.22, 0.36, TIMBER)
      wood.beam(v(s, side * half, a + 1), v(e, side * half, c + 1), 0.13, 0.13, TIMBER)
      small.beam(v(s, side * half, a + 0.52), v(e, side * half, c + 0.52), 0.08, 0.1, TIMBER)
    }
  }
  for (let i = 0; i <= n; i++) for (const side of [-1, 1]) {
    const s = (i * L) / n
    wood.box(t.point(s, side * half), t.dir(s), 0.17, 0.17, deck(s) - 0.3, deck(s) + 1.08, TIMBER)
  }
  const bents = Math.max(2, Math.round(L / 6.5))
  for (let i = 1; i < bents; i++) {
    const s = (i * L) / bents, top = deck(s) - 0.15
    if (ground.height(...t.point(s)) < WATER_LEVEL) sink.piers.push({ from: t.point(s, half), to: t.point(s, -half), half: 0.2 })
    for (const side of [-1, 1]) wood.box(t.point(s, side * (half - 0.1)), t.dir(s), 0.34, 0.34, Math.min(BED_LEVEL, ground.height(...t.point(s))) - 0.5, top, TIMBER_DARK)
    wood.beam(v(s, -half - 0.3, top - 0.22), v(s, half + 0.3, top - 0.22), 0.28, 0.3, TIMBER_DARK)
    if (top - WATER_LEVEL > 1) small.beam(v(s, -half + 0.1, WATER_LEVEL + 0.1), v(s, half - 0.1, top - 0.3), 0.12, 0.14, TIMBER_DARK)
  }
}

export const bridgeEnds = (b: Bridge, ground: Ground): readonly [Pt, Pt] => { const p = onLand(b.path, ground); return [p[0]!, p.at(-1)!] }
