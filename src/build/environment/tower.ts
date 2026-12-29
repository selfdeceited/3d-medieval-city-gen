import type { Arms } from '../../core/arms.ts'
import { waving } from './flag.ts'
import { add, lerp, scale, type Pt } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'
import { circle, shade, type MeshBuffer, type MeshSink, type Rgb, type V3 } from '../../core/mesh.ts'
import type { Merlon, TowerRoof } from '../../core/options.ts'
import { disc, frustum, sweep, vault } from './frame.ts'
import { crystal } from './glow.ts'
import { CLOTHS, IRON, VOID, type WallColours } from './palette.ts'

export interface TowerSpec {
  at: Pt
  radius: number
  /** Height of the fighting platform. */
  top: number
  roof: TowerRoof
  battlements: Merlon | false
  sides: number
  /** Extra radius of the sloped foot. */
  flare: number
  phase: number
  flag: boolean
  /** The wall leans inwards all the way up, without a foot or belts. */
  tapered?: boolean
}

const PARAPET = 0.95, MERLON = 0.95, OVERHANG = 0.55, THICK = 0.55

export function buildTower(sink: MeshSink, ground: Ground, t: TowerSpec, c: WallColours): void {
  const { at, radius: r, top, sides, phase } = t
  const stone = sink.get('masonry', 'base', at), trim = sink.get('masonry', 'detail', at)
  const around = ground.range(circle(at, r + t.flare, 12)), foot = around.min - 0.8, base = Math.max(around.max, ground.height(...at))
  const knee = base + Math.min(3, (top - base) * 0.25), neck = top - 1.2, head = r + (t.tapered ? 0.12 : OVERHANG)
  const wide = r * 1.3, reach = (z: number) => (t.tapered ? wide + ((r - wide) * (z - foot)) / (neck - foot) : r)
  if (t.tapered) frustum(stone, at, wide, foot, r, neck, sides, c.stone, phase)
  else {
    frustum(stone, at, r + t.flare, foot, r, knee, sides, c.base, phase)
    frustum(stone, at, r, knee, r, neck, sides, c.stone, phase)
  }
  frustum(stone, at, r, neck, head, top - 0.2, sides, t.tapered ? c.stone : c.trim, phase)
  const belt = knee + (neck - knee) * 0.58
  if (!t.tapered) {
    frustum(trim, at, r + 0.02, belt - 0.28, r + 0.2, belt - 0.12, sides, c.trim, phase)
    frustum(trim, at, r + 0.2, belt - 0.12, r + 0.02, belt + 0.16, sides, c.trim, phase)
  }
  for (let i = 0; i + 2 < sides; i += Math.round(sides / 6)) for (const z of [knee + (belt - knee) * 0.5, belt + (neck - belt) * 0.5]) {
    if (neck - knee > 4) slit(trim, facet(at, reach(z), sides, phase, i + (z > belt ? 1 : 0)), z, c.trim)
  }

  const eave = top + PARAPET + (t.battlements ? MERLON : 0.5)
  if (t.battlements || t.roof === 'open') {
    frustum(stone, at, head, top - 0.2, head, top + PARAPET, sides, c.stone, phase)
    disc(stone, at, head, top + PARAPET, sides, c.trim, phase, head - THICK)
    frustum(stone, at, head - THICK, top, head - THICK, top + PARAPET, sides, c.stone, phase, true)
    disc(stone, at, head - THICK, top, sides, c.walk, phase)
    if (t.battlements) merlons(stone, at, head, top + PARAPET, sides, phase, c.stone, t.battlements)
  } else frustum(stone, at, head, top - 0.2, head, eave, sides, c.stone, phase)
  if (t.roof === 'open') { if (t.flag) flag(sink, at, top, 5.5, phase, c.arms); return }

  if (t.battlements) frustum(stone, at, head - THICK - 0.35, top, head - THICK - 0.35, eave, sides, VOID, phase)
  else for (let i = 0; i < sides; i += 2) window(trim, facet(at, head, sides, phase, i), top + 0.2, 0.8, 0.9)
  const roof = sink.get(c.cover, 'base', at), rim = head + 0.65, h = (t.roof === 'spire' ? rim * 3.1 : rim * (1.75 + c.curve)) * c.pitch
  disc(sink.get('timber', 'base', at), at, rim, eave - 0.02, sides, [92, 72, 54], phase, 0, true)
  frustum(roof, at, rim, eave - 0.02, rim, eave + 0.14, sides, shade(c.roof, 0.75), phase)
  if (t.roof === 'dome') {
    const peak = vault(sink.get('plaster', 'base', at), at, rim * 0.92, eave + 0.14, 'pointed', c.roof, sides, phase)
    frustum(sink.get('metal', 'detail', at), at, 0.14, peak - 0.2, 0, peak + 1.3, 5, c.metal ?? IRON)
    return
  }
  if (t.roof === 'pagoda') {
    // A skirt, a low body and a second roof that sweeps up to the tip.
    const low = rim * 1.12, z = eave + 0.14, mid = z + rim * 0.62, top = mid + 1.5
    disc(roof, at, low, eave - 0.03, sides, shade(c.roof, 0.5), phase, 0, true)
    frustum(roof, at, low, eave - 0.02, low, z, sides, shade(c.roof, 0.75), phase)
    frustum(roof, at, low, z, rim * 0.82, z + rim * 0.2, sides, c.roof, phase); frustum(roof, at, rim * 0.82, z + rim * 0.2, rim * 0.6, mid, sides, c.roof, phase)
    frustum(sink.get('plaster', 'base', at), at, rim * 0.6, mid - 0.1, rim * 0.6, top, sides, shade(c.trim, 1.05), phase)
    disc(roof, at, rim * 0.95, top - 0.02, sides, shade(c.roof, 0.5), phase, 0, true)
    const tip = top + rim * 1.05 * c.pitch
    sweep(roof, at, rim * 0.95, top - 0.02, tip, sides, c.roof, 0.7, phase)
    frustum(sink.get('metal', 'detail', at), at, 0.13, tip - 0.4, 0, tip + 1.6, 5, c.metal ?? [214, 176, 88])
    return
  }
  if (c.stepped) {
    for (let i = 0; i < 3; i++) { const q = rim * (1 - i * 0.27), z = eave + 0.14 + i * 1.5; frustum(roof, at, q, z, q, z + 1.2, sides, c.roof, phase); frustum(stone, at, q + 0.1, z + 1.2, q + 0.1, z + 1.5, sides, c.metal ?? c.trim, phase); disc(stone, at, q + 0.1, z + 1.5, sides, c.trim, phase) }
    return
  }
  if (c.curve > 0.02) sweep(roof, at, rim, eave + 0.14, eave + h, sides, c.roof, c.curve, phase)
  else {
    frustum(roof, at, rim, eave + 0.14, rim * 0.74, eave + h * 0.21, sides, c.roof, phase)
    frustum(roof, at, rim * 0.74, eave + h * 0.21, 0, eave + h, sides, c.roof, phase)
  }
  if (c.light) { crystal(sink.get('glow', 'base', at), at, eave + h + 0.3, 0.32, 1.5, c.light, phase * 6, 0.12); return }
  if (t.flag) flag(sink, at, eave + h - 0.4, 3, phase, c.arms)
  else frustum(sink.get('metal', 'detail', at), at, 0.12, eave + h - 0.4, 0, eave + h + 1.1, 5, IRON)
}

/** Outlines of a block: the way along the wall from 0 to 1, and the height against that of a square one. */
const TEETH: Record<Exclude<Merlon, 'square'>, readonly Pt[]> = {
  swallow: [[0, 1.4], [0.18, 1.3], [0.5, 0.72], [0.82, 1.3], [1, 1.4]], pointed: [[0, 0.72], [0.5, 1.5], [1, 0.72]], round: [[0, 0.62], [0.1, 0.92], [0.28, 1.14], [0.5, 1.22], [0.72, 1.14], [0.9, 0.92], [1, 0.62]],
}
/** One block of the battlements over a footprint that begins at its inner corner: inner, outer, outer, inner. */
export function tooth(b: MeshBuffer, [i0, o0, o1, i1]: readonly [Pt, Pt, Pt, Pt], z0: number, z1: number, c: Rgb, shape: Merlon): void {
  if (shape === 'square') { b.prism([i0, o0, o1, i1], z0, z1, c); return }
  const rows = TEETH[shape].map(([t, h]) => ({ in: [...lerp(i0, i1, t), z0 + (z1 - z0) * h] as V3, out: [...lerp(o0, o1, t), z0 + (z1 - z0) * h] as V3 })), last = rows.at(-1)!, first = rows[0]!
  // In strips, for the outline of a swallowtail is hollow.
  for (let k = 1; k < rows.length; k++) {
    const p = rows[k - 1]!, q = rows[k]!, low = (v: V3): V3 => [v[0], v[1], z0]
    b.polygon([low(p.out), low(q.out), q.out, p.out], c); b.polygon([low(q.in), low(p.in), p.in, q.in], c); b.polygon([p.out, q.out, q.in, p.in], shade(c, 1.05))
  }
  b.wall(i0, o0, z0, first.out[2], c); b.wall(o1, i1, z0, last.out[2], c)
}

/** Block stones on every other facet of the parapet. */
function merlons(b: MeshBuffer, at: Pt, r: number, z: number, sides: number, phase: number, c: Rgb, shape: Merlon): void {
  const outer = circle(at, r, sides, phase), inner = circle(at, r - THICK, sides, phase)
  for (let i = 0; i < sides; i += 2) tooth(b, [inner[i]!, outer[i]!, outer[i + 1]!, inner[i + 1]!], z - 0.02, z + MERLON, c, shape)
}

export interface Facet { p: Pt; n: Pt }
export function facet(at: Pt, r: number, sides: number, phase: number, i: number): Facet {
  const a = phase + ((i + 0.5) / sides) * Math.PI * 2, n: Pt = [Math.cos(a), Math.sin(a)]
  return { p: add(at, scale(n, r * Math.cos(Math.PI / sides))), n }
}

/** Upright rectangle floating slightly in front of a wall. */
export function window(b: MeshBuffer, { p, n }: Facet, z: number, width: number, height: number, c: Rgb = VOID, out = 0.05): void {
  const q = add(p, scale(n, out)), s: Pt = [(-n[1] * width) / 2, (n[0] * width) / 2]
  b.wall([q[0] - s[0], q[1] - s[1]], [q[0] + s[0], q[1] + s[1]], z, z + height, c)
}

export function slit(b: MeshBuffer, f: Facet, z: number, frame: Rgb): void {
  window(b, f, z - 0.95, 0.66, 1.9, frame, 0.05)
  window(b, f, z - 0.75, 0.26, 1.5, VOID, 0.1)
}

export function flag(sink: MeshSink, at: Pt, z: number, height: number, turn: number, c: Rgb | Arms = CLOTHS[0]!): void {
  const top = z + height
  frustum(sink.get('timber', 'detail', at), at, 0.09, z, 0.06, top + 0.2, 5, [96, 76, 56])
  waving(sink.get('plaster', 'detail', at), at, turn, 2.6, [[0, -1.3, 0], [0.45, -1.15, -0.12], [1, -0.7, -0.62]], top, c)
}
