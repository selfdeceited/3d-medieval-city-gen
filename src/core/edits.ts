import type { Building, City } from './city.ts'
import type { Gables, Openings, RoofCover, RoofType, StyleOptions } from './options.ts'
import type { Thing } from './things.ts'
import { assignKinds, type Kind } from './trades.ts'

export type WallKind = 'plaster' | 'timber' | 'stone' | 'brick' | 'planks' | 'logs'

/** Changes to one building. A missing field follows the district and the city. */
export interface HouseEdit {
  kind?: Kind
  floors?: number
  walls?: WallKind
  roof?: RoofType
  cover?: RoofCover
  openings?: Openings
  gables?: Gables
  /** Degree of the fairy-tale layer, 0..1. */
  fantasy?: number
  wallColour?: string
  roofColour?: string
}

/** Changes to all buildings of a district. */
export interface DistrictEdit {
  minFloors?: number
  maxFloors?: number
  stone?: number
  brick?: number
  logs?: number
  planks?: number
  timber?: number
  openings?: Openings
  fantasy?: number
  roof?: RoofType
  roofCover?: RoofCover
  wallColours?: string[]
  roofColours?: string[]
  workshops?: number
  shops?: number
  /** Multiplies the number of things at the buildings, 0..2. */
  things?: number
}

/**
 * Keys are building ids and district indices; '-1' is the land outside all districts.
 * `places` holds the whole list of things of every place the user changed, so nothing there depends on the settings any more.
 */
export interface Edits { districts: Record<string, DistrictEdit>; houses: Record<string, HouseEdit>; places: Record<string, Thing[]> }
export const noEdits = (): Edits => ({ districts: {}, houses: {}, places: {} })
export const countEdits = (e: Edits): { districts: number; houses: number; places: number } => ({ districts: Object.keys(e.districts).length, houses: Object.keys(e.houses).length, places: Object.keys(e.places).length })

/** Copy with one field changed; `undefined` returns the field to the level above. */
export function edited<T extends object>(all: Record<string, T>, id: string, field: keyof T, value: unknown): Record<string, T> {
  const next = { ...all[id] } as T, out = { ...all }
  if (value === undefined) delete next[field]; else next[field] = value as T[keyof T]
  if (Object.keys(next).length) out[id] = next; else delete out[id]
  return out
}

export function districtBuildings(o: StyleOptions['buildings'], e: DistrictEdit | undefined): StyleOptions['buildings'] {
  if (!e) return o
  const { roof, workshops: _w, shops: _s, things: _t, fantasy: _f, ...rest } = e
  return { ...o, ...rest, roofs: roof ? { gable: 0, hip: 0, pyramid: 0, flat: 0, [roof]: 1 } : o.roofs }
}

export function kindsOf(city: City, o: StyleOptions, edits: Edits): Kind[] {
  const kinds = assignKinds(city, o.seed, o.trades, (h: Building) => {
    const e = edits.districts[h.district]
    return e ? { ...o.trades, workshops: e.workshops ?? o.trades.workshops, shops: e.shops ?? o.trades.shops } : o.trades
  })
  for (const [id, e] of Object.entries(edits.houses)) if (e.kind && Number(id) in kinds) kinds[Number(id)] = e.kind
  return kinds
}

/** Buildings that look different after going from one set of edits to another. */
export function changedHouses(city: City, a: Edits, b: Edits): number[] {
  const differs = <T>(x: Record<string, T>, y: Record<string, T>) => new Set([...Object.keys(x), ...Object.keys(y)].filter(k => JSON.stringify(x[k]) !== JSON.stringify(y[k])))
  const looks = (d: Edits['districts']) => Object.fromEntries(Object.entries(d).map(([k, { things: _, ...e }]) => [k, e]).filter(([, e]) => Object.keys(e as object).length)) as Edits['districts']
  const districts = differs(looks(a.districts), looks(b.districts)), houses = differs(a.houses, b.houses)
  return city.houses.filter(h => houses.has(String(h.id)) || districts.has(String(h.district))).map(h => h.id)
}
