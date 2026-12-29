import { noise2 } from '../core/random.ts'
import type { Hill, HillLook, Ridge } from './brief.ts'
import { through, walkLine } from './poly.ts'

/** A height of the brief: metres that it adds at a point, and how far it reaches as a share of its foot: 0 on the top, 1 at the foot. */
export interface Rise { up: (x: number, y: number) => number; far: (x: number, y: number) => number; height: number; /** Its sides may be too steep for a house. */ bold: boolean }

const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** Where a flat top ends, and where the rim of a crater runs, as shares of the way to the foot. */
const TABLE = 0.5, RIM = 0.36, BOWL = 0.55

/** Height at a share of the way from the top to the foot, 1 on the top. */
export function slopeOf(t: number, { top = 'round', steep = 1 }: HillLook): number {
  if (top === 'flat') return t < TABLE ? 1 : Math.exp(-(((t - TABLE) / 0.28) ** (2 * steep)))
  // A point that is not quite a needle.
  if (top === 'sharp') return Math.exp(-(((Math.sqrt(t * t + 0.0016) - 0.04) / 0.4) ** (0.75 + 0.35 * steep)))
  if (top === 'crater') return t < RIM ? 1 - BOWL * (1 - smooth(0, RIM, t)) : Math.exp(-(((t - RIM) / 0.36) ** (2 * steep)))
  return Math.exp(-((t / 0.6) ** (2 * steep)))
}

/** Spurs and gullies: `t` where the foot comes nearer or goes away, and how much of the height is left there. */
function worn(rough: number, size: number, seed: number): (x: number, y: number) => readonly [number, number] {
  const n = (x: number, y: number, s: number, k: number) => noise2(x / s + 130, y / s + 130, seed * 5 + k) * 2 - 1
  return (x, y) => [1 + rough * (0.34 * n(x, y, size * 0.7, 1) + 0.24 * n(x, y, size * 0.3, 2)), 1 + rough * (0.22 * n(x, y, size * 0.45, 3) + 0.08 * n(x, y, size * 0.16, 4))]
}

function hillOf(h: Hill, seed: number): Rise {
  const { at, radius, height, long = 1, turn = 0, rough = 0 } = h, plain = !h.top && h.steep === undefined && long === 1 && !rough
  // The usual hill keeps the height it always had, to the last bit.
  if (plain) return { height, bold: false, far: (x, y) => Math.hypot(x - at[0], y - at[1]) / radius, up: (x, y) => height * Math.exp(-((Math.hypot(x - at[0], y - at[1]) / (radius * 0.6)) ** 2)) }
  const a = (turn * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), wear = worn(rough, radius, seed)
  const far = (x: number, y: number) => { const u = x - at[0], v = y - at[1]; return Math.hypot((u * c + v * s) / long, v * c - u * s) / radius }
  return { height, bold: true, far, up: (x, y) => { const t = far(x, y); if (t > 3) return 0; const [k, l] = rough ? wear(x, y) : [1, 1]; return height * l * slopeOf(t * k, h) * smooth(3, 2, t) } }
}

function ridgeOf(o: Ridge, seed: number): Rise {
  const { width, height, rough = 0 } = o, half = width / 2, pts = walkLine(through(o.line), Math.max(4, half * 0.2)), at: number[] = [0], wear = worn(rough, half, seed)
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]))
  const whole = at.at(-1)!, end = Math.min(whole * 0.45, half * 1.6)
  const near = (x: number, y: number): [number, number] => {
    let best = Infinity, along = 0
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1]!, dx = pts[i]![0] - ax, dy = pts[i]![1] - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0, d = (x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2
      if (d < best) { best = d; along = at[i - 1]! + Math.sqrt(l) * t }
    }
    return [Math.sqrt(best) / half, along]
  }
  // The crest comes down to both ends, and a rough one has peaks and passes.
  const crest = (s: number) => (0.5 + 0.5 * smooth(0, end, Math.min(s, whole - s))) * (1 - rough * 0.5 * smooth(0.45, 0.8, noise2(s / (half * 1.3) + 40, 7.5, seed + 77)))
  return { height, bold: true, far: (x, y) => near(x, y)[0], up: (x, y) => { const [t, s] = near(x, y); if (t > 3) return 0; const [k, l] = rough ? wear(x, y) : [1, 1]; return height * l * crest(s) * slopeOf(t * k, o) * smooth(3, 2, t) } }
}

export const risesOf = ({ hills = [], ridges = [], seed }: { hills?: readonly Hill[]; ridges?: readonly Ridge[]; seed: number }): Rise[] => [...hills.map((h, i) => hillOf(h, seed + i * 31)), ...ridges.map((o, i) => ridgeOf(o, seed + 900 + i * 31))]
