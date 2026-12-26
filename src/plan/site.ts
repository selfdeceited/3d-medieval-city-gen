import { lineDistance, type Pt } from '../core/geom.ts'
import { noise2, Rng } from '../core/random.ts'
import { hectares, sideAngle, type Brief } from './brief.ts'
import { contours, Grid } from './field.ts'
import { band, simplify, soften, type Shape } from './poly.ts'

export interface River { line: Pt[]; width: number }

/** The land before the town. Heights are metres above the sea or the river. */
export interface Site {
  grid: Grid
  /** Radius of a round town of this population. */
  R: number
  height: Float32Array
  /** Metres to the sea, negative in it; a big number when there is none. */
  sea: Float32Array
  /** 0 on a beach, 1 where the shore is a cliff. */
  cliff: Float32Array
  river: River | null
  /** Metres to the bank, negative in the river; a big number when there is none. */
  bank: Float32Array
  /** Direction towards the sea or along the river. */
  facing: number
  water: Shape
  /** Land where one can build: away from the shore and from the edge of a cliff. */
  firm: Shape
}

const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** Joins two distances without a sharp corner. */
const melt = (a: number, b: number, k: number) => { const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / k)); return b * (1 - h) + a * h - k * h * (1 - h) }
const NO_SEA = 1e5
export const SETBACK = 9, CLIFF_SETBACK = 26

export function makeSite(brief: Brief): Site {
  const { seed, site: kind } = brief, r = new Rng(seed, 1), R = Math.sqrt((hectares(brief.population) * 1e4) / Math.PI), grid = new Grid(R * 2.1 + 180, Math.max(3.5, Math.min(14, R / 60)))
  const facing = brief.facing ? sideAngle(brief.facing) : r.range(0, Math.PI * 2), c = Math.cos(facing), s = Math.sin(facing)
  /** Own axes: u towards the sea or along the river, v to the left of it. */
  const own = (x: number, y: number): Pt => [x * c + y * s, y * c - x * s], world = ([u, v]: Pt): Pt => [u * c - v * s, u * s + v * c]
  const n = (x: number, y: number, size: number, k: number) => noise2(x / size + 50, y / size + 50, seed * 7 + k) * 2 - 1
  /** Rolling ground; big towns stand on bigger waves. */
  const rolling = (x: number, y: number, by: number) => by * (0.65 * n(x, y, R * 0.8 + 60, 1) + 0.25 * n(x, y, R * 0.33 + 30, 2) + 0.1 * n(x, y, 45, 3))
  const flip = r.chance(0.5) ? 1 : -1, tall = Math.min(1, R / 420)
  let river: River | null = null
  let sea = (_x: number, _y: number): number => NO_SEA, cliff = (_x: number, _y: number): number => 0, height: (x: number, y: number, d: number, steep: number) => number

  if (kind === 'plain') {
    const rise = world([r.range(-0.5, 0.5) * R, r.range(0.35, 0.6) * R * flip]), up = r.range(5, 11) * tall
    height = (x, y) => 14 + rolling(x, y, 7 * tall + 1) + up * Math.exp(-(((x - rise[0]) ** 2 + (y - rise[1]) ** 2) / (0.3 * R) ** 2))
  } else if (kind === 'ford') {
    const width = r.range(24, 46) + 22 * tall, off = -r.range(0.2, 0.32) * R - width / 2, bend = r.range(0.1, 0.28) * R, phase = r.range(0, 6), wave = r.range(1.5, 2.3) * R, reach = grid.half * 1.6, line: Pt[] = []
    // The bend holds the town: the river comes closest beside the market.
    for (let u = -reach; u <= reach; u += R / 9) line.push(world([u, flip * (off - bend * (1 - Math.cos((u / wave) * Math.PI)) * 0.8 + 0.25 * bend * Math.sin(u / (0.45 * R) + phase))]))
    river = { line: soften(line, 1), width: Math.round(width) }
    const spur = world([r.range(-0.55, 0.55) * R, flip * r.range(0.3, 0.55) * R]), up = r.range(12, 24) * tall
    height = (x, y, d) => { return d < 0 ? Math.max(-4, d * 0.3) : 1.2 * smooth(0, 6, d) + Math.min(1, d / 90) * (2.5 + rolling(x, y, 4)) + 9 * smooth(60, R * 1.6, d) + up * Math.exp(-(((x - spur[0]) ** 2 + (y - spur[1]) ** 2) / (0.27 * R) ** 2)) * smooth(10, 80, d) }
  } else if (kind === 'bay') {
    const shore = r.range(0.62, 0.8) * R, round = r.range(0.45, 0.62) * R, mid = shore + round * r.range(0.05, 0.3), side = r.range(-0.25, 0.25) * R
    sea = (x, y) => { const [u, v] = own(x, y); return melt(shore - u + n(x, y, R * 0.5, 4) * R * 0.09, Math.hypot(u - mid, v - side) - round, R * 0.22) + n(x, y, 60, 5) * 4 }
    // One horn of the bay is a rocky cape, a natural place for the castle.
    const horn: Pt = [shore - 0.12 * R, side + flip * (round + 0.2 * R)], up = r.range(20, 34) * tall
    cliff = (x, y) => { const [u, v] = own(x, y); return smooth(0.42 * R, 0.2 * R, Math.hypot(u - horn[0], v - horn[1])) }
    height = (x, y, d, steep) => { const [u, v] = own(x, y); return 1 + Math.min(1, d / 70) * 2.5 + 14 * tall * smooth(30, R * 1.7, d) + rolling(x, y, 4) * smooth(20, 160, d) + up * Math.exp(-((u - horn[0]) ** 2 + (v - horn[1]) ** 2) / (0.34 * R) ** 2) * smooth(0, 60 - 42 * steep, d) }
  } else if (kind === 'hill') {
    const up = r.range(0.11, 0.16) * Math.min(R, 520), long = r.range(1.05, 1.7), turn = facing, a = Math.cos(turn), b = Math.sin(turn), scarp = r.range(0.45, 0.75)
    height = (x, y) => {
      const p = x * a + y * b, q = y * a - x * b, side = q * flip > 0 ? scarp : 1.15, l = Math.hypot(p / long, q / side) / (0.82 * R) + n(x, y, R * 0.45, 4) * 0.1
      return 12 + rolling(x, y, 5) + up * (0.72 * Math.exp(-l * l * 1.1) + 0.28 * Math.exp(-(l * l) * 9))
    }
  } else {
    const neck = -1.05 * R, tip = r.range(0.62, 0.85) * R, wide = r.range(0.56, 0.68) * R, bend = r.range(-0.2, 0.2) * R, cove = r.range(-0.25, 0.1) * R, bite = r.range(0.24, 0.32) * R, top = r.range(34, 52) * tall
    const axis = (u: number) => bend * smooth(neck, tip, u)
    sea = (x, y) => {
      const [u, v] = own(x, y), t = Math.max(neck - R, Math.min(tip, u)), head = wide * (1 - 0.18 * smooth(neck, tip, u)) - Math.hypot(u - t, v - axis(u))
      const land = -melt(-head, u - neck + 0.15 * R, 0.5 * R) + n(x, y, R * 0.42, 4) * R * 0.1 + n(x, y, 55, 5) * 5
      // A sheltered cove on the lee side for the harbour.
      return melt(land, Math.hypot(u - cove, v - axis(cove) - flip * wide * 1.06) - bite, 0.12 * R)
    }
    /** 1 on the low side of the cape. */
    const lee = (x: number, y: number) => { const [u, v] = own(x, y); return smooth(-0.15 * R, 0.5 * R, (v - axis(u)) * flip) * smooth(0.75 * R, 0.2 * R, u) }
    cliff = (x, y) => (1 - lee(x, y)) * smooth(-1.5 * R, -0.8 * R, own(x, y)[0])
    height = (x, y, d, steep) => {
      const [u] = own(x, y), crest = 8 + rolling(x, y, 4) + top * smooth(-1.3 * R, 0.55 * R, u) * (1 - 0.82 * lee(x, y))
      return 1 + crest * smooth(0, 150 - 130 * steep, d)
    }
  }

  const far = grid.make((x, y) => sea(x, y)), steep = grid.make((x, y) => cliff(x, y))
  // The distance changes evenly, so a third of the points is enough.
  const rare = new Grid(grid.half, grid.cell * 3), wide = river && rare.make((x, y) => lineDistance([x, y], river!.line) - river!.width / 2)
  const bank = wide ? grid.make((x, y) => rare.read(wide, [x, y])) : new Float32Array(grid.size).fill(NO_SEA)
  const heights = grid.make((x, y, k) => (far[k]! < 0 ? Math.max(-14, far[k]! * 0.12) : Math.max(0.4, height(x, y, river ? bank[k]! : far[k]!, steep[k]!) || 0)))
  for (let k = 0; k < grid.size; k++) if (bank[k]! < 0) heights[k] = Math.max(-4, bank[k]! * 0.3)
  const water = far.map(d => -d), firm = far.map((d, k) => d - SETBACK - (CLIFF_SETBACK - SETBACK) * steep[k]!)
  const line = (v: Float32Array) => contours(grid, v, 0).map(q => simplify(q, 1.2, true)).filter(q => q.length > 2)
  return { grid, R, height: heights, sea: far, cliff: steep, river, bank, facing, water: kind === 'bay' || kind === 'cape' ? line(water) : river ? band(river.line, river.width) : [], firm: line(firm) }
}
