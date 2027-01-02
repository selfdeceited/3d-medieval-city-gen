import { tr } from '../core/lang.ts'
import { CHARGES, cleanArms, DIVISIONS, TINCTURES, type Arms } from '../core/arms.ts'
import { GREENS, type GreenKind } from '../core/city.ts'
import { centroid, pointInRing, signedArea, type Pt } from '../core/geom.ts'
import { HALL_FORMS, type HallForm } from '../core/halls.ts'
import { WARDS, type Ward } from '../core/wards.ts'

/** Ready sets of dominants: what made people settle here. Any of them can be changed on its own. */
export const SITES = [
  ['plain', tr('Crossroads on a plain')], ['ford', tr('River ford')], ['bay', tr('Sea bay')], ['mouth', tr('Harbour at a river mouth')], ['cape', tr('Cape with a cliff')], ['straits', tr('Strait and inlet')], ['hill', tr('Hill')],
  ['ridges', tr('Meeting ridges')], ['twin', tr('Two banks of a wide river')], ['gorge', tr('Springs under a mountain')], ['loop', tr('River loop')], ['fork', tr('Fork of two rivers')], ['bowl', tr('Bowl with a stream')], ['isle', tr('Island off the coast')], ['ait', tr('Island in a river')],
  ['oxbows', tr('Winding river with oxbow lakes')], ['ravines', tr('Ravines above a stream')], ['range', tr('Under a mountain ridge')],
] as const
/** A number typed as a seed picks among these, so that it always gives the same town. */
export const FIRST_SITES = 15
export type SiteKind = (typeof SITES)[number][0]
export const SEAS = [['none', tr('None')], ['bay', tr('Bay')], ['cape', tr('Cape')], ['strait', tr('Strait')], ['horn', tr('Strait with an inlet')], ['isle', tr('City on an island')]] as const
export const RIVERS = [['none', tr('None')], ['ford', tr('Beside the city')], ['wide', tr('Wide')], ['stream', tr('Stream or canal')], ['loop', tr('Loop')], ['fork', tr('Two rivers meeting')], ['isle', tr('With an island')], ['winding', tr('Winding, with oxbow lakes')], ['ravine', tr('Stream in a ravine')]] as const
export const RELIEFS = [['flat', tr('Plain')], ['hill', tr('Hill')], ['ridge', tr('Ridges')], ['heights', tr('Heights across the water')], ['slope', tr('Slope by the water')], ['bowl', tr('Bowl')], ['range', tr('Mountain ridge behind the city')]] as const
export interface Land { sea: (typeof SEAS)[number][0]; river: (typeof RIVERS)[number][0]; relief: (typeof RELIEFS)[number][0]; /** Hot or healing springs. */ springs: boolean }
const LAND: Record<SiteKind, Land> = {
  plain: { sea: 'none', river: 'none', relief: 'flat', springs: false }, ford: { sea: 'none', river: 'ford', relief: 'flat', springs: false }, bay: { sea: 'bay', river: 'none', relief: 'flat', springs: false },
  mouth: { sea: 'bay', river: 'ford', relief: 'flat', springs: false }, cape: { sea: 'cape', river: 'none', relief: 'flat', springs: false }, straits: { sea: 'horn', river: 'none', relief: 'flat', springs: false },
  hill: { sea: 'none', river: 'none', relief: 'hill', springs: false }, ridges: { sea: 'none', river: 'none', relief: 'ridge', springs: false }, twin: { sea: 'none', river: 'wide', relief: 'heights', springs: false },
  gorge: { sea: 'none', river: 'ford', relief: 'slope', springs: true }, loop: { sea: 'none', river: 'loop', relief: 'flat', springs: false }, fork: { sea: 'none', river: 'fork', relief: 'flat', springs: false }, bowl: { sea: 'none', river: 'stream', relief: 'bowl', springs: true },
  isle: { sea: 'isle', river: 'none', relief: 'flat', springs: false }, ait: { sea: 'none', river: 'isle', relief: 'flat', springs: false },
  oxbows: { sea: 'none', river: 'winding', relief: 'flat', springs: false }, ravines: { sea: 'none', river: 'ravine', relief: 'flat', springs: false }, range: { sea: 'none', river: 'ford', relief: 'range', springs: false },
}
export const SIDES = [['e', tr('east')], ['ne', tr('north-east')], ['n', tr('north')], ['nw', tr('north-west')], ['w', tr('west')], ['sw', tr('south-west')], ['s', tr('south')], ['se', tr('south-east')]] as const
export type Side = (typeof SIDES)[number][0]
export const sideAngle = (s: Side): number => (SIDES.findIndex(([k]) => k === s) * Math.PI) / 4
export const WALLS = [['none', tr('No walls')], ['land', tr('On the land side')], ['full', tr('On all sides')]] as const
export type Walls = (typeof WALLS)[number][0]
/** What became of the wall of the stage before. */
export const INNER = [['none', tr('Pulled down')], ['parts', tr('Parts are left')], ['whole', tr('Stands')]] as const
export type Inner = (typeof INNER)[number][0]
/** What stands before the walls. */
export const OUTSKIRTS = [['none', tr('Open field')], ['inns', tr('Inns')], ['huts', tr('Shacks')], ['all', tr('Inns and shacks')]] as const
export type Outskirts = (typeof OUTSKIRTS)[number][0]
/** Where the ditches are. */
/** Towers of the town wall. */
export const TURRETED = [['none', tr('Only at the gates')], ['few', tr('Few##towers')], ['usual', tr('As usual##towers')], ['dense', tr('Many##towers')]] as const
export type Turreted = (typeof TURRETED)[number][0]
export const MOATS = [['none', tr('No moats')], ['castle', tr('Around the castle')], ['walls', tr('By the city wall')], ['all', tr('By the wall and around the castle')]] as const
export type Moats = (typeof MOATS)[number][0]
export const PINNED = { market: tr('market'), castle: tr('castle'), harbour: tr('harbour'), entry: tr('road in') } as const
/** Why a part of the town began to grow. */
export const NUCLEI = [['market', tr('Marketplace')], ['castle', tr('Castle suburb')], ['harbour', tr('Harbour suburb')], ['springs', tr('Springs quarter')], ['colony', tr('Town across the water')], ['abbey', tr('Monastery suburb')], ['planned', tr('Planned new town')]] as const
export type NucleusKind = (typeof NUCLEI)[number][0]
/** What a centre is called when nobody named it. */
export const usual = (kind: NucleusKind): string => NUCLEI.find(([k]) => k === kind)![1]
export const SHARE: Record<NucleusKind, number> = { market: 1, castle: 0.35, harbour: 0.35, springs: 0.4, colony: 0.4, abbey: 0.22, planned: 0.6 }
export type Pinned = keyof typeof PINNED
/** `must` is never given up silently, `should` is a wish, `free` only records a fact. */
export const STRENGTHS = ['must', 'should', 'free'] as const
export type Strength = (typeof STRENGTHS)[number]

/** A condition on the place of something: a point in metres from the middle of the map, or a side of the town. */
export interface Pin { what: Pinned; at?: Pt; side?: Side; strength: Strength; /** Where the condition comes from. */ source?: string }

/** A place the town grows from. The first market is the middle of the town. */
export interface NucleusWish {
  kind: NucleusKind
  /** Stage of growth in which it appears, from 1. */
  stage?: number
  /** Weight next to the other parts; the main market has 1. */
  share?: number
  /** Side as seen from the main market, or a point in metres. */
  side?: Side
  at?: Pt
  /** On the other side of a river or a strait. */
  across?: boolean
  /** Stands on its own with fields between, like a royal town beside a merchant one. */
  apart?: boolean
  /** Without a wall of its own. */
  open?: boolean
  name?: string
  /** Stays with the place when others come and go: its habits of growth depend on it. */
  id?: number
}
export const TOPS = [['round', tr('Rounded##hill top')], ['flat', tr('Flat##hill top')], ['sharp', tr('Sharp##hill top')], ['crater', tr('Crater')]] as const
export type HillTop = (typeof TOPS)[number][0]
/** What the sides and the top of a height are like. */
export interface HillLook { top?: HillTop; /** 1 is usual, more makes the sides steeper. */ steep?: number; /** 0 = smooth, 1 = all spurs, gullies and passes. */ rough?: number }
/** A height added to the land. */
export interface Hill extends HillLook { at: Pt; /** Metres from the top to the foot. */ radius: number; height: number; /** So many times longer than wide. */ long?: number; /** Where its long side goes, degrees from east to north. */ turn?: number; name?: string }
/** A long height along a line. */
export interface Ridge extends HillLook { line: Pt[]; /** Metres from foot to foot. */ width: number; height: number; name?: string }
/** A cut in the land through these points. */
export interface Ravine { line: Pt[]; /** Metres from edge to edge. */ width: number; depth: number; /** A stream runs on its floor. */ brook?: boolean; /** 0 = as it was drawn, 1 = in many bends. */ wind?: number }
/** The bed of a former bend of a river, now a long narrow lake. */
export interface Oxbow { /** The middle of the old bed. */ line: Pt[]; /** Of its water. */ width: number }
/** A quiet arm of the nearest river, without a current. */
export interface Backwater { at: Pt; radius: number }
/** A river through these points. Ends that stop on dry land go on to the edge of the map. */
export interface Stream { line: Pt[]; width: number; /** Height of steep banks on both sides, metres. */ banks?: number }
/** Land with water all around it, in the sea or in a river. */
export interface Isle {
  /** The middle. Without it the island lies in the nearest water. */
  at?: Pt
  /** Metres; an island in a river is half as long again and narrower. Without it the size suits what stands there. */
  radius?: number
  /** Which way it lies, in radians. */
  turn?: number
  /** The castle stands on it. */
  castle?: boolean
}

/** A wall inside a castle, with a gate as near to a point as it can be. */
export interface BaileyWish { line: Pt[]; gate?: Pt }
/** A castle by its outline, in metres. Halls and greens of the brief that lie inside belong to it; a hall of the form `keep` is its keep. The first one is the main castle of the town. */
export interface CastleWish {
  line: Pt[]
  /** Walls inside, instead of those that its size asks for. Their ends are joined to the walls nearby. */
  walls?: BaileyWish[]
  /** Towers only on the corners, or only at these points of its walls; without it also at even distances. */
  towers?: 'corners' | Pt[]
  /** Nothing stands inside but the keep and what the brief itself puts there. */
  bare?: true
  /** Yards one behind the other; without it the size decides. */
  yards?: number
  /** Low arrow-shaped works on the corners instead of towers. */
  bastions?: true
  /** The gate stands as near to this point as it can. */
  gate?: Pt
  name?: string
}
/** Houses outside the walls, inside this outline. */
export interface SuburbWish { line: Pt[]; name?: string }
/** A village at a road; where no road passes one is laid. */
export interface VillageWish { at: Pt; /** Without it as many as in a usual one. */ houses?: number; name?: string }
export interface FortWish { at: Pt; /** Metres from the middle to the outer wall. */ radius: number }
export interface Brief extends Partial<Land> {
  site: SiteKind
  /** Side of the sea, or the direction of the river. Without it the seed decides. */
  facing?: Side
  population: number
  /** Stages of growth, each with its own wall. */
  epochs: number
  walls: Walls
  castle: boolean
  harbour: boolean
  /** Places of growth. Without them the land decides. */
  centres?: number
  /** The same places one by one instead of their number. */
  nuclei?: NucleusWish[]
  /** Roads that come from outside. Without it the population decides. */
  entries?: number
  pins: Pin[]
  seed: number
  /** Width of the river in metres, then of the one that joins it. Without them the size of the town decides. */
  widths?: number[]
  hills?: Hill[]
  ridges?: Ridge[]
  ravines?: Ravine[]
  /** These instead of the ones a winding river leaves by itself. */
  oxbows?: Oxbow[]
  backwaters?: Backwater[]
  /** These rivers instead of the one the land suggests. An empty list means no river. */
  rivers?: Stream[]
  /** Dug through the town: it grows over them, with streets along the water and many bridges. They come on top of the rivers. */
  canals?: Canal[]
  /** Outlines of the sea, taken from a map, instead of the sea the land suggests. Rivers then come only from `rivers`. */
  seas?: Pt[][]
  /** These islands instead of the one the land suggests. */
  isles?: Isle[]
  /** What a settled draft remembers about its land, see `settle`: the way round it lies, its size in metres, the axis along which the town stretches, room for parts that stand apart (half of the map in radii of the town, `true` is 3). */
  hand?: 1 | -1
  ground?: number
  axis?: number
  roomy?: boolean | number
  /** Streets of the oldest part: `lanes` nobody planned, or the straight `grid` of an ancient town. */
  core?: (typeof CORES)[number][0]
  /** A town of fewer than `ROOMY` people huddles: less land, narrow lots, small yards around its great buildings. */
  compact?: boolean
  /** How the blocks are filled, 1 is usual: the share of land under houses, the size of a house, the width of side streets. The skeleton does not depend on them. */
  density?: number
  houses?: number
  lanes?: number
  /** Share of the blocks, 0 to 1, that long houses close around a common yard. */
  courts?: number
  /** Districts with a density or inhabitants of their own. A district is known by a point inside it, because numbers change with every edit. */
  areas?: Area[]
  names?: Called[]
  labels?: Label[]
  /** Metres along a canal between the bridges that come by themselves. */
  spans?: number
  /** The only places where roads cross rivers. Without the list roads choose for themselves; an empty one means no bridges. */
  bridges?: Crossing[]
  /** Side streets drawn by hand, on top of those the generator lays. */
  ways?: Way[]
  /** Main streets drawn by hand. They are there before all other roads, which join them, and the quarters lie between them. */
  avenues?: Way[]
  /** Borders of the town, closed rings. The town covers this land whatever its population. */
  outline?: Pt[][]
  /** Squares of any form, closed rings. The one around the main market is the market square. */
  squares?: Pt[][]
  /** Known buildings. The plan keeps free ground for them, and roads and houses go around. */
  halls?: HallWish[]
  /** Land that stays green: nobody builds there, and roads go around if they can. */
  greens?: GreenWish[]
  /** Still water in the town or beside it, closed rings, at any height. */
  ponds?: Pt[][]
  /** Marshes around the town, closed rings. They give way to all that is drawn, and main roads cross them on a bank of stone. */
  marshes?: Pt[][]
  /** Shores with jetties all along, drawn roughly beside the water. */
  wharves?: Pt[][]
  /** Breakwaters: banks of stone in the water, joined to the shore or not. */
  moles?: Way[]
  /** Ferries from shore to shore, two points each. Without one the generator finds a way to every part over the sea. */
  ferries?: Pt[][]
  /** Shores with a paved wall of stone, drawn roughly beside the water. */
  embankments?: Pt[][]
  /** Shipyards; each finds the nearest even shore. */
  docks?: Pt[]
  /** Water mills; each finds the nearest bank of a river or canal. */
  mills?: Pt[]
  /** Quarries outside the town, each on even ground or a slope near this point. */
  quarries?: Pt[]
  forts?: FortWish[]
  /** Castles drawn by hand instead of the one that `castle` puts on a good place. */
  castles?: CastleWish[]
  /** Suburbs drawn by hand instead of the houses that stand at the roads before the gates; an empty list means none. */
  suburbs?: SuburbWish[]
  villages?: VillageWish[]
  /** Chains across the mouth of a harbour, two points each. */
  chains?: Pt[][]
  /** Ditches with water before the walls and around the castle, with bridges at the gates. */
  moats?: Moats
  /** Inns before the gates and shacks of the poor before the walls. */
  outskirts?: Outskirts
  /** The wall between the old town and its last growth; missing means that a street took its place. */
  inner?: Inner
  /** How many towers the town wall has besides those at the gates and by the water; missing means as usual. */
  towers?: Turreted
  /** A people without churches: no cathedral, no parish churches and no monastery of its own accord. Temples set by hand stay. */
  churches?: boolean
  /** A large town gets monasteries, barracks, an arsenal and ditches by itself, and at the sea an embankment and a shipyard. The plan writes down where they stand, and its brief no longer has this field. */
  works?: boolean
  /** The coat of arms, or parts of it; the rest follows from the number of the town. */
  arms?: Partial<Arms>
}
export interface GreenWish { line: Pt[]; kind: GreenKind; name?: string }
export interface HallWish { at: Pt; /** Metres from front to back and from side to side. */ size: readonly [number, number]; /** Where the front looks, degrees from east to north; by itself it looks over its square or at the nearest main street. */ turn?: number; /** Ready look; without it the name and the size decide. A model goes before it. */ form?: HallForm; /** Own model from the library that stands there in 3D. */ model?: string; name?: string }
export interface Canal extends Stream { /** Only the bridges of the brief stand over it. */ given?: true }
export interface Way { line: Pt[]; width: number; name?: string }
/** What the user calls a street, a gate or a square. It is known by a point on it, because numbers change with every edit. */
export interface Called { of: (typeof CALLED)[number]; at: Pt; name: string }
export const CALLED = ['street', 'gate', 'square'] as const
/** A name on the map for anything that is no place of its own: a bay, a ridge, a field. */
export interface Label { at: Pt; name: string }
export interface Area { at: Pt; density?: number; ward?: Ward; /** What the user calls it. */ name?: string }
export interface Crossing { at: Pt; /** Metres; without it the road decides. */ width?: number; name?: string }
export const CORES = [['lanes', tr('Crooked lanes')], ['grid', tr('Straight ancient grid')]] as const
export const FABRIC = { density: [0.3, 2], houses: [0.7, 1.6], lanes: [0.7, 1.6] } as const, COURTS = [0, 1] as const

export const POPULATION = [200, 200000] as const, EPOCHS = [1, 3] as const, ENTRIES = [1, 6] as const, CENTRES = [1, 5] as const
export const HILL = { radius: [40, 1500], height: [3, 300], long: [1, 5], steep: [0.5, 3], rough: [0, 1] } as const, RIDGE = [60, 2000] as const, RAVINE = { width: [16, 200], depth: [3, 60], wind: [0, 1] } as const, /** Of a ravine that says nothing. */ WINDING = 0.5, BANKS = [0, 40] as const, OXBOW = { radius: [20, 400], width: [4, 80] } as const, BACKWATER = [10, 200] as const, STREAM = [5, 700] as const, CANAL = [5, 60] as const, BRIDGE = [3, 24] as const, SPANS = [60, 800] as const, YARDS = [1, 4] as const, ISLE = [35, 1500] as const, VILLAGE = { houses: [4, 80], usual: 16 } as const, STREET = [1.5, 12] as const, AVENUE = [4, 20] as const, MOLE = [4, 24] as const, FORT = [12, 40] as const, HALL = [5, 300] as const, MOST = { embankments: 12, docks: 4, mills: 12, quarries: 4, forts: 6, castles: 4, baileys: 12, suburbs: 24, villages: 12, chains: 4, wharves: 12, moles: 6, ferries: 4, marshes: 12, greens: 48, ponds: 24, squares: 20, halls: 60, ways: 24, avenues: 40, outline: 6, nuclei: 9, hills: 16, ridges: 8, ravines: 12, oxbows: 12, backwaters: 12, rivers: 4, canals: 16, isles: 6, bridges: 160, areas: 80, names: 160, labels: 40 } as const
/** The bed of an oxbow that a brief gives by its middle, its radius and the side of its opening. */
function sickle(at: Pt, radius: number, width: number, turn = 0): Pt[] {
  const mid = Math.max(width * 0.6, radius - width / 2)
  return Array.from({ length: 9 }, (_, i): Pt => { const a = (turn * Math.PI) / 180 + 0.95 + (i / 8) * (Math.PI * 2 - 1.9); return [Math.round(at[0] + Math.cos(a) * mid), Math.round(at[1] + Math.sin(a) * mid)] })
}
/** The dominants of a brief: those of its site, changed where the brief says so. */
export const landOf = (b: Brief): Land => ({ sea: b.seas?.length ? 'bay' : b.sea ?? LAND[b.site].sea, river: b.seas?.length ? 'none' : b.river ?? LAND[b.site].river, relief: b.relief ?? LAND[b.site].relief, springs: b.springs ?? LAND[b.site].springs })
export const defaultBrief = (): Brief => ({ site: 'ford', population: 8000, epochs: 2, walls: 'land', castle: true, harbour: true, pins: [], seed: 1 })

export class BriefError extends Error {
  readonly field: string
  constructor(field: string, message: string) { super(`Field “${field}”: ${message}`); this.field = field }
}

type Json = Record<string, unknown>
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Checks a brief from outside. Missing fields get their defaults, wrong ones stop the work with a reason. */
export function readBrief(v: unknown): Brief {
  if (!isObject(v)) throw new BriefError('conditions', 'a JSON object is needed.')
  const d = defaultBrief(), known = new Set(['site', 'arms', 'moats', 'outskirts', 'towers', 'inner', 'churches', 'quarries', 'facing', 'population', 'epochs', 'walls', 'castle', 'harbour', 'entries', 'pins', 'seed', 'sea', 'river', 'relief', 'springs', 'centres', 'nuclei', 'widths', 'hills', 'ridges', 'ravines', 'oxbows', 'backwaters', 'rivers', 'canals', 'seas', 'isles', 'hand', 'ground', 'axis', 'roomy', 'core', 'compact', 'density', 'houses', 'lanes', 'courts', 'areas', 'names', 'labels', 'spans', 'bridges', 'ways', 'avenues', 'outline', 'squares', 'halls', 'greens', 'ponds', 'marshes', 'wharves', 'moles', 'ferries', 'embankments', 'docks', 'mills', 'forts', 'castles', 'suburbs', 'villages', 'chains', 'works'])
  for (const k of Object.keys(v)) if (!known.has(k)) throw new BriefError(k, `unknown. There are: ${[...known].join(', ')}.`)
  const among = <T extends string>(o: Json, k: string, items: readonly T[], name = k): T | undefined => {
    if (o[k] === undefined) return undefined
    if (!items.includes(o[k] as T)) throw new BriefError(name, `“${String(o[k])}” does not fit. Allowed: ${items.join(', ')}.`)
    return o[k] as T
  }
  const whole = (k: string, [min, max]: readonly [number, number], o: Json = v, name = k): number | undefined => {
    const n = o[k]
    if (n === undefined) return undefined
    if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max) throw new BriefError(name, `a whole number from ${min} to ${max} is needed.`)
    return n
  }
  const flag = (k: string, o: Json = v, name = k): boolean | undefined => { if (o[k] !== undefined && typeof o[k] !== 'boolean') throw new BriefError(name, 'true or false is needed.'); return o[k] as boolean | undefined }
  const spot = (at: unknown, name: string): Pt | undefined => {
    if (at !== undefined && !(Array.isArray(at) && at.length === 2 && at.every(n => typeof n === 'number' && Number.isFinite(n)))) throw new BriefError(name, 'two numbers are needed: metres east and north of the middle of the map.')
    return at as Pt | undefined
  }
  const number = (o: Json, k: string, [min, max]: readonly [number, number], name = k): number | undefined => {
    const n = o[k]
    if (n !== undefined && !(typeof n === 'number' && n >= min && n <= max)) throw new BriefError(name, `a number from ${min} to ${max} is needed.`)
    return n as number | undefined
  }
  const list = (k: string, most: number): Json[] | undefined => {
    const l = v[k]
    if (l === undefined) return undefined
    if (!Array.isArray(l) || l.length > most || !l.every(isObject)) throw new BriefError(k, `a list of objects is needed, no more than ${most}.`)
    return l
  }
  const need = <T>(x: T | undefined, name: string): T => { if (x === undefined) throw new BriefError(name, 'missing.'); return x }
  const sides = SIDES.map(([k]) => k)
  if (v.pins !== undefined && !Array.isArray(v.pins)) throw new BriefError('pins', 'a list of conditions is needed.')
  const pins = ((v.pins ?? []) as unknown[]).map((p, i): Pin => {
    const name = `pins[${i}]`
    if (!isObject(p)) throw new BriefError(name, 'an object is needed.')
    const what = among(p, 'what', Object.keys(PINNED) as Pinned[], `${name}.what`), side = among(p, 'side', sides, `${name}.side`), at = spot(p.at, `${name}.at`)
    if (!what) throw new BriefError(`${name}.what`, `it is not said what the condition is for. Allowed: ${Object.keys(PINNED).join(', ')}.`)
    if (!at === !side) throw new BriefError(name, 'one of the two is needed: at or side.')
    return { what, strength: among(p, 'strength', STRENGTHS, `${name}.strength`) ?? 'must', ...(at ? { at } : {}), ...(side ? { side } : {}), ...(typeof p.source === 'string' ? { source: p.source } : {}) }
  })
  if (v.nuclei !== undefined && (!Array.isArray(v.nuclei) || !v.nuclei.length || v.nuclei.length > MOST.nuclei)) throw new BriefError('nuclei', `a list is needed, from one to ${MOST.nuclei} growth points.`)
  const nuclei = (v.nuclei as unknown[] | undefined)?.map((o, i): NucleusWish => {
    const name = `nuclei[${i}]`
    if (!isObject(o)) throw new BriefError(name, 'an object is needed.')
    for (const k of Object.keys(o)) if (!['kind', 'stage', 'share', 'side', 'at', 'across', 'apart', 'open', 'name', 'id'].includes(k)) throw new BriefError(`${name}.${k}`, 'unknown. There are: kind, stage, share, side, at, across, apart, open, name, id.')
    const kind = among(o, 'kind', NUCLEI.map(([k]) => k), `${name}.kind`), share = o.share
    if (!kind) throw new BriefError(`${name}.kind`, `the kind is missing. Allowed: ${NUCLEI.map(([k]) => k).join(', ')}.`)
    if (share !== undefined && !(typeof share === 'number' && share >= 0.05 && share <= 5)) throw new BriefError(`${name}.share`, 'a number from 0.05 to 5 is needed.')
    if (o.name !== undefined && (typeof o.name !== 'string' || o.name.length > 40)) throw new BriefError(`${name}.name`, 'a string of up to 40 characters is needed.')
    const all = { stage: whole('stage', EPOCHS, o, `${name}.stage`), share, side: among(o, 'side', sides, `${name}.side`), at: spot(o.at, `${name}.at`), across: flag('across', o, `${name}.across`), apart: flag('apart', o, `${name}.apart`), open: flag('open', o, `${name}.open`), name: o.name, id: whole('id', [0, 10000], o, `${name}.id`) }
    return { kind, ...Object.fromEntries(Object.entries(all).filter(([, x]) => x !== undefined)) }
  })
  if (nuclei && (nuclei[0]!.at || nuclei[0]!.side)) throw new BriefError('nuclei[0]', 'the place of the main market is set by a condition in pins: { "what": "market" }.')
  if (nuclei && nuclei[0]!.kind !== 'market') throw new BriefError('nuclei[0].kind', 'the main market comes first: market.')
  const ids = (nuclei ?? []).map((n, i) => n.id ?? i)
  if (new Set(ids).size < ids.length) throw new BriefError('nuclei', 'the ids repeat.')
  /** A name that may be left out, or an error. */
  const title = (o: Json, name: string): { name?: string } => { if (o.name === undefined) return {}; if (typeof o.name !== 'string' || !o.name.trim() || o.name.length > 60) throw new BriefError(`${name}.name`, 'a string of up to 60 characters is needed.'); return { name: o.name.trim() } }
  const some = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, x]) => x !== undefined)) as { [K in keyof T]?: Exclude<T[K], undefined> }
  const form = (o: Json, name: string): HillLook => some({ top: among(o, 'top', TOPS.map(([k]) => k), `${name}.top`), steep: number(o, 'steep', HILL.steep, `${name}.steep`), rough: number(o, 'rough', HILL.rough, `${name}.rough`) })
  const hills = list('hills', MOST.hills)?.map((o, i): Hill => ({ at: need(spot(o.at, `hills[${i}].at`), `hills[${i}].at`), radius: need(number(o, 'radius', HILL.radius, `hills[${i}].radius`), `hills[${i}].radius`), height: need(number(o, 'height', HILL.height, `hills[${i}].height`), `hills[${i}].height`), ...form(o, `hills[${i}]`), ...some({ long: number(o, 'long', HILL.long, `hills[${i}].long`), turn: number(o, 'turn', [-360, 360], `hills[${i}].turn`) }), ...title(o, `hills[${i}]`) }))
  const course = (o: Json, name: string, least = 2, most = 80): Pt[] => { if (!Array.isArray(o.line) || o.line.length < least || o.line.length > most) throw new BriefError(`${name}.line`, `from ${least} to ${most} points are needed.`); return o.line.map((p, k) => need(spot(p, `${name}.line[${k}]`), `${name}.line[${k}]`)) }
  const known2 = (o: Json, name: string, keys: readonly string[]) => { for (const k of Object.keys(o)) if (!keys.includes(k)) throw new BriefError(`${name}.${k}`, `unknown. There are: ${keys.join(', ')}.`) }
  const ridges = list('ridges', MOST.ridges)?.map((o, i): Ridge => { const name = `ridges[${i}]`; known2(o, name, ['line', 'width', 'height', 'top', 'steep', 'rough', 'name']); return { line: course(o, name), width: need(number(o, 'width', RIDGE, `${name}.width`), `${name}.width`), height: need(number(o, 'height', HILL.height, `${name}.height`), `${name}.height`), ...form(o, name), ...title(o, name) } })
  const ravines = list('ravines', MOST.ravines)?.map((o, i): Ravine => { const name = `ravines[${i}]`; known2(o, name, ['line', 'width', 'depth', 'brook', 'wind']); return { line: course(o, name), width: need(number(o, 'width', RAVINE.width, `${name}.width`), `${name}.width`), depth: need(number(o, 'depth', RAVINE.depth, `${name}.depth`), `${name}.depth`), ...(flag('brook', o, `${name}.brook`) ? { brook: true } : {}), ...some({ wind: number(o, 'wind', RAVINE.wind, `${name}.wind`) }) } })
  const oxbows = list('oxbows', MOST.oxbows)?.map((o, i): Oxbow => { const name = `oxbows[${i}]`; known2(o, name, ['line', 'width', 'at', 'radius', 'turn']); const width = need(number(o, 'width', OXBOW.width, `${name}.width`), `${name}.width`); if (o.line !== undefined) return { line: course(o, name), width }; return { line: sickle(need(spot(o.at, `${name}.at`), `${name}.at`), need(number(o, 'radius', OXBOW.radius, `${name}.radius`), `${name}.radius`), width, number(o, 'turn', [-360, 360], `${name}.turn`)), width } })
  const backwaters = list('backwaters', MOST.backwaters)?.map((o, i): Backwater => { const name = `backwaters[${i}]`; known2(o, name, ['at', 'radius']); return { at: need(spot(o.at, `${name}.at`), `${name}.at`), radius: need(number(o, 'radius', BACKWATER, `${name}.radius`), `${name}.radius`) } })
  const rivers = list('rivers', MOST.rivers)?.map((o, i): Stream => {
    const name = `rivers[${i}]`
    if (!Array.isArray(o.line) || o.line.length < 2 || o.line.length > 80) throw new BriefError(`${name}.line`, 'from 2 to 80 points are needed.')
    return { line: o.line.map((p, k) => need(spot(p, `${name}.line[${k}]`), `${name}.line[${k}]`)), width: need(number(o, 'width', STREAM, `${name}.width`), `${name}.width`), ...(number(o, 'banks', BANKS, `${name}.banks`) ? { banks: o.banks as number } : {}) }
  })
  const canals = list('canals', MOST.canals)?.map((o, i): Canal => {
    const name = `canals[${i}]`
    if (!Array.isArray(o.line) || o.line.length < 2 || o.line.length > 80) throw new BriefError(`${name}.line`, 'from 2 to 80 points are needed.')
    return { line: o.line.map((p, k) => need(spot(p, `${name}.line[${k}]`), `${name}.line[${k}]`)), width: need(number(o, 'width', CANAL, `${name}.width`), `${name}.width`), ...(flag('given', o, `${name}.given`) ? { given: true as const } : {}) }
  })
  const rings = (k: 'seas' | 'outline' | 'squares' | 'ponds' | 'marshes', most: number) => {
   if (v[k] !== undefined && (!Array.isArray(v[k]) || v[k].length > most)) throw new BriefError(k, `a list of outlines is needed, no more than ${most}.`)
   return (v[k] as unknown[] | undefined)?.map((ring, i): Pt[] => {
    const name = `${k}[${i}]`
    if (!Array.isArray(ring) || ring.length < 3 || ring.length > 120) throw new BriefError(name, 'from 3 to 120 points of the outline are needed.')
    return ring.map((p, k) => need(spot(p, `${name}[${k}]`), `${name}[${k}]`))
   })
  }
  const seas = rings('seas', 4), outline = rings('outline', MOST.outline), squares = rings('squares', MOST.squares), ponds = rings('ponds', MOST.ponds), marshes = rings('marshes', MOST.marshes)
  const greens = list('greens', MOST.greens)?.map((o, i): GreenWish => {
    const name = `greens[${i}]`
    for (const k of Object.keys(o)) if (!['line', 'kind', 'name'].includes(k)) throw new BriefError(`${name}.${k}`, 'unknown. There are: line, kind, name.')
    if (!Array.isArray(o.line) || o.line.length < 3 || o.line.length > 120) throw new BriefError(`${name}.line`, 'from 3 to 120 points of the outline are needed.')
    if (o.name !== undefined && !(typeof o.name === 'string' && o.name.length <= 60)) throw new BriefError(`${name}.name`, 'a string of up to 60 characters is needed.')
    return { line: o.line.map((p, k) => need(spot(p, `${name}.line[${k}]`), `${name}.line[${k}]`)), kind: among(o, 'kind', GREENS.map(([k]) => k), `${name}.kind`) ?? 'park', ...(o.name ? { name: o.name } : {}) }
  })
  const titled = (o: Json, name: string): { name?: string } => { if (o.name !== undefined && !(typeof o.name === 'string' && o.name.length <= 60)) throw new BriefError(`${name}.name`, 'a string of up to 60 characters is needed.'); return o.name ? { name: o.name as string } : {} }
  const suburbs = list('suburbs', MOST.suburbs)?.map((o, i): SuburbWish => {
    const name = `suburbs[${i}]`
    for (const k of Object.keys(o)) if (!['line', 'name'].includes(k)) throw new BriefError(`${name}.${k}`, 'unknown. There are: line, name.')
    if (!Array.isArray(o.line) || o.line.length < 3 || o.line.length > 120) throw new BriefError(`${name}.line`, 'from 3 to 120 points of the outline are needed.')
    return { line: o.line.map((p, k) => need(spot(p, `${name}.line[${k}]`), `${name}.line[${k}]`)), ...titled(o, name) }
  })
  const villages = list('villages', MOST.villages)?.map((o, i): VillageWish => {
    const name = `villages[${i}]`, houses = whole('houses', VILLAGE.houses, o, `${name}.houses`)
    for (const k of Object.keys(o)) if (!['at', 'houses', 'name'].includes(k)) throw new BriefError(`${name}.${k}`, 'unknown. There are: at, houses, name.')
    return { at: need(spot(o.at, `${name}.at`), `${name}.at`), ...(houses === undefined ? {} : { houses }), ...titled(o, name) }
  })
  const isles = list('isles', MOST.isles)?.map((o, i): Isle => {
    const name = `isles[${i}]`, all = { at: spot(o.at, `${name}.at`), radius: number(o, 'radius', ISLE, `${name}.radius`), turn: number(o, 'turn', [-10, 10], `${name}.turn`), castle: flag('castle', o, `${name}.castle`) }
    for (const k of Object.keys(o)) if (!(k in all)) throw new BriefError(`${name}.${k}`, `unknown. There are: ${Object.keys(all).join(', ')}.`)
    return Object.fromEntries(Object.entries(all).filter(([, x]) => x !== undefined))
  })
  const areas = list('areas', MOST.areas)?.map((o, i): Area => {
    const name = `areas[${i}]`, density = number(o, 'density', FABRIC.density, `${name}.density`), ward = among(o, 'ward', WARDS.map(([k]) => k), `${name}.ward`)
    if (o.name !== undefined && (typeof o.name !== 'string' || !o.name.trim() || o.name.length > 40)) throw new BriefError(`${name}.name`, 'a string of up to 40 characters is needed.')
    if (density === undefined && ward === undefined && o.name === undefined) throw new BriefError(name, 'density, the character ward or name is needed.')
    return { at: need(spot(o.at, `${name}.at`), `${name}.at`), ...(density === undefined ? {} : { density }), ...(ward ? { ward } : {}), ...(typeof o.name === 'string' ? { name: o.name.trim() } : {}) }
  })
  const names = list('names', MOST.names)?.map((o, i): Called => ({ of: need(among(o, 'of', CALLED, `names[${i}].of`), `names[${i}].of`), at: need(spot(o.at, `names[${i}].at`), `names[${i}].at`), name: need(title(o, `names[${i}]`).name, `names[${i}].name`) }))
  const labels = list('labels', MOST.labels)?.map((o, i): Label => ({ at: need(spot(o.at, `labels[${i}].at`), `labels[${i}].at`), name: need(title(o, `labels[${i}]`).name, `labels[${i}].name`) }))
  const bridges = list('bridges', MOST.bridges)?.map((o, i): Crossing => { const width = number(o, 'width', BRIDGE, `bridges[${i}].width`); if (o.name !== undefined && !(typeof o.name === 'string' && o.name.length <= 60)) throw new BriefError(`bridges[${i}].name`, 'a string of up to 60 characters is needed.'); return { at: need(spot(o.at, `bridges[${i}].at`), `bridges[${i}].at`), ...(width === undefined ? {} : { width }), ...(o.name ? { name: o.name as string } : {}) } })
  const waysOf = (k: 'ways' | 'avenues' | 'moles', wide: readonly [number, number]) => list(k, MOST[k])?.map((o, i): Way => {
    const name = `${k}[${i}]`
    if (!Array.isArray(o.line) || o.line.length < 2 || o.line.length > 80) throw new BriefError(`${name}.line`, 'from 2 to 80 points are needed.')
    return { line: o.line.map((p, k) => need(spot(p, `${name}.line[${k}]`), `${name}.line[${k}]`)), width: need(number(o, 'width', wide, `${name}.width`), `${name}.width`), ...title(o, name) }
  }), ways = waysOf('ways', STREET), avenues = waysOf('avenues', AVENUE), moles = waysOf('moles', MOLE)
  const lines = (k: 'wharves' | 'ferries' | 'embankments' | 'chains', least: number, most: number) => {
    if (v[k] !== undefined && (!Array.isArray(v[k]) || v[k].length > MOST[k])) throw new BriefError(k, `a list of lines is needed, no more than ${MOST[k]}.`)
    return (v[k] as unknown[] | undefined)?.map((l, i): Pt[] => {
      if (!Array.isArray(l) || l.length < least || l.length > most) throw new BriefError(`${k}[${i}]`, most === least ? `exactly ${least} points are needed.` : `from ${least} to ${most} points are needed.`)
      return l.map((p, n) => need(spot(p, `${k}[${i}][${n}]`), `${k}[${i}][${n}]`))
    })
  }, wharves = lines('wharves', 2, 80), ferries = lines('ferries', 2, 2), embankments = lines('embankments', 2, 80), chains = lines('chains', 2, 2)
  const spots = (k: 'docks' | 'mills' | 'quarries'): Pt[] | undefined => {
    const l = v[k]
    if (l === undefined) return undefined
    if (!Array.isArray(l) || l.length > MOST[k]) throw new BriefError(k, `a list of points is needed, no more than ${MOST[k]}.`)
    return l.map((p, i): Pt => need(spot(p, `${k}[${i}]`), `${k}[${i}]`))
  }, docks = spots('docks'), mills = spots('mills'), quarries = spots('quarries')
  const forts = list('forts', MOST.forts)?.map((o, i): FortWish => {
    for (const k of Object.keys(o)) if (k !== 'at' && k !== 'radius') throw new BriefError(`forts[${i}].${k}`, 'unknown. There are: at, radius.')
    return { at: need(spot(o.at, `forts[${i}].at`), `forts[${i}].at`), radius: number(o, 'radius', FORT, `forts[${i}].radius`) ?? 18 }
  })
  const castles = list('castles', MOST.castles)?.map((o, i): CastleWish => {
    const name = `castles[${i}]`, yards = whole('yards', YARDS, o, `${name}.yards`), gate = spot(o.gate, `${name}.gate`)
    for (const k of Object.keys(o)) if (!['line', 'yards', 'bastions', 'gate', 'name', 'walls', 'towers', 'bare'].includes(k)) throw new BriefError(`${name}.${k}`, 'unknown. There are: line, walls, towers, bare, yards, bastions, gate, name.')
    if (o.name !== undefined && !(typeof o.name === 'string' && o.name.length <= 60)) throw new BriefError(`${name}.name`, 'a string of up to 60 characters is needed.')
    const points = (l: unknown, at: string, least: number, most: number): Pt[] => { if (!Array.isArray(l) || l.length < least || l.length > most) throw new BriefError(at, `from ${least} to ${most} points are needed.`); return l.map((p, k) => need(spot(p, `${at}[${k}]`), `${at}[${k}]`)) }
    if (o.walls !== undefined && !(Array.isArray(o.walls) && o.walls.length <= MOST.baileys && o.walls.every(isObject))) throw new BriefError(`${name}.walls`, `a list of walls is needed, no more than ${MOST.baileys}.`)
    const walls = (o.walls as Json[] | undefined)?.map((w, k): BaileyWish => { const door = spot(w.gate, `${name}.walls[${k}].gate`); return { line: points(w.line, `${name}.walls[${k}].line`, 2, 40), ...(door ? { gate: door } : {}) } })
    const towers = o.towers === undefined ? undefined : o.towers === 'corners' ? 'corners' as const : points(o.towers, `${name}.towers`, 0, 80)
    return { line: points(o.line, `${name}.line`, 3, 60), ...(walls?.length ? { walls } : {}), ...(towers ? { towers } : {}), ...(flag('bare', o, `${name}.bare`) ? { bare: true as const } : {}), ...(yards ? { yards } : {}), ...(flag('bastions', o, `${name}.bastions`) ? { bastions: true as const } : {}), ...(gate ? { gate } : {}), ...(o.name ? { name: o.name } : {}) }
  })
  const halls = list('halls', MOST.halls)?.map((o, i): HallWish => {
    const name = `halls[${i}]`, { size, model, name: title } = o
    for (const k of Object.keys(o)) if (!['at', 'size', 'turn', 'model', 'form', 'name'].includes(k)) throw new BriefError(`${name}.${k}`, 'unknown. There are: at, size, turn, model, form, name.')
    const form = o.form as HallForm | undefined
    if (form !== undefined && !HALL_FORMS.some(([k]) => k === form)) throw new BriefError(`${name}.form`, `there are: ${HALL_FORMS.map(([k]) => k).join(', ')}.`)
    if (!(Array.isArray(size) && size.length === 2 && size.every(n => typeof n === 'number' && n >= HALL[0] && n <= HALL[1]))) throw new BriefError(`${name}.size`, `depth and width are needed, from ${HALL[0]} to ${HALL[1]} m.`)
    if (model !== undefined && !(typeof model === 'string' && /^[a-z0-9-]{1,48}$/.test(model))) throw new BriefError(`${name}.model`, 'the id of an own model is needed.')
    if (title !== undefined && !(typeof title === 'string' && title.length <= 60)) throw new BriefError(`${name}.name`, 'a string of up to 60 characters is needed.')
    const turn = number(o, 'turn', [-360, 360], `${name}.turn`)
    return { at: need(spot(o.at, `${name}.at`), `${name}.at`), size: size as unknown as [number, number], ...(turn === undefined ? {} : { turn }), ...(model ? { model } : {}), ...(form ? { form } : {}), ...(title ? { name: title } : {}) }
  })
  if (v.widths !== undefined && !(Array.isArray(v.widths) && v.widths.length > 0 && v.widths.length < 3 && v.widths.every(n => typeof n === 'number' && n >= STREAM[0] && n <= STREAM[1]))) throw new BriefError('widths', `one or two numbers from ${STREAM[0]} to ${STREAM[1]} are needed: width of the river and of its tributary in metres.`)
  const hand = number(v, 'hand', [-1, 1]), ground = number(v, 'ground', [50, 3000]), axis = number(v, 'axis', [-10, 10]), roomy = typeof v.roomy === 'number' ? number(v, 'roomy', [2, 6]) : flag('roomy')
  if (hand !== undefined && Math.abs(hand) !== 1) throw new BriefError('hand', '1 or -1 is needed.')
  const core = among(v, 'core', CORES.map(([k]) => k)), density = number(v, 'density', FABRIC.density), houses = number(v, 'houses', FABRIC.houses), lanes = number(v, 'lanes', FABRIC.lanes), courts = number(v, 'courts', COURTS), spans = number(v, 'spans', SPANS)
  let arms: Partial<Arms> | undefined
  if (v.arms !== undefined) {
    if (!isObject(v.arms)) throw new BriefError('arms', 'an object with the fields field, second, division, charge, ink is needed.')
    for (const k of Object.keys(v.arms)) if (!['field', 'second', 'division', 'charge', 'ink'].includes(k)) throw new BriefError(`arms.${k}`, 'unknown. There are: field, second, division, charge, ink.')
    for (const [k, list] of [['field', TINCTURES], ['second', TINCTURES], ['ink', TINCTURES], ['division', DIVISIONS], ['charge', CHARGES]] as const) among(v.arms, k, (list as readonly (readonly [string, string])[]).map(([n]) => n), `arms.${k}`)
    arms = cleanArms(v.arms)
  }
  const facing = among(v, 'facing', sides), entries = whole('entries', ENTRIES), centres = whole('centres', CENTRES), springs = flag('springs')
  const inner = among(v, 'inner', INNER.map(([k]) => k)), towers = among(v, 'towers', TURRETED.map(([k]) => k)), churches = flag('churches')
  const sea = among(v, 'sea', SEAS.map(([k]) => k)), river = among(v, 'river', RIVERS.map(([k]) => k)), relief = among(v, 'relief', RELIEFS.map(([k]) => k))
  return {
    site: among(v, 'site', SITES.map(([k]) => k)) ?? d.site, population: whole('population', POPULATION) ?? (outline?.length ? peopleOn(outline, canals, [...(castles ?? []).map(c => c.line), ...(greens ?? []).map(g => g.line), ...(ponds ?? []).filter(r => !greens?.some(g => pointInRing(r[0]!, g.line)))], flag('compact')) : d.population), epochs: whole('epochs', EPOCHS) ?? d.epochs,
    ...(inner && inner !== 'none' ? { inner } : {}), ...(towers && towers !== 'usual' ? { towers } : {}), ...(churches === false ? { churches } : {}), ...(arms ? { arms } : {}), ...(v.outskirts === undefined ? {} : { outskirts: among(v, 'outskirts', OUTSKIRTS.map(([k]) => k))! }), ...(v.moats === undefined ? {} : { moats: among(v, 'moats', MOATS.map(([k]) => k))! }), walls: among(v, 'walls', WALLS.map(([k]) => k)) ?? d.walls, castle: castles?.length ? true : flag('castle') ?? d.castle, harbour: flag('harbour') ?? d.harbour, seed: whole('seed', [0, 2 ** 31 - 1]) ?? d.seed, pins,
    ...(facing ? { facing } : {}), ...(entries ? { entries } : {}), ...(centres ? { centres } : {}), ...(nuclei ? { nuclei } : {}),
    ...(sea ? { sea } : {}), ...(river ? { river } : {}), ...(relief ? { relief } : {}), ...(springs !== undefined ? { springs } : {}),
    ...(v.widths ? { widths: v.widths as number[] } : {}), ...(hills ? { hills } : {}), ...(ridges?.length ? { ridges } : {}), ...(ravines ? { ravines } : {}), ...(oxbows ? { oxbows } : {}), ...(backwaters ? { backwaters } : {}), ...(rivers ? { rivers } : {}), ...(canals?.length ? { canals } : {}), ...(seas?.length ? { seas } : {}), ...(isles ? { isles } : {}), ...(hand ? { hand: hand as 1 | -1 } : {}), ...(ground ? { ground } : {}), ...(axis !== undefined ? { axis } : {}), ...(roomy ? { roomy } : {}),
    ...(core ? { core } : {}), ...(flag('compact') ? { compact: true } : {}), ...(density !== undefined ? { density } : {}), ...(houses !== undefined ? { houses } : {}), ...(lanes !== undefined ? { lanes } : {}), ...(courts ? { courts } : {}), ...(areas?.length ? { areas } : {}), ...(names?.length ? { names } : {}), ...(labels?.length ? { labels } : {}), ...(spans !== undefined ? { spans } : {}), ...(bridges ? { bridges } : {}), ...(ways?.length ? { ways } : {}), ...(avenues?.length ? { avenues } : {}), ...(outline?.length ? { outline } : {}), ...(squares?.length ? { squares } : {}), ...(halls?.length ? { halls } : {}), ...(greens?.length ? { greens } : {}), ...(ponds?.length ? { ponds } : {}), ...(marshes?.length ? { marshes } : {}), ...(wharves?.length ? { wharves } : {}), ...(moles?.length ? { moles } : {}), ...(ferries?.length ? { ferries } : {}), ...(embankments?.length ? { embankments } : {}), ...(docks?.length ? { docks } : {}), ...(mills?.length ? { mills } : {}), ...(quarries?.length ? { quarries } : {}), ...(forts?.length ? { forts } : {}), ...(castles?.length ? { castles } : {}), ...(suburbs ? { suburbs } : {}), ...(villages ? { villages } : {}), ...(chains?.length ? { chains } : {}), ...(flag('works') ? { works: true } : {}),
  }
}

/** People from which a town gets these by itself, see `works`; the first two at the sea. */
export const WORKS = { embankment: 6000, dock: 10000, /** Where a part grew around a monastery, and anywhere. */ abbey: 3000, quiet: 5000, /** Ditch before the town wall. */ moat: 5000, barracks: 4000, arsenal: 9000, /** On a river. */ mill: 2500, guild: 5000, market: 6000, customs: 7000, granary: 8000, /** Before the gates, and before the walls. */ inn: 3000, huts: 4500, /** Away from the town. */ village: 1500, leper: 6000, quarry: 7000 } as const

/** Settled hectares of a town: a fit over 173 European towns around 1300 (PLOS ONE, PMC5051806). */
export const hectares = (population: number): number => 0.119 * population ** 0.714
/** From so many people on a compact town is as wide as any other. */
export const ROOMY = 8000
/** How much a compact town is pressed together: 1 is not at all. */
const pressed = (population: number): number => Math.max(0.36, Math.min(1, (population / ROOMY) ** 0.436))
/** What the measures of a town follow from. */
export type Size = Pick<Brief, 'population' | 'compact' | 'outline'>
/** Settled hectares of this town. A compact one with drawn borders is as large as they are. */
export const landFor = ({ population, compact, outline }: Size): number => (compact && population < ROOMY && outline?.length ? outline.reduce((s, r) => s + Math.abs(signedArea(r)), 0) / 1e4 : hectares(population) * (compact ? pressed(population) : 1))
/** How much closer than usual the houses of a compact town stand. */
export const huddle = ({ population, compact }: Size): number => (compact ? 1 + 0.8 * (1 - pressed(population)) : 1)
/** People who would live on so many hectares. */
export function peopleFor(land: number, compact = false): number {
  const usual = (land / 0.119) ** (1 / 0.714)
  if (!compact || usual >= ROOMY) return usual
  let low = 1, high = ROOMY
  for (let i = 0; i < 40; i++) { const m = (low + high) / 2; if (landFor({ population: m, compact }) < land) low = m; else high = m }
  return high
}
/** People who usually live inside these borders; canals with their quays, greens and ponds left out. */
function peopleOn(outline: readonly (readonly Pt[])[], canals: readonly Canal[] = [], open: readonly (readonly Pt[])[] = [], compact = false): number {
  const area = outline.reduce((s, r) => s + Math.abs(signedArea(r)), 0), wet = canals.reduce((s, o) => s + o.line.slice(1).reduce((l, p, i) => l + (outline.some(r => pointInRing(p, r)) ? Math.hypot(p[0] - o.line[i]![0], p[1] - o.line[i]![1]) : 0), 0) * (o.width + 14), 0) + open.reduce((s, r) => s + (outline.some(o => pointInRing(centroid(r), o)) ? Math.abs(signedArea(r)) : 0), 0)
  const n = peopleFor(Math.max(0.3 * area, area - wet) / 1e4, compact), step = 10 ** Math.max(1, Math.floor(Math.log10(n)) - 1)
  return Math.max(POPULATION[0], Math.min(POPULATION[1], Math.round(n / step) * step))
}
