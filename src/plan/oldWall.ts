import { add, dist, lerp, lineDistance, scale, sub, unit, type Pt } from '../core/geom.ts'
import { Rng } from '../core/random.ts'
import { riverGap } from './anchors.ts'
import type { Brief } from './brief.ts'
import { Run, turnRoads } from './passage.ts'
import { crossings, edgeDistance, grow, inShape, join, lengthOf, simplify, stretches, walkLine, type Shape } from './poly.ts'
import { isMain, WIDTH, widthOf, type Road } from './roads.ts'
import { nearestOn } from './spans.ts'
import { SETBACK, shoreGap, type Site } from './site.ts'
import { towersAlong } from './towers.ts'
import type { Gate, Town } from './town.ts'

/** The wall of the town before its last growth, now between the old quarters and the new ones. */
export interface OldWall { lines: Pt[][]; gates: Gate[]; towers: Pt[] }

/** Free ground on both sides of it, from its middle; the same as at the wall of today. */
export const FOOT = 6.5
/** The street on the line of its ditch runs so far out. */
const aside = (): number => FOOT + WIDTH.ring / 2
/** Nearer than this to the edge of today the two walls were one. */
const APART = 62
/** So far an end goes on: to the castle or the water, and to the wall of today. */
const REACH = 96, ACROSS = 130
/** Free wall between a gate and an end, and between two gates. */
const BESIDE = 15, BETWEEN = 45
/** A road that stays longer than this in the wall runs along it. */
const ALONG = 62
/** Nobody walks farther than twice this to a gate. */
const WALK = 90
const LEAST = 24

/** Leaves the wall of the stage before today standing. The street in its place moves out of its way, and roads that meet it aslant turn to its gates. */
export function layOldWall(site: Site, brief: Brief, town: Town, roads: readonly Road[], taken: Shape): OldWall | null {
  const stage = town.stages.at(-2), now = town.stages.at(-1)
  if (!stage || !now || !brief.inner || brief.inner === 'none' || brief.walls === 'none') return null
  const { grid: g } = site, shut = grow(join(taken, [town.market], ...town.squares.map(r => [r]), ...town.halls.map(h => [h.ring])), FOOT + 1), castles = town.castle ? [town.castle] : []
  const dry = (p: Pt) => g.read(site.sea, p) > g.read(site.cliff, p) * 17 + SETBACK + 6 && riverGap(site, p) > SETBACK + 3, atCastle = (p: Pt, by = 3) => castles.some(c => inShape(p, [c]) || lineDistance(p, c, true) < by)
  const free = (p: Pt) => dry(p) && !atCastle(p) && !inShape(p, shut) && inShape(p, now) && edgeDistance(p, now) > APART
  let lines: Pt[][] = []
  for (const r of stage) for (const l of stretches(simplify(r, 2, true), p => free(p) && !lines.some(o => lineDistance(p, o) < 2 * aside() + 10), true)) if (lengthOf(l) >= 70) lines.push(l)
  const closed = (l: readonly Pt[]) => l.length > 3 && dist(l[0]!, l.at(-1)!) < 0.5
  /** Where an end goes on to, if nothing is in its way. */
  const goal = (p: Pt, own: readonly Pt[]): Pt | null => {
    const ends: Pt[] = castles.map(c => nearestOn(p, [...c, c[0]!])).filter(q => dist(p, q) < REACH)
    const rims = town.walls.flatMap(w => walkLine(w.line, 4)).filter(q => dist(p, q) < ACROSS && !town.gates.some(o => dist(o.at, q) < 26)).sort((a, b) => dist(a, p) - dist(b, p))
    // The nearest places of the wall, not too close to each other.
    for (const q of rims) if (ends.length < 14 && !ends.some(o => dist(o, q) < 12)) ends.push(q)
    const v = (x: number, y: number) => shoreGap(site, [p[0] + x, p[1] + y]), to = unit([v(-8, 0) - v(8, 0), v(0, -8) - v(0, 8)])
    if (v(0, 0) < REACH) for (let t = 0; t < REACH + 8; t += 2) if (shoreGap(site, add(p, scale(to, t))) < 0) { ends.push(add(p, scale(to, t))); break }
    return ends.sort((a, b) => dist(a, p) - dist(b, p)).find(q => dist(p, q) > 1 && walkLine([p, q], 2).slice(1, -1).every(s => shoreGap(site, s) > 0 && (!inShape(s, shut) && inShape(s, now) || shoreGap(site, s) < SETBACK + 6 || atCastle(s, 30)))
      && lines.every(o => !crossings([lerp(p, q, 0.03), q], o).length) && own.every(o => dist(o, p) < 1 || dist(o, q) > 12) && !town.walls.some(w => crossings([p, lerp(p, q, 0.97)], w.line).length)) ?? null
  }
  lines = lines.map(l => { if (closed(l)) return l; const a = goal(l[0]!, l), b = goal(l.at(-1)!, l); return [...(a ? [a] : []), ...l, ...(b ? [b] : [])] })

  const ways = [...roads.map((r, road) => ({ line: r.line, width: widthOf(r), road, main: isMain(r) })).filter(r => r.main), ...(brief.ways ?? []).map(w => ({ line: w.line, width: w.width, road: -1 }))], gates: Gate[] = [], out: Pt[][] = []
  for (const [n, l] of lines.entries()) {
    const line = closed(l) ? fromFar(l, ways.map(w => w.line)) : l, run = new Run(line), cuts: [number, number][] = [], doors: { s: number; gate: Gate; span: [number, number] }[] = []
    const steps = Array.from({ length: Math.ceil(run.length / 2) + 1 }, (_, i) => Math.min(run.length, i * 2)), rest: [number, number][] = []
    for (const way of ways) {
      const close = steps.map(s => lineDistance(run.point(s), way.line) < way.width / 2 + 4.5)
      for (let i = 0; i < steps.length; i++) {
        if (!close[i]) continue
        let k = i
        while (k + 1 < steps.length && close[k + 1]) k++
        const span: [number, number] = [steps[i]!, steps[k]!], hits = crossings(way.line, line).map(h => ({ ...h, s: run.near(h.at).s })).filter(h => h.s >= span[0] - 3 && h.s <= span[1] + 3)
        i = k
        if (hits.length === 1 && span[1] - span[0] < ALONG) {
          const { at, a, s } = hits[0]!, d = unit(sub(way.line[Math.floor(a) + 1]!, way.line[Math.floor(a)]!)), to = inShape(add(at, scale(d, 5)), stage) ? scale(d, -1) : d
          if (!doors.some(o => dist(o.gate.at, at) < 3)) doors.push({ s, gate: { at, out: to, road: way.road }, span })
        } else (hits.length ? cuts : rest).push(span)
      }
    }
    doors.sort((a, b) => a.s - b.s)
    // Two roads side by side leave no room for two gatehouses: the wall is open there.
    const bad = new Set(doors.filter((o, i) => doors.some((q, k) => k !== i && Math.min(Math.abs(q.s - o.s), dist(q.gate.at, o.gate.at)) < BETWEEN)))
    for (const o of doors) if (bad.has(o) || [...gates, ...town.gates].some(q => dist(q.at, o.gate.at) < BETWEEN) || (!closed(line) && Math.min(o.s, run.length - o.s) < BESIDE)) { cuts.push(o.span); bad.add(o) }
    const sound = doors.filter(o => !bad.has(o) && !cuts.some(c => o.s > c[0] - BESIDE && o.s < c[1] + BESIDE))
    for (const o of doors) if (!sound.includes(o) && !bad.has(o)) cuts.push(o.span)
    // A street that joins the road just at the gate is no reason for a gap.
    for (const c of rest) if (!sound.some(o => c[0] < o.span[1] + 8 && c[1] > o.span[0] - 8)) cuts.push(c)
    let kept = without([0, run.length], cuts)
    if (brief.inner === 'parts') kept = ruined(kept, sound.map(o => o.s), new Rng(brief.seed, 52, n))
    for (const [a, b] of kept) {
      if (b - a < LEAST) continue
      out.push([run.point(a), ...line.filter((_, i) => run.at[i]! > a + 0.5 && run.at[i]! < b - 0.5), run.point(b)])
      gates.push(...sound.filter(o => o.s > a + 8 && o.s < b - 8).map(o => o.gate))
    }
  }
  if (!out.length) return null
  turnRoads(site, { gates, walls: [...out, ...town.walls.map(w => w.line)], home: stage, others: town.gates, still: [[town.market], ...town.squares.map(r => [r]), ...town.halls.map(h => [h.ring]), ...castles.map(c => [c]), taken].filter(s => s.length) }, roads)

  // The street runs where the ditch was. Older rings keep away from it.
  const ditch = grow(stage, aside()), clear = (p: Pt) => dry(p) && !atCastle(p) && edgeDistance(p, now) > 45 && inShape(p, now) && !inShape(p, shut)
  town.rings = [...ditch.flatMap(r => stretches(simplify(r, 0.4, true), clear, true)), ...town.rings.flatMap(l => stretches(l, p => edgeDistance(p, stage) > 30))].filter(l => lengthOf(l) >= Math.min(110, 0.28 * site.R))
  return { lines: out, gates, towers: [] }
}

/** Streets of the old quarters that end at the wall far from any gate get one of their own; then the towers find their places. */
export function finishOldWall(old: OldWall, town: Town, roads: readonly Road[], stage: Shape): void {
  const rings = roads.filter(r => r.kind === 'ring')
  const found = roads.flatMap((r, road) => (r.kind === 'street' || r.kind === 'lane' ? [false, true] : []).flatMap(last => {
    const end = last ? r.line.at(-1)! : r.line[0]!, line = old.lines.find(l => lineDistance(end, l) < FOOT + 3)
    if (!line || !inShape(end, stage)) return []
    const run = new Run(line), { s } = run.near(end), at = run.point(s), d = unit(sub(run.point(Math.min(run.length, s + 2)), run.point(Math.max(0, s - 2)))), side: Pt = [d[1], -d[0]], out = inShape(add(at, scale(side, 5)), stage) ? scale(side, -1) : side, to = add(at, scale(out, aside()))
    if (dist(line[0]!, line.at(-1)!) > 1 && Math.min(s, run.length - s) < BESIDE + 3) return []
    const way: Pt[] = [add(at, scale(out, -FOOT)), to]
    if (old.lines.reduce((n, l) => n + crossings(last ? [...r.line, ...way] : [...[...way].reverse(), ...r.line], l).length, 0) !== 1) return []
    return [{ r, road, last, at, out, line, on: rings.some(o => lineDistance(to, o.line) < 4), way }]
  }))
  const far = (p: Pt) => Math.min(Infinity, ...[...old.gates, ...town.gates].map(o => dist(o.at, p)))
  for (;;) {
    // Best where the street outside goes on; a long wall without any gate takes what there is.
    const spots = found.map(o => ({ o, d: far(o.at) })).sort((a, b) => Math.min(b.d, 1e4) - Math.min(a.d, 1e4)), next = (spots.find(o => o.o.on && o.d > WALK) ?? spots.find(o => o.d > BETWEEN && lengthOf(o.o.line) > 150 && !old.gates.some(g => lineDistance(g.at, o.o.line) < 1)))?.o
    if (!next) break
    next.r.line = next.last ? [...next.r.line, ...next.way] : [...next.way.reverse(), ...next.r.line]
    old.gates.push({ at: next.at, out: next.out, road: next.road })
  }
  for (const l of old.lines) for (const p of towersAlong(l, 46, old.gates.map(o => o.at))) if (!old.towers.some(t => dist(t, p) < 18) && !town.towers.some(t => dist(t, p) < 16) && ![...old.gates, ...town.gates].some(o => dist(o.at, p) < 18)) old.towers.push(p)
}

/** Everything that is wrong with the old wall. */
export function oldWallFaults(site: Site, old: OldWall, roads: readonly Road[], outer: readonly { line: readonly Pt[] }[], halls: readonly { ring: readonly Pt[] }[]): string[] {
  const out: string[] = [], at = (p: Pt) => p.map(Math.round).join()
  for (const l of old.lines) {
    for (const r of roads) for (const h of crossings(r.line, l)) if (!old.gates.some(o => dist(o.at, h.at) < 2)) out.push(`Road (${r.kind}) goes through the old wall at ${at(h.at)}`)
    for (const w of outer) for (const h of crossings(l, w.line)) if (Math.min(dist(h.at, l[0]!), dist(h.at, l.at(-1)!)) > 1.5) out.push(`The old wall crosses the new one at ${at(h.at)}`)
    for (const o of old.lines) if (o !== l) for (const h of crossings(l, o)) out.push(`The old wall crosses itself at ${at(h.at)}`)
    const p = walkLine(l, 4).slice(6, -6).find(q => shoreGap(site, q) < 0 || halls.some(h => inShape(q, [h.ring])))
    if (p) out.push(`The old wall stands in the water or a building at ${at(p)}`)
  }
  for (const [i, a] of old.gates.entries()) {
    if (old.gates.slice(i + 1).some(b => dist(a.at, b.at) < 30)) out.push(`Old gates too close at ${at(a.at)}`)
    if (!old.lines.some(l => lineDistance(a.at, l) < 1)) out.push(`An old gate without a wall at ${at(a.at)}`)
  }
  return out
}

/** A closed line that starts far from all roads, so that no gate falls on the seam. */
function fromFar(l: readonly Pt[], ways: readonly (readonly Pt[])[]): Pt[] {
  const open = walkLine(l, 10).slice(0, -1), away = (p: Pt) => Math.min(Infinity, ...ways.map(w => lineDistance(p, w))), best = open.reduce((a, p) => (away(p) > away(a) ? p : a)), run = new Run(l), { s } = run.near(best)
  return [best, ...l.slice(0, -1).filter((_, i) => run.at[i]! > s + 0.5), ...l.slice(0, -1).filter((_, i) => run.at[i]! < s - 0.5), best]
}

/** What is left of a stretch without the cuts. */
function without(all: [number, number], cuts: readonly (readonly [number, number])[]): [number, number][] {
  return cuts.reduce<[number, number][]>((left, [a, b]) => left.flatMap(([p, q]): [number, number][] => [[p, Math.min(q, a)], [Math.max(p, b), q]]).filter(([p, q]) => q - p > 1), [all])
}

/** Most gates with a piece of wall on each side, and a few pieces between them. */
function ruined(kept: readonly [number, number][], gates: readonly number[], r: Rng): [number, number][] {
  const want: [number, number][] = gates.filter(() => r.chance(0.8)).map(s => [s - r.range(18, 40), s + r.range(18, 40)]), end = Math.max(0, ...kept.map(k => k[1]))
  for (let s = r.range(0, 80); s < end;) { const l = r.range(40, 105), piece: [number, number] = [s, s + l]; s += l + r.range(60, 150); if (!gates.some(o => o > piece[0] - 30 && o < piece[1] + 30)) want.push(piece) }
  return kept.flatMap(([a, b]) => want.map(([p, q]): [number, number] => [Math.max(a, p), Math.min(b, q)])).filter(([p, q]) => q - p > LEAST).sort((a, b) => a[0] - b[0]).reduce<[number, number][]>((all, k) => { const last = all.at(-1); if (last && k[0] < last[1] + 20) last[1] = Math.max(last[1], k[1]); else all.push([...k]); return all }, [])
}
