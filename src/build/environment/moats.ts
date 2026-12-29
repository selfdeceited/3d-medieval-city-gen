import type { Bridge, City } from '../../core/city.ts'
import { dist, dot, lineDistance, sub, unit, type Pt } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'
import { shade, type MeshSink, type V3 } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import { Frame } from './frame.ts'
import { IRON, TIMBER, TIMBER_DARK, stoneColours } from './palette.ts'

/** Dams between the levels of a ditch, and the bridges over it. */
export function buildMoats(city: City, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  for (const b of city.bridges) if (b.kind === 'draw' && b.path.every(p => ground.contains(...p))) drawBridge(b, ground, o, sink)
  const c = stoneColours(o)
  culverts(city, ground, c, sink)
  const all = ground.cuts?.reaches ?? []
  for (const r of all) for (const i of [0, 1] as const) {
    // Between two pieces of one ditch the dam belongs to the second one.
    if (!r.dams[i] || i && all.some(o => o !== r && o.dams[0] && dist(o.pts[0]!, r.pts.at(-1)!) < 0.5) || i && dist(r.pts[0]!, r.pts.at(-1)!) < 0.5 && r.dams[0]) continue
    const at = r.pts.at(i ? -1 : 0)!, next = r.pts.at(i ? -2 : 1)!, f = new Frame(at, sub(next, at)), stone = sink.get('masonry', 'base', at), trim = sink.get('masonry', 'detail', at), banks = [-1, 0, 1].map(s => ground.bare(...f.pt(0, s * r.half))), low = Math.min(...banks), top = Math.min(low - 0.15, Math.max(low - 0.6, (r.water ?? low - 1) + 0.6))
    f.box(stone, -0.75, 0.75, -r.half - 0.4, r.half + 0.4, low - 5.6, top, c.stone); f.box(trim, -0.9, 0.9, -r.half - 0.4, r.half + 0.4, top - 0.02, top + 0.2, c.trim, true)
    // The sluice.
    const wood = sink.get('planks', 'detail', at)
    for (const y of [-1, 1]) f.box(trim, -0.95, 0.95, y - 0.25, y + 0.25, low - 3, top + 1.1, c.trim)
    f.box(wood, -0.12, 0.12, -0.8, 0.8, top, top + 0.8, TIMBER_DARK, true); f.beam(sink.get('timber', 'detail', at), [0, -1.2, top + 1.2], [0, 1.2, top + 1.2], 0.2, 0.2, TIMBER)
  }
}

/** The ditch of a castle that ends at the wall of the town is joined with the one outside by a vaulted drain: its two mouths. */
function culverts(city: City, ground: Ground, c: ReturnType<typeof stoneColours>, sink: MeshSink): void {
  const all = (city.given?.moats ?? []).map(m => ({ ...m, closed: dist(m.pts[0]!, m.pts.at(-1)!) < 0.5 })), walls = city.circuits.filter(w => w.role === 'city').flatMap(w => w.spans)
  for (const m of all) if (!m.closed) for (const end of [m.pts[0]!, m.pts.at(-1)!]) {
    const others = all.filter(o => o !== m)
    // An end that runs into another ditch is open.
    if (others.some(o => lineDistance(end, o.pts) < (o.width + m.width) / 2)) continue
    const far = others.map(o => ({ o, at: nearestOn(end, o.pts) })).filter(q => { const d = dist(q.at, end); return d < 48 && walls.some(([a, b]) => cross(end, q.at, a, b)) }).sort((a, b) => dist(a.at, end) - dist(b.at, end))[0]
    if (!far) continue
    const to = unit(sub(far.at, end)), mouth = (at: Pt, dir: Pt, half: number) => {
      const f = new Frame(at, dir), z = ground.bare(...f.pt(1.2, 0)), low = z - 5, stone = sink.get('masonry', 'base', at), trim = sink.get('masonry', 'detail', at), iron = sink.get('metal', 'detail', at)
      if (!ground.contains(...at)) return
      // The face stands across the end of the ditch; the vault is a dark niche with a grate.
      for (const s of [-1, 1]) f.box(stone, 0, 1.6, Math.min(s * 1.5, s * half), Math.max(s * 1.5, s * half), low, z + 0.5, c.stone)
      f.box(stone, 0, 1.6, -1.5, 1.5, z - 0.75, z + 0.5, c.stone, true)
      f.box(trim, -0.12, 1.75, -half - 0.1, half + 0.1, z + 0.5, z + 0.75, c.trim, true)
      f.box(stone, 1.1, 1.5, -1.5, 1.5, low, z - 0.7, [26, 25, 26])
      for (let i = 0; i < 7; i++) { const t0 = Math.PI * (i / 7), t1 = Math.PI * ((i + 1) / 7), r0 = 1.5, r1 = 1.95, h = z - 2.15, q = (t: number, r: number): V3 => [-0.08, Math.cos(t) * r, h + Math.sin(t) * r]; f.poly(trim, [q(t0, r0), q(t0, r1), q(t1, r1), q(t1, r0)].reverse(), shade(c.trim, i % 2 ? 1 : 0.9)) }
      for (const y of [-1.1, -0.55, 0, 0.55, 1.1]) f.box(iron, 0.35, 0.45, y - 0.05, y + 0.05, low, z - 0.7, IRON)
    }
    mouth([end[0] + to[0] * m.width * 0.28, end[1] + to[1] * m.width * 0.28], to, m.width * 0.42)
    mouth([far.at[0] - to[0] * far.o.width * 0.3, far.at[1] - to[1] * far.o.width * 0.3], [-to[0], -to[1]], 3.4)
  }
}
const nearestOn = (p: Pt, line: readonly Pt[]): Pt => { let best: Pt = line[0]!; for (let i = 1; i < line.length; i++) { const a = line[i - 1]!, d = sub(line[i]!, a), l = dot(d, d), t = l ? Math.max(0, Math.min(1, dot(sub(p, a), d) / l)) : 0, q: Pt = [a[0] + d[0] * t, a[1] + d[1] * t]; if (dist(p, q) < dist(p, best)) best = q } return best }
const cross = (a: Pt, b: Pt, c: Pt, d: Pt): boolean => { const s = (p: Pt, q: Pt, r: Pt) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0 }

/** A wooden deck on a stone pier, and before the gate a leaf that hangs on two balance beams. The path begins outside. */
function drawBridge(b: Bridge, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  const [p, q] = [b.path[0]!, b.path.at(-1)!], L = dist(p, q), f = new Frame(p, unit(sub(q, p))), c = stoneColours(o), mid = f.pt(L / 2, 0), half = b.width / 2, LEAF = Math.min(5.2, L * 0.42), hinge = L - 0.9, tip = hinge - LEAF
  const stone = sink.get('masonry', 'base', mid), trim = sink.get('masonry', 'detail', mid), planks = sink.get('planks', 'base', mid), wood = sink.get('timber', 'base', mid), iron = sink.get('metal', 'detail', mid)
  const z0 = ground.height(...p) + 0.12, z1 = ground.height(...q) + 0.12, deck = (x: number) => z0 + ((z1 - z0) * Math.max(0, Math.min(L, x))) / L, bed = Math.min(...[0.3, 0.5, 0.7].map(t => ground.height(...f.pt(L * t, 0)))) - 0.8
  // Abutments, and piers with cutwaters under the fixed part and under the tip of the leaf.
  const RUN = 1.7
  for (const [x0, x1] of [[-0.6, 0.9], [hinge, L + 0.6]] as const) { f.box(stone, x0, x1, -half - 0.6, half + 0.6, bed, deck((x0 + x1) / 2) - 0.02, c.stone) }
  for (const [x0, x1] of [[-0.6 - RUN, -0.6], [L + 0.6, L + 0.6 + RUN]] as const) f.poly(sink.get('paving', 'base', mid), x0 < 0 ? [[x0, -half, z0 - 0.16], [x1, -half, z0 - 0.02], [x1, half, z0 - 0.02], [x0, half, z0 - 0.16]] : [[x0, -half, z1 - 0.02], [x1, -half, z1 - 0.16], [x1, half, z1 - 0.16], [x0, half, z1 - 0.02]], c.stone)
  for (const x of tip > 7.5 ? [tip * 0.5, tip] : [tip]) {
    const z = deck(x) - 0.42
    stone.prism([f.pt(x - 0.7, -half - 0.2), f.pt(x, -half - 1.2), f.pt(x + 0.7, -half - 0.2), f.pt(x + 0.7, half + 0.2), f.pt(x, half + 1.2), f.pt(x - 0.7, half + 0.2)], bed, z, c.stone, { top: true })
    f.box(trim, x - 0.82, x + 0.82, -half - 0.3, half + 0.3, z - 0.24, z, c.trim, true)
  }
  const flat = (x0: number, x1: number, dark: number) => {
    const n = Math.max(1, Math.round((x1 - x0) / 0.42))
    for (let i = 0; i < n; i++) { const a = x0 + ((x1 - x0) * i) / n, e = a + (x1 - x0) / n - 0.02, z = deck((a + e) / 2); f.box(planks, a, e, -half, half, z - 0.12, z, shade(TIMBER, dark * (i % 3 === 0 ? 1.12 : i % 3 === 1 ? 1.24 : 1.18)), true) }
    for (const y of [-half + 0.25, 0, half - 0.25]) f.beam(wood, [x0, y, deck(x0) - 0.28], [x1, y, deck(x1) - 0.28], 0.28, 0.3, TIMBER_DARK)
  }
  const up = o.watch.bridges, dh = deck(hinge)
  flat(0.5, tip - 0.04, 1)
  if (!up) flat(tip + 0.04, hinge + 0.3, 0.86)
  else {
    // The leaf stands on its edge before the gate.
    const n = Math.max(1, Math.round(LEAF / 0.42))
    for (let i = 0; i < n; i++) { const z = dh + (LEAF * (i + 0.5)) / n; f.beam(planks, [hinge - 0.06, -half, z], [hinge - 0.06, half, z], 0.12, LEAF / n - 0.02, shade(TIMBER, 0.86 * (i % 3 === 0 ? 1.12 : i % 3 === 1 ? 1.24 : 1.18))) }
    for (const y of [-half + 0.25, 0, half - 0.25]) f.beam(wood, [hinge - 0.28, y, dh], [hinge - 0.28, y, dh + LEAF], 0.28, 0.3, TIMBER_DARK)
    f.box(planks, hinge, hinge + 0.3, -half, half, dh - 0.12, dh, TIMBER, true)
  }
  for (const s of [-1, 1]) {
    const y = s * (half - 0.1), n = Math.max(1, Math.round(tip / 2.1))
    for (let i = 0; i <= n; i++) { const x = 0.2 + ((tip - 0.4) * i) / n; f.box(wood, x - 0.09, x + 0.09, y - 0.09, y + 0.09, deck(x) - 0.3, deck(x) + 1.1, TIMBER) }
    for (const h of [0.55, 1.06]) f.beam(wood, [0.1, y, deck(0) + h], [tip - 0.1, y, deck(tip) + h], 0.1, 0.13, TIMBER)
    // The frame with its balance beam, struts and chains.
    const post = s * (half + 0.32), top = deck(hinge) + 5.3
    f.box(wood, hinge + 0.05, hinge + 0.45, post - 0.2, post + 0.2, deck(hinge) - 0.5, top, TIMBER_DARK)
    f.beam(wood, [hinge + 0.25, post, top - 1.5], [hinge + 0.25, post - s * 1.4, top - 0.1], 0.18, 0.18, TIMBER_DARK)
    const arm = hinge - tip - 0.05, turn = up ? 1.2 : 0.13, end = (l: number): V3 => [hinge + 0.25 - Math.cos(turn) * l, post - s * 0.75, top + 0.32 + Math.sin(turn) * l]
    if (up) { f.beam(wood, end(-2.35), end(arm), 0.3, 0.36, TIMBER); f.beam(iron, end(arm - 0.15), [hinge - 0.2, s * (half - 0.3), dh + LEAF - 0.1], 0.07, 0.07, IRON) }
    else {
      f.beam(wood, [hinge + 2.6, post - s * 0.75, top + 0.02], [tip + 0.3, post - s * 0.75, top + 0.62], 0.3, 0.36, TIMBER)
      f.beam(iron, [tip + 0.45, post - s * 0.75, top + 0.5], [tip + 0.3, s * (half - 0.3), deck(tip) + 0.05], 0.07, 0.07, IRON)
    }
  }
  const top = deck(hinge) + 5.3, v = (x: number, y: number, z: number): V3 => f.p(x, y, z)
  wood.beam(v(hinge + 0.25, -half - 0.7, top), v(hinge + 0.25, half + 0.7, top), 0.4, 0.42, TIMBER_DARK)
  // Stones at the far ends of the beams carry the weight of the leaf.
  if (up) { const x = hinge + 0.25 + Math.cos(1.2) * 2.2, z = top + 0.32 - Math.sin(1.2) * 2.2; f.box(wood, x - 0.25, x + 0.25, -half + 0.2, half - 0.2, z - 0.3, z + 0.2, TIMBER_DARK, true) } else f.box(wood, hinge + 2.1, hinge + 2.6, -half + 0.2, half - 0.2, top - 0.35, top + 0.15, TIMBER_DARK, true)
  for (const x of [-0.2, L + 0.2]) for (const s of [-1, 1]) { if (x > 1) continue; const at: Pt = f.pt(x, s * (half + 0.3)), z = ground.height(...at); trim.box(at, f.dir, 0.7, 0.7, z - 0.8, deck(x) + 1.3, c.stone, { top: true }) }
}
