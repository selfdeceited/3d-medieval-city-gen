import { Lot } from './halls.ts'
import type { Ring } from './geom.ts'

type Uv = readonly [number, number]
/** A ring of seats around a floor of sand, cut by a passage from the front to the back. The scene, the ground and the plan draw it from here. */
export interface Arena {
  lot: Lot
  /** Much longer than wide: a track for horses with straight sides and a wall along its middle. */
  circus: boolean
  /** How far the seats reach in from the outer wall, and how high they rise there. */
  deep: number
  high: number
  /** Height of the wall between the sand and the lowest seats. */
  podium: number
  /** Width of a covered walk at the top, 0 on a small one. */
  walk: number
  /** Half of the width of the passage. */
  gap: number
  /** Pieces of each half. */
  n: number
  /** The left half of the outline so many metres inside the outer wall, from the front to the back, with n + 1 points. Those with one number stand on one line across the seats. */
  half(d: number): Uv[]
  /** Ends of the wall along the middle of a race track. */
  spine: readonly [Uv, Uv] | null
}

const LONG = 1.9, clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))

export function arenaOf(ring: Ring): Arena {
  const lot = new Lot(ring), A = lot.D - 1.8, B = lot.W - 1.8, small = Math.min(A, B), straight = Math.max(A, B) - small, circus = Math.max(A, B) / small >= LONG, along = A > B
  const deep = clamp(small * (circus ? 0.4 : 0.44), 5.5, circus ? 26 : 40), podium = clamp(1.4 + small * 0.03, 1.8, 3.2), walk = deep > 14 ? 4.4 : 0, gap = clamp(1.6 + small * 0.03, 1.9, 3.6)
  const round = circus ? 2 * Math.PI * small + 4 * straight : Math.PI * (3 * (A + B) - Math.sqrt((3 * A + B) * (A + 3 * B))), n = Math.round(clamp(round / 2 / 5, 12, 72))
  const half = (d: number): Uv[] => {
    if (!circus) { const a = A - d, b = B - d, t = Math.asin(gap / b); return Array.from({ length: n + 1 }, (_, j): Uv => { const w = t + ((Math.PI - 2 * t) * j) / n; return j % n ? [a * Math.cos(w), b * Math.sin(w)] : [(j ? -a : a) * Math.cos(t), gap] }) }
    // The share of every piece is measured at the outer wall, so that the lines across the seats stay straight.
    const r = small - d, first = Math.asin(gap / r), arc = (small * Math.PI) / 2, out: Uv[] = []
    if (along) {
      const bends = Math.max(3, Math.round((n * arc) / (2 * arc + 2 * straight))), rest = Math.max(1, n - 2 * bends)
      for (let i = 0; i <= bends; i++) { const w = first + ((Math.PI / 2 - first) * i) / bends; out.push(i ? [straight + r * Math.cos(w), r * Math.sin(w)] : [straight + r * Math.cos(first), gap]) }
      for (let i = 1; i <= rest; i++) out.push([straight - (2 * straight * i) / rest, r])
      for (let i = 1; i <= bends; i++) { const w = Math.PI / 2 - ((Math.PI / 2 - first) * i) / bends; out.push(i < bends ? [-straight - r * Math.cos(w), r * Math.sin(w)] : [-straight - r * Math.cos(first), gap]) }
      return out
    }
    const bend = Math.max(6, 2 * Math.round((n * arc) / (2 * arc + 2 * straight))), side = Math.max(1, Math.floor((n - bend) / 2))
    for (let i = 0; i <= side; i++) out.push([r, gap + ((straight - gap) * i) / side])
    for (let i = 1; i <= bend; i++) { const w = (Math.PI * i) / bend; out.push([r * Math.cos(w), straight + r * Math.sin(w)]) }
    for (let i = 1; i <= side; i++) out.push([-r, straight - ((straight - gap) * i) / side])
    return out
  }
  const tip = straight - 1
  return { lot, circus, deep, podium, walk, gap, n: half(0).length - 1, high: podium + (deep - walk) * 0.6, half, spine: circus ? (along ? [[-tip, 0], [tip, 0]] : [[0, -tip], [0, tip]]) : null }
}

/** Both halves of the outline, counter-clockwise. */
export const halvesOf = (a: Arena, d: number): [Uv[], Uv[]] => { const left = a.half(d); return [left, left.map(([u, v]): Uv => [u, -v]).reverse()] }
/** The whole outline as one ring, over the passages. */
export const rimOf = (a: Arena, d: number): Ring => halvesOf(a, d).flat().map(([u, v]) => a.lot.p(u, v))
