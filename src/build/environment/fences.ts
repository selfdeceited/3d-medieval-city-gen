import type { City } from '../../core/city.ts'
import { add, dist, lerp, outward, scale, type Pt } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'
import { mix, rgb, shade, type MeshSink, type Rgb, type V3 } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import { Rng } from '../../core/random.ts'

const STEP = 5.5

/** Fences of planks between the yards and low stone walls on old streets and around churches. Only maps of our own have them. */
export function buildFences(city: City, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  const stone = shade(rgb(o.walls.stoneColour), 0.96), wood = mix(rgb(o.buildings.timberColour), [142, 116, 86], 0.62)
  for (const f of city.given?.fences ?? []) for (let i = 1; i < f.pts.length; i++) {
    const a = f.pts[i - 1]!, b = f.pts[i]!, l = dist(a, b)
    if (l < 0.6 || !ground.contains(...a) || !ground.contains(...b)) continue
    const r = new Rng(61, a[0] * 10, a[1] * 10), n = Math.max(1, Math.ceil(l / STEP)), out = outward(a, b), half = f.stone ? 0.2 : 0.045, tall = f.stone ? r.range(1, 1.35) : r.range(1.15, 1.6), colour: Rgb = shade(f.stone ? stone : wood, r.range(0.85, 1.12)), m = sink.get(f.stone ? 'masonry' : 'planks', 'base', lerp(a, b, 0.5))
    const at = (t: number, side: number): Pt => add(lerp(a, b, t), scale(out, half * side)), z = Array.from({ length: n + 1 }, (_, k) => ground.height(...lerp(a, b, k / n)))
    for (let k = 0; k < n; k++) {
      const t = k / n, u = (k + 1) / n, [p, q, v, w] = [at(t, 1), at(u, 1), at(u, -1), at(t, -1)], z0 = z[k]!, z1 = z[k + 1]!, up = (c: Pt, h: number): V3 => [...c, h]
      m.quad(up(p, z0 - 0.5), up(q, z1 - 0.5), up(q, z1 + tall), up(p, z0 + tall), colour)
      m.quad(up(v, z1 - 0.5), up(w, z0 - 0.5), up(w, z0 + tall), up(v, z1 + tall), colour)
      m.quad(up(p, z0 + tall), up(q, z1 + tall), up(v, z1 + tall), up(w, z0 + tall), shade(colour, 1.12))
      if (!k) m.quad(up(w, z0 - 0.5), up(p, z0 - 0.5), up(p, z0 + tall), up(w, z0 + tall), colour)
      if (k === n - 1) m.quad(up(q, z1 - 0.5), up(v, z1 - 0.5), up(v, z1 + tall), up(q, z1 + tall), colour)
    }
  }
}
