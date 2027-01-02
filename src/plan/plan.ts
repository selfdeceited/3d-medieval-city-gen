import { tr } from '../core/lang.ts'
import { add, dist, scale, signedArea, type Pt, type Ring } from '../core/geom.ts'
import { Rng } from '../core/random.ts'
import { chooseAnchors, type Anchors, type Issue, type Nucleus, type Quay } from './anchors.ts'
import { ownAvenues } from './avenues.ts'
import { pickAbbeys } from './abbeys.ts'
import { MOST, WORKS, type Brief, type HallWish, type Way } from './brief.ts'
import { crossCanals, quaysOf } from './canals.ts'
import { ASIDE } from './blocks.ts'
import { castleRing, STRAIGHT, type Castle } from './castle.ts'
import { furnish, gateTo, greenHome, homeOf, type Citadel } from './citadel.ts'
import { heartOf, makeDistricts, type District } from './districts.ts'
import { gatedHomes, layOpen, leaveOpen, openLand, type Green, type Pond } from './greens.ts'
import { ditch, fosse, layMoats, wantsMoats, type Draw, type Moat } from './moats.ts'
import { layMarsh, LEAST_MARSH, sink, widen, type Marsh } from './marsh.ts'
import { evenLand, layPlazas, through, type Hall, type Plazas } from './plazas.ts'
import { nameQuarters } from './names.ts'
import { straighten } from './passage.ts'
import { areaOf, band, common, cut, grow, join, lengthOf, pieces, type Shape } from './poly.ts'
import { findBridges, layRoads, widthOf, type Bridge, type Ferry, type Road } from './roads.ts'
import { clearOf, layBanks, layChain, layWorks, pickBanks, roomsOf, type Chain, type Dig, type Dock, type Fort, type Mill } from './port.ts'
import { layCamps, layInns, wantsOutskirts, type Camp, type Inn } from './outskirts.ts'
import { finishOldWall, layOldWall, type OldWall } from './oldWall.ts'
import { layMole, layWharves, type Mole, type Pier } from './shore.ts'
import { pickLeper, pickMilitary, pickTrade, Seats } from './seats.ts'
import { facing, layVillages, ownSuburbs, pickVillages, type Suburb, type Village } from './villages.ts'
import { overRavines } from './brooks.ts'
import { isMinor, makeSite, type Site } from './site.ts'
import { buildTown, type Gate, type Wall } from './town.ts'
import type { WaterGate } from './watergate.ts'
import { wardsOf } from './wards.ts'

export interface Harbour extends Quay { piers: (readonly [Pt, Pt])[] }

/** A town in metres, x east and y north. The middle of the map is 0, 0. */
export interface Plan {
  /** With the places of everything that `works` put there. */
  brief: Brief
  site: Site
  /** What was chosen before anything was built. */
  anchors: Anchors
  axis: number
  roads: Road[]
  bridges: Bridge[]
  ferries: Ferry[]
  /** Jetties along each drawn shore. */
  wharves: Pier[][]
  moles: Mole[]
  /** Walls of stone along each drawn shore, with the water to the right. */
  banks: Pt[][][]
  docks: Dock[]
  mills: Mill[]
  quarries: Dig[]
  forts: Fort[]
  chains: Chain[]
  /** Ditches before the walls and around the castle, and the bridges over them. */
  moats: Moat[]
  draws: Draw[]
  /** Built with all that a town of the brief `works` has; older drafts stay as they were. */
  equipped: boolean
  /** Before the gates and the walls. */
  inns: Inn[]
  camps: Camp[]
  /** Edges of the canals in the town, with the water to the right. */
  quays: Pt[][]
  /** Places the town grew from; the first one is the main market. */
  nuclei: Nucleus[]
  market: Ring
  squares: Ring[]
  /** Buildings of the brief, each on ground of its own. */
  halls: Hall[]
  /** Parks, meadows and graveyards, in the town and outside it. */
  greens: Green[]
  ponds: Pond[]
  marsh: Marsh
  castle: Ring | null
  /** Castles drawn by hand, with everything inside; the first one is `castle`. */
  castles: Citadel[]
  /** The only way into the castle; its road starts there. */
  castleGate: Castle['gate'] | null
  harbours: Harbour[]
  /** Outline of the town at every stage of growth; the last one is today. */
  stages: Shape[]
  walls: Wall[]
  towers: Pt[]
  gates: Gate[]
  /** The wall of the stage before, between the old quarters and the new ones. */
  old: OldWall | null
  /** Where the walls meet the rivers. */
  waters: WaterGate[]
  rings: Pt[][]
  districts: District[]
  /** Houses outside the walls, before streets divide them. */
  suburbs: Suburb[]
  villages: Village[]
  issues: Issue[]
  facts: { population: number; hectares: number; wall: number; gates: number; districts: number; /** Metres of road over marshes. */ causeway?: number; /** Of the old wall. */ old?: number; /** Of ditches. */ moat?: number; /** Landing stages of all harbours and drawn shores. */ jetties?: number }
}

export function buildPlan({ works: equipped = false, ...brief }: Brief, /** Halls after this many were chosen by the generator, and have their places already. */ mine?: number, /** How often the town was laid anew for them. */ turn = 0): Plan {
  const start = { ...brief }, site = evenLand(sink(settled(makeSite(brief), brief), brief), brief), anchors = chooseAnchors(site, brief), fort = anchors.castles[0]?.ring ?? (anchors.castle && castleRing(site, anchors.castle, brief.seed)), forts = [...(fort ? [fort] : []), ...anchors.castles.slice(1).map(c => c.ring)], avenues = brief.avenues ? ownAvenues(site, brief.avenues, forts, brief.bridges) : [], first = withAbbeys(site, brief, anchors, fort, forts, avenues, equipped && mine === undefined), doors = anchors.castles.slice(1).map(c => gateTo(site, c, anchors.market)), wild = layOpen(site, brief, anchors.issues, forts, first, avenues, anchors.castles), planned = callAt(layWorks(site, brief, anchors.issues, forts, first, wild, anchors, avenues, equipped), doors), { roads, ferries, cut: apart, issues, keep } = layRoads(site, anchors, fort, brief.core === 'grid' ? { turn: new Rng(brief.seed, 18).range(-0.2, 0.2), reach: site.R * (brief.epochs > 1 ? 0.5 : 0.85) } : null, brief.bridges, { avenues, halls: [...first.halls.map(h => h.ring), ...wild.ponds.map(o => o.ring), ...roomsOf({ ...planned, castles: anchors.castles })], calls: planned.calls, soft: wild.greens.flatMap(g => g.shape), people: brief, crossed: brief.ferries, homes: [...(brief.suburbs ?? []).map(o => ({ at: heartOf([facing(o.line)]), land: o.line })), ...(brief.villages ?? []), ...gatedHomes(site, wild.greens, anchors.market)] })
  anchors.issues.push(...issues)
  const lost: Issue[] = [], works = clearOf(planned, roads, lost)
  // Nobody asked for the shipyard that the generator chose.
  anchors.issues.push(...lost.filter(i => (!planned.picked || i.what !== 'dock') && (!planned.ground?.length || i.what !== 'mill') && (!planned.pits?.length || i.what !== 'quarry')))
  if (planned.picked && works.docks.length) brief.docks = [planned.picked]
  if (planned.pits?.length) {
    // The same goes for a quarry.
    if (!works.quarries.length && turn < 4) return buildPlan({ ...start, works: equipped, quarries: [], ...(brief.halls ? { halls: brief.halls } : {}) }, mine ?? start.halls?.length ?? 0, turn + 1)
    if (works.quarries.length) brief.quarries = planned.pits
  }
  if (planned.ground?.length) {
    // A road had to run through a mill of the generator: the town is laid anew without that one.
    if (works.mills.length < planned.ground.length && turn < 4) return buildPlan({ ...start, works: equipped, mills: works.mills.map(m => planned.ground![m.wish]!), ...(brief.halls ? { halls: brief.halls } : {}) }, mine ?? start.halls?.length ?? 0, turn + 1)
    brief.mills = planned.ground
  }
  widen(site, roads)
  const spans = overRavines(site, roads.map(r => ({ line: r.line, width: widthOf(r), put: line => { r.line = line } })))
  // A road stops before a place while it is laid around it; now it goes on to the gate or into the yard.
  planned.calls.forEach((p, i) => { const r = roads.find(o => dist(o.line.at(-1)!, p) < 1.5 || dist(o.line[0]!, p) < 1.5); if (r) { if (dist(r.line.at(-1)!, p) < 1.5) r.line = [...r.line, planned.goals[i]!]; else r.line = [planned.goals[i]!, ...r.line] } })
  brief.marshes?.forEach(r => { if (areaOf(common(join([signedArea(r) > 0 ? r : [...r].reverse()]), site.marsh)) < LEAST_MARSH) anchors.issues.push({ what: 'marsh', reason: tr('there is water, the city or a park in this place.'), hard: true }) })
  const plazas = through(first.halls, roads).length ? layPlazas(site, brief, anchors, forts, avenues, roads) : first, known = mine ?? start.halls?.length ?? 0
  // A road pushed a monastery of the generator aside: the town is laid anew around the place where it stands, as it will be from its draft.
  const again = (halls: readonly { wish: number; at: Pt }[]) => buildPlan({ ...start, works: equipped, halls: brief.halls!.flatMap((h, i) => { const own = halls.find(o => o.wish === i); return i < known ? [h] : own ? [{ ...h, at: own.at }] : [] }) }, known, turn + 1)
  // The third time they give up their places.
  if (plazas !== first && (brief.halls?.length ?? 0) > known) { const hit = through(first.halls, roads).map(h => h.wish); return again(turn < 2 ? plazas.halls : first.halls.filter(h => !hit.includes(h.wish))) }
  const rooms = roomsOf({ ...works, halls: plazas.halls, castles: anchors.castles }), own = anchors.castles.slice(0, 1).map(c => c.ring)
  const castles = anchors.castles.flatMap((c, i) => { const gate = i ? doors[i - 1] : keep?.gate; return gate ? [furnish(c, gate, brief.castles![c.wish]!, { halls: (brief.halls ?? []).flatMap((hall, i) => (homeOf(anchors.castles, hall.at) === c ? [{ wish: i, hall }] : [])), greens: (brief.greens ?? []).filter(g => greenHome(anchors.castles, g.line) === c) }, brief.seed, anchors.issues)] : [] })
  const town = buildTown(site, anchors, roads, brief, keep, plazas, rooms.length || own.length || site.rough.length ? join(openLand(wild), rooms, own, site.rough) : openLand(wild), [...works.docks, ...works.mills].map(d => d.ring), castles.slice(1))
  // Nobody asked for a building that the town did not reach.
  if ((brief.halls?.length ?? 0) > known && brief.halls!.some((_, i) => i >= known && !town.halls.some(h => h.wish === i))) return again(town.halls)
  // A town of an odd shape reaches further than its usual radius: what belongs out in the fields is no use inside.
  const within = (r: Ring) => areaOf(common(grow([r], 25), town.stages.at(-1) ?? [])) > 1
  const sick = town.halls.find(h => h.wish >= known && brief.halls![h.wish]!.form === 'leper' && within(h.ring))
  if (sick) return again(town.halls.filter(h => h !== sick))
  if (planned.pits?.length && works.quarries.some(q => within(q.ring))) return buildPlan({ ...start, works: equipped, quarries: [], ...(brief.halls ? { halls: brief.halls } : {}) }, known, turn + 1)
  if (brief.suburbs) town.suburbs = ownSuburbs(site, brief, town.stages.at(-1) ?? [], join(rooms, own, openLand(wild), site.rough, ...plazas.halls.map(h => grow([h.ring], 4))), anchors.issues)
  straighten(site, town, roads, rooms)
  crossCanals(site, town, roads, brief, works.mills)
  const wish = wantsMoats(brief, !!town.castle, equipped), shut = join([], ...town.halls.map(h => grow([h.ring], 3)), rooms, ...castles.slice(1).map(c => grow([c.ring], ASIDE + 2)), ...[...town.squares, ...wild.ponds.map(o => o.ring)].map(r => [r]), ...wild.greens.map(o => o.shape), site.marsh, site.rough)
  const { moats, draws } = layMoats(site, brief, wish, town, keep?.gate ?? null, roads, shut)
  if (moats.length) { if (wish !== brief.moats) brief.moats = wish; const taken = ditch(moats, 3); trimmed(town, taken, 900) } else if ((brief.moats === 'walls' || brief.moats === 'all') && town.walls.length || (brief.moats === 'castle' || brief.moats === 'all') && town.castle) anchors.issues.push({ what: 'moat', reason: tr('there is no level dry land for a moat by the wall or the castle.'), hard: true })
  const outside = wantsOutskirts(brief, equipped), dug = ditch(moats, 4), inns = layInns(site, brief, outside, town, roads, join(shut, dug)), kept = inns.map(o => grow([o.ring], 4)).flat()
  if (inns.length) trimmed(town, join(kept), 700)
  const camps = layCamps(site, brief, outside, town, roads, join(shut, dug, ...inns.map(o => grow([o.ring], 9)), ...town.suburbs.map(s => grow(s.shape, 7)), ...(brief.ways ?? []).map(w => band(w.line, w.width + 3, true))), moats.some(m => !m.castle) ? 24 : 8)
  if ((inns.length || camps.length) && outside !== brief.outskirts) brief.outskirts = outside!
  const homes = join(shut, own, dug, kept, ...town.suburbs.map(s => grow(s.shape, 12)), ...camps.flatMap(c => c.huts.map(h => grow([h.ring], 9)))), edge = town.stages.at(-1) ?? []
  if (equipped && !brief.villages && !brief.outline) { const chosen = pickVillages(site, brief, roads, edge, homes), sound = chosen.filter(v => layVillages(site, [v], roads, edge, homes, []).length); if (sound.length) brief.villages = sound }
  const villages = brief.villages ? layVillages(site, brief.villages, roads, edge, homes, anchors.issues) : []
  const { greens, ponds } = leaveOpen(wild, brief, town, roads, anchors.issues), open = openLand({ greens, ponds }), around = fosse(moats, town.castle), unbuilt = rooms.length || own.length || around.length || kept.length || site.rough.length ? join(open, rooms, own, around, kept, site.rough) : open
  town.old = layOldWall(site, brief, town, roads, join(unbuilt, shut, dug))
  const old = town.old, districts = makeDistricts(site, town, roads, anchors, brief, unbuilt, villages)
  if (old) finishOldWall(old, town, roads, town.stages.at(-2)!)
  const now = town.stages.at(-1) ?? [], land = cut(now, unbuilt.length ? join(site.banks, unbuilt) : site.banks)
  const harbours: Harbour[] = []
  for (const h of anchors.harbours) {
    const quays = piers(site, h, anchors.market)
    if (quays.length) harbours.push({ ...h, piers: quays })
    else anchors.issues.push({ what: 'harbour', reason: tr('the shore is too winding for jetties.'), hard: brief.pins.some(p => p.what === 'harbour' && p.strength === 'must' && (!p.at || dist(p.at, h.at) < 130)) })
  }
  const overseas = anchors.roots.slice(1)
  if (apart) anchors.issues.push({ what: overseas.at(-1)!.kind, reason: tr('a crossing cannot be laid there.'), hard: true })
  const { stages, castle, market, squares, halls, axis, walls, towers, gates, waters, rings } = town
  for (const [d, ward] of wardsOf({ site, brief, districts, market, castle, gates, harbours, nuclei: anchors.nuclei, stages })) d.ward = ward
  const bridges = findBridges(site, roads, brief.bridges, anchors.links.spots, brief.ways, spans), marsh = layMarsh(site, brief, roads, bridges, site.marsh.length ? join(now, ...districts.map(d => d.shape)) : [])
  const moles = (brief.moles ?? []).flatMap(o => { const m = layMole(site, o); if (!m) anchors.issues.push({ what: 'mole', reason: tr('this line runs over land or is shorter than 15 m.'), hard: true }); return m ? [m] : [] })
  const wharves = layWharves(site, brief, { piers: harbours.flatMap(h => h.piers), ferries, bridges, moles })
  if (wharves.some(w => !w.length)) anchors.issues.push({ what: 'wharf', reason: tr('there is no shore near the line where they would fit.'), hard: true })
  const drawn = equipped && !brief.embankments && brief.population >= WORKS.embankment ? pickBanks(site, harbours, now) : [], lines = (brief.embankments ?? (drawn.length > 0 || undefined) ?? brief.chains) && [...walls.map(w => ({ line: w.line, room: 7 })), ...(old?.lines ?? []).map(line => ({ line, room: 7 })), ...works.forts.map(f => ({ line: [f.at, f.at], room: f.radius + 3 })), ...moles.map(m => ({ line: m.line, room: m.width / 2 + 2 }))]
  // Of the lines it chose only those stay where a wall can stand.
  const fit = lines ? drawn.filter(l => layBanks(site, { ...brief, embankments: [l] }, lines, works.docks)[0]!.length) : []
  if (fit.length) brief.embankments = fit
  const banks = lines ? layBanks(site, brief, lines, works.docks) : []
  if (banks.some(b => !b.length)) anchors.issues.push({ what: 'embankment', reason: tr('there is no gentle shore longer than 20 m near the line.'), hard: true })
  const chains = (brief.chains ?? []).flatMap(l => { const c = layChain(site, l, moles, works.forts); if (!c) anchors.issues.push({ what: 'chain', reason: tr('there is no open water of 20 to 420 m between these points.'), hard: true }); return c ? [c] : [] })
  const plan: Plan = {
    banks, chains, docks: works.docks, mills: works.mills, quarries: works.quarries, forts: works.forts, moats, draws, inns, camps, equipped,
    brief, site, anchors, axis, roads, bridges, ferries, wharves, moles, quays: quaysOf(site, now, works.mills), nuclei: anchors.nuclei, market, squares, halls, greens, ponds, marsh, castle, castles, castleGate: keep?.gate ?? null, harbours, stages, walls, towers, gates, old, waters, rings, districts, suburbs: town.suburbs, villages, issues: anchors.issues,
    facts: { population: brief.population, hectares: (areaOf(land) + town.suburbs.reduce((s, o) => s + areaOf(o.shape), 0)) / 1e4, wall: walls.reduce((s, w) => s + lengthOf(w.line), 0), gates: gates.length, districts: districts.length, ...(old ? { old: old.lines.reduce((s, l) => s + lengthOf(l), 0) } : {}), ...(marsh.dykes.length ? { causeway: marsh.dykes.reduce((s, d) => s + lengthOf(d.line), 0) } : {}), ...(moats.length ? { moat: moats.reduce((s, m) => s + lengthOf(m.line), 0) } : {}), ...(wharves.length ? { jetties: wharves.flat().length + harbours.reduce((s, h) => s + h.piers.length, 0) } : {}) },
  }
  nameQuarters(plan)
  return plan
}

/** What a river brought along by itself goes into the brief, where it can be changed. */
function settled(site: Site, brief: Brief): Site {
  const { ridges, ravines, oxbows, backwaters } = site.brooks
  if (ridges.length) brief.ridges ??= [...ridges]
  if (ravines.length) brief.ravines ??= ravines
  if (backwaters.length) brief.backwaters ??= backwaters
  if (oxbows.length) brief.oxbows ??= oxbows
  return site
}

/** Suburbs without the land that something else took. */
function trimmed(town: { suburbs: Suburb[] }, taken: Shape, least: number): void { town.suburbs = town.suburbs.map(s => ({ ...s, shape: pieces(cut(s.shape, taken)).filter(p => areaOf(p) > least).flat() })).filter(s => s.shape.length) }

/** The roads also come to these gates. */
const callAt = <T extends { calls: Pt[]; goals: Pt[] }>(works: T, doors: readonly Castle['gate'][]): T => { for (const { at, out } of doors) { works.calls.push(add(at, scale(out, STRAIGHT))); works.goals.push(add(at, scale(out, -5))) } return works }

/** Everything that a town builds by itself, the largest first. */
function pickSeats(site: Site, brief: Brief, anchors: Anchors, fort: Ring | null): HallWish[] {
  const abbeys = pickAbbeys(site, brief, anchors, fort), seats = new Seats(site, brief, anchors, fort, abbeys)
  if (!brief.outline) { pickMilitary(seats, site, brief, anchors); pickTrade(seats, site, brief, anchors); pickLeper(seats, site, brief, anchors) }
  return [...abbeys, ...seats.found]
}

/** Squares and buildings of the brief, with those of the generator that found a place. */
function withAbbeys(site: Site, brief: Brief, anchors: Anchors, fort: Ring | null, forts: readonly Ring[], avenues: readonly Way[], equipped: boolean): Plazas {
  const more = equipped ? pickSeats(site, brief, anchors, fort) : [], known = brief.halls ?? []
  if (!more.length) return layPlazas(site, brief, anchors, forts, avenues)
  const issues = [...anchors.issues]
  brief.halls = [...known, ...more].slice(0, MOST.halls)
  const all = layPlazas(site, brief, anchors, forts, avenues), stand = brief.halls.filter((_, i) => i < known.length || all.halls.some(h => h.wish === i))
  if (stand.length === brief.halls.length) return all
  anchors.issues = issues
  if (stand.length) brief.halls = stand; else delete brief.halls
  return layPlazas(site, brief, anchors, forts, avenues)
}

/** Landing stages across the water, more of them in a bigger town. */
function piers(site: Site, { at, out }: Quay, market: Pt): (readonly [Pt, Pt])[] {
  const side: Pt = [-out[1], out[0]], n = Math.max(1, Math.min(5, Math.round(site.R / 130))), atRiver = site.grid.read(site.sea, at) > 30, long = atRiver ? Math.min(16, Math.max(...site.rivers.filter(r => !r.canal && !isMinor(r)).map(r => r.width)) * 0.3) : Math.min(70, 26 + site.R * 0.07), found: (readonly [Pt, Pt])[] = []
  const wet = (p: Pt) => site.grid.read(site.height, p) < 0
  for (let i = 0; i < n; i++) {
    const s = (i - (n - 1) / 2) * 34, base: Pt = [at[0] + side[0] * s, at[1] + side[1] * s]
    // The shore is not straight: look for its edge in front of the quay.
    let t = -40
    while (t < 60 && !wet([base[0] + out[0] * t, base[1] + out[1] * t])) t += 2
    const a: Pt = [base[0] + out[0] * (t - 5), base[1] + out[1] * (t - 5)], b: Pt = [base[0] + out[0] * (t + long), base[1] + out[1] * (t + long)]
    if (t < 60 && t > -40 && wet(b) && Math.hypot(a[0] - market[0], a[1] - market[1]) > 30) found.push([a, b])
  }
  return found
}
