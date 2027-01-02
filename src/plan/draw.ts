import { tr } from '../core/lang.ts'
import { abbeyOf, type Box } from '../core/abbey.ts'
import { arenaOf, halvesOf, rimOf } from '../core/arena.ts'
import { barracksOf } from '../core/barracks.ts'
import { leperOf } from '../core/leper.ts'
import { Pit } from '../core/quarry.ts'
import { formOf, hallSeed, isPrecinct, Lot } from '../core/halls.ts'
import { spotOn } from './spans.ts'
import type { GreenKind } from '../core/city.ts'
import { add, bounds, centroid, lineDistance, nearestOf, pointInRing, scale, sub, unit, type Pt } from '../core/geom.ts'
import { barrowsOf } from '../core/barrows.ts'
import { campOf, clearOf, tourneyOf } from '../core/grounds.ts'
import { rowsIn } from '../core/orchards.ts'
import { Rng } from '../core/random.ts'
import { gradeStreets } from '../core/grade.ts'
import { flightsOf, USUAL_STAIRS, type Flight } from '../core/stairs.ts'
import { riverGap } from './anchors.ts'
import type { Ward } from '../core/wards.ts'
import type { Citadel } from './citadel.ts'
import { heartOf, type District } from './districts.ts'
import type { Fabric } from './fabric.ts'
import { greenRings } from './greens.ts'
import { contours } from './field.ts'
import { callGates, callSquares, gatesOf, labelsOf, nameStreets } from './names.ts'
import type { Plan } from './plan.ts'
import { discOf } from './port.ts'
import { areaOf, cut, edgeDistance, grow, inShape, simplify, walkLine, type Shape } from './poly.ts'
import { isMain, WIDTH, widthOf, type Road } from './roads.ts'

const f = (v: number) => String(Math.round(v * 10) / 10)
const move = (l: readonly Pt[], closed = false) => `M${l.map(p => `${f(p[0])} ${f(-p[1])}`).join('L')}${closed ? 'Z' : ''}`
const fill = (s: Shape) => s.map(r => move(r, true)).join('')
const TINT = { old: '#c9a27c', new: '#dcc3a0', planned: '#d8bd8f', harbour: '#a9b5b0', suburb: '#d5cba6' } as const
/** Houses by who lives in the district. */
export const WARD_COLOURS: Record<Ward, string> = { plain: '#86593f', merchant: '#c0761f', craft: '#5e6b35', rich: '#8a2d4c', poor: '#8d8478', port: '#33657e' }
/** The first core is the darkest. */
const tint = ({ stage, kind }: District, stages: number) => (kind === 'old' && stages - stage > 2 ? '#b58460' : TINT[kind])

export interface DrawOptions { /** Numbers of districts, scale bar and names. */ labels: boolean; /** Streets and houses. */ fabric?: Fabric }

/** How far from the middle a shape goes, to any side of the map. */
const reach = (s: Shape): number => Math.max(0, ...s.flat().map(q => Math.max(Math.abs(q[0]), Math.abs(q[1]))))
/** Half of the side of the picture, in metres. */
export const viewOf = ({ site, stages, suburbs, villages }: Plan): number => Math.min(site.grid.half - 4, Math.max(site.R * 1.95 + 60, 1.12 * reach(stages.at(-1) ?? []), ...[...suburbs.filter(o => o.wish !== undefined), ...villages].map(o => 1.05 * reach(o.shape) + 30)))

/** Flights of stairs in the side streets, as the scene will have them. */
export function flightsOn(p: Plan, fabric: Fabric): Flight[] {
  const lines = (l: readonly Road[]) => l.map(r => ({ pts: r.line, width: widthOf(r) })), g = p.site.grid
  const ways = [...lines(p.roads.filter(r => r.kind === 'lane')), ...fabric.lanes.filter(l => !l.apron).map(l => ({ pts: l.line, width: l.width }))], wide = lines(p.roads.filter(r => r.kind !== 'lane')), land = (q: Pt) => g.read(p.site.height, q)
  const main = p.roads.filter(r => isMain(r)), streets = gradeStreets({ roads: lines(main), own: [...ways.map(l => ({ ...l, foot: true })), ...lines(p.roads.filter(r => r.kind !== 'lane' && !isMain(r)))] }, q => Math.min(g.read(p.site.sea, q), riverGap(p.site, q)), land, () => false, [], [])
  return flightsOf(ways, wide, (x, y) => streets.at([x, y], 3)?.z ?? land([x, y]), USUAL_STAIRS)
}

/** Wet land with tufts of reed and pools, as on old maps. */
function drawMarsh({ marsh, brief }: Plan, path: (d: string, attrs: string) => void, thick: number): void {
  if (!marsh.land.length) return
  const b = bounds(marsh.land), step = Math.max(26, thick * 3.4), size = step * 0.2, tufts: string[] = [], edge = nearestOf([...marsh.land.map(line => ({ line, width: 0, closed: true })), ...marsh.pools.map(line => ({ line, width: size * 0.2, closed: true }))]), bank = nearestOf(marsh.dykes)
  path(fill(marsh.land), `fill="#bfc9a4" stroke="#8b9a78" stroke-width="${f(thick * 0.14)}" stroke-dasharray="${f(thick * 0.8)} ${f(thick * 0.6)}" class="marsh"`)
  path(marsh.pools.map(r => move(r, true)).join(''), `fill="#9dbac4" stroke="#6d8d92" stroke-width="${f(thick * 0.14)}" class="pool"`)
  for (let y = b.minY + step / 2, row = 0; y < b.maxY; y += step, row++) for (let x = b.minX + (row % 2 ? step : step / 2); x < b.maxX; x += step) {
    const r = new Rng(brief.seed, 29, Math.round(x), Math.round(y)), q: Pt = [x + r.range(-0.25, 0.25) * step, y + r.range(-0.25, 0.25) * step]
    if (r.chance(0.25) || edge(...q) < size * 1.4 || bank(...q) < size * 1.8 || !inShape(q, marsh.land) || marsh.pools.some(o => pointInRing(q, o))) continue
    tufts.push(`M${f(q[0] - size)} ${f(-q[1])}h${f(2 * size)}M${f(q[0])} ${f(-q[1])}v${f(-size)}M${f(q[0] - size * 0.35)} ${f(-q[1])}l${f(-size * 0.35)} ${f(-size * 0.75)}M${f(q[0] + size * 0.35)} ${f(-q[1])}l${f(size * 0.35)} ${f(-size * 0.75)}`)
  }
  path(tufts.join(''), `fill="none" stroke="#6d7d58" stroke-width="${f(Math.max(0.7, thick * 0.12))}"`)
}

/** The plan as an SVG picture, north up. Knows nothing about the page, so that a server can use it too. */
/** A castle drawn by hand: paved yards, buildings, walls and towers. */
function drawCastle(c: Citadel, path: (d: string, attrs: string) => void, thick: number): void {
  const wall = f(Math.min(thick, 7)), line = `stroke="#33302b" stroke-width="${wall}" stroke-linejoin="round"`
  c.yards.forEach((r, i) => path(move(r, true), `fill="${i === c.yards.length - 1 ? '#efe2bd' : '#e2d3aa'}" class="yard"`))
  for (const r of c.bastions) path(move(r, true), 'fill="#8a7d6b" class="bastion"')
  for (const g of c.greens) path(move(g.ring, true), `fill="${g.kind === 'park' || g.kind === 'wood' ? '#a3bf78' : '#c3cf92'}" stroke="#6f8050" stroke-width="1"`)
  for (const l of c.ways) path(move(l), 'fill="none" stroke="#fffaf0" stroke-width="5" stroke-linejoin="round"')
  path(c.lodges.map(l => move(l.ring, true)).join(''), 'fill="#5a4a63" stroke="#26222b" stroke-width=".8" class="lodge"')
  path(move(c.keep, true), 'fill="#3f3a45" stroke="#26222b" stroke-width="2" class="keep"')
  path(move(c.ring, true), `fill="none" ${line} class="castle"`)
  for (const w of c.inner) path(move(w.line), `fill="none" ${line}`)
  path(c.towers.map(t => move(discOf(t, 5.5), true)).join(''), 'fill="#33302b"')
  for (const g of [c.gate, ...c.inner.flatMap(w => w.gate ?? [])]) { const n: Pt = [-g.out[1] * 4.5, g.out[0] * 4.5]; path([add(g.at, n), sub(g.at, n)].map(q => move(discOf(q, 3.4), true)).join(''), 'fill="#8c2f22"') }
}

/** Camps and tournament grounds from above. Tells where a tree may stand between them. */
function drawGrounds(p: Plan, path: (d: string, attrs: string) => void, thick: number): (q: Pt, r: number) => boolean {
  const shut = [...p.ponds.map(o => o.ring), ...p.halls.map(h => h.ring)], free: ((q: Pt, r: number) => boolean)[] = [], round = (at: Pt, r: number) => move(discOf(at, r), true)
  const box = (at: Pt, turn: number, l: number, w: number) => { const d: Pt = [Math.cos(turn), Math.sin(turn)]; return move([[-l, -w], [l, -w], [l, w], [-l, w]].map(([a, b]): Pt => [at[0] + d[0] * a! - d[1] * b!, at[1] + d[1] * a! + d[0] * b!]), true) }
  const ways = (l: readonly { pts: Pt[]; width: number }[]) => { for (const w of l) path(move(w.pts), `fill="none" stroke="#fbf6e6" stroke-width="${w.width}" stroke-linecap="round" stroke-linejoin="round"`) }
  for (const { kind, ring, gate } of greenRings(p)) {
    if (kind === 'barrows') {
      const { mounds, way } = barrowsOf(ring, shut)
      if (way) ways([{ pts: way, width: 2.6 }])
      path(mounds.map(o => round(o.at, o.r)).join(''), 'fill="#93a867" stroke="#5a6a3c" stroke-width=".9" class="barrows"')
      path(mounds.map(o => round(o.at, o.r * 0.45)).join(''), 'fill="#b4c488"')
    }
    if (kind === 'camp') {
      const c = campOf(ring, gate, shut), few = c.tents
      ways(c.ways)
      if (c.chief) path(round(c.chief.at, c.chief.room), 'fill="#fbf6e6"')
      path(few.map(t => (t.kind === 'bell' ? round(t.at, t.r) : box(t.at, t.turn, 1.9, 1.5))).join(''), 'fill="#fffdf4" stroke="#6b5a40" stroke-width=".6" class="tents"')
      if (c.chief) path(round(c.chief.at, c.chief.r), 'fill="#8a2d4c" stroke="#26222b" stroke-width="1"')
      if (c.wall) path(move(c.wall), `fill="none" stroke="#5a4530" stroke-width="${f(Math.max(2.4, thick * 0.42))}" stroke-linejoin="round" class="palisade"`)
      path(c.towers.map(t => box(t.at, t.turn, 2.4, 2.4)).join(''), 'fill="#5a4530"')
    }
    if (kind === 'tourney') {
      const t = tourneyOf(ring, gate, shut)
      free.push(clearOf(t))
      ways(t.ways)
      if (t.ring) path(round(t.ring.at, t.ring.r), 'fill="#ecdcae" stroke="#6b5a40" stroke-width="1"')
      if (t.lists) {
        const { at, dir, long, wide, covered, open } = t.lists, turn = Math.atan2(dir[1], dir[0]), beside = (v: number): Pt => [at[0] - dir[1] * v, at[1] + dir[0] * v]
        path(box(at, turn, long, wide), 'fill="#ecdcae" stroke="#6b5a40" stroke-width="1.2" class="lists"'); path(box(at, turn, long - 7, 0.4), 'fill="#8a2d4c"')
        path(box(beside(wide + 1.4 + covered[1] / 2), turn, covered[0], covered[1] / 2) + box(beside(-wide - 1.4 - open[1] / 2), turn, open[0], open[1] / 2), 'fill="#b98a5a" stroke="#26222b" stroke-width="1"')
      }
      for (const [k, c] of ['#b0403e', '#3f5f96', '#f4ecd6'].entries()) path(t.tents.filter(o => o.tone % 3 === k).map(o => round(o.at, o.r + 0.4)).join(''), `fill="${c}" stroke="#26222b" stroke-width=".7"`)
    }
  }
  return (q, r) => free.every(o => o(q, r))
}

/** Strokes down the sides of ravines and of hills too steep for houses. */
function slopes({ site: { grid: g, height, rough } }: Plan, thick: number): string {
  const b = bounds(rough), step = thick * 1.25, out: string[] = []
  for (let j = Math.floor(b.minY / step); j * step < b.maxY; j++) for (let i = Math.floor(b.minX / step); i * step < b.maxX; i++) {
    const q: Pt = [(i + (j % 2 ? 0.5 : 0)) * step, j * step], d = g.cell * 0.8, x = g.read(height, [q[0] + d, q[1]]) - g.read(height, [q[0] - d, q[1]]), y = g.read(height, [q[0], q[1] + d]) - g.read(height, [q[0], q[1] - d]), fall = Math.hypot(x, y) / (2 * d)
    if (fall > 0.2 && g.read(height, q) > 0.6 && inShape(q, rough)) out.push(move([q, add(q, scale(unit([x, y]), -Math.min(1.5, 0.5 + fall) * thick * 0.8))]))
  }
  return out.join('')
}

export function drawPlan(p: Plan, { labels, fabric }: DrawOptions): string {
  const { site } = p, { grid: g } = site, h = viewOf(p), out: string[] = [], thick = Math.max(3.5, site.R / 95)
  const path = (d: string, attrs: string) => { if (d) out.push(`<path d="${d}" ${attrs}/>`) }
  out.push(`<rect x="${-h}" y="${-h}" width="${2 * h}" height="${2 * h}" fill="#e4e0c4"/>`)
  // Lines of equal height, closer where it is steep.
  let low = Infinity, high = -Infinity
  for (const v of site.height) { if (v > 0.5) low = Math.min(low, v); high = Math.max(high, v) }
  const step = high - low > 60 ? 10 : high - low > 24 ? 5 : 2.5
  for (let v = Math.ceil(low / step) * step; v < high; v += step) path(contours(g, site.height, v).map(r => move(simplify(r, 1.5, true), true)).join(''), `fill="#a98c55" fill-opacity="${high - low > 24 ? 0.16 : 0.07}" stroke="#7d6c43" stroke-opacity=".6" stroke-width="${f(thick * 0.18)}"`)
  path(fill(site.water), `fill="#9dbac4" stroke="#54727d" stroke-width="${f(thick * 0.35)}"`)
  // Cliffs get strokes down to the water.
  const ticks: string[] = []
  if (site.land.sea !== 'none') for (const ring of site.water) for (const q of walkLine([...ring, ring[0]!], thick * 1.9)) {
    if (g.read(site.cliff, q) < 0.45 || g.read(site.sea, q) > 12 || Math.max(Math.abs(q[0]), Math.abs(q[1])) > g.half - 8) continue
    const d = unit([g.read(site.sea, [q[0] + 6, q[1]]) - g.read(site.sea, [q[0] - 6, q[1]]), g.read(site.sea, [q[0], q[1] + 6]) - g.read(site.sea, [q[0], q[1] - 6])])
    ticks.push(move([q, add(q, scale(d, thick * (ticks.length % 2 ? 1.7 : 2.6)))]))
  }
  path(ticks.join(''), `fill="none" stroke="#5b5240" stroke-width="${f(thick * 0.32)}"`)
  drawMarsh(p, path, thick)
  for (const s of p.stages.slice(-1)) path(fill(s), 'fill="#f3ead2" fill-opacity=".85"')
  if (site.rough.length) { path(fill(site.rough), `fill="#c6c491" fill-opacity="${site.gully ? 0.8 : 0.25}" class="ravine"`); path(slopes(p, thick), `fill="none" stroke="#6d6039" stroke-width="${f(thick * 0.2)}" stroke-opacity=".75"`) }
  if (site.rivers.length) path(fill(site.water), 'fill="#9dbac4"')
  for (const d of p.districts) path(fill(d.shape), `fill="${tint(d, p.stages.length)}" stroke="#7c6547" stroke-width="${f(thick * 0.16)}" fill-opacity=".78" data-district="${d.id}"`)
  const over: Record<GreenKind, string> = { park: '#a3bf78', meadow: '#c3cf92', cemetery: '#a9b77e', wood: '#86a35e', orchard: '#b3c67f', tourney: '#bccd8d', camp: '#cfc08f', barrows: '#bac98a' }
  for (const o of p.greens) path(fill(o.shape), `fill="${over[o.kind]}" stroke="#6f8050" stroke-width="${f(thick * 0.14)}" class="green" data-kind="${o.kind}"`)
  if (fabric) {
    path(fabric.fields.map(r => move(r, true)).join(''), 'fill="#d8cf98" stroke="#a89c62" stroke-width="1.4"')
    path(fabric.closes.map(r => move(r, true)).join(''), 'fill="#a9b77e"')
    const ways = new Map<number, string>()
    for (const l of fabric.lanes) { const w = Math.round(l.width * 10) / 10; ways.set(w, (ways.get(w) ?? '') + move(l.line)) }
    for (const [w, d] of ways) path(d, `fill="none" stroke="#fbf6e6" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`)
    // Steep lanes will have steps.
    const flights = flightsOn(p, fabric)
    const treads = ({ pts, width }: Flight) => pts.flatMap((q, i) => { if (i % 2 || !pts[i + 1]) return []; const d = unit(sub(pts[i + 1]!, q)), n: Pt = [-d[1] * width * 0.42, d[0] * width * 0.42]; return [move([add(q, n), sub(q, n)])] })
    path(flights.flatMap(treads).join(''), 'fill="none" stroke="#7c5a3a" stroke-width=".7" class="stairs"')
    if (labels) path(fabric.yards.map(l => move(l.ring, true)).join(''), 'fill="none" stroke="#7c6547" stroke-opacity=".45" stroke-width=".5"')
  }
  // Crowns in a park, crosses on a graveyard, a few bushes on a meadow.
  const crowns: string[] = [], crosses: string[] = []
  const wide = p.greens.reduce((s, o) => s + (o.kind === 'wood' ? areaOf(o.shape) : 0), 0), laid = drawGrounds(p, path, thick)
  for (const { shape, kind } of p.greens) {
    if (kind === 'camp' || kind === 'orchard' || kind === 'barrows') continue
    const b = bounds(shape), step = { park: 13, meadow: 34, cemetery: 11, wood: Math.max(9.5, Math.sqrt(wide / 2600)), tourney: 15 }[kind], dense = kind === 'wood'
    for (let y = b.minY + step / 2; y < b.maxY; y += step) for (let x = b.minX + step / 2; x < b.maxX; x += step) {
      const r = new Rng(p.brief.seed, 27, Math.round(x), Math.round(y)), grave = kind === 'cemetery', q: Pt = grave ? [x, y] : [x + r.range(-0.4, 0.4) * step, y + r.range(-0.4, 0.4) * step], size = grave ? 2.6 : dense ? step * r.range(0.4, 0.62) : r.range(2.6, 4.6)
      if (kind === 'tourney' && (!laid(q, size) || edgeDistance(q, shape) > 24)) continue
      if (!inShape(q, shape) || edgeDistance(q, shape) < (dense ? size : size + 3.4) || (!grave && r.chance(dense ? 0.03 : 0.3)) || p.ponds.some(o => pointInRing(q, o.ring) || lineDistance(q, o.ring, true) < size)) continue
      if (grave) crosses.push(`M${f(q[0])} ${f(-q[1] - 2.8)}v5.6M${f(q[0] - 1.7)} ${f(-q[1] - 1)}h3.4`)
      else crowns.push(`M${f(q[0] - size)} ${f(-q[1])}a${f(size)} ${f(size)} 0 1 0 ${f(2 * size)} 0a${f(size)} ${f(size)} 0 1 0 ${f(-2 * size)} 0`)
    }
  }
  for (const { kind, ring } of greenRings(p)) if (kind === 'orchard') for (const { at: [x, y] } of rowsIn({ ring, vines: false }, 1.3)) if (!p.ponds.some(o => pointInRing([x, y], o.ring))) crowns.push(`M${f(x - 2.6)} ${f(-y)}a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0 -5.2 0`)
  path(crowns.join(''), 'fill="#6f9150" stroke="#4f6b39" stroke-width=".5"')
  path(crosses.join(''), 'fill="none" stroke="#5a5a4a" stroke-width=".9"')
  path(p.ponds.map(o => move(o.ring, true)).join(''), `fill="#9dbac4" stroke="#54727d" stroke-width="${f(thick * 0.2)}" class="pond"`)
  for (const d of p.marsh.dykes) path(move(d.line), `fill="none" stroke="#6f6350" stroke-width="${f(d.width + Math.max(5, thick * 0.55))}" class="dyke"`)
  for (const m of p.moats) path(move(m.line), `fill="none" stroke="#54727d" stroke-width="${f(m.width)}" stroke-linejoin="round" stroke-linecap="round" class="moat"`), path(move(m.line), `fill="none" stroke="#9dbac4" stroke-width="${f(m.width - Math.max(1.4, thick * 0.3))}" stroke-linejoin="round" stroke-linecap="round"`)
  for (const r of p.roads) if (isMain(r)) path(move(r.line), `fill="none" stroke="#fbf6e6" stroke-width="${widthOf(r)}" stroke-linecap="round" stroke-linejoin="round"`)
  for (const r of p.roads) if (r.kind === 'trade') path(move(r.line), `fill="none" stroke="#a08a62" stroke-width="${f(thick * 0.14)}" stroke-dasharray="${f(thick * 1.4)} ${f(thick)}"`)
  for (const b of p.bridges) path(move(b.line), `fill="none" stroke="#6b5a40" stroke-width="${b.width + 3}"`), path(move(b.line), `fill="none" stroke="#efe4c8" stroke-width="${b.width - 1}"`)
  for (const d of p.draws) path(move(d.line), `fill="none" stroke="#6b5a40" stroke-width="${f(d.width + 3)}" class="drawbridge"`), path(move(d.line), `fill="none" stroke="#d8b98a" stroke-width="${f(d.width)}"`)
  for (const o of p.ferries) path(move(o.line), `fill="none" stroke="#3d5a66" stroke-width="${f(thick * 0.45)}" stroke-dasharray="${f(thick * 0.9)} ${f(thick * 1.1)}" class="ferry"`)
  for (const m of p.moles) path(move(m.line), `fill="none" stroke="#6f6350" stroke-width="${f(m.width + thick * 0.3)}" stroke-linejoin="round" class="mole"`), path(move(m.line), `fill="none" stroke="#cfc3a8" stroke-width="${f(m.width - thick * 0.1)}" stroke-linejoin="round"`)
  path(p.wharves.flat().map(q => move(q)).join(''), `fill="none" stroke="#6b5a40" stroke-width="${f(Math.max(2.6, thick * 0.5))}" class="wharf"`)
  path(p.banks.flat().map(q => move(q)).join(''), `fill="none" stroke="#5f584c" stroke-width="${f(Math.max(4, thick * 0.8))}" stroke-linejoin="round" class="embankment"`)
  for (const d of p.docks) {
    const spot = (x: number, y: number): Pt => [d.at[0] + d.out[0] * x - d.out[1] * y, d.at[1] + d.out[1] * x + d.out[0] * y]
    path(move(d.ring, true), `fill="#d9c49a" stroke="#6b5a40" stroke-width="${f(thick * 0.3)}" class="dock"`)
    path([-11, 11].map(y => move([spot(-32, y), spot(9, y)])).join(''), 'fill="none" stroke="#6b5a40" stroke-width="7"')
  }
  for (const o of p.mills) {
    const spot = (x: number, y: number): Pt => [o.at[0] + o.out[0] * x - o.out[1] * y, o.at[1] + o.out[1] * x + o.out[0] * y]
    path(move([[-11, -5], [1.5, -5], [1.5, 5], [-11, 5]].map(([x, y]) => spot(x!, y!)), true), `fill="#8a7d6b" stroke="#26222b" stroke-width="${f(thick * 0.3)}" class="mill"`)
    path([-3.5, -2.1, -0.7, 0.7, 2.1, 3.5].map(y => move([spot(1.5, y), spot(5, y)])).join('') + move([spot(3.2, -4.2), spot(3.2, 4.2)]), 'fill="none" stroke="#4a3520" stroke-width="0.8"')
  }
  for (const o of p.quarries) {
    const pit = new Pit(o, () => 50)
    path(move(o.ring, true), `fill="#ddd2b4" stroke="#8d8478" stroke-width="${f(thick * 0.2)}" stroke-dasharray="${f(thick * 0.6)} ${f(thick * 0.5)}" class="quarry"`)
    for (let i = 1; i <= pit.levels; i++) path(move(pit.outline(i > 1 ? pit.foot(i) - 1 : 0, 28), true), `fill="${['#c3bba8', '#aca48f', '#948c78'][i - 1]}" stroke="#5f584c" stroke-width="${f(thick * 0.2)}"`)
  }
  for (const c of p.camps) for (const l of c.paths) path(move(l), 'fill="none" stroke="#efe4c8" stroke-width="2"')
  for (const o of p.inns) path(move(o.ring, true), `fill="#7a4a2a" stroke="#26222b" stroke-width="${f(thick * 0.25)}" class="inn"`)
  for (const c of p.chains) { path(move(c.line), `fill="none" stroke="#33302b" stroke-width="${f(thick * 0.5)}" stroke-dasharray="${f(thick * 0.5)} ${f(thick * 0.5)}" class="chain"`); c.line.forEach((q, i) => { if (c.towers[i]) path(move(discOf(q, 5.5), true), 'fill="#8a7d6b" stroke="#33302b" stroke-width="2"') }) }
  for (const o of p.forts) path(move(discOf(o.at, o.radius), true), `fill="#8a7d6b" stroke="#33302b" stroke-width="${f(thick * 0.6)}" class="fort"`), path(move(discOf(o.at, o.radius * 0.42), true), `fill="#6f6350" stroke="#33302b" stroke-width="${f(thick * 0.3)}"`)
  for (const q of p.harbours.flatMap(h => h.piers)) path(move(q), `fill="none" stroke="#6b5a40" stroke-width="${f(Math.max(5, thick * 0.8))}"`)
  for (const m of [p.market, ...p.squares]) path(move(m, true), `fill="#fffaf0" stroke="#7c6547" stroke-width="${f(thick * 0.25)}"`)
  for (const h of p.halls) if (formOf(h, h.wish) === 'barracks' && !h.model) {
    const b = barracksOf(h.ring, hallSeed(p.brief.seed, h.wish))
    path(move(h.ring, true), `fill="#e0d3ac" stroke="#26222b" stroke-width="${f(thick * 0.35)}" class="hall barracks"`)
    path(move(b.wings.map(([u, v]) => b.lot.p(u, v)), true) + move(b.lot.box(...b.gate), true), 'fill="#5a4a63" stroke="#26222b" stroke-width="1"')
  } else if (formOf(h, h.wish) === 'arena' && !h.model) {
    const a = arenaOf(h.ring), lines = [0.25, 0.5, 0.75].flatMap(k => halvesOf(a, a.deep * k)).map(l => move(l.map(([u, v]) => a.lot.p(u, v)))).join('')
    path(move(rimOf(a, -0.5), true), `fill="#e0d3ac" stroke="#26222b" stroke-width="${f(thick * 0.35)}" class="hall arena"`)
    path(halvesOf(a, 0).map((l, i) => move([...l, ...[...halvesOf(a, a.deep)[i]!].reverse()].map(([u, v]) => a.lot.p(u, v)), true)).join(''), 'fill="#5a4a63" stroke="#26222b" stroke-width="1"')
    path(lines, 'fill="none" stroke="#8b7a94" stroke-width="1.2"')
    if (a.spine) path(move(a.spine.map(([u, v]) => a.lot.p(u, v))), 'fill="none" stroke="#5a4a63" stroke-width="4.4"')
  } else if (formOf(h, h.wish) === 'lighthouse' && !h.model) {
    const l = new Lot(h.ring), r = Math.min(l.D, l.W)
    path(move(discOf(l.at, r * 0.82), true), `fill="#e0d3ac" stroke="#26222b" stroke-width="${f(thick * 0.25)}" class="hall lighthouse"`); path(move(discOf(l.at, r * 0.6), true), 'fill="#5a4a63" stroke="#26222b" stroke-width="1"'); path(move(discOf(l.at, r * 0.26), true), 'fill="#ffc45a"')
  } else if (formOf(h, h.wish) === 'round' && !h.model) {
    const l = new Lot(h.ring), r = Math.min(l.D, l.W) - 0.6, across = l.W >= l.D, end = Math.max(l.D, l.W) - 0.6, half = Math.max(4, Math.min(8, r * 0.42)), dark = `fill="#5a4a63" stroke="#26222b" stroke-width="${f(thick * 0.25)}"`
    // The same wings as those of the building in the scene.
    if (end - r > 6) path(move(across ? l.box(-half, half, -end, end) : l.box(-end, 0, -half, half), true), dark)
    path(move(l.box(0, Math.min(l.D - 0.2, r + 0.4), -r * 0.2, r * 0.2), true), dark); path(move(discOf(l.at, r), true), `${dark} class="hall round"`)
    path(move(discOf(l.at, r * 0.68), true), 'fill="#83708d" stroke="#26222b" stroke-width="1"'); path(move(discOf(l.at, r * 0.1), true), 'fill="#26222b"')
  } else if (formOf(h, h.wish) === 'dome' && !h.model) {
    const l = new Lot(h.ring), r = Math.min(l.D, l.W) - 0.6
    path(move(discOf(l.at, r), true), `fill="#5a4a63" stroke="#26222b" stroke-width="${f(thick * 0.25)}" class="hall dome"`)
    path(move(discOf(l.at, r * 0.47), true) + Array.from({ length: 7 }, (_, i) => { const t = Math.atan2(l.d[1], l.d[0]) + ((i + 0.5) * 2 * Math.PI) / 7; return move(discOf([l.at[0] + Math.cos(t) * r * 0.76, l.at[1] + Math.sin(t) * r * 0.76], r * 0.09), true) }).join(''), 'fill="#83708d" stroke="#26222b" stroke-width="1"')
  } else if (formOf(h, h.wish) === 'leper' && !h.model) {
    const a = leperOf(h.ring, hallSeed(p.brief.seed, h.wish)), rings = (all: readonly Box[]) => all.map(b => move(a.lot.box(...b), true)).join('')
    path(move(h.ring, true), `fill="#c3cf98" stroke="#26222b" stroke-width="${f(thick * 0.3)}" class="hall leper"`)
    path(rings(a.beds), 'fill="#8f9f5c"')
    path(rings([a.chapel, ...a.cabins.map(c => c.box)]), 'fill="#5a4a63" stroke="#26222b" stroke-width="1"')
  } else if (isPrecinct(h)) {
    const a = abbeyOf(h.ring, hallSeed(p.brief.seed, h.wish)), rings = (all: readonly Box[]) => all.map(b => move(a.lot.box(...b), true)).join('')
    path(move(h.ring, true), `fill="#b9c98a" stroke="#26222b" stroke-width="${f(thick * 0.35)}" class="hall abbey"`)
    path(rings(a.beds), 'fill="#8f9f5c"')
    path(rings([a.church, ...a.ranges, a.gate, a.barn, ...(a.infirmary ? [a.infirmary] : [])]), 'fill="#5a4a63" stroke="#26222b" stroke-width="1"')
  } else path(move(h.ring, true), `fill="#5a4a63" stroke="#26222b" stroke-width="${f(thick * 0.25)}" class="hall"`)
  for (const l of p.old?.lines ?? []) path(move(l), `fill="none" stroke="#5c5346" stroke-width="${f(thick * 0.75)}" stroke-linejoin="round" class="old-wall"`)
  for (const w of p.walls) path(move(w.line), `fill="none" stroke="#33302b" stroke-width="${f(thick)}" stroke-linejoin="round"`)
  for (const w of p.waters) if (!w.arches) path(move([w.a, w.b]), `fill="none" stroke="#33302b" stroke-width="${f(thick * 0.45)}" stroke-dasharray="${f(thick * 0.9)} ${f(thick * 0.7)}"`)
  for (const c of p.castles) drawCastle(c, path, thick)
  if (p.castle && !p.castles.length) path(move(p.castle, true), `fill="#8a7d6b" stroke="#33302b" stroke-width="${f(thick)}" stroke-linejoin="round"`)
  if (fabric) {
    const wardOf = new Map(p.districts.map(d => [d.id, d.ward])), homes = new Map<Ward, string>()
    for (const h of fabric.houses) if (h.role === 'house') { const w = h.hut ? 'poor' : wardOf.get(h.district) ?? 'plain'; homes.set(w, (homes.get(w) ?? '') + move(h.ring, true)) }
    for (const [w, d] of homes) path(d, `fill="${WARD_COLOURS[w]}" stroke="#3b2a20" stroke-width=".4" data-ward="${w}"`)
    path(fabric.houses.filter(h => h.role !== 'house').map(h => move(h.ring, true)).join(''), `fill="#3f3a45" stroke="#26222b" stroke-width=".6"`)
  }
  const dot = (q: Pt, r: number, c: string) => out.push(`<circle cx="${f(q[0])}" cy="${f(-q[1])}" r="${f(r)}" fill="${c}"/>`)
  for (const t of p.towers) dot(t, thick * 0.95, '#33302b')
  for (const o of p.old?.gates ?? []) { const n: Pt = [-o.out[1], o.out[0]]; for (const s of [-1, 1]) dot(add(o.at, scale(n, s * (WIDTH.trade / 2 + thick * 0.4))), thick * 0.9, '#8c2f22') }
  for (const t of p.old?.towers ?? []) dot(t, thick * 0.72, '#5c5346')
  for (const o of gatesOf(p)) { const n: Pt = [-o.out[1], o.out[0]]; for (const s of [-1, 1]) dot(add(o.at, scale(n, s * (WIDTH.trade / 2 + thick * 0.6))), thick * 1.25, '#8c2f22') }
  for (const n of p.nuclei.slice(1)) out.push(n.kind === 'springs' ? `<g fill="none" stroke="#2f6f86" stroke-width="${f(thick * 0.5)}">${[-1, 0, 1].map(k => `<path d="M${f(n.at[0] + k * thick * 1.5)} ${f(-n.at[1] + thick * 1.6)}q${f(-thick)} ${f(-thick)} 0 ${f(-thick * 1.6)}t0 ${f(-thick * 1.6)}"/>`).join('')}</g>` : `<circle cx="${f(n.at[0])}" cy="${f(-n.at[1])}" r="${f(thick * 1.5)}" fill="#fffaf0" stroke="#7c6547" stroke-width="${f(thick * 0.5)}"/>`)
  if (labels) {
    const size = f(thick * 4.2), text = (q: Pt, s: string, extra = '') => out.push(`<text x="${f(q[0])}" y="${f(-q[1])}" font-size="${size}" text-anchor="middle" dominant-baseline="central" ${extra}>${s.replace(/[&<>]/g, c => `&#${c.charCodeAt(0)};`)}</text>`)
    out.push(`<g font-family="Constantia, Georgia, serif" fill="#3a2f22" stroke="#f3ead2" stroke-width="${f(thick * 0.9)}" paint-order="stroke" stroke-linejoin="round">`)
    for (const d of p.districts) text(heartOf(d.shape), d.id)
    const c = p.castle?.reduce((s, q): Pt => [s[0] + q[0] / p.castle!.length, s[1] + q[1] / p.castle!.length], [0, 0] as Pt)
    // Names stand below their places, clear of the marks a page puts there.
    const low: Pt = [0, -thick * 9]
    // Where a name has been written, no name of a building goes over it.
    const taken: { at: Pt; half: number }[] = [], tall = thick * 4.4, room = (q: Pt, s: string) => ({ at: q, half: s.length * thick * 1.1 + thick }), named = (q: Pt, s: string) => { taken.push(room(q, s)); text(q, s) }
    if (c && !p.castles.length) named(add(c, low), tr('Castle'))
    for (const o of p.castles) named(add(centroid(o.keep), low), o.name ?? tr('Castle'))
    const titles = callSquares(p)
    named(add(centroid(p.market), low), titles[0] || tr('Market'))
    for (const n of p.nuclei.slice(1)) named(add(n.at, low), n.name)
    for (const h of p.halls) if (h.name && !p.nuclei.some(n => n.name === h.name)) {
      const off = thick * 5 + Math.hypot(...h.size) / 2, wide = room(h.at, h.name).half + Math.hypot(...h.size) / 2, spot = ([[0, -off], [0, off], [wide, 0], [-wide, 0], [0, -off - tall], [0, off + tall]] as Pt[]).map(v => add(h.at, v)).find(q => taken.every(o => Math.abs(o.at[1] - q[1]) > tall || Math.abs(o.at[0] - q[0]) > o.half + room(q, h.name!).half))
      if (spot) named(spot, h.name)
    }
    p.squares.forEach((r, i) => { if (titles[i + 1]) named(centroid(r), titles[i + 1]!) })
    callGates(p).forEach(({ name, own, at }) => { if (own) named(add(at, low), name) })
    for (const o of labelsOf(p.brief)) named(add(o.at, low), o.name)
    // Names of streets that the user chose lie along them; those of the generator would cover the plan.
    if (fabric && (p.brief.names?.some(c => c.of === 'street') || [...(p.brief.ways ?? []), ...(p.brief.avenues ?? [])].some(o => o.name))) for (const s of nameStreets(p, fabric.lanes)) if (s.own) {
      const all = walkLine(s.pts, 4), k = all.length >> 1, a = all[Math.max(0, k - 3)]!, b = all[Math.min(all.length - 1, k + 3)]!, turn = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI, up = turn > 90 ? turn - 180 : turn < -90 ? turn + 180 : turn
      text(all[k]!, s.name, `class="street-name" transform="rotate(${f(-up)} ${f(all[k]![0])} ${f(-all[k]![1])})"`)
    }
    for (const o of p.brief.bridges ?? []) if (o.name) text(add(spotOn(p.site, o.at)?.at ?? o.at, [0, -thick * 5]), o.name)
    for (const o of p.greens) if (o.name) { const dry = p.ponds.length ? cut(o.shape, grow(p.ponds.map(q => q.ring), 12)) : o.shape; text(heartOf(areaOf(dry) > 400 ? dry : o.shape), o.name, 'class="green-name"') }
    // Below the houses; over them lies the number of the district.
    for (const d of p.districts) if (d.own === 'village' || (d.own && p.suburbs.some(o => o.name === d.name))) named([heartOf(d.shape)[0], Math.min(...d.shape.flat().map(q => q[1])) - thick * 4], d.name)
    for (const h of p.harbours) text(add(h.at, scale(h.out, thick * 19)), tr('Harbour'))
    out.push('</g>')
    const bar = [50, 100, 200, 500, 1000].find(v => v > h * 0.28) ?? 1000, x = -h * 0.95, y = h * 0.95
    out.push(`<g stroke="#33302b" stroke-width="${f(thick * 0.4)}"><path d="M${f(x)} ${f(y - thick)}v${f(thick)}h${bar}v${f(-thick)}" fill="none"/></g><text x="${f(x + bar / 2)}" y="${f(y - thick * 2.4)}" font-size="${size}" text-anchor="middle" fill="#33302b" font-family="Constantia, Georgia, serif">${tr('{0} m', bar)}</text>`)
    out.push(`<g transform="translate(${f(h * 0.9)} ${f(h * 0.93)})" fill="#33302b"><path d="M0 ${f(-thick * 5)}L${f(thick * 1.6)} ${f(thick * 2)}L0 ${f(thick * 0.6)}L${f(-thick * 1.6)} ${f(thick * 2)}Z"/><text y="${f(-thick * 7.5)}" font-size="${size}" text-anchor="middle" dominant-baseline="central" font-family="Constantia, Georgia, serif">${tr('N')}</text></g>`)
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f(-h)} ${f(-h)} ${f(2 * h)} ${f(2 * h)}">${out.join('')}</svg>`
}
