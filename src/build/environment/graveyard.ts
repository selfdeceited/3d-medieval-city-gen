import type { City, GreenKind } from '../../core/city.ts'

/** Half of the path that crosses a graveyard. */
export const AISLE = 1.6
export const greenKind = (city: City, i: number): GreenKind => city.given?.greens?.[i]?.kind ?? 'park'
