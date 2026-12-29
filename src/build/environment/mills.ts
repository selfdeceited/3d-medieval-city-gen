import { plainly } from '../buildings/customs.ts'
import type { City } from '../../core/city.ts'
import { WATER_LEVEL, type Ground } from '../../core/ground.ts'
import { MeshSink, shade, type Rgb, type V3 } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import type { Pt } from '../../core/geom.ts'
import { Brush } from '../buildings/brush.ts'
import { building } from '../buildings/halls.ts'
import { drawHouse, houseStyle } from '../buildings/house.ts'
import { disc, Frame, frustum } from './frame.ts'
import { IRON, TIMBER, TIMBER_DARK, stoneColours } from './palette.ts'

/** Numbers that no house of the town has. */
const IDS = 90_000
const WET: Rgb = shade(TIMBER, 0.72), MOSS: Rgb = [92, 104, 62], SACK: Rgb = [206, 188, 146]

/** Water mills: a house on a stone foot in the water, with a great wheel at its side. */
export function buildMills(city: City, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  city.given?.mills?.forEach((m, i) => mill(m.at, m.out, i, ground, o, sink))
}

function mill(at: Pt, out: Pt, id: number, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  const f = new Frame(at, out), z = (x: number, y: number) => ground.height(...f.pt(x, y))
  if (![[-15, -8], [-15, 8], [9, -8], [9, 8]].every(([x, y]) => ground.contains(...f.pt(x!, y!)))) return
  // The foot goes out to where the water is deep enough for the wheel.
  let edge = 0.6
  while (edge < 4.4 && Math.max(z(edge + 1.2, -2), z(edge + 1.2, 0), z(edge + 1.2, 2)) > WATER_LEVEL - 0.75) edge += 0.4
  const c = stoneColours(o), stone = sink.get('masonry', 'base', at), wood = sink.get('timber', 'base', at), boards = sink.get('planks', 'base', at), detail = sink.get('timber', 'detail', at)
  const half = 4.3, back = edge - 11.2, land = Math.max(...[-half, 0, half].flatMap(y => [z(back, y), z(back + 4, y)])), top = Math.max(land + 0.12, WATER_LEVEL + 1.7), low = Math.min(z(edge, -half), z(edge, half), z(back, 0)) - 0.8
  f.box(stone, back, edge, -half, half, low, top, shade(c.stone, 0.84)); f.box(stone, back - 0.12, edge + 0.12, -half - 0.12, half + 0.12, top - 0.24, top, shade(c.stone, 1.02), true)
  for (const y of [-half, half]) f.box(stone, edge - 0.6, edge + 0.7, y - 0.55, y + 0.55, low, WATER_LEVEL + 0.8, shade(c.stone, 0.76))
  const ring = [f.pt(back + 0.25, -half + 0.2), f.pt(edge - 0.2, -half + 0.2), f.pt(edge - 0.2, half - 0.2), f.pt(back + 0.25, half - 0.2)]
  // Its own ground is the even top of the foot.
  const even = Object.assign(Object.create(ground) as Ground, { height: () => top - 0.02, range: () => ({ min: top - 0.02, max: top }) })
  drawHouse(building(IDS + id, ring, 3), even, houseStyle(plainly(o), 90), new Brush(sink, at), 'house', { floors: 2 })

  // The wheel turns along the stream, half a metre from the wall and three quarters of a metre deep.
  const R = 2.9, hub = WATER_LEVEL - 0.75 + R, x0 = edge + 0.75, x1 = x0 + 1.5, n = 16, on = (t: number, r: number, x: number): V3 => [x, Math.cos(t) * r, hub + Math.sin(t) * r]
  f.beam(wood, [edge - 1, 0, hub], [x1 + 0.9, 0, hub], 0.42, 0.42, TIMBER_DARK)
  const wheel = new MeshSink(), rim = wheel.get('timber', 'base', at), paddles = wheel.get('planks', 'base', at)
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.1, b = a + (Math.PI * 2) / n
    for (const x of [x0, x1]) { f.beam(rim, on(a, R - 0.22, x), on(b, R - 0.22, x), 0.14, 0.42, WET); if (i % 2 === 0) f.beam(rim, [x, 0, hub], on(a, R - 0.3, x), 0.13, 0.13, TIMBER) }
    // Boards that the water pushes.
    const p = [on(a, R - 0.62, x0), on(a, R - 0.62, x1), on(a, R + 0.12, x1), on(a, R + 0.12, x0)]
    f.poly(paddles, p, i % 5 === 0 ? MOSS : WET); f.poly(paddles, p.slice().reverse(), shade(WET, 0.85))
  }
  const [hx, hy] = f.pt((x0 + x1) / 2, 0), parts = wheel.finish()
  for (const { positions: p } of parts) for (let i = 0; i < p.length; i += 3) { p[i]! -= hx; p[i + 1]! -= hy; p[i + 2]! -= hub }
  // The corner of the foot and the paddles stir up the water.
  sink.piers.push({ from: f.pt(edge + 0.1, -half - 0.5), to: f.pt(edge + 0.1, half + 0.5), half: 0.7, stir: 1.7 }, { from: f.pt((x0 + x1) / 2, -1.3), to: f.pt((x0 + x1) / 2, 1.3), half: 0.75, stir: 1.8 })
  sink.wheels.push({ at: [hx, hy, hub], axis: f.dir, parts })
  // An outer stand holds the axle.
  for (const y of [-1.5, 1.5]) f.beam(wood, [x1 + 0.6, y, z(x1 + 0.6, y) - 0.4], [x1 + 0.6, 0, hub - 0.2], 0.3, 0.3, TIMBER_DARK)
  f.beam(sink.get('metal', 'detail', at), [x1 + 0.45, 0, hub], [x1 + 0.75, 0, hub], 0.56, 0.56, IRON)
  // Stakes and boards lead the stream under the wheel, and a gangway runs along the wall to them.
  for (let i = 0; i < 6; i++) { const x = x0 + 0.1 + i * 0.95, y = 4.6 + i * 0.95, foot = z(x, y); if (foot > WATER_LEVEL) continue; f.beam(wood, [x, y, foot - 0.4], [x, y, WATER_LEVEL + 0.75], 0.2, 0.2, TIMBER_DARK); if (i) f.beam(boards, [x - 0.95, y - 0.95, WATER_LEVEL + 0.1], [x, y, WATER_LEVEL + 0.1], 0.08, 0.7, WET) }
  const deck = Math.min(top - 0.1, hub + 0.2)
  f.box(boards, edge, edge + 0.62, -half - 1.6, -R - 0.35, deck - 0.1, deck, TIMBER, true)
  for (const y of [-half - 1.5, -R - 0.45]) { f.beam(detail, [edge + 0.56, y, deck - 0.1], [edge + 0.56, y, deck + 0.95], 0.09, 0.09, TIMBER_DARK); f.beam(detail, [edge, y, deck - 0.9], [edge + 0.5, y, deck - 0.1], 0.12, 0.12, TIMBER_DARK) }
  f.beam(detail, [edge + 0.56, -half - 1.5, deck + 0.92], [edge + 0.56, -R - 0.45, deck + 0.92], 0.08, 0.08, TIMBER_DARK)

  // Worn millstones lean against the wall, and flour waits for a cart.
  const m = sink.get('plaster', 'detail', at), g = (x: number, y: number) => z(x, y)
  for (const [i, y] of [half + 0.5, half + 0.85].entries()) { const x = back + 3.4 + i * 1.7, h = g(x, y), ringAt = (r: number, q: number): V3[] => Array.from({ length: 14 }, (_, k): V3 => { const t = (k / 14) * Math.PI * 2; return [x + Math.cos(t) * r, y + q - Math.sin(t) * 0.18, h + 0.62 + Math.sin(t) * r] }); const face = ringAt(0.64, 0.12), rear = ringAt(0.64, -0.1); f.poly(stone, face.slice().reverse(), [176, 170, 156]); f.poly(stone, rear, [150, 144, 132]); face.forEach((p, k) => { const q = (k + 1) % 14; f.poly(stone, [face[q]!, p, rear[k]!, rear[q]!].reverse(), [160, 154, 142]) }); f.poly(stone, ringAt(0.12, 0.13).reverse(), [60, 56, 50]) }
  for (const [x, y] of [[back - 0.9, 2.6], [back - 1.1, 3.3], [back - 0.6, 3.2]] as const) { const p = f.pt(x, y), h = g(x, y); frustum(m, p, 0.27, h, 0.34, h + 0.3, 7, SACK); frustum(m, p, 0.34, h + 0.3, 0.12, h + 0.72, 7, shade(SACK, 1.05)); disc(m, p, 0.12, h + 0.72, 7, SACK) }
}
