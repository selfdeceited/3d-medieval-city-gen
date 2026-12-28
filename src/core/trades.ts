import { tr } from './lang.ts'
import type { Building, BuildingRole, City } from './city.ts'
import { dist, lineDistance, segmentDistance, type Pt } from './geom.ts'
import type { StyleOptions } from './options.ts'
import { hash, Rng } from './random.ts'
import type { Ward } from './wards.ts'

export type Workshop = 'smithy' | 'carpenter' | 'pottery' | 'weaver' | 'tannery' | 'brewery' | 'mill'
export type Shop = 'bakery' | 'butcher' | 'grocer' | 'tailor' | 'apothecary'
export type Civic = 'townhall' | 'hospital' | 'school' | 'watch' | 'stable' | 'warehouse' | 'bathhouse' | 'tavern'
export type Trade = Workshop | Shop | Civic
/** What a building is used for. Landmarks come from the map, trades are assigned here. */
export type Kind = BuildingRole | Trade
export type KindGroup = 'home' | 'workshop' | 'shop' | 'civic' | 'landmark'

export const KINDS: Record<Kind, { title: string; group: KindGroup }> = {
  house: { title: tr('Dwelling'), group: 'home' },
  smithy: { title: tr('Smithy'), group: 'workshop' }, carpenter: { title: tr('Carpentry'), group: 'workshop' }, pottery: { title: tr('Pottery'), group: 'workshop' },
  weaver: { title: tr('Weaver and dyer'), group: 'workshop' }, tannery: { title: tr('Tannery'), group: 'workshop' }, brewery: { title: tr('Brewery'), group: 'workshop' }, mill: { title: tr('Mill'), group: 'workshop' },
  bakery: { title: tr('Bakery'), group: 'shop' }, butcher: { title: tr('Butcher'), group: 'shop' }, grocer: { title: tr('Grocer'), group: 'shop' },
  tailor: { title: tr('Tailor'), group: 'shop' }, apothecary: { title: tr('Apothecary'), group: 'shop' },
  townhall: { title: tr('Town hall'), group: 'civic' }, hospital: { title: tr('Hospital'), group: 'civic' }, school: { title: tr('School'), group: 'civic' }, watch: { title: tr('Guardhouse'), group: 'civic' },
  stable: { title: tr('Stables'), group: 'civic' }, warehouse: { title: tr('Warehouse'), group: 'civic' }, bathhouse: { title: tr('Bathhouse'), group: 'civic' }, tavern: { title: tr('Tavern'), group: 'civic' },
  church: { title: tr('Parish church'), group: 'landmark' }, cathedral: { title: tr('Cathedral'), group: 'landmark' }, castle: { title: tr('Castle'), group: 'landmark' },
}
export const GROUP_TITLES: Record<KindGroup, string> = { home: tr('Homes'), workshop: tr('Workshops'), shop: tr('Shops'), civic: tr('Public buildings'), landmark: tr('Castle and temples') }
export const isKind = (v: unknown): v is Kind => typeof v === 'string' && Object.hasOwn(KINDS, v)
export const isLandmark = (k: Kind): k is Exclude<BuildingRole, 'house'> => KINDS[k].group === 'landmark'

/** What the map says about a plot. Independent of all options. */
interface Plot {
  h: Building
  /** Area relative to the median house. */
  size: number
  /** Width of the street in front of the best wall, and the length of that wall. */
  street: number
  front: number
  gate: number
  water: number
  /** Distance to the main square. */
  square: number
  /** Radius of the free circle in the middle of the plot. */
  room: number
}

const cache = new WeakMap<City, Plot[]>()

/** Bigger maps have more gates and rivers, but every distance here only matters up close. */
function plotsOf(city: City): Plot[] {
  const known = cache.get(city)
  if (known) return known
  // A house keeps its trade wherever the user puts it or its neighbours.
  const all = city.houses.map(h => h.was ?? h), areas = city.buildings.length ? all.map(h => h.area).sort((a, b) => a - b) : [1], median = areas[areas.length >> 1] ?? 1
  const gates = city.circuits.filter(c => c.role === 'city').flatMap(c => c.gates.map(g => g.pos))
  const plots = all.filter(h => h.role === 'house' && !h.poor).map((h): Plot => {
    let street = 0, front = 0
    // Our own maps know the street walls; a house without one stands in a yard and has nothing to sell.
    const known = h.edges.findIndex(e => e.street)
    if (known >= 0) { street = h.edges[known]!.clearance; front = dist(h.ring[known]!, h.ring[(known + 1) % h.ring.length]!) } else if (!city.given) h.edges.forEach((e, i) => {
      const l = dist(h.ring[i]!, h.ring[(i + 1) % h.ring.length]!)
      if (l > 3 && e.clearance + Math.min(l, 12) * 0.05 > street + Math.min(front, 12) * 0.05) { street = e.clearance; front = l }
    })
    const near = (lines: number[]) => Math.min(1e3, ...lines)
    return {
      h, size: h.area / median, street, front,
      gate: near(gates.map(g => dist(g, h.centre))),
      water: near([...city.rivers.map(r => lineDistance(h.centre, r.pts) - r.width / 2), ...city.water.map(w => lineDistance(h.centre, w, true))]),
      square: dist(h.centre, city.centre),
      room: h.ring.reduce((m, p, i) => Math.min(m, segmentDistance(h.centre, p, h.ring[(i + 1) % h.ring.length]!)), Infinity),
    }
  })
  cache.set(city, plots)
  return plots
}

/** Kinds that need the best plot in town rather than any plot. */
interface CivicRule {
  kind: Civic | 'mill'
  /** Number for a town of n houses with g gates. */
  count: (n: number, g: number) => number
  /** Metres kept between two of a kind. */
  apart: number
  /** Higher is better; -Infinity rules the plot out. */
  fit: (p: Plot) => number
}
const no = -Infinity
const per = (each: number, from: number) => (n: number) => (n < from ? 0 : Math.max(1, Math.round(n / each)))
const roomy = (p: Plot, want: number) => -Math.abs(Math.log2(p.size / want))

// Pickier kinds choose first.
const CIVIC: readonly CivicRule[] = [
  { kind: 'townhall', count: n => (n < 90 ? 0 : 1), apart: 0, fit: p => (p.front < 7 || p.street < 2.5 || p.room < 3 ? no : -p.square / 25 + roomy(p, 1.9)) },
  { kind: 'hospital', count: per(900, 100), apart: 250, fit: p => (p.front < 7 || p.street < 2 || p.room < 3 ? no : roomy(p, 2) * 1.5 - Math.abs(p.h.centrality - 0.45)) },
  { kind: 'school', count: per(600, 60), apart: 200, fit: p => (p.front < 6 || p.street < 2 || p.room < 2.6 ? no : roomy(p, 1.6) * 1.5 - Math.abs(p.h.centrality - 0.55)) },
  { kind: 'watch', count: (_, g) => g, apart: 60, fit: p => (p.street < 2 || p.room < 2.4 || p.gate > 90 ? no : -p.gate / 12 + (p.h.district >= 0 ? 1 : 0)) },
  { kind: 'stable', count: (n, g) => Math.max(g, n < 25 ? 0 : 1), apart: 45, fit: p => (p.front < 6 || p.street < 2.5 ? no : -Math.min(p.gate, 200) / 25 + roomy(p, 1.2) + (p.h.district < 0 ? 0.6 : 0)) },
  { kind: 'warehouse', count: per(140, 100), apart: 35, fit: p => (p.front < 5 || p.street < 2.5 ? no : -Math.min(p.water, p.gate * 1.5, 200) / 30 + roomy(p, 1.5)) },
  { kind: 'bathhouse', count: per(700, 180), apart: 250, fit: p => (p.front < 6 || p.street < 2 || p.room < 3.4 ? no : roomy(p, 1.5) - Math.min(p.water, 200) / 120) },
  // A mill needs open wind; it belongs to the workshops, so their share switches it off.
  { kind: 'mill', count: per(350, 20), apart: 120, fit: p => (p.room < 2.9 || p.front < 4 ? no : -p.h.centrality * 5 + (p.h.district < 0 ? 0.7 : 0) + Math.min(p.street, 12) / 12) },
  { kind: 'tavern', count: per(65, 12), apart: 55, fit: p => (p.front < 5 || p.street < 2.5 ? no : p.street / 8 + p.h.centrality + roomy(p, 1.4) * 0.7 - Math.min(p.gate, 80) / 160) },
]

const WORKSHOPS: Record<Exclude<Workshop, 'mill'>, (p: Plot) => number> = {
  smithy: p => 1 + (p.gate < 70 ? 2 : 0),
  carpenter: () => 1.1,
  pottery: p => (p.room < 2.8 ? 0 : 1.3 - p.h.centrality),
  weaver: p => (p.water < 60 ? 2 : 1),
  tannery: p => (p.h.centrality > 0.5 ? 0 : p.water < 60 ? 3 : 0.8),
  brewery: p => (p.size > 1 ? 1 : 0.4),
}
const SHOPS: Record<Shop, (p: Plot) => number> = { bakery: () => 1.2, butcher: () => 0.9, grocer: () => 1.2, tailor: p => 0.6 + p.h.centrality, apothecary: p => 0.35 + p.h.centrality * 0.5 }

export type TradeShares = StyleOptions['trades']
export interface DistrictTrades { workshops: number; shops: number; ward: Ward }

/** Where the public buildings go when there is a choice. */
const DRAWN: Partial<Record<CivicRule['kind'], Partial<Record<Ward, number>>>> = {
  townhall: { merchant: 1 }, hospital: { poor: 0.4, rich: -0.5 }, school: { merchant: 0.5, rich: 0.5, poor: -0.5 }, warehouse: { port: 3, merchant: 1, rich: -2 }, bathhouse: { craft: 0.4 }, tavern: { port: 0.7, merchant: 0.4, craft: 0.2, rich: -0.8 }, stable: { rich: -1 }, mill: { rich: -2 },
}

/**
 * Gives every building its use. Raising a share only adds trades and never moves existing ones of that group.
 * `sharesOf` lets a district have shares of its own and tells who lives there.
 */
export function assignKinds(city: City, seed: number, shares: TradeShares, sharesOf: (h: Building) => DistrictTrades = () => ({ ...shares, ward: 'plain' })): Kind[] {
  const kinds: Kind[] = city.houses.map(h => h.role), plots = plotsOf(city), n = plots.length, taken = new Set<number>()
  const gates = city.circuits.filter(c => c.role === 'city').reduce((s, c) => s + c.gates.length, 0)
  CIVIC.forEach(({ kind, count, apart, fit }, k) => {
    const base = count(n, gates), factor = kind === 'mill' ? Math.min(1, shares.workshops * 1e3) : shares.civic
    const wanted = base && factor > 0 ? Math.max(1, Math.round(base * factor)) : 0
    if (!wanted) return
    const ranked = plots.map(p => ({ p, score: fit(p) + (DRAWN[kind]?.[sharesOf(p.h).ward] ?? 0) + new Rng(seed, p.h.id, 40 + k).next() * 0.5 })).filter(r => r.score > no).sort((a, b) => b.score - a.score)
    const chosen: Pt[] = []
    for (const { p } of ranked) {
      if (chosen.length === wanted) break
      if (taken.has(p.h.id) || chosen.some(c => dist(c, p.h.centre) < apart)) continue
      chosen.push(p.h.centre)
      taken.add(p.h.id)
      kinds[p.h.id] = kind
    }
  })
  for (const p of plots) {
    if (taken.has(p.h.id) || p.front < 4 || p.street < 1.8) continue
    const s = sharesOf(p.h), r = new Rng(seed, p.h.id, 50), craft = r.next(), craftKind = r.next(), sell = r.next(), sellKind = r.next()
    if (craft < s.workshops * (1.25 - 0.5 * p.h.centrality)) kinds[p.h.id] = choose(WORKSHOPS, p, craftKind, seed, s.ward === 'craft' ? 2.2 : 1)
    else if (sell < s.shops * (0.25 + 1.5 * p.h.centrality) * (p.street > 6 ? 1.4 : 1)) kinds[p.h.id] = choose(SHOPS, p, sellKind, seed)
  }
  return kinds
}

/** Weighted choice; each district favours some crafts, as real streets of weavers or butchers did, the more so the stronger the `taste`. */
function choose<K extends Trade>(from: Record<K, (p: Plot) => number>, p: Plot, t: number, seed: number, taste = 1): K {
  const names = Object.keys(from) as K[], weights = names.map((k, i) => from[k](p) * (0.4 + (hash(seed, p.h.district, i, k.length) % 1000) / 600) ** taste)
  let left = t * weights.reduce((a, b) => a + b, 0)
  return names[weights.findIndex(w => (left -= w) < 0)] ?? names[0]!
}
