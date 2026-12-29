import { tr } from '../core/lang.ts'
import type { NamedStreet } from '../core/city.ts'
import { namesOfGates } from '../core/gates.ts'
import { centroid, dist, dot, lineDistance, lerp, sub, unit, type Pt } from '../core/geom.ts'
import { formOf, type HallForm } from '../core/halls.ts'
import { Rng } from '../core/random.ts'
import type { Ward } from '../core/wards.ts'
import { riverGap } from './anchors.ts'
import type { Lane } from './blocks.ts'
import { NUCLEI, usual as usualName, type Called } from './brief.ts'
import { districtAt, heartOf, type District } from './districts.ts'
import type { Plan } from './plan.ts'
import { crossings, edgeDistance, inShape, lengthOf, simplify, stretches, walkLine } from './poly.ts'
import { isMain } from './roads.ts'
import { isMinor, shoreGap } from './site.ts'

const words = (all: string): readonly string[] => all.split(' ')
/** Words that streets and quarters are called by. The dictionary has each as `Tanner##street`, for a language with genders in two or three forms: feminine, masculine, neuter. */
const WORDS: Record<Ward, readonly string[]> = {
  craft: words('Tanner Potter Smith Cooper Weaver Dyer Saddler Copper Carpenter Harness Turner Glass Wheel Cloth Foundry'),
  merchant: words('Salt Bread Butcher Goldsmith Exchange Spice Wine Candle Honey Silk Scales Hostel Merchant Apothecary Book'),
  rich: words('Noble Embassy Linden Silver Lord Fountain Chestnut Rose Herald Judge Knight Parade'),
  poor: words('Clay Mud Crooked Straw Nettle Ravine Goat Goose Rag Firewood Smoke Pig'),
  port: words('Fisher Ship Anchor Rope Sail Pilot Tar Sailor Lighthouse Barrel Herring Oar'),
  plain: words('Garden Cherry Stone Quiet Well Old Long Narrow Slant Bear Fox Apple Dove Lilac Hazel Crane Ash Baker Orchard Hare Maple Rowan Elder Oak Wormwood Meadow Windy Sunny Noon Swan Falcon Badger Deer Cat Tile Brick Far Near Sand Moss Spring Bath Laundry Sparrow'),
}
/** They tell of a street and not of a quarter. */
const OF_STREETS = new Set(['Quiet', 'Long', 'Narrow', 'Slant', 'Old', 'Crooked', 'Stone', 'Scales', 'Far', 'Near'])

const HALLS: Partial<Record<HallForm, string>> = { temple: 'Cathedral', dome: 'Cathedral', abbey: 'Abbey', townhall: 'Town Hall', barracks: 'Barrack', arsenal: 'Armoury', guild: 'Guild', customs: 'Customs', granary: 'Granary', market: 'Trade', keep: 'Tower' }
const WINDS = ['East', 'North-east', 'North', 'North-west', 'West', 'South-west', 'South', 'South-east'] as const
const windOf = (from: Pt, to: Pt): string => WINDS[(Math.round(Math.atan2(to[1] - from[1], to[0] - from[0]) / (Math.PI / 4)) + 8) % 8]!
const hallsOf = (p: Plan) => p.halls.flatMap(h => { const word = HALLS[formOf(h, h.wish)]; return word ? [{ word, ring: h.ring, at: h.at }] : [] })
/** A word in a form like `{f} Street` or `{m} Lane`: the letter asks for the gender. */
export const called = (form: string, word: string): string => { const [f = word, m = f, n = m] = tr(`${word}##street`).split('|'); return tr(form).replace(/\{f\}/, f).replace(/\{m\}/, m).replace(/\{n\}/, n) }
/** Every place has an order of its own for the words, so that a change elsewhere moves few names. */
const shuffled = (words: readonly string[], seed: number, [x, y]: Pt): string[] => words.map((w, i) => ({ w, k: new Rng(seed, 77, Math.round(x / 40), Math.round(y / 40), i, words.length).next() })).sort((a, b) => a.k - b.k).map(o => o.w)

/** Quarters that the user named, by the point that the brief keeps for them. */
export function ownNames(districts: readonly District[], areas: Plan['brief']['areas'] = []): Map<District, string> {
  const out = new Map<District, string>()
  for (const a of areas) { const d = a.name && districtAt(districts, a.at); if (d) out.set(d, a.name!) }
  return out
}

/** Calls every quarter after what makes it different: a place in it, the river before it, its height, or the people who live there. No name comes twice. */
export function nameQuarters(p: Plan): void {
  const { site, brief: { seed }, districts } = p, own = ownNames(districts, p.brief.areas), used = new Set<string>(), market = p.anchors.market, halls = hallsOf(p), hearts = new Map(districts.map(d => [d, heartOf(d.shape)]))
  // A suburb or a village has its name from the brief.
  for (const d of districts) if (d.name && !own.has(d)) own.set(d, d.name)
  for (const name of own.values()) used.add(name)
  const height = (d: District) => site.grid.read(site.height, hearts.get(d)!), rest = districts.filter(d => !own.has(d)), wish: { d: District; rank: number; name: string; word?: string }[] = [], ask = (d: District, rank: number, ...names: string[]) => names.forEach((name, i) => wish.push({ d, rank: rank + i / 50, name })), askOf = (d: District, rank: number, form: string, of: readonly string[]) => of.forEach((word, i) => wish.push({ d, rank: rank + i / 50, name: called(form, word), word }))
  const byHeight = districts.filter(d => d.kind !== 'suburb').sort((a, b) => height(a) - height(b)), low = byHeight[0], high = byHeight.at(-1)
  const usual = new Set<string>(NUCLEI.map(([, t]) => t)), courses = site.rivers.filter(r => !r.canal && !isMinor(r))
  for (const d of rest) {
    const at = hearts.get(d)!, n = p.nuclei[d.nucleus], side = windOf(market, at), form = d.kind === 'suburb' ? '{m} Suburb' : '{m} Quarter'
    if (n && !usual.has(n.name) && inShape(n.at, d.shape)) ask(d, 0, n.name)
    if (d.kind === 'suburb') { askOf(d, 6, '{m} Suburb', [side]); ask(d, 6.02, tr('Beyond the Gate')); askOf(d, 6.04, '{f} Yards', [side]) }
    else {
      if (edgeDistance(market, d.shape) < 45 && d.ward !== 'rich') ask(d, 1, tr('Market Side'), tr('Market Quarter'))
      if (p.castle && edgeDistance(at, [p.castle]) < 0.35 * site.R) ask(d, 1.2, tr('Castle Foot'), tr('Castle Quarter'))
      if (courses.some(r => crossings([market, at], r.line).length % 2)) ask(d, 2, tr('Overriver'), tr('Far Bank'))
      if (low && high && height(high) - height(low) > 12) { if (d === high) ask(d, 2.2, tr('Upper Town')); if (d === low) ask(d, 2.2, tr('Lower Town')) }
      if (d.kind === 'old') ask(d, 4, tr('Old Town'), tr('Old Yard'))
      if (d.kind === 'planned') ask(d, 1.5, tr('New Town'))
      if (d.kind === 'harbour') ask(d, 1.5, tr('Harbour'))
    }
    for (const h of halls) if (inShape(h.at, d.shape) && h.word !== 'Trade') askOf(d, 3, form, [h.word])
    // Smiths and tanners lived in yards of their own, others at an end of the town.
    const forms = d.ward === 'craft' || d.ward === 'port' ? ['{f} Yards', '{m} Quarter', '{m} End'] : d.kind === 'suburb' || d.ward === 'poor' ? ['{f} Yards', '{m} End', '{m} Quarter'] : ['{m} Quarter', '{m} End', '{f} Yards'], own = shuffled(WORDS[d.ward].filter(w => !OF_STREETS.has(w)), seed, at)
    forms.forEach((f, k) => askOf(d, 7 + k, f, own))
  }
  const named = new Set<District>(own.keys()), roots = new Set<string>()
  for (const [d, name] of own) d.name = name
  // First come quarters with the most telling reasons; the same word goes twice only when there are no others.
  for (const again of [false, true]) for (const w of wish.sort((a, b) => a.rank - b.rank)) {
    const root = w.word ?? w.name
    if (named.has(w.d) || used.has(w.name) || (!again && w.rank >= 7 && roots.has(root))) continue
    named.add(w.d); used.add(w.name); roots.add(root); w.d.name = w.name; if (w.word) w.d.word = w.word
  }
  for (const d of districts) if (!named.has(d)) { let k = 2; while (used.has(tr('New Yards {0}', k))) k++; used.add(d.name = tr('New Yards {0}', k)) }
}

/** Metres between the point that the brief keeps and the thing it names: walls move further than lanes when a town changes. */
const NEAR = { gate: 120, square: 30, street: 25 } as const
/** Gives every name to the nearest thing, the closest pairs first. Nothing gets two names, and a name whose thing is gone waits for it. */
function claimed(names: readonly Called[], of: Called['of'], n: number, away: (i: number, at: Pt) => number): Map<number, Called> {
  const out = new Map<number, Called>(), given = new Set<Called>()
  const pairs = names.filter(c => c.of === of).flatMap(c => Array.from({ length: n }, (_, i) => ({ c, i, d: away(i, c.at) }))).filter(o => o.d < NEAR[of]).sort((a, b) => a.d - b.d)
  for (const { c, i } of pairs) if (!out.has(i) && !given.has(c)) { out.set(i, c); given.add(c) }
  return out
}
/** Gates in a wall. Where a road leaves the town over an open shore there is a passage and nothing to name. */
export const gatesOf = (p: Pick<Plan, 'gates' | 'walls'>): Plan['gates'] => p.gates.filter(g => p.walls.some(w => lineDistance(g.at, w.line) < 1.5))
export const gateCalls = (gates: Plan['gates'], brief: Plan['brief']): Map<number, Called> => claimed(brief.names ?? [], 'gate', gates.length, (i, at) => dist(gates[i]!.at, at))
/** Names of the gates as the signs in the streets have them; `own` came from the user. */
export function callGates(p: Plan): { name: string; own: boolean; at: Pt }[] {
  const gates = gatesOf(p), own = gateCalls(gates, p.brief)
  return namesOfGates(gates.map((g, i) => ({ pos: g.at, ...(own.has(i) ? { name: own.get(i)!.name } : {}) })), p.anchors.market).map((name, i) => ({ name, own: own.has(i), at: gates[i]!.at }))
}
const gapTo = (r: readonly Pt[], at: Pt): number => (inShape(at, [r]) ? 0 : edgeDistance(at, [r]))
export const squareCalls = (brief: Plan['brief'], squares: readonly (readonly Pt[])[]): Map<number, Called> => claimed(brief.names ?? [], 'square', squares.length, (i, at) => gapTo(squares[i]!, at) + dist(centroid(squares[i]!), at) / 1000)
/** Names of the market square and of all others, empty where nobody gave one. A market with a name of its own gives it to its square. */
export function callSquares(p: Plan): string[] {
  const all = [p.market, ...p.squares], own = squareCalls(p.brief, all)
  return all.map((r, i) => own.get(i)?.name ?? p.nuclei.find((n, k) => n.name !== usualName(n.kind) && (k ? n.kind === 'market' && inShape(n.at, [r]) : !i))?.name ?? '')
}
/** Hills and other places on the land with a name. */
export const labelsOf = ({ hills = [], ridges = [], labels = [] }: Plan['brief']): { at: Pt; name: string }[] => [...hills.flatMap(h => (h.name ? [{ at: h.at, name: h.name }] : [])), ...ridges.flatMap(r => (r.name ? [{ at: middle(r.line), name: r.name }] : [])), ...labels]

/** A street of the plan: `key` names it in edits. */
export interface PlanStreet extends Omit<NamedStreet, 'own'> { key: string; at: Pt; own: boolean }
interface Way { pts: Pt[]; kind: 'main' | 'ring' | 'street' | 'lane'; castle?: true; harbour?: true }
/** Shorter ones have no name of their own. */
const LEAST = { main: 40, ring: 40, street: 45, lane: 45 } as const, COUNTED = 90

/** Names of the streets inside the town, the main ones first. Pieces that go on straight into each other are one street. */
export function nameStreets(p: Plan, lanes: readonly Lane[]): PlanStreet[] {
  const { site, brief: { seed } } = p, town = [...(p.stages.at(-1) ?? []), ...p.districts.filter(d => d.kind === 'suburb' && d.own !== 'village').flatMap(d => d.shape)], market = p.anchors.market, halls = hallsOf(p)
  const inside = (line: readonly Pt[]) => stretches(line, q => town.some(r => inShape(q, [r])) && !inShape(q, [p.market]))
  const ways: Way[] = [
    ...p.roads.flatMap(r => inside(r.line).map((pts): Way => ({ pts, kind: isMain(r) ? 'main' : r.kind === 'ring' ? 'ring' : r.kind === 'lane' ? 'lane' : 'street', ...(r.kind === 'castle' ? { castle: true } : {}), ...(r.kind === 'harbour' ? { harbour: true } : {}) }))),
    ...lanes.filter(l => !l.apron).map((l): Way => ({ pts: l.line, kind: l.width >= 5 ? 'street' : 'lane' })),
  ].filter(w => w.pts.length > 1)
  const order = { main: 0, ring: 1, street: 2, lane: 3 }, streets = joined(ways).map(w => ({ ...w, long: lengthOf(w.pts) })).filter(w => w.long >= LEAST[w.kind]).sort((a, b) => order[a.kind] - order[b.kind] || b.long - a.long), used = new Set<string>()
  // A drawn street carries its name itself.
  const { names = [], ways: drawn = [], avenues = [] } = p.brief, calls = claimed([...names, ...[...drawn, ...avenues].flatMap((o): Called[] => (o.name ? [{ of: 'street', at: middle(o.line), name: o.name }] : []))], 'street', streets.length, (i, at) => lineDistance(at, streets[i]!.pts))
  for (const c of calls.values()) used.add(c.name)
  return streets.flatMap((w, i): PlanStreet[] => {
    const steps = walkLine(w.pts, 6), mid = steps[steps.length >> 1]!, d = districtAt(p.districts, mid), z = steps.map(q => site.grid.read(site.height, q)), slope = Math.abs(z.at(-1)! - z[0]!) / w.long, words: string[] = [], mine = calls.get(i)
    const known = (at: Pt) => ({ key: wayKey(mine && names.includes(mine) ? mine.at : at), at, own: !!mine })
    if (mine) return [{ name: mine.name, main: w.kind === 'main' || w.kind === 'ring', pts: simplify(w.pts, 0.5), ...known(mid) }]
    const beside = (gap: (q: Pt) => number, room: number) => steps.filter(q => { const g = gap(q); return g > 0 && g < room }).length > 0.7 * steps.length
    if (w.kind === 'ring') words.push('Rampart')
    if (w.castle) words.push('Castle')
    if (w.harbour) words.push('Harbour')
    for (const h of halls) if (Math.min(...steps.map(q => edgeDistance(q, [h.ring]))) < 14) words.push(h.word)
    if (beside(q => shoreGap(site, q), 26)) words.push('Embankment', beside(q => riverGap(site, q), 26) ? 'River' : 'Shore')
    if (w.kind !== 'lane' && p.bridges.some(b => lineDistance(lerp(b.line[0], b.line[1], 0.5), w.pts) < 5)) words.push('Bridge')
    if (w.kind === 'main') { if (edgeDistance(w.pts.at(-1)!, [p.market]) < 6 || edgeDistance(w.pts[0]!, [p.market]) < 6) words.push('Great', 'Market'); if (p.gates.some(g => lineDistance(g.at, w.pts) < 6)) words.push(windOf(market, mid), 'Gate') }
    if (slope > 0.09 && !(w.kind === 'lane' && slope > 0.12)) words.push('Hill', 'Steep')
    // The quarter gives its word to one of its own streets.
    if (d?.word && WORDS[d.ward].includes(d.word)) words.push(d.word)
    const own = shuffled(WORDS[d?.ward ?? 'plain'], seed, mid), form = w.kind === 'lane' ? (slope > 0.12 ? '{m} Steps' : '{m} Lane') : '{f} Street', call = (word: string) => called(form, word)
    const all = [...words, ...own, ...(d?.ward === 'plain' ? [] : shuffled(WORDS.plain, seed, mid)), ...shuffled([...WORDS.craft, ...WORDS.merchant, ...WORDS.rich, ...WORDS.poor], seed, mid)].map(call)
    let name = all.find(x => !used.has(x))
    // Where the words have run out a short lane stays without a name; a longer one is counted: Garden Lane 2.
    if (!name && w.long < COUNTED) return []
    for (let k = 2; !name; k++) name = [...own, ...WORDS.plain].map(x => tr(form === '{f} Street' ? '{1} {0}##numbered street' : '{1} {0}##numbered lane', k, call(x))).find(x => !used.has(x))
    used.add(name)
    return [{ name, main: w.kind === 'main' || w.kind === 'ring', pts: simplify(w.pts, 0.5), ...known(mid) }]
  })
}

export const middle = (l: readonly Pt[]): Pt => { const all = walkLine(l, 2); return all[all.length >> 1]! }
/** A street is known by a point on it: its middle, or the point that its name is kept with. */
export const wayKey = (at: Pt): string => `way:${at.map(v => Math.round(v * 10) / 10).join(',')}`

/** Joins ways of one sort that go on in the same direction. */
function joined(ways: readonly Way[]): Way[] {
  const out = ways.map(w => ({ ...w, pts: [...w.pts] })), towards = (pts: readonly Pt[]) => unit(sub(pts.at(-1)!, walkBack(pts)))
  const group = (w: Way) => (w.kind === 'main' ? `main${w.castle ? 1 : 0}${w.harbour ? 1 : 0}` : w.kind)
  for (let i = 0; i < out.length; i++) for (let more = true; more;) {
    more = false
    const a = out[i]!
    for (const back of [false, true]) {
      const line = back ? [...a.pts].reverse() : a.pts, end = line.at(-1)!, way = towards(line)
      let best = -1, turn = 0.8, flip = false
      for (let j = i + 1; j < out.length; j++) {
        const b = out[j]!
        if (group(b) !== group(a)) continue
        for (const rev of [false, true]) { const other = rev ? [...b.pts].reverse() : b.pts; if (dist(other[0]!, end) > 2.5) continue; const c = -dot(way, towards([...other].reverse())); if (c > turn) { turn = c; best = j; flip = rev } }
      }
      if (best < 0) continue
      const [b] = out.splice(best, 1)
      a.pts = [...line, ...(flip ? [...b!.pts].reverse() : b!.pts).slice(1)]
      more = true
    }
  }
  return out
}
/** A point of a line some twelve metres before its end. */
function walkBack(pts: readonly Pt[]): Pt {
  let left = 12
  for (let i = pts.length - 1; i > 0; i--) { const l = dist(pts[i]!, pts[i - 1]!); if (l >= left) return lerp(pts[i]!, pts[i - 1]!, left / l); left -= l }
  return pts[0]!
}
