export function hash(...parts: number[]): number {
  let h = 0x811c9dc5
  for (const p of parts) {
    h = Math.imul(h ^ (p | 0), 0x01000193)
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  }
  return (h ^ (h >>> 13)) >>> 0
}

/** Deterministic random stream (mulberry32). Seed it per object so objects do not affect each other. */
export class Rng {
  private s: number
  constructor(...seed: number[]) { this.s = hash(...seed) }
  next(): number {
    let t = (this.s = (this.s + 0x6d2b79f5) | 0)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  range(a: number, b: number): number { return a + (b - a) * this.next() }
  int(a: number, b: number): number { return Math.floor(this.range(a, b + 1)) }
  chance(p: number): boolean { return this.next() < p }
  pick<T>(items: readonly T[]): T { return items[Math.floor(this.next() * items.length)]! }
}

/** Smooth value noise in 0..1. */
export function noise2(x: number, y: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi
  const s = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
  const v = (a: number, b: number) => hash(a, b, seed) / 4294967296
  const u = s(fx), w = s(fy)
  return (v(xi, yi) * (1 - u) + v(xi + 1, yi) * u) * (1 - w) + (v(xi, yi + 1) * (1 - u) + v(xi + 1, yi + 1) * u) * w
}
