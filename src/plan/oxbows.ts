import { add, dist, lerp, lineDistance, scale, signedArea, sub, unit, type Pt, type Ring } from '../core/geom.ts'
import { noise2, type Rng } from '../core/random.ts'
import type { Backwater, Oxbow } from './brief.ts'
import { nearestRiver } from './brooks.ts'
import { join, lengthOf, through, walkLine } from './poly.ts'
import type { River } from './site.ts'

const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const whole = (p: Pt): Pt => [Math.round(p[0]), Math.round(p[1])]

/** The water of an old bend: a ribbon that is widest where the bend is sharpest and runs out where the river has silted up its ends. */
export function oxbowRing({ line, width }: Oxbow): Ring {
  const pts = walkLine(through(line), Math.max(2.5, width * 0.4)), last = pts.length - 1, long = lengthOf(pts), out = Math.min(0.2 * long, 3.5 * width), left: Pt[] = [], right: Pt[] = []
  pts.forEach((p, i) => {
    const s = (i / last) * long, a = pts[Math.max(0, i - 2)]!, b = pts[Math.min(last, i + 2)]!, t = unit(sub(b, a)), n: Pt = [-t[1], t[0]]
    // Reeds and mud have eaten into the shores here and there.
    const half = (width / 2) * (0.22 + 0.78 * smooth(0, out, Math.min(s, long - s)) ** 0.7), eaten = (k: number) => half * (0.84 + 0.32 * noise2(p[0] / (2.6 * width) + k, p[1] / (2.6 * width) + k, 77))
    left.push(add(p, scale(n, eaten(30)))); right.push(add(p, scale(n, -eaten(60))))
  })
  const ring = join([[...left, ...right.reverse()]]).reduce<Ring>((a, r) => (signedArea(r) > signedArea(a) ? r : a), [])
  return ring.map(([x, y]): Pt => [Math.round(x * 10) / 10, Math.round(y * 10) / 10])
}

/** How a river has left its bend. */
interface Bend { /** Metres along the old bed. */ long: number; /** Radians between the river and the bed where the bend began: more makes a closer loop. */ turn: number; /** Leans up or down the river, -1 to 1. */ lean: number; /** Shares of the bed that have dried out at both ends. */ lost: readonly [number, number] }
/** The bed of a free meander from one crossing to the next, by the sine-generated curve of Langbein and Leopold with the lean of Kinoshita. It starts at 0, 0 and swings to the left. */
function meander({ long, turn, lean }: Bend): Pt[] {
  const n = 60, out: Pt[] = [[0, 0]]
  for (let i = 0; i < n; i++) {
    const f = ((i + 0.5) / n) * Math.PI, a = turn * Math.cos(f) + turn ** 3 * ((lean / 24) * Math.sin(3 * f) + Math.cos(3 * f) / 192), p = out.at(-1)!
    out.push([p[0] + (Math.cos(a) * long) / n, p[1] + (Math.sin(a) * long) / n])
  }
  return out
}
/** Lays an old bend against a river, on the side of `to`. Both ends look at the river and stop before it. Null when nothing of it is left. */
function against(river: River, foot: Pt, along: Pt, to: Pt, bend: Bend, width: number, reach?: number): Pt[] | null {
  const n: Pt = [-along[1], along[0]], side = n[0] * (to[0] - foot[0]) + n[1] * (to[1] - foot[1]) >= 0 ? 1 : -1, raw = meander(bend), end = raw.at(-1)!, high = Math.max(...raw.map(p => p[1])), far = reach === undefined ? 0 : Math.max(0, reach - high)
  const bed = raw.map(([x, y]): Pt => add(foot, add(scale(along, x - end[0] / 2), scale(n, side * (y + far)))))
  const kept = bed.slice(Math.round(bend.lost[0] * 60), 61 - Math.round(bend.lost[1] * 60)), free = (p: Pt) => lineDistance(p, river.line) > river.width / 2 + width / 2 + Math.max(7, 0.45 * river.width)
  // The longest piece that keeps off the river.
  let best: Pt[] = [], run: Pt[] = []
  for (const p of [...kept, null]) if (p && free(p)) run.push(p); else { if (run.length > best.length) best = run; run = [] }
  if (best.length < 8 || lengthOf(best) < 6 * width) return null
  const pts = walkLine(best, lengthOf(best) / 8.01).map(whole)
  return pts.length > 3 ? pts : null
}
/** An old bed is narrower than the river: mud and reeds have taken its shores. */
const oldWidth = (river: River) => Math.round(Math.max(5, Math.min(34, river.width * 0.58)))

/** The old bend that fits a place beside a river, as if the river had run there once. Far from any river it lies on its own. */
export function bendAt(at: Pt, rivers: readonly River[]): Oxbow {
  const near = nearestRiver(at, rivers.filter(r => !r.still && !r.brook)), w = near?.river.width ?? 16, width = near ? oldWidth(near.river) : 9
  const river: River = near?.river ?? { width: 0, line: [[1e6, 1e6], [1e6 + 1, 1e6]] }, foot = near?.at ?? add(at, [0, -60]), along = near?.along ?? [1, 0], reach = dist(at, foot) + 0.1 * w
  // Leaning and drying differ from place to place, and are the same whenever the place is asked for.
  const luck = (k: number) => noise2(at[0] / 9 + k, at[1] / 9 - k, 5), form: Omit<Bend, 'long'> = { turn: 1.55 + 0.4 * luck(1), lean: luck(2) * 1.6 - 0.8, lost: luck(3) < 0.5 ? [0.02, 0.05 + 0.14 * luck(4)] : [0.05 + 0.14 * luck(4), 0.02] }
  const high = Math.max(...meander({ ...form, long: 1 }).map(p => p[1])), long = Math.max(9 * w, Math.min(26 * w, reach / high))
  return { line: against(river, foot, along, at, { ...form, long }, width, reach) ?? meander({ ...form, long: 14 * w }).filter((_, i) => i % 8 === 2).map(p => whole(add(at, sub(p, [0, 14 * w * high * 0.6])))), width }
}

/** What a winding river leaves behind by itself: beds of former bends on the outside of its present ones, and a backwater. */
export function leftBehind(river: River, R: number, r: Rng, dry: (p: Pt, room: number) => boolean): { oxbows: Oxbow[]; backwaters: Backwater[] } {
  const pts = walkLine(river.line, 8), n = pts.length, bends: { at: Pt; out: Pt; along: Pt; k: number; round: number }[] = [], span = Math.max(3, Math.round((0.16 * R) / 8))
  for (let i = span; i < n - span; i++) {
    const a = pts[i - span]!, b = pts[i]!, c = pts[i + span]!, m = lerp(a, c, 0.5), l = dist(m, b), chord = dist(a, c)
    if (l > 0.08 * chord && Math.hypot(...b) > 0.62 * R && Math.hypot(...b) < 1.75 * R) bends.push({ at: b, out: unit(sub(b, m)), along: unit(sub(c, a)), k: l, round: (chord * chord) / (8 * l) + l / 2 })
  }
  const oxbows: Oxbow[] = [], backwaters: Backwater[] = [], used: Pt[] = [], width = oldWidth(river)
  for (const { at, out, along, round } of bends.sort((a, b) => b.k - a.k)) {
    if (oxbows.length > 2 && backwaters.length) break
    if (used.some(q => dist(q, at) < 0.6 * R)) continue
    if (oxbows.length > backwaters.length && !backwaters.length) {
      const radius = Math.round(Math.max(18, Math.min(50, 0.05 * R + 10))), spot = whole(add(at, scale(out, river.width / 2 + radius * 1.1 + 4)))
      if (dry(spot, radius + 12)) { used.push(at); backwaters.push({ at: spot, radius }) }
      continue
    }
    // As sharp as the bends that the river has now, and never sharper than a river of this width can turn.
    const turn = r.range(1.4, 1.95), lean = r.range(-0.9, 0.9), lost = r.chance(0.5) ? [0.02, r.range(0.04, 0.22)] as const : [r.range(0.04, 0.22), 0.02] as const
    for (const size of [0.8, 0.6, 0.45]) {
      const long = Math.PI * turn * Math.max(2.3 * river.width, Math.min(6 * river.width, size * round)), line = against(river, at, along, add(at, out), { long, turn, lean, lost }, width)
      if (!line || !walkLine(line, 20).every(p => dry(p, width / 2 + 8)) || oxbows.some(o => line.some(p => lineDistance(p, o.line) < 3 * width))) continue
      used.push(at); oxbows.push({ line, width })
      break
    }
  }
  return { oxbows, backwaters }
}
