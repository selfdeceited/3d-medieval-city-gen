import { cross, dist, dot, outward, sub, unit, type Pt, type Ring } from '../../core/geom.ts'
import { offsetRing, shade, type MaterialId, type Rgb, type V3 } from '../../core/mesh.ts'
import { facade, plate, point, type Brush } from './brush.ts'
import { safeOffset } from './plan.ts'
import { wallProfiles, type Roof } from './roof.ts'

export interface RoofLook {
  cover: MaterialId
  colour: Rgb
  thickness: number
  /** Free overhang per footprint edge. Use one value or 0, so that corners meet. */
  overhang: (edge: number) => number
  ridge: boolean
  /** How far the corners of the eaves turn up, metres. */
  corners?: number
}

/** Roof planes, eaves with a visible edge, and ridge tiles. */
export function drawRoof(brush: Brush, roof: Roof, eave: number, look: RoofLook): void {
  const { ring, faces } = roof, n = ring.length, m = brush.base(look.cover), low = brush.detail(look.cover)
  const out = offsetRing(ring, look.overhang), edgeColour = shade(look.colour, 0.72), under = shade(look.colour, 0.5)
  const flick = look.corners ?? 0
  /** Only a real outer corner turns up, not a bend in a long wall. */
  const turns = ring.map((p, i) => { const a = ring[(i + n - 1) % n]!, b = ring[(i + 1) % n]!; return flick > 0 && look.overhang(i) > 0 && look.overhang((i + n - 1) % n) > 0 && cross(unit(sub(p, a)), unit(sub(b, p))) > 0.35 })
  const lift = (p: V3, dz = 0): V3 => [p[0], p[1], p[2] + eave + dz]
  const near = (p: V3, q: Pt) => Math.abs(p[0] - q[0]) < 5e-3 && Math.abs(p[1] - q[1]) < 5e-3
  /** Continues a roof plane from a known point on it. */
  const slide = (p: V3, q: Pt, nrm: V3) => p[2] - (nrm[0] * (q[0] - p[0]) + nrm[1] * (q[1] - p[1])) / nrm[2]

  // Planes with different pitches meet at one overhanging corner: share the height.
  const corner = ring.map(() => [0, 0] as [number, number])
  for (const f of faces) f.tags.forEach((t, i) => {
    if (t < 0 || !look.overhang(t)) return
    for (const [p, k] of [[f.pts[i]!, t], [f.pts[(i + 1) % f.pts.length]!, (t + 1) % n]] as const)
      if (near(p, ring[k]!)) { corner[k]![0] += slide(p, out[k]!, f.normal); corner[k]![1]++ }
  })

  for (const f of faces) {
    const c = f.pts.length
    m.polygon(f.pts.map(p => lift(p)), look.colour, f.along)
    const outer = (p: V3, inner: V3, edge: number, k: number): V3 => {
      if (near(p, ring[k]!)) return [out[k]![0], out[k]![1], corner[k]![0] / corner[k]![1]]
      const nrm = outward(ring[edge]!, ring[(edge + 1) % n]!), l = Math.hypot(p[0] - inner[0], p[1] - inner[1]) || 1
      let d: Pt = [(p[0] - inner[0]) / l, (p[1] - inner[1]) / l]
      if (dot(d, nrm) < 0.4) d = nrm
      const s = look.overhang(edge) / dot(d, nrm), q: Pt = [p[0] + d[0] * s, p[1] + d[1] * s]
      return [q[0], q[1], d === nrm ? slide(p, q, f.normal) : p[2] + ((p[2] - inner[2]) * s) / l]
    }
    f.tags.forEach((t, i) => {
      const a = f.pts[i]!, b = f.pts[(i + 1) % c]!
      if (t < 0) {
        if (look.ridge && t === -1) ridgeTiles(f.pts, i, f.normal)
        return
      }
      if (!look.overhang(t) || dist([a[0], a[1]], [b[0], b[1]]) < 0.02) return
      const k = (t + 1) % n, th = -look.thickness
      let qa = outer(a, f.pts[(i + c - 1) % c]!, t, t), qb = outer(b, f.pts[(i + 2) % c]!, t, k)
      // Side lines of a short piece may cross before the edge of the eaves: let them meet there.
      if ((qb[0] - qa[0]) * (b[0] - a[0]) + (qb[1] - qa[1]) * (b[1] - a[1]) < 0) { if (near(b, ring[k]!)) qa = qb; else qb = qa }
      const upA = turns[t] && near(a, ring[t]!) ? flick : 0, upB = turns[k] && near(b, ring[k]!) ? flick : 0
      if (upA || upB) {
        // Only the outer edge rises towards the corner; the roof plane behind it stays as it is.
        const l = dist([a[0], a[1]], [b[0], b[1]]), s = Math.min(0.4, 2 / l), between = (p: V3, q: V3, u: number): V3 => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u]
        // A piece too short to bend rises as a whole.
        const stops = (l < 1.2 && upA && upB ? [[0, flick], [1, flick]] : [[0, upA], ...(upA ? [[s, 0]] : []), ...(upB ? [[1 - s, 0]] : []), [1, upB]]) as [number, number][]
        for (let j = 0; j + 1 < stops.length; j++) {
          const [u, h] = stops[j]!, [w, g] = stops[j + 1]!, p0 = between(qa, qb, u), p1 = between(qa, qb, w), i0 = between(a, b, u), i1 = between(a, b, w)
          plate(m, lift(p0, h), lift(p1, g), lift(i1), lift(i0), look.colour, f.along)
          plate(m, lift(p0, h + th), lift(p1, g + th), lift(p1, g), lift(p0, h), edgeColour)
          plate(low, lift(p1, g + th), lift(p0, h + th), lift(i0, th), lift(i1, th), under)
        }
      } else {
        plate(m, lift(qa), lift(qb), lift(b), lift(a), look.colour, f.along)
        plate(m, lift(qa, th), lift(qb, th), lift(qb), lift(qa), edgeColour)
        // Seen only from below, so never from afar.
        plate(low, lift(qb, th), lift(qa, th), lift(a, th), lift(b, th), under)
      }
      // Close the strip where the next edge has none.
      if (near(a, ring[t]!) && !look.overhang((t + n - 1) % n)) plate(m, lift(a, th), lift(qa, th), lift(qa), lift(a), edgeColour)
      if (near(b, ring[k]!) && !look.overhang(k)) plate(m, lift(qb, th), lift(b, th), lift(b), lift(qb), edgeColour)
    })
  }

  function ridgeTiles(pts: V3[], i: number, nrm: V3): void {
    const a = pts[i]!, b = pts[(i + 1) % pts.length]!, l = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (l < 1 || Math.min(a[2], b[2]) < roof.rise * 0.6 || Math.abs(a[2] - b[2]) > l * 0.3) return
    const d: Pt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], w = 0.24, e = 0.12
    const at = (p: V3, s: number, t: number): V3 => {
      const q: Pt = [p[0] + d[0] * s - d[1] * t, p[1] + d[1] * s + d[0] * t]
      return [q[0], q[1], slide(p, q, nrm) + eave + 0.07]
    }
    plate(brush.detail(look.cover), at(a, -e, 0), at(b, e, 0), at(b, e, w), at(a, -e, w), shade(look.colour, 0.82), [d[0], d[1], 0])
  }
}

/** Covered walls end this far below the tiles, hidden by the eaves. Touching the tiles would draw a shadow line on them. */
export const TUCK = 0.12

/** Walls between the eave line and the roof: gables, and the odd strip above a dent in the outline. */
export function drawGables(brush: Brush, roof: Roof, eave: number, material: MaterialId, colour: Rgb, covered: (edge: number) => boolean = () => true): [number, number][][] {
  const profiles = wallProfiles(roof)
  profiles.forEach((p, i) => {
    if (!p.some(q => q[1] > 0.02)) return
    const gap = covered(i) ? TUCK : 0, f = facade(roof.ring, i), top = p.filter(q => q[1] > 0.001).reverse()
    brush.base(material).polygon([point(f, 0, eave - gap), point(f, f.len, eave - gap), ...top.map(([x, z]) => point(f, x, eave + z - gap))], colour)
  })
  return profiles
}

/** Height of a wall profile at a distance along the edge. */
export function profileAt(p: readonly [number, number][], x: number): number {
  for (let i = 0; i + 1 < p.length; i++) {
    const [x0, z0] = p[i]!, [x1, z1] = p[i + 1]!
    if (x >= x0 && x <= x1 && x1 > x0) return z0 + ((z1 - z0) * (x - x0)) / (x1 - x0)
  }
  return 0
}

/** Wall that rises above a flat roof: outer face, coping and inner face. */
export function drawParapet(brush: Brush, ring: Ring, z0: number, z1: number, thickness: number, material: MaterialId, colour: Rgb, coping: Rgb = shade(colour, 0.9)): Ring {
  const m = brush.base(material), inner = safeOffset(ring, () => -thickness)
  const to = inner ?? ring
  ring.forEach((a, i) => {
    const k = (i + 1) % ring.length, b = ring[k]!, c = to[i]!, d = to[k]!
    m.wall(a, b, z0, z1, colour)
    m.wall(d, c, z0, z1, shade(colour, 0.94))
    if (inner) m.quad([a[0], a[1], z1], [b[0], b[1], z1], [d[0], d[1], z1], [c[0], c[1], z1], coping)
  })
  return to
}
