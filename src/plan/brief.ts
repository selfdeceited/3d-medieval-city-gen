import { CHARGES, cleanArms, DIVISIONS, TINCTURES, type Arms } from '../core/arms.ts'
import { GREENS, type GreenKind } from '../core/city.ts'
import { centroid, pointInRing, signedArea, type Pt } from '../core/geom.ts'
import { HALL_FORMS, type HallForm } from '../core/halls.ts'
import { WARDS, type Ward } from '../core/wards.ts'

/** Ready sets of dominants: what made people settle here. Any of them can be changed on its own. */
export const SITES = [
  ['plain', 'Равнина на перекрёстке'], ['ford', 'Речная переправа'], ['bay', 'Морская бухта'], ['mouth', 'Гавань у устья реки'], ['cape', 'Мыс с утёсом'], ['straits', 'Пролив и залив'], ['hill', 'Холм'],
  ['ridges', 'Сходящиеся гребни'], ['twin', 'Два берега широкой реки'], ['gorge', 'Источники под горой'], ['loop', 'Излучина'], ['fork', 'Стрелка двух рек'], ['bowl', 'Котловина с ручьём'], ['isle', 'Остров у берега'], ['ait', 'Остров на реке'],
] as const
export type SiteKind = (typeof SITES)[number][0]
export const SEAS = [['none', 'Нет'], ['bay', 'Бухта'], ['cape', 'Мыс'], ['strait', 'Пролив'], ['horn', 'Пролив с заливом'], ['isle', 'Город на острове']] as const
export const RIVERS = [['none', 'Нет'], ['ford', 'Рядом с городом'], ['wide', 'Широкая'], ['stream', 'Ручей или канал'], ['loop', 'Излучина'], ['fork', 'Слияние двух рек'], ['isle', 'С островом']] as const
export const RELIEFS = [['flat', 'Равнина'], ['hill', 'Холм'], ['ridge', 'Гребни'], ['heights', 'Высоты за водой'], ['slope', 'Склон у воды'], ['bowl', 'Котловина']] as const
export interface Land { sea: (typeof SEAS)[number][0]; river: (typeof RIVERS)[number][0]; relief: (typeof RELIEFS)[number][0]; /** Hot or healing springs. */ springs: boolean }
const LAND: Record<SiteKind, Land> = {
  plain: { sea: 'none', river: 'none', relief: 'flat', springs: false }, ford: { sea: 'none', river: 'ford', relief: 'flat', springs: false }, bay: { sea: 'bay', river: 'none', relief: 'flat', springs: false },
  mouth: { sea: 'bay', river: 'ford', relief: 'flat', springs: false }, cape: { sea: 'cape', river: 'none', relief: 'flat', springs: false }, straits: { sea: 'horn', river: 'none', relief: 'flat', springs: false },
  hill: { sea: 'none', river: 'none', relief: 'hill', springs: false }, ridges: { sea: 'none', river: 'none', relief: 'ridge', springs: false }, twin: { sea: 'none', river: 'wide', relief: 'heights', springs: false },
  gorge: { sea: 'none', river: 'ford', relief: 'slope', springs: true }, loop: { sea: 'none', river: 'loop', relief: 'flat', springs: false }, fork: { sea: 'none', river: 'fork', relief: 'flat', springs: false }, bowl: { sea: 'none', river: 'stream', relief: 'bowl', springs: true },
  isle: { sea: 'isle', river: 'none', relief: 'flat', springs: false }, ait: { sea: 'none', river: 'isle', relief: 'flat', springs: false },
}
export const SIDES = [['e', 'восток'], ['ne', 'северо-восток'], ['n', 'север'], ['nw', 'северо-запад'], ['w', 'запад'], ['sw', 'юго-запад'], ['s', 'юг'], ['se', 'юго-восток']] as const
export type Side = (typeof SIDES)[number][0]
export const sideAngle = (s: Side): number => (SIDES.findIndex(([k]) => k === s) * Math.PI) / 4
export const WALLS = [['none', 'Без стен'], ['land', 'С суши'], ['full', 'Со всех сторон']] as const
export type Walls = (typeof WALLS)[number][0]
/** What stands before the walls. */
export const OUTSKIRTS = [['none', 'Чистое поле'], ['inns', 'Постоялые дворы'], ['huts', 'Лачуги'], ['all', 'Постоялые дворы и лачуги']] as const
export type Outskirts = (typeof OUTSKIRTS)[number][0]
/** Where the ditches are. */
export const MOATS = [['none', 'Без рвов'], ['castle', 'Вокруг замка'], ['walls', 'У городской стены'], ['all', 'У стены и вокруг замка']] as const
export type Moats = (typeof MOATS)[number][0]
export const PINNED = { market: 'рынок', castle: 'замок', harbour: 'гавань', entry: 'въезд' } as const
/** Why a part of the town began to grow. */
export const NUCLEI = [['market', 'Торг'], ['castle', 'Посад у замка'], ['harbour', 'Портовая слобода'], ['springs', 'Квартал у источников'], ['colony', 'Город за водой'], ['abbey', 'Монастырская слобода'], ['planned', 'Новый город по плану']] as const
export type NucleusKind = (typeof NUCLEI)[number][0]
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
/** A height added to the land. */
export interface Hill { at: Pt; /** Metres from the top to the foot. */ radius: number; height: number }
/** A river through these points. Ends that stop on dry land go on to the edge of the map. */
export interface Stream { line: Pt[]; width: number }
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
  /** How the blocks are filled, 1 is usual: the share of land under houses, the size of a house, the width of side streets. The skeleton does not depend on them. */
  density?: number
  houses?: number
  lanes?: number
  /** Districts with a density or inhabitants of their own. A district is known by a point inside it, because numbers change with every edit. */
  areas?: Area[]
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
  /** Chains across the mouth of a harbour, two points each. */
  chains?: Pt[][]
  /** Ditches with water before the walls and around the castle, with bridges at the gates. */
  moats?: Moats
  /** Inns before the gates and shacks of the poor before the walls. */
  outskirts?: Outskirts
  /** A large town gets monasteries, barracks, an arsenal and ditches by itself, and at the sea an embankment and a shipyard. The plan writes down where they stand, and its brief no longer has this field. */
  works?: boolean
  /** The coat of arms, or parts of it; the rest follows from the number of the town. */
  arms?: Partial<Arms>
}
export interface GreenWish { line: Pt[]; kind: GreenKind; name?: string }
export interface HallWish { at: Pt; /** Metres from front to back and from side to side. */ size: readonly [number, number]; /** Where the front looks, degrees from east to north; by itself it looks over its square or at the nearest main street. */ turn?: number; /** Ready look; without it the name and the size decide. A model goes before it. */ form?: HallForm; /** Own model from the library that stands there in 3D. */ model?: string; name?: string }
export interface Canal extends Stream { /** Only the bridges of the brief stand over it. */ given?: true }
export interface Way { line: Pt[]; width: number }
export interface Area { at: Pt; density?: number; ward?: Ward; /** What the user calls it. */ name?: string }
export interface Crossing { at: Pt; /** Metres; without it the road decides. */ width?: number; name?: string }
export const CORES = [['lanes', 'Кривые улочки'], ['grid', 'Прямая античная сетка']] as const
export const FABRIC = { density: [0.3, 2], houses: [0.7, 1.6], lanes: [0.7, 1.6] } as const

export const POPULATION = [200, 200000] as const, EPOCHS = [1, 3] as const, ENTRIES = [1, 6] as const, CENTRES = [1, 5] as const
export const HILL = { radius: [40, 1500], height: [3, 150] } as const, STREAM = [5, 700] as const, CANAL = [5, 60] as const, BRIDGE = [3, 24] as const, SPANS = [60, 800] as const, ISLE = [35, 1500] as const, STREET = [1.5, 12] as const, AVENUE = [4, 20] as const, MOLE = [4, 24] as const, FORT = [12, 40] as const, HALL = [5, 140] as const, MOST = { embankments: 12, docks: 4, mills: 12, quarries: 4, forts: 6, chains: 4, wharves: 12, moles: 6, ferries: 4, marshes: 12, greens: 24, ponds: 24, squares: 8, halls: 24, ways: 24, avenues: 40, outline: 6, nuclei: 9, hills: 8, rivers: 4, canals: 16, isles: 6, bridges: 160, areas: 80 } as const
/** The dominants of a brief: those of its site, changed where the brief says so. */
export const landOf = (b: Brief): Land => ({ sea: b.seas?.length ? 'bay' : b.sea ?? LAND[b.site].sea, river: b.seas?.length ? 'none' : b.river ?? LAND[b.site].river, relief: b.relief ?? LAND[b.site].relief, springs: b.springs ?? LAND[b.site].springs })
export const defaultBrief = (): Brief => ({ site: 'ford', population: 8000, epochs: 2, walls: 'land', castle: true, harbour: true, pins: [], seed: 1 })

export class BriefError extends Error {
  readonly field: string
  constructor(field: string, message: string) { super(`Поле «${field}»: ${message}`); this.field = field }
}

type Json = Record<string, unknown>
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Checks a brief from outside. Missing fields get their defaults, wrong ones stop the work with a reason. */
export function readBrief(v: unknown): Brief {
  if (!isObject(v)) throw new BriefError('задание', 'нужен объект JSON.')
  const d = defaultBrief(), known = new Set(['site', 'arms', 'moats', 'outskirts', 'quarries', 'facing', 'population', 'epochs', 'walls', 'castle', 'harbour', 'entries', 'pins', 'seed', 'sea', 'river', 'relief', 'springs', 'centres', 'nuclei', 'widths', 'hills', 'rivers', 'canals', 'seas', 'isles', 'hand', 'ground', 'axis', 'roomy', 'core', 'density', 'houses', 'lanes', 'areas', 'spans', 'bridges', 'ways', 'avenues', 'outline', 'squares', 'halls', 'greens', 'ponds', 'marshes', 'wharves', 'moles', 'ferries', 'embankments', 'docks', 'mills', 'forts', 'chains', 'works'])
  for (const k of Object.keys(v)) if (!known.has(k)) throw new BriefError(k, `неизвестно. Есть: ${[...known].join(', ')}.`)
  const among = <T extends string>(o: Json, k: string, items: readonly T[], name = k): T | undefined => {
    if (o[k] === undefined) return undefined
    if (!items.includes(o[k] as T)) throw new BriefError(name, `«${String(o[k])}» не подходит. Можно: ${items.join(', ')}.`)
    return o[k] as T
  }
  const whole = (k: string, [min, max]: readonly [number, number], o: Json = v, name = k): number | undefined => {
    const n = o[k]
    if (n === undefined) return undefined
    if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max) throw new BriefError(name, `нужно целое число от ${min} до ${max}.`)
    return n
  }
  const flag = (k: string, o: Json = v, name = k): boolean | undefined => { if (o[k] !== undefined && typeof o[k] !== 'boolean') throw new BriefError(name, 'нужно true или false.'); return o[k] as boolean | undefined }
  const spot = (at: unknown, name: string): Pt | undefined => {
    if (at !== undefined && !(Array.isArray(at) && at.length === 2 && at.every(n => typeof n === 'number' && Number.isFinite(n)))) throw new BriefError(name, 'нужны два числа: метры на восток и на север от середины карты.')
    return at as Pt | undefined
  }
  const number = (o: Json, k: string, [min, max]: readonly [number, number], name = k): number | undefined => {
    const n = o[k]
    if (n !== undefined && !(typeof n === 'number' && n >= min && n <= max)) throw new BriefError(name, `нужно число от ${min} до ${max}.`)
    return n as number | undefined
  }
  const list = (k: string, most: number): Json[] | undefined => {
    const l = v[k]
    if (l === undefined) return undefined
    if (!Array.isArray(l) || l.length > most || !l.every(isObject)) throw new BriefError(k, `нужен список объектов, не больше ${most}.`)
    return l
  }
  const need = <T>(x: T | undefined, name: string): T => { if (x === undefined) throw new BriefError(name, 'не указано.'); return x }
  const sides = SIDES.map(([k]) => k)
  if (v.pins !== undefined && !Array.isArray(v.pins)) throw new BriefError('pins', 'нужен список условий.')
  const pins = ((v.pins ?? []) as unknown[]).map((p, i): Pin => {
    const name = `pins[${i}]`
    if (!isObject(p)) throw new BriefError(name, 'нужен объект.')
    const what = among(p, 'what', Object.keys(PINNED) as Pinned[], `${name}.what`), side = among(p, 'side', sides, `${name}.side`), at = spot(p.at, `${name}.at`)
    if (!what) throw new BriefError(`${name}.what`, `не указано, к чему условие. Можно: ${Object.keys(PINNED).join(', ')}.`)
    if (!at === !side) throw new BriefError(name, 'нужно одно из двух: at или side.')
    return { what, strength: among(p, 'strength', STRENGTHS, `${name}.strength`) ?? 'must', ...(at ? { at } : {}), ...(side ? { side } : {}), ...(typeof p.source === 'string' ? { source: p.source } : {}) }
  })
  if (v.nuclei !== undefined && (!Array.isArray(v.nuclei) || !v.nuclei.length || v.nuclei.length > MOST.nuclei)) throw new BriefError('nuclei', `нужен список, от одной до ${MOST.nuclei} точек роста.`)
  const nuclei = (v.nuclei as unknown[] | undefined)?.map((o, i): NucleusWish => {
    const name = `nuclei[${i}]`
    if (!isObject(o)) throw new BriefError(name, 'нужен объект.')
    for (const k of Object.keys(o)) if (!['kind', 'stage', 'share', 'side', 'at', 'across', 'apart', 'open', 'name', 'id'].includes(k)) throw new BriefError(`${name}.${k}`, 'неизвестно. Есть: kind, stage, share, side, at, across, apart, open, name, id.')
    const kind = among(o, 'kind', NUCLEI.map(([k]) => k), `${name}.kind`), share = o.share
    if (!kind) throw new BriefError(`${name}.kind`, `не указан вид. Можно: ${NUCLEI.map(([k]) => k).join(', ')}.`)
    if (share !== undefined && !(typeof share === 'number' && share >= 0.05 && share <= 5)) throw new BriefError(`${name}.share`, 'нужно число от 0,05 до 5.')
    if (o.name !== undefined && (typeof o.name !== 'string' || o.name.length > 40)) throw new BriefError(`${name}.name`, 'нужна строка до 40 знаков.')
    const all = { stage: whole('stage', EPOCHS, o, `${name}.stage`), share, side: among(o, 'side', sides, `${name}.side`), at: spot(o.at, `${name}.at`), across: flag('across', o, `${name}.across`), apart: flag('apart', o, `${name}.apart`), open: flag('open', o, `${name}.open`), name: o.name, id: whole('id', [0, 10000], o, `${name}.id`) }
    return { kind, ...Object.fromEntries(Object.entries(all).filter(([, x]) => x !== undefined)) }
  })
  if (nuclei && (nuclei[0]!.at || nuclei[0]!.side)) throw new BriefError('nuclei[0]', 'место главного рынка задаёт условие в pins: { "what": "market" }.')
  if (nuclei && nuclei[0]!.kind !== 'market') throw new BriefError('nuclei[0].kind', 'первым идёт главный рынок: market.')
  const ids = (nuclei ?? []).map((n, i) => n.id ?? i)
  if (new Set(ids).size < ids.length) throw new BriefError('nuclei', 'номера id повторяются.')
  const hills = list('hills', MOST.hills)?.map((o, i): Hill => ({ at: need(spot(o.at, `hills[${i}].at`), `hills[${i}].at`), radius: need(number(o, 'radius', HILL.radius, `hills[${i}].radius`), `hills[${i}].radius`), height: need(number(o, 'height', HILL.height, `hills[${i}].height`), `hills[${i}].height`) }))
  const rivers = list('rivers', MOST.rivers)?.map((o, i): Stream => {
    const name = `rivers[${i}]`
    if (!Array.isArray(o.line) || o.line.length < 2 || o.line.length > 80) throw new BriefError(`${name}.line`, 'нужны от 2 до 80 точек.')
    return { line: o.line.map((p, k) => need(spot(p, `${name}.line[${k}]`), `${name}.line[${k}]`)), width: need(number(o, 'width', STREAM, `${name}.width`), `${name}.width`) }
  })
  const canals = list('canals', MOST.canals)?.map((o, i): Canal => {
    const name = `canals[${i}]`
    if (!Array.isArray(o.line) || o.line.length < 2 || o.line.length > 80) throw new BriefError(`${name}.line`, 'нужны от 2 до 80 точек.')
    return { line: o.line.map((p, k) => need(spot(p, `${name}.line[${k}]`), `${name}.line[${k}]`)), width: need(number(o, 'width', CANAL, `${name}.width`), `${name}.width`), ...(flag('given', o, `${name}.given`) ? { given: true as const } : {}) }
  })
  const rings = (k: 'seas' | 'outline' | 'squares' | 'ponds' | 'marshes', most: number) => {
   if (v[k] !== undefined && (!Array.isArray(v[k]) || v[k].length > most)) throw new BriefError(k, `нужен список контуров, не больше ${most}.`)
   return (v[k] as unknown[] | undefined)?.map((ring, i): Pt[] => {
    const name = `${k}[${i}]`
    if (!Array.isArray(ring) || ring.length < 3 || ring.length > 120) throw new BriefError(name, 'нужны от 3 до 120 точек контура.')
    return ring.map((p, k) => need(spot(p, `${name}[${k}]`), `${name}[${k}]`))
   })
  }
  const seas = rings('seas', 4), outline = rings('outline', MOST.outline), squares = rings('squares', MOST.squares), ponds = rings('ponds', MOST.ponds), marshes = rings('marshes', MOST.marshes)
  const greens = list('greens', MOST.greens)?.map((o, i): GreenWish => {
    const name = `greens[${i}]`
    for (const k of Object.keys(o)) if (!['line', 'kind', 'name'].includes(k)) throw new BriefError(`${name}.${k}`, 'неизвестно. Есть: line, kind, name.')
    if (!Array.isArray(o.line) || o.line.length < 3 || o.line.length > 120) throw new BriefError(`${name}.line`, 'нужны от 3 до 120 точек контура.')
    if (o.name !== undefined && !(typeof o.name === 'string' && o.name.length <= 60)) throw new BriefError(`${name}.name`, 'нужна строка до 60 знаков.')
    return { line: o.line.map((p, k) => need(spot(p, `${name}.line[${k}]`), `${name}.line[${k}]`)), kind: among(o, 'kind', GREENS.map(([k]) => k), `${name}.kind`) ?? 'park', ...(o.name ? { name: o.name } : {}) }
  })
  const isles = list('isles', MOST.isles)?.map((o, i): Isle => {
    const name = `isles[${i}]`, all = { at: spot(o.at, `${name}.at`), radius: number(o, 'radius', ISLE, `${name}.radius`), turn: number(o, 'turn', [-10, 10], `${name}.turn`), castle: flag('castle', o, `${name}.castle`) }
    for (const k of Object.keys(o)) if (!(k in all)) throw new BriefError(`${name}.${k}`, `неизвестно. Есть: ${Object.keys(all).join(', ')}.`)
    return Object.fromEntries(Object.entries(all).filter(([, x]) => x !== undefined))
  })
  const areas = list('areas', MOST.areas)?.map((o, i): Area => {
    const name = `areas[${i}]`, density = number(o, 'density', FABRIC.density, `${name}.density`), ward = among(o, 'ward', WARDS.map(([k]) => k), `${name}.ward`)
    if (o.name !== undefined && (typeof o.name !== 'string' || !o.name.trim() || o.name.length > 40)) throw new BriefError(`${name}.name`, 'нужна строка до 40 знаков.')
    if (density === undefined && ward === undefined && o.name === undefined) throw new BriefError(name, 'нужна плотность density, характер ward или имя name.')
    return { at: need(spot(o.at, `${name}.at`), `${name}.at`), ...(density === undefined ? {} : { density }), ...(ward ? { ward } : {}), ...(typeof o.name === 'string' ? { name: o.name.trim() } : {}) }
  })
  const bridges = list('bridges', MOST.bridges)?.map((o, i): Crossing => { const width = number(o, 'width', BRIDGE, `bridges[${i}].width`); if (o.name !== undefined && !(typeof o.name === 'string' && o.name.length <= 60)) throw new BriefError(`bridges[${i}].name`, 'нужна строка до 60 знаков.'); return { at: need(spot(o.at, `bridges[${i}].at`), `bridges[${i}].at`), ...(width === undefined ? {} : { width }), ...(o.name ? { name: o.name as string } : {}) } })
  const waysOf = (k: 'ways' | 'avenues' | 'moles', wide: readonly [number, number]) => list(k, MOST[k])?.map((o, i): Way => {
    const name = `${k}[${i}]`
    if (!Array.isArray(o.line) || o.line.length < 2 || o.line.length > 80) throw new BriefError(`${name}.line`, 'нужны от 2 до 80 точек.')
    return { line: o.line.map((p, k) => need(spot(p, `${name}.line[${k}]`), `${name}.line[${k}]`)), width: need(number(o, 'width', wide, `${name}.width`), `${name}.width`) }
  }), ways = waysOf('ways', STREET), avenues = waysOf('avenues', AVENUE), moles = waysOf('moles', MOLE)
  const lines = (k: 'wharves' | 'ferries' | 'embankments' | 'chains', least: number, most: number) => {
    if (v[k] !== undefined && (!Array.isArray(v[k]) || v[k].length > MOST[k])) throw new BriefError(k, `нужен список линий, не больше ${MOST[k]}.`)
    return (v[k] as unknown[] | undefined)?.map((l, i): Pt[] => {
      if (!Array.isArray(l) || l.length < least || l.length > most) throw new BriefError(`${k}[${i}]`, most === least ? `нужны ровно ${least} точки.` : `нужны от ${least} до ${most} точек.`)
      return l.map((p, n) => need(spot(p, `${k}[${i}][${n}]`), `${k}[${i}][${n}]`))
    })
  }, wharves = lines('wharves', 2, 80), ferries = lines('ferries', 2, 2), embankments = lines('embankments', 2, 80), chains = lines('chains', 2, 2)
  const spots = (k: 'docks' | 'mills' | 'quarries'): Pt[] | undefined => {
    const l = v[k]
    if (l === undefined) return undefined
    if (!Array.isArray(l) || l.length > MOST[k]) throw new BriefError(k, `нужен список точек, не больше ${MOST[k]}.`)
    return l.map((p, i): Pt => need(spot(p, `${k}[${i}]`), `${k}[${i}]`))
  }, docks = spots('docks'), mills = spots('mills'), quarries = spots('quarries')
  const forts = list('forts', MOST.forts)?.map((o, i): FortWish => {
    for (const k of Object.keys(o)) if (k !== 'at' && k !== 'radius') throw new BriefError(`forts[${i}].${k}`, 'неизвестно. Есть: at, radius.')
    return { at: need(spot(o.at, `forts[${i}].at`), `forts[${i}].at`), radius: number(o, 'radius', FORT, `forts[${i}].radius`) ?? 18 }
  })
  const halls = list('halls', MOST.halls)?.map((o, i): HallWish => {
    const name = `halls[${i}]`, { size, model, name: title } = o
    for (const k of Object.keys(o)) if (!['at', 'size', 'turn', 'model', 'form', 'name'].includes(k)) throw new BriefError(`${name}.${k}`, 'неизвестно. Есть: at, size, turn, model, form, name.')
    const form = o.form as HallForm | undefined
    if (form !== undefined && !HALL_FORMS.some(([k]) => k === form)) throw new BriefError(`${name}.form`, `есть: ${HALL_FORMS.map(([k]) => k).join(', ')}.`)
    if (!(Array.isArray(size) && size.length === 2 && size.every(n => typeof n === 'number' && n >= HALL[0] && n <= HALL[1]))) throw new BriefError(`${name}.size`, `нужны глубина и ширина, от ${HALL[0]} до ${HALL[1]} м.`)
    if (model !== undefined && !(typeof model === 'string' && /^[a-z0-9-]{1,48}$/.test(model))) throw new BriefError(`${name}.model`, 'нужен номер своей модели.')
    if (title !== undefined && !(typeof title === 'string' && title.length <= 60)) throw new BriefError(`${name}.name`, 'нужна строка до 60 знаков.')
    const turn = number(o, 'turn', [-360, 360], `${name}.turn`)
    return { at: need(spot(o.at, `${name}.at`), `${name}.at`), size: size as unknown as [number, number], ...(turn === undefined ? {} : { turn }), ...(model ? { model } : {}), ...(form ? { form } : {}), ...(title ? { name: title } : {}) }
  })
  if (v.widths !== undefined && !(Array.isArray(v.widths) && v.widths.length > 0 && v.widths.length < 3 && v.widths.every(n => typeof n === 'number' && n >= STREAM[0] && n <= STREAM[1]))) throw new BriefError('widths', `нужны одно или два числа от ${STREAM[0]} до ${STREAM[1]}: ширина реки и притока в метрах.`)
  const hand = number(v, 'hand', [-1, 1]), ground = number(v, 'ground', [50, 3000]), axis = number(v, 'axis', [-10, 10]), roomy = typeof v.roomy === 'number' ? number(v, 'roomy', [2, 6]) : flag('roomy')
  if (hand !== undefined && Math.abs(hand) !== 1) throw new BriefError('hand', 'нужно 1 или -1.')
  const core = among(v, 'core', CORES.map(([k]) => k)), density = number(v, 'density', FABRIC.density), houses = number(v, 'houses', FABRIC.houses), lanes = number(v, 'lanes', FABRIC.lanes), spans = number(v, 'spans', SPANS)
  let arms: Partial<Arms> | undefined
  if (v.arms !== undefined) {
    if (!isObject(v.arms)) throw new BriefError('arms', 'нужен объект с полями field, second, division, charge, ink.')
    for (const k of Object.keys(v.arms)) if (!['field', 'second', 'division', 'charge', 'ink'].includes(k)) throw new BriefError(`arms.${k}`, 'неизвестно. Есть: field, second, division, charge, ink.')
    for (const [k, list] of [['field', TINCTURES], ['second', TINCTURES], ['ink', TINCTURES], ['division', DIVISIONS], ['charge', CHARGES]] as const) among(v.arms, k, (list as readonly (readonly [string, string])[]).map(([n]) => n), `arms.${k}`)
    arms = cleanArms(v.arms)
  }
  const facing = among(v, 'facing', sides), entries = whole('entries', ENTRIES), centres = whole('centres', CENTRES), springs = flag('springs')
  const sea = among(v, 'sea', SEAS.map(([k]) => k)), river = among(v, 'river', RIVERS.map(([k]) => k)), relief = among(v, 'relief', RELIEFS.map(([k]) => k))
  return {
    site: among(v, 'site', SITES.map(([k]) => k)) ?? d.site, population: whole('population', POPULATION) ?? (outline?.length ? peopleOn(outline, canals, [...(greens ?? []).map(g => g.line), ...(ponds ?? []).filter(r => !greens?.some(g => pointInRing(r[0]!, g.line)))]) : d.population), epochs: whole('epochs', EPOCHS) ?? d.epochs,
    ...(arms ? { arms } : {}), ...(v.outskirts === undefined ? {} : { outskirts: among(v, 'outskirts', OUTSKIRTS.map(([k]) => k))! }), ...(v.moats === undefined ? {} : { moats: among(v, 'moats', MOATS.map(([k]) => k))! }), walls: among(v, 'walls', WALLS.map(([k]) => k)) ?? d.walls, castle: flag('castle') ?? d.castle, harbour: flag('harbour') ?? d.harbour, seed: whole('seed', [0, 2 ** 31 - 1]) ?? d.seed, pins,
    ...(facing ? { facing } : {}), ...(entries ? { entries } : {}), ...(centres ? { centres } : {}), ...(nuclei ? { nuclei } : {}),
    ...(sea ? { sea } : {}), ...(river ? { river } : {}), ...(relief ? { relief } : {}), ...(springs !== undefined ? { springs } : {}),
    ...(v.widths ? { widths: v.widths as number[] } : {}), ...(hills ? { hills } : {}), ...(rivers ? { rivers } : {}), ...(canals?.length ? { canals } : {}), ...(seas?.length ? { seas } : {}), ...(isles ? { isles } : {}), ...(hand ? { hand: hand as 1 | -1 } : {}), ...(ground ? { ground } : {}), ...(axis !== undefined ? { axis } : {}), ...(roomy ? { roomy } : {}),
    ...(core ? { core } : {}), ...(density !== undefined ? { density } : {}), ...(houses !== undefined ? { houses } : {}), ...(lanes !== undefined ? { lanes } : {}), ...(areas?.length ? { areas } : {}), ...(spans !== undefined ? { spans } : {}), ...(bridges ? { bridges } : {}), ...(ways?.length ? { ways } : {}), ...(avenues?.length ? { avenues } : {}), ...(outline?.length ? { outline } : {}), ...(squares?.length ? { squares } : {}), ...(halls?.length ? { halls } : {}), ...(greens?.length ? { greens } : {}), ...(ponds?.length ? { ponds } : {}), ...(marshes?.length ? { marshes } : {}), ...(wharves?.length ? { wharves } : {}), ...(moles?.length ? { moles } : {}), ...(ferries?.length ? { ferries } : {}), ...(embankments?.length ? { embankments } : {}), ...(docks?.length ? { docks } : {}), ...(mills?.length ? { mills } : {}), ...(quarries?.length ? { quarries } : {}), ...(forts?.length ? { forts } : {}), ...(chains?.length ? { chains } : {}), ...(flag('works') ? { works: true } : {}),
  }
}

/** People from which a town gets these by itself, see `works`; the first two at the sea. */
export const WORKS = { embankment: 6000, dock: 10000, /** Where a part grew around a monastery, and anywhere. */ abbey: 3000, quiet: 5000, /** Ditch before the town wall. */ moat: 5000, barracks: 4000, arsenal: 9000, /** On a river. */ mill: 2500, guild: 5000, market: 6000, customs: 7000, granary: 8000, /** Before the gates, and before the walls. */ inn: 3000, huts: 4500, /** Away from the town. */ leper: 6000, quarry: 7000 } as const

/** Settled hectares of a town: a fit over 173 European towns around 1300 (PLOS ONE, PMC5051806). */
export const hectares = (population: number): number => 0.119 * population ** 0.714
/** People who usually live inside these borders; canals with their quays, greens and ponds left out. */
function peopleOn(outline: readonly (readonly Pt[])[], canals: readonly Canal[] = [], open: readonly (readonly Pt[])[] = []): number {
  const area = outline.reduce((s, r) => s + Math.abs(signedArea(r)), 0), wet = canals.reduce((s, o) => s + o.line.slice(1).reduce((l, p, i) => l + (outline.some(r => pointInRing(p, r)) ? Math.hypot(p[0] - o.line[i]![0], p[1] - o.line[i]![1]) : 0), 0) * (o.width + 14), 0) + open.reduce((s, r) => s + (outline.some(o => pointInRing(centroid(r), o)) ? Math.abs(signedArea(r)) : 0), 0)
  const n = (Math.max(0.3 * area, area - wet) / 1e4 / 0.119) ** (1 / 0.714), step = 10 ** Math.max(1, Math.floor(Math.log10(n)) - 1)
  return Math.max(POPULATION[0], Math.min(POPULATION[1], Math.round(n / step) * step))
}
