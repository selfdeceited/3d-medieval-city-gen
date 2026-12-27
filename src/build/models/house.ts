import type { Building } from '../../core/city.ts'
import { dist, lineDistance, pointInRing, type Pt, type Ring } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'
import { shade, type MaterialId, type Rgb, type V3 } from '../../core/mesh.ts'
import type { Model } from '../../core/models.ts'
import type { Kind } from '../../core/trades.ts'
import { facade, plan, type Brush } from '../buildings/brush.ts'
import { doorEdge, type HouseFact } from '../buildings/house.ts'
import { tidy } from '../buildings/plan.ts'
import { Frame } from '../environment/frame.ts'
import { CLOTH, GLOW, PLAIN } from '../things/kit.ts'
import { drawModel, type Drawn, type Stuff } from './draw.ts'

/** A model on a plot keeps its proportions; its size changes this much at most. */
export const FIT = [0.6, 1.2] as const
/** A wall may stand out of the plot this far, metres. */
const SPARE = 0.3

/** The largest size of a model that stays on a plot with its front at the street, and where it stands there. */
export function fitted(ring: Ring, edge: number, [deep, long]: readonly [number, number]): { at: Pt; dir: Pt; scale: number; /** It is too small a plot even so. */ tight: boolean } {
  const f = facade(ring, edge), within = (p: Pt) => pointInRing(p, ring) || lineDistance(p, ring, true) < SPARE
  const fits = (x: number, k: number) => [-1, -0.5, 0, 0.5, 1].every(s => [0, 0.5, 1].every(t => (t === 0.5 && Math.abs(s) < 1) || within(plan(f, x + s * long * k, -t * 2 * deep * k))))
  const put = (x: number, k: number, tight = false) => ({ at: plan(f, x, -deep * k), dir: f.n, scale: k, tight })
  for (let k: number = FIT[1]; k >= FIT[0]; k = Math.round((k - 0.05) * 100) / 100) for (let i = 0; i <= 8; i++) { const x = f.len * (0.5 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.1); if (fits(x, k)) return put(x, k) }
  return put(f.len / 2, FIT[0], true)
}

/** Houses have no cloth and no bare paint of their own, so those take the nearest material. */
function stuffOf(stuff: Stuff, u: number): MaterialId { return stuff !== 'kit' ? stuff : u > PLAIN / 2 ? 'timber' : u < (GLOW + CLOTH) / 2 ? 'glass' : 'plaster' }

function pour(d: Drawn, brush: Brush, f: Frame, k: number, z: number, tone: number): void {
  for (const { stuff, arrays: a } of d.meshes) {
    const seen = new Map<string, number>()
    for (let i = 0; i < a.indices.length; i += 3) {
      const into = stuffOf(stuff, a.uvs[a.indices[i]! * 2]!), b = brush.base(into)
      const [p, q, r] = [0, 1, 2].map(j => {
        const v = a.indices[i + j]!, key = `${into}${v}`, old = seen.get(key)
        if (old !== undefined) return old
        const c: Rgb = [a.colours[v * 3]!, a.colours[v * 3 + 1]!, a.colours[v * 3 + 2]!], at = f.p(a.positions[v * 3]! * k, a.positions[v * 3 + 1]! * k, z + a.positions[v * 3 + 2]! * k), x = a.normals[v * 3]! / 127, y = a.normals[v * 3 + 1]! / 127
        const normal: V3 = [f.dir[0] * x - f.dir[1] * y, f.dir[1] * x + f.dir[0] * y, a.normals[v * 3 + 2]! / 127], [s, t] = [a.uvs[v * 2]!, a.uvs[v * 2 + 1]!]
        const now = b.vertex(at, normal, s < PLAIN / 2 ? 0.5 : s * k, s < PLAIN / 2 ? 0.5 : t * k, into === 'glass' || into === 'glow' ? c : shade(c, tone))
        seen.set(key, now)
        return now
      }) as [number, number, number]
      b.triangle(p, q, r)
    }
  }
}

const hexOf = (c: Rgb) => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('')
/** Stands an own model on the plot of a house, its front to the street. */
export function drawModelHouse(h: Building, ground: Ground, m: Model, brush: Brush, kind: Kind): HouseFact {
  const { ring, edges } = tidy(h.ring, h.edges), known = doorEdge(ring, edges), longest = ring.map((p, i) => dist(p, ring[(i + 1) % ring.length]!)), edge = known >= 0 ? known : longest.indexOf(Math.max(...longest))
  const d = drawModel(m), { at, dir, scale, tight } = fitted(ring, edge, d.half), f = new Frame(at, dir), { max } = ground.range(ring)
  // It stands at the street; the hill behind it goes into the walls, not the other way round.
  const front = ground.height(...f.pt(d.half[0] * scale + 0.6, 0)), z = Math.max(max - 2.6, Math.min(max, front) + 0.06)
  pour(d, brush, f, scale, z, 0.95 + ((h.id * 0.618) % 1) * 0.1)
  const wall = d.meshes.find(x => x.stuff !== 'kit')?.arrays.colours ?? [180, 170, 150], tone = hexOf([wall[0]!, wall[1]!, wall[2]!])
  return { kind, floors: 0, walls: 'plaster', roof: 'gable', cover: 'tile', wallColour: tone, roofColour: tone, model: { id: m.id, title: m.title, scale, tight } }
}
