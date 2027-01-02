import type { City } from './city.ts'
import { bounds, centroid, dist, dot, lerp, lineDistance, pointInRing, SegmentIndex, sub, type Pt, type Ring } from './geom.ts'

/** Metres between two points of a street where its height is worked out. */
const STEP = 3
/** Humps shorter than this are cut off and hollows filled. Carts need it more than people. */
const EVEN = { road: 55, lane: 34, foot: 28 } as const
/** Slope that is fine; above it a street gets the more even, the steeper it is. */
const FINE = { road: 0.06, lane: 0.09, foot: 0.11 } as const
/** Nobody digs deeper or fills up higher than this. */
const DEEP = 4
/** Only where a side lane would still be a ladder they go on, up to this. */
const DEEPEST = 11, LADDER = 0.5
/** A square is level; only one longer than `LONG` loses `LEVEL` metres of the fall of its land and keeps the rest as an even slope, but never a steeper one than `LEAN`. */
const LONG = 100, LEVEL = 3, LEAN = 0.09
/** Streets come to a place whose height is given no steeper than this, from so far away. */
const RAMP = 0.27, NEAR = 110
/** Farther away than this it may climb as steeply as that. */
const AWAY = 45, UP = 0.45
/** From so far away a street may leave its land by no more than this, whatever the place asks. */
const FREE = 16, MOUND = 12
/** The ground of a level lot reaches so far beyond its edge. */
const BRIM = 5
/** A level place around the middle of a gate. */
const GATE = 5

interface Way { pts: readonly Pt[]; half: number; kind: keyof typeof EVEN }
export interface Paved {
  /** Height of the street whose edge is nearest, and the distance to that edge: negative on the pavement. Null further than `reach`. */
  at: (p: Pt, reach: number) => { z: number; off: number } | null
  /** For every place of `flat` its even slope; null where it is level. */
  leans: (((p: Pt) => number) | null)[]
}

/** How the land leans over a place as a whole, less a fall of `off` metres that is dug away: rise per metre to the east and to the north; null if it can be level. */
export function leanOf(ring: Ring, land: (p: Pt) => number, off = LEVEL): Pt | null {
  const { minX, minY, maxX, maxY } = bounds([ring]), step = Math.max(4, Math.max(maxX - minX, maxY - minY) / 24), c = centroid(ring)
  let n = 0, xx = 0, xy = 0, yy = 0, xz = 0, yz = 0
  // Centred on the samples themselves, so that the mean height drops out.
  const ps: Pt[] = [], zs: number[] = []
  for (let x = minX + step / 2; x < maxX; x += step) for (let y = minY + step / 2; y < maxY; y += step) if (pointInRing([x, y], ring)) { ps.push([x - c[0], y - c[1]]); zs.push(land([x, y])); n++ }
  if (n < 6) return null
  const mx = ps.reduce((s, p) => s + p[0], 0) / n, my = ps.reduce((s, p) => s + p[1], 0) / n, mz = zs.reduce((s, z) => s + z, 0) / n
  ps.forEach((p, i) => { const x = p[0] - mx, y = p[1] - my, z = zs[i]! - mz; xx += x * x; xy += x * y; yy += y * y; xz += x * z; yz += y * z })
  const det = xx * yy - xy * xy
  if (det < 1e-6 * xx * yy) return null
  const gx = (xz * yy - yz * xy) / det, gy = (yz * xx - xz * xy) / det, over = ring.map(p => p[0] * gx + p[1] * gy), fall = Math.max(...over) - Math.min(...over)
  if (fall <= off || fall < 0.01) return null
  const k = Math.min(1 - off / fall, LEAN / Math.hypot(gx, gy))
  return [gx * k, gy * k]
}

/** Points of a line at most `STEP` apart, with all its corners. */
function points(line: readonly Pt[]): Pt[] {
  const out: Pt[] = line.slice(0, 1)
  for (let i = 1; i < line.length; i++) { const a = line[i - 1]!, b = line[i]!, n = Math.max(1, Math.ceil(dist(a, b) / STEP)); for (let k = 1; k <= n; k++) out.push(lerp(a, b, k / n)) }
  return out
}

/**
 * Heights of all streets together. A street follows the land, but cuts off its humps; streets that meet have one height there.
 * `shore` gives the distance to the water, `land` the height of the bare land, `firm` tells where the user made it so, `flat` lists places with one height, some of them given.
 */
export function gradeStreets(city: Pick<City, 'roads' | 'given' | 'own'>, shore: (p: Pt) => number, land: (p: Pt) => number, firm: (p: Pt) => boolean, flat: readonly { ring: Ring; z?: number | ((p: Pt) => number) }[], gates: readonly Pt[], /** Level lots beside the streets, on a slope. */ lots: readonly { ring: Ring; z: number }[] = []): Paved {
  const ways: Way[] = [...city.roads.map(w => ({ pts: w.pts, half: w.width / 2, kind: 'road' as const })), ...[...(city.given?.lanes ?? []), ...(city.own ?? [])].map(w => ({ pts: w.pts, half: w.width / 2, kind: w.foot ? 'foot' as const : 'lane' as const }))]
  const at: Pt[] = [], owner: number[] = [], bare: number[] = [], hold: number[] = [], banks: number[] = [], links: { a: number; b: number; pull: number; len: number; fine: number }[] = [], index = new SegmentIndex(16), ends: { a: number; b: number }[] = []
  ways.forEach((w, k) => {
    let last = -1
    const even = EVEN[w.kind], fine = FINE[w.kind]
    for (const p of points(w.pts)) {
      const s = shore(p)
      if (s < 1) { last = -1; continue }
      const i = at.push(p) - 1
      // Bridges and quays keep their banks.
      if (s < 6) banks.push(i)
      owner.push(k); bare.push(land(p)); hold.push(STEP * (firm(p) ? 40 : 1 + 300 * Math.max(0, 1 - s / 14) ** 2))
      if (last >= 0) { const len = Math.max(0.3, dist(at[last]!, p)); links.push({ a: last, b: i, pull: even * even, len, fine }); index.add(at[last]!, p, k); ends.push({ a: last, b: i }) }
      last = i
    }
  })
  const widest = Math.max(0, ...ways.map(w => w.half)), z = Float64Array.from(bare), fixed = new Uint8Array(at.length)
  for (const i of banks) fixed[i] = 1
  // Where the pavement of one street lies on another, both have the same height.
  at.forEach((p, i) => {
    let best = Infinity, to = -1
    for (const id of index.near(p, widest + 1)) {
      const s = index.segments[id]!
      if (s.owner === owner[i]) continue
      const e = ends[id]!, half = ways[s.owner]!.half
      for (const q of [e.a, e.b]) { const d = dist(p, at[q]!); if (d < half + 1.5 && d < best) { best = d; to = q } }
    }
    if (to >= 0) links.push({ a: i, b: to, pull: 900, len: 0.5, fine: Infinity })
  })
  // How low and how high a street may lie beside places of a given height.
  const lo = new Float64Array(at.length).fill(-Infinity), hi = new Float64Array(at.length).fill(Infinity), given = [...flat.flatMap(({ ring, z }) => (typeof z === 'function' ? [{ ring, z, brim: 1 }] : [])), ...lots.map(({ ring, z }) => ({ ring, z: () => z, brim: BRIM }))].map(o => ({ ...o, box: bounds([o.ring]) }))
  if (given.length) at.forEach((p, i) => {
    if (fixed[i]) return
    const near = given.flatMap(({ ring, z, brim, box: b }) => {
      if (p[0] < b.minX - NEAR || p[0] > b.maxX + NEAR || p[1] < b.minY - NEAR || p[1] > b.maxY + NEAR) return []
      const d = pointInRing(p, ring) ? 0 : lineDistance(p, ring, true)
      if (d >= NEAR) return []
      // On a steep hill the land falls faster than that, and farther away the street goes down with it instead of standing on a wall of earth.
      const level = z(p), by = 0.3 + RAMP * Math.max(0, d - brim) + (UP - RAMP) * Math.max(0, d - AWAY)
      return [{ z: level, by: d > FREE ? Math.max(by, Math.abs(level - bare[i]!) - MOUND) : by }]
    })
    // Where two places are too near to each other for that, both give way alike, and the street climbs evenly from one to the other.
    let much = 1
    near.forEach((a, k) => { for (const b of near.slice(k + 1)) much = Math.max(much, Math.abs(a.z - b.z) / (a.by + b.by)) })
    for (const { z, by } of near) { lo[i] = Math.max(lo[i]!, z - by * much); hi[i] = Math.min(hi[i]!, z + by * much) }
    if (lo[i]! > hi[i]!) lo[i] = hi[i] = (lo[i]! + hi[i]!) / 2
  })
  const beside: { to: number; link: number }[][] = at.map(() => [])
  links.forEach((l, k) => { beside[l.a]!.push({ to: l.b, link: k }); beside[l.b]!.push({ to: l.a, link: k }) })
  const pull = links.map(l => l.pull / l.len)
  const deep = new Float64Array(at.length).fill(DEEP)
  const solve = (rounds: number) => {
    for (let r = 0; r < rounds; r++) {
      links.forEach((l, k) => { const g = Math.abs(z[l.a]! - z[l.b]!) / l.len, much = Math.min(12, Math.max(1, (g / l.fine) ** 2)); pull[k] = pull[k]! * 0.5 + (l.pull / l.len) * much * 0.5 })
      for (let pass = 0; pass < 60; pass++) {
        let most = 0
        for (let n = 0; n < at.length; n++) {
          // To and fro, or a long street would settle slowly.
          const i = pass % 2 ? at.length - 1 - n : n
          if (fixed[i]) continue
          let sum = hold[i]! * bare[i]!, all = hold[i]!
          for (const { to, link } of beside[i]!) { sum += pull[link]! * z[to]!; all += pull[link]! }
          const next = Math.max(0, lo[i]!, Math.min(hi[i]!, Math.max(bare[i]! - deep[i]!, Math.min(bare[i]! + deep[i]!, z[i]! + (sum / all - z[i]!) * 1.6))))
          most = Math.max(most, Math.abs(next - z[i]!))
          z[i] = next
        }
        if (most < 0.004) break
      }
    }
  }
  for (const { ring, z: level } of flat) if (level !== undefined) at.forEach((p, i) => { if (pointInRing(p, ring)) { z[i] = typeof level === 'number' ? level : level(p); fixed[i] = 1 } })
  solve(5)
  // Squares and gates take the height that suits their streets, and then lie level.
  const level = (ids: number[], rise: (p: Pt) => number = () => 0) => { if (!ids.length) return null; const mid = ids.reduce((s, i) => s + z[i]! - rise(at[i]!), 0) / ids.length; for (const i of ids) { z[i] = mid + rise(at[i]!); fixed[i] = 1 } return mid }
  const free = (near: (p: Pt) => boolean) => at.flatMap((p, i) => (!fixed[i] && near(p) ? [i] : []))
  const leans = flat.map(({ ring, z: given }) => {
    if (given !== undefined) return null
    const b = bounds([ring]), g = Math.max(b.maxX - b.minX, b.maxY - b.minY) > LONG ? leanOf(ring, land) : null, c = centroid(ring), ids = free(p => pointInRing(p, ring))
    if (!g) { level(ids); return null }
    const rise = (p: Pt) => (p[0] - c[0]) * g[0] + (p[1] - c[1]) * g[1], mid = level(ids, rise) ?? ring.reduce((s, p) => s + land(p) - rise(p), 0) / ring.length
    return (p: Pt) => mid + rise(p)
  })
  for (const g of gates) level(free(p => dist(p, g) < GATE))
  solve(3)
  for (let turn = 0; turn < 3; turn++) {
    const steep = links.filter(l => l.fine < 1 && ways[owner[l.a]!]!.kind !== 'road' && Math.abs(z[l.a]! - z[l.b]!) / l.len > LADDER && !(fixed[l.a] && fixed[l.b]))
    if (!steep.length) break
    // The digging spreads along the street, or it would only move the step.
    let edge = new Set(steep.flatMap(l => [l.a, l.b]))
    const all = new Set(edge)
    for (let s = 0; s < 8; s++) { const next = new Set<number>(); for (const i of edge) for (const { to } of beside[i]!) if (!all.has(to)) { all.add(to); next.add(to) } edge = next }
    for (const i of all) deep[i] = Math.min(DEEPEST, deep[i]! * 1.45)
    solve(2)
  }
  return {
    leans,
    at: (p, reach) => {
      let off = reach, out: { z: number; off: number } | null = null
      for (const id of index.near(p, reach + widest)) {
        const { a, b, owner: k } = index.segments[id]!, d = sub(b, a), l = dot(d, d), t = l ? Math.max(0, Math.min(1, dot(sub(p, a), d) / l)) : 0, e = dist(p, lerp(a, b, t)) - ways[k]!.half
        if (e < off) { off = e; out = { z: z[ends[id]!.a]! * (1 - t) + z[ends[id]!.b]! * t, off } }
      }
      return out
    },
  }
}
