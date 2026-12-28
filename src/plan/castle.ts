import { add, dist, dot, lerp, lineDistance, pointInRing, scale, sub, unit, type Pt, type Ring } from '../core/geom.ts'
import { Rng } from '../core/random.ts'
import type { Anchors } from './anchors.ts'
import { areaOf, common, crossings, cut, lengthOf, pieces, simplify, soften, walkLine, type Shape } from './poly.ts'
import type { Road } from './roads.ts'
import { shoreGap, type Site } from './site.ts'

export interface Castle { ring: Ring; gate: { at: Pt; /** Unit vector out of the castle. */ out: Pt; /** Number of the wall it stands in. */ side: number } }

/** Metres the road runs straight out of the gate, and the open place in front of it: along the wall and away from it. */
export const STRAIGHT = 16
const COURT = { wide: 26, deep: 24 } as const
/** The gate keeps this far from the towers on the corners. */
const CORNER = 15

export const forecourt = ({ gate: { at, out } }: Castle): Ring => { const w = scale([-out[1], out[0]], COURT.wide / 2), d = scale(out, COURT.deep); return [sub(at, w), sub(add(at, d), w), add(add(at, d), w), add(at, w)] }

/** Whether one can walk in behind a gate at this place, instead of running into the next wall. */
export const roomy = (ring: Ring, at: Pt, out: Pt): boolean => { const q = add(at, scale(out, -13)); return pointInRing(q, ring) && lineDistance(q, ring, true) > 7 }

export function castleRing(site: Site, { at, radius }: NonNullable<Anchors['castle']>, seed: number): Ring {
  const r = new Rng(seed, 5), n = r.int(5, 7), turn = r.range(0, 6), long = r.range(1, 1.35), axis = r.range(0, 6), c = Math.cos(axis), s = Math.sin(axis)
  const ring = Array.from({ length: n }, (_, i): Pt => { const a = turn + ((i + r.range(-0.22, 0.22)) / n) * Math.PI * 2, u = Math.cos(a) * radius * long, v = (Math.sin(a) * radius) / long; return add(at, [u * c - v * s, u * s + v * c]) })
  const dry = biggest(cut(common([ring], site.firm), site.banks))
  return dry[0] ? simplify(dry[0], 3, true) : ring
}
/** Only the outer ring of the largest piece. */
const biggest = (s: Shape): Shape => { const p = pieces(s).sort((a, b) => areaOf(b) - areaOf(a))[0]; return p ? [p[0]!] : [] }

/** Chooses the gate that gives the shortest way to the town and makes the road of the castle start in it. `roads` are those laid so far. */
export function openCastle(site: Site, ring: Ring, roads: Road[], goal: Pt, drawn?: { /** No gate stands in them. */ bastions?: readonly Ring[]; /** Where the gate is wanted. */ door?: Pt | undefined }): Castle {
  const { bastions = [], door } = drawn ?? {}
  const n = ring.length, own = roads.findIndex(r => r.kind === 'castle'), others = roads.filter((_, i) => i !== own)
  const hits = own < 0 ? [] : crossings(roads[own]!.line, ring, true), old = own < 0 ? [] : hits.length ? [hits.at(-1)!.at, ...roads[own]!.line.slice(Math.floor(hits.at(-1)!.a) + 1)] : roads[own]!.line.filter(q => !pointInRing(q, ring))
  // Without a road of its own the castle stands beside another one, or right at the market.
  const near = others.flatMap(r => walkLine(r.line, 6)).filter(q => !pointInRing(q, ring) && lineDistance(q, ring, true) > STRAIGHT).sort((a, b) => dist(a, ring[0]!) - dist(b, ring[0]!)), way = old.length > 1 && lengthOf(old) > 1 ? walkLine(old, 6) : [near[0] ?? goal]
  const left = way.map((_, i) => lengthOf(way.slice(i))), wall = ring.map((a, i) => ({ a, b: ring[(i + 1) % n]!, i, l: dist(a, ring[(i + 1) % n]!) })), most = Math.max(...wall.map(w => w.l))
  let best: { at: Pt; out: Pt; side: number; k: number } | null = null, top = Infinity
  for (const { a, b, i, l } of wall) {
    if (l < Math.min(most, 17) || bastions.some(o => lineDistance(lerp(a, b, 0.5), o, true) < 0.5)) continue
    const d = unit(sub(b, a)), out: Pt = [d[1], -d[0]], room = Math.min(l / 2, CORNER)
    for (const t of new Set([l / 2, room, l - room, ...[...way.slice(0, 8), ...(door ? [door] : [])].map(q => Math.max(room, Math.min(l - room, dot(sub(q, a), d))))])) {
      const at = add(a, scale(d, t)), tip = add(at, scale(out, STRAIGHT)), wet = 4 * Math.max(0, 24 - shoreGap(site, tip)) + (shoreGap(site, tip) < 3 ? 400 : 0), rise = Math.abs(site.grid.read(site.height, tip) - site.grid.read(site.height, at))
      for (let k = 0; k < way.length; k++) {
        const q = way[k]!, step = sub(q, tip), long = Math.hypot(step[0], step[1])
        if (long + 0.3 * left[k]! >= top) continue
        const turn = long > 0.5 ? 1 - dot(out, unit(step)) : 0, next = way[k + 1], bend = next && long > 0.5 ? 1 - dot(unit(step), unit(sub(next, q))) : 0
        // The way must not brush along the castle, nor leave dry land before the road does.
        const line = walkLine([tip, q], 5), close = line.filter(o => pointInRing(o, ring) || lineDistance(o, ring, true) < 9).length, sea = line.filter(o => shoreGap(site, o) < 4).length, last = k === way.length - 1 ? 0 : shoreGap(site, q) < 6 ? 200 : 0
        const price = long + left[k]! + 14 * turn + 10 * bend + 60 * close + 60 * sea + last + wet + 4 * rise + 0.15 * Math.abs(t - l / 2) + 1.5 * Math.max(0, 2 * CORNER - l) + (door ? 8 * dist(at, door) : 0) + (drawn && !roomy(ring, at, out) ? 400 : 0)
        if (price < top) { top = price; best = { at, out, side: i, k } }
      }
    }
  }
  const { at, out, side, k } = best!, foot = add(at, scale(out, 9)), tip = add(at, scale(out, STRAIGHT)), rest = way.slice(k), join = rest.length > 1 ? 2 : 1
  let line = [add(at, scale(out, -5)), ...soften(simplify([foot, tip, ...rest.slice(0, join)], 0.5), 2), ...rest.slice(join)]
  // The first road on the way is good enough.
  const meet = others.flatMap(r => crossings(line, r.line)).filter(h => dist(h.at, at) > STRAIGHT && shoreGap(site, h.at) > 6).sort((a, b) => a.a - b.a)[0]
  if (meet) line = [...line.slice(0, Math.floor(meet.a) + 1), meet.at]
  const road: Road = { kind: 'castle', line: line.filter((p, i) => i === 0 || dist(p, line[i - 1]!) > 0.05) }
  if (own < 0) roads.push(road); else roads[own] = road
  return { ring, gate: { at, out, side } }
}
