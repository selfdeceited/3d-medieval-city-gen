import { tr } from '../core/lang.ts'
import { add, dist, lerp, lineDistance, pointInRing, scale, sub, unit, type Pt } from '../core/geom.ts'
import { Rng } from '../core/random.ts'
import { landFor, NUCLEI, PINNED, SHARE, sideAngle, type Brief, type NucleusKind, type NucleusWish, type Pin, type Pinned, type Size } from './brief.ts'
import { placeCastles, type Fortress } from './citadel.ts'
import { heartOf } from './districts.ts'
import { travel } from './field.ts'
import { inOpen } from './greens.ts'
import { crossings, inShape, walkLine } from './poly.ts'
import { APART, castleRadius, castleRoom, extents, glacis, hasQuay, isMinor, marshNear, NEAR, shoreGap, type Site } from './site.ts'
import { decksOf, linkLands, type Links } from './spans.ts'

/** A condition of the brief that could not be met. */
export interface Issue { what: Pinned | NucleusKind | 'bridge' | 'isle' | 'outline' | 'avenue' | 'square' | 'hall' | 'green' | 'pond' | 'oxbow' | 'backwater' | 'marsh' | 'wharf' | 'mole' | 'ferry' | 'embankment' | 'dock' | 'mill' | 'quarry' | 'fort' | 'chain' | 'moat' | 'suburb' | 'village'; reason: string; /** False for a wish. */ hard: boolean }
/** A place the town grows from. */
export interface Nucleus {
  kind: NucleusKind
  name: string
  at: Pt
  /** Stage of growth in which it appears, from 1. */
  stage: number
  share: number
  open: boolean
  /** The way to it from the main market goes over the sea. */
  overseas: boolean
  /** Does not change when other places come and go. */
  id: number
}
/** `out` points from the quay to open water. */
export interface Quay { at: Pt; out: Pt }
export interface Anchors {
  market: Pt
  castle: { at: Pt; radius: number } | null
  /** Those of the brief, with their walls; the first one is `castle`. */
  castles: Fortress[]
  /** The main one first. */
  harbours: Quay[]
  /** Places of growth; the first one is the main market. */
  nuclei: Nucleus[]
  /** Points on the border of the map where roads come in. */
  entries: Pt[]
  /** The main market and every place that only a boat reaches from it: parts of the town and landings. */
  roots: Nucleus[]
  links: Links
  issues: Issue[]
}

const turnBetween = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
const angle = ([x, y]: Pt) => Math.atan2(y, x)
/** Metres to the bank for something of its own size: the bank of a canal is a street, not a slope. */
const roomAt = (s: Site, p: Pt): number => Math.min(s.grid.read(s.sea, p), s.grid.read(s.stream, p), s.grid.read(s.canal, p) + 18)
export const riverGap = (s: Site, p: Pt): number => (s.rivers.length ? s.grid.read(s.bank, p) : Infinity)
const slopeAt = ({ grid: g, height }: Site, [x, y]: Pt): number => {
  const d = g.cell * 1.5, h = (a: number, b: number) => g.read(height, [x + a, y + b])
  return Math.hypot(h(d, 0) - h(-d, 0), h(0, d) - h(0, -d)) / (2 * d)
}
/** Metres of water on the straight way between two points; `field` tells which water counts. */
const waterBetween = (s: Site, a: Pt, b: Pt, field: Float32Array): number => { const n = Math.ceil(dist(a, b) / 12); let wet = 0; for (let i = 1; i < n; i++) if (s.grid.read(field, lerp(a, b, i / n)) < 0) wet += dist(a, b) / n; return wet }

export const marketArea = (s: Size): number => { const usual = Math.min(15000, 1600 + s.population * 0.42); return s.compact ? Math.max(700, Math.min(usual, 400 * landFor(s))) : usual }

/** Whether a point lies inside the given border of the town; without one any does. */
const within = ({ outline }: Brief) => (p: Pt): boolean => !outline || outline.some(r => pointInRing(p, r))
/** How far apart the parts of this town stand. It is a habit of the whole town: Tbilisi is tight in every direction, Copenhagen wide. */
const looseness = (b: Brief): number => new Rng(b.seed, 18).range(0.5, 1.6)

/** Whether a point lies in one of these castles or nearer to its wall than this. */
export const nearFort = (all: readonly { ring: readonly Pt[] }[], p: Pt, room: number): boolean => all.some(c => pointInRing(p, c.ring) || lineDistance(p, c.ring, true) < room)
/** Land that is no place for a part of the town, which needs so much room. */
const closed = (site: Site, brief: Brief, room: number): ((p: Pt) => boolean) => { const open = inOpen(brief), { gully, rough, marsh, grid } = site, wild = !rough.length ? open : (p: Pt) => open(p) || !!gully && grid.read(gully, p) < room || inShape(p, rough); return marsh.length ? p => wild(p) || marshNear(marsh, p, room) : wild }

/** Decides why the town stands here: the places everything else grows around. */
export function chooseAnchors(site: Site, brief: Brief): Anchors {
  const { grid: g, R, height, sea, cliff, land } = site, issues: Issue[] = [...site.lost.map((reason): Issue => ({ what: 'isle', reason, hard: true })), ...site.stray.map((reason): Issue => ({ what: 'backwater', reason, hard: true }))], r = new Rng(brief.seed, 2)
  const pinsOf = (what: Pinned) => brief.pins.filter(p => p.what === what && p.strength !== 'free')
  const fail = (p: Pin, reason: string) => issues.push({ what: p.what, reason, hard: p.strength === 'must' })
  const mine = within(brief), cells: Pt[] = []
  if (brief.outline && Math.max(...brief.outline.flat().map(p => Math.max(Math.abs(p[0]), Math.abs(p[1])))) > g.half - 3 * g.cell) issues.push({ what: 'outline', reason: tr('it runs over the edge of the map and is cut off there.'), hard: true })
  for (let y = -1.1 * R; y <= 1.1 * R; y += R / 22) for (let x = -1.1 * R; x <= 1.1 * R; x += R / 22) cells.push([x, y])
  const jitter = cells.map(() => r.next()), near = cells.length, wider = new Rng(brief.seed, 19)
  // Over a wide river the heights begin far from the market.
  if (land.relief === 'heights') for (let y = -1.6 * R; y <= 1.6 * R; y += R / 16) for (let x = -1.6 * R; x <= 1.6 * R; x += R / 16) if (Math.max(Math.abs(x), Math.abs(y)) > 1.1 * R) { cells.push([x, y]); jitter.push(wider.next()) }
  /** The best cell; a pinned point wins, a pinned side leaves only its sector. */
  const pick = (what: 'market' | 'castle', from: Pt, room: number, score: (p: Pt) => number): Pt | null => {
    const pin = pinsOf(what)[0] ?? (what === 'market' && brief.squares ? { what, at: heartOf([brief.squares[0]!]), strength: 'should' } as Pin : undefined), half = g.half - room
    if (pin?.at) {
      const p = pin.at
      if (Math.abs(p[0]) > half || Math.abs(p[1]) > half) fail(pin, tr('the place is beyond the edge of the map.'))
      else if (g.read(sea, p) < 0 || riverGap(site, p) < 0) fail(pin, tr('there is water.'))
      else if (what === 'market' && roomAt(site, p) < (brief.squares?.some(r => pointInRing(p, r)) ? 12 : room)) fail(pin, tr('the water is less than {0} m away, the square does not fit.', Math.round(room)))
      else if (what === 'market' && !mine(p)) fail(pin, tr('the place is outside the border of the city.'))
      else return p
    }
    const shut = closed(site, brief, what === 'market' ? NEAR.market : castleRoom(brief))
    let best: Pt | null = null, top = -Infinity
    cells.forEach((p, i) => {
      if (pin?.side && (dist(p, from) < 0.12 * R || turnBetween(angle(sub(p, from)), sideAngle(pin.side)) > 0.62)) return
      const s = score(p) + jitter[i]! * 0.12 - (mine(p) ? 0 : 50) - (shut(p) ? 20 : 0)
      if (s > top) { top = s; best = p }
    })
    if (!best && pin?.side) { fail(pin, tr('there is no suitable land on this side.')); cells.forEach((p, i) => { const s = score(p) + jitter[i]! * 0.12; if (s > top) { top = s; best = p } }) }
    return best
  }

  const drawn = placeCastles(site, brief.castles ?? [], issues)
  const off = r.range(0.05, 0.4), isleAt = (p: Pt) => site.isles.find(o => o.land >= 0 && (o.river < 0 ? site.shores : site.parts)[g.near(p)] === o.land)
  const market = pick('market', [0, 0], 45, p => {
    const d = Math.hypot(...p) / R, shore = g.read(sea, p), bank = Math.min(site.rivers.length ? g.read(site.stream, p) : Infinity, g.read(site.canal, p) + 22)
    if (d > 0.75 || shore < 60 || bank < 50 || nearFort(drawn, p, 60)) return -Infinity
    const isle = site.isles.length ? isleAt(p) : undefined
    // Only a town made for an island begins on it.
    if (isle && (isle.castle || !(isle.river < 0 ? land.sea === 'isle' : land.river === 'isle'))) return -Infinity
    // The market is rarely in the very middle. Where ridges meet, it lies on the saddle.
    return -0.9 * Math.max(0, d - off) - 7 * slopeAt(site, p) - Math.max(0, bank < 1e4 && land.river !== 'loop' && land.river !== 'fork' ? bank / R - 0.35 : 0) - (land.relief === 'ridge' ? 1.6 * d : 0) + (isle ? 3 : 0)
      // On a peninsula people settle at its end, where the harbour and the defence are.
      // A port trades at its shore.
      - (brief.harbour && land.sea !== 'none' ? 1.2 * Math.max(0, shore / R - 0.45) : 0)
      + (land.sea === 'horn' ? (0.6 * (p[0] * Math.cos(site.facing) + p[1] * Math.sin(site.facing))) / R : 0)
  }) ?? [0, 0]
  const shore = site.shores[g.near(market)]!, side = site.parts[g.near(market)]!

  const castles = drawn.filter(c => { const bad = nearFort([c], market, 0.5 * Math.sqrt(marketArea(brief)) + 8); if (bad) issues.push({ what: 'castle', reason: tr('the market is in this place.'), hard: true }); return !bad })
  let castle: Anchors['castle'] = castles[0] ? { at: castles[0].at, radius: castles[0].radius } : null
  if (brief.castle && !brief.castles) {
    const radius = castleRadius(brief), room = radius * 0.8
    const free = cells.slice(0, near).filter(p => g.read(sea, p) > room && riverGap(site, p) > room), hs = free.map(p => g.read(height, p)), low = Math.min(...hs), span = Math.max(6, Math.max(...hs) - low)
    // Never on top of the market, even in a village.
    const apart = radius * 1.45 + Math.sqrt(marketArea(brief)) * 0.8, most = Math.max((land.relief === 'heights' ? 1.6 : 1.2) * R, apart * 1.3)
    // Below a long slope the castle takes its first spur, not the plateau far above.
    const slope = land.relief === 'slope' || land.relief === 'bowl' || land.relief === 'range', usual = slope ? 0.5 : Math.max(0.4, Math.min(1.15, 0.72 * looseness(brief)))
    // Over the river stands only a castle on the heights there; elsewhere it guards the bank of its town.
    const same = (p: Pt) => land.relief === 'heights' || !site.rivers.some(o => !o.canal && !isMinor(o) && crossings([p, market], o.line).length)
    const own = site.isles.find(o => o.castle && o.land >= 0), at = own && !pinsOf('castle')[0]?.at ? own.at : pick('castle', market, 20, p => {
      if (site.isles.some(o => o.river < 0 && o.land >= 0 && o.land === site.shores[g.near(p)] && o.land !== shore)) return -Infinity
      const d = dist(p, market) / R, edge = g.read(sea, p) - radius * g.read(cliff, p)
      if (d < 0.3 || d * R < apart || d * R > most || edge < room * 0.7 || riverGap(site, p) < room || site.shores[g.near(p)] !== shore || waterBetween(site, p, market, sea) > 40) return -Infinity
      // High, near the edge of a cliff, and not in the middle of the town.
      return ((slope ? 0.9 : 1.5) * (g.read(height, p) - low)) / span + 0.7 * g.read(cliff, p) * Math.exp(-Math.max(0, edge - radius) / 60) - (slope ? 1.8 : 0.8) * Math.abs(d - usual) - 1.5 * Math.max(0, slopeAt(site, p) - 0.16) - (same(p) ? 0 : 1.5)
    })
    // On an island of its own it takes no more than there is.
    if (at) castle = { at, radius: site.isles.length && isleAt(at) && isleAt(at) !== isleAt(market) ? Math.max(18, Math.min(radius, (shoreGap(site, at) - 10) / 1.3)) : radius }
  }

  const harbours: Quay[] = [], asked = pinsOf('harbour')
  if (brief.harbour || asked.length) {
    const quays: { at: Pt; out: Pt; score: number }[] = []
    const gap = (x: number, y: number) => shoreGap(site, [x, y])
    if (hasQuay(site)) for (const ring of site.water) for (const p of walkLine([...ring, ring[0]!], 24)) {
      if (g.read(site.canal, p) < 12) continue
      if ((dist(p, market) > 1.3 * R && !asked.some(o => o.at)) || Math.max(Math.abs(p[0]), Math.abs(p[1])) > g.half - 30) continue
      const d = 12, out = unit([gap(p[0] - d, p[1]) - gap(p[0] + d, p[1]), gap(p[0], p[1] - d) - gap(p[0], p[1] + d)]), dry = add(p, scale(out, -20)), marine = g.read(sea, p) < 25
      // The very corner between the river and the sea is no quay.
      if (g.read(sea, p) < 70 && site.streams.length && g.read(site.stream, p) < 50) continue
      if (!asked.length && site.parts[g.near(dry)] !== side) continue
      if (marshNear(site.marsh, p, NEAR.harbour)) continue
      let sheltered = 0
      const ray = 0.9 * R, n = 14
      if (marine) for (let i = 0; i < n; i++) { const a = angle(out) + ((i + 0.5) / n - 0.5) * Math.PI; for (let t = 30; t < ray; t += 25) if (g.read(sea, add(p, [Math.cos(a) * t, Math.sin(a) * t])) > 4) { sheltered += 1 / n; break } }
      if (castles.length ? nearFort(castles, p, 26) : castle && dist(p, castle.at) / castle.radius < 1.8) continue
      quays.push({ at: p, out, score: (marine ? 0.15 : 0) + 0.9 * sheltered - (1.1 * dist(p, market)) / R - 1.6 * g.read(cliff, p) + r.next() * 0.1 })
    }
    for (const pin of asked.length ? asked : [undefined]) {
    let fit = [...quays]
    if (pin?.at) {
      fit = quays.filter(q => dist(q.at, pin.at!) < 130).sort((a, b) => dist(a.at, pin.at!) - dist(b.at, pin.at!)).slice(0, 1)
      if (!fit.length) fail(pin, tr('there is no shore nearby, the water is more than 130 m away.'))
    } else if (pin?.side) {
      fit = quays.filter(q => dist(q.at, market) <= 1.3 * R && turnBetween(angle(sub(q.at, market)), sideAngle(pin.side!)) < 0.62)
      if (!fit.length) fail(pin, tr('there is no shore on this side of the market.'))
    } else if (!quays.length && hasQuay(site)) issues.push({ what: 'harbour', reason: tr('no gentle shore was found near the city.'), hard: false })
    const best = fit.sort((a, b) => b.score - a.score)[0]
    if (best && harbours.some(h => dist(h.at, best.at) < 90)) fail(pin!, tr('too close to another harbour.'))
    else if (best) harbours.push({ at: best.at, out: best.out })
    }
  }

  const nuclei = chooseNuclei(site, brief, { market, castle, castles, harbours }, issues)
  const links = linkLands(site, market, nuclei.map(n => n.at), [...(castle ? [castle.at] : []), ...harbours.map(h => add(h.at, scale(h.out, -14)))], harbours.map(h => ({ at: h.at, room: 80 })), brief.bridges), tied = (p: Pt) => links.group[site.shores[g.near(p)]!] === links.group[shore]
  if (links.spots.length) for (const n of nuclei) if (site.shores[g.near(n.at)] !== shore) n.overseas = !tied(n.at)
  const roots: Nucleus[] = [...nuclei.filter((n, i) => !i || n.overseas), ...links.docks.map((at, i): Nucleus => ({ kind: 'harbour', name: tr('Ferry crossing'), at, stage: 1, share: 0, open: true, overseas: true, id: -1 - i }))]

  // Roads come from the land border, as far from each other as they can.
  const edge: { p: Pt; a: number; s: number }[] = [], e = g.half - g.cell
  for (let t = -0.94; t < 1; t += 0.06) for (const p of [[e, t * e], [-e, t * e], [t * e, e], [t * e, -e]] as Pt[]) if (g.read(sea, p) > 60 && riverGap(site, p) > 60) edge.push({ p, a: angle(sub(p, market)), s: r.next() - (site.bog?.[g.near(p)] ? 0.8 : 0) })
  // A cape may leave some of the border out of reach.
  const decks = links.spots.length ? decksOf(site, links.spots) : null, reach = travel(g, roots.map(n => [g.near(n.at), 0] as const), (_, to, l) => (sea[to]! < 8 && !(decks && decks[to]! >= 0) ? Infinity : l)).cost, open = edge.filter(o => reach[g.near(o.p)]! < Infinity)
  const wanted = brief.entries ?? (brief.population < 1500 ? 2 : brief.population < 7000 ? 3 : brief.population < 20000 ? 4 : 5), entries: Pt[] = [], used: number[] = []
  const take = (o: { p: Pt; a: number }) => { entries.push(o.p); used.push(o.a) }
  // Over a marsh every road is a causeway, and those are few: a main street drawn out to the edge of the map is one of them.
  const ways = site.bog ? (brief.avenues ?? []).flatMap(a => [a.line[0]!, a.line.at(-1)!]).filter(p => Math.max(Math.abs(p[0]), Math.abs(p[1])) > g.half - 60) : [], few = !!site.bog && open.filter(o => site.bog![g.near(o.p)]).length > 0.6 * open.length
  const enough = (few && brief.entries === undefined ? Math.min(wanted, 2) : wanted) - ways.length
  used.push(...ways.map(p => angle(sub(p, market))))
  for (const p of pinsOf('entry')) {
    const goal = p.side ? sideAngle(p.side) : angle(sub(p.at!, market)), near = open.filter(o => turnBetween(o.a, goal) < 0.45).sort((a, b) => turnBetween(a.a, goal) - turnBetween(b.a, goal))[0]
    if (near) take(near); else fail(p, tr('there is no way to the city by land from this side.'))
  }
  while (entries.length < enough) {
    const gap = (o: { a: number }) => Math.min(Math.PI, ...used.map(a => turnBetween(o.a, a))), best = open.map(o => ({ o, s: Math.min(gap(o), 1.9) + o.s * 1.1 })).filter(({ o }) => gap(o) > 0.5).sort((a, b) => b.s - a.s)[0]
    if (!best) break
    take(best.o)
  }
  // Every part has its own way inland.
  for (const n of roots) {
    if ([...entries, ...ways].some(p => rootOf(site, links, roots, [Math.max(-e, Math.min(e, p[0])), Math.max(-e, Math.min(e, p[1]))]) === n)) continue
    const own = open.filter(o => rootOf(site, links, roots, o.p) === n).sort((a, b) => dist(a.p, n.at) - a.s * R - dist(b.p, n.at) + b.s * R)[0]
    if (own) take(own)
  }
  return { market, castle, castles, harbours, nuclei, entries, roots, links, issues }
}

/** The part of the town a road from this point leads to: the nearest one that needs no boat. */
export function rootOf(site: Site, { group }: Links, roots: readonly Nucleus[], p: Pt): Nucleus | undefined {
  const { grid: g, shores } = site, of = (q: Pt) => group[shores[g.near(q)]!]
  return roots.filter(n => of(n.at) === of(p)).map(n => ({ n, d: dist(n.at, p) + 1.5 * waterBetween(site, n.at, p, site.sea) })).sort((a, b) => a.d - b.d)[0]?.n
}


/** What the land and the age of the town suggest, the most telling first. */
function suggest({ land, R, rivers }: Site, brief: Brief, castleFar: number, harbourFar: number): NucleusWish[] {
  const r = new Rng(brief.seed, 14), out: NucleusWish[] = [], big = brief.population >= 4000, late = Math.min(2, brief.epochs), some = brief.centres !== undefined
  const wide = rivers.some(o => !o.canal && !isMinor(o) && o.width > 0.2 * R)
  if (wide || land.sea === 'strait' || land.sea === 'horn') out.push({ kind: 'colony', across: true, share: wide ? r.range(0.35, 0.8) : r.range(0.25, 0.45), stage: r.chance(0.5) ? 1 : late })
  if (land.sea === 'horn') out.push({ kind: 'colony', across: true, share: r.range(0.18, 0.35), stage: late })
  // From an island in a river the town steps over to both banks.
  if (land.river === 'isle' && !wide && brief.population >= 1500) out.push({ kind: 'colony', across: true, share: r.range(0.5, 1), stage: r.chance(0.4) ? 1 : late }, ...(brief.population >= 4000 ? [{ kind: 'colony', across: true, share: r.range(0.35, 0.8), stage: late } as const] : []))
  if (land.springs) out.push({ kind: 'springs' })
  if (castleFar > (some ? 0.45 : 0.72) && (big || some)) out.push({ kind: 'castle' })
  if (harbourFar > (some ? 0.35 : 0.55) && (big || some)) out.push({ kind: 'harbour', stage: late })
  if (brief.epochs > 1 && (some || (big && r.chance(0.35)))) out.push({ kind: 'abbey', stage: 1 })
  if (brief.epochs > 1 && (some || (brief.population > 7000 && r.chance(0.35)))) out.push({ kind: 'planned', stage: brief.epochs })
  if (some) out.push({ kind: 'abbey', stage: late }, { kind: 'planned', stage: brief.epochs }, { kind: 'abbey', stage: brief.epochs })
  return some ? out.slice(0, brief.centres! - 1) : out
}

function chooseNuclei(site: Site, brief: Brief, { market, castle, castles, harbours }: Pick<Anchors, 'market' | 'castle' | 'castles' | 'harbours'>, issues: Issue[]): Nucleus[] {
  const harbour = harbours[0]
  const { grid: g, R, height, sea, shores } = site, r = new Rng(brief.seed, 15), out: Nucleus[] = []
  const wishes = brief.nuclei?.slice(1) ?? suggest(site, brief, castle ? dist(castle.at, market) / R : 0, harbour ? dist(harbour.at, market) / R : 0), main = brief.nuclei?.[0]
  // Around a cape or a bay one can walk; only a strait or an inlet needs a boat.
  const straits = site.land.sea === 'strait' || site.land.sea === 'horn'
  const loose = looseness(brief), put = (w: NucleusWish, at: Pt) => out.push({ kind: w.kind, name: w.name ?? NUCLEI.find(([k]) => k === w.kind)![1], at, stage: Math.min(brief.epochs, w.stage ?? (w.kind === 'planned' ? brief.epochs : 1)), share: w.share ?? SHARE[w.kind], open: w.open ?? false, overseas: out.length > 0 && (shores[g.near(at)] !== shores[g.near(market)] || (straits && waterBetween(site, at, market, sea) > 40)), id: w.id ?? out.length })
  put({ stage: 1, ...main, kind: 'market' }, market)
  const mine = within(brief), shut = closed(site, brief, NEAR.nucleus), near = extents(brief).reduce((a, b) => a + b), cells: Pt[] = [], half = Math.min(g.half - 60, Math.max(2.7, (APART[1] + 0.2) * near) * R)
  for (let y = -half; y <= half; y += R / 18) for (let x = -half; x <= half; x += R / 18) if (roomAt(site, [x, y]) > 40 && mine([x, y]) && !shut([x, y])) cells.push([x, y])
  const jitter = cells.map(() => r.next()), wetSea = cells.map(p => waterBetween(site, p, market, sea)), arms = site.rivers.filter(o => !isMinor(o)).length > site.courses.length, part = site.parts[g.near(market)], over = cells.map((p, i) => wetSea[i]! > 40 || (arms ? site.parts[g.near(p)] !== part : site.rivers.reduce((s, o) => s + (o.canal || isMinor(o) ? 0 : crossings([p, market], o.line).length), 0) % 2 === 1))
  const high = (p: Pt) => Math.max(...[0, 1, 2, 3, 4, 5, 6, 7].map(k => g.read(height, add(p, [Math.cos((k * Math.PI) / 4) * 0.25 * R, Math.sin((k * Math.PI) / 4) * 0.25 * R])))) - g.read(height, p)
  const top0 = site.land.relief === 'ridge' ? Math.max(1, ...cells.map(p => g.read(height, p))) : 1
  for (const w of wishes) {
    const wanted = !!brief.nuclei, refuse = (reason: string) => { if (wanted) issues.push({ what: w.kind, reason, hard: true }) }
    if (w.at) { if (Math.max(Math.abs(w.at[0]), Math.abs(w.at[1])) > g.half - 60) refuse(tr('the place is beyond the edge of the map.')); else if (roomAt(site, w.at) < 25) refuse(tr('there is water or the very shore.')); else if (!mine(w.at)) refuse(tr('the place is outside the border of the city.')); else put(w, w.at); continue }
    // Second centres stand anywhere from next door, like the baths of Tbilisi, to the far end of the town, like Vyšehrad.
    const far = 0.36, rim = r.range(0.6, 1.2) * loose, chance = r.next(), away = Math.max(1.6 + 0.8 * chance, (APART[0] + (APART[1] - APART[0]) * chance) * near)
    let best: Pt | null = null, top = -Infinity
    // When the asked side is full, its neighbours will do.
    for (const sector of [0.7, 1.25]) if (!best) cells.forEach((p, i) => {
      const d = dist(p, market) / R, gap = shoreGap(site, p)
      if (!w.apart && d > 1.85) return
      if (d < (w.apart ? Math.max(1.4, 0.95 * APART[0] * near) : far) || out.some(o => dist(o.at, p) < 0.34 * R) || (castles.length ? nearFort(castles, p, glacis(brief) + 22) : castle && dist(castle.at, p) < castle.radius * 1.2 + glacis(brief) + 22)) return
      if (w.side && turnBetween(angle(sub(p, market)), sideAngle(w.side)) > sector) return
      if (w.across !== undefined && w.across !== over[i]) return
      if (wetSea[i]! > 40 && !straits && !(w.across && site.isles.length)) return
      if (w.across === undefined && (wetSea[i]! > 40 || (w.kind !== 'castle' && site.land.river !== 'stream' && over[i]))) return
      const slope = slopeAt(site, p)
      let s = -3 * slope + 0.15 * jitter[i]! + (site.land.relief === 'ridge' ? (2.5 * g.read(height, p)) / top0 : 0)
      if (w.apart) s -= 1.6 * Math.abs(d - away) + 0.4 * jitter[i]!
      else if (w.kind === 'castle') { if (!castle) return; s -= (3 * dist(castle.at, p)) / R + (0.6 * d) }
      else if (w.kind === 'harbour') { if (!harbour) return; s -= (3 * dist(harbour.at, p)) / R }
      else if (w.kind === 'springs') s += 2.2 * Math.min(0.25, high(p) / R) * 4 - 0.6 * Math.abs(d - rim * 0.6) - (gap < 1e4 ? 1.2 * Math.max(0, gap / R - 0.2) : 0)
      else if (w.kind === 'colony') s -= 1.3 * Math.max(0, d - 0.7 * rim) + 0.8 * Math.max(0, gap / R - 0.25) + (out.some(o => o.kind === 'colony' && (dist(o.at, p) < 0.9 * R || (arms ? site.parts[g.near(o.at)] === site.parts[g.near(p)] : shores[g.near(o.at)] === shores[g.near(p)]))) ? 0.9 : 0)
      else if (w.kind === 'abbey') s -= 1.6 * Math.abs(d - rim) - 0.8 * jitter[i]!
      else s -= 1.6 * Math.abs(d - rim) + 5 * slope - 0.8 * jitter[i]!
      if (s > top) { top = s; best = p }
    })
    if (best) put(w, best)
    else refuse(w.kind === 'castle' && !castle ? tr('the conditions have no castle.') : w.kind === 'harbour' && !harbour ? tr('the city has no harbour.') : w.across ? tr('there is no suitable place across the water.') : tr('no suitable place was found.'))
  }
  return out
}

const NAMES: Record<string, string> = { ...PINNED, bridge: tr('bridge'), isle: tr('island'), outline: tr('border'), avenue: tr('main street'), square: tr('square'), hall: tr('building'), green: tr('greenery'), pond: tr('pond'), oxbow: tr('oxbow lake'), backwater: tr('backwater'), marsh: tr('marsh'), wharf: tr('jetties'), quarry: tr('quarry'), mole: tr('breakwater'), ferry: tr('ferry'), embankment: tr('quay'), dock: tr('shipyard'), mill: tr('mill'), fort: tr('fort'), chain: tr('chain'), moat: tr('moat'), suburb: tr('suburb'), village: tr('village'), ...Object.fromEntries(NUCLEI.filter(([k]) => !(k in PINNED))) }
export const describeIssue = (i: Issue): string => `${NAMES[i.what]![0]!.toUpperCase()}${NAMES[i.what]!.slice(1)}: ${i.reason}`
