import { bodyOf, bodyRadius, phaseOf, sidesOf, type Shape } from '../../core/crowns.ts'
import { lerp, type Pt, type Ring } from '../../core/geom.ts'
import { circle, GLASS_DARK, GLASS_LIT, shade, type MaterialId, type MeshBuffer, type Rgb, type V3 } from '../../core/mesh.ts'
import { disc, frustum, vault } from '../environment/frame.ts'
import { facade, plan, type Brush } from './brush.ts'
import { spike } from './details.ts'
import { archOutline } from './openings.ts'

export interface CrownLook { wall: Rgb; body: MaterialId; roof: Rgb; cover: MaterialId; pointed: boolean; /** Without them the drum is blind. */ windows: boolean; /** Steepness of the roof against the usual one. */ pitch?: number; metal?: Rgb; /** Posts at the corners of a framed drum. */ timber?: Rgb }

/** A folded roof: rings of corners and hollows between them, one above another, up to a tip. */
function folded(m: MeshBuffer, at: Pt, turn: number, points: number, levels: readonly (readonly [corner: number, hollow: number, z: number])[], tip: number, c: Rgb): void {
  const n = points * 2, ring = ([corner, hollow, z]: (typeof levels)[number]): V3[] => Array.from({ length: n }, (_, i): V3 => { const a = turn + (i * Math.PI) / points, r = i % 2 ? hollow : corner; return [at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r, z] })
  const rings = levels.map(ring), top: V3 = [...at, tip], foot = rings[0]!, middle: V3 = [...at, levels[0]![2]]
  for (let i = 0; i < n; i++) {
    const k = (i + 1) % n
    m.polygon([middle, foot[k]!, foot[i]!], shade(c, 0.5))
    // The two sides of a fold catch the light differently also where it is weak.
    const own = shade(c, i % 2 ? 0.94 : 1.05)
    rings.forEach((r, j) => { const up = rings[j + 1]; if (up) { m.polygon([r[i]!, r[k]!, up[k]!], own); m.polygon([r[i]!, up[k]!, up[i]!], own) } else m.polygon([r[i]!, r[k]!, top], own) })
  }
}

/** A wall round a platform, with blocks on it. */
function battlements(brush: Brush, ring: Ring, inner: Ring, z: number, c: Rgb, body: MaterialId): void {
  const m = brush.base(body), wall = 0.85, high = 0.8, trim = shade(c, 1.06)
  ring.forEach((a, i) => {
    const k = (i + 1) % ring.length, b = ring[k]!, c0 = inner[i]!, d0 = inner[k]!, len = Math.hypot(b[0] - a[0], b[1] - a[1])
    m.wall(a, b, z, z + wall, c); m.wall(d0, c0, z, z + wall, shade(c, 0.9))
    m.polygon([[...a, z + wall], [...b, z + wall], [...d0, z + wall], [...c0, z + wall]], trim)
    const n = Math.max(1, Math.round(len / 1.9))
    for (let j = 0; j < n; j++) { const t0 = (j + 0.22) / n, t1 = (j + 0.78) / n; m.prism([lerp(a, b, t0), lerp(a, b, t1), lerp(c0, d0, t1), lerp(c0, d0, t0)], z + wall - 0.02, z + wall + high, c) }
  })
  brush.base('paving').polygon(inner.map(([x, y]): V3 => [x, y, z + 0.03]), shade(c, 0.95))
}

/** The top of a turret, or of a tower: `z` is where its walls end. Returns the height of its tip. */
export function drawCrown(brush: Brush, t: Shape, z: number, look: CrownLook): number {
  const { at, r, form } = t, n = sidesOf(form), phase = phaseOf(t), roof = brush.base(look.cover), c = look.roof, wide = n === 4 ? r * Math.SQRT2 : r, up = r * (look.pitch ?? 1)
  if (form === 'round' || form === 'square' || form === 'penta') {
    const body = bodyOf(t), out = circle(at, wide, n, phase), inside = circle(at, Math.max(0.3, wide - (n === 4 ? 0.7 : 0.5)), n, phase), m = brush.base(look.body)
    body.forEach((a, i) => { const k = (i + 1) % n; m.polygon([[...a, z - 0.7], [...body[k]!, z - 0.7], [...out[k]!, z], [...out[i]!, z]], shade(look.wall, 1.06)) })
    battlements(brush, out, inside, z, look.wall, look.body)
    if (form === 'penta') for (const p of out) { const q = Math.min(1.1, r * 0.15); frustum(m, p, q * 0.3, z - 2, q, z - 0.8, 8, shade(look.wall, 0.92)); frustum(m, p, q, z - 0.8, q, z + 1.7, 8, look.wall); disc(m, p, q, z + 1.7, 8, shade(look.wall, 1.06)) }
    return z + 1.65
  }
  if (form === 'tent') {
    const tip = z + up * 1.3
    folded(roof, at, t.turn, 8, [[r, r * 0.76, z - r * 0.05], [r * 0.66, r * 0.53, z + up * 0.24], [r * 0.32, r * 0.27, z + up * 0.68]], tip, c)
    spike(brush, at, tip - 0.25, 0.7 + r * 0.16, look.metal)
    return tip
  }
  if (form === 'star') {
    // Four long blades that sweep down from the spire and rest on thin buttresses.
    const tip = z + up * 1.35, b = bodyRadius(t), m = brush.base(look.body)
    folded(roof, at, t.turn, 4, [[r, r * 0.25, z], [r * 0.56, r * 0.215, z + up * 0.13], [r * 0.24, r * 0.17, z + up * 0.42], [r * 0.1, r * 0.09, z + up * 0.85]], tip, c)
    for (let i = 0; i < 4; i++) {
      const a = t.turn + (i * Math.PI) / 2, d: Pt = [Math.cos(a), Math.sin(a)], w = Math.min(0.22, r * 0.03), p = (x: number, s: number, h: number): V3 => [at[0] + d[0] * x - d[1] * s, at[1] + d[1] * x + d[0] * s, h], low = z - r * 0.22
      m.polygon([p(b * 0.8, -w, low), p(r * 0.86, -w, z - 0.02), p(b * 0.8, -w, z - 0.02)], look.wall); m.polygon([p(b * 0.8, w, z - 0.02), p(r * 0.86, w, z - 0.02), p(b * 0.8, w, low)], look.wall)
      m.polygon([p(b * 0.8, w, low), p(r * 0.86, w, z - 0.02), p(r * 0.86, -w, z - 0.02), p(b * 0.8, -w, low)], shade(look.wall, 0.8))
    }
    spike(brush, at, tip - 0.3, 0.8 + r * 0.12, look.metal)
    return tip
  }
  if (form === 'dome') {
    const m = brush.base(look.body)
    disc(m, at, r * 1.05, z - 0.02, n, shade(look.wall, 0.7), phase, 0, true); frustum(m, at, r * 1.05, z - 0.02, r * 1.05, z + 0.2, n, shade(look.wall, 1.06), phase); disc(m, at, r * 1.05, z + 0.2, n, shade(look.wall, 1.06), phase)
    const tip = vault(brush.base('slate'), at, r * 0.97, z + 0.2, 'half', c, n, phase)
    // Ribs over the shell.
    const rib = brush.detail('slate'), line = [[0.97, 0.22], [0.87, 0.46], [0.68, 0.68], [0.4, 0.86], [0.04, 0.96]] as const
    for (let i = 0; i < n; i += 2) { const a = phase + (i * 2 * Math.PI) / n, p = ([x, h]: readonly [number, number]): V3 => [at[0] + Math.cos(a) * x * r * 0.98, at[1] + Math.sin(a) * x * r * 0.98, z + 0.2 + h * r * 0.98]; for (let j = 0; j + 1 < line.length; j++) rib.beam(p(line[j]!), p(line[j + 1]!), 0.1, 0.1, shade(c, 0.7)) }
    spike(brush, at, tip - 0.15, 0.6 + r * 0.25, look.metal ?? [196, 160, 84])
    return tip
  }
  disc(roof, at, wide, z - 0.02, n, shade(c, 0.5), phase, 0, true)
  if (form === 'skirt') {
    // A wide roof around a drum with battlements, and a small cone inside them.
    const b = r * 0.5, eave = z + up * 0.45, top = eave + 1 + r * 0.12, m = brush.base(look.body), rim = circle(at, b * 1.08, n, phase), tip = top + 0.4 + up * 0.66
    frustum(roof, at, r, z - 0.02, r, z + 0.14, n, shade(c, 0.75), phase); frustum(roof, at, r, z + 0.14, b * 0.98, eave, n, c, phase)
    const rib = brush.detail(look.cover)
    for (let i = 0; i < n; i++) { const a = phase + (i * 2 * Math.PI) / n, p = (x: number, h: number): V3 => [at[0] + Math.cos(a) * x, at[1] + Math.sin(a) * x, h]; rib.beam(p(r, z + 0.16), p(b, eave + 0.02), 0.16, 0.14, shade(c, 0.78)) }
    frustum(m, at, b, eave - 0.6, b, top - 0.4, n, look.wall, phase); frustum(m, at, b, top - 0.4, b * 1.08, top, n, shade(look.wall, 1.06), phase)
    battlements(brush, rim, circle(at, b * 1.08 - 0.45, n, phase), top, look.wall, look.body)
    frustum(m, at, b * 0.72, top, b * 0.72, top + 0.42, n, shade(look.wall, 0.9), phase); disc(roof, at, b * 0.8, top + 0.4, n, shade(c, 0.5), phase, 0, true)
    frustum(roof, at, b * 0.8, top + 0.4, 0, tip, n, shade(c, 1.05), phase)
    spike(brush, at, tip - 0.25, 0.6 + r * 0.16, look.metal)
    return tip
  }
  if (form === 'tiers') {
    let low = z - 0.02, w = wide
    for (let k = 0; k < 2; k++) {
      const eave = low + r * 0.1, mid = eave + up * 0.42, top = mid + r * 0.42
      frustum(roof, at, w, low, w * 0.9, eave, 4, shade(c, 0.94), phase); frustum(roof, at, w * 0.9, eave, w * 0.52, mid, 4, c, phase)
      frustum(brush.base(look.body), at, w * 0.52, mid - 0.05, w * 0.52, top, 4, look.wall, phase)
      w *= 0.76; low = top - 0.02
      disc(roof, at, w, low, 4, shade(c, 0.5), phase, 0, true)
    }
    const tip = low + up * 0.85
    frustum(roof, at, w, low, w * 0.42, low + up * 0.3, 4, c, phase); frustum(roof, at, w * 0.42, low + up * 0.3, 0, tip, 4, c, phase)
    spike(brush, at, tip - 0.25, 0.6 + r * 0.2, look.metal ?? [196, 160, 84])
    return tip
  }
  const tip = z + up * (form === 'peak' ? 1.45 : 1.6)
  frustum(roof, at, wide, z - 0.02, wide * 0.72, z + (tip - z) * 0.22, n, c, phase); frustum(roof, at, wide * 0.72, z + (tip - z) * 0.22, 0, tip, n, c, phase)
  spike(brush, at, tip - 0.25, 0.6 + r * 0.16, look.metal)
  return tip
}

/** A turret that comes out of a roof. `z0` is inside the house and `sticks` is how far it reaches over the wall; there it rests on a corbel. */
export function drawTurret(brush: Brush, t: Shape, z0: number, z1: number, sticks: number, look: CrownLook, roofAt: (p: Pt) => number): number {
  const n = sidesOf(t.form), b = bodyRadius(t), phase = phaseOf(t), m = brush.base(look.body), body = bodyOf(t), trim = shade(look.wall, 1.08)
  if (sticks > 0.02) frustum(m, t.at, Math.max(0.1, b - sticks - 0.1), z0 - Math.max(0.5, sticks * 1.3), b, z0, n, shade(look.wall, 0.86), phase)
  frustum(m, t.at, b, z0, b, z1, n, look.wall, phase)
  frustum(brush.detail(look.body), t.at, b + 0.09, z1 - 0.3, b + 0.09, z1 - 0.02, n, trim, phase); disc(brush.detail(look.body), t.at, b + 0.09, z1 - 0.3, n, shade(trim, 0.6), phase, 0, true)
  if (look.timber) for (const p of body) brush.detail('timber').beam([...lerp(p, t.at, 0.02), z0], [...lerp(p, t.at, 0.02), z1 - 0.2], 0.24, 0.24, look.timber)
  if (look.windows) body.forEach((_, i) => {
    const f = facade(body, i), high = Math.min(1.6, z1 - z0 - 1.1), wide = Math.min(0.75, f.len * 0.46)
    if ((n > 6 && i % 2) || f.len < 0.5) return
    const head = z1 - 0.55, low = Math.max(head - high, roofAt(plan(f, f.len / 2, 0.1)) + 0.25), h = head - low, w = Math.min(wide, h * 0.8)
    if (h < 0.6) return
    brush.detail('masonry').polygon(archOutline(f, f.len / 2, low - 0.08, w + 0.24, h + 0.18, 0.03, look.pointed, 2), trim)
    brush.detail('glass').polygon(archOutline(f, f.len / 2, low, w, h, 0.05, look.pointed, 2), i % 4 ? GLASS_DARK : GLASS_LIT)
  })
  return drawCrown(brush, t, z1, look)
}
