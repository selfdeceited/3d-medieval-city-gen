import type { WallKind } from '../../core/edits.ts'
import type { Rgb } from '../../core/mesh.ts'
import type { RoofType } from '../../core/options.ts'
import type { Kind } from '../../core/trades.ts'

/** How a trade bends the ordinary house: whatever is missing follows the city style. */
export interface Profile {
  floors?: readonly [number, number]
  walls?: WallKind
  roof?: RoofType
  /** Fraction of the usual windows that stay. Above 1 every bay gets one. */
  windows?: number
  /** Multiplies window height. */
  tall?: number
  /** Wall colour is pulled halfway to this one. */
  tint?: Rgb
  /** Keeps the widest wall free beside the door for a shop front, a gate or an arcade. */
  front?: boolean
  /** Upper storeys keep the middle of the shop front free for loading doors. */
  shaft?: boolean
  /** No dormers, chimneys or roof hut: the trade brings its own. */
  bareRoof?: boolean
}

const LIME: Rgb = [244, 240, 228], SOOT: Rgb = [132, 120, 108]
export const PROFILES: Partial<Record<Kind, Profile>> = {
  smithy: { floors: [1, 2], walls: 'stone', tint: SOOT, front: true, windows: 0.6, bareRoof: true },
  carpenter: { floors: [1, 2], walls: 'planks', front: true, windows: 0.8 },
  pottery: { floors: [1, 2], front: true, windows: 0.8, roof: 'gable', bareRoof: true },
  weaver: { floors: [2, 3], front: true, windows: 2 },
  tannery: { floors: [1, 2], walls: 'planks', front: true, windows: 0.5, bareRoof: true },
  brewery: { floors: [2, 3], walls: 'stone', front: true, windows: 0.7, bareRoof: true },
  mill: { floors: [1, 1], walls: 'stone', tint: LIME, front: false, windows: 0.6, roof: 'hip', bareRoof: true },
  bakery: { floors: [2, 4], front: true, bareRoof: true },
  butcher: { floors: [2, 4], front: true }, grocer: { floors: [2, 4], front: true }, tailor: { floors: [2, 5], front: true }, apothecary: { floors: [2, 5], front: true },
  townhall: { floors: [3, 4], walls: 'stone', front: true, windows: 2, tall: 1.4, bareRoof: true },
  hospital: { floors: [2, 3], walls: 'plaster', tint: LIME, front: true, windows: 2, tall: 1.2, roof: 'hip', bareRoof: true },
  school: { floors: [2, 2], walls: 'stone', front: true, windows: 2, tall: 1.45, roof: 'gable', bareRoof: true },
  watch: { floors: [2, 3], walls: 'stone', front: true, windows: 0.45, roof: 'flat', bareRoof: true },
  stable: { floors: [1, 1], walls: 'planks', front: true, windows: 0.3, roof: 'gable', bareRoof: true },
  warehouse: { floors: [3, 4], front: true, windows: 0.3, roof: 'gable', bareRoof: true, shaft: true },
  bathhouse: { floors: [1, 2], walls: 'stone', tint: LIME, front: true, windows: 0.7, roof: 'flat', bareRoof: true },
  tavern: { floors: [2, 4], walls: 'timber', front: true, windows: 2 },
}
