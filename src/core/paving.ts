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
export interface SquareLook { paving: Paving; colour: string; blend: number; roads: boolean }

/** At this softness stones end one by one and earth fades out over a metre; less is a clean cut, more spreads over several metres. */
export const USUAL_BLEND = 0.25
/** Stone comes in the colour of the squares of the city, everything else in its own. */
const STONE: ReadonlySet<Paving> = new Set(['cobble', 'setts', 'flags'])
const colourOf = (p: Paving, { square, squareColour }: StyleOptions['roads']): string => (p === square || (STONE.has(p) && STONE.has(square)) ? squareColour : NATURAL[p])

/** Look of every square: the settings of the city, then the map, then the hand of the user. */
export function squareLooks({ roads }: Pick<StyleOptions, 'roads'>, count: number, drawn: readonly (Ground | null)[] | undefined, edits: Edits['squares']): SquareLook[] {
  return Array.from({ length: count }, (_, i): SquareLook => {
    const map = roads.drawn ? drawn?.[i] : undefined, own = edits?.[i], paving = own?.paving ?? map?.paving ?? roads.square
    return { paving, colour: own?.colour ?? colourOf(paving, roads), blend: own?.blend ?? map?.blend ?? roads.squareBlend, roads: own?.roads ?? map?.roads ?? false }
  })
}
