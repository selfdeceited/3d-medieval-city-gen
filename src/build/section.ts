import { dist, signedArea, type Pt } from '../core/geom.ts'
import type { MeshArrays } from '../core/mesh.ts'
import { join, lengthOf, simplify, swell, type Shape } from '../plan/poly.ts'

/** Corners closer than this are one corner. */
const NEAR = 0.04
/** No town wall is thicker, metres. */
const ACROSS = 9
/** What is thinner is a beam or a plank and no wall. */
const PLANK = 0.4

/**
 * Ground plan of finished models: what they cover at a height of `up` metres above the ground.
 * Faces that do not close around anything, such as a plank seen from one side, do not count.
 */
export function sectionOf(parts: readonly MeshArrays[], ground: (x: number, y: number) => number, up: number): Shape {
  const lines: [Pt, Pt][] = []
  for (const { positions: p, indices } of parts) {
    // Height over the plane of the cut, worked out once a corner and only near it.
    const over = new Float32Array(p.length / 3)
    for (let i = 0; i < over.length; i++) over[i] = p[i * 3 + 2]! - ground(p[i * 3]!, p[i * 3 + 1]!) - up
    for (let i = 0; i < indices.length; i += 3) {
      const t = [indices[i]!, indices[i + 1]!, indices[i + 2]!]
      if (t.every(k => over[k]! > 0) || t.every(k => over[k]! <= 0)) continue
      let down: Pt | null = null, rise: Pt | null = null
      for (let k = 0; k < 3; k++) {
        const a = t[k]!, b = t[(k + 1) % 3]!, h = over[a]!, g = over[b]!
        if (h > 0 === g > 0) continue
        const s = h / (h - g), at: Pt = [p[a * 3]! + (p[b * 3]! - p[a * 3]!) * s, p[a * 3 + 1]! + (p[b * 3 + 1]! - p[a * 3 + 1]!) * s]
        if (h > 0) down = at; else rise = at
      }
      // Seen from outside a triangle turns to the left, so along this way the solid lies on the left.
      if (down && rise && dist(down, rise) > 1e-4) lines.push([down, rise])
    }
  }
  return join(closed(chained(lines)))
}

/** Two faces of one wall end side by side, so an end goes on at the nearest beginning. */
function closed({ rings, open }: { rings: Pt[][]; open: Pt[][] }): Shape {
  const left = [...open], all = [...rings]
  while (left.length) {
    const chain = left.pop()!, end = chain.at(-1)!
    let best = -1, near = Math.min(ACROSS, dist(end, chain[0]!))
    const self = near < ACROSS
    left.forEach((l, i) => { const d = dist(end, l[0]!); if (d < near) { near = d; best = i } })
    if (best >= 0) left.push([...chain, ...left.splice(best, 1)[0]!])
    else if (self && chain.length > 2) all.push(chain)
  }
  return all
}

/** Joins pieces head to tail into rings; what stays open comes apart. */
function chained(lines: readonly (readonly [Pt, Pt])[]): { rings: Pt[][]; open: Pt[][] } {
  const key = (x: number, y: number) => `${x},${y}`, grid = new Map<string, number[]>(), used = new Uint8Array(lines.length), rings: Pt[][] = [], open: Pt[][] = []
  const cell = (v: number) => Math.floor(v / NEAR)
  lines.forEach(([a], i) => { const k = key(cell(a[0]), cell(a[1])), l = grid.get(k); if (l) l.push(i); else grid.set(k, [i]) })
  /** The next piece from here; of several the one that turns least, so that solids that touch stay apart. */
  const next = (p: Pt, from: Pt): number => {
    let best = -1, straight = -Infinity
    const dx = p[0] - from[0], dy = p[1] - from[1]
    for (let x = cell(p[0]) - 1; x <= cell(p[0]) + 1; x++) for (let y = cell(p[1]) - 1; y <= cell(p[1]) + 1; y++) for (const i of grid.get(key(x, y)) ?? []) {
      if (used[i]) continue
      const [a, b] = lines[i]!
      if (dist(a, p) > NEAR) continue
      const u = b[0] - a[0], v = b[1] - a[1], c = (u * dx + v * dy) / (Math.hypot(u, v) * Math.hypot(dx, dy) || 1)
      if (c > straight) { straight = c; best = i }
    }
    return best
  }
  lines.forEach((line, first) => {
    if (used[first]) return
    used[first] = 1
    const chain: Pt[] = [line[0], line[1]]
    for (;;) {
      if (chain.length > 3 && dist(chain.at(-1)!, chain[0]!) <= NEAR) { rings.push(chain.slice(0, -1)); return }
      const i = next(chain.at(-1)!, chain.at(-2)!)
      if (i < 0) break
      used[i] = 1
      chain.push(lines[i]![1])
    }
    open.push(chain)
  })
  return { rings, open }
}

/** Shuts gaps nobody can pass and drops posts, planks and crumbs, then takes out needless corners. */
export function tidied(s: Shape, gap: number, least: number): Shape {
  if (!s.length) return s
  const shut = swell(swell(s, gap / 2), -gap / 2)
  return shut.map(r => simplify(r, 0.12, true)).filter(r => { const area = signedArea(r); return r.length > 2 && Math.abs(area) >= least && (area < 0 || (2 * area) / lengthOf(r, true) > PLANK) })
}
