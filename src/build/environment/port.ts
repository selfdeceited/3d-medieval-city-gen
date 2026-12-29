import { armsOf, type Arms } from '../../core/arms.ts'
import type { City } from '../../core/city.ts'
import { add, dist, scale, sub, unit, type Pt } from '../../core/geom.ts'
import { WATER_LEVEL, type Ground } from '../../core/ground.ts'
import { circle, mix, shade, type MeshSink, type Rgb, type V3 } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import { disc, Frame, frustum } from './frame.ts'
import { IRON, TIMBER, TIMBER_DARK, VOID, stoneColours } from './palette.ts'
import { buildTower } from './tower.ts'
import { teethOf } from './walls.ts'

const FRESH = shade(TIMBER, 1.45), PLANK = shade(TIMBER, 1.2), TAR: Rgb = [54, 46, 40]

/** Shipyards, forts and harbour chains. */
export function buildPort(city: City, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  for (const d of city.given?.docks ?? []) dock(d.at, d.out, ground, o, sink)
  for (const f of city.given?.forts ?? []) fort(f.at, f.out, f.radius, ground, o, sink, armsOf(city))
  for (const c of city.given?.chains ?? []) chain(c.line, c.towers, city, ground, o, sink)
}

/** Half of the beam of a hull along it: `t` runs from the stern, -1, to the bow, 1. */
const full = (t: number): number => (t < 0 ? 1 - 0.38 * Math.abs(t) ** 2.4 : Math.sqrt(Math.max(0, 1 - t ** 2.3)))
/** Outline of a frame from the keel to the rail, as shares of the beam and of the depth. */
const FRAME = [[0.06, 0], [0.55, 0.1], [0.88, 0.34], [1, 0.62], [0.95, 1]] as const

/** A hull on the slip, planked up to a share of its depth; the bow looks at the land. */
function hullOnSlip(f: Frame, sink: MeshSink, y: number, from: number, long: number, beam: number, deep: number, planked: number, floor: (x: number) => number): void {
  const wood = sink.get('timber', 'base', f.at), skin = sink.get('planks', 'base', f.at), n = 17, half = long / 2, mid = from + half
  const at = (t: number, s: number, k: number): V3 => { const [w, h] = FRAME[k]!, x = mid - t * half; return [x, y + s * w * full(t) * beam / 2, floor(x) + 0.95 + h * deep * (1 + 0.28 * t * t)] }
  f.beam(wood, [from - 0.4, y, floor(from) + 0.8], [from + long + 0.4, y, floor(from + long) + 0.8], 0.42, 0.42, PLANK)
  // Stem and stern post.
  f.beam(wood, [from, y, floor(from) + 0.8], [from - 1.9, y, floor(from) + 0.95 + deep * 1.36], 0.36, 0.4, PLANK)
  f.beam(wood, [from + long, y, floor(from + long) + 0.8], [from + long + 0.7, y, floor(from + long) + 0.95 + deep * 1.4], 0.36, 0.4, PLANK)
  const ts = Array.from({ length: n }, (_, i) => -0.97 + (1.9 * i) / (n - 1))
  for (const t of ts) for (const s of [-1, 1]) for (let k = 0; k + 1 < FRAME.length; k++) f.beam(wood, at(t, s, k), at(t, s, k + 1), 0.2, 0.24, FRESH)
  for (const s of [-1, 1]) for (let k = 0; k + 1 < FRAME.length; k++) for (let i = 0; i + 1 < n; i++) {
    const top = FRAME[k + 1]![1]
    if (top > planked + (i % 5 < 2 ? 0.05 : 0)) { f.beam(wood, at(ts[i]!, s, k + 1), at(ts[i + 1]!, s, k + 1), 0.13, 0.18, PLANK); continue }
    const q = [at(ts[i]!, s, k), at(ts[i + 1]!, s, k), at(ts[i + 1]!, s, k + 1), at(ts[i]!, s, k + 1)].map(([x, w, z]): V3 => [x, w + s * 0.13, z]), tone = shade(FRESH, 0.92 + ((i + k) % 3) * 0.05)
    f.poly(skin, q, tone); f.poly(skin, q.map(([x, w, z]): V3 => [x, w - s * 0.06, z]).reverse(), shade(tone, 0.8))
  }
  // Shores on both sides, and blocks under the keel.
  for (const s of [-1, 1]) for (const t of [-0.75, -0.4, -0.05, 0.3, 0.62]) { const [x, w, z] = at(t, s, 3); f.beam(wood, [x, w + s * 2.6, floor(x) - 0.2], [x, w + s * 0.12, z], 0.17, 0.17, TIMBER) }
  for (let x = from + 1; x < from + long; x += 2.6) f.box(wood, x - 0.3, x + 0.3, y - 0.9, y + 0.9, floor(x) + 0.1, floor(x) + 0.62, TIMBER_DARK)
}

/** A shipyard: two slips, a big hull in frame on one, a smaller one under a roof on the other, timber around. */
function dock(at: Pt, out: Pt, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  const f = new Frame(at, out), c = stoneColours(o), wood = sink.get('timber', 'base', at), boards = sink.get('planks', 'base', at), dirt = sink.get('soil', 'base', at)
  if (![[-40, -23], [-40, 23], [14, -23], [14, 23]].every(([x, y]) => ground.contains(...f.pt(x!, y!)))) return
  const z = (x: number, y: number) => ground.height(...f.pt(x, y))
  const slip = (y: number, wide: number) => {
    // Even from the land down into the water, never below the ground.
    const land = Math.max(...[-34, -26, -18, -10, -4].flatMap(x => [y - wide / 2, y, y + wide / 2].map(w => z(x, w)))) + 0.3, foot = WATER_LEVEL - 1.1, floor = (x: number) => (x < -6 ? land + (-6 - x) * 0.035 : land + (foot - land) * Math.min(1, (x + 6) / 17))
    for (const s of [-1, 0, 1]) for (const [a, b] of [[-35, -6], [-6, 11]] as const) f.beam(wood, [a, y + s * wide * 0.42, floor(a) - 0.12], [b, y + s * wide * 0.42, floor(b) - 0.12], 0.5, 0.42, TIMBER_DARK)
    for (let x = -34.5; x < 10.5; x += 1.25) f.beam(wood, [x, y - wide / 2, floor(x) + 0.12], [x, y + wide / 2, floor(x) + 0.12], 0.34, 0.2, shade(TIMBER, 0.95 + (Math.abs(Math.round(x * 4)) % 3) * 0.1))
    for (const x of [1, 5, 9]) for (const s of [-1, 1]) f.beam(wood, [x, y + s * wide * 0.42, WATER_LEVEL - 2.4], [x, y + s * wide * 0.42, floor(x)], 0.3, 0.3, TIMBER_DARK)
    return floor
  }
  const big = slip(-10, 8.4), small = slip(12.5, 6)
  hullOnSlip(f, sink, -10, -31, 25, 7.6, 3.7, 0.4, big)
  hullOnSlip(f, sink, 12.5, -27, 16, 4.6, 2.3, 0.7, small)
  // A walk on trestles along the big hull.
  for (const x of [-28, -22, -16, -10]) for (const y of [-15.7, -17]) f.beam(wood, [x, y, z(x, y) - 0.2], [x, y, big(x) + 3.4], 0.16, 0.16, TIMBER)
  f.beam(boards, [-29, -16.35, big(-29) + 3.4], [-9, -16.35, big(-9) + 3.4], 1.5, 0.1, FRESH)
  f.beam(wood, [-29, -17.05, big(-29) + 4.4], [-9, -17.05, big(-9) + 4.4], 0.09, 0.09, TIMBER)
  f.beam(boards, [-9.4, -16.35, big(-9) + 3.4], [-3.6, -16.35, z(-3.6, -16.35) + 0.05], 0.8, 0.08, PLANK)
  // The roof over the smaller slip.
  const roof = sink.get(c.cover, 'base', at), y0 = 7.6, y1 = 17.4, x0 = -30, x1 = -8.5, high = small(-20) + 6.2, ridge = high + 3.4, mid = (y0 + y1) / 2
  for (let i = 0; i <= 4; i++) { const x = x0 + ((x1 - x0) * i) / 4; for (const [y, s] of [[y0, 1], [y1, -1]] as const) { f.beam(wood, [x, y, z(x, y) - 0.4], [x, y, high], 0.3, 0.3, TIMBER); f.beam(wood, [x, y, high - 1.5], [x, y + s * 1.5, high], 0.16, 0.16, TIMBER) } f.beam(wood, [x, y0, high], [x, y1, high], 0.24, 0.28, TIMBER); f.beam(wood, [x, mid, high], [x, mid, ridge], 0.2, 0.2, TIMBER) }
  for (const y of [y0, y1]) f.beam(wood, [x0 - 0.5, y, high], [x1 + 0.5, y, high], 0.26, 0.3, TIMBER_DARK)
  for (const s of [-1, 1]) { const e = mid + s * ((y1 - y0) / 2 + 0.9), low = high - 0.45, p: V3[] = [[x0 - 0.9, e, low], [x1 + 0.9, e, low], [x1 + 0.9, mid, ridge + 0.12], [x0 - 0.9, mid, ridge + 0.12]]; if (s > 0) p.reverse(); f.poly(roof, p, c.roof); f.poly(wood, p.map(([x, y, h]): V3 => [x, y, h - 0.12]).reverse(), TIMBER_DARK) }
  // Timber: trunks, sawn planks, and a pit with a saw between two men's stands.
  const trunks = (x: number, y: number, long: number, n: number) => { for (let row = 0; row < n; row++) for (let i = 0; i < n - row; i++) { const w = y + (i - (n - 1 - row) / 2) * 0.72, h = z(x, y) + 0.32 + row * 0.6; f.beam(wood, [x - long / 2, w, h], [x + long / 2, w, h], 0.6, 0.56, shade(TIMBER, 0.85 + ((i + row) % 3) * 0.12)) } }
  trunks(-34, 1.4, 9, 4); trunks(-24, 1.8, 7, 3)
  for (let k = 0; k < 6; k++) f.box(boards, -17 + (k % 2) * 0.15, -11.5 + (k % 2) * 0.15, 0.4, 2.6, z(-14, 1.5) + 0.12 + k * 0.17, z(-14, 1.5) + 0.25 + k * 0.17, shade(FRESH, 0.92 + (k % 3) * 0.05), true)
  const pit = z(-32, 20)
  for (const x of [-35.5, -30.5]) { for (const s of [-1, 1]) f.beam(wood, [x, 20.6 + s * 1, pit - 0.2], [x, 20.6 + s * 0.25, pit + 1.9], 0.17, 0.17, TIMBER) ; f.beam(wood, [x, 19.7, pit + 1.85], [x, 21.5, pit + 1.85], 0.18, 0.18, TIMBER) }
  f.beam(wood, [-36.8, 20.6, pit + 2.15], [-29.2, 20.6, pit + 2.15], 0.46, 0.46, FRESH); f.beam(sink.get('metal', 'detail', at), [-32.6, 20.6, pit + 0.7], [-32.6, 20.6, pit + 3.4], 0.03, 0.22, IRON)
  // Sheer legs that lift the timbers, and a pot of tar.
  const top: V3 = [-7.5, -10, big(-7) + 11.5]
  for (const s of [-1, 1]) f.beam(wood, [-3.6, -10 + s * 6.2, z(-3.6, -10 + s * 6.2) - 0.2], top, 0.34, 0.34, TIMBER)
  f.beam(wood, [-36.5, -10, z(-36.5, -10) + 0.3], top, 0.07, 0.07, [198, 178, 134]); f.beam(wood, top, [-7.5, -10, big(-7) + 6.6], 0.07, 0.07, [198, 178, 134]); f.beam(wood, [-9.6, -10, big(-7) + 6.4], [-5.4, -10, big(-7) + 6.5], 0.32, 0.32, FRESH)
  const pot = f.pt(-5, 2), pz = z(-5, 2)
  frustum(dirt, pot, 1, pz - 0.2, 0.85, pz + 0.35, 9, [120, 112, 102]); frustum(sink.get('metal', 'base', pot), pot, 0.5, pz + 0.35, 0.66, pz + 1.05, 10, IRON); disc(sink.get('metal', 'base', pot), pot, 0.6, pz + 0.98, 10, TAR)
}

/** Points of a round wall that no other round of the fort covers. */
function outside(at: Pt, r: number, others: readonly { at: Pt; r: number }[], n: number, phase: number): [Pt, Pt][] {
  const ring = circle(at, r, n, phase)
  return ring.flatMap((p, i): [Pt, Pt][] => { const q = ring[(i + 1) % n]!, m: Pt = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; return others.some(o => dist(o.at, m) < o.r - 0.35) ? [] : [[p, q]] })
}

/** A low fort against guns with guns: six round bastions about a drum. */
function fort(at: Pt, out: Pt, radius: number, ground: Ground, o: StyleOptions, sink: MeshSink, arms: Arms): void {
  const c = stoneColours(o, arms), stone = sink.get('masonry', 'base', at), trim = sink.get('masonry', 'detail', at), wood = sink.get('timber', 'detail', at), metal = sink.get('metal', 'detail', at)
  const edge = circle(at, radius + 2, 24)
  if (!edge.every(p => ground.contains(...p))) return
  const { min, max } = ground.range(edge), wet = min < WATER_LEVEL, level = Math.max(max, WATER_LEVEL + 1.3), foot = min - 1, f = new Frame(at, out)
  if (wet) { frustum(stone, at, radius + 4.4, foot, radius + 2.6, level, 28, shade(c.stone, 0.72)); disc(sink.get('paving', 'base', at), at, radius + 2.6, level + 0.01, 28, shade(c.stone, 0.95)) }
  const start = Math.atan2(out[1], out[0]) + Math.PI / 6, petal = radius * 0.43, wall = level + Math.min(7, 3.6 + radius * 0.13), lip = wall + 1.05, n = 18
  // The door is in the gap between two bastions.
  const petals = Array.from({ length: 6 }, (_, i) => { const a = start + (i * Math.PI) / 3; return { at: add(at, scale([Math.cos(a), Math.sin(a)], radius - petal)), r: petal } }), core = { at, r: radius * 0.74 }, rounds = [...petals, core]
  rounds.forEach((p, i) => {
    const others = rounds.filter(q => q !== p), sides = i < 6 ? n : 30, phase = i < 6 ? start : 0, base = p.r + 0.9
    frustum(stone, p.at, base, foot, p.r, level + 2.4, sides, c.base, phase); frustum(stone, p.at, p.r, level + 2.4, p.r, wall, sides, c.stone, phase)
    disc(sink.get('paving', 'base', p.at), p.at, p.r - 0.5, wall + 0.01 * (i + 1), sides, c.walk, phase)
    outside(p.at, p.r, others, sides, phase).forEach(([a, b], k) => {
      // A thick rounded parapet with openings for the guns.
      const inn = (q: Pt, d: number): Pt => add(q, scale(unit(sub(p.at, q)), d)), gun = i < 6 && k % 3 === 1, top = gun ? wall + 0.35 : lip
      trim.prism([inn(a, -0.18), inn(b, -0.18), inn(b, 0.1), inn(a, 0.1)], wall - 0.35, wall - 0.05, c.trim, { top: true, bottom: true })
      stone.prism([a, b, inn(b, 1.15), inn(a, 1.15)], wall - 0.02, top, c.stone, { top: true })
      if (!gun) return
      const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], g = new Frame(m, unit(sub(m, p.at))), z = wall + 0.01 * (i + 1)
      for (const s of [-1, 1]) { g.box(wood, -2.9, -1.4, s * 0.36 - 0.07, s * 0.36 + 0.07, z + 0.12, z + 0.62, TIMBER_DARK); for (const x of [-2.7, -1.6]) g.box(wood, x - 0.17, x + 0.17, s * 0.5 - 0.05, s * 0.5 + 0.05, z, z + 0.34, TIMBER, true) }
      g.beam(metal, [-3, 0, z + 0.72], [0.15, 0, z + 0.82], 0.3, 0.3, IRON); g.beam(metal, [-0.05, 0, z + 0.82], [0.25, 0, z + 0.83], 0.38, 0.38, IRON)
    })
    // Low openings for more guns.
    if (i < 6) { const a = start + (i * Math.PI) / 3; for (const s of [-0.75, 0, 0.75]) { const d: Pt = [Math.cos(a + s), Math.sin(a + s)], g = new Frame(add(p.at, scale(d, p.r)), d), z = level + 2.7; g.box(trim, -0.5, 0.1, -0.62, 0.62, z, z + 1.05, c.trim, true); g.box(trim, -0.5, 0.13, -0.38, 0.38, z + 0.2, z + 0.82, VOID, true) } }
  })
  // The door in its frame, up a ramp when the ground is low.
  const face = core.r + 0.9
  f.box(trim, face - 2.6, face + 0.35, -1.9, 1.9, level - 0.4, level + 4, c.trim); f.box(wood, face - 1, face + 0.43, -1.25, 1.25, level, level + 2.9, TIMBER)
  for (let i = -1; i <= 1; i++) f.box(metal, face, face + 0.48, -1.2, 1.2, level + 1.4 + i * 0.95, level + 1.52 + i * 0.95, IRON, true)
  const near = ground.height(...f.pt(face + 5, 0))
  if (!wet && near < level - 0.3) f.beam(sink.get('planks', 'base', at), [face + 0.2, 0, level - 0.05], [face + 6, 0, ground.height(...f.pt(face + 6, 0)) + 0.05], 2.6, 0.18, PLANK)
  buildTower(sink, ground, { at, radius: radius * 0.34, top: wall + 5.6, roof: 'open', battlements: teethOf(o) || 'square', sides: 20, flare: 0.3, phase: 0, flag: true }, c)
}

/** A heavy chain between two banks, hanging to the water, on floats. */
function chain(line: readonly Pt[], towers: readonly boolean[], city: City, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  if (!line.every(p => ground.contains(p[0] - 8, p[1] - 8) && ground.contains(p[0] + 8, p[1] + 8))) return
  const c = stoneColours(o, armsOf(city)), [a, b] = [line[0]!, line.at(-1)!], d = unit(sub(b, a)), long = dist(a, b), high = WATER_LEVEL + 4.2
  const ends = [a, b].map((p, i) => {
    const to: Pt = i ? [-d[0], -d[1]] : d
    if (!towers[i]) return { from: add(p, scale(to, (city.given?.moles ?? []).some(m => m.pts.some(q => dist(q, p) < 1)) ? 4.2 : 0.2)), z: WATER_LEVEL + 2.1 }
    const base = Math.max(ground.height(...p), WATER_LEVEL + 1), trim = sink.get('masonry', 'detail', p), f = new Frame(p, to)
    buildTower(sink, ground, { at: p, radius: 4, top: base + 11, roof: o.walls.towerRoof, battlements: teethOf(o), sides: 12, flare: 1.1, phase: Math.atan2(to[1], to[0]) + Math.PI / 12, flag: true }, c)
    // Where the chain goes in to its windlass, and the door on the land side.
    f.box(trim, 3, 4.35, -0.95, 0.95, high - 0.9, high + 1.1, c.trim, true); f.box(trim, 3, 4.4, -0.55, 0.55, high - 0.5, high + 0.6, VOID, true)
    const back = new Frame(p, [-to[0], -to[1]]), z = Math.max(base, ground.height(...back.pt(5.4, 0))); back.box(trim, 3, 4.9, -1, 1, z - 0.6, z + 2.7, c.trim); back.box(sink.get('timber', 'detail', p), 3.2, 4.98, -0.65, 0.65, z, z + 2.2, TIMBER)
    return { from: add(p, scale(to, 4.2)), z: high }
  })
  const [s, e] = ends as [typeof ends[0], typeof ends[0]], way = dist(s.from, e.from), low = WATER_LEVEL + 0.95, n = Math.max(12, Math.round(way / 1.15)), rust = mix(IRON, [96, 66, 48], 0.45)
  /** It hangs steeply from its ends and then lies on the floats. */
  const at = (t: number): V3 => { const x = t * way, drop = Math.min(24, way / 2), z = Math.max(low, x < way / 2 ? low + (s.z - low) * Math.max(0, 1 - x / drop) ** 2.2 : low + (e.z - low) * Math.max(0, 1 - (way - x) / drop) ** 2.2); return [s.from[0] + (e.from[0] - s.from[0]) * t, s.from[1] + (e.from[1] - s.from[1]) * t, z] }
  if (!o.watch.chains) {
    // Let down, it lies on the bed; only its ends go into the water, and the floats are moored beside one of them.
    for (const [k, { from, z }] of ends.entries()) {
      const f = new Frame(from, k ? [-d[0], -d[1]] : d), links = Math.ceil((z - WATER_LEVEL + 1.6) / 0.9), metal = sink.get('metal', 'base', from), hang = (i: number): V3 => [Math.min(1.1, i * 0.4), 0, z - i * 0.9]
      for (let i = 0; i < links; i++) f.beam(metal, hang(i), hang(i + 1), i % 2 ? 0.44 : 0.15, i % 2 ? 0.15 : 0.44, shade(rust, i % 2 ? 1 : 0.86))
    }
    const f = new Frame(s.from, d), wood = sink.get('timber', 'base', s.from), rope = sink.get('timber', 'detail', s.from), rows = Math.min(9, Math.max(2, Math.floor((long - 38) / 13) + 1))
    let near = 3
    while (near < long / 2 && ground.height(...f.pt(near, 3)) > WATER_LEVEL - 0.6) near += 1
    for (let r = 0; r < rows; r++) for (const k of [-0.55, 0, 0.55]) f.beam(wood, [near + 1 + r * 1.9 + k, 0.8, WATER_LEVEL + 0.3], [near + 1 + r * 1.9 + k, 5.6, WATER_LEVEL + 0.3], 0.54, 1, shade(TIMBER, 0.85 + Math.abs(k) * 0.3))
    f.beam(rope, [0.2, 1, WATER_LEVEL + 1.4], [near + 0.4, 1.6, WATER_LEVEL + 0.85], 0.09, 0.09, [198, 178, 134])
    return
  }
  for (let i = 0; i < n; i++) { const p = at(i / n), q = at((i + 1) / n), metal = sink.get('metal', 'base', [p[0], p[1]]); metal.beam(p, q, i % 2 ? 0.44 : 0.15, i % 2 ? 0.15 : 0.44, shade(rust, i % 2 ? 1 : 0.86)) }
  for (let x = 20; x < long - 18; x += 13) { const m = at(x / way), f = new Frame([m[0], m[1]], d), wood = sink.get('timber', 'base', f.at); for (const k of [-0.55, 0, 0.55]) f.beam(wood, [k, -2.4, WATER_LEVEL + 0.3], [k, 2.4, WATER_LEVEL + 0.3], 0.54, 1, shade(TIMBER, 0.85 + Math.abs(k) * 0.3)) }
}
