import { bounds, type Pt, type Ring } from '../core/geom.ts'
import type { Shape } from './poly.ts'

/** Values at the corners of a square grid. */
export class Grid {
  readonly x0: number
  readonly y0: number
  readonly cell: number
  readonly nx: number
  readonly ny: number
  constructor(half: number, cell: number) { this.cell = cell; this.nx = this.ny = 2 * Math.ceil(half / cell) + 1; this.x0 = this.y0 = -Math.ceil(half / cell) * cell }
  get size(): number { return this.nx * this.ny }
  get half(): number { return -this.x0 }
  at(k: number): Pt { return [this.x0 + (k % this.nx) * this.cell, this.y0 + Math.floor(k / this.nx) * this.cell] }
  near([x, y]: Pt): number {
    const i = Math.max(0, Math.min(this.nx - 1, Math.round((x - this.x0) / this.cell))), j = Math.max(0, Math.min(this.ny - 1, Math.round((y - this.y0) / this.cell)))
    return j * this.nx + i
  }
  make(f: (x: number, y: number, k: number) => number): Float32Array {
    const out = new Float32Array(this.size)
    for (let j = 0, k = 0; j < this.ny; j++) for (let i = 0; i < this.nx; i++, k++) out[k] = f(this.x0 + i * this.cell, this.y0 + j * this.cell, k)
    return out
  }
  /** Marks the corners where the test holds; it is only asked within `margin` metres of the boxes around the rings, one ring at a time. */
  mark(rings: readonly Ring[], margin: number, test: (p: Pt, ring: Ring) => boolean): Uint8Array {
    const out = new Uint8Array(this.size), first = (v: number) => Math.max(0, Math.ceil((v - margin - this.x0) / this.cell - 1e-6)), last = (v: number) => Math.min(this.nx - 1, Math.floor((v + margin - this.x0) / this.cell + 1e-6))
    for (const r of rings) {
      const b = bounds([r]), i0 = first(b.minX), i1 = last(b.maxX), j1 = last(b.maxY)
      for (let j = first(b.minY); j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * this.nx + i; if (!out[k] && test([this.x0 + i * this.cell, this.y0 + j * this.cell], r)) out[k] = 1 }
    }
    return out
  }
  /** Value between the corners. */
  read(v: ArrayLike<number>, [x, y]: Pt): number {
    const u = Math.max(0, Math.min(this.nx - 1.001, (x - this.x0) / this.cell)), w = Math.max(0, Math.min(this.ny - 1.001, (y - this.y0) / this.cell)), i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, k = j * this.nx + i
    return (v[k]! * (1 - a) + v[k + 1]! * a) * (1 - b) + (v[k + this.nx]! * (1 - a) + v[k + this.nx + 1]! * a) * b
  }
}

/** Corners inside a shape; its holes stay out. */
export function insideOf(g: Grid, s: Shape): Uint8Array {
  const { nx, ny, x0, y0, cell } = g, out = new Uint8Array(g.size), turns = new Uint8Array((nx + 1) * ny)
  // Row by row: an edge that crosses the row turns over everything to the left of it.
  for (const r of s) for (let i = 0, n = r.length - 1; i < r.length; n = i++) {
    const a = r[i]!, b = r[n]!, low = Math.min(a[1], b[1]), high = Math.max(a[1], b[1])
    for (let j = Math.max(0, Math.ceil((low - y0) / cell) - 1); j < ny; j++) {
      const y = y0 + j * cell
      if (y >= high) break
      if (y < low) continue
      const x = ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]
      let c = Math.max(0, Math.min(nx, Math.ceil((x - x0) / cell)))
      while (c < nx && x0 + c * cell < x) c++
      while (c > 0 && x0 + (c - 1) * cell >= x) c--
      turns[j * (nx + 1) + c]! ^= 1
    }
  }
  for (let j = 0; j < ny; j++) for (let i = nx - 1, on = 0; i >= 0; i--) { on ^= turns[j * (nx + 1) + i + 1]!; out[j * nx + i] = on }
  return out
}

/** Mean of the neighbours within about `radius` metres; `weight` leaves cells out. Cells with no weight around them get `empty`. */
export function blur(g: Grid, v: Float32Array, weight: Float32Array, radius: number, empty: number): Float32Array {
  const r = Math.max(1, Math.round(radius / g.cell / 1.7)), { nx, ny } = g
  let a: Float32Array = v.map((x, k) => x * weight[k]!), b: Float32Array = Float32Array.from(weight)
  const pass = (s: Float32Array, n: number, m: number, step: number, line: number): Float32Array => {
    const out = new Float32Array(s.length)
    for (let l = 0; l < m; l++) {
      const o = l * line
      let sum = 0
      for (let i = 0; i < Math.min(n, r); i++) sum += s[o + i * step]!
      for (let i = 0; i < n; i++) { if (i + r < n) sum += s[o + (i + r) * step]!; if (i - r - 1 >= 0) sum -= s[o + (i - r - 1) * step]!; out[o + i * step] = sum }
    }
    return out
  }
  for (let t = 0; t < 3; t++) { a = pass(pass(a, nx, ny, 1, nx), ny, nx, nx, 1); b = pass(pass(b, nx, ny, 1, nx), ny, nx, nx, 1) }
  // Running sums of floats leave a little dust where nothing was added.
  const dust = (2 * r + 1) ** 6 * 1e-4
  return a.map((x, k) => (b[k]! > dust ? x / b[k]! : empty))
}

/** Outlines of the region where the value is above the level. The border of the grid closes them. */
export function contours(g: Grid, v: ArrayLike<number>, level: number): Shape {
  const { nx, ny } = g, next = new Map<number, [number, Pt]>(), w = nx + 2
  const val = (i: number, j: number) => (i < 0 || j < 0 || i >= nx || j >= ny ? -1e9 : v[j * nx + i]! - level)
  // Edge ids: twice the corner, plus one for the edge that goes up.
  const point = (i: number, j: number, up: boolean): Pt => { const a = val(i, j), b = up ? val(i, j + 1) : val(i + 1, j), t = a / (a - b); return [g.x0 + (i + (up ? 0 : t)) * g.cell, g.y0 + (j + (up ? t : 0)) * g.cell] }
  const id = (i: number, j: number, up: boolean) => 2 * ((j + 1) * w + i + 1) + Number(up)
  type Side = 's' | 'e' | 'n' | 'w'
  const edge = (i: number, j: number, s: Side): [number, number, boolean] => (s === 's' ? [i, j, false] : s === 'n' ? [i, j + 1, false] : s === 'w' ? [i, j, true] : [i + 1, j, true])
  const TABLE: readonly (readonly (readonly [Side, Side])[])[] = [[], [['s', 'w']], [['e', 's']], [['e', 'w']], [['n', 'e']], [['s', 'w'], ['n', 'e']], [['n', 's']], [['n', 'w']], [['w', 'n']], [['s', 'n']], [['e', 's'], ['w', 'n']], [['e', 'n']], [['w', 'e']], [['s', 'e']], [['w', 's']], []]
  for (let j = -1; j < ny; j++) for (let i = -1; i < nx; i++) {
    const c = Number(val(i, j) > 0) + 2 * Number(val(i + 1, j) > 0) + 4 * Number(val(i + 1, j + 1) > 0) + 8 * Number(val(i, j + 1) > 0)
    for (const [a, b] of TABLE[c]!) { const from = edge(i, j, a); next.set(id(...from), [id(...edge(i, j, b)), point(...from)]) }
  }
  const out: Ring[] = []
  for (const start of next.keys()) {
    const ring: Pt[] = []
    for (let k = start; next.has(k);) { const [to, p] = next.get(k)!; next.delete(k); ring.push(p); k = to }
    if (ring.length > 2) out.push(ring)
  }
  return out
}

/** Numbers connected cells for which the test holds; the rest get -1. */
export function regions(g: Grid, ok: (k: number) => boolean): Int32Array {
  const out = new Int32Array(g.size).fill(-1), { nx } = g, stack: number[] = []
  let next = 0
  for (let k0 = 0; k0 < g.size; k0++) {
    if (out[k0]! >= 0 || !ok(k0)) continue
    out[k0] = next
    stack.push(k0)
    while (stack.length) { const k = stack.pop()!, x = k % nx; for (const m of [x ? k - 1 : -1, x < nx - 1 ? k + 1 : -1, k - nx, k + nx]) if (m >= 0 && m < g.size && out[m]! < 0 && ok(m)) { out[m] = next; stack.push(m) } }
    next++
  }
  return out
}

const STEPS: readonly (readonly [number, number, number])[] = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1], [2, 1], [1, 2], [-1, 2], [-2, 1], [-2, -1], [-1, -2], [1, -2], [2, -1]].map(([a, b]) => [a!, b!, Math.hypot(a!, b!)] as const)

export interface Travel { cost: Float32Array; from: Int32Array; /** The cell where the search stopped, or -1. */ end: number }

/** Cheapest ways from the sources over the whole grid, or until `done`. `price` is the cost of a step between two cells; Infinity forbids it. `guess` never exceeds the cost still ahead and points the search at one goal. */
export function travel(g: Grid, sources: readonly (readonly [number, number])[], price: (from: number, to: number, metres: number) => number, done?: (k: number) => boolean, guess?: (k: number) => number): Travel {
  const { nx, ny, cell } = g, cost = new Float32Array(g.size).fill(Infinity), from = new Int32Array(g.size).fill(-1), closed = new Uint8Array(g.size)
  const heap: number[] = [], keys: number[] = []
  const push = (k: number, c: number) => {
    let i = heap.length
    heap.push(k); keys.push(c)
    while (i) { const p = (i - 1) >> 1; if (keys[p]! <= c) break; heap[i] = heap[p]!; keys[i] = keys[p]!; i = p }
    heap[i] = k; keys[i] = c
  }
  const pop = (): number => {
    const top = heap[0]!, k = heap.pop()!, c = keys.pop()!, n = heap.length
    if (!n) return top
    let i = 0
    for (;;) { let m = 2 * i + 1; if (m >= n) break; if (m + 1 < n && keys[m + 1]! < keys[m]!) m++; if (keys[m]! >= c) break; heap[i] = heap[m]!; keys[i] = keys[m]!; i = m }
    heap[i] = k; keys[i] = c
    return top
  }
  for (const [k, c] of sources) if (c < cost[k]!) { cost[k] = c; push(k, c) }
  while (heap.length) {
    const k = pop()
    if (closed[k]) continue
    closed[k] = 1
    if (done?.(k)) return { cost, from, end: k }
    const x = k % nx, y = (k - x) / nx
    for (const [dx, dy, l] of STEPS) {
      const a = x + dx, b = y + dy
      if (a < 0 || b < 0 || a >= nx || b >= ny) continue
      const m = b * nx + a
      if (closed[m]) continue
      const c = cost[k]! + price(k, m, l * cell)
      if (c < cost[m]!) { cost[m] = c; from[m] = k; push(m, guess ? c + guess(m) : c) }
    }
  }
  return { cost, from, end: -1 }
}
