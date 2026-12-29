import { INKS, piecesOf, SHIELD } from '../../core/arms.ts'
import type { Gate } from '../../core/city.ts'
import { type Pt } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'
import { GLASS_LIT, shade, type MeshSink, type V3 } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import { Frame } from './frame.ts'
import { IRON, TIMBER, TIMBER_DARK, VOID, type WallColours } from './palette.ts'
import { lookAt, type TowerLook } from '../../core/site.ts'
import { buildTower, tooth, window } from './tower.ts'
import { SQUARE, teethOf, towerSides, type WallShape } from './walls.ts'

/** Centres of the flanking towers lie `flank` metres to both sides of the road axis. */
export function gatePlan(g: Gate, radius: number): { frame: Frame; half: number; flank: number } {
  const half = g.roadWidth / 2 + 0.35
  return { frame: new Frame(g.pos, g.dir), half, flank: half + radius + 0.15 }
}

const DEPTH = 8, SPRING = 3.7, ARCH = 9

export function buildGate(sink: MeshSink, ground: Ground, g: Gate, s: WallShape, o: StyleOptions, c: WallColours, looks?: readonly TowerLook[]): void {
  const { frame: f, half, flank } = gatePlan(g, s.gateRadius), at = g.pos, front = DEPTH / 2, w = half + 2.6
  const stone = sink.get('masonry', 'base', at), trim = sink.get('masonry', 'detail', at), wood = sink.get('planks', 'detail', at), iron = sink.get('metal', 'detail', at)
  const area = ground.range([f.pt(-front, -half), f.pt(front, -half), f.pt(front, half), f.pt(-front, half)])
  const road = Math.max(area.max, ground.height(...at)), foot = ground.range([f.pt(-front, -w), f.pt(front, -w), f.pt(front, w), f.pt(-front, w)]).min - 0.8
  const spring = road + SPRING, rise = half * 0.58, crown = spring + rise, floor = Math.max(road + s.height + 0.6, crown + 1.4)
  const sides = towerSides(o), roofed = o.walls.towerRoof !== 'dome' && o.walls.towerRoof !== 'open', top = roofed ? floor + 2.6 : floor

  // The towers are round and cover only a part of the sides.
  for (const side of [-1, 1]) { const wall: V3[] = [[front, side * w, foot], [-front, side * w, foot], [-front, side * w, top], [front, side * w, top]]; f.poly(stone, side > 0 ? wall : wall.reverse(), shade(c.stone, 0.96)) }
  for (const side of ([-1, 1] as const).filter(s => !g.bare?.includes(s))) { const at = f.pt(1, side * flank), own = lookAt(looks, at); buildTower(sink, ground, {
    at, radius: s.gateRadius * (sides === 4 ? SQUARE : 1), ...(o.walls.towerPlan === 'tapered' ? { tapered: true } : {}), top: Math.max(road + s.towerHeight * 0.98 * (own?.height ?? 1), floor + (roofed ? 3.2 : 2)), roof: own?.roof ?? o.walls.towerRoof,
    battlements: teethOf(o), sides, flare: 0.3, phase: Math.atan2(f.dir[1], f.dir[0]) + Math.PI / sides, flag: side > 0,
  }, own?.pitch ? { ...c, pitch: own.pitch } : c) }

  const arch = Array.from({ length: ARCH + 1 }, (_, i): Pt => [-half * Math.cos((Math.PI * i) / ARCH), spring + rise * Math.sin((Math.PI * i) / ARCH)])
  const hole: Pt[] = [[-half, foot], ...arch, [half, foot]], outline: Pt[] = [[-w, foot], ...hole, [w, foot], [w, top], [-w, top]]
  const face = (pts: readonly Pt[], x: number, out: 1 | -1): V3[] => { const v = pts.map(([y, z]): V3 => [x, y, z]); return out > 0 ? v : v.reverse() }
  for (const out of [1, -1] as const) f.poly(stone, face(outline, out * front, out), c.stone)
  for (let i = 0; i + 1 < hole.length; i++) {
    const [y0, z0] = hole[i]!, [y1, z1] = hole[i + 1]!
    f.poly(stone, [[-front, y0, z0], [-front, y1, z1], [front, y1, z1], [front, y0, z0]], shade(c.stone, 0.86))
  }
  // Voussoirs and the string course stand proud of both faces.
  for (const out of [1, -1] as const) {
    for (let i = 0; i < ARCH; i++) {
      const wide = (p: Pt): Pt => [p[0] * 1.13, spring + (p[1] - spring) * 1.22 + 0.02], [p, q] = [arch[i]!, arch[i + 1]!]
      const v = shade(c.trim, i % 2 ? 0.94 : 1.03), x = out * (front + 0.12)
      f.poly(trim, face([p, q, wide(q), wide(p)], x, out), v)
      const [a, b] = [wide(p), wide(q)], rim: V3[] = [[out * front, a[0], a[1]], [x, a[0], a[1]], [x, b[0], b[1]], [out * front, b[0], b[1]]]
      f.poly(trim, out > 0 ? rim : rim.reverse(), v)
    }
    const x = [out * (front - 0.05), out * (front + 0.22)].sort((a, b) => a - b) as [number, number]
    f.box(trim, x[0], x[1], -half - 0.4, half + 0.4, floor - 0.35, floor, c.trim, true)
  }

  if (roofed) {
    const e = 0.7, ridge = front * 1.35, x = front + e, hip = w * 0.45, roof = sink.get(c.cover, 'base', at), z = top - 0.25
    const peak = top + ridge, [a, b, cc, d]: V3[] = [[-x, -w, z], [x, -w, z], [x, w, z], [-x, w, z]] as [V3, V3, V3, V3], r0: V3 = [0, -hip, peak], r1: V3 = [0, hip, peak]
    for (const p of [[b!, cc!, r1, r0], [d!, a!, r0, r1], [a!, b!, r0], [cc!, d!, r1]]) f.poly(roof, p, c.roof)
    f.poly(sink.get('timber', 'base', at), [d!, cc!, b!, a!], TIMBER_DARK)
    for (const out of [1, -1]) for (const y of [-2.7, 0, 2.7]) {
      const p = { p: f.pt(out * front, y), n: [f.dir[0] * out, f.dir[1] * out] as Pt }
      window(trim, p, floor + 0.3, 1.25, 1.7, c.trim, 0.04)
      window(sink.get('glass', 'detail', at), p, floor + 0.45, 0.85, 1.35, GLASS_LIT, 0.08)
    }
  } else {
    f.poly(stone, [[-front, -w, floor], [front, -w, floor], [front, w, floor], [-front, w, floor]], c.walk)
    for (const out of [1, -1]) {
      const [x0, x1] = [out * front, out * (front - 0.55)].sort((a, b) => a - b) as [number, number]
      f.box(stone, x0, x1, -w, w, floor - 0.05, floor + 0.95, c.stone)
      const teeth = teethOf(o)
      if (teeth) for (let y = -half + 0.2; y < half; y += 2.55) tooth(stone, [f.pt(x0, y), f.pt(x1, y), f.pt(x1, y + 1.4), f.pt(x0, y + 1.4)], floor + 0.9, floor + 1.9, c.stone, teeth)
    }
  }

  // Raised portcullis: only its teeth show under the crown.
  for (let y = -half + 0.55; y < half; y += 0.8) {
    const up = spring + rise * Math.sqrt(Math.max(0, 1 - (y / half) ** 2)) + 0.1
    if (up > road + 5) f.box(iron, front - 1.6, front - 1.44, y - 0.08, y + 0.08, road + 4.75, up, IRON, true)
  }
  f.box(iron, front - 1.62, front - 1.42, -half * 0.8, half * 0.8, road + 5.1, road + 5.26, IRON, true)
  for (const side of [-1, 1] as const) {
    const y0 = side > 0 ? half - 0.2 : -half + 0.04
    f.box(wood, -front + 0.3, -front + 4.1, y0, y0 + 0.16, foot + 0.8, spring + 0.1, TIMBER)
    if (!g.bare?.includes(side)) { const banner = f.pt(1, side * flank), r = s.gateRadius * Math.cos(Math.PI / sides) + 0.26, b = new Frame(banner, f.dir), z = floor - 0.6
    piecesOf(c.arms, [[-0.75, -4.2], [0, -3.5], [0.75, -4.2], [0.75, 0], [-0.75, 0]]).forEach((q, i) => b.poly(sink.get('plaster', 'detail', at), q.pts.map(([y, h]) => [r + i * 0.006, y, z + h] as const), INKS[q.colour]))
    b.box(sink.get('timber', 'detail', at), r - 0.3, r + 0.1, -0.95, 0.95, z - 0.02, z + 0.14, TIMBER_DARK, true) }
    const lamp = side * (half + 0.55), glow = sink.get('glass', 'detail', at)
    f.box(iron, front, front + 0.75, lamp - 0.05, lamp + 0.05, spring + 0.5, spring + 0.6, IRON, true)
    f.box(glow, front + 0.42, front + 0.78, lamp - 0.18, lamp + 0.18, spring - 0.05, spring + 0.5, GLASS_LIT, true)
  }
  // Shield above the arch.
  const x = front + 0.14, z = crown + (floor - 0.35 - crown) / 2 + 0.25, k = Math.min(1.1, (floor - crown) * 0.42)
  if (k > 0.45) {
    f.poly(trim, [[x, -0.95 * k, z + k], [x, -0.9 * k, z - 0.2 * k], [x, 0, z - 1.25 * k], [x, 0.9 * k, z - 0.2 * k], [x, 0.95 * k, z + k]], VOID)
    piecesOf(c.arms, SHIELD).forEach((q, i) => f.poly(sink.get('plaster', 'detail', at), q.pts.map(([y, h]) => [x + 0.04 + i * 0.006, y * 1.6 * k, z + (h - 0.03) * 1.6 * k] as const), INKS[q.colour]))
  }
}
