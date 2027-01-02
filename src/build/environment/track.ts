import { add, dist, scale, sub, unit, type Pt } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'

/** A path measured by distance, with sideways offsets that stay parallel round bends. */
export class Track {
  readonly length: number
  private readonly pts: readonly Pt[]
  private readonly at: number[] = [0]
  constructor(pts: readonly Pt[]) {
    this.pts = pts
    for (let i = 1; i < pts.length; i++) this.at.push(this.at[i - 1]! + dist(pts[i - 1]!, pts[i]!))
    this.length = this.at.at(-1)!
  }
  dir(s: number): Pt { const i = this.leg(s); return unit(sub(this.pts[i + 1]!, this.pts[i]!)) }
  private leg(s: number): number { let i = 0; while (i < this.pts.length - 2 && s > this.at[i + 1]!) i++; return i }
  /** Offset to the left of the direction of travel. */
  point(s: number, left = 0): Pt {
    const i = this.leg(s), a = this.pts[i]!, d = this.dir(s), n: Pt = [-d[1], d[0]], p = add(a, scale(d, s - this.at[i]!))
    if (!left) return p
    let k = 1, m = n
    for (const j of [i, i + 1]) if (j > 0 && j < this.pts.length - 1 && Math.abs(s - this.at[j]!) < 1e-6) {
      const e = unit(sub(this.pts[j + 1]!, this.pts[j]!)), f = unit(sub(this.pts[j]!, this.pts[j - 1]!))
      m = unit([-(e[1] + f[1]), e[0] + f[0]])
      k = 1 / Math.max(0.5, m[0] * n[0] + m[1] * n[1])
    }
    return add(p, scale(m, left * k))
  }
  corners(): number[] { return this.at }
}

/** Moves both ends inland until they stand on proper ground. */
export function onLand(path: readonly Pt[], ground: Ground): Pt[] {
  const reach = (end: Pt, before: Pt): Pt => {
    const d = unit(sub(end, before))
    for (let t = 0; t <= 14; t += 0.5) { const p = add(end, scale(d, t)); if (ground.height(...p) > -0.12) return p }
    return end
  }
  const out = path.slice()
  out[0] = reach(path[0]!, path[1]!)
  out[out.length - 1] = reach(path.at(-1)!, path.at(-2)!)
  return out
}
