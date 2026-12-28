import { tr } from './lang.ts'
import { noEdits, type Edits } from './edits.ts'
import type { Model } from './models.ts'
import { defaultOptions, type StyleOptions } from './options.ts'
import { restyle, RestyleError, type Restyle } from './restyle.ts'

/** How a town that was made from sources looks in 3D. It lives beside the plan. */
export interface TownLook {
  preset?: string
  options?: Record<string, unknown>
  swaps?: { kind: string; model: string }[]
  /** Own buildings and things on free land, by the coordinates of the plan. */
  things?: { kind: string; at: readonly [number, number] }[]
  hour?: number
  /** The models it uses; the server adds them. */
  models?: Record<string, Model>
}
/** Everything that does not depend on what stands where, for a city that is not built yet. Throws a `RestyleError`. */
export function dressed({ preset, options, swaps, models }: TownLook, radius = 300): { options: StyleOptions; edits: Edits } {
  const nowhere = (): never => { throw new RestyleError(tr('The city is not built yet.')) }
  const { options: o, edits } = restyle({ options: defaultOptions(), edits: noEdits() }, { ...(preset ? { preset } : {}), ...(options ? { options } : {}), ...(swaps ? { swaps } : {}), ...(models ? { models } : {}) }, { radius, houses: 0, districts: 0, thingsOf: () => [], blocked: () => null, terrain: nowhere, height: () => 0, flights: () => [] })
  return { options: o, edits }
}
/** What has to wait until the city stands, one by one: a place that is taken now must not spoil the rest. */
export const placed = (l: TownLook): Restyle[] => (l.things ?? []).map(t => ({ things: [{ do: 'add', ...t }], ...(l.models ? { models: l.models } : {}) }))
