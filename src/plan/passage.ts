import type { Line, WallCircuit } from '../core/city.ts'
import { add, dist, dot, lerp, lineDistance, scale, sub, unit, type Pt } from '../core/geom.ts'
import { crossings, edgeDistance, inShape, lengthOf, simplify, walkLine, type Shape } from './poly.ts'
import { widthOf, type Road } from './roads.ts'
import { shoreGap, type Site } from './site.ts'
import type { Gate, Town } from './town.ts'

/** Half of the opening of a gate in its wall. */
export const PASSAGE = 5
/** Flatter to the wall than this (cosine) a gate stands square in it, and the road has to turn. */
export const FLAT = 0.75
/** So many metres before the gate and behind it the road runs straight; after so many it is where it was. */
const STRAIGHT = 9, TURNS = [38, 30, 23]

/** A line with the way walked along it. */
export class Run {
  readonly line: readonly Pt[]
  readonly at: number[] = [0]
  constructor(line: readonly Pt[]) { this.line = line; for (let i = 1; i < line.length; i++) this.at.push(this.at[i - 1]! + dist(line[i - 1]!, line[i]!)) }
  get length(): number { return this.at.at(-1)! }
  point(s: number): Pt { let i = 1; while (i < this.at.length - 1 && this.at[i]! < s) i++; const a = this.at[i - 1]!, b = this.at[i]!; return lerp(this.line[i - 1]!, this.line[i]!, b > a ? Math.max(0, Math.min(1, (s - a) / (b - a))) : 0) }
  /** Where the line comes closest to a point, and how close. */
  near(p: Pt): { s: number; d: number } {
    let best = { s: 0, d: Infinity }
    for (let i = 1; i < this.line.length; i++) { const a = this.line[i - 1]!, b = this.line[i]!, l = dist(a, b), t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (l * l))) : 0, d = dist(p, lerp(a, b, t)); if (d < best.d) best = { s: this.at[i - 1]! + t * l, d } }
    return best
  }
}

/** Turns everything around a point: all of it near by, nothing at the distance `far`. Circles go onto themselves, so lines that did not cross do not cross afterwards. */
export function swirl(at: Pt, angle: number, far: number, p: Pt): Pt {
  const d = dist(at, p)
  if (d >= far || !d) return p
  const t = Math.min(1, (far - d) / (far - STRAIGHT)), a = angle * t * t * (3 - 2 * t), c = Math.cos(a), s = Math.sin(a), [x, y] = sub(p, at)
  return [at[0] + x * c - y * s, at[1] + x * s + y * c]
}

/** The line with points every two metres near a place, as it was elsewhere. */
function finely(line: readonly Pt[], at: Pt, far: number): Pt[] {
  return line.flatMap((q, i) => {
    const p = line[i - 1]
    if (!p || lineDistance(at, [p, q]) >= far) return [q]
    const n = Math.max(1, Math.ceil(dist(p, q) / 2))
    return Array.from({ length: n }, (_, k) => (k === n - 1 ? q : lerp(p, q, (k + 1) / n)))
  })
}

/** Where a road meets the wall at a flat angle it turns before the gate, goes straight through and comes back to its way. The streets that join it there turn as well. */
export function straighten(site: Site, town: Town, roads: readonly Road[], keepOff: Shape): void {
  const still = [[town.market], ...town.squares.map(r => [r]), ...town.halls.map(h => [h.ring]), ...(town.castle ? [[town.castle]] : []), keepOff].filter(s => s.length)
  town.rings = turnRoads(site, { gates: town.gates, walls: town.walls.map(w => w.line), home: town.stages.at(-1) ?? [], still }, roads, town.rings)
}

/** The same for the gates of any walls. `home` is the land behind them, `others` are gates that stay as they are; other lines near by turn along. */
export function turnRoads(site: Site, { gates, walls, home, still, others = [] }: { gates: readonly Gate[]; walls: readonly (readonly Pt[])[]; home: Shape; still: readonly Shape[]; others?: readonly Gate[] }, roads: readonly Road[], lines: readonly Pt[][] = []): Pt[][] {
  const all = [...gates, ...others]
  let along = [...lines]
  for (const gate of gates) {
    const out = square(walls, home, gate)
    if (!out) continue
    const angle = Math.atan2(gate.out[0] * out[1] - gate.out[1] * out[0], dot(gate.out, out))
    for (const far of TURNS) {
      if (still.some(s => edgeDistance(gate.at, s) < far) || all.some(o => o !== gate && dist(o.at, gate.at) < far + STRAIGHT)) continue
      const near = roads.filter(r => lineDistance(gate.at, r.line) < far)
      const turned = near.map(r => finely(r.line, gate.at, far).map(p => swirl(gate.at, angle, far, p)))
      // Neither into the water nor through the wall at another place.
      const holds = (r: Road, line: Pt[]) => !walkLine(line, 3).some(p => dist(p, gate.at) < far && shoreGap(site, p) < widthOf(r) / 2 + 1) && walls.every(w => crossings(line, w).length <= crossings(r.line, w).length)
      if (!near.every((r, i) => holds(r, turned[i]!))) continue
      near.forEach((r, i) => { r.line = turned[i]! })
      along = along.map(l => (lineDistance(gate.at, l) < far ? finely(l, gate.at, far).map(p => swirl(gate.at, angle, far, p)) : l))
      gate.out = out
      break
    }
  }
  return along
}

/** The way straight out of the wall at a gate, if its road is too flat to it; null if the road goes through well enough. */
function square(walls: readonly (readonly Pt[])[], now: Shape, gate: Gate): Pt | null {
  for (const line of walls) {
    if (lengthOf(line) < 2 * PASSAGE) continue
    const run = new Run(line), { s, d } = run.near(gate.at)
    if (d >= 1.5) continue
    const along = unit(sub(run.point(Math.min(run.length, s + PASSAGE)), run.point(Math.max(0, s - PASSAGE)))), across: Pt = [along[1], -along[0]]
    return Math.abs(dot(gate.out, along)) > FLAT ? (inShape(add(gate.at, scale(across, 7)), now) ? scale(across, -1) : across) : null
  }
  return null
}

/** Room for a person between the line of a lane and the stones of a wall, half the size of a tower, and the least piece of a lane worth keeping. */
const PASS = 0.8, TOWER = 5.5, STUB = 9

/** Lanes that end at a wall instead of running through it, and walk around it where they only touch it. */
export function clearOfWalls<L extends Line>(lanes: readonly L[], circuits: readonly WallCircuit[]): L[] {
  const spans = circuits.flatMap(c => c.spans.map(line => ({ line, room: c.width / 2 + PASS }))), towers = circuits.flatMap(c => c.towers), gates = circuits.flatMap(c => c.gates.map(g => g.pos))
  if (!spans.length) return [...lanes]
  const inside = (p: Pt) => !gates.some(g => dist(g, p) < STRAIGHT) && (spans.some(s => lineDistance(p, s.line) < s.room) || towers.some(t => dist(t, p) < TOWER + PASS))
  return lanes.flatMap(lane => {
    const pts = walkLine(lane.pts, 1), hit = pts.map(inside)
    if (!hit.includes(true)) return [lane]
    const out: Pt[][] = [[]]
    for (let i = 0; i < pts.length;) {
      if (!hit[i]) { out.at(-1)!.push(pts[i++]!); continue }
      let j = i
      while (j < pts.length && hit[j]) j++
      const from = pts[i - 1], to = pts[j], through = !from || !to || spans.some(s => crossings([from, to], s.line).length) || pts.slice(i, j).some(p => spans.some(s => lineDistance(p, s.line) < 0.6))
      const beside = through ? [] : pts.slice(i, j).map(p => aside(p, spans, towers))
      if (through || beside.some(inside)) out.push([]); else out.at(-1)!.push(...beside)
      i = j
    }
    return out.filter(l => l.length > 1 && lengthOf(l) > STUB).map(l => ({ ...lane, pts: simplify(l, 0.1) }))
  })
}

/** The point moved away from the walls and towers that it is too close to. */
function aside(p: Pt, spans: readonly { line: readonly Pt[]; room: number }[], towers: readonly Pt[]): Pt {
  let q = p
  for (let turn = 0; turn < 3; turn++) {
    const off = (from: Pt, room: number) => { const d = dist(from, q); if (d < room && d > 1e-3) q = add(from, scale(sub(q, from), (room + 0.05) / d)) }
    for (const { line: [a, b], room } of spans) { const l = dist(a!, b!), t = l ? Math.max(0, Math.min(1, dot(sub(q, a!), sub(b!, a!)) / (l * l))) : 0; off(lerp(a!, b!, t), room) }
    for (const t of towers) off(t, TOWER + PASS)
  }
  return q
}
