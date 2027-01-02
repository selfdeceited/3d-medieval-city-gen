import { add, dist, lerp, scale, sub, unit, type Pt } from './geom.ts'
import type { Pt3 } from './marks.ts'
import { Rng } from './random.ts'

/** What is worth seeing from the air. */
export interface Sights {
  centre: Pt
  radius: number
  /** Main roads. */
  streets: readonly (readonly Pt[])[]
  rivers: readonly (readonly Pt[])[]
  /** Big buildings with half their width, the best first. */
  landmarks: readonly { at: Pt; size: number }[]
  squares: readonly Pt[]
}
/** Heights: the bare ground or the water, and the highest thing that stands there. */
export interface Heights { ground: (x: number, y: number) => number; top: (x: number, y: number) => number }
/** One move of the camera. Both lines are passed in the same time, at an even pace. */
export interface Move { kind: 'around' | 'street' | 'landmark' | 'river' | 'roofs' | 'rise'; eye: Pt3[]; look: Pt3[]; seconds: number }
type Work<T> = Generator<undefined, T>

/** Metres between the points that are looked at, and over the roofs at least. */
const STEP = 6, CLEAR = 7
/** A street is flown through at this height, where nothing hangs over it. */
const LOW = 6.4, FREE = 4.6
const TAU = Math.PI * 2

/** Points at even steps along a line. */
export function even(line: readonly Pt[], step = STEP): Pt[] {
  const out: Pt[] = [line[0]!]
  let rest = step
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i]!, b = line[i + 1]!, l = dist(a, b)
    let t = rest
    for (; t <= l; t += step) out.push(lerp(a, b, t / l))
    rest = t - l
  }
  return out
}
const soft = (v: readonly number[], k: number): number[] => v.map((_, i) => { let s = 0, n = 0; for (let j = Math.max(0, i - k); j <= Math.min(v.length - 1, i + k); j++) { s += v[j]!; n++ } return s / n })
const softLine = (line: readonly Pt[], k: number): Pt[] => { const x = soft(line.map(p => p[0]), k), y = soft(line.map(p => p[1]), k); return x.map((v, i): Pt => [v, y[i]!]) }

/** Lifts a path over everything below it, without jerks. */
function* over(path: readonly Pt[], h: Heights, wish: (p: Pt, i: number) => number): Work<Pt3[]> {
  const need: number[] = []
  for (const [x, y] of path) { let z = -Infinity; for (const [a, b] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]] as const) z = Math.max(z, h.top(x + a, y + b)); need.push(z + CLEAR); yield undefined }
  const wide = need.map((_, i) => Math.max(...need.slice(Math.max(0, i - 3), i + 4)))
  return soft(wide.map((z, i) => Math.max(z, wish(path[i]!, i))), 3).map((z, i): Pt3 => [path[i]![0], path[i]![1], z])
}
const arc = (at: Pt, r: number, from: number, turn: number): Pt[] => { const n = Math.max(8, Math.round((Math.abs(turn) * r) / STEP / 2)); return Array.from({ length: n + 1 }, (_, i) => add(at, [Math.cos(from + (turn * i) / n) * r, Math.sin(from + (turn * i) / n) * r])) }
const still = (p: Pt3, n: number): Pt3[] => Array.from({ length: n }, () => p)

function* around({ centre, radius }: Sights, h: Heights, r: Rng): Work<Move> {
  const path = arc(centre, radius * r.range(1.15, 1.45), r.range(0, TAU), (r.chance(0.5) ? 1 : -1) * r.range(0.8, 1.1)), high = radius * r.range(0.42, 0.62), low = h.ground(...centre)
  const eye = yield* over(path, h, (_, i) => low + high * (1 - (0.3 * i) / path.length))
  return { kind: 'around', eye, look: still([...centre, low], eye.length), seconds: 16 }
}

function* landmark({ landmarks, centre }: Sights, h: Heights, r: Rng, n: number): Work<Move | null> {
  if (!landmarks.length) return null
  const { at, size } = landmarks[n % landmarks.length]!, low = h.ground(...at), tall = Math.max(8, ...[[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]].map(([x, y]) => h.top(at[0] + x! * size, at[1] + y! * size) - low)), away = size * 1.5 + tall * 0.9 + 26, out = Math.atan2(at[1] - centre[1], at[0] - centre[0]), turn = (r.chance(0.5) ? 1 : -1) * r.range(0.9, 1.25)
  // Seen with the town behind it.
  const eye = yield* over(arc(at, away, out - turn / 2 + r.range(-0.5, 0.5), turn), h, (_, i) => low + tall * 0.6 + 22 - i * 0.12)
  return { kind: 'landmark', eye, look: still([...at, low + tall * 0.42], eye.length), seconds: 15 }
}

/** A line ahead of the eye: what the camera looks at while it follows a way. */
const ahead = (path: readonly Pt[], eye: readonly Pt3[], far: number, drop: number): Pt3[] => {
  const n = Math.round(far / STEP), end = path.at(-1)!, way = unit(sub(end, path[Math.max(0, path.length - 4)]!)), pts = softLine(path.map((_, i) => path[i + n] ?? add(end, scale(way, (i + n - path.length + 1) * STEP))), 4)
  return pts.map((p, i): Pt3 => [...p, eye[i]![2] - drop])
}

/** Down a main street at the height of the upper floors. */
function* street({ streets, centre, radius }: Sights, h: Heights, r: Rng): Work<Move | null> {
  let best: Pt[] = [], score = 0
  for (const line of streets) {
    let run: Pt[] = []
    const close = () => { if (run.length > 34) run = run.slice(0, 34); const s = run.length * r.range(0.6, 1); if (run.length >= 14 && s > score) { score = s; best = run } run = [] }
    for (const p of softLine(even(line), 1)) { const ok = dist(p, centre) < radius * 1.02 && h.top(...p) < h.ground(...p) + FREE; yield undefined; if (ok) { run.push(p); if (run.length === 34) close() } else close() }
    close()
  }
  if (!best.length) return null
  const path = dist(best[0]!, centre) < dist(best.at(-1)!, centre) ? best.slice().reverse() : best, z = soft(path.map(p => h.ground(...p)), 3), eye = path.map((p, i): Pt3 => [...p, z[i]! + LOW])
  return { kind: 'street', eye, look: ahead(path, eye, 36, 2.2), seconds: (path.length * STEP) / 8.5 }
}

function* river({ rivers, centre, radius }: Sights, h: Heights, r: Rng): Work<Move | null> {
  const near = rivers.map(l => softLine(even(l), 3)).map(l => { const i = l.reduce((m, p, k) => (dist(p, centre) < dist(l[m]!, centre) ? k : m), 0); return l.slice(Math.max(0, i - 24), i + 25) }).filter(l => l.length > 16 && dist(l[l.length >> 1]!, centre) < radius * 1.2)
  if (!near.length) return null
  const one = r.pick(near), path = r.chance(0.5) ? one : one.slice().reverse(), eye = yield* over(path, h, p => h.ground(...p) + 11)
  return { kind: 'river', eye, look: ahead(path, eye, 60, 9), seconds: (path.length * STEP) / 15 }
}

/** Straight over the roofs to a landmark or the middle. */
function* roofs({ centre, radius, landmarks }: Sights, h: Heights, r: Rng): Work<Move> {
  const goal = landmarks.length ? r.pick(landmarks) : { at: centre, size: 20 }, to = goal.at, aside = dist(to, centre) > radius * 0.3, a = aside ? Math.atan2(centre[1] - to[1], centre[0] - to[0]) + r.range(-0.7, 0.7) : r.range(0, TAU), from = add(to, [Math.cos(a) * Math.min(420, radius * 1.1), Math.sin(a) * Math.min(420, radius * 1.1)]), line = even([from, to]), path = line.slice(0, Math.max(10, line.length - Math.round((goal.size + 40) / STEP))), eye = yield* over(path, h, p => h.ground(...p) + 24)
  return { kind: 'roofs', eye, look: still([...to, h.ground(...to) + 9], eye.length), seconds: Math.max(9, (path.length * STEP) / 20) }
}

/** Up from a square until the whole town lies below. */
function* rise({ squares, centre, radius }: Sights, h: Heights, r: Rng): Work<Move> {
  const at = squares.length ? r.pick(squares) : centre, a = r.range(0, TAU), low = h.ground(...at), n = 24, far = Math.min(radius * 0.8, 260), path = Array.from({ length: n + 1 }, (_, i): Pt => { const d = 32 + (far - 32) * (i / n) ** 1.7; return add(at, [Math.cos(a + i * 0.018) * d, Math.sin(a + i * 0.018) * d]) })
  const eye = yield* over(path, h, (_, i) => low + 8 + (far * 0.75) * (i / n) ** 1.5)
  return { kind: 'rise', eye, look: still([...at, low + 3], eye.length), seconds: 16 }
}

/** One move after another, without an end. Between them it gives back nothing now and then, so that looking for a way never holds up the page. */
export function* tour(s: Sights, h: Heights, seed: number): Generator<Move | undefined, void> {
  for (let round = 0; ; round++) {
    const r = new Rng(seed, round)
    for (const make of [() => around(s, h, r), () => street(s, h, r), () => landmark(s, h, r, round * 2), () => river(s, h, r), () => roofs(s, h, r), () => landmark(s, h, r, round * 2 + 1), () => rise(s, h, r)]) { const m = yield* make(); if (m) yield m }
  }
}

/** A point on an even line, 0 to 1 along it, without corners. */
export function along(line: readonly Pt3[], t: number): Pt3 {
  const x = Math.max(0, Math.min(1, t)) * (line.length - 1), i = Math.min(line.length - 2, Math.floor(x)), k = x - i, [a, b, c, d] = [line[Math.max(0, i - 1)]!, line[i]!, line[i + 1]!, line[Math.min(line.length - 1, i + 2)]!]
  return [0, 1, 2].map(n => b[n]! + 0.5 * k * (c[n]! - a[n]! + k * (2 * a[n]! - 5 * b[n]! + 4 * c[n]! - d[n]! + k * (3 * (b[n]! - c[n]!) + d[n]! - a[n]!)))) as unknown as Pt3
}
