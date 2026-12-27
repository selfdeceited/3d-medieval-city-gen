import type { City } from './city.ts'
import { dist, dot, lerp, pointInRing, SegmentIndex, sub, type Pt, type Ring } from './geom.ts'

/** Metres between two points of a street where its height is worked out. */
const STEP = 3
/** Humps shorter than this are cut off and hollows filled. Carts need it more than people. */
const EVEN = { road: 55, lane: 34, foot: 28 } as const
/** Slope that is fine; above it a street gets the more even, the steeper it is. */
const FINE = { road: 0.06, lane: 0.09, foot: 0.11 } as const
/** Nobody digs deeper or fills up higher than this. */
const DEEP = 4
/** A level place around the middle of a gate. */
const GATE = 5

interface Way { pts: readonly Pt[]; half: number; kind: keyof typeof EVEN }
export interface Paved {
  /** Height of the street whose edge is nearest, and the distance to that edge: negative on the pavement. Null further than `reach`. */
  at: (p: Pt, reach: number) => { z: number; off: number } | null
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
export function gradeStreets(city: Pick<City, 'roads' | 'given' | 'own'>, shore: (p: Pt) => number, land: (p: Pt) => number, firm: (p: Pt) => boolean, flat: readonly { ring: Ring; z?: number }[], gates: readonly Pt[]): Paved {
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
  const beside: { to: number; link: number }[][] = at.map(() => [])
  links.forEach((l, k) => { beside[l.a]!.push({ to: l.b, link: k }); beside[l.b]!.push({ to: l.a, link: k }) })
  const pull = links.map(l => l.pull / l.len)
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
          const next = Math.max(0, bare[i]! - DEEP, Math.min(bare[i]! + DEEP, z[i]! + (sum / all - z[i]!) * 1.6))
          most = Math.max(most, Math.abs(next - z[i]!))
          z[i] = next
        }
        if (most < 0.004) break
      }
    }
  }
  for (const { ring, z: level } of flat) if (level !== undefined) at.forEach((p, i) => { if (pointInRing(p, ring)) { z[i] = level; fixed[i] = 1 } })
  solve(5)
  // Squares and gates take the height that suits their streets, and then lie level.
  const level = (ids: number[]) => { if (!ids.length) return; const mid = ids.reduce((s, i) => s + z[i]!, 0) / ids.length; for (const i of ids) { z[i] = mid; fixed[i] = 1 } }
  const free = (near: (p: Pt) => boolean) => at.flatMap((p, i) => (!fixed[i] && near(p) ? [i] : []))
  for (const f of flat) if (f.z === undefined) level(free(p => pointInRing(p, f.ring)))
  for (const g of gates) level(free(p => dist(p, g) < GATE))
  solve(3)
  return {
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
