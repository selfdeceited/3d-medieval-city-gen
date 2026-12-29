import type { WaterGate } from '../../core/city.ts'
import { dist, lerp, outward, type Pt } from '../../core/geom.ts'
import { BED_LEVEL, WATER_LEVEL, type Ground } from '../../core/ground.ts'
import { shade, type MeshSink, type Rgb, type V3 } from '../../core/mesh.ts'
import { Frame } from './frame.ts'
import type { Merlon } from '../../core/options.ts'
import { tooth } from './tower.ts'
import { IRON, TIMBER, type WallColours } from './palette.ts'
import type { WallShape } from './walls.ts'

/** Usual width of an arch and of a pier between two arches. */
const OPEN = 10, PIER = 2.4, ROUND = 10

/** The wall steps over a river on arches with gratings, or a chain of floating logs closes the river between two towers. */
export function buildWaterGate(sink: MeshSink, all: MeshSink, ground: Ground, g: WaterGate, hidden: readonly [number, number], s: WallShape, battlements: Merlon | false, wood: boolean, c: WallColours): void {
  if (!g.arches) { boom(all, ground, g, hidden); return }
  const { a, b, width } = g, long = dist(a, b), f = new Frame(lerp(a, b, 0.5), outward(a, b)), half = s.thickness / 2, side = Math.sign((b[0] - a[0]) * -f.dir[1] + (b[1] - a[1]) * f.dir[0]) || 1
  const at = f.at, stone = sink.get('masonry', 'base', at), trim = sink.get('masonry', 'detail', at), iron = all.get('metal', 'detail', at)
  /** Height of the walk; it leads evenly from one tower to the other. */
  const ends = [a, b].map(p => ground.height(...p) + s.height - 1.1) as [number, number], walk = (y: number) => ends[0] + (ends[1] - ends[0]) * Math.max(0, Math.min(1, (y * side) / long + 0.5))
  const foot = BED_LEVEL - 0.6, e = long / 2, wet = Math.min(width, long - 4), n = Math.max(1, Math.round(wet / (OPEN + PIER))), open = (wet - (n - 1) * PIER) / n, spring = WATER_LEVEL + (wood ? 3.2 : 0.9)
  const arches = Array.from({ length: n }, (_, i) => {
    const m = -wet / 2 + open / 2 + i * (open + PIER), rise = Math.max(0.8, Math.min(open * 0.46, walk(m) - 2 - spring))
    return { m, rise, top: (y: number) => spring + (wood ? 0 : rise * Math.sqrt(Math.max(0, 1 - ((y - m) / (open / 2)) ** 2))), pts: wood ? [[m - open / 2, spring], [m + open / 2, spring]] as Pt[] : Array.from({ length: ROUND + 1 }, (_, k): Pt => [m - (open / 2) * Math.cos((Math.PI * k) / ROUND), spring + rise * Math.sin((Math.PI * k) / ROUND)]) }
  })
  const under: Pt[] = [[-e, foot], ...arches.flatMap(k => [[k.m - open / 2, foot] as Pt, ...k.pts, [k.m + open / 2, foot] as Pt]), [e, foot]]
  const face = (pts: readonly Pt[], x: number, out: boolean): V3[] => { const v = pts.map(([y, z]): V3 => [x, y, z]); return out ? v : v.reverse() }
  f.poly(stone, face([...under, [e, walk(e) - 0.6], [-e, walk(-e) - 0.6]], half, true), c.stone)
  f.poly(stone, face([...under, [e, walk(e)], [-e, walk(-e)]], -half, false), shade(c.stone, 0.96))
  for (const k of arches) {
    const hole: Pt[] = [[k.m - open / 2, foot], ...k.pts, [k.m + open / 2, foot]]
    for (let i = 0; i + 1 < hole.length; i++) { const [y0, z0] = hole[i]!, [y1, z1] = hole[i + 1]!; f.poly(stone, [[-half, y0, z0], [-half, y1, z1], [half, y1, z1], [half, y0, z0]], shade(c.stone, 0.84)) }
    if (!wood) for (const out of [1, -1] as const) for (let i = 0; i < ROUND; i++) {
      const wide = ([y, z]: Pt): Pt => [k.m + (y - k.m) * (1 + 1.2 / open), spring + (z - spring) * (1 + 0.55 / k.rise)], p = k.pts[i]!, q = k.pts[i + 1]!
      f.poly(trim, face([p, q, wide(q), wide(p)], out * (half + 0.1), out > 0), shade(c.trim, i % 2 ? 0.94 : 1.03))
    }
    // A grating down to the bed: water passes, boats do not.
    const x = half - 0.9
    for (let y = k.m - open / 2 + 0.5; y < k.m + open / 2 - 0.2; y += 0.7) f.box(iron, x - 0.06, x + 0.06, y - 0.06, y + 0.06, WATER_LEVEL - 1.2, k.top(y), IRON)
    for (const z of [WATER_LEVEL + 0.45, WATER_LEVEL + 1.7]) { const w = Math.min(open / 2, z <= spring ? open / 2 : (open / 2) * Math.sqrt(Math.max(0, 1 - ((z - spring) / k.rise) ** 2))); f.box(iron, x - 0.08, x + 0.08, k.m - w, k.m + w, z, z + 0.14, IRON, true) }
  }
  // Pointed piers part the stream.
  for (const k of arches.slice(1)) { const y = k.m - open / 2 - PIER / 2; all.piers.push({ from: f.pt(half + 1.7, y), to: f.pt(-half - 1.7, y), half: PIER / 2 }); for (const out of [1, -1]) { const ring: Pt[] = [f.pt(out * half, y - PIER / 2), f.pt(out * (half + 1.7), y), f.pt(out * half, y + PIER / 2)]; stone.prism(out > 0 ? ring : ring.reverse(), foot, spring + 0.3, c.base) } }
  // Parapet and walk, as on the wall next to it.
  const lip = half + 0.35, inner = lip - 0.55, sill = battlements ? 0.95 : 1.2, rows: [number, number, Rgb][] = [[half, -0.6, c.trim], [lip, -0.1, c.stone], [lip, sill, c.trim], [inner, sill, c.stone], [inner, 0, c.walk], [-half, 0, c.walk]]
  for (let i = 0; i + 1 < rows.length; i++) { const [x0, z0, colour] = rows[i]!, [x1, z1] = rows[i + 1]!; f.poly(stone, [[x0, -e, walk(-e) + z0], [x0, e, walk(e) + z0], [x1, e, walk(e) + z1], [x1, -e, walk(-e) + z1]], colour) }
  if (battlements) {
    const [ha, hb] = side > 0 ? hidden : [hidden[1], hidden[0]], from = -e + ha + 0.2, room = long - ha - hb - 0.4, count = Math.floor(room / 2.7)
    for (let i = 0; i < count; i++) { const y = from + ((i + 0.5) * room) / count; tooth(stone, [f.pt(inner, y - 0.78), f.pt(lip, y - 0.78), f.pt(lip, y + 0.78), f.pt(inner, y + 0.78)], walk(y) + 0.85, walk(y) + 1.9, c.stone, battlements) }
  }
}

/** Logs on a chain, as at Norwich and in the Golden Horn. */
function boom(sink: MeshSink, ground: Ground, { a, b, width }: WaterGate, [ra, rb]: readonly [number, number]): void {
  const long = dist(a, b), f = new Frame(a, [b[0] - a[0], b[1] - a[1]]), at = lerp(a, b, 0.5), iron = sink.get('metal', 'detail', at), wood = sink.get('timber', 'base', at), shore = (long - width) / 2, z = WATER_LEVEL + 0.12
  const first = shore + 2.5, last = long - shore - 2.5, n = Math.max(2, Math.round((last - first) / 4.4)), step = (last - first) / n
  for (const [x, from, p] of [[first, ra, a], [last, long - rb, b]] as const) f.beam(iron, [from, 0, ground.height(...p) + 2.4], [x, 0, z], 0.2, 0.2, IRON)
  for (let i = 0; i < n; i++) {
    const x = first + i * step, y = 0.35 * Math.sin(i * 2.1), w = 0.35 * Math.sin((i + 1) * 2.1)
    f.beam(wood, [x + 0.35, y, z], [x + step - 0.35, (y + w) / 2, z], 0.75, 0.7, shade(TIMBER, 0.9 + 0.12 * ((i * 7) % 3)))
    f.beam(iron, [x + step - 0.4, (y + w) / 2, z + 0.1], [x + step + 0.4, w, z + 0.1], 0.18, 0.18, IRON)
  }
}
