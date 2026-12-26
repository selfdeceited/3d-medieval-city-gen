import type { Pt } from '../core/geom.ts'

export const SITES = [['plain', 'Равнина на перекрёстке'], ['ford', 'Речная переправа'], ['bay', 'Морская бухта'], ['hill', 'Холм'], ['cape', 'Мыс с утёсом']] as const
export type SiteKind = (typeof SITES)[number][0]
export const SIDES = [['e', 'восток'], ['ne', 'северо-восток'], ['n', 'север'], ['nw', 'северо-запад'], ['w', 'запад'], ['sw', 'юго-запад'], ['s', 'юг'], ['se', 'юго-восток']] as const
export type Side = (typeof SIDES)[number][0]
export const sideAngle = (s: Side): number => (SIDES.findIndex(([k]) => k === s) * Math.PI) / 4
export const WALLS = [['none', 'Без стен'], ['land', 'С суши'], ['full', 'Со всех сторон']] as const
export type Walls = (typeof WALLS)[number][0]
export const PINNED = { market: 'рынок', castle: 'замок', harbour: 'гавань', entry: 'въезд' } as const
export type Pinned = keyof typeof PINNED
/** `must` is never given up silently, `should` is a wish, `free` only records a fact. */
export const STRENGTHS = ['must', 'should', 'free'] as const
export type Strength = (typeof STRENGTHS)[number]

/** A condition on the place of something: a point in metres from the middle of the map, or a side of the town. */
export interface Pin { what: Pinned; at?: Pt; side?: Side; strength: Strength; /** Where the condition comes from. */ source?: string }

export interface Brief {
  site: SiteKind
  /** Side of the sea, or the direction of the river. Without it the seed decides. */
  facing?: Side
  population: number
  /** Stages of growth, each with its own wall. */
  epochs: number
  walls: Walls
  castle: boolean
  harbour: boolean
  /** Roads that come from outside. Without it the population decides. */
  entries?: number
  pins: Pin[]
  seed: number
}

export const POPULATION = [200, 60000] as const, EPOCHS = [1, 3] as const, ENTRIES = [1, 6] as const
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
  const d = defaultBrief(), known = new Set(['site', 'facing', 'population', 'epochs', 'walls', 'castle', 'harbour', 'entries', 'pins', 'seed'])
  for (const k of Object.keys(v)) if (!known.has(k)) throw new BriefError(k, `неизвестно. Есть: ${[...known].join(', ')}.`)
  const among = <T extends string>(o: Json, k: string, items: readonly T[], name = k): T | undefined => {
    if (o[k] === undefined) return undefined
    if (!items.includes(o[k] as T)) throw new BriefError(name, `«${String(o[k])}» не подходит. Можно: ${items.join(', ')}.`)
    return o[k] as T
  }
  const whole = (k: string, [min, max]: readonly [number, number]): number | undefined => {
    const n = v[k]
    if (n === undefined) return undefined
    if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max) throw new BriefError(k, `нужно целое число от ${min} до ${max}.`)
    return n
  }
  const flag = (k: string): boolean | undefined => { if (v[k] !== undefined && typeof v[k] !== 'boolean') throw new BriefError(k, 'нужно true или false.'); return v[k] as boolean | undefined }
  if (v.pins !== undefined && !Array.isArray(v.pins)) throw new BriefError('pins', 'нужен список условий.')
  const sides = SIDES.map(([k]) => k), pins = ((v.pins ?? []) as unknown[]).map((p, i): Pin => {
    const name = `pins[${i}]`
    if (!isObject(p)) throw new BriefError(name, 'нужен объект.')
    const what = among(p, 'what', Object.keys(PINNED) as Pinned[], `${name}.what`), side = among(p, 'side', sides, `${name}.side`), at = p.at
    if (!what) throw new BriefError(`${name}.what`, `не указано, к чему условие. Можно: ${Object.keys(PINNED).join(', ')}.`)
    if (at !== undefined && !(Array.isArray(at) && at.length === 2 && at.every(n => typeof n === 'number' && Number.isFinite(n)))) throw new BriefError(`${name}.at`, 'нужны два числа: метры на восток и на север от середины карты.')
    if (!at === !side) throw new BriefError(name, 'нужно одно из двух: at или side.')
    return { what, strength: among(p, 'strength', STRENGTHS, `${name}.strength`) ?? 'must', ...(at ? { at: at as unknown as Pt } : {}), ...(side ? { side } : {}), ...(typeof p.source === 'string' ? { source: p.source } : {}) }
  })
  const facing = among(v, 'facing', sides), entries = whole('entries', ENTRIES)
  return {
    site: among(v, 'site', SITES.map(([k]) => k)) ?? d.site, population: whole('population', POPULATION) ?? d.population, epochs: whole('epochs', EPOCHS) ?? d.epochs,
    walls: among(v, 'walls', WALLS.map(([k]) => k)) ?? d.walls, castle: flag('castle') ?? d.castle, harbour: flag('harbour') ?? d.harbour, seed: whole('seed', [0, 2 ** 31 - 1]) ?? d.seed, pins,
    ...(facing ? { facing } : {}), ...(entries ? { entries } : {}),
  }
}

/** Settled hectares of a town: a fit over 173 European towns around 1300 (PLOS ONE, PMC5051806). */
export const hectares = (population: number): number => 0.119 * population ** 0.714
