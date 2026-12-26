import type { Brief } from '../plan/brief.ts'
import type { Restyle } from './restyle.ts'

export type Spot = { building: number } | { district: number } | { place: string } | { at: readonly [number, number] }
/** Requests of the MCP server to the open 3D page. */
export type EditorAsk =
  | { do: 'open'; town: string; name: string; brief: Brief; discard: boolean }
  | { do: 'state'; options: boolean }
  | { do: 'change'; change: Restyle; hour?: number; picture: boolean }
  | { do: 'find'; kind?: string; group?: string; district?: number; near?: readonly [number, number]; limit: number }
  | { do: 'show'; spot?: Spot; /** The whole town. */ overview?: boolean; /** Where the eye is, seen from the spot, in degrees from east to north. */ from?: number; distance?: number; height?: number; hour?: number; picture: boolean }
  | { do: 'undo' }
/** `image` is a JPEG in base64. */
export type EditorAnswer = { text: string; image?: string } | { error: string }
