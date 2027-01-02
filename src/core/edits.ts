import type { BridgeKind } from './bridges.ts'
import type { Building, City } from './city.ts'
import type { Crown } from './crowns.ts'
import type { Pt } from './geom.ts'
import type { SquareEdit, WayEdit } from './paving.ts'
import type { HallShape } from './halls.ts'
import type { Model } from './models.ts'
import type { CastlePlan, Gables, Openings, RoofCover, RoofType, StyleOptions, Temple, TemplePlan } from './options.ts'
import type { Ruin } from './ruins.ts'
import type { StreetEdits } from './relay.ts'
import { siteCount, type SiteEdits } from './site.ts'
import { lookOf } from './makes.ts'
import { modelOf, type Thing, type UsualKind } from './things.ts'
import { assignKinds, type DistrictTrades, type Kind } from './trades.ts'
import { wardLook, type Ward, type WardLook } from './wards.ts'

export type WallKind = 'plaster' | 'timber' | 'stone' | 'brick' | 'planks' | 'logs'

/** Changes to one building. A missing field follows the district and the city. */
export interface HouseEdit {
  kind?: Kind
  /** Stands in ruins, or whole among them. */
  ruin?: Ruin | 'none'
  floors?: number
  walls?: WallKind
  roof?: RoofType
  cover?: RoofCover
  openings?: Openings
  gables?: Gables
  /** What stands on the roof, and how large it is against its usual size. */
  turret?: Crown | 'none'
  turretSize?: number
  /** Steepness of its roof against the usual one. */
  turretPitch?: number
  /** Form of a church or a cathedral, and of a castle. */
  temple?: TemplePlan
  /** Style of this temple, instead of the one of the city. */
  style?: Temple
  castle?: CastlePlan
  /** Degree of the fairy-tale layer, 0..1. */
  fantasy?: number
  wallColour?: string
  roofColour?: string
  /** Number of an own model that stands here instead of the house. */
  model?: string
}

/** Changes to all buildings of a district. */
export interface DistrictEdit {
  /** Who lives here, instead of what the map says. */
  ward?: Ward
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
  /** Share of the houses in ruins, 0..1, and what ruins they are. */
  ruins?: number
  ruin?: Ruin
}

/**
 * Keys are building ids and district indices; '-1' is the land outside all districts.
 * `places` holds the whole list of things of every place the user changed, so nothing there depends on the settings any more.
 */
export interface Edits { /** Surfaces of single squares, by their number. */ squares?: Record<string, SquareEdit>; /** Surfaces of single roads and streets, by `wayKey`. */ ways?: Record<string, WayEdit>; districts: Record<string, DistrictEdit>; houses: Record<string, HouseEdit>; places: Record<string, Thing[]>; streets?: StreetEdits; site?: SiteEdits; /** Ready looks chosen for the big buildings of the plan, by their number. */ halls?: Record<string, HallShape['form']>; /** What single bridges are, by their number. */ bridges?: Record<string, BridgeKind>; /** Trees that were removed, by their places. */ felled?: Pt[]; /** Own models used here, so that the file needs no library. */ models?: Record<string, Model>; /** Own models that stand wherever an ordinary thing would. */ swaps?: Partial<Record<UsualKind, string>> }
export const noEdits = (): Edits => ({ districts: {}, houses: {}, places: {} })
export const countEdits = (e: Edits): { districts: number; houses: number; places: number; streets: number; site: number; swaps: number; halls: number; squares: number; ways: number; bridges: number; trees: number } => ({ trees: e.felled?.length ?? 0, bridges: Object.keys(e.bridges ?? {}).length, ways: Object.keys(e.ways ?? {}).length, squares: Object.keys(e.squares ?? {}).length, halls: Object.keys(e.halls ?? {}).length, swaps: Object.keys(e.swaps ?? {}).length, site: siteCount(e.site), streets: e.streets ? e.streets.ways.length + e.streets.razed.length + e.streets.plain.length : 0, districts: Object.keys(e.districts).length, houses: Object.keys(e.houses).length, places: Object.keys(e.places).length })

/** Copy with one field changed; `undefined` returns the field to the level above. */
export function edited<T extends object>(all: Record<string, T>, id: string, field: keyof T, value: unknown): Record<string, T> {
  const next = { ...all[id] } as T, out = { ...all }
  if (value === undefined) delete next[field]; else next[field] = value as T[keyof T]
  if (Object.keys(next).length) out[id] = next; else delete out[id]
  return out
}

export const wardIn = (city: Pick<City, 'districts'>, district: number, edits: Edits): Ward => edits.districts[district]?.ward ?? city.districts[district]?.ward ?? 'plain'

/** How a district looks: the options of the city, shifted by who lives there, then by its own edits. */
export function districtLook(o: Pick<StyleOptions, 'buildings' | 'trades'>, ward: Ward, e: DistrictEdit | undefined): WardLook {
  const look = wardLook(o, ward)
  if (!e) return look
  const { ward: _, roof, workshops = look.workshops, shops = look.shops, things = 1, fantasy: _f, ruins: _r, ruin: _k, ...rest } = e
  return { buildings: { ...look.buildings, ...rest, roofs: roof ? { gable: 0, hip: 0, pyramid: 0, flat: 0, [roof]: 1 } : look.buildings.roofs }, workshops, shops, things: look.things * things, thatch: rest.roofCover || rest.roofColours ? 0 : look.thatch }
}

export function kindsOf(city: City, o: StyleOptions, edits: Edits): Kind[] {
  const known = new Map<number, DistrictTrades>(), tradesOf = (h: Building): DistrictTrades => {
    let t = known.get(h.district)
    if (!t) { const ward = wardIn(city, h.district, edits), { workshops, shops } = districtLook(o, ward, edits.districts[h.district]); known.set(h.district, (t = { workshops, shops, ward: o.buildings.wards ? ward : 'plain' })) }
    return t
  }
  const kinds = assignKinds(city, o.seed, o.trades, tradesOf)
  city.given?.makes?.forEach((m, id) => { const own = lookOf(m, 0).kind; if (own) kinds[id] = own })
  for (const [id, e] of Object.entries(edits.houses)) if (e.kind && Number(id) in kinds) kinds[Number(id)] = e.kind
  return kinds
}

/** How often each model is used: things put by hand, houses and swaps. */
export function modelUses(e: Edits): Map<string, number> {
  const n = new Map<string, number>(), count = (id: string | null | undefined) => { if (id) n.set(id, (n.get(id) ?? 0) + 1) }
  for (const list of Object.values(e.places)) for (const t of list) count(modelOf(t.kind))
  for (const h of Object.values(e.houses)) count(h.model)
  for (const id of Object.values(e.swaps ?? {})) count(id)
  return n
}

/** Buildings that look different after going from one set of edits to another. */
export function changedHouses(city: City, a: Edits, b: Edits): number[] {
  const differs = <T>(x: Record<string, T>, y: Record<string, T>) => new Set([...Object.keys(x), ...Object.keys(y)].filter(k => JSON.stringify(x[k]) !== JSON.stringify(y[k])))
  const looks = (d: Edits['districts']) => Object.fromEntries(Object.entries(d).map(([k, { things: _, ...e }]) => [k, e]).filter(([, e]) => Object.keys(e as object).length)) as Edits['districts']
  const districts = differs(looks(a.districts), looks(b.districts)), houses = differs(a.houses, b.houses), models = differs(a.models ?? {}, b.models ?? {})
  return city.houses.filter(h => houses.has(String(h.id)) || models.has(b.houses[h.id]?.model ?? '') || districts.has(String(h.district))).map(h => h.id)
}
