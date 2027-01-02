import { roomForShops } from './bridges.ts'
import { felling, keyOf, MOST_FELLED } from './felling.ts'
import type { SquareEdit, WayEdit } from './paving.ts'
import { edited, modelUses, type DistrictEdit, type Edits, type HouseEdit } from './edits.ts'
import { formsFor, titleOf, type HallShape } from './halls.ts'
import { CHOICES, landHeight, LIMITS, NATURAL, PRESETS, type LandShape, type Paving, type StyleOptions, type TowerRoof } from './options.ts'
import { cleanEdits, cleanOptions, cleanWall, ENUMS } from './project.ts'
import { lengthOf, towersAlong, MOST_NODES, MOST_OWN_WALLS, unitNow, WALL_LENGTH, type Unit, type WallEdit, type Walling } from './walling.ts'
import { MOST_MODELS, type Model } from './models.ts'
import { bounds, centroid, dist, lineDistance, pointInRing, signedArea, type Pt } from './geom.ts'
import { flightAt, isUsual, leadWay, MOST_WAYS, nearestStreet, noStreets, standing, walledIn, WAY, WayError, type Terrain } from './relay.ts'
import { LIFT, lookAt, MOST_LOOKS, MOST_PATCHES, nearestTower, noSite, overlap, PATCH, settle, settleNew, siteCount, towerName, type LandHow, type LandPatch, type Moved, type TowerLook } from './site.ts'
import type { Flight } from './stairs.ts'
import { wayAt } from './ways.ts'
import { FREE_PLACE, isPlace, isUsualThing, learnModels, modelOf, MOST_THINGS, outlineOf, ownKind, thing, THING_KINDS, type Thing, type ThingKind, type UsualKind } from './things.ts'

export interface Look { options: StyleOptions; edits: Edits }
/** A change of the look from outside. Options go by their path, such as `buildings.roofPitch`. Null gives a value back to the level above. */
export interface Restyle {
  preset?: string
  options?: Record<string, unknown>
  districts?: { district: number; set: Record<string, unknown> | null }[]
  houses?: { house: number; set: Record<string, unknown> | null }[]
  /** Ready looks of the big buildings of the plan; null gives back the one that the plan chose. */
  halls?: { hall: number; form: string | null }[]
  /** Single bridges; null gives one back to the city. */
  bridges?: { bridge: number; kind: string | null }[]
  /** Trees and large bushes: the one nearest to a point, or all around it; restoring without a point gives all of them back. */
  trees?: ({ do: 'fell'; at: Spot; radius?: number } | { do: 'restore'; at?: Spot; radius?: number })[]
  things?: ThingChange[]
  /** An own model instead of an ordinary thing everywhere; null gives the ordinary one back. */
  swaps?: { kind: string; model: string | null }[]
  /** Own models that this change may use. Those of the city are renewed by them; the rest is kept only when used. */
  models?: Record<string, Model>
  /** Own models to take out of the city with everything made of them. */
  drop?: string[]
  streets?: StreetChange[]
  /** Surfaces of single squares; null gives a square back to the city. */
  squares?: { square: number; set: { [K in keyof SquareEdit]?: SquareEdit[K] | null } | null }[]
  /** Surface of the road or street at a point; null gives it back to the city. */
  roads?: { at: Spot; set: { [K in keyof WayEdit]?: WayEdit[K] | null } | null }[]
  site?: SiteChange[]
}
type Spot = readonly [number, number]
export type StreetChange =
  /** A new street along a line drawn by hand. */
  | { do: 'lay'; line: readonly Spot[]; width?: number }
  /** Takes back a street that was laid so. */
  | { do: 'close'; at: Spot }
  | { do: 'raze'; house: number }
  | { do: 'rebuild'; house: number }
  /** Stairs become a slope, and back. */
  | { do: 'level'; at: Spot }
  | { do: 'steps'; at: Spot }
export type SiteChange =
  /** To a point, or by metres east and north. `turn` is counterclockwise; without it the house faces its street as before. */
  | { do: 'move'; house: number; to?: Spot; by?: Spot; turn?: number }
  | { do: 'unmove'; house: number }
  /** Land inside an outline, or around a point. */
  | { do: 'land'; how: LandHow; ring?: readonly Spot[]; at?: Spot; radius?: number; by?: number; to?: number }
  | { do: 'unland'; at: Spot }
  | { do: 'raze_tower'; at: Spot }
  | { do: 'rebuild_tower'; at: Spot }
  /** What one tower has of its own, against the usual one. */
  | { do: 'tower'; at: Spot; height?: number; size?: number; roof?: TowerRoof; pitch?: number }
  | { do: 'usual_tower'; at: Spot }
  /** One wall or fence by its key, such as `w0.0`, `f12` or `n1`; null gives a value back to the map. `tower` and `stretch` turn the one at a point on or off. */
  | { do: 'wall'; key: string; set: WallSet }
  /** A new one along a line; its towers stand at the corners, not closer than 17 m, unless told otherwise. */
  | { do: 'build'; sort: 'wall' | 'fence'; line: readonly Spot[]; closed?: boolean; set?: WallSet }
  | { do: 'raze_wall'; key: string }
  | { do: 'rebuild_wall'; key: string }
  /** As on the map again. */
  | { do: 'usual_wall'; key: string }
export type WallSet = { [K in Exclude<keyof WallEdit, 'sort' | 'gone' | 'line' | 'closed'>]?: WallEdit[K] | null } & { line?: readonly Spot[] | null; closed?: boolean }
export type ThingChange =
  | { do: 'add'; kind: string; at: readonly [number, number]; turn?: number; place?: string }
  /** Without a kind everything goes. */
  | { do: 'clear'; place: string; kind?: string }
  /** The things that the settings put there. */
  | { do: 'reset'; place: string }

/** What the open city is made of, so that a change cannot name something that is not there. */
export interface Scope { radius: number; houses: number; squares?: number; districts: number; /** Things that stand at a place now. */ thingsOf: (place: string) => readonly Thing[]; halls?: readonly HallShapeOf[]; /** All bridges with their widths; those over a ditch cannot be changed. */ bridges?: readonly { pts: readonly Spot[]; width: number; kind: string }[]; /** Places of all trees, the removed ones too. */ trees?: () => readonly Spot[]; /** Why a thing cannot stand here, or null. */ blocked: (kind: string, at: readonly [number, number]) => string | null; /** The map as it was opened, with its streets, walls and water. */ terrain?: () => Terrain; /** Height of the land now. */ height?: (x: number, y: number) => number; /** Half the width of a main road as it is drawn. */ halfRoad?: number; /** Stairs that stand now. */ flights?: () => readonly Flight[] }

type HallShapeOf = Omit<HallShape, 'seed'>
export class RestyleError extends Error {}

const leaves = (v: unknown, path = ''): [string, unknown][] => (typeof v === 'object' && v !== null && !Array.isArray(v) ? Object.entries(v).flatMap(([k, x]) => leaves(x, path ? `${path}.${k}` : k)) : [[path, v]])
export const readOption = (o: StyleOptions, path: string): unknown => path.split('.').reduce<unknown>((v, k) => (v as Record<string, unknown>)[k], o)
export function writeOption(o: StyleOptions, path: string, value: unknown): void {
  const keys = path.split('.'), last = keys.pop()!
  ;(keys.reduce<unknown>((v, k) => (v as Record<string, unknown>)[k], o) as Record<string, unknown>)[last] = value
}

/** Sets an option together with what usually comes with it, except for what is chosen in the same go. */
export function chooseOption(o: StyleOptions, path: string, value: unknown, radius: number, own: (path: string) => boolean = () => false): void {
  writeOption(o, path, value)
  const also = (p: string, v: unknown) => { if (!own(p)) writeOption(o, p, v) }
  // A new surface comes in its own colour: brick is red, earth is brown. It can be changed after that.
  if (/^roads\.(main|street|square|country)$/.test(path)) also(`${path}Colour`, NATURAL[value as Paving])
  // Choosing a character while there is no fantasy asks for some.
  if (path === 'fantasy.kind' && !o.fantasy.degree) also('fantasy.degree', 0.5)
  // A mountain and a town hill need different heights.
  if (path === 'land.shape') also('land.height', landHeight(value as LandShape, radius))
}

/** Every option with its value and what it may be, for one who cannot see the panel. */
export function optionTable(o: StyleOptions): { path: string; value: unknown; allowed: string }[] {
  return leaves(o).map(([path, value]) => ({ path, value, allowed: ENUMS[path]?.map(([k]) => k).join('|') ?? (LIMITS[path] ? LIMITS[path].join('..') : typeof value === 'boolean' ? 'true|false' : Array.isArray(value) ? 'a list of colours #rrggbb, up to 12' : 'a colour #rrggbb') }))
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const show = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v))

/** What a preset decides; the rest belongs to the user. */
export const withPreset = (p: StyleOptions, now: StyleOptions): StyleOptions => structuredClone({ ...p, seed: now.seed, things: now.things, land: now.land, night: now.night, watch: now.watch, weather: now.weather, water: now.water, fantasy: now.fantasy, ruins: now.ruins })

/** Makes the whole change or none of it. Files are read leniently; here a value that does not fit is an error with a reason. */
export function restyle(now: Look, c: Restyle, city: Scope): Look & { said: string[] } {
  try { return change(now, c, city) } catch (e) { learnModels(now.edits.models); throw e }
}
function change(now: Look, c: Restyle, city: Scope): Look & { said: string[] } {
  const said: string[] = []
  let options = structuredClone(now.options), edits = now.edits
  const offered: Record<string, Model> = { ...edits.models, ...c.models }
  learnModels(c.models)
  const known = (id: string): Model => { const m = Object.hasOwn(offered, id) ? offered[id] : undefined; if (!m) throw new RestyleError(`There is no own model “${id}”. list_models gives the list.`); return m }
  for (const id of c.drop ?? []) {
    const m = known(id), kept = <T>(all: Record<string, T>, stays: (v: T) => boolean) => Object.fromEntries(Object.entries(all).filter(([, v]) => stays(v)))
    edits = { ...edits, places: Object.fromEntries(Object.entries(edits.places).map(([k, l]) => [k, l.filter(t => modelOf(t.kind) !== id)])), swaps: kept(edits.swaps ?? {}, v => v !== id) }
    for (const [house, e] of Object.entries(edits.houses)) if (e.model === id) edits = { ...edits, houses: edited(edits.houses, house, 'model', undefined) }
    delete offered[id]
    said.push(`own model “${m.title}” removed from the city`)
  }
  if (c.preset !== undefined) {
    const p = PRESETS.find(o => o.id === c.preset)
    if (!p) throw new RestyleError(`There is no style “${c.preset}”. There are: ${PRESETS.map(o => o.id).join(', ')}.`)
    options = withPreset(p.options, options)
    said.push(`style “${p.title}”`)
  }
  if (c.options) {
    const table = new Map(optionTable(options).map(r => [r.path, r]))
    for (const [path, value] of Object.entries(c.options)) {
      const row = table.get(path)
      if (!row) throw new RestyleError(`There is no setting “${path}”. editor_state with options: true gives all settings with their limits.`)
      const next = structuredClone(options)
      writeOption(next, path, value)
      const clean = readOption(cleanOptions(next), path)
      if (!same(clean, value)) throw new RestyleError(`Setting “${path}”: ${show(value)} does not fit. Allowed: ${row.allowed}.`)
      chooseOption(options, path, value, city.radius, p => p in c.options!)
      said.push(`${path}: ${show(row.value)} → ${show(value)}`)
    }
  }
  const alter = (what: 'houses' | 'districts', id: number, set: Record<string, unknown> | null) => {
    const name = what === 'houses' ? `House ${id}` : `District ${id}`
    if (!Number.isInteger(id) || id < (what === 'houses' ? 0 : -1) || id >= city[what]) throw new RestyleError(`${name}: there is none. ${what === 'houses' ? 'find_buildings gives the numbers' : 'editor_state gives the numbers'}.`)
    if (!set) { const all = { ...edits[what] }; delete all[id]; edits = { ...edits, [what]: all }; said.push(`${name}: same as the city`); return }
    for (const [field, raw] of Object.entries(set)) {
      const value = raw ?? undefined, before = (edits[what] as Record<string, Record<string, unknown>>)[id]?.[field]
      if (what === 'houses' && field === 'model' && typeof value === 'string') { const m = known(value); if (m.floats) throw new RestyleError(`The model “${m.title}” stands on water, it cannot replace a house.`) } else if (value !== undefined) {
        const clean = (cleanEdits({ [what]: { [id]: { [field]: value } } })[what][id] as Record<string, unknown> | undefined)?.[field]
        if (!same(clean, value)) throw new RestyleError(`${name}, field “${field}”: ${show(value)} does not fit${clean === undefined ? '' : `, the nearest possible is ${show(clean)}`}.`)
      }
      edits = { ...edits, [what]: edited(edits[what] as Record<string, HouseEdit & DistrictEdit>, String(id), field as never, value) }
      if (what === 'houses' && field === 'model') { said.push(value === undefined ? `${name}: a usual house again` : `${name}: own model “${known(value as string).title}” in its place`); continue }
      said.push(`${name}, ${field}: ${before === undefined ? '' : `${show(before)} → `}${value === undefined ? 'same as the city' : show(value)}`)
    }
  }
  for (const { district, set } of c.districts ?? []) alter('districts', district, set)
  for (const { house, set } of c.houses ?? []) alter('houses', house, set)
  for (const { square, set } of c.squares ?? []) {
    const name = `Square ${square}`, id = String(square), had = city.squares ?? 0
    if (!Number.isInteger(square) || square < 0 || square >= had) throw new RestyleError(`${name}: there is none. ${had ? `editor_state gives the numbers from 0 to ${had - 1}.` : 'This city has none at all.'}`)
    let all = { ...edits.squares }
    if (set) for (const [field, raw] of Object.entries(set)) {
      const value = raw ?? undefined, clean = value === undefined ? undefined : (cleanEdits({ squares: { 0: { [field]: value } } }).squares?.[0] as Record<string, unknown> | undefined)?.[field]
      if (!same(clean, value)) throw new RestyleError(`${name}, field “${field}”: ${show(value)} does not fit.`)
      all = edited(all, id, field as keyof SquareEdit, value)
      said.push(`${name}, ${field}: ${value === undefined ? 'same as the city' : show(value)}`)
    } else { delete all[id]; said.push(`${name}: same as the city`) }
    const { squares: _q, ...others } = edits
    edits = Object.keys(all).length ? { ...others, squares: all } : others
  }
  for (const { bridge, kind } of c.bridges ?? []) {
    const b = city.bridges?.[bridge], all = { ...edits.bridges }, known = CHOICES.bridge.find(([k]) => k === kind)
    if (!b) throw new RestyleError(`There is no bridge ${bridge}. ${city.bridges?.length ? `editor_state gives the numbers from 0 to ${city.bridges.length - 1}.` : 'This city has none.'}`)
    if (b.kind === 'draw') throw new RestyleError(`Bridge ${bridge} is a drawbridge over a moat and keeps its look.`)
    if (kind === null) delete all[bridge]
    else if (!known) throw new RestyleError(`There is no kind of bridge “${kind}”. There are: ${CHOICES.bridge.map(([k]) => k).join(', ')}.`)
    else if (kind === 'shops' && !roomForShops({ path: b.pts, width: b.width })) throw new RestyleError(`Bridge ${bridge} has no room for shops: it has to be 4.5 m wide and 18 m long.`)
    else all[bridge] = known[0]
    edits = { ...edits, bridges: all }
    said.push(`bridge ${bridge}: ${kind ?? 'same as the city'}`)
  }
  for (const { hall, form } of c.halls ?? []) {
    const h = city.halls?.[hall], all = { ...edits.halls }
    if (!h) throw new RestyleError(`There is no great building ${hall}. ${city.halls?.length ? `editor_state gives the numbers from 0 to ${city.halls.length - 1}.` : 'This city has none at all.'}`)
    const fits = formsFor(h.ring), one = fits.find(([k]) => k === form), name = h.name ?? titleOf(h.form)
    if (form !== null && !one) throw new RestyleError(`“${name}”: the look “${form}” does not fit. This plot has room for: ${fits.map(([k]) => k).join(', ')}.`)
    if (one && one[0] !== h.form) all[hall] = one[0]; else delete all[hall]
    edits = { ...edits, halls: all }
    said.push(`“${name}”: ${one ? one[1].toLowerCase() : `again ${titleOf(h.form).toLowerCase()}`}`)
  }
  for (const t of c.trees ?? []) edits = fell(edits, t, city, said)
  for (const t of c.things ?? []) {
    const place = ('place' in t ? t.place : undefined) ?? FREE_PLACE
    if (!isPlace(place)) throw new RestyleError(`There is no place of things “${place}”. For house 12 it is h12.`)
    if (t.do !== 'reset' && t.kind !== undefined && modelOf(t.kind) !== null) known(modelOf(t.kind)!); else if (t.do !== 'reset' && t.kind !== undefined && !isUsualThing(t.kind)) throw new RestyleError(`There is no thing “${t.kind}”. There are: ${THING_KINDS.join(', ')}.`)
    const list = edits.places[place] ?? city.thingsOf(place)
    if (t.do === 'reset') { const all = { ...edits.places }; delete all[place]; edits = { ...edits, places: all }; said.push(`${place}: things by the settings`); continue }
    if (t.do === 'clear') { const left = t.kind ? list.filter(o => o.kind !== t.kind) : []; edits = { ...edits, places: { ...edits.places, [place]: [...left] } }; said.push(`${place}: things removed: ${list.length - left.length}`); continue }
    let at = t.at, turn = t.turn ?? 0, note = ''
    const { model, half, title } = thing(t.kind as ThingKind), name = model ? `${title} (${t.kind})` : t.kind
    if (model?.sort === 'building' && !model.floats && city.terrain) {
      const put = settleNew(standing(city.terrain(), edits.streets, edits.site), half, [at[0], at[1]], t.turn, builtIn(edits))
      if ('why' in put) throw new RestyleError(`The building ${name} does not fit at ${at.join(', ')}: ${put.why}, and there is no free place nearby. Name another point, raze a house (streets raze) or put it on the plot of a house (houses, field model).`)
      ;({ at, turn } = put)
      note = `${put.off > 0.5 ? `, ${put.off.toFixed(1)} m aside from the named point` : ''}, at ${at.map(v => Math.round(v)).join(', ')}, facing ${Math.round((turn + 360) % 360)}°`
    } else { const reason = city.blocked(t.kind, at); if (reason) throw new RestyleError(`The thing ${name} at ${at.join(', ')}: ${reason}`) }
    if (list.length >= MOST_THINGS) throw new RestyleError(`${place}: no more than ${MOST_THINGS} things in one place.`)
    const one = { kind: t.kind, x: at[0], y: at[1], turn: (turn * Math.PI) / 180, v: Math.abs(Math.round(at[0] * 7 + at[1] * 13)) % 1000 } as Thing
    edits = { ...edits, places: { ...edits.places, [place]: [...list, one] } }
    said.push(`${place}: ${model?.sort === 'building' ? 'building built' : 'thing added'} ${name}${note}`)
  }
  for (const { kind, model } of c.swaps ?? []) {
    if (!isUsualThing(kind)) throw new RestyleError(`There is no thing “${kind}”. There are: ${THING_KINDS.join(', ')}.`)
    const swaps = { ...edits.swaps }
    if (model === null) delete swaps[kind]; else {
      const m = known(model), [deep, long] = thing(ownKind(model)).half
      if (m.sort === 'building' || Math.max(deep, long) > 4) throw new RestyleError(`The model “${m.title}” is too large to stand everywhere instead of a thing.`)
      if (!thing(kind).water !== !m.floats) throw new RestyleError(`${thing(kind).title} and “${m.title}”: one stands on water, the other on land.`)
      swaps[kind as UsualKind] = model
    }
    edits = { ...edits, swaps }
    said.push(model === null ? `${thing(kind).title}: the usual thing again` : `${thing(kind).title}: own model “${offered[model]!.title}” everywhere`)
  }
  for (const s of c.streets ?? []) edits = relay(edits, s, city, said)
  for (const { at, set } of c.roads ?? []) edits = repave(edits, at, set, city, said)
  for (const s of c.site ?? []) edits = resite(edits, s, city, said)
  // The city keeps what it uses and what it had.
  const uses = modelUses(edits), models = Object.fromEntries(Object.entries(offered).filter(([id]) => uses.has(id) || (now.edits.models && Object.hasOwn(now.edits.models, id))))
  for (const [id, m] of Object.entries(c.models ?? {})) { const was = now.edits.models?.[id]; if (was && JSON.stringify(was) !== JSON.stringify(m)) said.push(`own model “${m.title}” updated everywhere it stands`) }
  if (Object.keys(models).length > MOST_MODELS) throw new RestyleError(`A city can have no more than ${MOST_MODELS} own models.`)
  const { models: _m, swaps: _s, halls: _h, bridges: _b, felled, ...rest } = edits
  edits = { ...rest, ...(felled?.length ? { felled } : {}), ...(Object.keys(edits.bridges ?? {}).length ? { bridges: edits.bridges! } : {}), ...(Object.keys(models).length ? { models } : {}), ...(Object.keys(edits.swaps ?? {}).length ? { swaps: edits.swaps! } : {}), ...(Object.keys(edits.halls ?? {}).length ? { halls: edits.halls! } : {}) }
  if (!said.length) throw new RestyleError('It is not said what to change.')
  return { options, edits, said }
}

/** How far from a named point its tree may stand, metres. */
const NEAR_TREE = 5
function fell(edits: Edits, t: NonNullable<Restyle['trees']>[number], city: Scope, said: string[]): Edits {
  const gone = t.do === 'fell', { at, radius } = t, was = new Set((edits.felled ?? []).map(p => keyOf(...p)))
  if (!at) { said.push(`trees: all ${was.size} removed ones are back`); return { ...edits, felled: [] } }
  const far = (p: Spot) => Math.hypot(p[0] - at[0], p[1] - at[1]), near = (city.trees?.() ?? []).filter(p => was.has(keyOf(p[0], p[1])) !== gone && far(p) <= (radius ?? NEAR_TREE)).sort((a, b) => far(a) - far(b)), found = radius === undefined ? near.slice(0, 1) : near
  if (!found.length) throw new RestyleError(`There is no ${gone ? '' : 'removed '}tree within ${radius ?? NEAR_TREE} m of ${at.join(', ')}.${radius === undefined ? ' Name a closer point or give a radius.' : ''}`)
  const felled = felling(edits.felled, found.map(p => [p[0], p[1]]), gone)
  if (felled.length > MOST_FELLED) throw new RestyleError(`No more than ${MOST_FELLED} trees can be removed one by one. For fewer trees everywhere lower the option environment.trees.`)
  said.push(`trees near ${at.map(v => Math.round(v)).join(', ')}: ${found.length} ${gone ? 'removed' : 'back'}`)
  return { ...edits, felled }
}

/** Outlines of the buildings that the user put on free land. */
export const builtIn = (e: Edits, except?: Thing): Pt[][] => Object.values(e.places).flat().filter(t => t !== except && thing(t.kind).model?.sort === 'building').map(outlineOf)

/** Houses come back only where no other house was moved to meanwhile. */
function vacant(land: Terrain, now: Terrain, next: Edits): void {
  const then = standing(land, next.streets, next.site).houses, moved = Object.keys(next.site?.moved ?? {}).map(Number).filter(id => then[id] && !then[id].gone)
  then.forEach((h, id) => {
    if (h.gone || (!now.houses[id]!.gone && now.houses[id]!.ring === h.ring)) return
    const other = moved.find(k => k !== id && overlap(then[k]!.ring, h.ring) && !overlap(land.houses[k]!.ring, land.houses[id]!.ring))
    if (other !== undefined) throw new RestyleError(`The place of house #${id} is taken by the moved house #${other}. Move that one first.`)
  })
}

const HOW: Record<LandHow, string> = { smooth: 'smoothed', level: 'levelled', raise: 'raised', lower: 'lowered' }
/** One change of the place itself: a house, a tower or the land. */
function resite(edits: Edits, c: SiteChange, city: Scope, said: string[]): Edits {
  const map = city.terrain?.(), was = edits.site ?? noSite()
  if (!map) throw new RestyleError('The site of this city cannot be changed.')
  const next = (s: Partial<typeof was>, more: Partial<Edits> = {}): Edits => { const site = { ...was, ...s }, { site: _, ...rest } = { ...edits, ...more }; return siteCount(site) ? { ...rest, site } : rest }
  const now = standing(map, edits.streets, was)
  /** What the user put at the house goes with it. */
  const carry = (id: number, a: { at: Pt; turn: number }, b: { at: Pt; turn: number }): Partial<Edits> => {
    const list = edits.places[`h${id}`], t = ((b.turn - a.turn) * Math.PI) / 180, k = Math.cos(t), s = Math.sin(t), r = (v: number) => Math.round(v * 1000) / 1000
    return list ? { places: { ...edits.places, [`h${id}`]: list.map(o => ({ ...o, x: r(b.at[0] + (o.x - a.at[0]) * k - (o.y - a.at[1]) * s), y: r(b.at[1] + (o.x - a.at[0]) * s + (o.y - a.at[1]) * k), turn: r(o.turn + t) })) } } : {}
  }
  if (c.do === 'move' || c.do === 'unmove') {
    const id = c.house, h = now.houses[id], own = map.houses[id]
    if (!h || !own) throw new RestyleError(`There is no house ${id}. find_buildings gives the numbers.`)
    const old: Moved = was.moved[id] ?? { at: centroid(own.ring), turn: 0 }
    if (c.do === 'unmove') {
      if (!was.moved[id]) throw new RestyleError(`House ${id} stands in its own place already.`)
      const { [id]: _, ...moved } = was.moved, out = next({ moved }, carry(id, old, { at: centroid(own.ring), turn: 0 }))
      vacant(map, now, out)
      said.push(`house #${id} is back in its place`)
      return out
    }
    if (h.role === 'castle') throw new RestyleError(`Building ${id}: the castle cannot be moved.`)
    if (edits.streets?.razed.includes(id)) throw new RestyleError(`House ${id} is razed. Bring it back first: streets rebuild.`)
    if (!c.to && !c.by && !c.turn) throw new RestyleError(`House ${id}: it is not said where to. to, by or turn is needed.`)
    const from = centroid(h.ring), to: Pt = c.to ? [c.to[0], c.to[1]] : c.by ? [from[0] + c.by[0], from[1] + c.by[1]] : from
    // A turn alone keeps the place, and a place alone finds the turn.
    const put = settle(now, id, old, to, c.turn ?? (c.to || c.by ? undefined : 0), builtIn(edits))
    if ('why' in put) throw new RestyleError(`House ${id} does not fit at ${place(to)}: ${put.why}, and there is no free place nearby.`)
    const far = dist(from, put.move.at), turn = Math.round((((put.move.turn - old.turn) % 360) + 540) % 360 - 180)
    said.push(`house #${id} ${far < 0.05 ? 'stayed in place' : `moved by ${far.toFixed(1)} m, now at ${place(put.move.at)}`}${turn ? `, turned by ${Math.abs(turn)}° ${turn > 0 ? 'anticlockwise' : 'clockwise'}` : ''}${put.off > 0.5 ? `; it did not fit exactly at ${place(to)}, this is ${put.off.toFixed(1)} m aside` : ''}`)
    return next({ moved: { ...was.moved, [id]: put.move } }, carry(id, old, put.move))
  }
  if (c.do === 'raze_tower') {
    const n = nearestTower(c.at, now.towers ?? [])
    if (!n) throw new RestyleError('This city has no separate towers: neither walls nor gates.')
    if (n.away > 5) throw new RestyleError(`There is no tower near ${place(c.at)}. The nearest one: ${towerName(n.tower)} ${place(n.tower.at)}, ${Math.round(n.away)} m away. A tower of the castle itself or of a church is part of the building.`)
    said.push(`removed ${towerName(n.tower)} ${place(n.tower.at)}, the wall stayed whole`)
    return next({ towers: [...was.towers, [...n.tower.at]] })
  }
  if (c.do === 'rebuild_tower') {
    const n = nearestTower(c.at, (map.towers ?? []).filter(t => was.towers.some(p => dist(p, t.at) < 0.6)))
    if (!n || n.away > 12) throw new RestyleError(`There is no removed tower near ${place(c.at)}.${n ? ` The nearest one: ${place(n.tower.at)}.` : ''}`)
    const there = now.houses.findIndex(h => !h.gone && (pointInRing(n.tower.at, h.ring) || lineDistance(n.tower.at, h.ring, true) < n.tower.r))
    if (there >= 0 && was.moved[there]) throw new RestyleError(`The place of the tower is taken by the moved house #${there}. Move it first.`)
    said.push(`${towerName(n.tower)} ${place(n.tower.at)} is back`)
    return next({ towers: was.towers.filter(p => dist(p, n.tower.at) >= 0.6) })
  }
  if (c.do === 'tower' || c.do === 'usual_tower') {
    const n = nearestTower(c.at, now.towers ?? [])
    if (!n || n.away > 5) throw new RestyleError(`There is no tower near ${place(c.at)}.${n ? ` The nearest one: ${towerName(n.tower)} ${place(n.tower.at)}, ${Math.round(n.away)} m away.` : ''}`)
    const at = n.tower.at, others = (was.looks ?? []).filter(l => dist(l.at, at) >= 0.6), old = lookAt(was.looks, at), { looks: _, ...bare } = was, named = `${towerName(n.tower)} ${place(at)}`
    const keep = (looks: TowerLook[]): Edits => { const site = { ...bare, ...(looks.length ? { looks } : {}) }, { site: _s, ...rest } = edits; return siteCount(site) ? { ...rest, site } : rest }
    if (c.do === 'usual_tower') { if (!old) throw new RestyleError(`The ${named} is as the others already.`); said.push(`${named} is as it was`); return keep(others) }
    if (c.size !== undefined && n.tower.of === 'gate') throw new RestyleError('The size of a gate tower follows from its gate. Height, roof and pitch can be changed.')
    const own = { ...(c.height === undefined ? {} : { height: c.height }), ...(c.size === undefined ? {} : { size: c.size }), ...(c.roof === undefined ? {} : { roof: c.roof }), ...(c.pitch === undefined ? {} : { pitch: c.pitch }) }
    if (!Object.keys(own).length) throw new RestyleError('It is not said what to change in the tower: height, size, roof or pitch.')
    if (!old && others.length >= MOST_LOOKS) throw new RestyleError(`No more than ${MOST_LOOKS} towers can have a look of their own.`)
    said.push(`${named}: ${Object.entries(own).map(([k, v]) => `${k} ${typeof v === 'number' ? `${Math.round(v * 100)}%` : v}`).join(', ')}`)
    return keep([...others, { ...old, ...own, at: [...at] }])
  }
  if (c.do === 'wall' || c.do === 'build' || c.do === 'raze_wall' || c.do === 'rebuild_wall' || c.do === 'usual_wall') return rewall(edits, c, map, now, said)
  if (c.do === 'unland') {
    const i = was.land.findLastIndex(p => pointInRing(c.at, p.ring))
    if (i < 0) throw new RestyleError(`At ${place(c.at)} the ground is as in the city.`)
    said.push(`the ground at ${place(centroid(was.land[i]!.ring))} is as it was`)
    return next({ land: was.land.filter((_, k) => k !== i) })
  }
  if (was.land.length >= MOST_PATCHES) throw new RestyleError(`A city can have no more than ${MOST_PATCHES} ground edits.`)
  const lift = c.how === 'raise' || c.how === 'lower', by = c.by ?? 3
  if (lift && (by < LIFT[0] || by > LIFT[1])) throw new RestyleError(`The ground can be raised or lowered by ${LIFT[0]}–${LIFT[1]} m.`)
  if (!c.ring && !c.at) throw new RestyleError('It is not said where the ground is: ring, or at with radius, is needed.')
  const radius = c.radius ?? 12, two = (v: number) => Math.round(v * 100) / 100 + 0
  if (!c.ring && (radius < PATCH[0] || radius > PATCH[1])) throw new RestyleError(`Radius of the area: from ${PATCH[0]} to ${PATCH[1]} m.`)
  let ring: Pt[] = c.ring ? c.ring.map((p): Pt => [two(p[0]), two(p[1])]) : Array.from({ length: 20 }, (_, i): Pt => [two(c.at![0] + Math.cos((i * Math.PI) / 10) * radius), two(c.at![1] + Math.sin((i * Math.PI) / 10) * radius)])
  if (signedArea(ring) < 0) ring = ring.reverse()
  const b = bounds([ring]), wide = b.maxX - b.minX, deep = b.maxY - b.minY
  if (ring.length < 3 || signedArea(ring) < 20 || Math.max(wide, deep) > PATCH[1] * 2) throw new RestyleError(`Area of ground: from 20 m² to ${PATCH[1] * 2} m across.`)
  const patch: LandPatch = { ring, how: c.how, ...(lift ? { by } : {}), ...(c.how === 'level' && c.to !== undefined ? { to: c.to } : {}) }, high = city.height ? [centroid(ring), ...ring].map(p => city.height!(...p)) : []
  said.push(`area of ground ${Math.round(wide)} × ${Math.round(deep)} m at ${place(centroid(ring))} ${HOW[c.how]}${lift ? ` by ${by} m` : patch.to !== undefined ? ` to ${patch.to} m` : ''}${high.length ? `; its height was ${Math.min(...high).toFixed(1)}–${Math.max(...high).toFixed(1)} m above the water` : ''}`)
  return next({ land: [...was.land, patch] })
}

/** The name of a wall in what is told about it. */
export const wallTitle = (u: Unit): string => (u.sort === 'fence' ? `fence ${u.key}` : `${u.solid ? 'castle block' : u.wood ? 'palisade' : u.castle ? 'castle wall' : 'wall'} ${u.key}`)
const FIELDS = ['height', 'thick', 'material', 'top', 'kind', 'round', 'towers', 'open'] as const, OF_FENCE: ReadonlySet<string> = new Set(['height', 'kind', 'round', 'open'])
/** One change of a wall or a fence. */
function rewall(edits: Edits, c: Extract<SiteChange, { do: 'wall' | 'build' | 'raze_wall' | 'rebuild_wall' | 'usual_wall' }>, map: Terrain, now: Terrain, said: string[]): Edits {
  const w = map.barriers, site = edits.site ?? noSite(), was = site.walls ?? {}
  if (!w) throw new RestyleError('The walls of this city cannot be changed.')
  const keep = (walls: Walling, more: Partial<typeof site> = {}): Edits => {
    const { walls: _, ...bare } = { ...site, ...more }, next = { ...bare, ...(Object.keys(walls).length ? { walls } : {}) }, { site: _s, ...rest } = edits, out: Edits = siteCount(next) ? { ...rest, site: next } : rest
    vacant(map, now, out)
    const then = standing(map, out.streets, out.site), lost = then.houses.flatMap((h, id) => (h.gone && !now.houses[id]!.gone ? [id] : [])), back = now.houses.flatMap((h, id) => (h.gone && !then.houses[id]!.gone ? [id] : []))
    if (lost.length) said.push(`houses in the way are gone: ${lost.slice(0, 12).map(id => `#${id}`).join(', ')}${lost.length > 12 ? ` and ${lost.length - 12} more` : ''}`)
    const tight = (e: Edits): Pt[] => walledIn(map, e.streets, e.site?.walls)?.crowded ?? [], had = tight(edits), crowded = tight(out).filter(p => !had.some(q => dist(p, q) < 0.6))
    if (crowded.length) said.push(`not built, another tower is too close: towers at ${crowded.slice(0, 12).map(p => place(p)).join(', ')}`)
    if (back.length) said.push(`houses are back: ${back.slice(0, 12).map(id => `#${id}`).join(', ')}${back.length > 12 ? ` and ${back.length - 12} more` : ''}`)
    return out
  }
  const lined = (line: readonly Spot[], closed: boolean): Pt[] => {
    const pts = line.map((p): Pt => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]).filter((p, i, all) => !i || dist(p, all[i - 1]!) > 0.5)
    if (closed && pts.length > 2 && dist(pts[0]!, pts.at(-1)!) < 0.5) pts.pop()
    const long = lengthOf({ line: pts, closed })
    if (pts.length < (closed ? 3 : 2) || pts.length > MOST_NODES || long < WALL_LENGTH[0] || long > WALL_LENGTH[1]) throw new RestyleError(`A line of a wall or a fence needs ${closed ? 3 : 2}–${MOST_NODES} points and a length of ${WALL_LENGTH[0]}–${WALL_LENGTH[1]} m.`)
    return pts
  }
  /** The edit with these values, checked as a file is. */
  const dressed = (old: WallEdit, set: WallSet, sort: Unit['sort'], solid?: boolean): WallEdit => {
    const next: Record<string, unknown> = { ...old }
    for (const k of FIELDS) {
      if (!(k in set) || set[k] === undefined) continue
      if (set[k] !== null && (sort === 'fence' ? !OF_FENCE.has(k) : k === 'kind')) throw new RestyleError(sort === 'fence' ? `A fence has no ${k}. It has kind, height, round and open.` : 'Only fences have a kind; a wall has a material.')
      if (set[k] !== null && solid && k !== 'height' && k !== 'top' && k !== 'material') throw new RestyleError('A solid block of a castle can only change its height, top and material, or be removed.')
      if (set[k] === null) delete next[k]
      else { next[k] = set[k]; const clean = (cleanWall({ ...next }) as Record<string, unknown>)[k]; if (clean === undefined && !(k === 'open' && !(set[k] as number[]).length)) throw new RestyleError(`${k}: ${JSON.stringify(set[k])} does not fit.`); if (typeof clean === 'number' && clean !== set[k]) throw new RestyleError(`${k}: ${clean} is the limit.`) }
    }
    return cleanWall(next)
  }
  if (c.do === 'build') {
    const own = Object.keys(was).filter(k => k[0] === 'n')
    if (own.length >= MOST_OWN_WALLS) throw new RestyleError(`A city can have no more than ${MOST_OWN_WALLS} walls and fences of your own.`)
    const line = lined(c.line, !!c.closed), key = `n${Math.max(0, ...own.map(k => Number(k.slice(1)))) + 1}`, e = dressed({ sort: c.sort, line, ...(c.closed ? { closed: true } : {}), ...(c.sort === 'wall' ? { towers: towersAlong(line, !!c.closed) } : { kind: 'planks' }) }, c.set ?? {}, c.sort)
    said.push(`new ${c.sort} ${key}, ${Math.round(lengthOf({ line, closed: !!c.closed }))} m long${c.closed ? ', closed' : ''}`)
    const out = keep({ ...was, [key]: e })
    if (c.sort === 'wall') { const made = walledIn(map, out.streets, out.site?.walls)!.circuits.at(-1)!; said.push(made.gates.length ? `gates where streets go through: ${made.gates.map(g => place(g.pos)).join(', ')}` : 'no street goes through it, so it has no gate') }
    return out
  }
  const u = unitNow(w, was, c.key), old = was[c.key] ?? {}
  if (!u) throw new RestyleError(`There is no wall or fence “${c.key}”. editor_state with walls lists them.`)
  const { [c.key]: _, ...others } = was, named = wallTitle(u)
  if (c.do === 'raze_wall') {
    if (old.gone) throw new RestyleError(`The ${named} is gone already.`)
    said.push(`removed ${named}`)
    return keep(c.key[0] === 'n' ? others : { ...others, [c.key]: { ...old, gone: true } })
  }
  if (c.do === 'rebuild_wall') {
    if (!old.gone) throw new RestyleError(`The ${named} stands already.`)
    const { gone: _g, ...rest } = old
    said.push(`${named} is back`)
    return keep(Object.keys(rest).length ? { ...others, [c.key]: rest } : others)
  }
  if (c.do === 'usual_wall') {
    if (c.key[0] === 'n') throw new RestyleError('A wall of your own has no other shape on the map; raze_wall removes it.')
    if (!was[c.key]) throw new RestyleError(`The ${named} is as on the map.`)
    said.push(`${named} is as on the map`)
    return keep(others)
  }
  const { line, closed } = c.set, { gone: _g, ...bare } = old
  let next: WallEdit = bare, looks = site.looks, towers = site.towers
  if (line !== undefined) {
    if (u.solid && line) throw new RestyleError('A solid block of a castle keeps its place.')
    if (line === null) { const { line: _l, closed: _c, towers: _t, open: _o, ...rest } = bare; if (c.key[0] === 'n') throw new RestyleError('A wall of your own needs a line.'); next = rest } else {
      const ring = closed ?? u.closed, to = lined(line, ring), { closed: _c, ...rest } = bare
      next = { ...rest, line: to, ...(ring ? { closed: true } : {}), ...(u.sort === 'wall' ? { towers: c.set.towers ?? (to.length === u.line.length ? u.towers : to.flatMap((p, i) => (u.towers.some(k => dist(u.line[k]!, p) < 1) ? [i] : []))) } : {}), ...(to.length === u.line.length ? {} : { open: c.set.open ?? [] }) }
      // A tower that moves takes its own look with it.
      if (to.length === u.line.length && u.sort === 'wall') { const moved = (at: Pt): Pt => { const i = u.towers.find(k => dist(u.line[k]!, at) < 0.6); return i === undefined ? at : to[i]! }; looks = looks?.map(l => ({ ...l, at: moved(l.at) })); towers = towers.map(moved) }
    }
  } else if ((c.set.towers || c.set.open?.length) && !bare.line) next = { ...bare, line: u.line, ...(u.closed ? { closed: true } : {}), ...(u.sort === 'wall' ? { towers: u.towers } : {}) }
  const e = dressed(next, c.set, u.sort, u.solid)
  const told = FIELDS.filter(k => k in c.set && k !== 'towers' && k !== 'open').map(k => (c.set[k] === null ? `${k} as in the city` : `${k} ${typeof c.set[k] === 'number' ? `${Math.round((c.set[k] as number) * 100)}%` : String(c.set[k])}`))
  said.push(`${named}: ${[...(line ? [`new line, ${Math.round(lengthOf({ line: e.line!, closed: !!e.closed }))} m`] : line === null ? ['line as on the map'] : []), ...(c.set.towers !== undefined ? [`${e.towers?.length ?? u.towers.length} towers`] : []), ...(c.set.open !== undefined ? [`${e.open?.length ?? 0} open stretches`] : []), ...told].join(', ') || 'nothing changed'}`)
  return keep(Object.keys(e).length ? { ...others, [c.key]: e } : others, { towers, ...(looks ? { looks } : {}) })
}

const place = (p: Spot) => `[${p.map(Math.round).join(', ')}]`
/** Another surface of the way at a point. */
function repave(edits: Edits, at: Spot, set: NonNullable<Restyle['roads']>[number]['set'], city: Scope, said: string[]): Edits {
  const land = city.terrain?.(), key = land && wayAt(at, { ...land, main: land.main ?? 0, own: edits.streets?.ways ?? [], half: city.halfRoad ?? 3 }, 12)
  if (!key) throw new RestyleError(`There is no road or street near ${place(at)}. Gaps between houses that the map does not name follow the option roads.street.`)
  const name = `Road ${key} at ${place(at)}`, { ways: was, ...others } = edits
  let all: Record<string, WayEdit> = { ...was }
  if (set) for (const [field, raw] of Object.entries(set)) {
    const value = raw ?? undefined, clean = value === undefined ? undefined : (cleanEdits({ ways: { 0: { [field]: value } } }).ways?.[0] as Record<string, unknown> | undefined)?.[field]
    if (!same(clean, value)) throw new RestyleError(`${name}, field “${field}”: ${show(value)} does not fit.`)
    all = edited(all, key, field as keyof WayEdit, value)
    said.push(`${name}, ${field}: ${value === undefined ? 'same as the city' : show(value)}`)
  } else { delete all[key]; said.push(`${name}: same as the city`) }
  return Object.keys(all).length ? { ...others, ways: all } : others
}
/** One change of the streets of a finished map. */
function relay(edits: Edits, c: StreetChange, city: Scope, said: string[]): Edits {
  const land = city.terrain?.(), was = edits.streets ?? noStreets()
  if (!land) throw new RestyleError('The streets of this city cannot be changed.')
  const now = standing(land, was, edits.site), gone = new Set(now.houses.flatMap((h, id) => (h.gone ? [id] : [])))
  const next = (s: Partial<typeof was>): Edits => { const streets = { ...was, ...s }, { streets: _, ...rest } = edits, out = isUsual(streets) ? rest : { ...rest, streets }; vacant(land, now, out); return out }
  const houseOf = (id: number) => { const h = land.houses[id]; if (!h) throw new RestyleError(`There is no house ${id}. find_buildings gives the numbers.`); return h }
  if (c.do === 'lay') {
    const width = c.width ?? 3
    if (width < WAY[0] || width > WAY[1]) throw new RestyleError(`Width of a street: from ${WAY[0]} to ${WAY[1]} m.`)
    if (was.ways.length >= MOST_WAYS) throw new RestyleError(`A city can have no more than ${MOST_WAYS} own streets.`)
    let w: ReturnType<typeof leadWay>
    try { w = leadWay(now, c.line, width) } catch (e) { throw e instanceof WayError ? new RestyleError(e.message) : e }
    const away = w.loose.map(i => { const p = w.line.at(i ? -1 : 0)!, n = nearestStreet(p, now.streets); return `the ${i ? 'end' : 'start'} ${place(p)} did not reach a street${n ? `, ${Math.round(n.away)} m to the nearest one` : ''}` })
    said.push(`new street ${width} m wide, ${Math.round(w.line.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - w.line[i - 1]![0], p[1] - w.line[i - 1]![1]) : 0), 0))} m long, from ${place(w.line[0]!)} to ${place(w.line.at(-1)!)}; ${w.razed.length ? `razed houses ${w.razed.map(id => `#${id}`).join(', ')}` : 'no houses touched'}${away.length ? `; ${away.join('; ')}` : '; both ends join streets'}`)
    return next({ ways: [...was.ways, { line: w.line, width }] })
  }
  if (c.do === 'close') {
    const n = nearestStreet(c.at, was.ways.map(w => ({ pts: w.line, width: w.width })))
    if (!n || n.away > 12) throw new RestyleError(`There is no street laid by hand near ${place(c.at)}. Streets of the city itself cannot be removed here, that is done in the plan.`)
    said.push(`removed the own street at ${place(n.at)}, the houses razed for it are back`)
    // The surfaces of the later ones move up with them.
    const i = was.ways.findIndex(w => w.line === n.street.pts), left = next({ ways: was.ways.filter((_, k) => k !== i) }), { ways, ...rest } = left
    if (!ways) return left
    const moved = Object.fromEntries(Object.entries(ways).flatMap(([k, e]) => { const o = k.startsWith('o') ? Number(k.slice(1)) : -1; return o === i ? [] : [[o > i ? `o${o - 1}` : k, e]] }))
    return Object.keys(moved).length ? { ...rest, ways: moved } : rest
  }
  if (c.do === 'raze') {
    if (houseOf(c.house).role !== 'house') throw new RestyleError(`Building ${c.house}: the castle and churches cannot be razed.`)
    if (gone.has(c.house)) throw new RestyleError(`House ${c.house} is razed already.`)
    said.push(`razed house #${c.house}`)
    return next({ razed: [...was.razed, c.house] })
  }
  if (c.do === 'rebuild') {
    houseOf(c.house)
    if (!was.razed.includes(c.house)) throw new RestyleError(gone.has(c.house) ? `An own street runs where house ${c.house} stood. Remove it first: close.` : `House ${c.house} stands in its place.`)
    said.push(`house #${c.house} is back`)
    return next({ razed: was.razed.filter(id => id !== c.house) })
  }
  if (c.do === 'level') {
    const all = city.flights?.() ?? [], i = flightAt(c.at, all)
    if (i === null) throw new RestyleError(`There are no street stairs near ${place(c.at)}. The steps at the door of a house go with the house. look_at_screen tells where stairs are.`)
    const pts = all[i]!.pts
    said.push(`the stairs at ${place(pts[pts.length >> 1]!)} became a smooth slope`)
    return next({ plain: [...was.plain, pts[pts.length >> 1]!.map(v => Math.round(v * 100) / 100) as unknown as readonly [number, number]] })
  }
  const back = was.plain.map(p => ({ p, d: Math.hypot(p[0] - c.at[0], p[1] - c.at[1]) })).sort((a, b) => a.d - b.d)[0]
  if (!back || back.d > 20) throw new RestyleError(`There are no removed stairs near ${place(c.at)}.`)
  said.push(`the stairs at ${place(back.p)} are back`)
  return next({ plain: was.plain.filter(p => p !== back.p) })
}
