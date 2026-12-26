import { add, scale, type Pt } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'
import { circle, shade, type MeshBuffer, type MeshSink, type Rgb, type V3 } from '../../core/mesh.ts'
import { disc, frustum } from './frame.ts'
import { CLOTHS, IRON, VOID, type WallColours } from './palette.ts'

export interface TowerSpec {
  at: Pt
  radius: number
  /** Height of the fighting platform. */
  top: number
  roof: 'cone' | 'open'
  battlements: boolean
  sides: number
  /** Extra radius of the sloped foot. */
  flare: number
  phase: number
  flag: boolean
}

const PARAPET = 0.95, MERLON = 0.95, OVERHANG = 0.55, THICK = 0.55

export function buildTower(sink: MeshSink, ground: Ground, t: TowerSpec, c: WallColours): void {
  const { at, radius: r, top, sides, phase } = t
  const stone = sink.get('masonry', 'base', at), trim = sink.get('masonry', 'detail', at)
  const around = ground.range(circle(at, r + t.flare, 12)), foot = around.min - 0.8, base = Math.max(around.max, ground.height(...at))
  const knee = base + Math.min(3, (top - base) * 0.25), neck = top - 1.2, head = r + OVERHANG
  frustum(stone, at, r + t.flare, foot, r, knee, sides, c.base, phase)
  frustum(stone, at, r, knee, r, neck, sides, c.stone, phase)
  frustum(stone, at, r, neck, head, top - 0.2, sides, c.trim, phase)
  const belt = knee + (neck - knee) * 0.58
  frustum(trim, at, r + 0.02, belt - 0.28, r + 0.2, belt - 0.12, sides, c.trim, phase)
  frustum(trim, at, r + 0.2, belt - 0.12, r + 0.02, belt + 0.16, sides, c.trim, phase)
  for (let i = 0; i + 2 < sides; i += Math.round(sides / 6)) for (const z of [knee + (belt - knee) * 0.5, belt + (neck - belt) * 0.5]) {
    if (neck - knee > 4) slit(trim, facet(at, r, sides, phase, i + (z > belt ? 1 : 0)), z, c.trim)
  }

  const eave = top + PARAPET + (t.battlements ? MERLON : 0.5)
  if (t.battlements || t.roof === 'open') {
    frustum(stone, at, head, top - 0.2, head, top + PARAPET, sides, c.stone, phase)
    disc(stone, at, head, top + PARAPET, sides, c.trim, phase, head - THICK)
    frustum(stone, at, head - THICK, top, head - THICK, top + PARAPET, sides, c.stone, phase, true)
    disc(stone, at, head - THICK, top, sides, c.walk, phase)
    if (t.battlements) merlons(stone, at, head, top + PARAPET, sides, phase, c.stone)
  } else frustum(stone, at, head, top - 0.2, head, eave, sides, c.stone, phase)
  if (t.roof === 'open') { if (t.flag) flag(sink, at, top, 5.5, phase, c.cloth); return }

  if (t.battlements) frustum(stone, at, head - THICK - 0.35, top, head - THICK - 0.35, eave, sides, VOID, phase)
  else for (let i = 0; i < sides; i += 2) window(trim, facet(at, head, sides, phase, i), top + 0.2, 0.8, 0.9)
  const roof = sink.get(c.cover, 'base', at), rim = head + 0.65, h = rim * 1.75
  disc(sink.get('timber', 'base', at), at, rim, eave - 0.02, sides, [92, 72, 54], phase, 0, true)
  frustum(roof, at, rim, eave - 0.02, rim, eave + 0.14, sides, shade(c.roof, 0.75), phase)
  frustum(roof, at, rim, eave + 0.14, rim * 0.74, eave + h * 0.21, sides, c.roof, phase)
  frustum(roof, at, rim * 0.74, eave + h * 0.21, 0, eave + h, sides, c.roof, phase)
  if (t.flag) flag(sink, at, eave + h - 0.4, 3, phase, c.cloth)
  else frustum(sink.get('metal', 'detail', at), at, 0.12, eave + h - 0.4, 0, eave + h + 1.1, 5, IRON)
}

/** Block stones on every other facet of the parapet. */
function merlons(b: MeshBuffer, at: Pt, r: number, z: number, sides: number, phase: number, c: Rgb): void {
  const outer = circle(at, r, sides, phase), inner = circle(at, r - THICK, sides, phase)
  for (let i = 0; i < sides; i += 2) b.prism([outer[i]!, outer[i + 1]!, inner[i + 1]!, inner[i]!], z - 0.02, z + MERLON, c)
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

export function flag(sink: MeshSink, at: Pt, z: number, height: number, turn: number, c: Rgb = CLOTHS[0]!): void {
  const cloth = sink.get('plaster', 'detail', at), d: Pt = [Math.cos(turn), Math.sin(turn)], top = z + height
  frustum(sink.get('timber', 'detail', at), at, 0.09, z, 0.06, top + 0.2, 5, [96, 76, 56])
  const on = (l: number, h: number, sway: number): V3 => [at[0] + d[0] * l - d[1] * sway, at[1] + d[1] * l + d[0] * sway, h]
  const near = [on(0.05, top - 1.3, 0), on(1.2, top - 1.15, 0.18), on(1.2, top - 0.15, 0.18), on(0.05, top, 0)]
  const far = [on(1.2, top - 1.15, 0.18), on(2.6, top - 0.72, -0.1), on(1.2, top - 0.15, 0.18)]
  for (const f of [near, far]) { cloth.polygon(f, c); cloth.polygon(f.slice().reverse(), c) }
}
