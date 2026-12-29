import { hash } from '../../core/random.ts'
import { PAVINGS, type Paving } from '../../core/options.ts'

/** Ground surfaces in texture order: the pavings, then bare soil and grass between them. */
export const LAYERS = [...PAVINGS, 'turf'] as const
export type Layer = Paving | 'turf'
export const LAYER_SIZE = 512
/** A slope of 1 in a stored normal. */
export const SLOPE = 1.6

/** Height 0..1 and lightness (1 = average) at a point of a tile; u and v run 0..1. */
type Pattern = (u: number, v: number) => readonly [height: number, tone: number]
interface Recipe { metres: number; relief: number; at: Pattern }

const rand = (a: number, b: number, c: number) => (hash(a, b, c) >>> 0) / 2 ** 32
const mod = (a: number, n: number) => ((a % n) + n) % n
const clamp = (v: number) => Math.max(0, Math.min(1, v))
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }

/** Value noise that repeats after n cells. */
function noise(u: number, v: number, n: number, seed: number, m = n): number {
  const x = u * n, y = v * m, i = Math.floor(x), j = Math.floor(y), s = smooth(0, 1, x - i), t = smooth(0, 1, y - j)
  const at = (a: number, b: number) => rand(mod(a, n), mod(b, m), seed), a = at(i, j), c = at(i, j + 1)
  return (a + (at(i + 1, j) - a) * s) * (1 - t) + (c + (at(i + 1, j + 1) - c) * s) * t
}
const cloud = (u: number, v: number, n: number, seed: number) => noise(u, v, n, seed) * 0.5 + noise(u, v, n * 2, seed + 1) * 0.3 + noise(u, v, n * 4, seed + 2) * 0.2

/** Cells round scattered points: depth inside the cell and which cell it is. */
function cells(u: number, v: number, n: number, jitter: number, seed: number): [edge: number, id: number] {
  const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y)
  let first = 9, second = 9, id = 0
  for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
    const p = mod(a, n), q = mod(b, n), d = Math.hypot(a + 0.5 + (rand(p, q, seed) - 0.5) * jitter - x, b + 0.5 + (rand(p, q, seed + 1) - 0.5) * jitter - y)
    if (d < first) { second = first; first = d; id = q * n + p } else if (d < second) second = d
  }
  return [second - first, id]
}

/** Depth inside a rounded block, in units of its cell; x and y are measured from its middle. */
const block = (x: number, y: number, w: number, h: number, r: number) => {
  const a = Math.abs(x) - w / 2 + r, b = Math.abs(y) - h / 2 + r
  return r - Math.hypot(Math.max(a, 0), Math.max(b, 0)) - Math.min(Math.max(a, b), 0)
}

/** Courses of blocks with uneven joints. */
const coursed = (rows: number, cols: number, gap: number, round: number, spread: number, seed: number): Pattern => (u, v) => {
  const y = v * rows, row = Math.floor(y), shift = rand(row, 1, seed) * 0.4 + (row % 2) * 0.5, x = u * cols + shift, i = Math.floor(x)
  const cut = (k: number) => k + (rand(mod(k, cols), row, seed + 1) - 0.5) * 0.45
  const k = x < cut(i) ? i - 1 : x >= cut(i + 1) ? i + 1 : i, a = cut(k), b = cut(k + 1), wide = rows / cols
  const d = block((x - (a + b) / 2) * wide, y - row - 0.5, (b - a) * wide - gap, 1 - gap, round), id = mod(k, cols)
  const rough = cloud(u, v, 32, seed + 5), sunk = rand(id, row, seed + 2)
  return [d < 0 ? 0.12 * rough : 0.14 + smooth(0, round * 1.1, d) * (0.6 + sunk * 0.16) + rough * 0.1, d < 0 ? 0.5 : (1 + (rand(id, row, seed + 3) - 0.5) * spread) * (0.9 + rough * 0.2)]
}

const BOARDS = coursed(20, 2, 0.07, 0.05, 0.34, 83)

const RECIPES: Record<Layer, Recipe> = {
  cobble: {
    metres: 2.6, relief: 0.045, at: (u, v) => {
      const [d, id] = cells(u, v, 14, 0.62, 11), rough = cloud(u, v, 32, 12), top = smooth(0.05, 0.62, d)
      return [d < 0.07 ? 0.1 * rough : 0.1 + Math.sqrt(top) * (0.66 + rand(id, 0, 13) * 0.16) + rough * 0.08, 0.48 + smooth(0.05, 0.2, d) * (0.52 + (rand(id, 1, 13) - 0.5) * 0.42) * (0.9 + rough * 0.2)]
    },
  },
  setts: { metres: 2.4, relief: 0.026, at: coursed(18, 12, 0.13, 0.26, 0.36, 21) },
  flags: { metres: 4.2, relief: 0.022, at: coursed(6, 4, 0.045, 0.06, 0.24, 31) },
  brick: {
    metres: 1.92, relief: 0.014, at: (u, v) => {
      // Herringbone: every brick covers two cells, lying and standing in turn.
      const n = 16, x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), k = mod(i - j, 4), lying = k < 2
      const a = k === 1 ? i - 1 : i, b = k === 2 ? j - 1 : j, d = lying ? block(x - a - 1, y - b - 0.5, 1.9, 0.9, 0.1) : block(x - a - 0.5, y - b - 1, 0.9, 1.9, 0.1)
      const p = mod(a, n), q = mod(b, n), rough = cloud(u, v, 40, 41)
      return [d < 0 ? 0.1 : 0.2 + smooth(0, 0.12, d) * (0.55 + rand(p, q, 42) * 0.12) + rough * 0.12, d < 0 ? 0.62 : (1 + (rand(p, q, 43) - 0.5) * 0.46) * (0.9 + rough * 0.2)]
    },
  },
  gravel: {
    metres: 1.8, relief: 0.022, at: (u, v) => {
      const [d, id] = cells(u, v, 42, 0.9, 51), [e, big] = cells(u, v, 17, 0.9, 53), stone = rand(big, 2, 54) > 0.72 && e > 0.16
      return stone ? [0.55 + smooth(0.16, 0.7, e) * 0.45, 0.95 + rand(big, 3, 54) * 0.35] : [smooth(0, 0.6, d) * (0.3 + rand(id, 0, 52) * 0.35), 0.72 + smooth(0, 0.3, d) * 0.1 + rand(id, 1, 52) * 0.42]
    },
  },
  earth: {
    metres: 5, relief: 0.05, at: (u, v) => {
      const [d, id] = cells(u, v, 72, 0.9, 61), base = cloud(u, v, 7, 62), fine = cloud(u, v, 64, 65), grit = noise(u, v, 256, 69), pebble = rand(id, 0, 63) > 0.86 ? smooth(0.2, 0.7, d) : 0
      return [base * 0.5 + fine * 0.24 + grit * 0.08 + pebble * 0.18, 0.5 + base * 0.36 + fine * 0.44 + grit * 0.22 + pebble * (0.15 + rand(id, 1, 63) * 0.45)]
    },
  },
  // Boards of a deck with the grain along them.
  planks: {
    metres: 4.8, relief: 0.014, at: (u, v) => {
      const [h, tone] = BOARDS(u, v), grain = noise(u, v, 10, 81, 240) * 0.6 + noise(u, v, 26, 82, 480) * 0.4
      return [h * 0.86 + grain * 0.14, tone * (0.8 + grain * 0.4)]
    },
  },
  turf: {
    metres: 3, relief: 0.07, at: (u, v) => {
      const tuft = cloud(u, v, 9, 71), blade = noise(u, v, 128, 73, 42) * 0.5 + noise(u, v, 46, 74, 128) * 0.5
      return [tuft * 0.45 + blade * 0.55, 0.3 + tuft * 0.5 + blade * 0.9]
    },
  },
}

export const layerMetres: readonly number[] = LAYERS.map(l => RECIPES[l].metres)

/** Tiles of all layers one after another: slope east, slope north, lightness (half = average), height. */
export function pavementTiles(size = LAYER_SIZE): Uint8Array {
  const out = new Uint8Array(size * size * 4 * LAYERS.length), h = new Float32Array(size * size), tone = new Float32Array(size * size)
  LAYERS.forEach((layer, l) => {
    const { at, metres, relief } = RECIPES[layer], slope = (relief * size) / metres / 2 / SLOPE
    let sum = 0
    for (let y = 0, k = 0; y < size; y++) for (let x = 0; x < size; x++, k++) { const [a, b] = at((x + 0.5) / size, (y + 0.5) / size); h[k] = a; sum += tone[k] = b }
    const mean = sum / h.length, byte = (v: number) => Math.max(0, Math.min(255, Math.round(v)))
    for (let y = 0, k = 0, o = l * size * size * 4; y < size; y++) for (let x = 0; x < size; x++, k++, o += 4) {
      const west = h[y * size + mod(x - 1, size)]!, east = h[y * size + ((x + 1) % size)]!, south = h[mod(y - 1, size) * size + x]!, north = h[((y + 1) % size) * size + x]!
      out[o] = byte(128 + (west - east) * slope * 127); out[o + 1] = byte(128 + (south - north) * slope * 127)
      // The average stays at the colour the user picked.
      out[o + 2] = byte((tone[k]! / mean) * 127.5); out[o + 3] = byte(h[k]! * 255)
    }
  })
  return out
}
