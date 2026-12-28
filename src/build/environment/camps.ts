import { armsOf, INKS, type Arms, type Tincture } from '../../core/arms.ts'
import type { City } from '../../core/city.ts'
import { add, dist, lerp, outward, scale, type Pt } from '../../core/geom.ts'
import { campIn, listsBox, roundOf, tourneyIn, type Camp, type Tent, type Tourney } from '../../core/grounds.ts'
import { WATER_LEVEL, type Ground } from '../../core/ground.ts'
import { circle, mix, rgb, shade, type MeshSink, type Rgb, type V3 } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import { Rng } from '../../core/random.ts'
import { waving } from './flag.ts'
import { Frame, frustum } from './frame.ts'
import { CANVAS, TIMBER, TIMBER_DARK } from './palette.ts'

type Pair = readonly [Rgb, Rgb]
const LINEN: readonly Rgb[] = [CANVAS, shade(CANVAS, 0.93), mix(CANVAS, [196, 176, 140], 0.45), mix(CANVAS, [170, 176, 168], 0.4)], LOG = shade(TIMBER, 1.12), DARK: Rgb = [58, 46, 40]
/** Colours of the knights who came. */
const HOUSES: readonly Pair[] = ([['red', 'silver'], ['blue', 'gold'], ['green', 'silver'], ['purple', 'gold'], ['black', 'gold'], ['red', 'gold'], ['blue', 'silver'], ['green', 'gold'], ['black', 'silver']] as const).map(([a, b]) => [mix(INKS[a], CANVAS, 0.14), mix(INKS[b], CANVAS, 0.3)] as const)
/** Stripes in the colours of the town: a dark one beside a light one, or nobody could tell them from afar. */
function liveryOf({ field, second, ink }: Arms): Pair {
  const light = (t: Tincture) => t === 'gold' || t === 'silver', other = light(field) !== light(second) ? second : light(field) !== light(ink) ? ink : light(field) ? 'red' : 'silver'
  return [mix(INKS[field], CANVAS, 0.12), mix(INKS[other], CANVAS, 0.2)]
}
/** Tents stand on no steeper ground: metres of difference under one. */
const LEAN = 1.6

/** Army camps and tournament grounds. */
export function buildCamps(city: City, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  if (!city.given?.greens) return
  const arms = armsOf(city), stain = shade(mix(rgb(o.buildings.timberColour), LOG, 0.7), 1)
  city.greens.forEach((_, i) => {
    const c = campIn(city, i), t = tourneyIn(city, i)
    if (c) drawCamp(c, ground, sink, arms, stain)
    if (t) drawTourney(t, ground, sink, arms)
  })
}

/** Lowest and highest ground under a tent, or nothing where it cannot stand. */
function footing(ground: Ground, at: Pt, r: number, most = LEAN): { min: number; max: number } | null {
  const edge = circle(at, r, 8)
  if (!edge.every(p => ground.contains(...p))) return null
  const all = ground.range(edge)
  return all.max - all.min > most || all.min < WATER_LEVEL + 0.15 ? null : all
}
const pole = (sink: MeshSink, at: Pt, z0: number, z1: number, r = 0.07) => frustum(sink.get('timber', 'base', at), at, r, z0, r * 0.7, z1, 5, TIMBER)

/** Round tent of coloured stripes. Returns the height of its top. */
function pavilion(sink: MeshSink, at: Pt, r: number, turn: number, z: { min: number; max: number }, [one, two]: Pair, high = 1): number {
  const sides = r > 3.8 ? 16 : 12, phase = turn - Math.PI / sides, b = sink.get('plaster', 'base', at), wall = z.max + (1.55 + r * 0.13) * high, top = wall + r * 0.98 * high
  const rings = [[r, z.min - 0.2], [r * 0.99, wall], [r * 1.09, wall - 0.05], [r * 0.5, wall + (top - wall) * 0.4], [0.05, top]] as const, at3 = (k: number, i: number): V3 => { const [q, h] = rings[k]!, t = phase + (i / sides) * Math.PI * 2; return [at[0] + Math.cos(t) * q, at[1] + Math.sin(t) * q, h] }
  for (let i = 0; i < sides; i++) {
    const c = i % 2 ? one : two
    for (const k of [0, 2, 3]) b.quad(at3(k, i), at3(k, i + 1), at3(k + 1, i + 1), at3(k + 1, i), k ? c : shade(c, 0.95))
    // A short border hangs from the edge of the roof, seen from both sides.
    const p = at3(2, i), q = at3(2, i + 1), low: V3 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, wall - 0.05 - 0.16 * r ** 0.6]
    b.polygon([low, q, p], i % 2 ? two : one); b.polygon([low, p, q], shade(i % 2 ? two : one, 0.8))
  }
  const f = new Frame(at, [Math.cos(turn), Math.sin(turn)]), x = r * Math.cos(Math.PI / sides) + 0.04, w = Math.min(0.62, r * 0.24)
  f.poly(sink.get('plaster', 'detail', at), [[x, -w, z.max - 0.1], [x, w, z.max - 0.1], [x - 0.01, 0.1, wall - 0.25], [x - 0.01, -0.1, wall - 0.25]], DARK)
  return top
}
function pennant(sink: MeshSink, at: Pt, z: number, high: number, c: Rgb | Arms, turn: number, long = 1.5): void {
  pole(sink, at, z - 0.4, z + high, 0.05)
  waving(sink.get('plaster', 'base', at), at, turn, long, 'field' in c ? [[0, -long * 0.62, 0], [1, -long * 0.56, -0.08]] : [[0, -long * 0.36, 0], [1, -long * 0.2, -long * 0.16]], z + high - 0.05, c)
}
/** Two sheets over a pole. */
function ridge(sink: MeshSink, at: Pt, turn: number, z: { min: number; max: number }, c: Rgb): void {
  const f = new Frame(at, [Math.cos(turn), Math.sin(turn)]), b = sink.get('plaster', 'base', at), l = 1.9, w = 1.55, h = z.max + 2.05, foot = z.min - 0.15, k = 1 + (z.max - foot) / 2.05
  f.poly(b, [[-l, -w * k, foot], [l, -w * k, foot], [l, 0, h], [-l, 0, h]], c); f.poly(b, [[l, w * k, foot], [-l, w * k, foot], [-l, 0, h], [l, 0, h]], shade(c, 0.97))
  f.poly(b, [[l, -w * k, foot], [l, w * k, foot], [l, 0, h]], shade(c, 1.03)); f.poly(b, [[-l, w * k, foot], [-l, -w * k, foot], [-l, 0, h]], shade(c, 0.93))
  f.poly(sink.get('plaster', 'detail', at), [[l + 0.03, -0.5, z.max - 0.1], [l + 0.03, 0.5, z.max - 0.1], [l + 0.03, 0, h - 0.35]], DARK)
  f.beam(sink.get('timber', 'detail', at), [-l - 0.25, 0, h], [l + 0.25, 0, h], 0.08, 0.08, TIMBER)
}
function pitch(sink: MeshSink, ground: Ground, t: Tent, pair: Pair, flag: boolean): void {
  const z = footing(ground, t.at, t.kind === 'bell' ? t.r : 2.2)
  if (!z) return
  if (t.kind === 'ridge') { ridge(sink, t.at, t.turn, z, LINEN[t.tone % LINEN.length]!); return }
  const top = pavilion(sink, t.at, t.r, t.turn, z, pair)
  if (flag) pennant(sink, t.at, top, 1.7, pair[0], t.turn + (t.tone % 7) * 0.3)
}

/** Points of a line a few metres apart, with its corners. */
const walked = (l: readonly Pt[], step: number): Pt[] => l.flatMap((p, i) => { const q = l[i + 1]; if (!q) return [p]; const n = Math.max(1, Math.round(dist(p, q) / step)); return Array.from({ length: n }, (_, k) => lerp(p, q, k / n)) })

function drawCamp(c: Camp, ground: Ground, sink: MeshSink, arms: Arms, wood: Rgb): void {
  const own = liveryOf(arms), plain: Pair = [LINEN[0]!, shade(LINEN[2]!, 0.97)]
  for (const t of c.tents) pitch(sink, ground, t, t.r > 2.2 ? own : plain, t.r > 2.2)
  if (c.wall) palisade(c.wall, ground, sink, wood)
  if (c.wall) gate(c, ground, sink, wood, arms)
  for (const t of c.towers) watchtower(t.at, t.turn, ground, sink, wood)
  if (!c.chief) return
  const { at, r, turn } = c.chief, z = footing(ground, at, r, 2.6), f = new Frame(at, [Math.cos(turn), Math.sin(turn)])
  if (!z) return
  // The great tent has a lower one on each side and an awning before its door.
  for (const s of [-1, 1]) { const p = f.pt(-r * 0.25, s * r * 1.12), q = footing(ground, p, r * 0.6, 2.6); if (q) pavilion(sink, p, r * 0.6, turn + s * 0.5, q, [own[1], own[0]]) }
  const top = pavilion(sink, at, r, turn, z, own, 1.12), x0 = r * 0.96, x1 = r + 3, high = z.max + 2.5, cloth = sink.get('plaster', 'base', at)
  for (const s of [-1, 1]) pole(sink, f.pt(x1, s * 1.7), z.min - 0.4, high + 0.1)
  for (let i = 0; i < 4; i++) { const y0 = -1.9 + i * 0.95, p: V3[] = [[x0, y0, high + 0.35], [x1 + 0.2, y0, high - 0.1], [x1 + 0.2, y0 + 0.95, high - 0.1], [x0, y0 + 0.95, high + 0.35]], q = i % 2 ? own[0] : own[1]; f.poly(cloth, p, q); f.poly(cloth, [...p].reverse(), shade(q, 0.75)) }
  pennant(sink, at, top, 2.6, arms, turn, 2.4)
  for (const s of [-1, 1]) { const p = f.pt(x1 + 1.6, s * 3.2), g = ground.height(...p); pole(sink, p, g - 0.4, g + 6.4, 0.09); waving(cloth, p, turn + s * 0.35, 2.1, [[0, -3.1, 0], [1, -2.9, -0.05]], g + 6.2, arms) }
}

/** Sharpened logs on a low bank of earth. */
function palisade(line: readonly Pt[], ground: Ground, sink: MeshSink, wood: Rgb): void {
  const pts = walked(line, 2.3).filter((p, i, all) => !i || dist(p, all[i - 1]!) > 0.05), STAKES = 6
  // Corners share one direction, so that the bank has no gaps.
  const outs = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(pts.length - 1, i + 1)]!; return outward(dist(a, b) > 0.01 ? a : p, b) })
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i]!, b = pts[i + 1]!, l = dist(a, b)
    if (!ground.contains(...a) || !ground.contains(...b) || l < 0.05) continue
    const za = ground.height(...a), zb = ground.height(...b), r = new Rng(303, a[0] * 10, a[1] * 10), n = Math.max(1, Math.round((STAKES * l) / 2.3)), m = sink.get('logs', 'base', a), out = outward(a, b), c = shade(wood, r.range(0.9, 1.08))
    const at = (t: number, off: number, h: number): V3 => { const p = add(lerp(a, b, t), scale(out, off)); return [p[0], p[1], za + (zb - za) * t + h] }
    const edge: [number, number][] = [[1, 2.55]]
    for (let k = n - 1; k >= 0; k--) edge.push([(k + 0.5) / n, 3.05 + r.range(-0.12, 0.2)], [k / n, 2.55])
    m.polygon([at(0, 0.15, -0.6), at(1, 0.15, -0.6), ...edge.map(([t, h]) => at(t, 0.15, h))], c)
    m.polygon([at(1, -0.15, -0.6), at(0, -0.15, -0.6), ...edge.map(([t, h]) => at(t, -0.15, h)).reverse()], shade(c, 0.92))
    edge.slice(1).forEach(([t, h], k) => { const [u, g] = edge[k]!; m.quad(at(u, 0.15, g), at(u, -0.15, g), at(t, -0.15, h), at(t, 0.15, h), shade(c, 1.16)) })
    if (!i) m.quad(at(0, -0.15, -0.6), at(0, 0.15, -0.6), at(0, 0.15, 2.55), at(0, -0.15, 2.55), c)
    if (i === pts.length - 2) m.quad(at(1, 0.15, -0.6), at(1, -0.15, -0.6), at(1, -0.15, 2.55), at(1, 0.15, 2.55), c)
    const bank = (p: Pt, o: Pt, off: number, h: number): V3 => { const q = add(p, scale(o, off)); return [q[0], q[1], (ground.contains(...q) ? ground.height(...q) : za) + h] }, [oa, ob] = [outs[i]!, outs[i + 1]!], soil = sink.get('soil', 'base', a)
    soil.quad(bank(a, oa, 2.5, -0.12), bank(b, ob, 2.5, -0.12), bank(b, ob, 0.1, 0.62), bank(a, oa, 0.1, 0.62), [128, 108, 76]); soil.quad(bank(b, ob, -1.3, -0.12), bank(a, oa, -1.3, -0.12), bank(a, oa, -0.1, 0.5), bank(b, ob, -0.1, 0.5), [120, 102, 74])
  }
}

function gate({ gate: { at, out, half } }: Camp, ground: Ground, sink: MeshSink, wood: Rgb, arms: Arms): void {
  if (!ground.contains(...at)) return
  const f = new Frame(at, out), m = sink.get('timber', 'base', at), planks = sink.get('planks', 'base', at), z = ground.height(...at)
  for (const s of [-1, 1]) {
    const g = ground.height(...f.pt(0, s * half))
    f.box(m, -0.24, 0.24, s * half - 0.24, s * half + 0.24, g - 0.7, z + 5, shade(wood, 0.85))
    // The leaves stand open, inwards.
    f.box(planks, -half * 0.92, -0.2, s * (half - 0.32) - 0.07, s * (half - 0.32) + 0.07, z + 0.12, z + 2.9, wood, true)
    pennant(sink, f.pt(0, s * half), z + 5, 2.4, arms, Math.atan2(out[1], out[0]) + s * 0.7, 1.8)
  }
  f.beam(m, [0, -half - 0.6, z + 4.4], [0, half + 0.6, z + 4.4], 0.34, 0.36, shade(wood, 0.85)); f.beam(m, [0, -half - 0.4, z + 3.6], [0, half + 0.4, z + 3.6], 0.2, 0.22, shade(wood, 0.8))
  f.box(planks, -0.06, 0.06, -half, half, z + 3.65, z + 4.3, wood, true)
}

/** A platform on four posts with a roof of planks and a ladder. */
function watchtower(at: Pt, turn: number, ground: Ground, sink: MeshSink, wood: Rgb): void {
  const z = footing(ground, at, 1.7, 2.5)
  if (!z) return
  const f = new Frame(at, [Math.cos(turn), Math.sin(turn)]), m = sink.get('timber', 'base', at), planks = sink.get('planks', 'base', at), floor = z.max + 4.3, eave = floor + 2.15, dark = shade(wood, 0.8), low = z.min - 0.5
  for (const x of [-1, 1]) for (const y of [-1, 1]) f.beam(m, [x * 1.5, y * 1.5, low], [x * 1.12, y * 1.12, eave], 0.24, 0.24, dark)
  for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]]] as const) { const p = (q: readonly [number, number], h: number): V3 => { const k = 1.5 - (0.38 * (h - low)) / (eave - low); return [q[0] * k, q[1] * k, h] }; f.beam(m, p(a, z.max + 0.4), p(b, floor - 0.5), 0.13, 0.13, dark); f.beam(m, p(b, z.max + 0.4), p(a, floor - 0.5), 0.13, 0.13, dark) }
  f.box(planks, -1.6, 1.6, -1.6, 1.6, floor - 0.18, floor, wood, true)
  f.box(planks, 1.46, 1.58, -1.58, 1.58, floor, floor + 1.05, wood); for (const s of [-1, 1]) f.box(planks, -1.58, 1.46, s * 1.52 - 0.06, s * 1.52 + 0.06, floor, floor + 1.05, shade(wood, 0.95))
  const tip: V3 = [0, 0, eave + 1.35], k = 1.95, c = [[-k, -k], [k, -k], [k, k], [-k, k]] as const
  c.forEach((p, i) => { const q = c[(i + 1) % 4]!; f.poly(planks, [[p[0], p[1], eave - 0.1], [q[0], q[1], eave - 0.1], tip], shade(wood, i % 2 ? 0.78 : 0.86)) }); f.poly(planks, c.map(([x, y]): V3 => [x, y, eave - 0.1]).reverse(), shade(wood, 0.55))
  for (const s of [-1, 1]) f.beam(m, [-2.4, s * 0.3, z.min - 0.1], [-1.55, s * 0.3, floor + 0.7], 0.09, 0.09, wood)
  for (let i = 1; i < 12; i++) { const t = i / 12.5; f.beam(sink.get('timber', 'detail', at), [-2.4 + 0.85 * t, -0.3, z.min - 0.1 + (floor + 0.8 - z.min) * t], [-2.4 + 0.85 * t, 0.3, z.min - 0.1 + (floor + 0.8 - z.min) * t], 0.06, 0.06, wood) }
}

function drawTourney(t: Tourney, ground: Ground, sink: MeshSink, arms: Arms): void {
  for (const o of t.tents) pitch(sink, ground, o, HOUSES[o.tone % HOUSES.length]!, true)
  if (t.ring) rails(roundOf(t.ring.at, t.ring.r, 22), ground, sink, i => i % 11 === 0, null)
  const L = t.lists, box = L && listsBox(L, 1)
  if (!L || !box!.every(p => ground.contains(...p)) || ground.range(box!).max - ground.range(box!).min > 7) return
  const n: Pt = [-L.dir[1], L.dir[0]], p = (u: number, v: number): Pt => add(L.at, add(scale(L.dir, u), scale(n, v))), own = liveryOf(arms)
  // A rail around the course, open in the middle of both ends, hung with the colours of the town.
  for (const s of [-1, 1]) { const h = L.wide * s, l = L.long; rails([p(-l * s, h * 0.28), p(-l * s, h), p(l * s, h), p(l * s, h * 0.28)].flatMap((q, i, all) => (all[i + 1] ? walked([q, all[i + 1]!], 2.6).slice(0, -1) : [q])), ground, sink, () => false, own) }
  // The barrier between the riders.
  const tilt = walked([p(-L.long + 7, 0), p(L.long - 7, 0)], 2.4)
  tilt.slice(1).forEach((b, i) => {
    const a = tilt[i]!, m = sink.get('planks', 'base', a), o = outward(a, b), za = ground.height(...a), zb = ground.height(...b), c = i % 2 ? own[0] : own[1]
    for (const s of [1, -1]) { const q = [a, b].map(e => add(e, scale(o, 0.07 * s))) as [Pt, Pt], f: V3[] = [[...q[0], za - 0.3], [...q[1], zb - 0.3], [...q[1], zb + 1.35], [...q[0], za + 1.35]]; m.polygon(s > 0 ? f : f.reverse(), c) }
    m.quad([...add(a, scale(o, 0.07)), za + 1.35], [...add(b, scale(o, 0.07)), zb + 1.35], [...add(b, scale(o, -0.07)), zb + 1.35], [...add(a, scale(o, -0.07)), za + 1.35], shade(c, 1.1))
    pole(sink, a, za - 0.4, za + 1.6, 0.1)
  })
  const turn = Math.atan2(L.dir[1], L.dir[0]), marks = [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const
  marks.forEach(([a, b], i) => { const at = p(a * (L.long + 1.2), b * (L.wide + 1.2)), g = ground.height(...at); pole(sink, at, g - 0.5, g + 7, 0.1); waving(sink.get('plaster', 'base', at), at, turn + 0.4 + i * 0.1, 2.6, [[0, -1.6, 0], [1, -1.5, -0.1]], g + 6.9, arms) })
  stand(new Frame(p(0, L.wide + 1.4), L.dir), L.covered[0], L.covered[1], true, ground, sink, own, arms)
  stand(new Frame(p(0, -L.wide - 1.4), scale(L.dir, -1)), L.open[0], L.open[1], false, ground, sink, own, arms)
}

/** Posts with two rails; `cloth` hangs over every third field. */
function rails(pts: readonly Pt[], ground: Ground, sink: MeshSink, open: (i: number) => boolean, cloth: Pair | null): void {
  const round = !cloth
  pts.forEach((a, i) => {
    if (!ground.contains(...a)) return
    const b = pts[i + 1] ?? (round ? pts[0]! : null), z = ground.height(...a), m = sink.get('timber', 'base', a)
    pole(sink, a, z - 0.4, z + 1.2, 0.09)
    if (!b || open(i) || !ground.contains(...b)) return
    const w = ground.height(...b)
    for (const h of [0.55, 1.05]) m.beam([...a, z + h], [...b, w + h], 0.07, 0.11, LOG)
    if (!cloth || i % 3 !== 1) return
    const o = outward(a, b), c = cloth[(i / 3) & 1]!, q = sink.get('plaster', 'base', a)
    for (const s of [1, -1]) { const f: V3[] = ([[a, z + 0.3], [b, w + 0.3], [b, w + 1.14], [a, z + 1.14]] as const).map(([e, h]) => [...add(e, scale(o, 0.08 * s)), h] as V3); q.polygon(s > 0 ? f : f.reverse(), c) }
  })
}

/** Rows of benches that rise away from the course: x along it, y away from it. */
function stand(f: Frame, half: number, deep: number, lords: boolean, ground: Ground, sink: MeshSink, [one, two]: Pair, arms: Arms): void {
  const foot = ground.range([f.pt(-half, 0), f.pt(half, 0), f.pt(half, deep), f.pt(-half, deep), f.pt(0, 0), f.pt(0, deep)]), at = f.pt(0, deep / 2), m = sink.get('planks', 'base', at), t = sink.get('timber', 'base', at), fine = sink.get('planks', 'detail', at), cloth = sink.get('plaster', 'base', at)
  const rows = Math.max(2, Math.round(deep / 0.95)), d = deep / rows, first = foot.max + (lords ? 1.1 : 0.45), floor = (i: number) => first + i * 0.42, low = foot.min - 0.4, c = shade(LOG, 1.1)
  for (let i = 0; i < rows; i++) { f.box(m, -half, half, i * d, deep, i ? floor(i) - 0.43 : low, floor(i), shade(c, i % 2 ? 0.95 : 1.02)); f.box(fine, -half + 0.3, half - 0.3, i * d + d * 0.62, i * d + d * 0.95, floor(i), floor(i) + 0.4, shade(c, 0.85)) }
  // A rail in front with cloth on it.
  const n = Math.max(4, Math.round(half / 1.1)) * 2, w = (2 * half) / n
  if (lords) for (let i = 0; i < n; i++) { const x = -half + i * w, k = i % 2 ? one : two; f.poly(cloth, [[x, -0.05, first - 0.75], [x + w, -0.05, first - 0.75], [x + w, -0.05, first + 0.85], [x, -0.05, first + 0.85]], k); f.poly(cloth, [[x + w, 0.03, first], [x, 0.03, first], [x, 0.03, first + 0.85], [x + w, 0.03, first + 0.85]], shade(k, 0.8)) }
  for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) f.box(m, s > 0 ? half : -half - 0.4 * (3 - i), s > 0 ? half + 0.4 * (3 - i) : -half, 0.1, 1.4, low, first - 0.3 * (3 - i) + 0.1, c); if (!lords) f.beam(t, [s * half, 0, first + 0.9], [s * half, deep, floor(rows - 1) + 0.95], 0.09, 0.1, TIMBER) }
  const back = floor(rows - 1)
  if (!lords) { for (let x = -half; x <= half + 0.01; x += (2 * half) / Math.round(half / 1.5)) f.beam(t, [x, deep, low], [x, deep, back + 1], 0.12, 0.12, TIMBER); f.beam(t, [-half, deep, back + 0.98], [half, deep, back + 0.98], 0.1, 0.12, TIMBER); f.beam(t, [-half, deep, back + 0.55], [half, deep, back + 0.55], 0.08, 0.1, TIMBER); return }
  const eave = back + 2.35, front = eave + 0.75, bays = Math.max(3, Math.round(half / 2.2))
  f.box(m, -half, half, deep - 0.08, deep, back, eave, shade(c, 0.9))
  for (let i = 0; i <= bays; i++) { const x = -half + (2 * half * i) / bays; f.beam(t, [x, 0.12, low], [x, 0.12, front], 0.17, 0.17, TIMBER_DARK) }
  // The roof of striped canvas slopes to the back, a border with points hangs before it.
  const mid = Math.min(4.4, half * 0.3), slope = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, k: Rgb) => { const p: V3[] = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1]]; f.poly(cloth, p, k); f.poly(cloth, [...p].reverse(), shade(k, 0.72)) }
  const fringe = (x: number, l: number, y: number, z: number, k: Rgb) => { const p: V3[] = [[x, y, z], [x, y, z - 0.3], [x + l / 2, y, z - 0.75], [x + l, y, z - 0.3], [x + l, y, z]]; f.poly(cloth, p, k); f.poly(cloth, [...p].reverse(), shade(k, 0.8)) }
  for (let i = 0; i < n; i++) { const x = -half + i * w, k = i % 2 ? one : two; slope(x, x + w, -0.7, deep + 0.4, front + 0.1, eave, k); fringe(x, w, -0.7, front + 0.1, i % 2 ? two : one) }
  // The box of the lords in the middle stands higher, under a pointed canopy.
  const y0 = -1.5, y1 = deep * 0.55, h = front + 1.5, tip: V3 = [0, (y0 + y1) / 2, h + 2.7], bay = first + 0.35, q = [[-mid, y0], [mid, y0], [mid, y1], [-mid, y1]] as const
  f.box(m, -mid, mid, y0, 0.3, low, bay, c); for (const [x, y] of q) f.beam(t, [x, y, low], [x, y, h], 0.2, 0.2, TIMBER_DARK)
  q.forEach(([ax, ay], i) => { const [bx, by] = q[(i + 1) % 4]!, parts = 6; for (let k = 0; k < parts; k++) { const p = (s: number): V3 => [(ax + (bx - ax) * s) * 1.06, ay + (by - ay) * s, h], a = p(k / parts), b = p((k + 1) / parts), tone = k % 2 ? one : two; f.poly(cloth, [a, b, tip], tone); f.poly(cloth, [b, a, tip], shade(tone, 0.7)); if (i % 2 === 0) fringe(Math.min(a[0], b[0]), Math.abs(b[0] - a[0]), a[1], h, k % 2 ? two : one) } })
  for (let i = 0; i < 6; i++) { const x = -mid + (i * mid) / 3, k = i % 2 ? two : one; f.poly(cloth, [[x, y0 - 0.06, bay - 1.1], [x + mid / 3, y0 - 0.06, bay - 1.1], [x + mid / 3, y0 - 0.06, bay + 0.9], [x, y0 - 0.06, bay + 0.9]], k); f.poly(cloth, [[x + mid / 3, y0 + 0.02, bay], [x, y0 + 0.02, bay], [x, y0 + 0.02, bay + 0.9], [x + mid / 3, y0 + 0.02, bay + 0.9]], shade(k, 0.8)) }
  for (const s of [-0.7, 0.7]) { f.box(fine, s - 0.4, s + 0.4, 0.2, 0.9, bay, bay + 0.5, one); f.box(fine, s - 0.4, s + 0.4, 0.8, 0.95, bay, bay + 1.7, one) }
  const turn = Math.atan2(f.dir[1], f.dir[0])
  pennant(sink, f.pt(tip[0], tip[1]), tip[2], 2.6, arms, turn + 0.4, 2.4)
  for (const s of [-1, 1]) pennant(sink, f.pt(s * half, 0.12), front, 2.2, s > 0 ? one : two, turn + 0.3, 1.9)
}
