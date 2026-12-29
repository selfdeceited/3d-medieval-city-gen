import type { City } from '../../core/city.ts'
import { add, scale, sub, unit, type Pt } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'
import { mix, rgb, shade, type MeshSink, type Rgb, type V3 } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import { Rng } from '../../core/random.ts'
import { stairsOf, type Flight } from '../../core/stairs.ts'
import { TIMBER } from './palette.ts'

const RISER = 0.17, EDGE = 0.26
/** Treads lie no higher than this above the ground in the middle of the lane, or a walker would get under them. */
const LIFT = 0.3

/** Steps where the lanes of a town climb a slope. */
export function buildStairs(city: City, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  const wooden = o.environment.goods === 'wooden' || o.environment.goods === 'fjord', stone = rgb(o.buildings.stoneColour)
  for (const f of stairsOf(city, (x, y) => ground.height(x, y), o.roads.stairs)) if (f.pts.every(p => ground.contains(...p))) climb(f, ground, wooden, stone, sink)
}

/** Where every step begins, as an index into the points of a flight, and the height of its tread. */
export function stepsOf(z: readonly number[]): { from: number; top: number }[] {
  const high = z.reduce<number[]>((s, v) => [...s, Math.max(v, s.at(-1) ?? -Infinity)], []), low = high[0]!, n = Math.max(1, Math.round((high.at(-1)! - low) / RISER)), rise = (high.at(-1)! - low) / n, out: { from: number; top: number }[] = []
  for (let k = 0, i = 0; k < n; k++) {
    // The ground reaches this height somewhere between two points.
    while (i < high.length - 2 && high[i + 1]! <= low + k * rise + 1e-6) i++
    const a = high[i]!, b = high[i + 1]!, from = i + (b > a ? Math.max(0, Math.min(1, (low + k * rise - a) / (b - a))) : 0)
    out.push({ from: Math.max(from, out.at(-1)?.from ?? 0), top: low + (k + 1) * rise })
  }
  return out
}

function climb({ pts, width }: Flight, ground: Ground, wooden: boolean, stone: Rgb, sink: MeshSink): void {
  const last = pts.length - 1, r = new Rng(83, pts[0]![0] * 10, pts[0]![1] * 10), mid = pts[last >> 1]!
  const side = pts.map((_, i): Pt => { const d = unit(sub(pts[Math.min(last, i + 1)]!, pts[Math.max(0, i - 1)]!)); return [-d[1], d[0]] })
  const at = (s: number, left: number): Pt => { const i = Math.max(0, Math.min(last - 1, Math.floor(s))), t = s - i, a = add(pts[i]!, scale(side[i]!, left)), b = add(pts[i + 1]!, scale(side[i + 1]!, left)); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] }
  const level = (p: Pt) => ground.height(...p), lean = Math.max(...pts.map((_, i) => Math.abs(level(at(i, 1)) - level(at(i, -1))) / 2))
  // Stairs on leaning ground are narrow, so that they stay close to it and people can step on them from the side.
  const half = Math.max(0.85, Math.min(1.9, width / 2 - 0.45, LIFT / Math.max(0.01, lean))), z = pts.map((_, i) => { const h = level(at(i, 0)); return Math.min(h + LIFT, Math.max(h, level(at(i, half)), level(at(i, -half)))) + 0.02 })
  const steps = stepsOf(z)
  // Across a slope the lower side starts well above the street: more steps come down to it.
  for (let k = 0; k < 6; k++) { const { from, top } = steps[0]!, foot = Math.min(level(at(from, half)), level(at(from, -half))); if (top - foot < RISER * 1.6) break; steps.unshift({ from: from - 0.34, top: top - RISER }) }
  const m = sink.get(wooden ? 'planks' : 'masonry', 'base', mid), base: Rgb = wooden ? shade(TIMBER, 1.3) : mix(stone, [186, 178, 164], 0.4), v = (p: Pt, h: number): V3 => [...p, h]
  steps.forEach(({ from, top }, k) => {
    const to = steps[k + 1]?.from ?? last
    const below = k ? steps[k - 1]!.top : Math.min(level(at(from, half)), level(at(from, -half))) - 0.3, c = shade(base, r.range(0.92, 1.06)), front: readonly [Pt, Pt] = [at(from, half), at(from, -half)]
    // Seen from below: the riser, then the tread with its worn bright edge.
    m.quad(v(front[0], below), v(front[1], below), v(front[1], top), v(front[0], top), shade(c, 0.78))
    if (to - from < 0.02) return
    const nose = Math.min(from + 0.09, to), d = unit(sub(at(to, 0), at(from, 0))), tread = (a: number, b: number, colour: Rgb) => m.quad(v(at(a, half), top), v(at(a, -half), top), v(at(b, -half), top), v(at(b, half), top), colour, [-d[1], d[0], 0])
    tread(from, nose, shade(c, 1.14)); tread(nose, to, c)
    // Edges carry the treads where the ground falls away beside them.
    for (const s of [1, -1]) {
      const a = at(from, s * half), b = at(to, s * half), e = at(from, s * (half + EDGE)), g = at(to, s * (half + EDGE)), rim = top + 0.1, foot = Math.min(level(e), level(g)) - 0.3, dark = shade(c, 0.9)
      const face = (p: Pt, q: Pt, z0: number, z1: number, colour: Rgb) => (s > 0 ? m.quad(v(q, z0), v(p, z0), v(p, z1), v(q, z1), colour) : m.quad(v(p, z0), v(q, z0), v(q, z1), v(p, z1), colour))
      face(e, g, foot, rim, dark)
      if (s > 0) m.quad(v(a, rim), v(b, rim), v(g, rim), v(e, rim), c); else m.quad(v(e, rim), v(g, rim), v(b, rim), v(a, rim), c)
      m.quad(...((s > 0 ? [v(a, top), v(b, top), v(b, rim), v(a, rim)] : [v(b, top), v(a, top), v(a, rim), v(b, rim)]) as [V3, V3, V3, V3]), dark)
      const under = k ? below + 0.1 : foot
      m.quad(...((s > 0 ? [v(e, under), v(a, under), v(a, rim), v(e, rim)] : [v(a, under), v(e, under), v(e, rim), v(a, rim)]) as [V3, V3, V3, V3]), dark)
    }
  })
  // The upper end may stand a little above the street.
  const top = steps.at(-1)!.top, out = half + EDGE, low = Math.min(level(at(last, out)), level(at(last, -out))), run = Math.max(0.3, (top - low) / 0.3), end = last + run, [a, b, c, d] = [at(last, out), at(last, -out), at(end, -out), at(end, out)], [zc, zd] = [Math.min(top, level(c)) - 0.03, Math.min(top, level(d)) - 0.03]
  m.quad(v(a, top), v(b, top), v(c, zc), v(d, zd), base)
  m.quad(v(b, level(b) - 0.4), v(c, zc - 0.4), v(c, zc), v(b, top), shade(base, 0.85))
  m.quad(v(d, zd - 0.4), v(a, level(a) - 0.4), v(a, top), v(d, zd), shade(base, 0.85))
}
