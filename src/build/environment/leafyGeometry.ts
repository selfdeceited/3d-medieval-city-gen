import { MeshBuffer, mix, normalise, shade, type MeshArrays, type Rgb, type V3 } from '../../core/mesh.ts'
import { Rng } from '../../core/random.ts'
import type { TreeKind } from '../result.ts'
import type { Crown, Limb, TreeBuffer } from './foliage.ts'
import { treeModel } from './treeGeometry.ts'
import { SHEDS } from './winter.ts'

/** Pictures of leaves and bark on one sheet, four in a row. The page paints them, see app/leaves.ts. */
export const CELLS = ['round', 'oak', 'small', 'long', 'spruce', 'needles', 'oval', 'narrow', 'blossom', 'palm', 'vine', 'grass', 'flowers', 'bark', 'birch', 'plain', 'tall', 'fern', 'herb', 'wild'] as const
export type Cell = (typeof CELLS)[number]
export const ACROSS = 4, ROWS = Math.ceil(CELLS.length / ACROSS)
/** Empty rim of a picture, so that small copies of the sheet do not run into each other. */
const RIM = 0.03

/** How fine a model is: `near` for a walker, `far` for the view over the roofs. */
export type Fineness = 'near' | 'far'

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const long = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const any = (r: Rng): V3 => normalise([r.range(-1, 1) + 1e-3, r.range(-1, 1), r.range(-1, 1)])
/** Part of `v` at a right angle to `n`. */
const along = (v: V3, n: V3): V3 => { const w = add(v, n, -dot(v, n)); return Math.hypot(...w) > 1e-3 ? normalise(w) : along([v[1] + 0.3, v[2], v[0] - 0.2], n) }

class Leafy extends MeshBuffer {
  /** A point of a picture on the sheet. */
  private uv(cell: Cell, u: number, v: number): readonly [number, number] {
    const i = CELLS.indexOf(cell), t = (x: number) => RIM + x * (1 - 2 * RIM)
    return [((i % ACROSS) + t(u)) / ACROSS, (Math.floor(i / ACROSS) + 1 - t(v)) / ROWS]
  }

  /** A flat picture that grows from `foot` along `up`; lit as if it were a part of something round with the normals `lit`. */
  card(cell: Cell, foot: V3, up: V3, side: V3, length: number, half: number, lit: (p: V3) => V3, c: Rgb, tip: Rgb = c, part: readonly [number, number] = [0, 1]): void {
    const ids = ([[-1, 0], [1, 0], [1, 1], [-1, 1]] as const).map(([s, t]) => { const p = add(add(foot, side, s * half), up, t * length); return this.vertex(p, lit(p), ...this.uv(cell, part[0] + ((s + 1) / 2) * (part[1] - part[0]), t), t ? tip : c) })
    this.triangle(ids[0]!, ids[1]!, ids[2]!); this.triangle(ids[0]!, ids[2]!, ids[3]!)
  }

  /** A strip of a picture through several points, from its foot to its tip. */
  ribbon(cell: Cell, line: readonly V3[], side: V3, half: readonly number[], lit: V3, colours: readonly Rgb[], part: readonly [number, number] = [0, 1]): void {
    const ids = line.map((p, i) => { const t = i / (line.length - 1); return [-1, 1].map(s => this.vertex(add(p, side, s * half[i]!), lit, ...this.uv(cell, s < 0 ? part[0] : part[1], t), colours[i]!)) })
    for (let i = 0; i + 1 < ids.length; i++) { const [a, b] = ids[i]!, [c, d] = ids[i + 1]!; this.triangle(a!, b!, d!); this.triangle(a!, d!, c!) }
  }

  /** Round stem; at the ground it spreads into roots. */
  stem({ a, b, ra, rb, c }: Limb, sides: number, cell: Cell = 'bark', root = false): void {
    const d = normalise(add(b, a, -1)), x = along([1, 0.2, 0.1], d), y = cross(d, x), l = long(a, b), rings: [t: number, r: number][] = root ? [[0, ra * 1.75], [Math.min(0.3, 0.09 / l), ra * 1.12], [0.55, (ra + rb) / 2], [1, rb]] : [[0, ra], [1, rb]]
    const ids = rings.map(([t, r]) => Array.from({ length: sides + 1 }, (_, i) => { const q = (i / sides) * Math.PI * 2, n = add([x[0] * Math.cos(q), x[1] * Math.cos(q), x[2] * Math.cos(q)], y, Math.sin(q)), lobes = root && t === 0 ? 1 + 0.22 * Math.cos(q * 4 + 1) : 1; return this.vertex(add(add(a, d, t * l), n, r * lobes), n, ...this.uv(cell, i / sides, t), root && t === 0 ? shade(c, 0.8) : c) }))
    for (let k = 0; k + 1 < ids.length; k++) for (let i = 0; i < sides; i++) { const p = ids[k]!, q = ids[k + 1]!; this.triangle(p[i]!, p[i + 1]!, q[i + 1]!); this.triangle(p[i]!, q[i + 1]!, q[i]!) }
  }

  ball(at: V3, size: V3, c: Rgb, low: Rgb, rows: number, sides: number): void {
    const ids = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: sides + 1 }, (_, i) => { const e = (j / rows - 0.5) * Math.PI, q = ((i + (j % 2) / 2) / sides) * Math.PI * 2, n: V3 = [Math.cos(q) * Math.cos(e), Math.sin(q) * Math.cos(e), Math.sin(e)]; return this.vertex([at[0] + n[0] * size[0], at[1] + n[1] * size[1], at[2] + n[2] * size[2]], n, ...this.uv('plain', i / sides, j / rows), mix(low, c, j / rows)) }))
    for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) { const p = ids[j]!, q = ids[j + 1]!; if (j) this.triangle(p[i]!, p[i + 1]!, q[i + 1]!); if (j < rows - 1) this.triangle(p[i]!, q[i + 1]!, q[i]!) }
  }
}

/** Leaves of a crown: which picture, how large a twig is, how many there are and which way they grow, -1 down to 1 up. */
interface Habit { cell: Cell; size: number; many: number; up: number }
const USUAL: Habit = { cell: 'round', size: 0.15, many: 1, up: 0.1 }
const HABITS: Partial<Record<TreeKind, Partial<Habit>>> = {
  oak: { cell: 'oak' }, rowan: { cell: 'small', size: 0.14 }, birch: { cell: 'small', size: 0.14, up: -0.5 }, poplar: { cell: 'small', size: 0.13, up: 0.9 }, willow: { cell: 'long', size: 0.17, up: -0.7 }, pine: { cell: 'needles', size: 0.13, many: 1.15, up: 0.5 },
  apple: { cell: 'oval' }, pear: { cell: 'oval', size: 0.14, up: 0.4 }, plum: { cell: 'oval', size: 0.14 }, citrus: { cell: 'oval', size: 0.13, many: 1.2 }, olive: { cell: 'narrow', size: 0.13, up: 0.3 }, cherry: { cell: 'blossom', size: 0.15, many: 1.3 }, cypress: { cell: 'needles', size: 0.1, many: 1.3, up: 1.1 },
  bush: { size: 0.17 }, berry: { cell: 'small', size: 0.17 }, bloom: { cell: 'oval', size: 0.17 }, vine: { cell: 'vine', size: 0.1, many: 1.1, up: -0.2 }, giant: { size: 0.075 },
}

/** Twigs all over a crown, denser and paler outside, with a dark heart that nothing shines through. */
function leaves(to: Leafy, crown: Crown, all: readonly Crown[], h: Habit, near: boolean, seed: number): void {
  const { at, size: [a, b, c], dark, light } = crown, r = new Rng(seed, 301), size = h.size * (near ? 1 : 2.05), p = 1.6, area = 4 * Math.PI * (((a * b) ** p + (a * c) ** p + (b * c) ** p) / 3) ** (1 / p), n = Math.round(((near ? 2.7 : 2.1) * h.many * area) / size ** 2), least = Math.min(a, b, c)
  to.ball(at, [a * 0.74, b * 0.74, c * 0.74], shade(mix(dark, light, 0.3), h.cell === 'blossom' ? 0.95 : 0.72), shade(dark, h.cell === 'blossom' ? 0.75 : 0.5), near ? 5 : 3, near ? 8 : 5)
  for (let i = 0; i < n; i++) {
    const z = 1 - ((i + 0.5) / n) * 2, q = i * 2.39996 + r.range(-0.25, 0.25), w = Math.sqrt(1 - z * z), out: V3 = [Math.cos(q) * w, Math.sin(q) * w, z], deep = r.next() ** 1.7 * 0.34, k = 1 - deep, middle: V3 = [at[0] + out[0] * a * k, at[1] + out[1] * b * k, at[2] + out[2] * c * k]
    // Nothing grows inside a neighbour.
    if (all.some(o => o !== crown && Math.hypot((middle[0] - o.at[0]) / o.size[0], (middle[1] - o.at[1]) / o.size[1], (middle[2] - o.at[2]) / o.size[2]) < 0.74)) continue
    const round = normalise([out[0] / a, out[1] / b, out[2] / c]), face = normalise(add(round, any(r), 0.85)), grow = along(add(add(round, any(r), 0.9), [0, 0, 1], h.up), face), side = cross(grow, face), l = Math.min(size * r.range(0.8, 1.25), least * (near ? 1.15 : 0.95))
    const tone = shade(mix(dark, light, Math.max(0, Math.min(1, out[2] * 0.6 + 0.45 + r.range(-0.16, 0.16)))), (1 - deep * 1.25) * r.range(0.95, 1.1) * (near ? 1.08 : 1.18)), foot = add(middle, grow, -l * 0.5)
    to.card(h.cell, foot, grow, side, l, l * 0.5, v => normalise(add(normalise([(v[0] - at[0]) / a, (v[1] - at[1]) / b, (v[2] - at[2]) / c]), face, dot(face, round) > 0 ? 0.28 : -0.28)), shade(tone, 0.86), tone)
  }
}

/** Branches from the top of the trunk into the crowns. */
function branches(to: Leafy, limbs: readonly Limb[], crowns: readonly Crown[], cell: Cell): void {
  const thick = limbs.reduce((m, l) => (l.ra > m.ra ? l : m), limbs[0]!), top = limbs.reduce((m, l) => (l.b[2] > m.b[2] && l.ra > thick.ra * 0.4 ? l : m), thick), w = top.rb * 0.62
  for (const [i, { at, size }] of crowns.entries()) {
    const low = add(top.b, add(top.a, top.b, -1), Math.min(0.45, 0.1 * (i + 1))), heart: V3 = [at[0], at[1], at[2] - size[2] * 0.3]
    if (long(low, heart) > 0.06) to.stem({ a: low, b: heart, ra: w, rb: w * 0.5, c: top.c }, 5, cell)
    for (let k = 0; k < 5; k++) { const r = new Rng(311, i, k), q = k * 1.2566 + r.range(0, 0.8), z = r.range(-0.1, 0.6); to.stem({ a: heart, b: [at[0] + Math.cos(q) * size[0] * 0.8, at[1] + Math.sin(q) * size[1] * 0.8, at[2] + z * size[2]], ra: w * 0.42, rb: w * 0.12, c: top.c }, 3, cell) }
  }
}

/** Flat branches in rings, longer below, that hang a little. */
function spruce(to: Leafy, { skirts, limbs }: TreeBuffer, near: boolean): void {
  const low = skirts[0]!, tip = skirts.at(-1)!, height = tip.z1, rings = near ? 22 : 10, { c: bark } = limbs[0]!
  to.stem({ a: [0, 0, -0.06], b: [0, 0, height * 0.97], ra: 0.06, rb: 0.006, c: bark }, near ? 7 : 4, 'bark', near)
  for (const s of skirts) to.stem({ a: [0, 0, s.z0 + (s.z1 - s.z0) * 0.12], b: [0, 0, s.z1 - (s.z1 - s.z0) * 0.1], ra: s.r * 0.36, rb: 0.004, c: shade(low.c, 0.6) }, near ? 7 : 5, 'plain')
  for (let j = 0; j < rings; j++) {
    const t = j / (rings - 1), z = low.z0 + 0.08 + (height - low.z0 - 0.16) * t ** 0.94, reach = (0.47 * (1 - t) ** 0.86 + 0.045) * (j % 3 === 1 ? 0.88 : 1), n = Math.max(near ? 4 : 3, Math.round((near ? 11 : 7) * (1 - t * 0.6))), droop = 0.36 - t * 0.75
    for (let i = 0; i < n; i++) {
      const r = new Rng(321, j, i), q = ((i + (j % 2) / 2) / n) * Math.PI * 2 + r.range(-0.16, 0.16), l = reach * r.range(0.86, 1.1), way: V3 = [Math.cos(q), Math.sin(q), 0], up = normalise([way[0], way[1], -droop + r.range(-0.08, 0.08)]), side: V3 = [-way[1], way[0], 0], foot: V3 = [way[0] * 0.01, way[1] * 0.01, z], half = Math.min(0.46 * l, (near ? 0.115 : 0.2)) * r.range(0.85, 1.15), c = shade(mix(low.c, tip.c, t * 0.7 + r.range(-0.1, 0.25)), r.range(0.94, 1.14))
      // Two halves like a low roof over the branch.
      for (const s of near ? [-1, 1] : [0]) {
        const flat = s ? normalise([side[0] * s, side[1] * s, -0.38]) : side, lit = (p: V3): V3 => normalise([p[0], p[1], 0.16 + 0.1 * t])
        if (s) to.card('spruce', add(foot, flat, half / 2), up, s > 0 ? flat : [-flat[0], -flat[1], -flat[2]], l, half / 2, lit, shade(c, 0.74), c, s > 0 ? [0.5, 1] : [0, 0.5]); else to.card('spruce', foot, up, flat, l, half, lit, shade(c, 0.74), c)
      }
    }
  }
}

/** Arched leaves with two hanging sides each. */
function palm(to: Leafy, { fronds, limbs }: TreeBuffer, near: boolean): void {
  limbs.forEach((l, i) => { to.stem({ ...l, ra: l.ra * (i ? 1 : 1.25) }, near ? 8 : 5, 'bark', near && !i) })
  const n = near ? fronds.length * 2 : fronds.length + 3, steps = near ? 6 : 3
  for (let i = 0; i < n; i++) {
    const r = new Rng(331, i), f = fronds[i % fronds.length]!, turn = i * 2.39996, rise = 0.1 + 0.34 * (i / n), l = r.range(0.52, 0.66), d: V3 = [Math.cos(turn), Math.sin(turn), 0], side: V3 = [-d[1], d[0], 0], line = Array.from({ length: steps + 1 }, (_, k): V3 => { const t = k / steps; return [f.at[0] + d[0] * l * t * (1 - 0.1 * t), f.at[1] + d[1] * l * t * (1 - 0.1 * t), f.at[2] + rise * 2.1 * t - (rise * 1.7 + 0.36) * t * t] })
    for (const s of [-1, 1]) { const out = normalise([side[0] * s, side[1] * s, -0.55]), half = line.map((_, k) => 0.055 * Math.sin(Math.PI * (0.14 + 0.8 * (k / steps))) + 0.012), c = line.map((_, k) => shade(mix(f.c, [176, 178, 100], (k / steps) * 0.3), 0.85 + 0.2 * r.next())); to.ribbon('palm', line.map((p, k) => add(p, out, half[k]!)), s > 0 ? out : [-out[0], -out[1], -out[2]], half, normalise([d[0] * 0.5 + side[0] * s * 0.3, d[1] * 0.5 + side[1] * s * 0.3, 0.9]), c, s > 0 ? [0.5, 1] : [0, 0.5]) }
  }
}

/** Grass, reeds and flowers: upright pictures that cross each other. */
function meadow(to: Leafy, kind: 'reed' | 'flowers', simple: TreeBuffer, near: boolean): void {
  const flowers = kind === 'flowers', n = flowers ? (near ? 46 : 16) : near ? 40 : 16
  for (let i = 0; i < n; i++) {
    const r = new Rng(341, i, flowers ? 1 : 0), a = i * 2.39996, d = 0.47 * Math.sqrt((i + 0.5) / n), q = r.range(0, Math.PI), h = flowers ? r.range(0.16, 0.25) : r.range(0.34, 0.62) * (1.15 - d), c: Rgb = flowers ? [232, 232, 232] : mix([140, 150, 80], [226, 208, 136], r.next()), k = Math.floor(((a % 6.283) / 6.283) * 4 + r.range(0, 0.9)) % 4, lean = normalise([Math.cos(a) * 0.14, Math.sin(a) * 0.14, 1])
    to.card(flowers ? 'flowers' : 'grass', [Math.cos(a) * d, Math.sin(a) * d, -0.015], lean, [Math.cos(q), Math.sin(q), 0], h, flowers ? h * 0.3 : h * 0.36, () => [0, 0, 1], shade(c, 0.8), c, flowers ? [k / 4, (k + 1) / 4] : [0, 1])
  }
  if (!flowers && near) for (const l of simple.limbs) to.stem({ ...l, a: add(l.a, [0, 0, 0.06]), b: add(l.b, [0, 0, 0.08]), ra: 0.011, rb: 0.009 }, 5, 'plain')
}

/** The same plant as the simple model, with leaves, twigs and bark. */
export function leafyGeometry(kind: TreeKind, fine: Fineness, winter = false): MeshArrays {
  const bald = winter && SHEDS.has(kind), bare = bald || kind === 'bare', simple = treeModel(kind, winter), to = new Leafy(), near = fine === 'near', { limbs, crowns } = simple, cell: Cell = kind === 'birch' ? 'birch' : 'bark'
  if (kind === 'conifer') spruce(to, simple, near)
  else if (kind === 'palm') palm(to, simple, near)
  else if (kind === 'reed' || (kind === 'flowers' && !bald)) meadow(to, kind as 'reed' | 'flowers', simple, near)
  else if (kind === 'bamboo') {
    for (const [i, l] of limbs.entries()) {
      to.stem({ ...l, ra: 0.013, rb: 0.006, c: l.c }, near ? 6 : 3, 'plain')
      for (let k = 0, n = near ? 15 : 6; k < n; k++) { const r = new Rng(351, i, k), t = 0.34 + (k / n) * 0.66, q = r.range(0, 6.28), p = add(l.a, add(l.b, l.a, -1), t), up = normalise([Math.cos(q), Math.sin(q), r.range(-0.5, 0.25)]), s = (near ? 0.2 : 0.3) * r.range(0.8, 1.2), c = mix([96, 134, 58], [178, 200, 104], r.next()); to.card('long', p, up, along([-Math.sin(q), Math.cos(q), r.range(-0.6, 0.6)], up), s, s * 0.5, v => normalise([v[0], v[1], 0.35]), shade(c, 0.85), c) }
    }
  } else {
    // A birch has its marks in the bark, not in rings of its own.
    const stems = kind === 'birch' && !bald ? [{ a: limbs[0]!.a, b: limbs.at(-1)!.b, ra: limbs[0]!.ra, rb: limbs.at(-1)!.rb, c: limbs[0]!.c }] : limbs, thick = Math.max(...stems.map(l => l.ra))
    for (const l of stems) if (near || l.ra > thick * (bald ? 0.25 : 0.45)) to.stem(l, near ? (l.ra > thick * 0.6 ? 9 : l.ra > thick * 0.12 ? 5 : 3) : bare ? 3 : 4, l.ra > 0.025 ? cell : 'bark', near && l.a[2] < 0 && l.ra > thick * 0.8 && !LEAN.has(kind))
    if (bare) {
      const twigs = stems.filter(l => l.ra <= thick * 0.25)
      if (near && kind !== 'vine' && kind !== 'flowers') for (const [i, l] of twigs.entries()) for (let k = 0; k < (bald ? 2 : 3); k++) { const r = new Rng(361, i, k), d = normalise(add(normalise(add(l.b, l.a, -1)), any(r), 0.75)); to.stem({ a: add(l.a, add(l.b, l.a, -1), r.range(0.35, 1)), b: add(l.b, d, r.range(0.07, 0.15)), ra: l.ra * 0.5, rb: 0.001, c: l.c }, 3) }
      if (!near) twigs.forEach((l, i) => { if (!bald || l.ra > 0.008 || i % 2) to.stem(l, 3) })
    }
    if (near && !LEAN.has(kind) && crowns.length) branches(to, stems, crowns, cell)
    const habit = { ...USUAL, ...HABITS[kind] }
    crowns.forEach((c, i) => { leaves(to, c, crowns, habit, near, 7 + i) })
    if (kind === 'willow' && !bald) for (let i = 0, n = near ? 84 : 34; i < n; i++) {
      const r = new Rng(371, i), { dark, light } = crowns[0]!, a = i * 2.39996, far = 0.44 * Math.sqrt(0.3 + 0.7 * r.next()), low = r.range(0.06, 0.4), top = 0.96 - far * 0.55, d: V3 = [Math.cos(a), Math.sin(a), 0], q = a + r.range(0.7, 2.4), w = (near ? 0.045 : 0.075) * r.range(0.85, 1.2), c = mix(dark, light, r.range(0.1, 0.85)), at = (k: number, z: number): V3 => [d[0] * k, d[1] * k, z]
      to.ribbon('long', [at(far * 0.8, top), at(far, (top + low) / 2 + 0.08), at(far * 1.03, low)], [Math.cos(q), Math.sin(q), 0], [w, w, w * 0.9], normalise([d[0], d[1], 0.35]), [c, c, shade(c, 0.82)])
    }
    if (kind === 'bloom') for (const [i, f] of simple.fruits.entries()) { const r = new Rng(391, i), out = normalise([f.at[0], f.at[1], f.at[2] - 0.15]), up = along(any(r), out), s = f.r * (near ? 2.7 : 3.4); to.card('blossom', add(add(f.at, out, 0.03), up, -s / 2), up, cross(up, out), s, s / 2, () => out, f.c) }
    else for (const [i, f] of simple.fruits.entries()) if (near) for (let k = 0; k < (kind === 'berry' || kind === 'rowan' ? 1 : 2); k++) { const r = new Rng(381, i, k), at = inward(k ? add(f.at, any(r), 0.07) : f.at, crowns); to.ball(at, [f.r * 0.62, f.r * 0.62, f.r * 0.66], shade(f.c, 1.08), shade(f.c, 0.72), 4, 6) } else to.ball(inward(f.at, crowns), [f.r * 0.8, f.r * 0.8, f.r * 0.8], f.c, shade(f.c, 0.75), 2, 3)
  }
  return to.finish()
}
/** Fruits hang among the leaves, not outside them. */
function inward(p: V3, crowns: readonly Crown[]): V3 {
  const c = crowns.reduce((a, b) => (long(p, b.at) < long(p, a.at) ? b : a), crowns[0]!)
  return c ? add(c.at, add(p, c.at, -1), 0.92) : p
}
/** Stems without roots or branches of their own. */
const LEAN: ReadonlySet<TreeKind> = new Set(['vine', 'bush', 'berry', 'bloom'])
