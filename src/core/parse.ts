import { tr } from './lang.ts'
import { signedArea, type Pt, type Ring } from './geom.ts'
import type { Line, RawCity } from './city.ts'
import { isOwnMap, readMap } from './ownMap.ts'

/** A problem with the input that is shown to the user as is. */
export class CityFormatError extends Error {}

type Json = Record<string, unknown>
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)

function point(v: unknown, layer: string): Pt {
  if (Array.isArray(v) && Number.isFinite(v[0]) && Number.isFinite(v[1])) return [v[0] as number, v[1] as number]
  throw new CityFormatError(tr('The layer “{0}” has wrong coordinates.', layer))
}

function list(v: unknown, layer: string): unknown[] {
  if (Array.isArray(v)) return v
  throw new CityFormatError(tr('The layer “{0}” has an unexpected structure.', layer))
}

/** Drops repeated points and makes the ring counter-clockwise. Returns null when nothing is left of it. */
function ring(v: unknown, layer: string): Ring | null {
  const out: Pt[] = []
  for (const p of list(v, layer).map(q => point(q, layer))) {
    const l = out.at(-1)
    if (!l || Math.hypot(l[0] - p[0], l[1] - p[1]) > 0.01) out.push(p)
  }
  while (out.length > 1 && Math.hypot(out[0]![0] - out.at(-1)![0], out[0]![1] - out.at(-1)![1]) <= 0.01) out.pop()
  if (out.length < 3) return null
  const a = signedArea(out)
  if (Math.abs(a) < 0.5) return null
  return a > 0 ? out : out.reverse()
}

export function parseCityText(text: string, name: string): RawCity {
  let json: unknown
  try { json = JSON.parse(text) } catch { throw new CityFormatError(tr('The file is not JSON.')) }
  return parseCity(json, name)
}

export function parseCity(json: unknown, name: string): RawCity {
  const foreign = tr('This is not an export of an MFCG city')
  if (isOwnMap(json)) return readMap(json, name, reason => { throw new CityFormatError(reason) })
  if (!isObject(json) || !Array.isArray(json.features)) throw new CityFormatError(tr('{0}: the list features is missing.', foreign))
  const layers = new Map<string, Json>()
  for (const f of json.features) if (isObject(f) && typeof f.id === 'string') layers.set(f.id, f)
  const polygons = (id: string): Ring[] => {
    const f = layers.get(id)
    return f ? list(f.coordinates, id).map(p => ring(list(p, id)[0], id)).filter(r => r !== null) : []
  }
  const geometries = (id: string): Json[] => {
    const f = layers.get(id)
    return f ? list(f.geometries, id).filter(isObject) : []
  }
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : d)
  const values = layers.get('values') ?? {}
  const roadWidth = num(values.roadWidth, 8)
  const riverWidth = num(values.riverWidth, 30)
  const lines = (id: string, width: number): Line[] =>
    geometries(id).map(g => ({ pts: list(g.coordinates, id).map(p => point(p, id)), width: num(g.width, width) })).filter(l => l.pts.length > 1)

  if (!layers.has('buildings')) throw new CityFormatError(tr('{0}: the layer of buildings is missing.', foreign))
  const buildings = polygons('buildings')
  if (!buildings.length) throw new CityFormatError(tr('This export has not a single building.'))
  const wallThickness = num(values.wallThickness, 8.8)
  return {
    name,
    version: typeof values.version === 'string' ? values.version : '',
    roadWidth, riverWidth, wallThickness,
    towerRadius: num(values.towerRadius, 8),
    roads: lines('roads', roadWidth),
    walls: geometries('walls').flatMap(g => {
      const r = ring(list(g.coordinates, 'walls')[0], 'walls')
      return r ? [{ ring: r, width: num(g.width, wallThickness) }] : []
    }),
    rivers: lines('rivers', riverWidth),
    planks: lines('planks', 4.8),
    buildings,
    prisms: polygons('prisms'),
    squares: polygons('squares'),
    greens: polygons('greens'),
    fields: polygons('fields'),
    trees: layers.has('trees') ? list(layers.get('trees')!.coordinates, 'trees').map(p => point(p, 'trees')) : [],
    districts: geometries('districts').flatMap(g => {
      const r = ring(list(g.coordinates, 'districts')[0], 'districts')
      return r ? [{ name: typeof g.name === 'string' ? g.name : '', ring: r }] : []
    }),
    water: polygons('water'),
  }
}

/** "haunted_field.json" -> "Haunted Field". The export itself has no city name. */
export function nameFromFile(file: string): string {
  const base = file.replace(/^.*[\\/]/, '').replace(/\.(json|mommap)$/i, '').replace(/[_-]+/g, ' ').trim()
  return base ? base.replace(/(^|\s)\p{L}/gu, c => c.toUpperCase()) : tr('Nameless city')
}
