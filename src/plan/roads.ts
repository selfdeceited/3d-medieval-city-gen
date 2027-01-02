import { tr } from '../core/lang.ts'
import { add, cross, dist, dot, lerp, lineDistance, pointInRing, scale, segmentDistance, sub, type Pt, type Ring } from '../core/geom.ts'
import { marketArea, rootOf, type Anchors, type Issue, type Nucleus } from './anchors.ts'
import { nets, touch } from './avenues.ts'
import type { Crossing, Size, Way } from './brief.ts'
import { openCastle, STRAIGHT, type Castle } from './castle.ts'
import { gateTo } from './citadel.ts'
import { insideOf, travel } from './field.ts'
import { crossings, lengthOf, simplify, soften, walkLine, type Shape } from './poly.ts'
import { drawnFerry } from './shore.ts'
import { NEAR } from './villages.ts'
import type { Span } from './brooks.ts'
import { isMinor, shoreGap, type River, type Site } from './site.ts'
import { decksOf, endsOf, nearestOn, onSpot, passes, spotOn, tickOf, type Spot } from './spans.ts'

export type RoadKind = 'avenue' | 'trade' | 'link' | 'castle' | 'harbour' | 'ring' | 'street' | 'lane'
export const WIDTH: Record<RoadKind, number> = { avenue: 8, trade: 9, link: 8, harbour: 7, castle: 6, ring: 7, street: 5.5, lane: 3.5 }
/** Roads that were there before the houses, or grew together with them; the others only divide the town. */
export const isMain = (r: Road): boolean => r.kind !== 'street' && r.kind !== 'ring' && r.kind !== 'lane'
/** Runs from its far end to the market or to the road it joins. */
export interface Road { kind: RoadKind; line: Pt[]; /** Of a main street drawn by hand. */ width?: number }
export const widthOf = (r: Road): number => r.width ?? WIDTH[r.kind]
/** A boat between two landings where no bridge could stand. */
export interface Ferry { line: readonly [Pt, Pt]; /** The way from the land at each end. */ ends: readonly [Pt, Pt] }
export interface Bridge { line: readonly [Pt, Pt]; width: number; /** Over a ravine, high above its floor. */ deep?: true }

/** Price of a metre on this slope: a cart road avoids more than 8 in 100. */
export const climb = (rise: number, metres: number): number => 1 + Math.min(40, (rise / metres / 0.08) ** 2)

/** Water that roads cross only at the bridges of the brief, when it names them. */
export const shutIn = (o: River): boolean => !isMinor(o) && (!o.canal || !!o.given)
/** Keeps roads off the rivers everywhere but at the given bridges. */
class Gauge {
  readonly spots: Spot[]
  private readonly pass: Int16Array
  private readonly sides: Int8Array[]
  private readonly wet: ArrayLike<number>
  shut = -1
  constructor(site: Site, spots: Spot[], wet: ArrayLike<number>) {
    const { grid: g } = site
    this.spots = spots
    this.wet = wet
    this.pass = new Int16Array(g.size).fill(-1)
    // Narrow rivers slip between the cells, so every cell beside one knows its bank.
    this.sides = site.rivers.filter(shutIn).map(({ line, width }) => {
      const out = new Int8Array(g.size), reach = width / 2 + 2.6 * g.cell
      for (let k = 0; k < g.size; k++) {
        if (site.bank[k]! > 2.6 * g.cell + 2) continue
        const p = g.at(k)
        let d = Infinity, side = 0
        for (let i = 1; i < line.length; i++) { const a = line[i - 1]!, b = line[i]!, q = segmentDistance(p, a, b); if (q < d - 1e-6) { d = q; side = cross(sub(b, a), sub(p, a)) } }
        if (d < reach) out[k] = side >= 0 ? 1 : -1
      }
      return out
    })
    spots.forEach((s, n) => { if (s.river >= 0) for (let k = 0; k < g.size; k++) { const d = sub(g.at(k), s.at); if (Math.abs(cross(d, s.over)) < 0.8 * g.cell && Math.abs(dot(d, s.over)) < s.half + 2.6 * g.cell) this.pass[k] = n } })
  }
  open(a: number, b: number): boolean {
    const on = (k: number) => this.pass[k]! >= 0 && this.pass[k] !== this.shut
    return on(b) ? !this.sides.some(s => s[a]! * s[b]! < 0) || on(a) : !this.wet[b] && !this.sides.some(s => s[a]! * s[b]! < 0)
  }
}

/** Least-cost roads over the land. A road already there is cheaper than a new one, so roads that go the same way merge. */
export function layRoads(site: Site, { castle, castles, harbours, nuclei, entries, roots, links }: Anchors, fort: Ring | null, grid: { /** Radians between its axis and the shore. */ turn: number; reach: number } | null = null, wanted?: readonly Crossing[], { avenues, people, halls = [], soft = [], crossed = [], calls = [], homes = [] }: { avenues: readonly Way[]; people: Size; /** Buildings and ponds that roads go around. */ halls?: readonly Ring[]; /** Greens, which roads cross only to save a long way. */ soft?: Shape; /** Ferries drawn by hand. */ crossed?: readonly (readonly Pt[])[]; /** Places outside the net that a road has to reach. */ calls?: readonly Pt[]; /** Villages and suburbs, which get a road only if none passes. */ homes?: readonly { at: Pt; /** A road that touches this land is enough. */ land?: Ring }[] } = { avenues: [], people: { population: 0 } }): { roads: Road[]; ferries: Ferry[]; /** Parts of the town that no boat reaches. */ cut: number; issues: Issue[]; keep: Castle | null } {
  const { grid: g, height, sea, cliff, bank } = site, paved = new Uint8Array(g.size), wet = site.bank.map(d => (d < 2 ? 1 : 0)), roads: Road[] = [], ferries: Ferry[] = [], widest = Math.max(0, ...site.rivers.map(r => r.width)), ford = site.land.river === 'stream' ? 5 : 26, gully = site.gully
  const issues: Issue[] = [], spots = wanted ? wanted.flatMap(w => { const s = spotOn(site, w.at); if (!s) issues.push({ what: 'bridge', reason: tr('there is neither a river nor a narrow strait by an island nearby.'), hard: true }); return s ? [s] : [] }) : links.spots, open = site.rivers.filter(o => !shutIn(o)), shut = !open.length ? wet : wet.map((w, k) => (w && open.some(o => lineDistance(g.at(k), o.line) < o.width / 2 + 2) ? 0 : w)), gauge = wanted ? new Gauge(site, spots, shut) : null
  const straits = spots.filter(s => s.river < 0), decks = straits.length ? decksOf(site, spots) : null, aloft = (p: Pt, wide = 5) => straits.some(s => onSpot(s, p, wide, 8))
  const about = (off: number) => (p: Pt, r: Ring) => pointInRing(p, r) || lineDistance(p, r, true) < off
  const keep = fort && g.mark([fort], 14, about(14)), built = halls.length ? g.mark(halls, 7, about(7)) : null, green = soft.length ? insideOf(g, soft) : null
  const storms = (l: readonly Pt[], kind: RoadKind) => (!!halls.length && walkLine(l, 3).some(q => halls.some(h => pointInRing(q, h) || lineDistance(q, h, true) < 5))) || !!fort && kind !== 'castle' && walkLine(l, 4).some(q => pointInRing(q, fort) || lineDistance(q, fort, true) < 7)
  let opened: Castle | null = null
  /** A gate wanted on one side: the road goes around the castle to it. */
  const door = castle && castles[0]?.door ? gateTo(site, castles[0], castles[0].door) : null
  // The two main streets of an ancient grid were there first; later roads came to their ends.
  const heart = nuclei[0]!.at, inner = grid && g.make((x, y) => (dist([x, y], heart) < grid.reach ? 1 : 0))
  if (grid) for (let k = 0; k < 4; k++) {
    const a = site.facing + grid.turn + (k * Math.PI) / 2, at = (t: number): Pt => add(heart, [Math.cos(a) * t, Math.sin(a) * t]), ok = (t: number) => { const p = at(t), q = at(t - 12); return g.read(sea, p) > 24 + 20 * g.read(cliff, p) && g.read(bank, p) > 20 && Math.abs(g.read(height, p) - g.read(height, q)) < 3 && !(castle && dist(p, castle.at) < castle.radius * 1.4) }
    let t = 12
    while (t + 12 <= grid.reach && ok(t + 12)) t += 12
    if (t < 60) continue
    roads.push({ kind: 'link', line: [at(t), heart] })
    for (const p of walkLine([at(t), heart], g.cell * 0.5)) paved[g.near(p)] = 1
  }
  for (const n of roots) paved[g.near(n.at)] = 1
  /** Without a goal the road leaves the map. Tells whether there is a way. */
  const lay = (from: Pt, kind: RoadKind, to: Pt | null): boolean => {
    const goal = to && g.near(to), out = (k: number) => { const [x, y] = g.at(k); return Math.max(Math.abs(x), Math.abs(y)) > g.half - 0.5 * g.cell && sea[k]! > 30 && bank[k]! > 20 }
    const price = (a: number, b: number, l: number) => {
      const deck = !!decks && sea[b]! < 7 + 16 * cliff[b]! && decks[b]! >= 0 && decks[b] !== gauge?.shut
      if ((!deck && sea[b]! < 7 + 16 * cliff[b]!) || (gauge && !gauge.open(a, b))) return Infinity
      const base = deck ? 3 : gully && gully[b]! < 0 ? 4.5 : wet[b] ? (site.canal[b]! < site.stream[b]! ? 6 : ford) : climb(height[b]! - height[a]!, l) * (sea[b]! < 26 || bank[b]! < (site.canal[b]! < site.stream[b]! ? 9 : 14) ? 2.5 : 1)
      return l * base * (paved[a] && paved[b] ? 0.42 : 1) * (keep?.[b] && (kind !== 'castle' || door) ? 60 : 1) * (built?.[b] ? 60 : 1) * (green?.[b] && !paved[b] ? 3 : 1) * (site.bog?.[b] && !paved[b] ? 3 : 1) * (inner?.[b] && !paved[b] ? 5 : 1)
    }
    const start = g.near(from), t = travel(g, [[start, 0]], price, goal === null ? out : k => k === goal, goal === null ? undefined : k => 0.42 * dist(g.at(k), g.at(goal)))
    if (t.end < 0) return false
    const cells: number[] = []
    for (let k = t.end; k >= 0; k = t.from[k]!) cells.push(k)
    cells.reverse()
    // The road ends where it meets another one: from there on they are the same road.
    const meet = cells.findIndex((k, i) => i > 0 && paved[k]), own = cells.slice(0, meet < 0 ? cells.length : meet + 1).map(k => g.at(k))
    if (own.length < 2) return true
    own[0] = from
    const straight = [...own]
    const other = roads.map(o => ({ o, d: lineDistance(own.at(-1)!, o.line) })).sort((a, b) => a.d - b.d)[0]?.o
    if (other && meet >= 0 && meet !== cells.length - 1) {
      // Turns in squarely instead of creeping along the other road.
      while (own.length > 2 && (lineDistance(own.at(-1)!, other.line) < 32 || g.read(bank, own.at(-1)!) < 10 || (gully && g.read(gully, own.at(-1)!) < 4)) && (!straits.length || g.read(sea, own.at(-2)!) > 5)) own.pop()
      const tip = own.at(-1)!, spot = nearestOn(tip, other.line)
      // Roads meet on dry ground of the same bank, never on a bridge.
      const sound = (q: Pt) => g.read(bank, q) > 12 && !(gully && g.read(gully, q) < 4) && !storms([tip, q], kind) && (!straits.length || walkLine([tip, q], 6).slice(1).every(o => g.read(sea, o) > 4)) && !site.rivers.some(o => crossings([tip, q], o.line).length)
      const join = sound(spot) ? spot : walkLine(other.line, 4).filter(sound).sort((a, b) => dist(a, tip) - dist(b, tip))[0]
      // Between two arms of a river there may be no such place: then it goes on beside the other road to the far bank.
      const over = join || g.read(bank, spot) > 0 ? -1 : cells.findIndex((k, i) => i > meet && bank[k]! > 12)
      if (over < 0) own.push(join ?? spot)
      else { own.push(...cells.slice(own.length, over).map(k => g.at(k)), nearestOn(g.at(cells[over]!), other.line)); straight.splice(0, straight.length, ...own) }
    } else if (to) own[own.length - 1] = to
    /** Over a river beside its bridges. */
    const stray = (l: readonly Pt[]) => !!gauge && site.rivers.some(o => shutIn(o) && crossings(l, o.line).some(h => g.read(sea, h.at) > 0 && !spots.some(s => dist(s.at, h.at) < 30)))
    const course = stray(own) ? straight : own, even = calm(course)
    for (const [path, by, times] of [...(lengthOf(course) > 1.04 * lengthOf(even) ? [[even, g.cell * 0.5, 2]] as const : []), [course, g.cell * 1.3, 3], [course, g.cell * 0.7, 2], [course, 0.1, 1]] as const) {
      const line = square(spots, overWater(site, soften(simplify(path, by), times)))
      // Smoothing must not push the road into the water, except on the bridge.
      const spans = site.rivers.flatMap(o => crossings(line, o.line).map(h => h.at))
      if (by > 0.1 && (stray(line) || storms(line, kind) || walkLine(line, 6).some(p => (g.read(sea, p) < 5 && !aloft(p)) || (g.read(bank, p) < 1 && !spans.some(o => dist(o, p) < widest * 0.95 + 4))))) continue
      roads.push({ kind, line })
      break
    }
    const line = roads.at(-1)!.line
    for (const p of walkLine(line, g.cell * 0.5)) paved[g.near(p)] = 1
    return true
  }
  const cutOff = (ok: boolean, what: Issue['what']) => { if (!ok && gauge) issues.push({ what, reason: tr('it cannot be reached without a bridge.'), hard: true }) }
  const main = nuclei[0]!.at
  /** On an island the way to the boats goes through the wall, right to the water. */
  const quay = (dry: Pt, out: Pt) => { const l = roads.at(-1)?.line; if (site.isles.length && l && dist(l[0]!, dry) < 0.1) l.unshift(add(dry, scale(out, 9))) }
  // Main streets drawn by hand come first. Every net of them gets one way to the market, or to a net that has one.
  const plaza = 0.35 * Math.sqrt(marketArea(people))
  for (const net of nets(avenues).map(n => ({ n, d: Math.min(...n.map(w => lineDistance(main, w.line))) })).sort((a, b) => a.d - b.d)) {
    const joined = net.d < plaza || roads.some(r => r.kind === 'avenue' && net.n.some(w => touch(w.line, r.line)))
    if (!joined) {
      const goals = [main, ...roads.flatMap(r => walkLine(r.line, 12))], from = net.n.flatMap(w => walkLine(w.line, 12)).filter(p => g.read(bank, p) > 6).map(p => ({ p, d: Math.min(...goals.map(q => dist(p, q))) })).sort((a, b) => a.d - b.d).map(o => o.p)
      // From the nearest point, or, where that one lies on a cliff, from another.
      const way = [0, 0.25, 0.5, 0.75, 0.999].some(t => { const p = from[Math.floor(t * from.length)]; return !!p && lay(p, 'link', (rootOf(site, links, roots, p) ?? nuclei[0]!).at) })
      if (!way) { issues.push({ what: 'avenue', reason: tr('one of them cannot be linked to the market and is left out.'), hard: false }); continue }
    }
    for (const w of net.n) { roads.push({ kind: 'avenue', line: w.line, width: w.width }); for (const p of walkLine(w.line, g.cell * 0.5)) paved[g.near(p)] = 1 }
  }
  // The oldest road joins the parts of the town; the others turn into it.
  for (const n of nuclei) if (!roots.includes(n)) cutOff(lay(n.at, 'link', main), n.kind)
  for (const e of entries) cutOff(lay(e, 'trade', (rootOf(site, links, roots, e) ?? nuclei[0]!).at), 'entry')
  for (const h of harbours) { const dry = add(h.at, scale(h.out, -14)); cutOff(lay(dry, 'harbour', (rootOf(site, links, roots, dry) ?? nuclei[0]!).at), 'harbour'); quay(dry, h.out) }
  if (castle && fort) {
    const before = paved.slice()
    cutOff(lay(door ? add(door.at, scale(door.out, STRAIGHT)) : castle.at, 'castle', (rootOf(site, links, roots, castle.at) ?? nuclei[0]!).at), 'castle')
    opened = openCastle(site, fort, roads, main, castles[0])
    // Later roads join the way to the gate, not the one through the wall.
    paved.set(before)
    for (const p of walkLine(roads.find(r => r.kind === 'castle')!.line.slice(1), g.cell * 0.5)) paved[g.near(p)] = 1
  }
  for (const p of calls) lay(p, 'harbour', (rootOf(site, links, roots, p) ?? nuclei[0]!).at)
  for (const { at: p, land } of homes) if (!roads.some(r => (land ? walkLine(r.line, 8).some(q => pointInRing(q, land)) : lineDistance(p, r.line) < NEAR))) lay(p, 'harbour', (rootOf(site, links, roots, p) ?? nuclei[0]!).at)
  const over: (readonly (Nucleus | undefined)[])[] = []
  for (const line of crossed) {
    const f = drawnFerry(site, line), fail = (reason: string) => issues.push({ what: 'ferry', reason, hard: true })
    if (!f) { fail(tr('there is no free water between these points, or the shore is more than 130 m away.')); continue }
    const ends = f.line.map((p, i) => { const dry = add(p, scale(f.ends[i]!, -16)); return { dry, root: rootOf(site, links, roots, dry), out: f.ends[i]! } })
    // Where nobody lives on the other side, the road goes on to the edge of the map.
    const reached = ends.map(({ dry, root, out }) => { const ok = lay(dry, 'harbour', (root ?? nuclei[0]!).at) || (!root && lay(dry, 'harbour', null)); if (ok) quay(dry, out); return ok })
    if (!reached.some(Boolean)) { fail(tr('there is no road to either bank.')); continue }
    ferries.push(f)
    over.push(ends.map(e => e.root))
  }
  let cut = 0
  for (const n of roots.slice(1)) {
    if (over.some(o => o.includes(n) && o.some(e => e && e !== n))) continue
    const f = findFerry(site, main, n.at)
    if (!f) { cut++; continue }
    ferries.push(f.ferry)
    for (const [p, to] of [[f.ferry.line[0], main], [f.ferry.line[1], n.at]] as const) { const k = p === f.ferry.line[0] ? 1 : -1, dry = add(p, scale(f.along, -16 * k)); lay(dry, 'harbour', to); quay(dry, scale(f.along, k)) }
  }
  // A bridge nobody needs yet gets roads of its own on both banks. Where there is nothing to reach, the road goes on out of the map.
  if (gauge) for (const [n, s] of spots.entries()) {
    // Bridges over canals come later, with the streets along the water.
    if (s.river >= 0 && site.rivers[s.river]!.canal) continue
    if (s.river < 0 ? roads.some(r => passes(r.line, s)) : roads.some(r => crossings(r.line, site.rivers[s.river]!.line).some(h => dist(h.at, s.at) < 1.5 * g.cell))) continue
    const ends = [1, -1].map(k => add(s.at, scale(s.over, k * s.half)))
    gauge.shut = n
    const joined = ends.map(e => lay(e, 'link', main))
    if (joined.includes(true)) ends.forEach((e, k) => { if (!joined[k] && lay(e, 'link', null)) roads.at(-1)!.line.reverse() })
    else issues.push({ what: 'bridge', reason: tr('a road to it cannot be laid.'), hard: true })
    gauge.shut = -1
    if (joined.includes(true)) roads.push({ kind: 'link', line: joined[0] ? [...ends].reverse() : ends })
    for (const p of walkLine(ends, g.cell * 0.5)) paved[g.near(p)] = 1
  }
  // A castle moved onto another part of the town takes the start of its street.
  if (fort) for (const r of roads) if (r.kind !== 'castle' && pointInRing(r.line[0]!, fort)) { const pts = walkLine(r.line, 3), k = pts.findLastIndex(q => pointInRing(q, fort) || lineDistance(q, fort, true) < 9); if (k < pts.length - 2) r.line = pts.slice(k + 1) }
  return { roads, ferries, cut, issues, keep: opened }
}

/** Without the small teeth that a way on the grid cuts to climb a bank; real bends stay. */
function calm(line: readonly Pt[]): Pt[] {
  const pts = walkLine(line, 5), n = pts.length - 1
  return pts.map((_, i): Pt => { const w = Math.min(8, i, n - i); let x = 0, y = 0; for (let k = i - w; k <= i + w; k++) { x += pts[k]![0]; y += pts[k]![1] } return [x / (2 * w + 1), y / (2 * w + 1)] })
}

/** The shortest way by land and boat between two parts of the town. */
function findFerry(site: Site, a: Pt, b: Pt): { ferry: Ferry; along: Pt } | null {
  const { grid: g, sea, cliff, R } = site, shore = site.water.flatMap(q => walkLine([...q, q[0]!], 34)).filter(p => g.read(sea, p) < 20 && g.read(cliff, p) < 0.4 && Math.max(Math.abs(p[0]), Math.abs(p[1])) < g.half - 30)
  /** Reached on foot from this side. */
  const own = (from: Pt) => shore.map(p => ({ p, d: dist(p, from) })).filter(({ p, d }) => d < 1.5 * R && walkLine([from, p], 14).slice(0, -2).every(q => g.read(sea, q) > 0)), pairs: { p: Pt; q: Pt; d: number }[] = []
  for (const p of own(a)) for (const q of own(b)) pairs.push({ p: p.p, q: q.p, d: p.d + q.d + 1.4 * dist(p.p, q.p) })
  for (const { p, q } of pairs.sort((x, y) => x.d - y.d)) if (dist(p, q) > 40 && walkLine([p, q], 14).slice(1, -1).every(o => g.read(sea, o) < 1)) { const l = dist(p, q); const along: Pt = [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; return { ferry: { line: [p, q], ends: [along, scale(along, -1)] }, along } }
  return null
}

/** Bridges are straight, whatever the road does on the banks. */
function overWater(site: Site, line: Pt[]): Pt[] {
  if (!site.rivers.some(o => crossings(line, o.line).length)) return line
  const pts = walkLine(line, 3), n = pts.length - 1
  return simplify(pts.filter((p, i) => i === 0 || i === n || site.grid.read(site.bank, p) > 4), 0.2)
}

/** A road goes over a given bridge at a right angle to the river. */
function square(spots: readonly Spot[], line: Pt[]): Pt[] {
  let out = line
  for (const s of spots) {
    const a = add(s.at, scale(s.over, -s.half)), b = add(s.at, scale(s.over, s.half)), hit = crossings(out, tickOf(s))[0]
    if (!hit) continue
    const far = (p: Pt) => Math.abs(dot(sub(p, s.at), s.over)) > s.half + 6 || Math.abs(cross(sub(p, s.at), s.over)) > 45
    let i = Math.floor(hit.a), k = i + 1
    while (i > 0 && !far(out[i]!)) i--
    while (k < out.length - 1 && !far(out[k]!)) k++
    const up = dot(sub(out[k]!, out[i]!), s.over) > 0
    out = [...out.slice(0, i + 1), ...(up ? [a, b] : [b, a]), ...out.slice(k)]
  }
  return out
}

/** The longest part of a street that needs no bridge except the given ones. */
export function between(site: Site, line: Pt[], wanted: readonly Crossing[]): Pt[] {
  const hits = site.rivers.filter(shutIn).flatMap(o => crossings(line, o.line).map(h => ({ ...h, width: o.width }))).filter(h => wanted.every(w => dist(w.at, h.at) > 30))
  if (!hits.length) return line
  const parts: Pt[][] = [[]]
  for (const p of walkLine(line, 3)) { if (hits.some(h => dist(h.at, p) < h.width / 2 + 9)) { if (parts.at(-1)!.length) parts.push([]) } else parts.at(-1)!.push(p) }
  return simplify(parts.sort((a, b) => b.length - a.length)[0]!, 0.2)
}

type Ends = Pick<Bridge, 'line'>
/** Two roads on the same bridge. */
const twin = ({ line: [a, b] }: Ends, { line: [p, q] }: Ends): boolean => dist(a, p) + dist(b, q) < 20 || dist(a, q) + dist(b, p) < 20
/** Every place where a road passes over the river. */
export function findBridges(site: Site, roads: readonly Road[], wanted: readonly Crossing[] = [], spots: readonly Spot[] = [], ways: readonly Way[] = [], /** Over ravines. */ spans: readonly Span[] = []): Bridge[] {
  const out: Bridge[] = [], widths = wanted.flatMap(w => { const s = w.width === undefined ? null : spotOn(site, w.at); return s ? [{ at: s.at, width: w.width! }] : [] })
  for (const s of spots) { const r = s.river < 0 && roads.find(o => passes(o.line, s)); if (r) out.push({ line: endsOf(s), width: widths.find(w => dist(w.at, s.at) < 25)?.width ?? widthOf(r) }) }
  for (const s of spans) if (s.line.every(q => roads.some(r => lineDistance(q, r.line) < 1.5)) && !out.some(o => twin(o, s))) out.push({ line: s.line, width: widths.find(w => lineDistance(w.at, s.line) < 20)?.width ?? s.width, deep: true })
  // Where a canal joins other water, one bridge goes over both.
  const clear = (p: Pt) => !site.canals.length || site.rivers.every(o => lineDistance(p, o.line) > o.width / 2 + 1)
    // A street drawn by hand gets its bridges over canals; over a river it needs one of the brief.
  for (const { line, width, canal, given } of site.rivers) for (const r of [...roads.map((o): { line: readonly Pt[]; wide: number; road?: Road } => ({ line: o.line, wide: widthOf(o), road: o })), ...(canal && !given ? ways.map(o => ({ line: o.line, wide: o.width, road: undefined })) : [])]) for (const h of crossings(r.line, line)) {
    // Out at sea the river is only a line on the map; in its mouth the two are one water.
    if (site.grid.read(site.sea, h.at) < -6 || out.some(o => o.deep && lineDistance(h.at, o.line) < o.width / 2 + 3)) continue
    const at = (dir: 1 | -1): Pt => {
      /** First dry point along these points, or null when they end over the water. */
      const dry = (from: Pt, way: readonly Pt[]): { at: Pt; far: number } | null => {
        let p = from, far = 0
        for (const q of way) { const l = dist(p, q), n = Math.ceil(l); for (let s = 1; s <= n; s++) { const o = lerp(p, q, s / n); if (lineDistance(o, line) > width / 2 + 3 && shoreGap(site, o) > 1 && clear(o)) return { at: o, far: far + (l * s) / n } } p = q; far += l }
        return null
      }
      const pts = dir > 0 ? r.line.slice(Math.floor(h.a) + 1) : r.line.slice(0, Math.floor(h.a) + 1).reverse()
      const own = dry(h.at, pts), end = pts.at(-1) ?? h.at
      if (own || clear(end)) return own?.at ?? end
      // The road joins another one on the bridge, and that one leads on to the land.
      const on = roads.flatMap(o => { if (o === r.road || lineDistance(end, o.line) > 1.5) return []; const k = o.line.findIndex((q, i) => i + 1 < o.line.length && lineDistance(end, [q, o.line[i + 1]!]) <= 1.5); return [dry(end, o.line.slice(k + 1)), dry(end, o.line.slice(0, k + 1).reverse())] }).filter(o => o !== null)
      return on.sort((x, y) => x.far - y.far)[0]?.at ?? end
    }
    const b: Bridge = { line: [at(-1), at(1)], width: widths.find(w => dist(w.at, h.at) < 25)?.width ?? r.wide }
    if (wanted.length && out.some(o => dist(lerp(...o.line, 0.5), h.at) < 30)) continue
    if (!out.some(o => twin(o, b))) out.push(b)
  }
  return out
}
