import { cross, dist, sub, unit, type Pt, type Ring } from '../../core/geom.ts'
import { shade, type Rgb, type V3 } from '../../core/mesh.ts'
import { block, facade, panel, plan, plate, point, strip, type Brush, type Facade } from './brush.ts'
import { ridgeOf, roofHeight, type Roof } from './roof.ts'

/** Ends of the crossing logs at the outer corners of a wall. */
export function logEnds(brush: Brush, ring: Ring, free: (edge: number) => boolean, z0: number, z1: number, c: Rgb): void {
  const n = ring.length, m = brush.base('logs')
  ring.forEach((_, i) => {
    const k = (i + n - 1) % n, a = facade(ring, k), b = facade(ring, i), turn = cross(a.d, b.d)
    if (turn < 0.5 || !free(k) || !free(i) || a.len < 1.5 || b.len < 1.5) return
    // One bundle runs on past the corner along each wall.
    for (const [f, x, s] of [[a, a.len, 1], [b, 0, -1]] as const) {
      const from = f.a, q = (t: number, o: number): Pt => [from[0] + f.d[0] * (x + s * t) + f.n[0] * o, from[1] + f.d[1] * (x + s * t) + f.n[1] * o], w = 0.24, far = 0.3
      const [p0, p1, p2, p3] = [q(0, 0.02), q(far, 0.02), q(far, -w), q(0, -w)], end = shade(c, 1.12)
      const side = (u: Pt, v: Pt, colour: Rgb) => { if (s > 0) m.wall(u, v, z0, z1, colour); else m.wall(v, u, z0, z1, colour) }
      side(p0, p1, c); side(p1, p2, end); side(p2, p3, c)
      const cap: V3[] = [[...p0, z1], [...p1, z1], [...p2, z1], [...p3, z1]]
      m.polygon(s > 0 ? cap.reverse() : cap, c)
    }
  })
}

/** Carved board around a window with a pointed crown and a scalloped foot. The window itself covers its middle. */
export function drawCarving(brush: Brush, f: Facade, x: number, z: number, width: number, height: number, c: Rgb): void {
  const m = brush.detail('plaster'), w = width / 2 + 0.24, top = z + height + 0.12, p = (a: number, b: number) => point(f, x + a, b, 0.03)
  m.polygon([p(-w, z - 0.18), p(w, z - 0.18), p(w, top), p(w + 0.1, top + 0.06), p(w * 0.45, top + 0.16), p(0, top + 0.46), p(-w * 0.45, top + 0.16), p(-w - 0.1, top + 0.06), p(-w, top)], c)
  m.polygon([p(-w, z - 0.18), p(-w * 0.5, z - 0.42), p(0, z - 0.22), p(w * 0.5, z - 0.42), p(w, z - 0.18)], shade(c, 0.9))
}

/** Boards that hide the ends of the roof at a gable, with a carved tongue under the ridge. */
export function drawBargeboards(brush: Brush, f: Facade, profile: readonly [number, number][], apex: readonly [number, number], eave: number, reach: number, thickness: number, c: Rgb): void {
  const m = brush.detail('planks'), off = reach + 0.03
  for (let i = 0; i + 1 < profile.length; i++) {
    const [x0, z0] = profile[i]!, [x1, z1] = profile[i + 1]!
    if (Math.hypot(x1 - x0, z1 - z0) < 0.4 || Math.max(z0, z1) < 0.3) continue
    strip(m, f, x0, eave + z0 - thickness, x1, eave + z1 - thickness, 0.3, off, c)
  }
  const [x, z] = apex, top = eave + z
  m.polygon([[-0.17, 0], [-0.17, -1], [0, -1.3], [0.17, -1], [0.17, 0]].map(([a, h]) => point(f, x + a!, top + h!, off + 0.02)), shade(c, 1.05))
}

/** Beasts that look out from both ends of the ridge. */
export function drawBeasts(brush: Brush, roof: Roof, eave: number, reach: number, size: number, c: Rgb): void {
  const line = ridgeOf(roof)
  if (!line) return
  const m = brush.base('planks')
  for (const [p, q] of [line, [line[1], line[0]]] as const) {
    const d = unit(sub([p[0], p[1]], [q[0], q[1]])), at = (x: number, z: number): V3 => [p[0] + d[0] * (reach + x * size), p[1] + d[1] * (reach + x * size), eave + p[2] + z * size]
    if (dist([p[0], p[1]], [q[0], q[1]]) < 1.5) continue
    m.beam(at(-0.9, 0), at(0.35, 0.45), 0.2 * size, 0.34 * size, c)
    m.beam(at(0.3, 0.38), at(0.5, 1.15), 0.18 * size, 0.28 * size, c)
    m.beam(at(0.4, 1.08), at(1.15, 0.98), 0.17 * size, 0.24 * size, shade(c, 1.12))
    m.beam(at(0.45, 1.15), at(0.15, 1.5), 0.08 * size, 0.1 * size, shade(c, 0.85))
  }
}

/** Neck and head of a horse in profile, looking along x; a unit is as long as the head. */
const HORSE: readonly Pt[] = [[-0.16, -0.1], [0.2, -0.3], [0.46, 0.4], [0.66, 0.42], [1, 0.14], [1.14, 0.3], [0.8, 0.82], [0.66, 1.14], [0.52, 0.96], [0.2, 0.74], [-0.02, 0.36]]
/** Carved boards that cross over both gables and end in heads of horses, one looking to each side. */
export function drawHorses(brush: Brush, roof: Roof, eave: number, reach: number, size: number, c: Rgb): void {
  const line = ridgeOf(roof)
  if (!line || dist([line[0][0], line[0][1]], [line[1][0], line[1][1]]) < 1.5) return
  const m = brush.base('planks')
  for (const [p, q] of [line, [line[1], line[0]]] as const) {
    const d = unit(sub([p[0], p[1]], [q[0], q[1]])), thick = 0.16 * size
    for (const side of [1, -1]) {
      // The boards lie one before the other where they cross.
      const off = reach - 0.1 + (side > 0 ? thick : 0), at = ([x, z]: Pt, back: number): V3 => [p[0] + d[0] * (off - back) - d[1] * side * x * size, p[1] + d[1] * (off - back) + d[0] * side * x * size, eave + p[2] + z * size]
      const outline = side > 0 ? HORSE : [...HORSE].reverse(), tone = side > 0 ? c : shade(c, 0.9)
      m.polygon(outline.map(o => at(o, 0)), tone)
      m.polygon([...outline].reverse().map(o => at(o, thick)), tone)
      outline.forEach((o, i) => { const e = outline[(i + 1) % outline.length]!; m.polygon([at(o, 0), at(o, thick), at(e, thick), at(e, 0)], shade(c, 0.78)) })
    }
  }
}

/** Gallery along a wall: floor on brackets, a railing of boards and flowers on it. */
export function drawBalcony(brush: Brush, f: Facade, x0: number, x1: number, z: number, depth: number, wood: Rgb, flowers: Rgb | null): void {
  const m = brush.detail('planks'), top = z + 0.95, dark = shade(wood, 0.7), rim: Facade = { ...f, a: plan(f, 0, depth - 0.08) }
  block(m, f, x0, x1, z - 0.16, z, depth, dark, true)
  panel(m, rim, x0, x1, z + 0.14, top - 0.1, 0.03, wood)
  plate(m, point(f, x1, z + 0.14, depth - 0.08), point(f, x0, z + 0.14, depth - 0.08), point(f, x0, top - 0.1, depth - 0.08), point(f, x1, top - 0.1, depth - 0.08), dark)
  block(m, rim, x0 - 0.05, x1 + 0.05, top - 0.1, top, 0.14, shade(wood, 1.15), true)
  for (const x of [x0, x1]) {
    const s = x === x0 ? 1 : -1, a = x + s * 0.01, side = [point(f, a, z + 0.1, depth), point(f, a, z + 0.1, 0), point(f, a, top, 0), point(f, a, top, depth)]
    m.polygon(side, wood); m.polygon(side.slice().reverse(), wood)
  }
  const n = Math.max(2, Math.round((x1 - x0) / 2.6) + 1)
  for (let i = 0; i < n; i++) { const x = x0 + 0.12 + ((x1 - x0 - 0.24) * i) / (n - 1); strip(m, f, x, z - 0.95, x, z - 0.16, 0.14, 0.05, dark); m.beam(point(f, x, z - 0.9, 0.05), point(f, x, z - 0.14, depth * 0.8), 0.1, 0.1, dark) }
  if (!flowers) return
  block(brush.detail('plaster'), { ...f, a: plan(f, 0, depth - 0.02) }, x0 + 0.2, x1 - 0.2, top - 0.3, top - 0.08, 0.24, [104, 72, 50], true)
  for (let x = x0 + 0.3; x + 0.5 < x1; x += 0.75) block(brush.detail('plaster'), { ...f, a: plan(f, 0, depth) }, x, x + 0.5, top - 0.1, top + 0.16, 0.22, Math.round(x * 3) % 3 ? flowers : [92, 128, 62])
}

/** Poles across a shallow roof with stones on them. */
export function drawRoofStones(brush: Brush, roof: Roof, eave: number): void {
  const wood = brush.detail('timber'), rock = brush.detail('masonry')
  let left = 14
  for (const face of roof.faces) {
    const i = face.tags.findIndex((t, k) => t >= 0 && face.pts[k]![2] < 0.01 && face.pts[(k + 1) % face.pts.length]![2] < 0.01)
    if (i < 0) continue
    const f = facade(roof.ring, face.tags[i]!), deep = Math.max(...face.pts.map(p => -((p[0] - f.a[0]) * f.n[0] + (p[1] - f.a[1]) * f.n[1])))
    for (const s of [0.5, deep * 0.55]) {
      const row: V3[] = []
      for (let x = 0.6; x < f.len - 0.4; x += 1.9) { const p = plan(f, x, -s), here = roofHeight(roof, p); if (here?.face === face) row.push([p[0], p[1], eave + here.z]) }
      if (row.length < 2 || deep < 1.6) continue
      const up = (p: V3, h: number): V3 => [p[0], p[1], p[2] + h]
      wood.beam(up(row[0]!, 0.08), up(row.at(-1)!, 0.08), 0.14, 0.14, [104, 88, 72])
      for (const [k, p] of row.entries()) if (left > 0) { left--; const r = 0.36 + ((k * 7) % 5) * 0.05; rock.box([p[0], p[1]], [f.d[0] + f.n[0] * ((k % 3) - 1) * 0.4, f.d[1] + f.n[1] * ((k % 3) - 1) * 0.4], r * 1.2, r, p[2] - 0.05, p[2] + r * 0.75, k % 2 ? [150, 148, 142] : [128, 126, 122]) }
    }
  }
}

/** Heavy ridge with raised ends, as on tiled roofs of the east. */
export function drawRidge(brush: Brush, roof: Roof, eave: number, c: Rgb): void {
  const line = ridgeOf(roof)
  if (!line) return
  const [p, q] = line, l = dist([p[0], p[1]], [q[0], q[1]]), m = brush.base('plaster')
  if (l < 1.2 || Math.abs(p[2] - q[2]) > 0.5) return
  const d = unit(sub([q[0], q[1]], [p[0], p[1]])), at = (o: V3, s: number, h: number): V3 => [o[0] + d[0] * s, o[1] + d[1] * s, eave + o[2] + h]
  m.beam(at(p, -0.1, 0.16), at(q, 0.1, 0.16), 0.34, 0.36, c)
  m.beam(at(p, 0.25, 0.3), at(p, -0.45, 0.85), 0.26, 0.3, c)
  m.beam(at(q, -0.25, 0.3), at(q, 0.45, 0.85), 0.26, 0.3, c)
}
