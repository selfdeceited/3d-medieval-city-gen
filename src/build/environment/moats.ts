import type { Bridge, City } from '../../core/city.ts'
import { dist, sub, unit, type Pt } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'
import { shade, type MeshSink, type V3 } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import { Frame } from './frame.ts'
import { IRON, TIMBER, TIMBER_DARK, wallColours } from './palette.ts'

/** Dams between the levels of a ditch, and the bridges over it. */
export function buildMoats(city: City, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  for (const b of city.bridges) if (b.kind === 'draw' && b.path.every(p => ground.contains(...p))) drawBridge(b, ground, o, sink)
  const c = wallColours(o)
  for (const r of ground.cuts?.reaches ?? []) if (r.dams[0]) {
    const at = r.pts[0]!, next = r.pts[1]!, f = new Frame(at, sub(next, at)), stone = sink.get('masonry', 'base', at), trim = sink.get('masonry', 'detail', at), banks = [-1, 0, 1].map(s => ground.bare(...f.pt(0, s * r.half))), low = Math.min(...banks), top = Math.min(low - 0.15, Math.max(low - 0.6, (r.water ?? low - 1) + 0.6))
    f.box(stone, -0.75, 0.75, -r.half - 0.4, r.half + 0.4, low - 5.6, top, c.stone); f.box(trim, -0.9, 0.9, -r.half - 0.4, r.half + 0.4, top - 0.02, top + 0.2, c.trim, true)
    // The sluice.
    const wood = sink.get('planks', 'detail', at)
    for (const y of [-1, 1]) f.box(trim, -0.95, 0.95, y - 0.25, y + 0.25, low - 3, top + 1.1, c.trim)
    f.box(wood, -0.12, 0.12, -0.8, 0.8, top, top + 0.8, TIMBER_DARK, true); f.beam(sink.get('timber', 'detail', at), [0, -1.2, top + 1.2], [0, 1.2, top + 1.2], 0.2, 0.2, TIMBER)
  }
}

/** A wooden deck on a stone pier, and before the gate a leaf that hangs on two balance beams. The path begins outside. */
function drawBridge(b: Bridge, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  const [p, q] = [b.path[0]!, b.path.at(-1)!], L = dist(p, q), f = new Frame(p, unit(sub(q, p))), c = wallColours(o), mid = f.pt(L / 2, 0), half = b.width / 2, LEAF = Math.min(5.2, L * 0.42), hinge = L - 0.9, tip = hinge - LEAF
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
