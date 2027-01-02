import type { Bridge } from '../../core/city.ts'
import { BED_LEVEL, WATER_LEVEL, type Ground } from '../../core/ground.ts'
import { mix, rgb, shade, type MeshSink, type Rgb, type V3 } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import { Frame } from './frame.ts'
import { stoneColours, TIMBER, TIMBER_DARK } from './palette.ts'
import { onLand, Track } from './track.ts'

/** Red lacquer of the high bridges of the east. */
const LACQUER: Rgb = [164, 58, 42]
const ROPE: Rgb = [150, 124, 84]

/** Planks on posts; `covered` with a roof over them, `arched` as one high arc. */
export function timberBridge(b: Bridge, form: 'wood' | 'covered' | 'arched', ground: Ground, o: StyleOptions, sink: MeshSink): void {
  const t = new Track(onLand(b.path, ground)), L = t.length, mid = t.point(L / 2), foot = b.kind === 'foot', half = foot ? Math.min(1.6, b.width / 2) : b.width / 2
  const boards = sink.get('planks', 'base', mid), wood = sink.get('timber', 'base', mid), small = sink.get('timber', 'detail', mid)
  const z0 = ground.height(...t.point(0)) + 0.12, z1 = ground.height(...t.point(L)) + 0.12, arcs = form === 'arched' ? Math.max(1, Math.round(L / 27)) : 1, rise = form === 'arched' ? Math.min(3.4, (L / arcs) * 0.11) : form === 'covered' ? Math.min(0.9, L * 0.022) : Math.min(1.7, L * 0.045)
  const deck = (s: number) => z0 + ((z1 - z0) * s) / L + rise * Math.abs(Math.sin((Math.PI * s * arcs) / L)) ** (form === 'arched' ? 1.15 : 0.8) + (arcs > 1 ? 0.5 * Math.min(1, s / 4, (L - s) / 4) : 0)
  const v = (s: number, left: number, z: number): V3 => [...t.point(s, left), z]
  const red = form === 'arched' && (o.environment.goods === 'east' || o.environment.goods === 'china'), rail = red ? LACQUER : TIMBER, n = form === 'arched' ? arcs * Math.max(6, Math.round(L / arcs / 2.2)) : Math.max(4, Math.round(L / (form === 'covered' ? 3 : 2.4)))
  // The roof and the rails turn where the way turns.
  const stops = [...new Set([...Array.from({ length: n + 1 }, (_, i) => (i * L) / n), ...t.corners()])].sort((p, q) => p - q).filter((s, i, all) => !i || i === all.length - 1 || (s - all[i - 1]! > 0.4 && L - s > 0.4))
  const thick = foot ? 1 : 1.35, high = form === 'covered' ? 2.9 : 1, under = foot ? [-half, half] : [-half, -half / 3, half / 3, half]
  for (let i = 0; i + 1 < stops.length; i++) {
    const s = stops[i]!, e = stops[i + 1]!, a = deck(s), c = deck(e), d = t.dir((s + e) / 2), tone = shade(TIMBER, 1.25)
    boards.quad(v(s, -half, a), v(e, -half, c), v(e, half, c), v(s, half, a), tone, [d[0], d[1], 0])
    boards.quad(v(s, half, a - 0.14), v(e, half, c - 0.14), v(e, -half, c - 0.14), v(s, -half, a - 0.14), TIMBER_DARK)
    for (const side of under) { const rim = Math.abs(side) === half, low = rim ? 0.16 : 0.4; wood.beam(v(s, side, a - low), v(e, side, c - low), 0.22 * thick, 0.36 * thick, rim ? rail : TIMBER_DARK) }
    for (const side of [-1, 1]) {
      const l = side * half
      wood.beam(v(s, l, a + 1), v(e, l, c + 1), 0.13 * thick, 0.13 * thick, rail)
      if (form !== 'covered') { small.beam(v(s, l, a + 0.52), v(e, l, c + 0.52), 0.08, 0.1, rail); continue }
      // Boards up to the rail, open above it, and braces under the eaves.
      const [p, q] = side > 0 ? [e, s] : [s, e], tint = shade(TIMBER, i % 2 ? 1.08 : 1.14)
      boards.quad(v(p, l + side * 0.05, deck(p) - 0.3), v(q, l + side * 0.05, deck(q) - 0.3), v(q, l + side * 0.05, deck(q) + 0.98), v(p, l + side * 0.05, deck(p) + 0.98), tint, [0, 0, 1])
      boards.quad(v(q, l - side * 0.05, deck(q)), v(p, l - side * 0.05, deck(p)), v(p, l - side * 0.05, deck(p) + 0.98), v(q, l - side * 0.05, deck(q) + 0.98), tint, [0, 0, 1])
      wood.beam(v(s, l, a + high), v(e, l, c + high), 0.2, 0.24, TIMBER)
      small.beam(v(s, l, a + high - 0.75), v(s + (e - s) * 0.28, l, a + (c - a) * 0.28 + high - 0.08), 0.1, 0.12, TIMBER); small.beam(v(e, l, c + high - 0.75), v(e - (e - s) * 0.28, l, c - (c - a) * 0.28 + high - 0.08), 0.1, 0.12, TIMBER)
    }
  }
  for (const s of stops) for (const side of [-1, 1]) {
    wood.box(t.point(s, side * half), t.dir(s), 0.17 * thick, 0.17 * thick, deck(s) - 0.3, deck(s) + (form === 'covered' ? high : 1.08), rail)
    if (red) small.box(t.point(s, side * half), t.dir(s), 0.24 * thick, 0.24 * thick, deck(s) + 1.08, deck(s) + 1.22, TIMBER_DARK, { top: true, bottom: true })
  }
  if (form === 'covered') {
    const cover = o.buildings.roofCover === 'thatch' || o.buildings.roofCover === 'turf' ? 'shingle' : o.buildings.roofCover, roof = sink.get(cover, 'base', mid), colour = rgb(o.buildings.roofColours[0]!), out = half + 0.75, up = out * 0.62, over = 0.55
    const eave = (s: number) => deck(Math.max(0, Math.min(L, s))) + high + 0.1, ridge = (s: number) => eave(s) + up, along = [-over, ...stops.slice(1, -1), L + over]
    for (let i = 0; i + 1 < along.length; i++) {
      const s = along[i]!, e = along[i + 1]!, [a, c, h, k] = [eave(s), eave(e), ridge(s), ridge(e)], d = t.dir((s + e) / 2), way: V3 = [d[0], d[1], 0], low = 0.12
      roof.quad(v(s, out, a), v(s, 0, h), v(e, 0, k), v(e, out, c), colour, way); roof.quad(v(s, -out, a), v(e, -out, c), v(e, 0, k), v(s, 0, h), colour, way)
      boards.quad(v(e, out, c - low), v(e, 0, k - low), v(s, 0, h - low), v(s, out, a - low), TIMBER_DARK, way); boards.quad(v(s, 0, h - low), v(e, 0, k - low), v(e, -out, c - low), v(s, -out, a - low), TIMBER_DARK, way)
      wood.beam(v(s, out, a - 0.05), v(e, out, c - 0.05), 0.08, 0.2, TIMBER); wood.beam(v(s, -out, a - 0.05), v(e, -out, c - 0.05), 0.08, 0.2, TIMBER); wood.beam(v(s, 0, h + 0.02), v(e, 0, k + 0.02), 0.26, 0.14, shade(colour, 0.8))
    }
    for (const s of stops) small.beam(v(s, -half, deck(s) + high), v(s, half, deck(s) + high), 0.16, 0.2, TIMBER_DARK)
    for (const [s, sign] of [[0, -1], [L, 1]] as const) {
      const z = eave(s), face: V3[] = [v(s, -out * 0.94, z - 0.1), v(s, out * 0.94, z - 0.1), v(s, 0, z + up * 0.94)]
      boards.polygon(sign > 0 ? face : [...face].reverse(), shade(TIMBER, 1.1), [0, 0, 1]); boards.polygon((sign > 0 ? [...face].reverse() : face).map(([x, y, h]): V3 => [x - t.dir(s)[0] * sign * 0.1, y - t.dir(s)[1] * sign * 0.1, h]), TIMBER_DARK, [0, 0, 1])
    }
  }
  if (arcs > 1) {
    // A row of arcs, each from one stone pier to the next, on ribs as deep as they can be.
    const stone = sink.get('masonry', 'base', mid), c = stoneColours(o)
    for (let i = 1; i < arcs; i++) {
      const s = (i * L) / arcs, p = t.point(s), d = t.dir(s), land = ground.height(...p), top = deck(s) - 0.32, f = new Frame(p, d), low = Math.min(BED_LEVEL, land) - 0.6, r = half + 0.5
      stone.prism([f.pt(-1.1, -r), f.pt(0, -r - 1.3), f.pt(1.1, -r), f.pt(1.1, r), f.pt(0, r + 1.3), f.pt(-1.1, r)], low, top, c.stone); stone.prism([f.pt(-1.3, -r - 0.1), f.pt(0, -r - 1.6), f.pt(1.3, -r - 0.1), f.pt(1.3, r + 0.1), f.pt(0, r + 1.6), f.pt(-1.3, r + 0.1)], top - 0.1, top + 0.12, c.trim, { top: true, bottom: true })
      if (land < WATER_LEVEL) sink.piers.push({ from: t.point(s, r + 1.3), to: t.point(s, -r - 1.3), half: 1.1 })
    }
    for (let i = 0; i + 1 < stops.length; i++) { const s = stops[i]!, e = stops[i + 1]!, deep = (x: number) => deck(x) - 0.5 - 0.5 * (1 - Math.abs(Math.sin((Math.PI * x * arcs) / L))); for (const side of under) wood.beam(v(s, side * 0.96, deep(s)), v(e, side * 0.96, deep(e)), 0.3, 0.34, TIMBER_DARK) }
    return
  }
  const bents = Math.max(2, Math.round(L / (form === 'covered' ? 11 : form === 'arched' ? 8 : foot ? 6.5 : 5.8))), posts = foot ? [-half + 0.1, half - 0.1] : [-half + 0.1, 0, half - 0.1], stout = foot ? 0.34 : 0.46
  for (let i = 1; i < bents; i++) {
    const s = (i * L) / bents, top = deck(s) - 0.15, land = ground.height(...t.point(s)), from = Math.max(WATER_LEVEL, land)
    if (land < WATER_LEVEL) sink.piers.push({ from: t.point(s, half), to: t.point(s, -half), half: stout * 0.6 })
    for (const l of posts) wood.box(t.point(s, l), t.dir(s), stout, stout, Math.min(BED_LEVEL, land) - 0.5, top, red ? shade(LACQUER, 0.86) : TIMBER_DARK)
    wood.beam(v(s, -half - 0.3, top - 0.22), v(s, half + 0.3, top - 0.22), 0.28 * thick, 0.3 * thick, TIMBER_DARK)
    // High ones are braced storey by storey.
    const levels = Math.max(1, Math.round((top - from) / 4.5)), step = (top - 0.3 - from) / levels
    if (top - from > 1) for (let k = 0; k < levels; k++) {
      const low = from + 0.1 + k * step, up = from + (k + 1) * step
      small.beam(v(s, -half + 0.1, low), v(s, half - 0.1, up), 0.12 * thick, 0.14 * thick, TIMBER_DARK)
      if (!foot) small.beam(v(s, half - 0.1, low), v(s, -half + 0.1, up), 0.12 * thick, 0.14 * thick, TIMBER_DARK)
      if (k) wood.beam(v(s, -half - 0.1, low), v(s, half + 0.1, low), 0.22, 0.24, TIMBER_DARK)
    }
  }
}

/** Boards that hang between stone pillars; a long one rests on posts in the water. */
export function ropeBridge(b: Bridge, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  const t = new Track(onLand(b.path, ground)), L = t.length, mid = t.point(L / 2), half = Math.min(b.kind === 'foot' ? 1.1 : 2.1, b.width / 2), c = stoneColours(o)
  const boards = sink.get('planks', 'base', mid), small = sink.get('timber', 'detail', mid), wood = sink.get('timber', 'base', mid), stone = sink.get('masonry', 'base', mid), trim = sink.get('masonry', 'detail', mid)
  const ends = [ground.height(...t.point(0)) + 0.25, ground.height(...t.point(L)) + 0.25] as const, spans = Math.max(1, Math.round(L / 48)), span = L / spans, HIGH = half > 1.3 ? 4.2 : 3.4, v = (s: number, left: number, z: number): V3 => [...t.point(s, left), z]
  /** Height of the boards at the supports; those in the water stand a little higher. */
  const hold = (i: number) => ends[0] + ((ends[1] - ends[0]) * i) / spans + (i && i < spans ? 1.1 : 0)
  for (let i = 0; i < spans; i++) {
    const a = i * span, za = hold(i), zb = hold(i + 1), sag = Math.max(0.12, Math.min(span * 0.055, 2.4, (za + zb) / 2 - WATER_LEVEL - 1)), n = Math.max(6, Math.round(span / 1.5))
    const deck = (u: number) => za + (zb - za) * u - sag * 4 * u * (1 - u), cable = (u: number) => za + HIGH - 0.4 + (zb - za) * u - (HIGH - 1.45 + sag) * 4 * u * (1 - u)
    for (let k = 0; k < n; k++) {
      const u = k / n, w = (k + 1) / n, s = a + u * span, e = a + w * span, d = t.dir((s + e) / 2), tone = shade(mix(TIMBER, [150, 128, 96], 0.35), 1.02 + ((k * 7) % 5) * 0.05)
      // A slit between the boards shows what is below.
      const g = Math.min(0.06, (e - s) * 0.06)
      boards.quad(v(s, -half, deck(u)), v(e - g, -half, deck(w)), v(e - g, half, deck(w)), v(s, half, deck(u)), tone, [-d[1], d[0], 0])
      boards.quad(v(s, half, deck(u) - 0.07), v(e - g, half, deck(w) - 0.07), v(e - g, -half, deck(w) - 0.07), v(s, -half, deck(u) - 0.07), TIMBER_DARK, [-d[1], d[0], 0])
      for (const side of [-1, 1]) {
        const l = side * (half + 0.05)
        small.beam(v(s, l, deck(u) - 0.04), v(e, l, deck(w) - 0.04), 0.1, 0.1, ROPE); small.beam(v(s, l, deck(u) + 1), v(e, l, deck(w) + 1), 0.06, 0.06, ROPE)
        wood.beam(v(s, l, cable(u)), v(e, l, cable(w)), 0.11, 0.11, ROPE)
        if (k) small.beam(v(s, l, deck(u)), v(s, l, cable(u)), 0.045, 0.045, ROPE)
      }
    }
  }
  for (let i = 0; i <= spans; i++) {
    const s = i * span, z = hold(i), shore = !i || i === spans, land = ground.height(...t.point(s)), d = t.dir(s)
    for (const side of [-1, 1]) {
      const p = t.point(s, side * (half + 0.55))
      if (shore) {
        const low = Math.min(ground.height(...p), z) - 1
        stone.box(p, d, 1.25, 0.95, low, z + HIGH - 1.1, c.stone); stone.box(p, d, 1, 0.8, z + HIGH - 1.1, z + HIGH, c.trim); trim.box(p, d, 1.3, 1.05, z + HIGH - 1.2, z + HIGH - 1, c.trim, { top: true, bottom: true }); trim.box(p, d, 1.2, 1, z + HIGH, z + HIGH + 0.2, c.trim, { top: true, bottom: true })
        // The ropes go on to the ground behind the pillars.
        const back = i ? L + 3.6 : -3.6, q = t.point(back, side * (half + 0.55))
        wood.beam([...p, z + HIGH - 0.4], [...q, ground.height(...q) - 0.1], 0.11, 0.11, ROPE)
      } else {
        wood.box(p, d, 0.5, 0.5, Math.min(BED_LEVEL, land) - 0.5, z + HIGH, TIMBER_DARK)
      }
    }
    if (shore) stone.box(t.point(s + (i ? 0.5 : -0.5)), d, 1.6, half * 2 + 0.3, Math.min(land, z) - 1, z, shade(c.stone, 0.95))
    else {
      wood.beam(v(s, -half - 0.9, z - 0.25), v(s, half + 0.9, z - 0.25), 0.34, 0.34, TIMBER_DARK); wood.beam(v(s, -half - 0.9, z + HIGH - 0.25), v(s, half + 0.9, z + HIGH - 0.25), 0.26, 0.28, TIMBER_DARK)
      if (land < WATER_LEVEL) sink.piers.push({ from: t.point(s, half + 0.8), to: t.point(s, -half - 0.8), half: 0.35 })
    }
  }
}
