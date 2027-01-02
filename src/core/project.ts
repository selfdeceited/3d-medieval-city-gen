import { isUnitKey, MOST_NODES, MOST_OWN_WALLS, WALL_HEIGHT, WALL_THICK, type WallEdit, type Walling } from './walling.ts'
import { tr } from './lang.ts'
import type { DistrictEdit, Edits, HouseEdit } from './edits.ts'
import { TURRET_SIZE } from './crowns.ts'
import { BRIDGE_WISHES, TEMPLE_STYLES, CHOICES, defaultOptions, LIMITS, type CastlePlan, type StyleOptions, type TemplePlan } from './options.ts'
import { CityFormatError } from './parse.ts'
import type { BridgeKind } from './bridges.ts'
import { HALL_FORMS } from './halls.ts'
import { felling, MOST_FELLED } from './felling.ts'
import type { SquareEdit, WayEdit } from './paving.ts'
import { cleanModels, type Model } from './models.ts'
import { isPlace, isUsualThing, modelOf, MOST_THINGS, type Thing, type ThingKind } from './things.ts'
import { isUsual, LONGEST, MOST_WAYS, WAY, type StreetEdits } from './relay.ts'
import { LIFT, MOST_LOOKS, MOST_PATCHES, noSite, PITCH, siteCount, TOWER_HEIGHT, TOWER_SIZE, type LandHow, type SiteEdits, type TowerLook } from './site.ts'
import { isKind } from './trades.ts'
import { isWard } from './wards.ts'

/** A city with everything the user did to it. The map is stored inside, so building ids stay valid. */
export interface Project {
  name: string
  /** MFCG export, as text. */
  map: string
  /** The famous city that it began as, by its file. */
  city?: string
  /** Generator seed, when known. */
  seed?: number
  options: StyleOptions
  edits: Edits
  hour?: number
  /** Eye and target in scene coordinates. */
  camera?: number[]
  /** Saved points of the photo mode. */
  shots?: Shot[]
}

/** Eye and target in scene coordinates, with heights above the ground. `foot`: seen by a walker. */
export interface Shot { view: number[]; foot: boolean }
export const MOST_SHOTS = 12

const FORMAT = 'city-upscale-3d', VERSION = 1

export function writeProject({ map, ...rest }: Project): string { return JSON.stringify({ format: FORMAT, version: VERSION, ...rest, map: JSON.parse(map) as unknown }) }

type Json = Record<string, unknown>
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const number = (v: unknown, min: number, max: number): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : undefined)
const colour = (v: unknown): string | undefined => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : undefined)
const colours = (v: unknown): string[] | undefined => { const c = Array.isArray(v) ? v.slice(0, 12).filter(x => colour(x)) as string[] : []; return c.length ? c : undefined }
const among = <T extends string>(items: readonly (readonly [T, string])[], v: unknown): T | undefined => items.find(([k]) => k === v)?.[0]

/** Null when the text is something else, such as a plain MFCG export. Bad values fall back to the defaults. */
export function readProject(text: string): Project | null {
  let j: unknown
  try { j = JSON.parse(text) } catch { return null }
  if (!isObject(j) || j.format !== FORMAT) return null
  if (typeof j.version !== 'number' || j.version > VERSION) throw new CityFormatError(tr('The project was saved by a newer version of the app.'))
  if (!isObject(j.map)) throw new CityFormatError(tr('The project file has no city map.'))
  const p: Project = { name: typeof j.name === 'string' && j.name.trim() ? j.name.slice(0, 80) : tr('City'), map: JSON.stringify(j.map), options: cleanOptions(j.options), edits: cleanEdits(j.edits) }
  if (typeof j.city === 'string' && /^[a-z-]{1,40}$/.test(j.city)) p.city = j.city
  const seed = number(j.seed, 0, Number.MAX_SAFE_INTEGER), hour = number(j.hour, 0, 24)
  if (seed !== undefined) p.seed = seed
  if (hour !== undefined) p.hour = hour
  const pose = (v: unknown): v is number[] => Array.isArray(v) && v.length === 6 && v.every(n => number(n, -1e5, 1e5) === n)
  if (pose(j.camera)) p.camera = j.camera
  const shots = Array.isArray(j.shots) ? j.shots.flatMap((s: unknown): Shot[] => (isObject(s) && pose(s.view) ? [{ view: s.view, foot: s.foot === true }] : [])).slice(0, MOST_SHOTS) : []
  if (shots.length) p.shots = shots
  return p
}

/** Options that are one of a list. */
export const ENUMS: Record<string, readonly (readonly [string, string])[]> = { 'ruins.kind': CHOICES.ruin, 'buildings.roofCover': CHOICES.cover, 'buildings.openings': CHOICES.openings, 'buildings.gables': CHOICES.gables, 'buildings.framing': CHOICES.framing, 'walls.material': CHOICES.rampart, 'trades.fronts': CHOICES.fronts, 'buildings.ridges': CHOICES.ridges, 'walls.towerPlan': CHOICES.towerPlan, 'walls.merlons': CHOICES.merlon, 'bridges.main': BRIDGE_WISHES, 'bridges.foot': BRIDGE_WISHES, 'fences.kind': [['map', ''], ['none', ''], ...CHOICES.fence], 'landmarks.temple': CHOICES.temple, 'landmarks.masonry': CHOICES.masonry, 'landmarks.cathedral': CHOICES.cathedral, 'landmarks.castle': CHOICES.castle, 'environment.flora': CHOICES.flora, 'environment.goods': CHOICES.goods, 'fantasy.kind': CHOICES.flavour, 'walls.towerRoof': CHOICES.towerRoof, 'land.shape': CHOICES.land, 'land.side': CHOICES.side, 'weather.kind': CHOICES.weather, 'weather.from': CHOICES.wind, 'night.lighthouse': CHOICES.lighthouse, 'roads.main': CHOICES.paving, 'roads.street': CHOICES.paving, 'roads.square': CHOICES.paving, 'roads.country': CHOICES.paving }

/** Follows the shape of the default options, so files from older versions get the new settings too. */
export function cleanOptions(v: unknown): StyleOptions {
  const walk = (base: unknown, given: unknown, path: string): unknown => {
    if (typeof base === 'number') { const [a, b] = LIMITS[path] ?? [base, base]; return number(given, a, b) ?? base }
    if (typeof base === 'boolean') return typeof given === 'boolean' ? given : base
    if (Array.isArray(base)) return colours(given) ?? base
    if (typeof base === 'string') return (ENUMS[path] ? among(ENUMS[path], given) : colour(given)) ?? base
    return Object.fromEntries(Object.entries(base as Json).map(([k, b]) => [k, walk(b, isObject(given) ? given[k] : undefined, path ? `${path}.${k}` : k)]))
  }
  const o = walk(defaultOptions(), v, '') as StyleOptions
  // Whoever had no trees at all wants no orchards either.
  if (isObject(v) && isObject(v.environment) && v.environment.trees === 0 && v.environment.orchards === undefined) o.environment.orchards = 0
  // Before landforms the castle hill followed the strength of the relief.
  if (isObject(v) && isObject(v.environment) && !isObject(v.land)) o.land.castle = Math.round(18 * o.environment.relief)
  // Walls of brick used to be a switch.
  if (isObject(v) && isObject(v.walls) && v.walls.brick === true && v.walls.material === undefined) o.walls.material = 'brick'
  // Houses used to be built of the stone of the walls.
  if (isObject(v) && !(isObject(v.buildings) && v.buildings.stoneColour !== undefined)) o.buildings.stoneColour = o.walls.stoneColour
  // All bridges for carts used to be of stone.
  if (isObject(v) && !isObject(v.bridges)) o.bridges = { main: 'stone', foot: 'wood' }
  // Roofs used to lie as each house asked.
  if (isObject(v) && !(isObject(v.buildings) && v.buildings.ridges !== undefined)) o.buildings.ridges = 'free'
  return o
}

function cleanPlaces(v: unknown, models: Readonly<Record<string, Model>>): Record<string, Thing[]> {
  const out: Record<string, Thing[]> = {}, near = (x: unknown) => number(x, -1e5, 1e5)
  // An empty list is kept: it is a place the user cleared.
  if (isObject(v)) for (const [key, list] of Object.entries(v).slice(0, 20000)) if (isPlace(key) && Array.isArray(list)) out[key] = list.slice(0, MOST_THINGS).flatMap((t: unknown): Thing[] => {
    if (!isObject(t) || !(isUsualThing(t.kind) || (typeof t.kind === 'string' && Object.hasOwn(models, modelOf(t.kind) ?? '')))) return []
    const x = near(t.x), y = near(t.y), up = number(t.up, 0, 60)
    return x === undefined || y === undefined ? [] : [{ kind: t.kind as ThingKind, x, y, turn: number(t.turn, -100, 100) ?? 0, v: Math.round(number(t.v, 0, 999) ?? 0), ...(up === undefined ? {} : { up }) }]
  })
  return out
}

const HOWS: readonly LandHow[] = ['smooth', 'level', 'raise', 'lower']
const pointOf = (p: unknown): [number, number] | undefined => { const a = Array.isArray(p) ? number(p[0], -1e5, 1e5) : undefined, b = Array.isArray(p) ? number(p[1], -1e5, 1e5) : undefined; return a === undefined || b === undefined ? undefined : [a, b] }
const pointsOf = (v: unknown, most: number): [number, number][] => (Array.isArray(v) ? v.slice(0, most).flatMap(p => { const q = pointOf(p); return q ? [q] : [] }) : [])
const TOPS = [...CHOICES.merlon, ['none', '']] as const
/** One change of a wall or a fence; what makes no sense is left out. */
export function cleanWall(v: unknown): WallEdit {
  if (!isObject(v)) return {}
  const line = pointsOf(v.line, MOST_NODES), n = line.length, closed = v.closed === true && n > 2, numbers = (x: unknown, most: number) => (Array.isArray(x) ? [...new Set(x.filter((k): k is number => Number.isInteger(k) && k >= 0 && k < most))].sort((a, b) => a - b) : [])
  const height = number(v.height, ...WALL_HEIGHT), thick = number(v.thick, ...WALL_THICK), round = number(v.round, 0, 1), material = among(CHOICES.rampart, v.material), top = among(TOPS, v.top), kind = among(CHOICES.fence, v.kind), towers = numbers(v.towers, n > 1 ? n : MOST_NODES), open = numbers(v.open, n > 1 ? (closed ? n : n - 1) : MOST_NODES)
  return {
    ...(n > 1 && (v.sort === 'wall' || v.sort === 'fence') ? { sort: v.sort } : {}), ...(v.gone === true ? { gone: true as const } : {}), ...(n > 1 ? { line, ...(closed ? { closed: true as const } : {}) } : {}), ...(Array.isArray(v.towers) ? { towers } : {}), ...(open.length ? { open } : {}),
    ...(height ? { height } : {}), ...(thick ? { thick } : {}), ...(round === undefined ? {} : { round }), ...(material ? { material } : {}), ...(top ? { top } : {}), ...(kind ? { kind } : {}),
  }
}
function cleanWalls(v: unknown): Walling {
  const out: Walling = {}
  let own = 0
  if (isObject(v)) for (const [k, e] of Object.entries(v).slice(0, 20000)) {
    if (!isUnitKey(k)) continue
    const c = cleanWall(e)
    if (k[0] === 'n' ? c.sort && c.line && !c.gone && own++ < MOST_OWN_WALLS : Object.keys(c).length) { const { sort, ...rest } = c; out[k] = k[0] === 'n' ? c : rest; void sort }
  }
  return out
}
function cleanSite(v: unknown): SiteEdits | undefined {
  if (!isObject(v)) return undefined
  const s = noSite()
  if (isObject(v.moved)) for (const [id, m] of Object.entries(v.moved)) { const at = isObject(m) ? pointOf(m.at) : undefined; if (/^\d{1,6}$/.test(id) && at) s.moved[id] = { at, turn: number((m as Json).turn, -360, 360) ?? 0 } }
  s.towers = pointsOf(v.towers, 500)
  if (Array.isArray(v.land)) s.land = v.land.slice(0, MOST_PATCHES).flatMap(p => {
    const ring = isObject(p) ? pointsOf(p.ring, 80) : [], how = isObject(p) ? HOWS.find(h => h === p.how) : undefined
    if (ring.length < 3 || !how) return []
    const by = number((p as Json).by, ...LIFT), to = number((p as Json).to, 0, 300)
    return (how === 'raise' || how === 'lower') && by === undefined ? [] : [{ ring, how, ...(by === undefined ? {} : { by }), ...(to === undefined ? {} : { to }) }]
  })
  const looks = (Array.isArray(v.looks) ? v.looks.slice(0, MOST_LOOKS) : []).flatMap((l): TowerLook[] => {
    const at = isObject(l) ? pointOf(l.at) : undefined
    if (!at) return []
    const o = l as Json, height = number(o.height, ...TOWER_HEIGHT), size = number(o.size, ...TOWER_SIZE), pitch = number(o.pitch, ...PITCH), roof = among(CHOICES.towerRoof, o.roof)
    return height ?? size ?? pitch ?? roof ? [{ at, ...(height ? { height } : {}), ...(size ? { size } : {}), ...(pitch ? { pitch } : {}), ...(roof ? { roof } : {}) }] : []
  })
  if (looks.length) s.looks = looks
  const walls = cleanWalls(v.walls)
  if (Object.keys(walls).length) s.walls = walls
  return siteCount(s) ? s : undefined
}

function cleanStreets(v: unknown): StreetEdits | undefined {
  if (!isObject(v)) return undefined
  const list = (x: unknown, most: number): unknown[] => (Array.isArray(x) ? x.slice(0, most) : []), points = pointsOf
  const s: StreetEdits = {
    ways: list(v.ways, MOST_WAYS).flatMap(w => { const line = isObject(w) ? points(w.line, LONGEST * 2) : [], width = isObject(w) ? number(w.width, ...WAY) : undefined; return line.length > 1 && width !== undefined ? [{ line, width }] : [] }),
    razed: [...new Set(list(v.razed, 20000).filter((n): n is number => Number.isInteger(n) && (n as number) >= 0))], plain: points(v.plain, 2000),
  }
  return isUsual(s) ? undefined : s
}

export function cleanEdits(v: unknown): Edits {
  const clean = <T extends object>(all: unknown, one: (e: Json) => T): Record<string, T> => {
    const out: Record<string, T> = {}
    if (isObject(all)) for (const [id, e] of Object.entries(all)) {
      if (!/^(-1|\d{1,6})$/.test(id) || !isObject(e)) continue
      const kept = Object.fromEntries(Object.entries(one(e)).filter(([, x]) => x !== undefined)) as T
      if (Object.keys(kept).length) out[id] = kept
    }
    return out
  }
  const whole = (x: unknown, max: number) => { const n = number(x, 1, max); return n === undefined ? undefined : Math.round(n) }
  const given = isObject(v) ? v : {}, streets = cleanStreets(given.streets), site = cleanSite(given.site), models = cleanModels(given.models), known = (id: unknown): id is string => typeof id === 'string' && Object.hasOwn(models, id)
  const swaps = isObject(given.swaps) ? Object.fromEntries(Object.entries(given.swaps).filter(([k, id]) => isUsualThing(k) && known(id))) as Edits['swaps'] & object : {}
  const halls = isObject(given.halls) ? Object.fromEntries(Object.entries(given.halls).filter(([k, form]) => /^\d{1,3}$/.test(k) && form !== 'none' && HALL_FORMS.some(([f]) => f === form))) as Edits['halls'] & object : {}
  const bridges = isObject(given.bridges) ? Object.fromEntries(Object.entries(given.bridges).flatMap(([k, v]): [string, BridgeKind][] => { const kind = among(CHOICES.bridge, v); return /^\d{1,4}$/.test(k) && kind ? [[k, kind]] : [] })) : {}
  const felled = felling([], pointsOf(given.felled, MOST_FELLED), true)
  const squares = clean(given.squares, (e): { [K in keyof SquareEdit]: SquareEdit[K] | undefined } => ({ paving: among(CHOICES.paving, e.paving), colour: colour(e.colour), blend: number(e.blend, 0, 1), roads: typeof e.roads === 'boolean' ? e.roads : undefined })) as Record<string, SquareEdit>
  const ways = isObject(given.ways) ? Object.fromEntries(Object.entries(given.ways).flatMap(([k, e]): [string, WayEdit][] => {
    // One laid by the user has a surface only as long as it is there.
    if (!/^(\d{1,6}|o\d{1,2})$/.test(k) || !isObject(e) || (k.startsWith('o') && Number(k.slice(1)) >= (streets?.ways.length ?? 0))) return []
    const paving = among(CHOICES.paving, e.paving), tint = colour(e.colour), blend = number(e.blend, 0, 1), kept = { ...(paving ? { paving } : {}), ...(tint ? { colour: tint } : {}), ...(blend === undefined ? {} : { blend }) }
    return Object.keys(kept).length ? [[k, kept]] : []
  })) : {}
  return {
    ...(Object.keys(models).length ? { models } : {}), ...(Object.keys(swaps).length ? { swaps } : {}),
    ...(streets ? { streets } : {}), ...(site ? { site } : {}), ...(Object.keys(halls).length ? { halls } : {}), ...(Object.keys(bridges).length ? { bridges } : {}), ...(felled.length ? { felled } : {}),
    ...(Object.keys(squares).length ? { squares } : {}), ...(Object.keys(ways).length ? { ways } : {}),
    houses: clean(given.houses, (e): { [K in keyof HouseEdit]: HouseEdit[K] | undefined } => ({
      kind: isKind(e.kind) ? e.kind : undefined, ruin: e.ruin === 'none' ? 'none' : among(CHOICES.ruin, e.ruin), floors: whole(e.floors, 8), walls: among(CHOICES.walls, e.walls), roof: among(CHOICES.roof, e.roof), cover: among(CHOICES.cover, e.cover),
      openings: among(CHOICES.openings, e.openings), gables: among(CHOICES.gables, e.gables), turret: among(CHOICES.turret, e.turret), turretSize: number(e.turretSize, ...TURRET_SIZE), turretPitch: number(e.turretPitch, ...PITCH), temple: among(CHOICES.cathedral.slice(1), e.temple) as TemplePlan | undefined, style: among(TEMPLE_STYLES, e.style), castle: among(CHOICES.castle.slice(1), e.castle) as CastlePlan | undefined, fantasy: number(e.fantasy, 0, 1),
      wallColour: colour(e.wallColour), roofColour: colour(e.roofColour), model: known(e.model) ? e.model : undefined,
    })) as Record<string, HouseEdit>,
    districts: clean(given.districts, (e): { [K in keyof DistrictEdit]: DistrictEdit[K] | undefined } => ({
      ward: isWard(e.ward) ? e.ward : undefined, minFloors: whole(e.minFloors, 6), maxFloors: whole(e.maxFloors, 8), stone: number(e.stone, 0, 1), brick: number(e.brick, 0, 1), logs: number(e.logs, 0, 1), planks: number(e.planks, 0, 1), openings: among(CHOICES.openings, e.openings), fantasy: number(e.fantasy, 0, 1), timber: number(e.timber, 0, 1), roof: among(CHOICES.roof, e.roof), roofCover: among(CHOICES.cover, e.roofCover),
      wallColours: colours(e.wallColours), roofColours: colours(e.roofColours), workshops: number(e.workshops, 0, 0.6), shops: number(e.shops, 0, 0.6), things: number(e.things, 0, 2), ruins: number(e.ruins, 0, 1), ruin: among(CHOICES.ruin, e.ruin),
    })) as Record<string, DistrictEdit>,
    places: cleanPlaces(given.places, models),
  }
}
