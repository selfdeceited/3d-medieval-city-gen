import { add, cross, dist, lerp, lineDistance, pointInRing, scale, signedArea, sub, unit, type Pt, type Ring } from '../core/geom.ts'
import { cornerOf } from './faces.ts'
import { crossings, walkLine, type Shape } from './poly.ts'
import { isMain, type Road } from './roads.ts'
import { SETBACK, shoreGap, type River, type Site } from './site.ts'

/** Where the wall of a town meets a river: two towers face each other over the water. */
export interface WaterGate {
  /** The towers on both banks. */
  a: Pt; b: Pt
  /** Of the river. */
  width: number
  /** The wall goes on over the water on arches. Over a wide river only a chain hangs between the towers. */
  arches: boolean
  /** Ends of the straight runs that join the towers to the rest of the wall. */
  from: Pt; to: Pt
  /** On this bank the town goes on along the water, open to it. */
  openA: boolean; openB: boolean
}

/** The widest river, in metres, that a wall steps over: the Pegnitz at Nuremberg is about as wide. */
const ARCHED = 42
/** Towers stand this far from the water. */
const LANDING = 6
/** A wall farther from the river than this has nothing to do with it. */
const CLEAR = SETBACK + 6.5
const STEP = 4, REACH = 150, RIVERSIDE = 140

/** Cutting shapes along a bank leaves spikes as thin as a line. */
function blunted(ring: Ring): Ring {
  const r = [...ring]
  for (let i = 0; i < r.length && r.length > 4;) if (cornerOf(r, i) < 0.06 || dist(r[i]!, r[(i + 1) % r.length]!) < 0.05) { r.splice(i, 1); i = Math.max(0, i - 2) } else i++
  return r
}

/** One outline taken over the rivers by the shortest way, instead of along their banks and over them aslant. */
function ford(ring: Ring, o: River, at: Pt, site: Site, roads: readonly Road[], castle: Ring | null, mills: readonly Ring[]): { ring: Ring; gate: WaterGate } | null {
  const pts = walkLine([...ring, ring[0]!], STEP).slice(0, -1), n = pts.length, half = o.width / 2, gap = (p: Pt) => lineDistance(p, o.line) - half
  const k = pts.reduce((b, p, i) => (dist(p, at) < dist(pts[b]!, at) ? i : b), 0)
  // The outline is followed both ways until it leaves the river. Where it stays, the town is open to the water.
  const leave = (way: 1 | -1): { run: Pt[]; open: boolean } | null => {
    const run: Pt[] = []
    for (let i = 1; i < n / 2; i++) {
      const p = pts[(((k + way * i) % n) + n) % n]!, d = gap(p)
      if (d > 2) run.push(p)
      if (d >= CLEAR) return { run, open: false }
      if (run.length * STEP > RIVERSIDE) return { run, open: true }
    }
    return null
  }
  const back = leave(-1), ahead = leave(1)
  if (!back || !ahead) return null
  const line = walkLine(o.line, 3), main = roads.filter(isMain), side = (p: Pt, m: Pt, d: Pt) => Math.sign(cross(d, sub(p, m)))
  const free = (a: Pt, b: Pt) => walkLine([a, b], STEP).every(p => shoreGap(site, p) > 2 && (!castle || lineDistance(p, castle, true) > 10) && !mills.some(r => pointInRing(p, r) || lineDistance(p, r, true) < 2))
  const foot = ({ run, open }: { run: Pt[]; open: boolean }, p: Pt): Pt => (open ? run.reduce((b, q) => (dist(q, p) < dist(b, p) ? q : b)) : run.at(-1)!)
  let best: WaterGate | null = null, top = Infinity
  for (let i = 2; i < line.length - 2; i++) {
    const m = line[i]!
    if (dist(m, at) > REACH) continue
    const d = unit(sub(line[i + 2]!, line[i - 2]!)), s = side(back.run.at(-1)!, m, d) || 1, out = scale([-d[1], d[0]], s * (half + LANDING)), a = add(m, out), b = sub(m, out)
    if (side(ahead.run.at(-1)!, m, d) === s) continue
    const from = foot(back, a), to = foot(ahead, b), near = Math.min(...main.map(r => Math.min(lineDistance(m, r.line), lineDistance(a, r.line), lineDistance(b, r.line))))
    const price = dist(from, a) + dist(b, to) + 0.15 * dist(m, at) + 6 * Math.max(0, 20 - near)
    if (price >= top || Math.min(shoreGap(site, a), shoreGap(site, b)) < LANDING / 2 || !free(from, a) || !free(b, to)) continue
    top = price; best = { a, b, width: o.width, arches: o.width <= ARCHED, from, to, openA: back.open, openB: ahead.open }
  }
  if (!best) return null
  // The corners between the two feet give way to the straight runs.
  const where = (p: Pt): number => { let s = 0, at = 0, far = Infinity; for (let i = 0; i < ring.length; i++) { const u = ring[i]!, v = ring[(i + 1) % ring.length]!, l = dist(u, v), t = l ? Math.max(0, Math.min(1, ((p[0] - u[0]) * (v[0] - u[0]) + (p[1] - u[1]) * (v[1] - u[1])) / (l * l))) : 0, d = dist(p, lerp(u, v, t)); if (d < far) { far = d; at = s + t * l } s += l } return at }
  const long = ring.reduce((s, p, i) => s + dist(p, ring[(i + 1) % ring.length]!), 0), s0 = where(best.from), s1 = where(best.to), gone = (s1 - s0 + long) % long
  let s = 0
  const kept = ring.map((p, i) => { const own = s; s += dist(p, ring[(i + 1) % ring.length]!); return { p, t: (own - s1 + long) % long } }).filter(q => q.t > 0.5 && q.t < long - gone - 0.5).sort((x, y) => x.t - y.t).map(q => q.p)
  const next: Ring = [best.from, best.a, best.b, best.to, ...kept], fresh = [best.from, best.a, best.b, best.to], rest = [best.to, ...kept, best.from]
  const old = signedArea(ring), now = signedArea(next)
  if (now < 0.9 * old || now > 1.1 * old) return null
  if (crossings(fresh, rest).some(h => dist(h.at, best!.from) > 0.5 && dist(h.at, best!.to) > 0.5)) return null
  return { ring: next, gate: best }
}

/** Takes the outline of a walled town straight over every river it crosses, past the mills on the banks. */
export function overRivers(site: Site, town: Shape, roads: readonly Road[], castle: Ring | null, mills: readonly Ring[] = []): { town: Shape; waters: WaterGate[] } {
  const waters: WaterGate[] = []
  const out = town.map(first => {
    if (signedArea(first) <= 0) return first
    let ring = blunted(first)
    for (const o of site.rivers) {
      const past: Pt[] = []
      for (let turn = 0; turn < 12; turn++) {
        const h = crossings(o.line, ring, true).find(q => !past.some(p => dist(p, q.at) < 3))
        if (!h) break
        past.push(h.at)
        // At its mouth the river is a part of the sea front.
        if (site.grid.read(site.sea, h.at) < 34 || waters.some(w => dist(w.a, h.at) < 60)) continue
        const done = ford(ring, o, h.at, site, roads, castle, mills)
        if (!done) continue
        ring = done.ring; waters.push(done.gate)
        past.push(lerp(done.gate.a, done.gate.b, 0.5))
      }
    }
    return ring
  })
  return { town: out, waters }
}
