import type { Brief } from '../plan/brief.ts'
import type { TownLook } from './look.ts'
import type { Restyle } from './restyle.ts'

export type Spot = { building: number } | { district: number } | { place: string } | { at: readonly [number, number] }
/** Requests of the MCP server to the open 3D page. */
export type EditorAsk =
  | { do: 'open'; town: string; name: string; brief: Brief; discard: boolean; look?: TownLook }
  | { do: 'state'; options: boolean; walls?: boolean; /** For the fences. */ near?: readonly [number, number] }
  | { do: 'change'; change: Restyle; hour?: number; picture: boolean }
  | { do: 'find'; kind?: string; group?: string; district?: number; near?: readonly [number, number]; limit: number }
  | { do: 'show'; spot?: Spot; /** The whole town. */ overview?: boolean; /** Where the eye is, seen from the spot, in degrees from east to north. */ from?: number; distance?: number; height?: number; hour?: number; picture: boolean }
  | { do: 'undo' }
  /** What the user sees now, with the marks drawn over it. The plan page answers this one too. */
  | { do: 'look' }
/** `image` is a JPEG in base64. */
export type EditorAnswer = { text: string; image?: string } | { error: string }

/** A message from a page to Claude. `chat` is the number of the conversation, `about` tells what is open on the page. */
export interface ChatMessage { chat: string; tab: string; text: string; about: string; /** The first one of its conversation. */ fresh: boolean }
/** A command of Claude: begins, gets its input, ends. All three have the same `id`. */
export type CallEvent = { call: { id: string; name: string } } | { input: { id: string; name: string; input: unknown; args: string } } | { result: { id: string; ok: boolean; text: string } }
/** One line of the answer. `picture` is a JPEG in base64. */
export type ChatEvent = { text: string } | CallEvent | { picture: string } | { done: true } | { error: string }
