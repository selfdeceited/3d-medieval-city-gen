import type { City } from './city.ts'
import type { Edits, HouseEdit } from './edits.ts'

/** What a drawn map tells about a building beyond its outline. Changes made by the user go over it. */
export const MAKES = ['tiles', 'wood', 'straw', 'inn', 'store', 'manor', 'flat', 'tower', 'dome', 'mill', 'beacon', 'ruin', 'stump'] as const
export type Make = (typeof MAKES)[number]
export const isMake = (v: unknown): v is Make => typeof v === 'string' && (MAKES as readonly string[]).includes(v)
/** Left standing without a roof. */
export const isRuin = (m: Make | undefined): boolean => m === 'ruin' || m === 'stump'

/** The look of such a building; `area` is of its ground, square metres. */
export function lookOf(make: Make, area: number): HouseEdit {
  if (make === 'straw') return { cover: 'thatch', roof: 'gable', floors: 1 }
  if (make === 'wood') return { cover: 'shingle', roof: 'gable', floors: area < 42 ? 1 : 2 }
  if (make === 'tiles') return { floors: area < 45 ? 2 : 3 }
  if (make === 'inn') return { kind: 'tavern', floors: 3 }
  if (make === 'store') return { kind: 'warehouse' }
  if (make === 'manor') return { kind: 'house', floors: 3, roof: 'hip' }
  if (make === 'flat') return { roof: 'flat', walls: 'plaster', floors: 2 }
  if (make === 'mill') return { kind: 'mill' }
  if (make === 'dome') return { kind: 'house', walls: 'stone', floors: area < 30 ? 1 : 3, roof: 'pyramid', openings: 'round' }
  if (make === 'beacon') return { kind: 'house', walls: 'stone', floors: 7, roof: 'pyramid' }
  return { kind: 'house', walls: 'stone', floors: area > 90 ? 5 : area > 30 ? 4 : 3, roof: 'pyramid' }
}

/** Changes of the user to one building over what its map tells of it. */
export function editOf(city: City, id: number, edits: Edits): HouseEdit | undefined {
  const make = city.given?.makes?.[id], own = edits.houses[id], h = city.houses[id]
  return make && h ? { ...lookOf(make, h.area), ...own } : own
}
