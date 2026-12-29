import type { Edits } from './edits.ts'
import { NATURAL, type Paving, type StyleOptions } from './options.ts'

/** What somebody chose for one square; a missing field follows the map and the city. */
export interface SquareEdit {
  paving?: Paving
  colour?: string
  /** How far its edge melts into what lies beside it, 0..1. */
  blend?: number
  /** Streets and roads are seen on it. */
  roads?: boolean
}
/** Surface of a square as a drawn map has it. */
export interface Ground { paving: Paving; blend: number; roads?: true }
/** What somebody chose for one road or street; a missing field follows the map and the city. */
export type WayEdit = Pick<SquareEdit, 'paving' | 'colour' | 'blend'>
/** Which settings of the city a way follows: those of main roads in town, of streets, or of roads outside. */
export type WayPart = 'main' | 'street' | 'country'
export interface SquareLook { paving: Paving; colour: string; blend: number; roads: boolean }

/** At this softness stones end one by one and earth fades out over a metre; less is a clean cut, more spreads over several metres. */
export const USUAL_BLEND = 0.25
/** Stone comes in the colour of the squares of the city, everything else in its own. */
const STONE: ReadonlySet<Paving> = new Set(['cobble', 'setts', 'flags'])
const colourOf = (p: Paving, usual: Paving, colour: string): string => (p === usual || (STONE.has(p) && STONE.has(usual)) ? colour : NATURAL[p])

/** Look of every square: the settings of the city, then the map, then the hand of the user. */
export function squareLooks({ roads }: Pick<StyleOptions, 'roads'>, count: number, drawn: readonly (Ground | null)[] | undefined, edits: Edits['squares']): SquareLook[] {
  return Array.from({ length: count }, (_, i): SquareLook => {
    const map = roads.drawn ? drawn?.[i] : undefined, own = edits?.[i], paving = own?.paving ?? map?.paving ?? roads.square
    return { paving, colour: own?.colour ?? colourOf(paving, roads.square, roads.squareColour), blend: own?.blend ?? map?.blend ?? roads.squareBlend, roads: own?.roads ?? map?.roads ?? false }
  })
}

/** Number of a way as the edits know it: `12` for one of the map, main roads first, `o3` for one laid by the user. */
export const wayKey = (n: number, ofMap: number): string => (n < ofMap ? String(n) : `o${n - ofMap}`)
/** And back: its place among the ways of the map and those of the user after them; -1 when there is none. */
export function wayNumber(key: string, ofMap: number, own: number): number {
  const m = /^(o?)(\d+)$/.exec(key), n = m ? Number(m[2]) : NaN
  return m && n < (m[1] ? own : ofMap) ? (m[1] ? ofMap + n : n) : -1
}

/** What a way has of its own: the hand of the user over the map. What is missing it takes from the city. */
export function wayOwn(roads: StyleOptions['roads'], part: WayPart, drawn: Ground | null | undefined, edit: WayEdit | undefined): WayEdit {
  const map = roads.drawn ? drawn : undefined, paving = edit?.paving ?? map?.paving, blend = edit?.blend ?? map?.blend, colour = edit?.colour ?? (paving && colourOf(paving, roads[part], roads[`${part}Colour`]))
  return { ...(paving ? { paving } : {}), ...(colour ? { colour } : {}), ...(blend === undefined ? {} : { blend }) }
}
/** Look of a way: the settings of the city, then the map, then the hand of the user. */
export const wayLook = (roads: StyleOptions['roads'], part: WayPart, drawn: Ground | null | undefined, edit: WayEdit | undefined): Required<WayEdit> => ({ paving: roads[part], colour: roads[`${part}Colour`], blend: roads.blend, ...wayOwn(roads, part, drawn, edit) })
