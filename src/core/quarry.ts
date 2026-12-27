import { bounds, type Pt, type Ring } from './geom.ts'

/** A quarry: `at` is the middle of its ground, `out` leads to the road. The pit lies behind, a yard for the masons in front. */
export interface Quarry { at: Pt; out: Pt }
export const QUARRY = { deep: 78, wide: 62 } as const
/** The pit in metres along `out` and across it. */
const MID = -10, HALF = 26, STEP = 3.2, FACE = 1.3, SHELF = 6.8, LEVELS = 3
const RAMP = { long: 29, half: 2.7 } as const
export const DEEP = STEP * LEVELS

export const quarryRing = ({ at, out: d }: Quarry): Ring => { const a = QUARRY.deep / 2, b = QUARRY.wide / 2; return ([[-a, -b], [a, -b], [a, b], [-a, b]] as const).map(([x, y]): Pt => [at[0] + d[0] * x - d[1] * y, at[1] + d[1] * x + d[0] * y]) }

/** The hole itself, the same for the ground of the scene, the painter and the things that stand in it. */
export class Pit {
  readonly at: Pt
  readonly out: Pt
  /** Lowest height of the edge; all shelves are measured from it. */
  readonly base: number
  /** Height where the ramp begins. */
  private readonly front: number
  /** Below 1 the pit is shallower, where the water is near. */
  readonly k: number
  private readonly seed: number
  /** The ramp goes down on this side. */
  readonly side: 1 | -1
  constructor({ at, out }: Quarry, height: (x: number, y: number) => number) {
    this.at = at; this.out = out
    this.seed = Math.abs(Math.round(at[0] * 7 + at[1] * 13)) % 97
    this.side = this.seed % 2 ? 1 : -1
    this.front = height(...this.pt(MID + HALF + 2, this.ramp))
    this.base = Math.min(this.front, ...this.outline(-1, 16).map(p => height(...p)))
    this.k = Math.max(0.3, Math.min(1, (this.base - 0.9) / DEEP))
  }
  get ramp(): number { return this.side * 8 }
  pt(u: number, v: number): Pt { return [this.at[0] + this.out[0] * u - this.out[1] * v, this.at[1] + this.out[1] * u + this.out[0] * v] }
  uv([x, y]: Pt): readonly [number, number] { const a = x - this.at[0], b = y - this.at[1]; return [a * this.out[0] + b * this.out[1], b * this.out[0] - a * this.out[1]] }
  /** How far the edge is from the middle in this direction. */
  reach(turn: number): number { return HALF * (0.92 + 0.07 * Math.sin(3 * turn + this.seed) + 0.045 * Math.sin(5 * turn + 2 * this.seed)) }
  /** The outline, or the edge of a shelf below it. */
  outline(inner = 0, n = 48): Pt[] { return Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2, r = this.reach(t) - inner; return this.pt(MID + Math.cos(t) * r, Math.sin(t) * r) }) }
  /** Metres inside the edge; negative outside. */
  private inside(u: number, v: number): number { return this.reach(Math.atan2(v, u - MID)) - Math.hypot(u - MID, v) }
  /** Floor of the shelf number `i`, from 1. */
  level(i: number): number { return this.base - STEP * this.k * i }
  /** Metres from the edge of the pit to the foot of the face above a shelf. */
  foot(i: number): number { return (i - 1) * (FACE + SHELF) + FACE }
  get levels(): number { return LEVELS }
  /** Height of the ground at a point where the bare land has the height `z`. */
  floor(p: Pt, z: number): number {
    const [u, v] = this.uv(p), d = this.inside(u, v), start = MID + HALF + 1
    let h = z
    if (d > 0) {
      // Faces of bare rock with shelves between them; the one at the top is as high as the land.
      const i = Math.min(LEVELS - 1, Math.floor(d / (FACE + SHELF))), into = d - i * (FACE + SHELF), top = i ? this.level(i) : z, low = this.level(i + 1), hang = i ? FACE : Math.max(FACE, Math.min(4, 0.22 * (z - low)))
      h = into < hang ? top + ((low - top) * into) / hang : low
    }
    // The ramp is cut into the upper shelves and heaped up over the lower ones.
    const off = Math.max(0, Math.abs(v - this.ramp) - RAMP.half)
    if (off < 6 && u < start && u > start - RAMP.long - 6) { const way = this.front - (this.front - this.base + DEEP * this.k) * Math.min(1, (start - u) / RAMP.long); h = Math.max(way - off * 1.4, Math.min(h, way + off * 2.6)) }
    return Math.min(z, h)
  }
  get box(): ReturnType<typeof bounds> { return bounds([this.outline(-1), [-7, 7].map(v => this.pt(MID + HALF + 1.5, this.ramp + v))]) }
}
