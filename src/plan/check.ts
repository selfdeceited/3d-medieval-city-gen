import { isPrecinct } from '../core/halls.ts'
import { castleFaults } from './citadel.ts'
import { fosse, moatFaults } from './moats.ts'
import { dist, type Pt } from '../core/geom.ts'
import { landFor } from './brief.ts'
import { portFaults, roomsOf } from './port.ts'
import { shoreFaults } from './shore.ts'
import type { Plan } from './plan.ts'
import { areaOf, band, common, crossings, cut, edgeDistance, grow, inShape, join, lengthOf, pieces, stretches, walkLine } from './poly.ts'
import { isMain, WIDTH, widthOf, type Road } from './roads.ts'
import { touch } from './avenues.ts'
import { wallsCross } from './town.ts'
import { FOOT, oldWallFaults } from './oldWall.ts'
import { openLand } from './greens.ts'
import { through } from './plazas.ts'
import { nearestOn } from './spans.ts'
import { lonely } from './canals.ts'
import { villageFaults } from './villages.ts'
import { hasQuay, shoreGap } from './site.ts'

/** Everything that is wrong with a plan, in plain words. An empty list means a sound skeleton. */
export function faults(p: Plan): string[] {
  const out: string[] = [], { site, brief, roads } = p, { grid: g } = site, now = p.stages.at(-1) ?? []
  if (!now.length) return ['No town']
  const norm = landFor(brief), off = p.facts.hectares / norm
  if (!brief.outline && !brief.suburbs && (off < 0.75 || off > 1.25)) out.push(`Area ${p.facts.hectares.toFixed(0)} ha instead of ${norm.toFixed(0)}`)
  const trade = roads.filter(r => r.kind === 'trade')
  // Over a marsh a main street out to the edge of the map is a way in as well.
  const ways = trade.length + (site.bog ? roads.filter(r => r.kind === 'avenue' && [r.line[0]!, r.line.at(-1)!].some(q => Math.max(Math.abs(q[0]), Math.abs(q[1])) > site.grid.half - 60)).length : 0)
  if (!ways) out.push('No road in')
  if (brief.entries && ways < brief.entries && !p.issues.some(i => i.what === 'entry')) out.push(`Roads in: ${ways} instead of ${brief.entries}`)
  // Every road leads to the market, or to a part over the sea, or from a ferry out into the country, through the roads it joins.
  const beyond = (r: Road) => r.kind === 'harbour' && Math.max(...r.line.at(-1)!.map(Math.abs)) > g.half - 60 && p.ferries.some(f => f.line.some(q => dist(q, r.line[0]!) < 25))
  const market = p.market, open = roads.filter(isMain), roots = p.anchors.roots.slice(1), reached = new Set(open.filter(r => inShape(r.line.at(-1)!, [market]) || edgeDistance(r.line.at(-1)!, [market]) < 1 || roots.some(n => dist(n.at, r.line.at(-1)!) < 5) || beyond(r) || (r.kind === 'avenue' && (crossings(r.line, market, true).length > 0 || edgeDistance(nearestOn(p.anchors.market, r.line), [market]) < 12))))
  for (let more = true; more;) { more = false; for (const r of open) if (!reached.has(r) && [...reached].some(o => edgeOf(r.line.at(-1)!, o.line) < 1 || (r.kind === 'avenue' && touch(r.line, o.line)))) { reached.add(r); more = true } }
  if (reached.size < open.length) out.push(`Roads without a link to the market: ${open.length - reached.size}`)
  if (p.issues.every(i => i.what !== 'ferry') && p.ferries.length < roots.length) out.push('A part of the town across the water without a crossing')
  for (const n of p.nuclei) if (!inShape(n.at, now)) out.push(`Growth point outside the town: ${n.kind}`)
  // A tongue of a marsh may part a quarter from the rest; its causeway holds them together.
  if (!brief.outline && !p.marsh.land.length) for (const s of pieces(now)) if (!p.nuclei.some(n => inShape(n.at, [s[0]!]))) out.push('A part of the town without a growth point')
  for (const f of p.ferries) if (walkLine(f.line, 10).slice(2, -2).some(q => shoreGap(site, q) > 4)) out.push('A crossing over land')
  for (const r of open) for (const q of walkLine(r.line, 5)) {
    if (g.read(site.sea, q) < 0 && !p.bridges.some(b => edgeOf(q, b.line) < b.width + 6)) { out.push(`Road in the sea at ${q.map(Math.round).join()}`); break }
    if (g.read(site.bank, q) < -1 && !p.bridges.some(b => edgeOf(q, b.line) < b.width + 6)) { out.push(`Road in the river without a bridge at ${q.map(Math.round).join()}`); break }
  }
  const inWater = (e: Pt) => (site.canals.length ? site.rivers.some(o => edgeOf(e, o.line) < o.width / 2) : g.read(site.bank, e) < 0)
  if (p.bridges.some(b => b.line.some(inWater))) out.push('A bridge ends in the water')
  for (const o of site.rivers.some(r => r.given) ? [] : lonely(site, now, p.bridges)) out.push(`Island without a bridge at ${o[0]![0]!.map(Math.round).join()}`)
  if (brief.walls !== 'none') {
    // Outside the walls a road may touch the town only at a gate or at an open quay.
    for (const w of p.walls) for (const r of open) for (const h of crossings(r.line, w.line)) if (!p.gates.some(o => dist(o.at, h.at) < 46)) out.push(`Road goes through the wall at ${h.at.map(Math.round).join()}`)
    const ends = p.walls.flatMap(w => [w.line[0]!, w.line.at(-1)!]), near = (q: Pt) => g.read(site.sea, q) < 45 || g.read(site.bank, q) < 45 || (!!p.castle && edgeDistance(q, [p.castle]) < 6) || p.castles.some(c => edgeDistance(q, [c.ring]) < 6) || [...p.docks, ...p.mills, ...p.quarries].some(d => edgeDistance(q, [d.ring]) < 14)
    for (const q of ends) if (!near(q) && ends.filter(o => dist(o, q) < 3).length < 2) out.push(`Wall breaks off at ${q.map(Math.round).join()}`)
    for (const [i, a] of p.walls.entries()) for (const b of p.walls.slice(i + 1)) for (const at of wallsCross(a.line, b.line)) out.push(`Walls cross at ${at.map(Math.round).join()}`)
    // An island may need no wall at all.
    if (!p.gates.length && !site.isles.length) out.push('No gates')
    for (const [i, a] of p.gates.entries()) for (const b of p.gates.slice(i + 1)) if (dist(a.at, b.at) < 45) out.push('Gates too close')
  }
  if (brief.epochs > 1) {
    if (p.stages.length < brief.epochs) out.push('A growth era is lost')
    // In a hamlet, or around several small parts, the first wall was a fence around a few yards.
    const old = Math.max(0, ...p.stages.slice(0, -1).flat().map(r => (site.isles.length ? stretches(r, q => shoreGap(site, q) > 25, true).reduce((s, l) => s + lengthOf(l), 0) : lengthOf(r, true))))
    if (!brief.outline && brief.walls !== 'none' && brief.population >= 1000 && old > 6 * Math.min(110, 0.28 * site.R) && !p.rings.length && !p.old) out.push('The former wall cannot be seen')
  }
  const inTown = p.districts.filter(d => d.kind !== 'suburb'), sum = inTown.reduce((s, d) => s + d.area, 0), river = site.banks
  const cover = join(...inTown.map(d => d.shape), [market], ...p.squares.map(s => [s]), p.castle ? [p.castle] : [], river, ...roads.map(r => band(r.line, widthOf(r) + 1, true)), ...p.rings.map(r => band(r, WIDTH.ring + 1, true)), ...(p.old?.lines ?? []).map(l => band(l, 2 * FOOT + 1, true)), openLand(p), site.rough, roomsOf(p), fosse(p.moats, p.castle))
  const bare = areaOf(cut(now, cover)) / areaOf(now)
  if (bare > 0.004) out.push(`Without a district: ${(bare * 100).toFixed(1)}% of the town`)
  if (areaOf(join(...p.districts.map(d => d.shape))) < 0.999 * p.districts.reduce((s, d) => s + d.area, 0)) out.push('Districts overlap')
  if (sum <= 0) out.push('No districts')
  if (new Set(p.districts.map(d => d.id)).size < p.districts.length) out.push('District ids repeat')
  for (const o of site.isles) if (o.land < 0) out.push('Island under water')
  if (site.land.sea === 'isle' && !brief.isles && site.shores[g.near(p.anchors.market)] !== site.isles[0]?.land) out.push('The market is not on the island')
  if (p.castle) {
    if (areaOf(common([p.castle], site.water)) > 1) out.push('Castle in the water')
    if (areaOf(common([p.castle], [market])) > 1) out.push('Castle on the market')
    const gate = p.castleGate!, way = roads.find(r => r.kind === 'castle' && edgeOf(gate.at, r.line) < 0.1)
    if (!way) out.push('No road to the castle')
    else if (crossings(way.line, p.castle, true).length !== 1) out.push('A road cuts the castle wall')
    for (const r of roads) if (r !== way && walkLine(r.line, 4).some(q => inShape(q, [p.castle!]) && edgeDistance(q, [p.castle!]) > 1)) { out.push(`Street inside the castle: ${r.kind}`); break }
    if (p.walls.some(w => edgeOf([gate.at[0] + gate.out[0] * 8, gate.at[1] + gate.out[1] * 8], w.line) < 9)) out.push('Town wall at the castle gate')
  }
  out.push(...castleFaults(p), ...villageFaults(site, p.suburbs, p.villages, now))
  if (areaOf(common([market], site.water)) > 1) out.push('Market in the water')
  if (brief.harbour && hasQuay(site) && !p.harbours.length && !p.issues.some(i => i.what === 'harbour')) out.push('No harbour')
  if (p.harbours.some(h => !h.piers.length)) out.push('Harbour without jetties')
  out.push(...shoreFaults(site, p.wharves, p.moles), ...portFaults(site, p, roads.map(r => r.line), []))
  if (p.old) out.push(...oldWallFaults(site, p.old, roads, p.walls, p.halls))
  out.push(...moatFaults(site, p, roads, p.castle, p.walls))
  // A street that ends at the wall of a yard may touch it with a corner.
  for (const h of through(p.halls.map(h => ({ ...h, ring: grow([h.ring], -2.6)[0] ?? h.ring })), roads)) out.push(`Road through a building at ${h.at.map(Math.round).join()}`)
  for (const o of p.ponds) if (roads.some(r => walkLine(r.line, 4).some(q => inShape(q, [o.ring])))) out.push(`Road through a pond at ${o.ring[0]!.map(Math.round).join()}`)
  for (const o of p.marsh.pools) if (roads.some(r => walkLine(r.line, 4).some(q => inShape(q, [o])))) out.push(`Road through a small lake at ${o[0]!.map(Math.round).join()}`)
  if (p.marsh.land.length && areaOf(common(p.marsh.land, join(now, ...p.districts.map(d => d.shape)))) > 5) out.push('Town in a marsh')
  for (const h of p.halls) { if (areaOf(common([h.ring], site.water)) > 1) out.push('Building in the water'); if (!isPrecinct(h) && areaOf(cut([h.ring], join([market], ...p.squares.map(s => [s])))) > 0.03 * areaOf([h.ring]) + 1) out.push(`Building without a yard at ${h.at.map(Math.round).join()}`) }
  for (const s of p.squares) { if (areaOf(common([s], site.water)) > 1) out.push('Square in the water'); if (areaOf(cut([s], now)) > 1) out.push('Square outside the town') }
  if (lengthOf(p.market, true) < 60) out.push('The market is too small')
  return out
}
const edgeOf = (p: Pt, l: readonly Pt[]): number => { let m = Infinity; for (let i = 1; i < l.length; i++) { const a = l[i - 1]!, b = l[i]!, dx = b[0] - a[0], dy = b[1] - a[1], q = dx * dx + dy * dy, t = q ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / q)) : 0; m = Math.min(m, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)) } return m }
