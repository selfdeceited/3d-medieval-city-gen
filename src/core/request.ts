import { tr } from './lang.ts'

/** What can be asked from the MFCG page. Everything here was checked against version 0.12.3. */
export const SIZES = ['small', 'medium', 'large'] as const
export const FEATURES = ['walls', 'citadel', 'plaza', 'temple', 'river', 'coast', 'greens'] as const
export type Size = (typeof SIZES)[number]
export type Feature = (typeof FEATURES)[number]

export interface CityRequest {
  seed: number
  size: Size
  features: Feature[]
  /** Custom city name; MFCG invents one when it is absent. */
  name?: string
  /** Direction of the sea as MFCG writes it into its links. */
  sea?: number
}

export class RequestError extends Error {}

const PAGE = 'https://watabou.github.io/city-generator/'
const MAX_SEED = 2147483647
const cleanName = (v: string) => v.replace(/[^\p{L}\p{N} '’.-]/gu, '').trim().slice(0, 40)

/** Checks untrusted input and keeps only known fields. */
export function checkRequest(v: unknown): CityRequest {
  const o = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>
  if (!Number.isInteger(o.seed) || (o.seed as number) < 1 || (o.seed as number) > MAX_SEED) throw new RequestError(tr('A seed must be a whole number from 1 to {0}.', MAX_SEED))
  if (!SIZES.includes(o.size as Size)) throw new RequestError(tr('Unknown size of the city.'))
  const r: CityRequest = { seed: o.seed as number, size: o.size as Size, features: FEATURES.filter(f => Array.isArray(o.features) && o.features.includes(f)) }
  if (typeof o.name === 'string' && cleanName(o.name)) r.name = cleanName(o.name)
  if (typeof o.sea === 'number' && Number.isFinite(o.sea)) r.sea = o.sea
  return r
}

/** Reads a permalink copied from the generator. */
export function parseLink(text: string): CityRequest {
  let url: URL
  try { url = new URL(text.trim()) } catch { throw new RequestError(tr('This is not a link.')) }
  if (url.protocol !== 'https:' || url.hostname !== 'watabou.github.io' || !url.pathname.startsWith('/city-generator')) throw new RequestError(tr('The link must look like https://watabou.github.io/city-generator/?seed=…'))
  const q = url.searchParams
  if (!q.has('seed')) throw new RequestError(tr('The link has no seed. Copy the permanent link from the menu of the generator.'))
  const tags = (q.get('tags') ?? '').split(',')
  // "fortress" is the generator's own word for the citadel.
  const on = (f: Feature) => tags.includes(f) || (f === 'citadel' && tags.includes('fortress')) || q.get(f) === '1'
  return checkRequest({
    seed: Number(q.get('seed')), size: SIZES.find(s => tags.includes(s)) ?? 'medium', features: FEATURES.filter(on),
    name: q.get('name') ?? undefined, sea: q.has('sea') ? Number(q.get('sea')) : undefined,
  })
}

export function cityLink(r: CityRequest): string {
  const url = new URL(PAGE)
  url.searchParams.set('seed', String(r.seed))
  url.searchParams.set('tags', [r.size, ...r.features].join(','))
  if (r.name) url.searchParams.set('name', r.name)
  if (r.sea !== undefined) url.searchParams.set('sea', String(r.sea))
  return url.href.replaceAll('%2C', ',')
}

export const randomSeed = (): number => 1 + Math.floor(Math.random() * (MAX_SEED - 1))
