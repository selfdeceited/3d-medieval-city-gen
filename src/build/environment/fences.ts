import type { City } from '../../core/city.ts'
import { add, dist, lerp, outward, scale, sub, unit, type Pt } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'
import { mix, rgb, shade, type MaterialId, type MeshSink, type Rgb, type V3 } from '../../core/mesh.ts'
import type { FenceKind, StyleOptions } from '../../core/options.ts'
import { Rng } from '../../core/random.ts'
import { eased, fenceLook, fencesOf } from '../../core/walling.ts'
import { IRON } from './palette.ts'

const STEP = 5.5
/** Metres between the ground heights that a light fence follows. */
const BAY = 2.4
const STUFF: Record<FenceKind, MaterialId> = { planks: 'planks', stone: 'masonry', pickets: 'planks', wattle: 'planks', rails: 'timber', hedge: 'soil', iron: 'metal' }
const WICKER: Rgb = [138, 108, 74], LEAF: Rgb = [84, 112, 54], LIME: Rgb = [226, 220, 206]

/** Fences between the yards and low walls on old streets and around churches. Maps of watabou's generator have only those that the user put up. */
export function buildFences(city: City, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  const stone = shade(rgb(o.buildings.stoneColour), 0.96), wood = mix(rgb(o.buildings.timberColour), [142, 116, 86], 0.62)
  for (const f of fencesOf(city)) {
    const look = fenceLook(f, o)
    if (!look) continue
    const { kind, height, round } = look, pts = eased(f.pts, round)
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]!, b = pts[i]!, l = dist(a, b)
      // Pieces of a bend are short, but they are pieces of a fence.
      if (l < (round ? 0.05 : 0.6) || !ground.contains(...a) || !ground.contains(...b)) continue
      const r = new Rng(61, a[0] * 10, a[1] * 10), m = sink.get(STUFF[kind], 'base', lerp(a, b, 0.5)), lay: Piece = { a, b, l, r, m, ground, height, last: i === pts.length - 1 }
      if (kind === 'planks' || kind === 'stone') { solid(lay, kind === 'stone' ? 0.2 : 0.045, (kind === 'stone' ? r.range(1, 1.35) : r.range(1.15, 1.6)) * height, shade(kind === 'stone' ? stone : wood, r.range(0.85, 1.12)), round > 0); continue }
      if (kind === 'hedge') hedge(lay); else if (kind === 'wattle') wattle(lay); else if (kind === 'pickets') pickets(lay, mix(wood, LIME, 0.62)); else if (kind === 'rails') rails(lay, wood); else iron(lay)
    }
  }
}

interface Piece { a: Pt; b: Pt; l: number; r: Rng; m: ReturnType<MeshSink['get']>; ground: Ground; height: number; last: boolean }
const up = (p: Pt, z: number): V3 => [...p, z]

/** One smooth face on both sides: planks close together, or stones with a flat top. */
function solid({ a, b, l, m, ground }: Piece, half: number, tall: number, colour: Rgb, even: boolean): void {
  const n = Math.max(1, Math.ceil(l / STEP)), out = outward(a, b), at = (t: number, side: number): Pt => add(lerp(a, b, t), scale(out, half * side)), z = Array.from({ length: n + 1 }, (_, k) => ground.height(...lerp(a, b, k / n)))
  // In a bend all pieces are of one height.
  if (even) tall = Math.round(tall * 2) / 2
  for (let k = 0; k < n; k++) {
    const t = k / n, u = (k + 1) / n, [p, q, v, w] = [at(t, 1), at(u, 1), at(u, -1), at(t, -1)], z0 = z[k]!, z1 = z[k + 1]!
    m.quad(up(p, z0 - 0.5), up(q, z1 - 0.5), up(q, z1 + tall), up(p, z0 + tall), colour)
    m.quad(up(v, z1 - 0.5), up(w, z0 - 0.5), up(w, z0 + tall), up(v, z1 + tall), colour)
    m.quad(up(p, z0 + tall), up(q, z1 + tall), up(v, z1 + tall), up(w, z0 + tall), shade(colour, 1.12))
    if (!k) m.quad(up(w, z0 - 0.5), up(p, z0 - 0.5), up(p, z0 + tall), up(w, z0 + tall), colour)
    if (k === n - 1) m.quad(up(q, z1 - 0.5), up(v, z1 - 0.5), up(v, z1 + tall), up(q, z1 + tall), colour)
  }
}

/** Bays between posts, each with the ground at both its ends. */
function bays({ a, b, l, ground }: Piece, by: number, draw: (p: Pt, q: Pt, z0: number, z1: number, long: number) => void): void {
  const n = Math.max(1, Math.round(l / by))
  for (let k = 0; k < n; k++) { const p = lerp(a, b, k / n), q = lerp(a, b, (k + 1) / n); draw(p, q, ground.height(...p), ground.height(...q), l / n) }
}
const post = ({ m, a, b }: Piece, p: Pt, z: number, h: number, w: number, c: Rgb): void => m.box(p, unit(sub(b, a)), w, w, z - 0.4, z + h, c)

function pickets(f: Piece, c: Rgb): void {
  const { m, a, b, r, ground } = f, h = 1.15 * f.height, out = outward(a, b), side = (p: Pt, by: number): Pt => add(p, scale(out, by))
  bays(f, BAY, (p, q, z0, z1, long) => {
    post(f, p, z0, h + 0.05, 0.13, shade(c, 0.86))
    for (const t of [0.28, 0.76]) m.beam([...p, z0 + h * t], [...q, z1 + h * t], 0.05, 0.08, shade(c, 0.82))
    const n = Math.max(1, Math.round(long / 0.3))
    for (let i = 0; i < n; i++) {
      const s = (i + 0.5) / n, w = 0.085 / long, u = lerp(p, q, s - w), v = lerp(p, q, s + w), mid = lerp(p, q, s), z = z0 + (z1 - z0) * s + 0.06, top = z + h * r.range(0.95, 1.02), tone = shade(c, r.range(0.93, 1.05))
      for (const o of [0.055, -0.055]) { const [x, y] = o > 0 ? [u, v] : [v, u]; m.polygon([up(side(x, o), z), up(side(y, o), z), up(side(y, o), top - 0.12), up(side(mid, o), top), up(side(x, o), top - 0.12)], tone) }
    }
  })
  if (f.last) post(f, b, ground.height(...b), h + 0.05, 0.13, shade(c, 0.86))
}

/** Rods woven around stakes. */
function wattle(f: Piece): void {
  const { m, a, b, r, ground } = f, h = 1.2 * f.height, out = outward(a, b), rows = 5
  bays(f, 0.85, (p, q, z0, z1) => {
    post(f, p, z0, h * r.range(1.06, 1.2), 0.09, shade(WICKER, 0.7))
    for (let k = 0; k < rows; k++) {
      // Each row bulges to the other side of the stake.
      const lo = (h * k) / rows, hi = (h * (k + 1)) / rows, by = (k % 2 ? 1 : -1) * 0.05, mid = lerp(p, q, 0.5), tone = shade(WICKER, (k % 2 ? 0.9 : 1.06) * r.range(0.93, 1.05)), zm = (z0 + z1) / 2, low = k ? 0 : -0.35
      const at = (w: Pt, o: number): Pt => add(w, scale(out, o))
      for (const s of [1, -1]) for (const [u, v, zu, zv, ou, ov] of [[p, mid, z0, zm, -by, by], [mid, q, zm, z1, by, -by]] as const) {
        const face = [up(at(u, ou + s * 0.03), zu + lo + low), up(at(v, ov + s * 0.03), zv + lo + low), up(at(v, ov + s * 0.03), zv + hi), up(at(u, ou + s * 0.03), zu + hi)]
        m.polygon(s > 0 ? face : face.reverse(), tone)
      }
    }
  })
  if (f.last) post(f, b, ground.height(...b), h * 1.1, 0.09, shade(WICKER, 0.7))
}

function rails(f: Piece, c: Rgb): void {
  const { m, r, b, ground } = f, h = 1.2 * f.height, n = f.height > 1.4 ? 4 : 3
  bays(f, 2.9, (p, q, z0, z1) => {
    post(f, p, z0, h, 0.17, shade(c, r.range(0.85, 1)))
    for (let k = 0; k < n; k++) { const t = (0.32 + (0.6 * k) / (n - 1)) * h; m.beam([...p, z0 + t + r.range(-0.04, 0.04)], [...q, z1 + t + r.range(-0.04, 0.04)], 0.09, 0.13, shade(c, r.range(0.92, 1.12))) }
  })
  if (f.last) post(f, b, ground.height(...b), h, 0.17, c)
}

/** A trimmed hedge, never quite straight. */
function hedge(f: Piece): void {
  const { a, b, r, m, l, ground } = f, h = 1.45 * f.height, out = outward(a, b), n = Math.max(1, Math.round(l / 1.1)), wide = 0.42 + 0.12 * f.height, shape = [[1, -0.3], [1.08, 0.45], [0.92, 0.86], [0.42, 1], [-0.42, 1], [-0.92, 0.86], [-1.08, 0.45], [-1, -0.3]] as const
  const rows = Array.from({ length: n + 1 }, (_, k) => { const p = lerp(a, b, k / n), z = ground.height(...p), end = k === 0 || k === n; return shape.map(([x, y], i): V3 => { const q = add(p, scale(out, x * wide * (end ? 0.94 : r.range(0.86, 1.14)))); return [q[0], q[1], z + h * y * (i > 0 && i < 7 && !end ? r.range(0.93, 1.07) : 1)] }) })
  for (let k = 0; k < n; k++) for (let i = 0; i + 1 < shape.length; i++) { const [p, q] = [rows[k]!, rows[k + 1]!], c = shade(LEAF, r.range(0.84, 1.14) * (i === 0 || i === 6 ? 0.8 : 1)); m.polygon([p[i]!, q[i]!, q[i + 1]!], c); m.polygon([p[i]!, q[i + 1]!, p[i + 1]!], shade(c, 1.05)) }
  m.polygon([...rows[0]!].reverse(), shade(LEAF, 0.85)); m.polygon(rows[n]!, shade(LEAF, 0.85))
}

function iron(f: Piece): void {
  const { m, a, b, ground } = f, h = 1.7 * f.height, d = unit(sub(b, a)), out = outward(a, b)
  bays(f, BAY, (p, q, z0, z1, long) => {
    post(f, p, z0, h + 0.18, 0.1, IRON)
    for (const t of [0.12, 0.86]) m.beam([...p, z0 + h * t], [...q, z1 + h * t], 0.05, 0.05, IRON)
    const n = Math.max(1, Math.round(long / 0.24))
    for (let i = 0; i < n; i++) {
      const s = (i + 0.5) / n, c = lerp(p, q, s), z = z0 + (z1 - z0) * s, u = add(c, scale(d, 0.022)), v = add(c, scale(d, -0.022)), o = scale(out, 0.012)
      for (const k of [1, -1]) { const [x, y] = (k > 0 ? [v, u] : [u, v]).map(w => add(w, scale(o, k))) as [Pt, Pt]; m.polygon([up(x, z + 0.06), up(y, z + 0.06), up(y, z + h * 0.94), up(add(c, scale(o, k)), z + h * 1.04), up(x, z + h * 0.94)], IRON) }
    }
  })
  if (f.last) post(f, b, ground.height(...b), h + 0.18, 0.1, IRON)
}
