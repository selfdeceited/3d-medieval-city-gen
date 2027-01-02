import { barrowsIn, type Barrow } from '../../core/barrows.ts'
import type { City } from '../../core/city.ts'
import type { Ground } from '../../core/ground.ts'
import { WATER_LEVEL } from '../../core/ground.ts'
import { mix, normalise, rgb, shade, type MeshSink, type Rgb, type V3 } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import { Rng } from '../../core/random.ts'
import { Frame } from './frame.ts'
import { stoneColours, VOID } from './palette.ts'

/** Share of the radius and of the height at each ring of a mound, from the foot up. */
const SHAPE = [[1.06, -0.12], [1, 0.02], [0.86, 0.34], [0.66, 0.68], [0.4, 0.91], [0.16, 0.99]] as const, SIDES = 18
const PETAL: Rgb = [246, 246, 238]

/** Grave mounds of turf with doors of stone, and small white flowers on them. */
export function buildBarrows(city: City, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  if (!city.given?.greens) return
  const grass = shade(rgb(o.environment.grassColour), 0.94), { stone } = stoneColours(o)
  city.greens.forEach((_, i) => { for (const b of barrowsIn(city, i)?.mounds ?? []) drawBarrow(b, ground, grass, stone, sink) })
}

function drawBarrow({ at, r, h, turn, seed }: Barrow, ground: Ground, grass: Rgb, stone: Rgb, sink: MeshSink): void {
  const rng = new Rng(seed, 7), foot = (p: readonly [number, number]) => ground.height(...p), dir = [Math.cos(turn), Math.sin(turn)] as const
  if (![0, 1, 2, 3].every(k => ground.contains(at[0] + Math.cos(k * 1.571) * r * 1.3, at[1] + Math.sin(k * 1.571) * r * 1.3)) || foot(at) < WATER_LEVEL + 0.3) return
  const m = sink.get('turf', 'base', at), lump = Array.from({ length: SIDES }, () => rng.range(0.95, 1.05)), tone = shade(grass, rng.range(0.94, 1.06))
  // The mound follows the slope that it lies on.
  const spot = (k: number, i: number): V3 => { const [q, z] = SHAPE[k]!, a = (i / SIDES) * Math.PI * 2, wide = r * q * (k < 4 ? lump[i % SIDES]! : 1), p = [at[0] + Math.cos(a) * wide, at[1] + Math.sin(a) * wide] as const; return [...p, foot(p) + z * h] }
  const lean = (k: number): readonly [number, number] => { const a = SHAPE[Math.max(0, k - 1)]!, b = SHAPE[Math.min(SHAPE.length - 1, k + 1)]!; return [(b[1] - a[1]) * h, (a[0] - b[0]) * r] }
  const index = SHAPE.map((_, k) => Array.from({ length: SIDES + 1 }, (_, i) => { const a = (i / SIDES) * Math.PI * 2, [out, up] = lean(k); return m.vertex(spot(k, i), normalise([Math.cos(a) * out, Math.sin(a) * out, up]), (a * r) / 1.4, k * r * 0.22, shade(tone, 0.9 + 0.1 * Math.min(1, k / 3))) }))
  for (let k = 0; k + 1 < SHAPE.length; k++) for (let i = 0; i < SIDES; i++) { const [a, b, c, d] = [index[k]![i]!, index[k]![i + 1]!, index[k + 1]![i + 1]!, index[k + 1]![i]!]; m.triangle(a, b, c); m.triangle(a, c, d) }
  const top = m.vertex([at[0], at[1], foot(at) + h], [0, 0, 1], 0, r, tone)
  for (let i = 0; i < SIDES; i++) m.triangle(index.at(-1)![i]!, index.at(-1)![i + 1]!, top)
  // Two stones and a third across them, with the dark behind.
  const f = new Frame([at[0], at[1]], [dir[0], dir[1]]), rock = sink.get('masonry', 'base', at), grey = mix(stone, [134, 132, 124], 0.6), u = r * 0.98, z = Math.min(foot([at[0] + dir[0] * u, at[1] + dir[1] * u]), foot([at[0] + dir[0] * (u - 1), at[1] + dir[1] * (u - 1)])), high = Math.min(1.9, h * 0.62)
  for (const s of [-1, 1]) f.box(rock, u - 1.6, u + 0.1, s * 0.85 - 0.28, s * 0.85 + 0.28, z - 0.4, z + high, shade(grey, s > 0 ? 1 : 0.94))
  f.box(rock, u - 1.7, u + 0.25, -1.35, 1.35, z + high, z + high + 0.42, shade(grey, 1.08), true)
  f.poly(sink.get('plaster', 'detail', at), [[u - 0.35, -0.6, z - 0.1], [u - 0.35, 0.6, z - 0.1], [u - 0.35, 0.6, z + high], [u - 0.35, -0.6, z + high]], VOID)
  const petals = sink.get('plaster', 'detail', at)
  for (let n = Math.round(r * 9); n > 0; n--) {
    const a = rng.range(0, Math.PI * 2), q = Math.sqrt(rng.next()) * 0.95, p = [at[0] + Math.cos(a) * r * q, at[1] + Math.sin(a) * r * q] as const, k = SHAPE.findIndex(([s]) => s < q), s = rng.range(0.09, 0.17)
    if (k < 1 || (q > 0.7 && Math.cos(a - turn) > 0.94)) continue
    const [q0, z0] = SHAPE[k - 1]!, [q1, z1] = SHAPE[k]!, up = foot(p) + (z0 + ((z1 - z0) * (q0 - q)) / (q0 - q1)) * h + 0.14
    petals.polygon([[p[0] - s, p[1], up], [p[0], p[1] - s, up], [p[0] + s, p[1], up], [p[0], p[1] + s, up]], PETAL)
  }
}
