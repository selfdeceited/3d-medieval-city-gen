import type { City, Line } from '../../core/city.ts'
import { add, dist, lineDistance, scale, sub, unit, type Pt } from '../../core/geom.ts'
import { BED_LEVEL, WATER_LEVEL, type Ground } from '../../core/ground.ts'
import { shade, type MeshBuffer, type MeshSink, type Rgb, type V3 } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import { TIMBER_DARK, stoneColours } from './palette.ts'

/** Metres of paving behind the edge; it covers the slope that the ground makes there. */
const WIDE = 3.6, COPING = 0.55, LEAN = 0.12
const POSTS = 13, STEPS = 64

/** Stone banks of the canals in the town, with steps down to the boats and posts to moor them. */
export function buildQuays(city: City, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  const docked = (p: Pt) => city.piers.some(q => lineDistance(p, q.pts) < q.width / 2 + 3.5)
  for (const line of city.given?.quays ?? []) wall(line, WIDE, city, ground, o, sink)
  for (const b of city.given?.banks ?? []) wall(b.pts, b.width, city, ground, o, sink, docked)
}

/** The top of a wall of stone along the water: its points, the way inland at each and the height of the paving. */
export function topOf(line: readonly Pt[], wide: number, ground: Ground): { pts: Pt[]; inland: Pt[]; top: number[] } | null {
  const pts: Pt[] = [line[0]!]
  for (let i = 1; i < line.length; i++) { const a = line[i - 1]!, b = line[i]!, n = Math.max(1, Math.round(dist(a, b) / 4)); for (let k = 1; k <= n; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]) }
  if (!pts.every(p => ground.contains(...p))) return null
  // The water is to the right, so land is to the left.
  const inland = pts.map((_, i): Pt => { const d = unit(sub(pts[Math.min(pts.length - 1, i + 1)]!, pts[Math.max(0, i - 1)]!)); return [-d[1], d[0]] }), at = (i: number, off: number): Pt => add(pts[i]!, scale(inland[i]!, off))
  const bare = pts.map((_, i) => Math.max(0.1, ground.height(...at(i, wide)), ground.height(...at(i, wide - 1.5)), ground.height(...at(i, wide / 2))) + 0.06), top = bare.map((_, i) => Math.max(bare[i]!, ((bare[i - 1] ?? bare[i]!) + bare[i]! + (bare[i + 1] ?? bare[i]!)) / 3))
  return { pts, inland, top }
}

function wall(line: Line['pts'], WIDE: number, city: City, ground: Ground, o: StyleOptions, sink: MeshSink, blocked: (p: Pt) => boolean = () => false): void {
  const c = stoneColours(o), foot = BED_LEVEL - 0.5, crossed = (p: Pt) => city.bridges.some(b => lineDistance(p, b.path) < b.width / 2 + 5) || blocked(p)
    const made = topOf(line, WIDE, ground)
    if (!made) return
    const { pts, inland, top } = made, at = (i: number, off: number): Pt => add(pts[i]!, scale(inland[i]!, off))
    const strip = (b: MeshBuffer, i: number, k: number, la: number, za: (i: number) => number, lb: number, zb: (i: number) => number, colour: Rgb) => { const v = (j: number, off: number, z: number): V3 => [...at(j, off), z]; b.quad(v(i, la, za(i)), v(k, la, za(k)), v(k, lb, zb(k)), v(i, lb, zb(i)), colour) }
    const z = (i: number) => top[i]!, lip = (i: number) => top[i]! + 0.1, under = (i: number) => top[i]! - 0.28, low = () => foot, deep = (i: number) => top[i]! - 1.2
    for (let i = 0; i + 1 < pts.length; i++) {
      const stone = sink.get('masonry', 'base', pts[i]!), trim = sink.get('masonry', 'detail', pts[i]!), paving = sink.get('paving', 'base', pts[i]!), tone = shade(c.stone, 0.96 + 0.07 * ((i * 7) % 3) / 2)
      strip(paving, i, i + 1, COPING, z, WIDE, z, shade(c.stone, 1.02))
      strip(stone, i, i + 1, LEAN, low, 0, under, shade(tone, 0.86))
      strip(trim, i, i + 1, -LEAN, under, -LEAN, lip, c.trim)
      strip(trim, i, i + 1, 0, under, -LEAN, under, shade(c.trim, 0.7))
      strip(trim, i, i + 1, -LEAN, lip, COPING, lip, c.trim)
      strip(trim, i + 1, i, COPING, z, COPING, lip, c.trim)
      strip(stone, i + 1, i, WIDE, deep, WIDE, z, tone)
    }
    for (const [i, way] of [[0, 1], [pts.length - 1, -1]] as const) { const v = (off: number, h: number): V3 => [...at(i, off), h], face = [v(-LEAN, foot), v(-LEAN, lip(i)), v(COPING, lip(i)), v(WIDE, z(i)), v(WIDE, foot)]; sink.get('masonry', 'base', pts[i]!).polygon(way > 0 ? face : face.reverse(), c.stone) }

    let run = 0, posts = 5, steps = 22
    for (let i = 1; i + 1 < pts.length; i++) {
      run += dist(pts[i - 1]!, pts[i]!)
      const free = !crossed(pts[i]!), d = unit(sub(pts[i + 1]!, pts[i]!))
      if (run > steps && free && i + 2 < pts.length) {
        steps = run + STEPS
        const stone = sink.get('masonry', 'detail', pts[i]!), drop = lip(i) - WATER_LEVEL, n = Math.max(3, Math.ceil(drop / 0.26))
        // A flight along the wall, the lowest step just under the water.
        for (let k = 0; k < n; k++) stone.box(add(at(i, -LEAN - 0.65), scale(d, (k - n / 2) * 0.42)), d, 0.43, 1.3, foot, lip(i) - ((k + 1) * (drop + 0.15)) / n, shade(c.trim, k % 2 ? 0.95 : 1.02), { top: true })
        posts = run + 6
      } else if (run > posts && free) {
        posts = run + POSTS
        sink.get('timber', 'detail', pts[i]!).box(at(i, -0.75), d, 0.3, 0.3, foot, lip(i) + 0.75, TIMBER_DARK, { top: true })
      }
    }
}
