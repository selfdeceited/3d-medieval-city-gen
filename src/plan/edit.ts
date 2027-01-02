import { tr } from '../core/lang.ts'
import { townArms } from './arms.ts'
import type { Arms } from '../core/arms.ts'
import { GREENS, type GreenKind } from '../core/city.ts'
import { centroid, dist, pointInRing, signedArea, type Pt } from '../core/geom.ts'
import { leastOf, sizeOf, type HallForm } from '../core/halls.ts'
import type { Ward } from '../core/wards.ts'
import { describeIssue, marketArea } from './anchors.ts'
import { ownAvenues } from './avenues.ts'
import { BriefError, landFor, MOST, NUCLEI, readBrief, usual, VILLAGE, type Brief, type Called, type Canal, type CastleWish, type Crossing, type HallWish, type Moats, type Outskirts, type Hill, type HillTop, type Inner, type Isle, type Pin, type Pinned, type Stream, type SuburbWish, type Turreted, type Walls, type Way } from './brief.ts'
import { districtAt, heartOf } from './districts.ts'
import { besideRivers, changedLand, HILL_SET, hillLook, isLand, LAND_KINDS, landPlaces, shaped } from './landEdit.ts'
import { callGates, gateCalls, gatesOf, squareCalls } from './names.ts'
import { buildPlan, type Plan } from './plan.ts'
import { areaOf, common, crossings, pieces, simplify, soften, walkLine } from './poly.ts'
import { isMain, shutIn } from './roads.ts'
import { borderOf } from './outline.ts'
import { rectOf } from './plazas.ts'
import { castleRadius, makeSite, shoreGap, type Holm } from './site.ts'
import { endsOf, nearestOn, spotOn } from './spans.ts'
import { facing, villageAt } from './villages.ts'
import { wayFault } from './ways.ts'

/** The walls of all castles. */
const fortsOf = (p: Plan) => [...(p.castle ? [p.castle] : []), ...p.castles.slice(1).map(c => c.ring)]
/** Everything that can be added to a draft. */
export const KINDS = [...NUCLEI.map(([k]) => k), 'quay', 'keep', 'entry', 'hill', 'river', 'canal', 'isle', 'bridge', 'street', 'avenue', 'outline', 'square', 'hall', 'green', 'pond', 'marsh', 'wharf', 'mole', 'ferry', 'embankment', 'dock', 'mill', 'quarry', 'fort', 'chain', 'citadel', 'bailey', 'suburb', 'village', 'label', ...LAND_KINDS] as const
/** Gates come by themselves; they can only be named. */
export type PlaceKind = (typeof KINDS)[number] | 'gate'

/** Something on a draft that can be moved, changed or removed. */
export interface Place {
  /** Names the place in edits: `market`, `castle`, `harbour:0`, `entry:2`, `nucleus:3`, `hill:0`, `river:0`, `isle:0`, `bridge:0`, `street:0`, `avenue:0`, `outline:0`, `square:0`, `hall:0`, `green:0`, `pond:0`, `marsh:0`, `wharf:0`, `mole:0`, `ferry:0`, `embankment:0`, `dock:0`, `mill:0`, `fort:0`, `chain:0`, `citadel:0`. A castle with an outline of its own is a `citadel`; without one it is `castle`. `bailey:0` is a wall inside a castle; they are counted through all castles. `suburb:0` is a suburb with an outline of its own, `village:0` a village. `ridge:0`, `ravine:0`, `oxbow:0` and `backwater:0` are shapes of the land. `gate:0` is a gate of the town wall, `label:0` a name on the land. A street that the town laid itself is no place; it is named by `way:120,-45`, a point on it. */
  key: string
  kind: PlaceKind
  name: string
  /** What the user called it, empty while the name comes from the town. Only on a place that has such a name. */
  called?: string
  at: Pt
  removable: boolean
  stage?: number
  share?: number
  open?: boolean
  radius?: number
  height?: number
  width?: number
  /** Points a river or a street goes through; each of them moves by itself as `river:0:4`, and `river:0:4.5` puts a new one after it. */
  line?: Pt[]
  /** The line is a ring: a new point may come between the last and the first. */
  closed?: true
  /** Of a building: metres from front to back and from side to side, where its front looks in degrees from east to north, its model. */
  size?: readonly [number, number]
  turn?: number
  model?: string
  /** Ready look of a building without a model, when somebody chose it. */
  form?: HallForm
  /** Park, meadow or graveyard. */
  green?: GreenKind
  /** Of a castle with an outline: how many yards it has. */
  yards?: number
  bastions?: boolean
  /** Whether nothing is built inside by itself. */
  bare?: boolean
  /** Of a village: about how many it has. */
  houses?: number
  /** Of a hill or a ridge. */
  top?: HillTop
  steep?: number
  rough?: number
  /** Of a hill: how many times longer than wide. */
  long?: number
  /** Of a ravine. */
  depth?: number; wind?: number
  brook?: boolean
  /** Of a river: height of its steep banks. */
  banks?: number
}
/** What a building on the plan is like. */
export interface HallSet { size?: readonly [number, number]; /** Null: it finds its front itself. */ turn?: number | null; model?: string | null; /** Null: the name and the size decide. */ form?: HallForm | null; name?: string }

export interface Change extends HallSet { /** Of a village: how many. */ houses?: number; green?: GreenKind; name?: string; stage?: number; share?: number; open?: boolean; radius?: number; height?: number; width?: number; /** Of a castle with an outline; null lets its size decide. */ yards?: number | null; bastions?: boolean; /** Null: also at even distances. */ towers?: 'corners' | null; bare?: boolean; /** Of a district, `district:1-3`; null gives back the one of the town. */ density?: number | null; /** Who lives in a district; null lets its place decide. */ ward?: Ward | null; /** Of a hill or a ridge. */ top?: HillTop; steep?: number; rough?: number; long?: number; /** Of a ravine. */ depth?: number; wind?: number; brook?: boolean; /** Of a river, 0 for flat ones. */ banks?: number }
export type Edit =
  | { do: 'move'; key: string; at: Pt }
  | { do: 'add'; kind: PlaceKind; at?: Pt; /** For a river, a street or a border. A border without it is the one the town has now. */ line?: Pt[]; /** For a building. */ hall?: HallSet; /** For a green; without it a park. */ green?: { kind?: GreenKind; name?: string }; /** For a name on the land. */ name?: string }
  | { do: 'remove'; key: string }
  | { do: 'set'; key: string; to: Change }
  /** The town itself, on the same land. */
  | { do: 'town'; to: { /** Less land for the same people; its parts then come nearer to the market. */ compact?: boolean; population?: number; epochs?: number; walls?: Walls; moats?: Moats; outskirts?: Outskirts; towers?: Turreted; inner?: Inner; churches?: boolean; arms?: Partial<Arms>; core?: Brief['core']; density?: number; houses?: number; lanes?: number; courts?: number; /** Metres between bridges over canals. */ spans?: number } }

/** Size of a green that is put on a point, metres. */
const ROOM: Record<GreenKind, readonly [number, number]> = { park: [80, 110], meadow: [80, 110], cemetery: [80, 110], wood: [170, 230], orchard: [80, 110], tourney: [130, 170], camp: [110, 130], barrows: [44, 96] }
/** An edit that makes no sense or leaves something without a place. */
export class EditError extends Error {}

const must = (what: Pinned, at: Pt): Pin => ({ what, at, strength: 'must' })

/** Writes down everything the generator chose. The new brief gives exactly the same plan, and one place can then change without the others. */
export function settle({ brief, site, anchors, axis, harbours, halls: all, castles: drawn }: Plan): Brief {
  const { site: preset, facing, population, epochs, walls, seed, sea, river, relief, springs, widths, hills, ridges, ravines, oxbows, backwaters, rivers, canals, seas, isles, core, compact, density, houses, lanes, courts, areas, names, labels, spans, bridges, ways, avenues, outline, squares, greens, ponds, marshes, wharves, moles, ferries, embankments, docks, mills, quarries, forts, castles, suburbs, villages, chains, moats, outskirts, towers, inner, churches } = brief, { market, castle, nuclei, entries } = anchors
  // A building that had to go aside stays where it stands, and as it stands.
  const halls = brief.halls?.map((h, i) => { const now = all.find(o => o.wish === i) ?? drawn.flatMap(c => c.seats).find(o => o.wish === i); return now && dist(now.at, h.at) > 0.01 ? { ...h, at: now.at, turn: now.turn } : h })
  return readBrief({
    site: preset, facing, population, epochs, walls, seed, sea, river, relief, springs, widths, hills, ridges, ravines, oxbows, backwaters, rivers, canals, seas, core, compact, density, houses, lanes, courts, areas, names, labels, spans, bridges, ways, avenues, outline, squares, halls, greens, ponds, marshes, wharves, moles, ferries, embankments, docks, mills, quarries, forts, castles, suburbs, villages, chains, moats, outskirts, towers, inner, churches, arms: townArms({ brief, site, anchors }), castle: !!castle, harbour: anchors.harbours.length > 0, hand: site.hand, ground: site.ground, axis, roomy: site.roomy || undefined, entries: Math.max(1, Math.min(6, entries.length)),
    nuclei: nuclei.map((n, i) => ({ kind: n.kind, id: n.id, stage: n.stage, share: n.share, ...(i ? { at: n.at } : {}), ...(n.open ? { open: true } : {}), ...(n.name === usual(n.kind) ? {} : { name: n.name }) })),
    ...(isles || site.isles.length ? { isles: site.isles.map(islandOf) } : {}),
    // A harbour without landing stages still draws the town to the shore, but nobody asked for it.
    pins: [must('market', market), ...(castle && !castles ? [must('castle', castle.at)] : []), ...anchors.harbours.map((h): Pin => ({ ...must('harbour', h.at), strength: harbours.some(o => o.at === h.at) ? 'must' : 'should' })), ...entries.map(p => must('entry', p))],
  })
}

const islandOf = ({ at, radius, turn, castle }: Holm): Isle => ({ at, radius, turn, ...(castle ? { castle } : {}) })

/** Rivers and then canals: they share their numbers, as in `river:2`. */
type Course = Stream & { canal?: true; given?: true }
const handles = (p: Plan): Course[] => [...riversOf(p), ...(p.brief.canals ?? []).map((o): Course => ({ ...o, canal: true }))]
/** A river as few points that keep its course. */
const riversOf = (p: Plan): Stream[] => p.brief.rivers ?? p.site.courses.filter(o => !o.canal).map(({ line, width, banks }) => {
  const far = p.site.grid.half * 1.15, inside = line.map(q => Math.max(Math.abs(q[0]), Math.abs(q[1])) < far), a = inside.indexOf(true), b = inside.lastIndexOf(true), l = line.slice(Math.max(0, a - 1), b + 2)
  let by = 6 + width * 0.12, s = simplify(l, by)
  while (s.length > 40) s = simplify(l, by *= 1.4)
  return { line: s, width, ...(banks ? { banks } : {}) }
})

/** Bridges as they stand. Written down with the first change of one of them: until then roads choose where to cross. */
const crossingsOf = (p: Plan): Crossing[] => {
  const out: Crossing[] = [...(p.brief.bridges ?? [])], shut = p.site.rivers.filter(shutIn)
  // Two streets may cross a brook side by side; one bridge serves both.
  for (const { line: [a, b], deep } of p.bridges) {
    // Those over a ravine come with the roads; only a river in it counts.
    if (deep && !shut.some(o => crossings([a, b], o.line).length)) continue
    const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s = spotOn(p.site, m), at = s?.at ?? m; if (p.brief.bridges && shut.some(o => crossings([a, b], o.line).length)) continue; if (!s && p.site.canals.length) continue; if (!out.some(o => dist(spotOn(p.site, o.at)?.at ?? o.at, at) < (p.site.canals.length ? 25 : 45))) out.push({ at }) }
  return out
}
/** Closer than this two bridges are one. */
const APART = 60
/** Over canals they stand closer. */
const CLOSE = 30

/** Places of a plan in the order of the settled brief. */
export function placesOf(p: Plan): Place[] {
  const { nuclei, castle, harbours, entries, market } = p.anchors, busy = [market, ...harbours.map(h => h.at), ...crossingsOf(p).map(o => o.at)], clear = 0.22 * p.site.R, titles = squareCalls(p.brief, p.brief.squares ?? [])
  /** The river is held where nothing else is, as near to the town as possible. */
  const markOf = (line: readonly Pt[]): Pt => { const all = walkLine(line, 20).sort((a, b) => dist(a, market) - dist(b, market)); return all.find(q => busy.every(o => dist(o, q) > clear)) ?? all[0]! }
  /** An island is held in its middle, or beside whatever stands there. */
  const holdOf = (o: Holm): Pt => { const all = [o.at, ...[0.35, 0.55].flatMap(k => Array.from({ length: 8 }, (_, i): Pt => { const a = o.turn + (i * Math.PI) / 4, l = o.radius * k; return [o.at[0] + Math.cos(a) * l, o.at[1] + Math.sin(a) * l] }))], gap = (q: Pt) => Math.min(...busy.map(b => dist(b, q)), ...nuclei.map(n => dist(n.at, q)), ...(castle ? [dist(castle.at, q)] : [])); return all.find(q => gap(q) > 0.16 * p.site.R) ?? all.sort((a, b) => gap(b) - gap(a))[0]! }
  return [
    { key: 'market', kind: 'market', name: nuclei[0]!.name === usual('market') ? tr('Market') : nuclei[0]!.name, at: market, removable: false },
    ...nuclei.slice(1).map((n): Place => ({ key: `nucleus:${n.id}`, kind: n.kind, name: n.name, at: n.at, removable: true, stage: n.stage, share: n.share, open: n.open })),
    ...(castle && !p.brief.castles ? [{ key: 'castle', kind: 'keep', name: tr('Castle'), at: castle.at, removable: true } as Place] : []),
    ...(p.brief.castles ?? []).map((o, i, all): Place => ({ key: `citadel:${i}`, kind: 'citadel', name: o.name ?? (all.length > 1 ? tr('Castle {0}', i + 1) : tr('Castle')), at: besideTop(o.line), removable: true, line: [...o.line], closed: true, yards: p.castles.find(c => c.wish === i)?.yards.length ?? 1, bastions: !!o.bastions, bare: !!o.bare })),
    ...baileysOf(p.brief).map(({ line }, i): Place => ({ key: `bailey:${i}`, kind: 'bailey', name: tr('Castle wall {0}', i + 1), at: middleOf(line), removable: true, line: [...line] })),
    ...harbours.map((h, i): Place => ({ key: `harbour:${i}`, kind: 'quay', name: harbours.length > 1 ? tr('Harbour {0}', i + 1) : tr('Harbour'), at: h.at, removable: true })),
    ...entries.map((at, i): Place => ({ key: `entry:${i}`, kind: 'entry', name: tr('Road in {0}', i + 1), at, removable: entries.length > 1 })),
    ...(p.brief.hills ?? []).map((h, i): Place => ({ key: `hill:${i}`, kind: 'hill', name: h.name ?? tr('Hill'), called: h.name ?? '', at: h.at, removable: true, radius: h.radius, height: h.height, ...hillLook(h) })),
    ...landPlaces(p),
    ...handles(p).map((r, i): Place => ({ key: `river:${i}`, kind: r.canal ? 'canal' : 'river', name: r.canal ? tr('Canal') : tr('River'), at: markOf(r.line), removable: true, width: r.width, line: r.line, ...(r.canal ? {} : { banks: r.banks ?? 0 }) })),
    ...p.site.isles.map((o, i): Place => ({ key: `isle:${i}`, kind: 'isle', name: p.site.isles.length > 1 ? tr('Island {0}', i + 1) : tr('Island'), at: holdOf(o), removable: true, radius: o.radius })),
    ...crossingsOf(p).map((o, i, all): Place => ({ key: `bridge:${i}`, kind: 'bridge', name: o.name ?? (all.length > 1 ? tr('Bridge {0}', i + 1) : tr('Bridge')), at: spotOn(p.site, o.at)?.at ?? o.at, removable: true, width: o.width ?? p.bridges.find(b => dist(spotOn(p.site, o.at)?.at ?? o.at, [(b.line[0][0] + b.line[1][0]) / 2, (b.line[0][1] + b.line[1][1]) / 2]) < 30)?.width ?? 8 })),
    ...(p.brief.ways ?? []).map((o, i, all): Place => ({ key: `street:${i}`, kind: 'street', name: o.name ?? (all.length > 1 ? tr('Street {0}', i + 1) : tr('Street')), called: o.name ?? '', at: middleOf(o.line), removable: true, width: o.width, line: o.line })),
    ...(p.brief.avenues ?? []).map((o, i): Place => ({ key: `avenue:${i}`, kind: 'avenue', name: o.name ?? tr('Main street {0}', i + 1), called: o.name ?? '', at: markOf(o.line), removable: true, width: o.width, line: o.line })),
    ...(p.brief.outline ?? []).map((r, i, all): Place => ({ key: `outline:${i}`, kind: 'outline', name: all.length > 1 ? tr('Border {0}', i + 1) : tr('Border'), at: besideTop(r), removable: true, line: r, closed: true })),
    ...(p.brief.squares ?? []).map((r, i, all): Place => ({ key: `square:${i}`, kind: 'square', name: titles.get(i)?.name ?? (all.length > 1 ? tr('Square {0}', i + 1) : tr('Square')), called: titles.get(i)?.name ?? '', at: besideTop(r), removable: true, line: r, closed: true })),
    ...(p.brief.halls ?? []).map((h, i): Place => { const now = p.halls.find(o => o.wish === i), inside = p.castles.flatMap(c => c.seats).find(o => o.wish === i); return { key: `hall:${i}`, kind: 'hall', name: h.name ?? tr('Building {0}', i + 1), at: now?.at ?? inside?.at ?? h.at, removable: true, size: h.size, turn: now?.turn ?? inside?.turn ?? h.turn ?? 0, ...(h.form ? { form: h.form } : {}), ...(h.model ? { model: h.model } : {}) } }),
    ...(p.brief.greens ?? []).map((o, i): Place => ({ key: `green:${i}`, kind: 'green', name: o.name ?? `${GREENS.find(([k]) => k === o.kind)![1]} ${i + 1}`, at: besideTop(o.line), removable: true, line: o.line, closed: true, green: o.kind })),
    ...(p.brief.marshes ?? []).map((r, i): Place => ({ key: `marsh:${i}`, kind: 'marsh', name: tr('Marsh {0}', i + 1), at: besideTop(r), removable: true, line: r, closed: true })),
    ...(p.brief.wharves ?? []).map((l, i, all): Place => ({ key: `wharf:${i}`, kind: 'wharf', name: all.length > 1 ? tr('Jetties {0}', i + 1) : tr('Jetties'), at: middleOf(l), removable: true, line: l })),
    ...(p.brief.moles ?? []).map((o, i, all): Place => ({ key: `mole:${i}`, kind: 'mole', name: all.length > 1 ? tr('Breakwater {0}', i + 1) : tr('Breakwater'), at: middleOf(o.line), removable: true, width: o.width, line: o.line })),
    ...p.ferries.map((o, i, all): Place => ({ key: `ferry:${i}`, kind: 'ferry', name: all.length > 1 ? tr('Ferry {0}', i + 1) : tr('Ferry'), at: middleOf(o.line), removable: i < drawnFerries(p), line: [...o.line] })),
    ...(p.brief.embankments ?? []).map((l, i, all): Place => ({ key: `embankment:${i}`, kind: 'embankment', name: all.length > 1 ? tr('Quay {0}', i + 1) : tr('Quay'), at: middleOf(l), removable: true, line: l })),
    ...(p.brief.docks ?? []).map((at, i, all): Place => ({ key: `dock:${i}`, kind: 'dock', name: all.length > 1 ? tr('Shipyard {0}', i + 1) : tr('Shipyard'), at: p.docks.find(d => d.wish === i)?.at ?? at, removable: true })),
    ...(p.brief.quarries ?? []).map((at, i, all): Place => ({ key: `quarry:${i}`, kind: 'quarry', name: all.length > 1 ? tr('Quarry {0}', i + 1) : tr('Quarry'), at: p.quarries.find(d => d.wish === i)?.at ?? at, removable: true })),
    ...(p.brief.mills ?? []).map((at, i, all): Place => ({ key: `mill:${i}`, kind: 'mill', name: all.length > 1 ? tr('Mill {0}', i + 1) : tr('Mill'), at: p.mills.find(d => d.wish === i)?.at ?? at, removable: true })),
    ...(p.brief.forts ?? []).map((o, i, all): Place => ({ key: `fort:${i}`, kind: 'fort', name: all.length > 1 ? tr('Fort {0}', i + 1) : tr('Fort'), at: o.at, removable: true, radius: o.radius })),
    ...(p.brief.chains ?? []).map((l, i, all): Place => ({ key: `chain:${i}`, kind: 'chain', name: all.length > 1 ? tr('Chain {0}', i + 1) : tr('Chain'), at: middleOf(l), removable: true, line: l })),
    ...(p.brief.suburbs ?? []).map((o, i, all): Place => ({ key: `suburb:${i}`, kind: 'suburb', name: o.name ?? (all.length > 1 ? tr('Suburb {0}', i + 1) : tr('Suburb')), at: besideTop(o.line), removable: true, line: o.line, closed: true })),
    ...(p.brief.villages ?? []).map((o, i, all): Place => ({ key: `village:${i}`, kind: 'village', name: o.name ?? villageName(p, i) ?? (all.length > 1 ? tr('Village {0}', i + 1) : tr('Village')), at: p.villages.find(v => v.wish === i)?.at ?? o.at, removable: true, houses: o.houses ?? VILLAGE.usual })),
    ...callGates(p).map(({ name, own, at }, i): Place => ({ key: `gate:${i}`, kind: 'gate', name, called: own ? name : '', at, removable: false })),
    ...(p.brief.labels ?? []).map((o, i): Place => ({ key: `label:${i}`, kind: 'label', name: o.name, called: o.name, at: o.at, removable: true })),
    ...(p.brief.ponds ?? []).map((r, i): Place => ({ key: `pond:${i}`, kind: 'pond', name: tr('Pond {0}', i + 1), at: besideTop(r), removable: true, line: r, closed: true })),
  ]
}

/** The brief with another name, or none, at a point; `was` tells the names that it replaces. */
function recalled(b: Brief, of: Called['of'], at: Pt, name: string | undefined, was: (c: Called) => boolean): Brief {
  const names = (b.names ?? []).filter(c => c.of !== of || !was(c)), said = name?.trim()
  return { ...b, names: said ? [...names, { of, at: [Math.round(at[0] * 10) / 10, Math.round(at[1] * 10) / 10], name: said }] : names }
}
/** Names of squares by their numbers, written anew after the squares have changed. */
function resquared(b: Brief, squares: readonly Pt[][], titles: readonly (string | undefined)[]): Brief {
  const lost = new Set(squareCalls(b, b.squares ?? []).values()), names = [...(b.names ?? []).filter(c => !lost.has(c)), ...titles.flatMap((name, i): Called[] => (name ? [{ of: 'square', at: centroid(squares[i]!).map(v => Math.round(v * 10) / 10) as unknown as Pt, name }] : []))]
  return { ...b, squares: squares.map(r => [...r]), names }
}

/** The name the generator gave to a village. */
const villageName = (p: Plan, wish: number): string | undefined => { const v = p.villages.find(o => o.wish === wish); return v && p.districts.find(d => d.own === 'village' && villageAt([v], heartOf(d.shape)))?.name }
/** The suburbs a town has, as outlines: from the first own one on they are no longer laid by themselves. */
const suburbsOf = (p: Plan): SuburbWish[] => p.brief.suburbs?.map(o => ({ ...o, line: [...o.line] })) ?? p.suburbs.flatMap(o => pieces(o.shape)).map(s => ({ line: simplify(facing(s[0]!), 2, true).map((q): Pt => [Math.round(q[0]), Math.round(q[1])]) })).filter(o => o.line.length > 2 && Math.abs(signedArea(o.line)) > 1500).sort((a, b) => Math.abs(signedArea(b.line)) - Math.abs(signedArea(a.line))).slice(0, MOST.suburbs)

/** Walls inside all castles, with the castle and the number there. */
const baileysOf = (b: Brief) => (b.castles ?? []).flatMap((c, castle) => (c.walls ?? []).map((w, n) => ({ line: w.line, castle, n })))
/** Ferries of the brief come first, and after them those the generator had to add. */
const drawnFerries = (p: Plan): number => Math.max(0, (p.brief.ferries?.length ?? 0) - p.issues.filter(i => i.what === 'ferry').length)

/** On the side after the northernmost corner, clear of the points that are dragged. */
const besideTop = (r: readonly Pt[]): Pt => { const n = r.reduce((a, q, i) => (q[1] > r[a]![1] ? i : a), 0), a = r[n]!, b = r[(n + 1) % r.length]!; return [a[0] + (b[0] - a[0]) * 0.27, a[1] + (b[1] - a[1]) * 0.27] }
const middleOf = (l: readonly Pt[]): Pt => { const all = walkLine(l, 2); return all[all.length >> 1]! }

/** Dry ground behind a quay. */
const inland = (p: Plan, at: Pt): Pt => { const h = p.anchors.harbours.find(o => o.at === at || dist(o.at, at) < 0.01); return h ? [at[0] - h.out[0] * 22, at[1] - h.out[1] * 22] : at }

/** Bridges after an island came, went or moved: those of a strait go with it, and over a parted river each arm gets its own. */
function bridgesBeside(p: Plan, brief: Brief, old: Holm | null, to: Isle | null, by: Pt): Crossing[] {
  const site = makeSite(brief), now = to && site.isles.find(o => dist(o.at, to.at!) < 0.01), out: Crossing[] = [], put = (o: Crossing, at: Pt) => { if (!out.some(q => dist(q.at, at) < APART)) out.push({ ...o, at }) }
  const beside = (o: Holm | null | undefined, q: Pt) => !!o && o.river >= 0 && dist(o.at, q) < 1.6 * o.radius + 40
  for (const o of p.brief.bridges ?? []) {
    const s = spotOn(p.site, o.at)
    if (s?.river === -1) {
      const mine = old && old.river < 0 && endsOf(s).some(q => p.site.shores[p.site.grid.near(q)] === old.land), k = mine && to ? to.radius! / old.radius : 1, at: Pt = mine ? [old.at[0] + by[0] + (o.at[0] - old.at[0]) * k, old.at[1] + by[1] + (o.at[1] - old.at[1]) * k] : o.at
      // Where the strait has become too wide, a boat takes over.
      if (!mine || (to && spotOn(site, at)?.river === -1)) put(o, at)
      continue
    }
    if (!beside(old, o.at) && !beside(now, o.at)) { put(o, o.at); continue }
    const river = (beside(old, o.at) ? old : now)!.river, base = nearestOn(o.at, p.site.courses[river]!.line)
    if (now && now.river === river && dist(base, now.at) < 1.4 * now.radius) for (const n of [river, now.arm]) put(o, nearestOn(base, site.rivers[n]!.line))
    else put(o, base)
  }
  return out.slice(0, MOST.bridges)
}

const markOn = (p: Plan, key: string): Pt => placesOf(p).find(o => o.key === key)?.at ?? [0, 0]
/** A line after one of its points went to `to`, a new point came at `k`.5, or, without `k`, all of it moved by its mark. */
function bent(line: readonly Pt[], k: number | undefined, to: Pt, by: Pt | (() => Pt), closed: boolean): Pt[] | null {
  if (k === undefined) { const mark = typeof by === 'function' ? by() : by; return line.map((q): Pt => [q[0] + to[0] - mark[0], q[1] + to[1] - mark[1]]) }
  if (k % 1 === 0.5 && (line[k + 0.5] || (closed && k + 0.5 === line.length))) return [...line.slice(0, k + 0.5), to, ...line.slice(k + 0.5)]
  return line[k] ? line.map((q, n) => (n === k ? to : q)) : null
}

const redone = (o: Way, { width, name }: Change): void => { o.width = width ?? o.width; if (name !== undefined) { if (name.trim()) o.name = name.trim(); else delete o.name } }

/** Changes a settled brief. Knows nothing about the land: whether the result can stand is seen when it is built. `b` may already hold earlier simple edits that `p` does not show yet. */
function change(p: Plan, e: Edit, b: Brief): unknown {
  const pins = [...b.pins], nuclei = [...b.nuclei!], hills = [...(b.hills ?? [])], rivers = handles(p).map(r => ({ ...r, line: [...r.line] }))
  const [what, ...rest] = 'key' in e ? e.key.split(':') : [], [i = 0, k] = rest.map(Number)
  const kin = [...rivers]
  const lost = (): never => { throw new EditError(`The draft has no place “${'key' in e ? e.key : ''}”.`) }
  const pinAt = (): number => pins.map((o, n) => ({ o, n })).filter(({ o }) => o.what === what)[i]?.n ?? lost(), nucleusAt = (): number => { const n = nuclei.findIndex((o, j) => j > 0 && o.id === i); return n < 0 ? lost() : n }
  const pinned = what === 'market' || what === 'castle' || what === 'harbour' || what === 'entry', limit = (n: number, most: number, of: string) => { if (n >= most) throw new EditError(tr('One draft has room for no more than {0} {1}.', most, of)) }
  /** The point where a road from the market through this place leaves the map. */
  const border = (at: Pt): Pt => { const m = pins[0]!.at!, d: Pt = [at[0] - m[0], at[1] - m[1]], h = p.site.grid.half - p.site.grid.cell, t = Math.min(...[0, 1].map(j => (d[j]! > 0 ? (h - m[j]!) / d[j]! : d[j]! < 0 ? (-h - m[j]!) / d[j]! : Infinity))); if (!Number.isFinite(t)) throw new EditError(tr('A road in cannot stand on the market itself.')); return [m[0] + d[0] * t, m[1] + d[1] * t] }

  if (what === 'district') {
    const d = p.districts.find(o => o.id === rest[0]) ?? lost(), to = 'to' in e && e.do === 'set' ? e.to : null
    if (!to || !Object.keys(to).length || Object.keys(to).some(o => !['density', 'ward', 'name'].includes(o))) throw new EditError('A district can change its name, density and ward.')
    const own: { density?: number | null; ward?: Ward | null; name?: string } = {}, areas = (b.areas ?? []).filter(a => districtAt(p.districts, a.at) !== d || !Object.assign(own, a))
    Object.assign(own, to)
    const kept = Object.fromEntries(Object.entries({ density: own.density, ward: own.ward, name: own.name?.trim() }).filter(([, x]) => x !== null && x !== undefined && x !== ''))
    return { ...b, areas: Object.keys(kept).length ? [...areas, { at: heartOf(d.shape).map(Math.round), ...kept }] : areas }
  }
  const onlyName = (to: Change, more: readonly string[] = []) => { const odd = Object.keys(to).find(o => o !== 'name' && !more.includes(o)); if (odd) throw new EditError(`The place “${'key' in e ? e.key : ''}” has no property ${odd}. There are: ${['name', ...more].join(', ')}.`) }
  const land = e.do === 'add' ? e.kind : what
  if (e.do !== 'town' && isLand(land)) return changedLand(p, e, b, land, { i, lost, limit, fail: text => { throw new EditError(text) }, bent: line => bent(line, k, (e as { at: Pt }).at, () => markOn(p, (e as { key: string }).key), false) })
  if (what === 'gate') {
    const gates = gatesOf(p), g = gates[i] ?? lost(), old = gateCalls(gates, b).get(i)
    if (e.do !== 'set') throw new EditError('A gate stands where a main road meets the wall; it can only be named. Move the road or the border.')
    onlyName(e.to)
    return recalled(b, 'gate', g.at, e.to.name, c => c === old)
  }
  if (what === 'way') {
    const at = (rest[0] ?? '').split(',').map(Number)
    if (at.length !== 2 || !at.every(Number.isFinite)) lost()
    if (e.do !== 'set') throw new EditError('A street that the town laid itself can only be named. Draw one of your own instead: street or avenue.')
    onlyName(e.to)
    return recalled(b, 'street', at as unknown as Pt, e.to.name, c => dist(c.at, at as unknown as Pt) < 0.2)
  }
  if (what === 'label' || (e.do === 'add' && e.kind === 'label')) {
    const labels = [...(b.labels ?? [])]
    if (e.do === 'add') {
      if (!e.at) throw new EditError('A place is needed: at.')
      limit(labels.length, MOST.labels, tr('names on the map##no more than'))
      return { ...b, labels: [...labels, { at: e.at, name: e.name?.trim() || tr('New name') }] }
    }
    const old = labels[i] ?? lost()
    if (e.do === 'remove') labels.splice(i, 1)
    else if (e.do === 'move') labels[i] = { ...old, at: e.at }
    else if (e.do === 'set') { onlyName(e.to); labels[i] = { ...old, name: e.to.name?.trim() || old.name } }
    return { ...b, labels }
  }
  if (what === 'bridge' || (e.do === 'add' && e.kind === 'bridge')) {
    // From now on only these bridges stand over the canals.
    const fixed = b.canals ? { canals: b.canals.map((o): Canal => ({ ...o, given: true })) } : {}
    const bridges = [...crossingsOf(p)], spot = (at: Pt | undefined, but = -1): Pt => {
      if (!at) throw new EditError('A place is needed: at.')
      const s = spotOn(p.site, at)
      if (!s) throw new EditError(Math.max(Math.abs(at[0]), Math.abs(at[1])) > p.site.grid.half - 120 ? tr('Bridge: the place is at the very edge of the map.') : tr('Bridge: there is neither a river with two banks nor a narrow strait by an island nearby.'))
      const apart = s.river >= 0 && p.site.rivers[s.river]!.canal ? CLOSE : APART
      if (bridges.some((o, n) => n !== but && dist(spotOn(p.site, o.at)?.at ?? o.at, s.at) < apart)) throw new EditError(tr('Bridge: another one stands closer than {0} m.', apart))
      return s.at
    }
    if (e.do === 'add') { limit(bridges.length, MOST.bridges, tr('bridges##no more than')); return { ...b, ...fixed, bridges: [...bridges, { at: spot(e.at) }] } }
    const old = bridges[i] ?? lost()
    if (e.do === 'remove') bridges.splice(i, 1)
    else if (e.do === 'move') bridges[i] = { ...old, at: spot(e.at, i) }
    else if (e.do === 'set') { if (Object.keys(e.to).some(o => o !== 'width' && o !== 'name')) throw new EditError('A bridge can change only width and name.'); const { name = old.name, width = old.width } = e.to; bridges[i] = { at: old.at, ...(width === undefined ? {} : { width }), ...(name?.trim() ? { name: name.trim() } : {}) } }
    return { ...b, ...fixed, bridges }
  }
  if (what === 'street' || (e.do === 'add' && e.kind === 'street')) {
    const ways: Way[] = (b.ways ?? []).map(o => ({ ...o, line: [...o.line] })), sound = (line: Pt[]): Pt[] => { const no = wayFault(p, line); if (no) throw new EditError(no); return line }
    if (e.do === 'add') {
      if (!e.line || e.line.length < 2) throw new EditError('A street needs at least two points: line.')
      limit(ways.length, MOST.ways, tr('streets of your own##no more than'))
      return { ...b, ways: [...ways, { line: sound(simplify(e.line, 1)), width: 3.5 }] }
    }
    const old = ways[i] ?? lost()
    if (e.do === 'remove') ways.splice(i, 1)
    else if (e.do === 'set') { onlyName(e.to, ['width']); redone(old, e.to) }
    else if (e.do === 'move') {
      if (k === undefined) { const m = middleOf(old.line); old.line = old.line.map((q): Pt => [q[0] + e.at[0] - m[0], q[1] + e.at[1] - m[1]]) }
      else if (k % 1 === 0.5 && old.line[k + 0.5]) old.line.splice(k + 0.5, 0, e.at)
      else if (old.line[k]) old.line[k] = e.at
      else lost()
      sound(old.line)
    }
    return { ...b, ways }
  }
  if (what === 'avenue' || (e.do === 'add' && e.kind === 'avenue')) {
    const avenues: Way[] = (b.avenues ?? []).map(o => ({ ...o, line: [...o.line] })), sound = (line: Pt[]): Pt[] => { if (!ownAvenues(p.site, [{ line, width: 8 }], fortsOf(p)).length) throw new EditError(tr('Main street: it cannot follow this line, there is water, the castle or the edge of the map, or it is shorter than 30 m.')); return line }
    if (e.do === 'add') {
      if (!e.line || e.line.length < 2) throw new EditError('A main street needs at least two points: line.')
      limit(avenues.length, MOST.avenues, tr('main streets##no more than'))
      return { ...b, avenues: [...avenues, { line: sound(simplify(e.line, 1)), width: 8 }] }
    }
    const old = avenues[i] ?? lost()
    if (e.do === 'remove') avenues.splice(i, 1)
    else if (e.do === 'set') { onlyName(e.to, ['width']); redone(old, e.to) }
    else if (e.do === 'move') { old.line = bent(old.line, k, e.at, () => markOn(p, e.key), false) ?? lost(); sound(old.line) }
    return { ...b, avenues }
  }
  if (what === 'wharf' || (e.do === 'add' && e.kind === 'wharf')) {
    const wharves = (b.wharves ?? []).map(l => [...l])
    if (e.do === 'add') {
      if (!e.line || e.line.length < 2) throw new EditError('Jetties need at least two points along the shore: line.')
      limit(wharves.length, MOST.wharves, tr('shores with jetties##no more than'))
      return { ...b, wharves: [...wharves, simplify(e.line, 1)] }
    }
    const old = wharves[i] ?? lost()
    if (e.do === 'remove') wharves.splice(i, 1)
    else if (e.do === 'move') wharves[i] = bent(old, k, e.at, () => markOn(p, e.key), false) ?? lost()
    else throw new EditError('Jetties change only their points and place.')
    return { ...b, wharves }
  }
  if (what === 'embankment' || (e.do === 'add' && e.kind === 'embankment')) {
    const embankments = (b.embankments ?? []).map(l => [...l])
    if (e.do === 'add') {
      if (!e.line || e.line.length < 2) throw new EditError('A quay needs at least two points along the shore: line.')
      limit(embankments.length, MOST.embankments, tr('quays##no more than'))
      return { ...b, embankments: [...embankments, simplify(e.line, 1)] }
    }
    const old = embankments[i] ?? lost()
    if (e.do === 'remove') embankments.splice(i, 1)
    else if (e.do === 'move') embankments[i] = bent(old, k, e.at, () => markOn(p, e.key), false) ?? lost()
    else throw new EditError('A quay changes only its points and place.')
    return { ...b, embankments }
  }
  if (what === 'chain' || (e.do === 'add' && e.kind === 'chain')) {
    const chains = (b.chains ?? []).map(l => [...l])
    if (e.do === 'add') {
      if (!e.line || e.line.length < 2) throw new EditError('A chain needs two points on the sides of the harbour entrance: line.')
      limit(chains.length, MOST.chains, tr('chains##no more than'))
      return { ...b, chains: [...chains, [e.line[0]!, e.line.at(-1)!]] }
    }
    const old = chains[i] ?? lost()
    if (e.do === 'remove') chains.splice(i, 1)
    else if (e.do === 'move') { if (k !== undefined && k % 1) throw new EditError(tr('A chain has only two ends.')); chains[i] = bent(old, k, e.at, () => markOn(p, e.key), false) ?? lost() }
    else throw new EditError('A chain changes only its ends and place.')
    return { ...b, chains }
  }
  if (what === 'dock' || (e.do === 'add' && e.kind === 'dock')) {
    const docks = [...(b.docks ?? [])]
    if (e.do === 'add') { if (!e.at) throw new EditError('A place is needed: at.'); limit(docks.length, MOST.docks, tr('shipyards##no more than')); return { ...b, docks: [...docks, e.at] } }
    if (!docks[i]) lost()
    if (e.do === 'remove') docks.splice(i, 1)
    else if (e.do === 'move') docks[i] = e.at
    else throw new EditError('A shipyard changes only its place.')
    return { ...b, docks }
  }
  if (what === 'mill' || (e.do === 'add' && e.kind === 'mill')) {
    const mills = [...(b.mills ?? [])]
    if (e.do === 'add') { if (!e.at) throw new EditError('A place is needed: at.'); limit(mills.length, MOST.mills, tr('mills##no more than')); return { ...b, mills: [...mills, e.at] } }
    if (!mills[i]) lost()
    if (e.do === 'remove') mills.splice(i, 1)
    else if (e.do === 'move') mills[i] = e.at
    else throw new EditError('A mill changes only its place.')
    return { ...b, mills }
  }
  if (what === 'quarry' || (e.do === 'add' && e.kind === 'quarry')) {
    const quarries = [...(b.quarries ?? [])]
    if (e.do === 'add') { if (!e.at) throw new EditError('A place is needed: at.'); limit(quarries.length, MOST.quarries, tr('quarries##no more than')); return { ...b, quarries: [...quarries, e.at] } }
    if (!quarries[i]) lost()
    if (e.do === 'remove') quarries.splice(i, 1)
    else if (e.do === 'move') quarries[i] = e.at
    else throw new EditError('A quarry changes only its place.')
    return { ...b, quarries }
  }
  if (what === 'suburb' || (e.do === 'add' && e.kind === 'suburb')) {
    const suburbs = (b.suburbs ? b.suburbs.map(o => ({ ...o, line: [...o.line] })) : suburbsOf(p))
    if (e.do === 'add') {
      if (e.line && e.line.length < 3) throw new EditError('A suburb needs at least three points: line.')
      if (!e.line && !e.at) { if (b.suburbs || !suburbs.length) throw new EditError('A suburb needs an outline line or a place at.'); return { ...b, suburbs } }
      limit(suburbs.length, MOST.suburbs, tr('suburbs##no more than'))
      return { ...b, suburbs: [...suburbs, { line: e.line ? simplify(e.line, 1, true) : soften(rectOf(e.at!, 0, [130, 170]), 1, true).map((q): Pt => [Math.round(q[0]), Math.round(q[1])]) }] }
    }
    const old = suburbs[i] ?? lost()
    if (e.do === 'remove') suburbs.splice(i, 1)
    else if (e.do === 'move') old.line = bent(old.line, k, e.at, () => markOn(p, e.key), true) ?? lost()
    else if (e.do === 'set') { if (Object.keys(e.to).some(o => o !== 'name')) throw new EditError('A suburb can change only name; its houses follow the density of its district.'); suburbs[i] = { line: old.line, ...(e.to.name?.trim() ? { name: e.to.name.trim() } : {}) } }
    return { ...b, suburbs }
  }
  if (what === 'village' || (e.do === 'add' && e.kind === 'village')) {
    const villages = (b.villages ?? []).map(o => ({ ...o }))
    if (e.do === 'add') { if (!e.at) throw new EditError('A place is needed: at.'); limit(villages.length, MOST.villages, tr('villages##no more than')); return { ...b, villages: [...villages, { at: e.at }] } }
    const old = villages[i] ?? lost()
    if (e.do === 'remove') villages.splice(i, 1)
    else if (e.do === 'move') old.at = e.at
    else if (e.do === 'set') {
      if (Object.keys(e.to).some(o => o !== 'name' && o !== 'houses')) throw new EditError('A village can change only name and houses.')
      const { name = old.name, houses = old.houses } = e.to
      villages[i] = { at: old.at, ...(houses === undefined ? {} : { houses }), ...(name?.trim() ? { name: name.trim() } : {}) }
    }
    return { ...b, villages }
  }
  if (what === 'fort' || (e.do === 'add' && e.kind === 'fort')) {
    const forts = (b.forts ?? []).map(o => ({ ...o }))
    if (e.do === 'add') { if (!e.at) throw new EditError('A place is needed: at.'); limit(forts.length, MOST.forts, tr('forts##no more than')); return { ...b, forts: [...forts, { at: e.at, radius: 18 }] } }
    const old = forts[i] ?? lost()
    if (e.do === 'remove') forts.splice(i, 1)
    else if (e.do === 'move') old.at = e.at
    else if (e.do === 'set') { if (Object.keys(e.to).some(o => o !== 'radius')) throw new EditError('A fort can change only radius.'); old.radius = e.to.radius ?? old.radius }
    return { ...b, forts }
  }
  if (what === 'citadel' || (e.do === 'add' && (e.kind === 'citadel' || (e.kind === 'keep' && b.castles)))) {
    const castles = (b.castles ?? []).map((o): CastleWish => ({ ...o, line: [...o.line] })), put = (all: CastleWish[]) => ({ ...b, pins: pins.filter(o => o.what !== 'castle'), castle: all.length > 0, castles: all.length ? all : undefined })
    if (e.do === 'add') {
      limit(castles.length, MOST.castles, tr('castles##no more than'))
      if (e.line && e.line.length < 3) throw new EditError('A castle needs at least three points: line.')
      // The castle that the town has by itself keeps its walls as an outline, unless the new one takes its place.
      const own = !b.castles && p.castle ? simplify(p.castle, 1, true).map((q): Pt => [Math.round(q[0]), Math.round(q[1])]) : null
      if (!e.line && !e.at) { if (!own) throw new EditError('A castle needs an outline line or a place at.'); return put([{ line: own }]) }
      const size = 1.5 * castleRadius(b), line = e.line ? simplify(e.line, 1, true) : Array.from({ length: 7 }, (_, n): Pt => { const a = (n * 2 * Math.PI) / 7; return [Math.round(e.at![0] + Math.cos(a) * size), Math.round(e.at![1] + Math.sin(a) * size)] })
      return put([...(own && !common([own], [line]).length ? [{ line: own }] : castles), { line }])
    }
    const old = castles[i] ?? lost()
    if (e.do === 'remove') castles.splice(i, 1)
    else if (e.do === 'move') {
      const mark = k === undefined ? markOn(p, e.key) : e.at, was = old.line
      old.line = bent(old.line, k, e.at, mark, true) ?? lost()
      if (k === undefined) {
        // All that the brief has inside goes with the castle.
        const along = (q: Pt): Pt => [q[0] + e.at[0] - mark[0], q[1] + e.at[1] - mark[1]], within = (r: readonly Pt[]) => pointInRing(centroid(r), was)
        if (old.gate) old.gate = along(old.gate)
        if (old.walls) old.walls = old.walls.map(w => ({ line: w.line.map(along), ...(w.gate ? { gate: along(w.gate) } : {}) }))
        if (Array.isArray(old.towers)) old.towers = old.towers.map(along)
        return { ...put(castles), ...(b.halls ? { halls: b.halls.map(h => (pointInRing(h.at, was) ? { ...h, at: along(h.at) } : h)) } : {}), ...(b.greens ? { greens: b.greens.map(g => (within(g.line) ? { ...g, line: g.line.map(along) } : g)) } : {}) }
      }
    } else if (e.do === 'set') {
      const odd = Object.keys(e.to).find(o => !['name', 'yards', 'bastions', 'towers', 'bare'].includes(o))
      if (odd) throw new EditError(`A castle has no property ${odd}. There are: name, yards, bastions, towers, bare.`)
      const { name = old.name, yards = old.yards, bastions = old.bastions, towers = old.towers, bare = old.bare } = e.to
      castles[i] = { line: old.line, ...(old.walls ? { walls: old.walls } : {}), ...(towers ? { towers } : {}), ...(bare ? { bare } : {}), ...(old.gate ? { gate: old.gate } : {}), ...(name?.trim() ? { name: name.trim() } : {}), ...(yards ? { yards } : {}), ...(bastions ? { bastions } : {}) }
    }
    return put(castles)
  }
  if (what === 'bailey' || (e.do === 'add' && e.kind === 'bailey')) {
    const castles = (b.castles ?? []).map((o): CastleWish => ({ ...o, walls: [...(o.walls ?? [])] })), put = () => ({ ...b, castles: castles.map(({ walls, ...o }) => ({ ...o, ...(walls!.length ? { walls } : {}) })) })
    if (e.do === 'add') {
      if (!e.line || e.line.length < 2) throw new EditError('A wall in a castle needs at least two points: line.')
      const steps = walkLine(e.line, 4), home = castles.map(c => ({ c, n: steps.filter(q => pointInRing(q, c.line)).length })).sort((x, y) => y.n - x.n)[0]
      if (!home || home.n < 0.4 * steps.length) throw new EditError(tr('A castle wall goes inside a castle with an outline of its own. Draw a large castle first, or give the present one its own outline.'))
      limit(home.c.walls!.length, MOST.baileys, tr('walls in a castle##no more than'))
      // The walls that the castle has by itself stay, and from now on can be moved.
      const now = p.castles.find(o => o.wish === castles.indexOf(home.c))
      if (!home.c.walls!.length && now) home.c.walls!.push(...now.inner.map(w => ({ line: w.line.map((q): Pt => [Math.round(q[0]), Math.round(q[1])]), ...(w.gate ? { gate: w.gate.at.map(Math.round) as unknown as Pt } : {}) })))
      home.c.walls!.push({ line: simplify(e.line, 1) })
      return put()
    }
    const { castle, n } = baileysOf(b)[i] ?? lost(), walls = castles[castle]!.walls!, old = walls[n]!
    if (e.do === 'remove') {
      walls.splice(n, 1)
      // Without the last one the castle would get walls by itself again.
      if (!walls.length) castles[castle]!.yards = 1
    }
    else if (e.do === 'move') { const mark = k === undefined ? markOn(p, e.key) : e.at; walls[n] = { line: bent(old.line, k, e.at, mark, false) ?? lost(), ...(old.gate ? { gate: [old.gate[0] + e.at[0] - mark[0], old.gate[1] + e.at[1] - mark[1]] } : {}) } }
    else throw new EditError('A castle wall changes only its points and place.')
    return put()
  }
  if (what === 'mole' || (e.do === 'add' && e.kind === 'mole')) {
    const moles: Way[] = (b.moles ?? []).map(o => ({ ...o, line: [...o.line] }))
    if (e.do === 'add') {
      if (!e.line || e.line.length < 2) throw new EditError('A breakwater needs at least two points: line.')
      limit(moles.length, MOST.moles, tr('breakwaters##no more than'))
      return { ...b, moles: [...moles, { line: simplify(e.line, 1), width: 9 }] }
    }
    const old = moles[i] ?? lost()
    if (e.do === 'remove') moles.splice(i, 1)
    else if (e.do === 'set') { if (Object.keys(e.to).some(o => o !== 'width')) throw new EditError('A breakwater can change only width.'); old.width = e.to.width ?? old.width }
    else if (e.do === 'move') old.line = bent(old.line, k, e.at, () => markOn(p, e.key), false) ?? lost()
    return { ...b, moles }
  }
  if (what === 'ferry' || (e.do === 'add' && e.kind === 'ferry')) {
    const mine = drawnFerries(p), all = p.ferries.map(o => [...o.line])
    if (e.do === 'add') {
      if (!e.line || e.line.length < 2) throw new EditError('A ferry needs two points on different banks: line.')
      limit(mine, MOST.ferries, tr('ferries##no more than'))
      return { ...b, ferries: [...all.slice(0, mine), [e.line[0]!, e.line.at(-1)!]] }
    }
    const old = all[i] ?? lost()
    if (e.do === 'remove') { if (i >= mine) throw new EditError(tr('This is the only way across the water. It can be moved or replaced with a bridge.')); return { ...b, ferries: all.slice(0, mine).filter((_, n) => n !== i) } }
    if (e.do !== 'move') throw new EditError('A ferry changes only its ends and place.')
    if (k !== undefined && k % 1) throw new EditError(tr('A ferry has only two ends.'))
    limit(i >= mine ? mine : 0, MOST.ferries, tr('ferries##no more than'))
    const to = bent(old, k, e.at, () => markOn(p, e.key), false) ?? lost()
    // One that the generator chose is written down with its first change.
    return { ...b, ferries: i < mine ? all.slice(0, mine).map((l, n) => (n === i ? to : l)) : [...all.slice(0, mine), to] }
  }
  if (what === 'outline' || (e.do === 'add' && e.kind === 'outline')) {
    const outline = (b.outline ?? []).map(r => [...r])
    if (e.do === 'add') {
      limit(outline.length, MOST.outline, tr('border outlines##no more than'))
      if (e.line && e.line.length < 3) throw new EditError('A border needs at least three points: line.')
      if (!e.line && outline.length) throw new EditError(tr('There is a border already. Drag its points or draw one more outline.'))
      return { ...b, outline: e.line ? [...outline, simplify(e.line, 1, true)] : borderOf(p.stages.at(-1)!) }
    }
    const old = outline[i] ?? lost()
    if (e.do === 'remove') outline.splice(i, 1)
    else if (e.do === 'move') outline[i] = bent(old, k, e.at, () => markOn(p, e.key), true) ?? lost()
    else throw new EditError('A border changes only its points and place.')
    return { ...b, outline }
  }
  if (what === 'square' || (e.do === 'add' && e.kind === 'square')) {
    const squares = (b.squares ?? []).map(r => [...r]), calls = squareCalls(b, squares), titles = squares.map((_, n) => calls.get(n)?.name), halls = (b.halls ?? []).map(h => ({ ...h }))
    if (e.do === 'add') {
      limit(squares.length, MOST.squares, tr('squares##no more than'))
      if (e.line && e.line.length < 3) throw new EditError('A square needs at least three points: line.')
      if (!e.line && !e.at) throw new EditError('A square needs an outline line or a place at.')
      return { ...b, squares: [...squares, e.line ? simplify(e.line, 1, true) : rectOf(e.at!, 0, [70, 100]).map(q => q.map(Math.round))] }
    }
    const old = squares[i] ?? lost()
    if (e.do === 'remove') { squares.splice(i, 1); titles.splice(i, 1) }
    else if (e.do === 'move') {
      const mark = markOn(p, e.key)
      squares[i] = bent(old, k, e.at, mark, true) ?? lost()
      if (k === undefined) {
        // What stands on the square goes with it.
        const along = (q: Pt): Pt => [q[0] + e.at[0] - mark[0], q[1] + e.at[1] - mark[1]]
        for (const h of halls) if (pointInRing(h.at, old)) h.at = along(h.at)
        return { ...resquared(b, squares, titles), ...(halls.length ? { halls } : {}), pins: pins.map(o => (o.what === 'market' && o.at && pointInRing(o.at, old) ? { ...o, at: along(o.at) } : o)), nuclei: nuclei.map(n => (n.at && pointInRing(n.at, old) ? { ...n, at: along(n.at) } : n)) }
      }
    } else if (e.do === 'set') { onlyName(e.to); titles[i] = e.to.name?.trim() }
    return resquared(b, squares, titles)
  }
  if (what === 'hall' || (e.do === 'add' && e.kind === 'hall')) {
    const halls = (b.halls ?? []).map(h => ({ ...h })), only = (to: object) => { const odd = Object.keys(to).find(o => !['size', 'turn', 'model', 'form', 'name'].includes(o)); if (odd) throw new EditError(`A building has no property ${odd}. There are: size, turn, model, form, name.`) }
    const dressed = (h: HallWish, to: HallSet): HallWish => { only(to); const { turn, model, form, ...rest } = { ...h, ...to }; if (form && !to.size && !model && Math.min(...rest.size) < leastOf(form)) rest.size = sizeOf(form); return { ...rest, ...(form ? { form } : {}), ...(turn === null || turn === undefined ? {} : { turn }), ...(model ? { model } : {}) } }
    if (e.do === 'add') {
      if (!e.at) throw new EditError('A place is needed: at.')
      limit(halls.length, MOST.halls, tr('buildings##no more than'))
      return { ...b, halls: [...halls, dressed({ at: e.at, size: sizeOf(e.hall?.form) }, e.hall ?? {})] }
    }
    const old = halls[i] ?? lost()
    if (e.do === 'remove') halls.splice(i, 1)
    else if (e.do === 'move') old.at = e.at
    else if (e.do === 'set') halls[i] = dressed(old, e.to as HallSet)
    return { ...b, halls }
  }
  if (what === 'marsh' || (e.do === 'add' && e.kind === 'marsh')) {
    const marshes = (b.marshes ?? []).map(r => [...r])
    if (e.do === 'add') {
      limit(marshes.length, MOST.marshes, tr('marshes##no more than'))
      if (e.line && e.line.length < 3) throw new EditError('A marsh needs at least three points: line.')
      if (!e.line && !e.at) throw new EditError('A marsh needs an outline line or a place at.')
      return { ...b, marshes: [...marshes, e.line ? simplify(e.line, 1, true) : soften(rectOf(e.at!, 0, [240, 320]), 1, true).map((q): Pt => [Math.round(q[0]), Math.round(q[1])])] }
    }
    const old = marshes[i] ?? lost()
    if (e.do === 'remove') marshes.splice(i, 1)
    else if (e.do === 'move') marshes[i] = bent(old, k, e.at, () => markOn(p, e.key), true) ?? lost()
    else throw new EditError('A marsh changes only its points and place.')
    return { ...b, marshes }
  }
  if (what === 'green' || what === 'pond' || (e.do === 'add' && (e.kind === 'green' || e.kind === 'pond'))) {
    const green = what === 'green' || (e.do === 'add' && e.kind === 'green'), greens = (b.greens ?? []).map(o => ({ ...o })), ponds = (b.ponds ?? []).map(r => [...r]), halls = (b.halls ?? []).map(h => ({ ...h }))
    if (e.do === 'add') {
      limit(green ? greens.length : ponds.length, green ? MOST.greens : MOST.ponds, green ? tr('parks, woods and other greens##no more than') : tr('ponds##no more than'))
      if (e.line && e.line.length < 3) throw new EditError(`${green ? 'Greenery' : 'A pond'} needs at least three points: line.`)
      if (!e.line && !e.at) throw new EditError(`${green ? 'Greenery' : 'A pond'} needs an outline line or a place at.`)
      const line = e.line ? simplify(e.line, 0.5, true) : soften(rectOf(e.at!, 0, green ? ROOM[e.green?.kind ?? 'park'] : [30, 42]), 1, true).map((q): Pt => [Math.round(q[0]), Math.round(q[1])])
      return green ? { ...b, greens: [...greens, { line, kind: e.green?.kind ?? 'park', ...(e.green?.name ? { name: e.green.name } : {}) }] } : { ...b, ponds: [...ponds, line] }
    }
    const old = (green ? greens[i]?.line : ponds[i]) ?? lost()
    if (e.do === 'remove') (green ? greens : ponds).splice(i, 1)
    else if (e.do === 'move') {
      const mark = markOn(p, e.key), line = bent(old, k, e.at, mark, true) ?? lost()
      if (!green) ponds[i] = line
      else {
        greens[i]!.line = line
        // The ponds and buildings of a park go with it.
        const along = (q: Pt): Pt => [q[0] + e.at[0] - mark[0], q[1] + e.at[1] - mark[1]]
        if (k === undefined) { for (const [n, r] of ponds.entries()) if (pointInRing(centroid(r), old)) ponds[n] = r.map(along); for (const h of halls) if (pointInRing(h.at, old)) h.at = along(h.at) }
      }
    } else if (e.do === 'set') {
      const odd = Object.keys(e.to).find(o => !green || !['green', 'name'].includes(o))
      if (odd) throw new EditError(green ? `Greenery has no property ${odd}. There are: green (${GREENS.map(([o]) => o).join(', ')}), name.` : 'A pond changes only its points and place.')
      const { name = greens[i]!.name, green: kind = greens[i]!.kind } = e.to
      greens[i] = { line: old, kind, ...(name ? { name } : {}) }
    }
    return { ...b, greens, ponds, ...(halls.length ? { halls } : {}) }
  }
  if (what === 'isle' || (e.do === 'add' && e.kind === 'isle')) {
    const old = what === 'isle' ? p.site.isles[i] ?? lost() : null, isles = [...(b.isles ?? [])], sea = (q: Pt) => p.site.grid.read(p.site.sea, q) < 0
    let to: Isle | null = null
    if (e.do === 'add') { limit(isles.length, MOST.isles, tr('islands##no more than')); if (!e.at) throw new EditError('A place is needed: at.'); to = { at: e.at, radius: Math.round(Math.max(sea(e.at) ? 60 : 75, 0.24 * p.site.R)), turn: Math.round(p.site.facing * 100) / 100 + (sea(e.at) ? 1.57 : 0) }; isles.push(to) }
    else if (e.do === 'move') { const held = placesOf(p).find(o => o.key === e.key)!.at; to = { ...isles[i]!, at: [old!.at[0] + e.at[0] - held[0], old!.at[1] + e.at[1] - held[1]] }; isles[i] = to }
    else if (e.do === 'set') { if (Object.keys(e.to).some(o => o !== 'radius')) throw new EditError('An island can change only radius.'); to = { ...isles[i]!, radius: e.to.radius ?? old!.radius }; isles[i] = to }
    else isles.splice(i, 1)
    const land = old && (old.river < 0 ? p.site.shores : p.site.parts), on = (q: Pt) => !!old && old.land >= 0 && land![p.site.grid.near(q)] === old.land
    const standing = (o: Place) => o.kind !== 'gate' && o.kind !== 'label' && o.kind !== 'river' && o.kind !== 'canal' && o.kind !== 'isle' && o.kind !== 'bridge' && o.kind !== 'street' && o.kind !== 'avenue' && o.kind !== 'outline' && o.kind !== 'square' && o.kind !== 'hall' && o.kind !== 'green' && o.kind !== 'pond' && o.kind !== 'marsh' && o.kind !== 'wharf' && o.kind !== 'mole' && o.kind !== 'ferry' && o.kind !== 'embankment' && o.kind !== 'dock' && o.kind !== 'mill' && o.kind !== 'quarry' && o.kind !== 'fort' && o.kind !== 'chain' && o.kind !== 'bailey' && o.kind !== 'suburb' && o.kind !== 'village' && o.kind !== 'hill' && !isLand(o.kind) && on(o.kind === 'quay' ? inland(p, o.at) : o.kind === 'citadel' ? centroid(o.line!) : o.at)
    if (!to) { const left = placesOf(p).filter(standing); if (left.length) throw new EditError(tr('On the island there are: {0}. Remove or move them first.', left.map(o => o.name).join(', '))) }
    const by: Pt = old && to ? [to.at![0] - old.at[0], to.at![1] - old.at[1]] : [0, 0], along = (q: Pt): Pt => [q[0] + by[0], q[1] + by[1]], next: Brief = { ...b, isles }
    return {
      ...next, bridges: b.bridges && bridgesBeside(p, readBrief(JSON.parse(JSON.stringify(next))), old, to, by),
      pins: pins.map(o => (o.at && o.what !== 'entry' && on(o.what === 'harbour' ? inland(p, o.at) : o.at) ? { ...o, at: along(o.at) } : o)), nuclei: nuclei.map(n => (n.at && on(n.at) ? { ...n, at: along(n.at) } : n)), hills: b.hills?.map(h => (on(h.at) ? { ...h, at: along(h.at) } : h)),
      castles: b.castles?.map((o): CastleWish => (on(centroid(o.line)) ? { ...o, line: o.line.map(along), ...(o.gate ? { gate: along(o.gate) } : {}), ...(o.walls ? { walls: o.walls.map(w => ({ line: w.line.map(along), ...(w.gate ? { gate: along(w.gate) } : {}) })) } : {}), ...(Array.isArray(o.towers) ? { towers: o.towers.map(along) } : {}) } : o)),
    }
  }
  /** Bridges stay on a river that moves and go away with one that is gone. Where a river comes to lie across a road, the road gets a bridge. */
  const carried = (gone = -1) => {
    const quiet = besideRivers(b, handles(p).filter(o => !o.canal), kin.filter(o => !o.canal), gone)
    if (!b.bridges) return quiet
    const byIsle = (q: Pt) => p.site.isles.some(o => dist(o.at, q) < 1.6 * o.radius + 40)
    const was = handles(p), out = b.bridges.flatMap((o): Crossing[] => {
      if (byIsle(o.at) || spotOn(p.site, o.at)?.river === -1) return [o]
      const near = was.map((r, n) => ({ n, d: dist(nearestOn(o.at, r.line), o.at) })).sort((x, y) => x.d - y.d)[0]; return !near || near.n === gone ? [] : [{ ...o, at: nearestOn(o.at, kin[near.n]!.line) }] })
    if (gone < 0) for (const r of rivers.filter(o => !o.canal || o.given)) for (const o of p.roads) if (isMain(o)) for (const h of crossings(o.line, r.line)) if (out.length < MOST.bridges && !byIsle(h.at) && p.site.grid.read(p.site.sea, h.at) > 0 && !out.some(q => dist(q.at, h.at) < 2 * APART)) out.push({ at: h.at })
    return { ...quiet, bridges: out }
  }
  /** Back into the brief. The natural river is written down only with a change of its own. */
  const water = (touched: Course) => ({ ...(touched.canal ? {} : { rivers: rivers.filter(o => !o.canal) }), canals: rivers.filter(o => o.canal).map(({ line, width, given }): Canal => ({ line, width, ...(given ? { given } : {}) })) })
  if (e.do === 'town' && e.to.spans !== undefined && !b.canals?.some(o => !o.given)) throw new EditError(b.canals?.length ? 'The bridges over the canals are set by hand already, the step does not act on them.' : 'The step of bridges is only for a town with canals.')
  if (e.do === 'town') return { ...b, ...e.to, ...(e.to.arms ? { arms: e.to.arms } : {}), ...(e.to.compact === undefined ? {} : regathered(p, b, { ...b, ...e.to })), ...(e.to.epochs ? { nuclei: (e.to.compact === undefined ? nuclei : regathered(p, b, { ...b, ...e.to }).nuclei!).map(n => ({ ...n, stage: Math.min(n.stage!, e.to.epochs!) })) } : {}) }
  if (e.do === 'move') {
    if (what === 'entry') pins[pinAt()] = must('entry', border(e.at))
    else if (pinned) pins[pinAt()] = must(what as Pinned, e.at)
    else if (what === 'nucleus') { const n = nucleusAt(); nuclei[n] = { ...nuclei[n]!, at: e.at } }
    else if (what === 'hill') hills[i] = { ...(hills[i] ?? lost()), at: e.at }
    else if (what === 'river') {
      const r = rivers[i] ?? lost()
      if (k !== undefined && k % 1 === 0.5 && r.line[k + 0.5]) { r.line.splice(k + 0.5, 0, e.at); return { ...b, ...water(r), ...carried() } }
      const old = k === undefined ? undefined : r.line[k]
      if (!old) lost()
      // Where two rivers meet they move together.
      for (const o of rivers) o.line = o.line.map((q, n) => (o === r ? n === k : (n === 0 || n === o.line.length - 1) && dist(q, old!) < 0.6 * Math.max(o.width, r.width) + 5) ? e.at : q)
      return { ...b, ...water(r), ...(r.canal && !b.rivers && riversOf(p).some((o, n) => o.line.some((q, j) => q !== rivers[n]!.line[j])) ? water({ ...r, canal: undefined } as Course) : {}), ...carried() }
    } else lost()
  }
  if (e.do === 'remove') {
    if (what === 'market') throw new EditError(tr('There is no city without the main market. It can be moved.'))
    if (what === 'entry' && pins.filter(o => o.what === 'entry').length < 2) throw new EditError(tr('At least one road in is needed.'))
    if (pinned) pins.splice(pinAt(), 1)
    else if (what === 'nucleus') nuclei.splice(nucleusAt(), 1)
    else if (what === 'hill') hills.splice(hills[i] ? i : lost(), 1)
    else if (what === 'river') { const [gone] = rivers.splice(rivers[i] ? i : lost(), 1); return { ...b, ...water(gone!), ...(b.isles ? { isles: b.isles.filter((_, n) => p.site.isles[n]!.river !== i) } : {}), ...carried(i) } }
    else lost()
  }
  if (e.do === 'set') {
    const { name, stage, share, open, radius, height, width, banks, long, turn, top, steep, rough } = e.to
    const only = (allowed: readonly string[]) => { const odd = Object.keys(e.to).find(o => !allowed.includes(o)); if (odd) throw new EditError(`The place “${e.key}” has no property ${odd}. There are: ${allowed.join(', ') || 'none'}.`) }
    if (what === 'market') { only(['name']); nuclei[0] = { ...nuclei[0]!, name } }
    else if (what === 'nucleus') { only(['name', 'stage', 'share', 'open']); const n = nucleusAt(), old = nuclei[n]!; nuclei[n] = { ...old, name: name ?? old.name, stage: stage ?? old.stage, share: share ?? old.share, open: open ?? old.open } }
    else if (what === 'hill') { only(HILL_SET); const { name: called = '', ...h } = hills[i] ?? lost(), said = (name ?? called).trim(), wide = long ?? h.long ?? 1, way = turn ?? h.turn; delete h.long; delete h.turn; hills[i] = shaped<Hill>({ ...h, ...(said ? { name: said } : {}), radius: radius ?? h.radius, height: height ?? h.height, ...(top ? { top } : {}), ...(steep === undefined ? {} : { steep }), ...(rough === undefined ? {} : { rough }), ...(wide > 1 ? { long: wide, ...(way ? { turn: way } : {}) } : {}) }) }
    else if (what === 'river') { only(rivers[i]?.canal ? ['width'] : ['width', 'banks']); const { banks: was, ...r } = rivers[i] ?? lost(), tall = banks ?? was ?? 0; rivers[i] = { ...r, width: width ?? r.width, ...(tall ? { banks: tall } : {}) }; return { ...b, ...water(r), ...carried() } }
    else { if (pinned) only([]); lost() }
  }
  if (e.do === 'add') {
    const { kind } = e, at = (): Pt => { if (!e.at) throw new EditError('A place is needed: at.'); return e.at }
    if (kind === 'canal') {
      if (!e.line || e.line.length < 2) throw new EditError('A canal needs at least two points: line.')
      const canals = b.canals ?? []
      limit(canals.length, MOST.canals, tr('canals##no more than'))
      return { ...b, canals: [...canals, { line: e.line, width: canals.at(-1)?.width ?? 16 }] }
    }
    if (kind === 'river') {
      if (!e.line || e.line.length < 2) throw new EditError('A river needs at least two points: line.')
      limit(riversOf(p).length, MOST.rivers, tr('rivers##no more than'))
      rivers.splice(riversOf(p).length, 0, { line: e.line, width: riversOf(p)[0]?.width ?? Math.round(Math.max(18, Math.min(90, 0.09 * p.site.ground))) })
      return { ...b, rivers, ...carried() }
    }
    if (kind === 'hill') { limit(hills.length, MOST.hills, tr('hills##no more than')); hills.push({ at: at(), radius: Math.round(0.4 * p.site.ground), height: Math.round(Math.max(8, Math.min(50, 0.08 * p.site.ground))) } satisfies Hill) }
    else if (kind === 'quay') pins.push(must('harbour', at()))
    else if (kind === 'keep') { if (b.castle) throw new EditError(tr('The city already has a castle. It can be moved.')); pins.push(must('castle', at())) }
    else if (kind === 'entry') { limit(pins.filter(o => o.what === 'entry').length, 6, tr('roads in##no more than')); pins.push(must('entry', border(at()))) }
    else if (kind !== 'bridge' && kind !== 'isle' && kind !== 'street' && kind !== 'avenue' && kind !== 'outline' && kind !== 'square' && kind !== 'hall' && kind !== 'green' && kind !== 'pond' && kind !== 'marsh' && kind !== 'wharf' && kind !== 'mole' && kind !== 'ferry' && kind !== 'embankment' && kind !== 'dock' && kind !== 'mill' && kind !== 'quarry' && kind !== 'fort' && kind !== 'chain' && kind !== 'citadel' && kind !== 'bailey' && kind !== 'suburb' && kind !== 'village' && kind !== 'label' && kind !== 'gate' && !isLand(kind) && NUCLEI.some(([o]) => o === kind)) { limit(nuclei.length, MOST.nuclei, tr('growth points##no more than')); nuclei.push({ kind, id: 1 + Math.max(...nuclei.map(n => n.id!)), at: at(), stage: kind === 'planned' ? b.epochs : Math.min(2, b.epochs), share: kind === 'abbey' ? 0.2 : 0.35 }) }
    else throw new EditError(`There is no kind “${String(kind)}”. There are: ${KINDS.join(', ')}.`)
  }
  const has = (w: Pinned) => pins.some(o => o.what === w)
  return { ...b, pins, nuclei, castle: has('castle') || !!b.castles?.length, harbour: has('harbour'), entries: Math.max(1, Math.min(6, pins.filter(o => o.what === 'entry').length)), ...(hills.length || b.hills ? { hills } : {}) }
}

/** Things that only a list of the brief knows about: an edit of one asks nothing of a plan built after the edits before it. */
const LISTED: readonly string[] = ['hall', 'square', 'green', 'pond', 'marsh', 'wharf', 'embankment', 'mole', 'dock', 'mill', 'quarry', 'fort', 'chain', 'avenue', 'outline', 'citadel', 'bailey', 'suburb', 'village', 'gate', 'label', 'way', ...LAND_KINDS] satisfies (PlaceKind | 'way')[]
/** The castle and the centres of a town whose land has become smaller or larger: they come nearer to the market or go away from it, over dry ground on their own bank. What stands on a hill, at a harbour or was drawn by hand keeps its place. Villages make way for a town that spreads. */
function regathered(p: Plan, was: Brief, now: Brief): Pick<Brief, 'pins' | 'nuclei' | 'villages'> {
  const { site, anchors: { market } } = p, { grid: g } = site, k = Math.sqrt(landFor(now) / landFor(was)), high = (q: Pt) => g.read(site.height, q), rise = Math.max(8, 0.06 * site.R)
  if (Math.abs(k - 1) < 0.02) return { pins: was.pins, nuclei: was.nuclei! }
  const forts = fortsOf(p), moved = (at: Pt, room: number, least: number): Pt => {
    const d = dist(at, market), far = Math.max(d * k, Math.min(d, least)), goal: Pt = d ? [market[0] + ((at[0] - market[0]) * far) / d, market[1] + ((at[1] - market[1]) * far) / d] : at
    if (high(at) - high(market) > rise) return at
    // Not all the way when water lies there.
    for (const t of [1, 0.75, 0.5, 0.25]) {
      const q: Pt = [at[0] + (goal[0] - at[0]) * t, at[1] + (goal[1] - at[1]) * t]
      if (Math.max(Math.abs(q[0]), Math.abs(q[1])) < g.half - room - 20 && site.parts[g.near(q)] === site.parts[g.near(at)] && shoreGap(site, q) > Math.min(room, shoreGap(site, at) - 2)) return q.map(v => Math.round(v * 10) / 10) as unknown as Pt
    }
    return at
  }
  const wall = castleRadius(now), apart = wall * 1.45 + Math.sqrt(marketArea(now)) * 0.8 + 6, from = p.anchors.castle?.at
  const grown = Math.sqrt((landFor(now) * 1e4) / Math.PI) - Math.sqrt((landFor(was) * 1e4) / Math.PI), roads = grown > 0 && was.villages ? p.roads.filter(isMain).flatMap(r => walkLine(r.line, 10)) : []
  // They go out along their own road.
  const villages = was.villages?.map(v => { const goal = dist(v.at, market) + grown + 20, at = grown > 0 ? roads.filter(q => dist(q, market) > goal && Math.max(Math.abs(q[0]), Math.abs(q[1])) < g.half - 90).sort((a, b) => dist(a, v.at) - dist(b, v.at))[0] : undefined; return at ? { ...v, at } : v })
  const pins = was.pins.map(o => (o.what === 'castle' && o.at ? { ...o, at: moved(o.at, wall + 8, apart) } : o)), to = pins.find(o => o.what === 'castle')?.at
  return { ...(villages ? { villages } : {}), pins, nuclei: was.nuclei!.map(n => (!n.at || n.kind === 'harbour' || n.kind === 'springs' || (n.kind !== 'castle' && forts.some(r => pointInRing(n.at!, r))) ? n
    // The suburb of the castle goes along with it.
    : n.kind === 'castle' && from && to ? { ...n, at: [n.at[0] + to[0] - from[0], n.at[1] + to[1] - from[1]] as Pt } : { ...n, at: moved(n.at, 30, 0) })) }
}

/** Whether an edit can be written down before the ones ahead of it are built. */
export function isSimple(e: Edit): boolean {
  if (e.do === 'town') return false
  if (e.do === 'add') return LISTED.includes(e.kind) && (e.kind !== 'outline' || !!e.line) && e.kind !== 'citadel' && e.kind !== 'bailey' && e.kind !== 'suburb'
  const [what, , k] = e.key.split(':')
  // A whole line moves by its mark, and the mark is on the plan.
  return LISTED.includes(what!) && (e.do !== 'move' || k !== undefined || what === 'hall' || what === 'dock' || what === 'mill' || what === 'quarry' || what === 'fort' || what === 'village' || what === 'label' || what === 'oxbow' || what === 'backwater')
}

/** The brief after an edit, not built yet. Checked like a brief from outside; empty fields are as good as none. */
export function written(p: Plan, e: Edit, before: Brief = settle(p)): Brief {
  try { return readBrief(JSON.parse(JSON.stringify(change(p, e, before)))) } catch (x) { throw x instanceof BriefError ? new EditError(x.message) : x }
}

/** Makes one edit. Either everything has its place afterwards, or an error says what does not, and the draft stays as it was. */
export const applyEdit = (p: Plan, e: Edit): Plan => rebuilt(p, written(p, e))

/** Builds the changed brief of a plan, if everything has its place in it. */
export function rebuilt(p: Plan, brief: Brief): Plan {
  const wide = Math.sqrt((landFor({ population: brief.population, ...(brief.compact ? { compact: true } : {}) }) * 1e4) / Math.PI) / p.site.ground
  // A town that huddled on its land may spread as far as the same people did before.
  if (wide > (p.brief.compact && !brief.compact && brief.population === p.brief.population ? 1.7 : 1.45)) throw new EditError(tr('This land has no room for so many people. A large city needs a new variant.'))
  const before = new Set(p.issues.map(describeIssue)), next = buildPlan(brief), bad = [...new Set(next.issues.filter(i => i.hard).map(describeIssue))].filter(t => !before.has(t))
  if (bad.length) throw new EditError(bad.join(' '))
  if (next.castle && areaOf(common([next.castle], [next.market])) > 1 && !(p.castle && areaOf(common([p.castle], [p.market])) > 1)) throw new EditError(tr('The castle and the market do not fit next to each other. Move them apart.'))
  return next
}
