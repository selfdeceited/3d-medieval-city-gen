import { tr } from '../core/lang.ts'
import { add, centroid, cross, dist, dot, lerp, lineDistance, pointInRing, scale, signedArea, sub, unit, type Pt, type Ring } from '../core/geom.ts'
import { formOf, type HallForm } from '../core/halls.ts'
import { Rng } from '../core/random.ts'
import type { Issue } from './anchors.ts'
import { layBaileys, ways, yardsOf, type Bailey, type Yard } from './baileys.ts'
import type { CastleWish, GreenWish, HallWish } from './brief.ts'
import { roomy, STRAIGHT, type Castle } from './castle.ts'
import { cornerOf, slice } from './faces.ts'
import { ringsOf } from './greens.ts'
import { rectOf } from './plazas.ts'
import { areaOf, band, common, crossings, cut, grow, join, pieces, simplify, soften, walkLine, type Shape } from './poly.ts'
import { shoreGap, type Site } from './site.ts'
import { nearestOn } from './spans.ts'
import { towersAlong } from './towers.ts'

/** A building inside a castle; its front is between the second and the third corner. */
export interface Lodge { ring: Ring; form: HallForm; name: string; /** One that the brief put there: its number and its own model. */ wish?: number; model?: string }
/** A castle whose outer wall was drawn by hand, with everything inside. */
export interface Citadel extends Castle {
  /** Its number in the brief. */
  wish: number
  name?: string
  bastions: Ring[]
  /** Walls between the yards, each with a gate in it that looks to the outer yard. */
  inner: Bailey[]
  towers: Pt[]
  /** Yards from the gate inwards. */
  yards: Ring[]
  keep: Ring
  lodges: Lodge[]
  /** From the gate through the yards to the keep, and then the ways that turn off to other gates. */
  ways: Pt[][]
  /** Buildings of the brief as they stand, the keep among them. */
  seats: { wish: number; at: Pt; turn: number }[]
  /** A garden in the yard of the lord, and grass for the horses in a wide outer yard. */
  greens: { kind: GreenWish['kind']; ring: Ring; name?: string }[]
}
/** Its walls stand here, before anything around is laid. */
export interface Fortress { wish: number; ring: Ring; bastions: Ring[]; at: Pt; radius: number; /** Where the gate is wanted. */ door?: Pt | undefined }

/** The least land inside the walls, in square metres. */
export const LEAST_CASTLE = 900
/** Half of the wall and the free way behind it. */
const BEHIND = 5.5
/** Metres between two towers. */
const TOWERS = 52
/** Room a gate needs in its wall. */
const GATE = 17

const facing = (r: readonly Pt[]): Ring => (signedArea(r) > 0 ? [...r] : [...r].reverse())
const at = <T>(l: readonly T[], i: number): T => l[((i % l.length) + l.length) % l.length]!

/** The place inside an outline that is farthest from it. */
export function depthOf(ring: Ring): { at: Pt; r: number } {
  const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0
  let best = { at: centroid(ring), r: -1 }, step = Math.max(w, h) / 14
  const look = (cx: number, cy: number, n: number) => { for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const p: Pt = [cx + i * step, cy + j * step]; if (!pointInRing(p, ring)) continue; const r = lineDistance(p, ring, true); if (r > best.r) best = { at: p, r } } }
  look(x0 + w / 2, y0 + h / 2, 8)
  for (let k = 0; k < 3; k++) { step /= 3; look(...best.at, 3) }
  return best
}

/** Arrow-shaped works on the outward corners, from which guns sweep along the walls. */
function bastionsOf(ring: Ring, fits: (b: Ring) => boolean): Ring[] {
  return ring.flatMap((p, i): Ring[] => {
    const a = at(ring, i - 1), b = at(ring, i + 1), u = unit(sub(a, p)), v = unit(sub(b, p)), turn = cross(scale(u, -1), v), short = Math.min(dist(a, p), dist(b, p))
    if (turn < 0.3 || short < 34) return []
    // Where the place is tight, a smaller one.
    for (const k of [1, 0.75, 0.55]) {
      const s = k * Math.min(26, short * 0.24), out = unit(scale(add(u, v), -1)), root = [add(p, scale(u, s)), add(p, scale(v, s))] as const, wide = dist(...root), tip = add(p, scale(out, 1.15 * s)), n = unit(sub(root[1], root[0]))
      // The flanks stand out from the wall, the faces meet in the point.
      const off = (q: Pt, way: number): Pt => add(add(q, scale(out, 0.42 * s)), scale(n, way * 0.16 * wide))
      const r: Ring = [root[0], off(root[0], -1), tip, off(root[1], 1), root[1], add(p, scale(out, -0.2 * s))]
      if (fits(r)) return [facing(r)]
    }
    return []
  })
}

/** Where the drawn castles can stand: on dry ground, the first one the main castle of the town. */
export function placeCastles(site: Site, wishes: readonly CastleWish[], issues: Issue[]): Fortress[] {
  const out: Fortress[] = []
  wishes.forEach((w, wish) => {
    const name = w.name ? `${tr('“{0}”', w.name)}: ` : '', land = cut(site.firm, join(site.banks, ...out.map(o => grow([o.ring], 16)))), dry = pieces(common([facing(w.line)], land)).map(p => p[0]!).sort((a, b) => areaOf([b]) - areaOf([a]))[0]
    const shut = join(grow(site.water, 3), ...out.map(o => grow([o.ring], 16))), plain = dry && simplify(dry, 1.2, true)
    if (!plain || signedArea(plain) < LEAST_CASTLE || signedArea(plain) < 0.4 * areaOf([facing(w.line)])) { issues.push({ what: 'castle', reason: tr('{0}there is water or another castle in this place, or less than 900 m² of land.', name), hard: true }); return }
    // A bastion that would stand in the water is left out.
    const works = w.bastions ? bastionsOf(plain, b => areaOf(common([b], shut)) < 1) : [], whole = works.length ? pieces(join([plain], ...works.map(b => [b])))[0]![0]! : plain
    const { at: heart } = depthOf(plain)
    out.push({ wish, ring: whole, bastions: works, at: heart, radius: Math.sqrt(signedArea(plain) / Math.PI), door: w.gate })
  })
  return out
}

/** A gate for a castle that no road has found yet: on the side of the town, on firm and even ground. */
export function gateTo(site: Site, { ring, bastions, door }: Fortress, goal: Pt): Castle['gate'] {
  let best: Castle['gate'] | null = null, top = Infinity
  ring.forEach((a, side) => {
    const b = at(ring, side + 1), l = dist(a, b), d = unit(sub(b, a)), out: Pt = [d[1], -d[0]]
    for (const t of [...(l > 70 ? [0.3, 0.5, 0.7] : [0.5]), ...(door && l > 34 ? [Math.max(17 / l, Math.min(1 - 17 / l, dot(sub(door, a), d) / l))] : [])]) {
      const p = lerp(a, b, t), tip = add(p, scale(out, STRAIGHT)), price = dist(tip, goal) + 6 * Math.max(0, 24 - shoreGap(site, tip)) + 300 * Math.max(0, GATE - l) / GATE + (bastions.some(o => lineDistance(p, o, true) < 3) ? 500 : 0) + 5 * Math.abs(site.grid.read(site.height, tip) - site.grid.read(site.height, p)) + (pointInRing(tip, ring) ? 900 : 0) + 40 * Math.max(0, 13 - lineDistance(tip, ring, true)) + (roomy(ring, p, out) ? 0 : 400) + (door ? 8 * dist(p, door) : 0)
      if (price < top) { top = price; best = { at: p, out, side } }
    }
  })
  return best!
}

/** What the brief itself puts into a castle. */
export interface Own { halls: { wish: number; hall: HallWish }[]; greens: GreenWish[] }
/** Whether a hall or a green of the brief belongs to one of these castles. */
export const homeOf = <T extends { ring: Ring }>(castles: readonly T[], p: Pt): T | undefined => castles.find(c => pointInRing(p, c.ring))
export const greenHome = <T extends { ring: Ring }>(castles: readonly T[], line: readonly Pt[]): T | undefined => castles.find(c => areaOf(common([facing(line)], [c.ring])) > 0.5 * Math.abs(signedArea(line)))

/** Everything inside the walls: yards, the keep, halls along the walls, ways and a garden. What the brief says goes first. */
export function furnish({ wish, ring, bastions }: Fortress, gate: Castle['gate'], { yards: asked, name, walls, towers: posts, bare }: CastleWish, own: Own, seed: number, issues: Issue[]): Citadel {
  const r = new Rng(seed, 61, wish), body: Ring = bastions.length ? facing(pieces(cut([ring], join([], ...bastions.map(b => grow([b], 0.05))))).map(p => p[0]!).sort((a, b) => signedArea(b) - signedArea(a))[0]!) : ring, area = signedArea(body)
  const room = grow([body], -2), seats: Citadel['seats'] = [], mine: Lodge[] = [], tell = (i: number, h: HallWish) => issues.push({ what: 'hall', reason: tr('{0}: it does not fit between the walls and buildings of the castle.', h.name ? tr('“{0}”', h.name) : tr('building {0}', i + 1)), hard: true })
  let donjon: Ring | null = null
  const lines = walls ? layBaileys(body, gate, walls, []) : [], arch = band([gate.at, add(gate.at, scale(gate.out, -14))], 10)
  for (const { wish: i, hall: h } of own.halls) {
    const turn = h.turn ?? Math.round((Math.atan2(gate.at[1] - h.at[1], gate.at[0] - h.at[0]) * 180) / Math.PI + 360) % 360, form = formOf(h, i), others = [...mine.map(l => l.ring), ...(donjon ? [donjon] : [])], fits = (p: Pt) => { const q = rectOf(p, turn, h.size); return areaOf(cut([q], room)) < 1 && areaOf(common([q], arch)) < 1 && !others.some(o => areaOf(common([q], [o])) > 1) && !lines.some(l => areaOf(common([q], band(l.line, 5))) > 1) }
    // By a wall or another building it gives way a little.
    const spot = [h.at, ...[2, 4, 6, 9, 12, 16, 20].flatMap(l => Array.from({ length: 12 }, (_, k): Pt => { const a = (k * Math.PI) / 6; return [Math.round((h.at[0] + Math.cos(a) * l) * 10) / 10, Math.round((h.at[1] + Math.sin(a) * l) * 10) / 10] }))].find(fits)
    if (!spot) { tell(i, h); continue }
    const q = rectOf(spot, turn, h.size)
    seats.push({ wish: i, at: spot, turn })
    if (form === 'keep' && !h.model && !donjon) donjon = q
    else mine.push({ ring: q, form, name: h.name ?? '', wish: i, ...(h.model ? { model: h.model } : {}) })
  }
  const blocks = [...mine.map(l => l.ring), ...(donjon ? [donjon] : [])], free = own.halls.length || walls || own.greens.length
  let inner: Bailey[] = [], parts: Yard[]
  if (walls) {
    inner = layBaileys(body, gate, walls, blocks)
    parts = yardsOf(body, gate, inner, donjon && centroid(donjon))
  } else {
    const want = asked ?? (area < 7000 ? 1 : area < 40_000 ? 2 : 3)
    let rest = body, door = gate
    parts = []
    for (let left = want; left > 1; left--) {
      const next = divide(rest, door, left, r, blocks, donjon && centroid(donjon))
      if (!next) break
      parts.push({ ring: next.outer, door, exits: [next.gate] }); inner.push({ line: next.line, gate: next.gate })
      rest = next.inner; door = next.gate
    }
    parts.push({ ring: rest, door, exits: [] })
  }
  const yards = parts.map(p => p.ring), { ring: rest, door } = parts.at(-1)!
  let keep: Ring, front: Pt
  if (donjon) {
    // The side that is nearest to the gate has the door, if nothing stands before it.
    keep = donjon
    const c = centroid(keep), sides = keep.map((a, i) => { const m = lerp(a, at(keep, i + 1), 0.5); return add(m, scale(unit(sub(m, c)), 3)) })
    const price = (p: Pt) => dist(p, door.at) + (mine.some(l => pointInRing(p, l.ring) || lineDistance(p, l.ring, true) < 3) ? 900 : 0) + (pointInRing(p, rest) && lineDistance(p, rest, true) > 3 ? 0 : 900)
    front = sides.sort((a, b) => price(a) - price(b))[0]!
  } else {
    const ground = blocks.length ? pieces(cut([rest], grow(blocks, 8))).map(p => p[0]!).sort((a, b) => signedArea(b) - signedArea(a))[0] ?? rest : rest
    const { at: heart, r: room } = depthOf(ground), back = unit(sub(heart, door.at)), deep = Math.max(9, Math.min(34, 0.5 * room)), spot = room > 40 && !blocks.length ? add(heart, scale(back, Math.min(0.22 * room, room - deep - 14))) : heart
    // The keep turns a side to the gate that leads to it.
    const n = r.int(5, 6), turn = Math.atan2(door.at[1] - spot[1], door.at[0] - spot[0]) + Math.PI / n
    keep = facing(Array.from({ length: n }, (_, i): Pt => { const a = turn + (i / n) * Math.PI * 2; return add(spot, [Math.cos(a) * deep, Math.sin(a) * deep]) }))
    front = add(spot, scale(unit(sub(door.at, spot)), deep * Math.cos(Math.PI / n) + 1.5))
  }
  const doors = [gate, ...inner.flatMap(i => (i.gate ? [i.gate] : []))]
  let paths: Pt[][]
  if (free) paths = ways(parts, gate, front, grow([...blocks, keep], 3), join([], ...own.greens.map(g => [facing(g.line)])))
  else {
    const way: Pt[] = [], spot = centroid(keep), deep = dist(spot, keep[0]!)
    doors.forEach((g, i) => { way.push(add(g.at, scale(g.out, i ? 7 : 0)), add(g.at, scale(g.out, -9))); const to = doors[i + 1]; for (const q of round(yards[i]!, way.at(-1)!, to ? add(to.at, scale(to.out, 7)) : add(spot, scale(unit(sub(door.at, spot)), deep + 5)))) way.push(q) })
    way.push(front)
    paths = [way.filter((p, i) => !i || dist(p, way[i - 1]!) > 0.5)]
  }
  const towers = towersOf(ring, bastions, inner, doors, posts), { lodges, greens } = settleYards({ yards, keep, paths, doors, towers, r, inner, mine, own: own.greens, bare: !!bare })
  return { wish, ...(name ? { name } : {}), ring, gate, bastions, inner, towers, yards, keep, lodges, ways: paths, seats, greens }
}

/** Towers on the corners and at even distances, or where the brief wants them; where there are bastions, only on the corners that have none. */
function towersOf(ring: Ring, bastions: readonly Ring[], inner: readonly Bailey[], doors: readonly Castle['gate'][], posts: CastleWish['towers']): Pt[] {
  const edge = [...ring, ring[0]!], [gate] = doors
  if (Array.isArray(posts)) {
    const on = posts.flatMap(p => { const q = [edge, ...inner.map(w => w.line)].map(l => nearestOn(p, l)).sort((a, b) => dist(a, p) - dist(b, p))[0]!; return dist(p, q) < 15 && doors.every(g => dist(g.at, q) > 11) ? [q] : [] })
    return on.filter((p, i) => on.findIndex(q => dist(p, q) < 9) === i)
  }
  const sharp = posts === 'corners' ? ring.filter((_, i) => Math.PI - cornerOf(ring, i) > 0.3) : ring, even = (l: readonly Pt[], gates: Pt[]) => (posts === 'corners' ? [] : towersAlong(l, TOWERS, gates))
  const towers = bastions.length ? sharp.filter(p => { const i = ring.indexOf(p); return dist(p, gate!.at) > 13 && !bastions.some(b => lineDistance(p, b, true) < 1) && cross(sub(p, at(ring, i - 1)), sub(at(ring, i + 1), p)) > 0 }) : [...sharp, ...even(edge, [gate!.at])].filter((p, i, all) => dist(p, gate!.at) > 13 && all.findIndex(q => dist(p, q) < 15) === i)
  for (const { line: l, gate: g } of inner) for (const p of [...(posts === 'corners' ? [l[0]!, l.at(-1)!] : l), ...even(l, g ? [g.at] : [])]) if ((!g || dist(p, g.at) > 13) && !towers.some(q => dist(p, q) < 12)) towers.push(p)
  return towers
}

/** Parts a yard from the rest by a wall across it, on the way from the gate inwards. */
function divide(ring: Ring, door: Castle['gate'], parts: number, r: Rng, blocks: readonly Ring[] = [], heart: Pt | null = null): { outer: Ring; inner: Ring; line: readonly [Pt, Pt]; gate: Castle['gate'] } | null {
  const area = signedArea(ring), far = ring.reduce((a, q) => (dist(q, door.at) > dist(a, door.at) ? q : a)), axis = unit(add(scale(door.out, -0.9), unit(sub(far, door.at))))
  let best: ReturnType<typeof divide> = null, top = Infinity
  for (const lean of [0, 0.15, -0.15, 0.32, -0.32, 0.55, -0.55, 0.9, -0.9]) {
    const c = Math.cos(lean), s = Math.sin(lean), d: Pt = [axis[0] * c - axis[1] * s, axis[0] * s + axis[1] * c], along: Pt = [-d[1], d[0]], reach = ring.map(q => dot(sub(q, door.at), d)), hi = Math.max(...reach)
    for (let t = 0.2; t < 0.8; t += 0.04) {
      const p = add(door.at, scale(d, hi * t)), hits = crossings([add(p, scale(along, -4000)), add(p, scale(along, 4000))], ring, true)
      if (hits.length !== 2) continue
      const [a, b] = [hits[0]!.at, hits[1]!.at], long = dist(a, b), [one, two] = slice(ring, p, along)
      if (!one || !two || long < 30 || lineDistance(door.at, [a, b]) < 24) continue
      const outer = pointInRing(add(door.at, scale(door.out, -3)), one) ? one : two, inside = outer === one ? two : one, share = signedArea(outer) / area
      if (!pointInRing(add(door.at, scale(door.out, -3)), outer) || Math.min(signedArea(outer), signedArea(inside)) < 1400 || depthOf(inside).r < 17) continue
      if (blocks.some(q => lineDistance(centroid(q), [a, b]) < 200 && areaOf(common([q], band([a, b], 14))) > 0) || (heart && !pointInRing(heart, inside))) continue
      // No sharp slivers where the wall meets the outer one, and not too long.
      const square = [hits[0]!, hits[1]!].reduce((m, h) => { const e = unit(sub(at(ring, Math.floor(h.b) + 1), at(ring, Math.floor(h.b)))); return Math.min(m, Math.abs(cross(e, along))) }, 1), ends = Math.min(...[a, b].flatMap(q => ring.map(o => dist(o, q))).filter(v => v > 0.5), 99)
      const price = 3 * Math.abs(share - 1 / parts - 0.08) + 0.6 * long / Math.sqrt(area) + (square < 0.5 ? 1.5 * (0.5 - square) : 0) + (ends < 12 ? 0.6 : 0) + 0.3 * Math.abs(lean)
      if (price < top) {
        top = price
        const out = scale(d, -1), mid = lerp(a, b, 0.5 + r.range(-0.1, 0.1)), left = cross(unit(sub(b, a)), out) < 0
        best = { outer, inner: inside, line: left ? [a, b] : [b, a], gate: { at: mid, out, side: 0 } }
      }
    }
  }
  return best
}

/** Bends of the way that keep it off the walls of a yard that is not straight. */
function round(yard: Ring, from: Pt, to: Pt): Pt[] {
  const clear = (a: Pt, b: Pt) => walkLine([a, b], 4).slice(1, -1).every(p => pointInRing(p, yard) && (lineDistance(p, yard, true) > 6 || dist(p, a) < 9 || dist(p, b) < 9))
  if (clear(from, to)) return [to]
  const { at: mid } = depthOf(yard), spots = [mid, ...grow([yard], -9).flat(), ...grow([yard], -16).flat()]
  // One or two bends are enough for every yard a builder would close.
  const one = spots.filter(p => clear(from, p) && clear(p, to)).sort((a, b) => dist(from, a) + dist(a, to) - dist(from, b) - dist(b, to))[0]
  if (one) return [one, to]
  let best: Pt[] = [mid, to], top = Infinity
  const near = spots.filter(p => clear(from, p)), ends = spots.filter(p => clear(p, to))
  for (const a of near) for (const b of ends) { const l = dist(from, a) + dist(a, b) + dist(b, to); if (l < top && clear(a, b)) { top = l; best = [a, b, to] } }
  return best
}

type Want = readonly [form: Lodge['form'], name: string, deep: number, long: number]
/** Buildings of the outer yards, where people work and soldiers live, and of the innermost one with the rooms of the lord. */
const WORK: readonly Want[] = [['arsenal', tr('Armoury'), 13, 30], ['granary', tr('Granary'), 13, 24], ['manor', tr('Castle kitchen'), 10, 18], ['great', tr('Garrison hall'), 13, 28], ['manor', tr('Castle smithy'), 9, 16], ['granary', tr('Castle stores'), 12, 20], ['manor', tr('Stables'), 10, 26]]
const LORD: readonly Want[] = [['great', tr('Great hall'), 15, 32], ['temple', tr('Castle chapel'), 13, 24], ['manor', tr('Lodgings'), 11, 24], ['manor', tr('Chancery'), 10, 18], ['guild', tr('Treasury'), 12, 14]]

/** Halls with their backs to the walls, and in a wide yard some that stand free. */
function settleYards({ yards, keep, paths, doors, towers, r, inner, mine, own, bare }: { yards: Ring[]; keep: Ring; paths: Pt[][]; doors: Castle['gate'][]; towers: Pt[]; r: Rng; inner: readonly Bailey[]; /** Buildings and greens of the brief. */ mine: Lodge[]; own: readonly GreenWish[]; bare: boolean }): { lodges: Lodge[]; greens: Citadel['greens'] } {
  const lodges: Lodge[] = [...mine], greens: Citadel['greens'] = [], way = join([], ...paths.map(l => band(l, 9, true)))
  if (own.length) {
    const taken = join(grow([keep, ...mine.map(l => l.ring)], 3), ...paths.map(l => band(l, 6.5, true)), ...inner.map(w => band(w.line, 8, true)), ...towers.map(t => band([[t[0] - 0.1, t[1]], [t[0] + 0.1, t[1]]], 15, true)))
    let land: Shape = grow(yards, -4)
    for (const g of own) {
      const parts = ringsOf(cut(common([facing(g.line)], land), taken)).filter(q => signedArea(q) > 60).sort((a, b) => signedArea(b) - signedArea(a))
      parts.forEach((q, i) => greens.push({ kind: g.kind, ring: simplify(q, 0.3, true), ...(g.name && !i ? { name: g.name } : {}) }))
      land = cut(land, [facing(g.line)])
    }
  }
  if (bare) return { lodges, greens }
  let shut: Shape = join(way, grow([keep], 9), ...doors.map(d => band([add(d.at, scale(d.out, -14)), add(d.at, scale(d.out, 14))], 20, true)), ...towers.map(t => band([[t[0] - 0.1, t[1]], [t[0] + 0.1, t[1]]], 17, true)), ...(mine.length ? [grow(mine.map(l => l.ring), 4)] : []), ...(greens.length ? [grow(greens.map(g => g.ring), 2)] : []))
  yards.forEach((yard, k) => {
    const last = k === yards.length - 1, land = grow([yard], -BEHIND), wants = last ? LORD : WORK, area = signedArea(yard), most = Math.max(2, Math.min(last ? 24 : 40, Math.round(area / 1500))), start = last ? 0 : r.int(0, 2)
    const free = (q: Ring) => areaOf(cut([q], land)) < 0.6 && areaOf(common([q], shut)) < 0.6
    let n = 0
    const put = (q: Ring, [form, name]: Want) => { lodges.push({ ring: q, form, name }); shut = join(shut, grow([q], 4)); n++ }
    const edges = yard.map((a, i) => ({ a, b: at(yard, i + 1) })).filter(e => dist(e.a, e.b) > 18).sort((a, b) => dist(b.a, b.b) - dist(a.a, a.b))
    const lay = (kind: 'park' | 'meadow') => { const g = gardenIn(yard, shut, r); if (g) { greens.push({ kind, ring: g }); shut = join(shut, grow([g], 4)) } }
    if (last && area > 9000 && !own.length) lay('park')
    for (const { a, b } of edges) {
      const l = dist(a, b), d = unit(sub(b, a)), into: Pt = [-d[1], d[0]]
      for (let s = 8; s < l - 12 && n < most;) {
        const want = wants[(start + n) % wants.length]!, [, , deep] = want, long = want[3] * r.range(0.9, 1.1)
        // The door looks into the yard.
        const spot = (x: number, y: number) => add(a, add(scale(d, x), scale(into, y))), box = (w: number): Ring => [spot(s, BEHIND + 0.3), spot(s, BEHIND + 0.3 + deep), spot(s + w, BEHIND + 0.3 + deep), spot(s + w, BEHIND + 0.3)].reverse() as unknown as Ring
        const q = [long, long * 0.72].map(w => turned(box(w))).find(free)
        if (q) { put(q, want); s += dist(q[1]!, q[2]!) + r.range(6, 16) } else s += 4
      }
    }
    // In a wide yard the way through it becomes a street.
    const inside = area > 12000 ? paths.flatMap(l => crossed(l, yard)) : []
    for (const [a, b] of inside) for (const side of [1, -1]) {
      const l = dist(a, b), d = unit(sub(b, a)), off: Pt = [-d[1] * side, d[0] * side]
      for (let s = 16; s < l - 26 && n < most;) {
        const want = wants[(start + n) % wants.length]!, [, , deep] = want, long = want[3] * r.range(0.9, 1.1), spot = (x: number, y: number) => add(a, add(scale(d, x), scale(off, y)))
        const q = turned([spot(s, 9 + deep), spot(s, 9), spot(s + long, 9), spot(s + long, 9 + deep)])
        if (free(q)) { put(q, want); s += long + r.range(8, 20) } else s += 5
      }
    }
    if (!last && area > 25000 && !own.length) {
      const wide = pastures(yard, shut)
      for (const g of wide) { greens.push({ kind: 'meadow', ring: g }); shut = join(shut, grow([g], 2)) }
      if (!wide.length) lay('meadow')
    }
    // A few more stand free.
    for (let t = 0; t < 60 && n < most; t++) {
      const { a, b } = edges[t % Math.max(1, edges.length)] ?? { a: yard[0]!, b: yard[1]! }, d = unit(sub(b, a)), into: Pt = [-d[1], d[0]], want = wants[(start + n) % wants.length]!, [, , deep, long] = want, c = add(lerp(a, b, r.range(0.1, 0.9)), scale(into, r.range(34, 34 + Math.sqrt(area) * 0.5)))
      const q = turned([add(c, scale(d, long / 2)), add(add(c, scale(d, long / 2)), scale(into, deep)), add(add(c, scale(d, -long / 2)), scale(into, deep)), add(c, scale(d, -long / 2))])
      if (free(q) && areaOf(common(grow([q], 7), shut)) < 1) put(q, want)
    }
  })
  return { lodges, greens }
}
/** The pieces of a line that run through a yard. */
function crossed(line: readonly Pt[], yard: Ring): (readonly [Pt, Pt])[] {
  return line.slice(1).map((b, i) => [line[i]!, b] as const).filter(([a, b]) => dist(a, b) > 50 && pointInRing(lerp(a, b, 0.5), yard))
}
/** The same box, so that its front, between the second and the third corner, looks away from the wall. */
function turned(q: Ring): Ring {
  const r = facing(q), k = [0, 1, 2, 3].map(i => dist(r[i]!, at(r, i + 1))), backs = q
  // The corners at the wall are the first and the last of the box as it was drawn.
  const front = [backs[1]!, backs[2]!], i = [0, 1, 2, 3].find(j => front.some(p => dist(p, r[j]!) < 1e-6) && front.some(p => dist(p, at(r, j + 1)) < 1e-6)) ?? k.indexOf(Math.max(...k))
  return [0, 1, 2, 3].map(j => at(r, i - 1 + j))
}

/** In a very wide yard only the ground by the walls, the way and the houses is trodden bare, the rest is grass. */
function pastures(yard: Ring, shut: Shape): Ring[] {
  const open = grow(grow(cut(grow([yard], -20), grow(shut, 5)), -16), 11)
  return pieces(open).filter(p => p.length === 1 && signedArea(p[0]!) > 1500).map(p => simplify(soften(simplify(p[0]!, 2, true), 1, true), 0.8, true))
}
/** Green land in the quietest part of a yard. */
function gardenIn(yard: Ring, shut: Shape, r: Rng): Ring | null {
  const free = pieces(cut(grow([yard], -24), grow(shut, 3))).map(p => p[0]!).sort((a, b) => signedArea(b) - signedArea(a))[0]
  if (!free || signedArea(free) < 500) return null
  const { at: c, r: room } = depthOf(free), n = 8, wide = Math.min(room * 1.35, 46), turn = r.range(0, 0.7), g = pieces(common([free], [Array.from({ length: n }, (_, i): Pt => { const a = turn + (i / n) * 2 * Math.PI; return add(c, [Math.cos(a) * wide, Math.sin(a) * wide]) })]))[0]?.[0]
  return g && signedArea(g) > 400 ? simplify(g, 0.5, true) : null
}

/** What is wrong with the castles drawn by hand, in plain words. */
export function castleFaults({ castles, site, market, roads, squares }: { castles: readonly Citadel[]; site: Site; market: Ring; roads: readonly { line: readonly Pt[] }[]; squares: readonly Ring[] }): string[] {
  const out: string[] = []
  for (const [i, c] of castles.entries()) {
    const name = c.name ?? `castle ${i + 1}`, say = (s: string) => out.push(`${name}: ${s}`), inside = grow([c.ring], -2), houses = [c.keep, ...c.lodges.map(l => l.ring)]
    if (areaOf(common([c.ring], site.water)) > 1) say('wall in the water')
    if (areaOf(common([c.ring], join([market], ...squares.map(s => [s])))) > 1) say('stands on a square')
    if (castles.slice(i + 1).some(o => areaOf(common([o.ring], [c.ring])) > 1)) say('overlaps another castle')
    if (houses.some(h => areaOf(cut([h], inside)) > 1)) say('a building in the wall')
    if (houses.some((h, k) => houses.slice(k + 1).some(o => dist(h[0]!, o[0]!) < 110 && areaOf(common([h], [o])) > 1))) say('buildings overlap')
    if (c.ways.some(l => areaOf(common(band(l, 4), join([], ...c.lodges.map(o => [o.ring])))) > 1)) say('a building on the way')
    const gates = [c.gate, ...c.inner.flatMap(w => w.gate ?? [])]
    for (const l of [[...c.ring, c.ring[0]!], ...c.inner.map(w => [...w.line])]) for (const way of c.ways) for (const h of crossings(way, l)) if (!gates.some(g => dist(g.at, h.at) < 2)) say('the way goes through a wall')
    if (!roads.some(r => lineDistance(c.gate.at, r.line) < 1)) say('no road to the gate')
    if (c.bastions.some(b => lineDistance(c.gate.at, b, true) < 5)) say('the gate is in a bastion')
  }
  return out
}
