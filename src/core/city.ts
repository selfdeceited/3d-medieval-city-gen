import { tr } from './lang.ts'
import type { Arms } from './arms.ts'
import type { Moat } from './cuts.ts'
import { quarryRing, type Quarry } from './quarry.ts'
import type { Box, Pt, Ring } from './geom.ts'
import type { Ground } from './paving.ts'
import type { HallShape } from './halls.ts'
import type { Turret } from './crowns.ts'
import type { Make } from './makes.ts'
import type { Thing } from './things.ts'
import type { LandPatch, TowerLook } from './site.ts'
import type { FenceKind, Merlon, Rampart } from './options.ts'
import type { Ward } from './wards.ts'

export const GREENS = [['park', tr('Park')], ['meadow', tr('Meadow')], ['cemetery', tr('Graveyard')], ['wood', tr('Woodland')], ['orchard', tr('Orchard')], ['tourney', tr('Tourney ground')], ['camp', tr('Army camp')], ['barrows', tr('Burial mounds')]] as const
export type GreenKind = (typeof GREENS)[number][0]
/** Laid out from a gate, so a road has to come to them. */
export const GATED: ReadonlySet<GreenKind> = new Set(['tourney', 'camp'])

export interface Line { pts: readonly Pt[]; width: number; /** A side lane too narrow for carts. */ foot?: boolean; /** Water dug through the town, with steep banks. */ canal?: boolean; /** A quiet arm of a river, without a current. */ still?: true; /** A jetty that stands in the water with both ends. */ over?: true }

export interface NamedStreet { name: string; pts: readonly Pt[]; /** A way for carts to a gate, the market or the harbour, or along a former wall. */ main: boolean; /** The user chose the name. */ own?: true }

/** Geometry read from an MFCG export. Rings are normalised to counter-clockwise. */
export interface RawCity {
  name: string
  version: string
  roadWidth: number
  towerRadius: number
  wallThickness: number
  riverWidth: number
  roads: Line[]
  walls: { ring: Ring; width: number }[]
  rivers: Line[]
  planks: Line[]
  buildings: Ring[]
  prisms: Ring[]
  squares: Ring[]
  greens: Ring[]
  fields: Ring[]
  trees: Pt[]
  /** An MFCG export does not tell who lives where. */
  districts: { name: string; ring: Ring; ward?: Ward }[]
  water: Ring[]
  /** Only in our own maps; an MFCG export leaves all of this to be worked out. */
  given?: Given
}

/** Heights at the corners of a grid, metres above the water. */
export interface Land { x0: number; y0: number; cell: number; nx: number; ny: number; heights: Float32Array }
export interface Given {
  /** Number of the plan the map was drawn from, and the arms of the town. */
  seed?: number
  arms?: Arms
  /** By building: what it is, the number of its street wall or -1, its district or -1. */
  roles: BuildingRole[]
  fronts: number[]
  homes: number[]
  /** By building, on maps drawn in other programs: what kind of a house it is. */
  makes?: Make[]
  /** Turrets on their roofs, and the tops of lone towers. */
  turrets?: Turret[]
  /** The part of the land that somebody drew to the last tree and barrel: nothing comes there by chance. Its cliffs stay sharp. */
  drawn?: Ring
  /** Things that the author put on the map, in lists of neighbours. Each is a place that the user can change. */
  things?: Thing[][]
  /** Drawn bushes and dead trees; `trees` holds the living ones. */
  bushes?: Pt[]
  snags?: Pt[]
  /** Side streets. `roads` holds the main ones. */
  lanes: Line[]
  /** What the streets are called; each as one line inside the town. */
  streets?: NamedStreet[]
  /** Names of the `squares` of the map, empty where one has none. */
  titles?: string[]
  /** Surfaces of the `squares` that the author of a drawn map chose, null where the map says nothing. */
  grounds?: (Ground | null)[]
  /** The same for `roads` and after them `lanes`. */
  surfaces?: (Ground | null)[]
  /** Two corners of the land with the heights and the grounds that the user drew: the scene shows them even far from the town. */
  sights?: readonly [Pt, Pt]
  /** Hills and other parts of the land that the user named. */
  labels?: { at: Pt; name: string }[]
  /** Land of the houses with everything on it, and yards of churches. */
  yards: Ring[]
  closes: Ring[]
  fences: Fence[]
  /** Lines of small flags over the streets, as somebody drew them; they are drawn out to the walls of the houses. */
  garlands?: (readonly [Pt, Pt])[]
  circuits: WallCircuit[]
  bridges: Bridge[]
  piers: Line[]
  /** Edges of canals that have banks of stone, with the water to the right. */
  quays?: Pt[][]
  citadel: Ring | null
  /** Buildings of the plan, on free ground of their own; `turn` in degrees from east to north. */
  halls?: { at: Pt; turn: number; model?: string; name?: string }[]
  /** Their outlines, front between the second and the third corner. The ground below is level. */
  stands?: Ring[]
  /** Those without a model of their own, which the scene draws itself. */
  built?: HallShape[]
  /** What each of the `greens` of the map is. */
  greens?: { kind: GreenKind; name: string; /** Where one comes in from the road. */ gate?: Pt }[]
  /** Still water at a height of its own, not the sea's. */
  ponds?: Ring[]
  /** So many of the first ponds are old arms of a river, with reeds around them. */
  oxbows?: number
  /** Ravines, as wide as they are at the top. */
  ravines?: Line[]
  /** Wet land with reeds. */
  marshes?: Ring[]
  /** Roads that cross it on a bank of stone. */
  dykes?: Line[]
  /** Ditches with water, or dry ones on a slope. */
  moats?: Moat[]
  /** Breakwaters: banks of stone in the water. */
  moles?: Line[]
  /** Embankments: walls of stone along a shore, with the water to the right and this much paving behind. */
  banks?: Line[]
  /** Shipyards: the edge of the water and the way into it. */
  docks?: { at: Pt; out: Pt }[]
  /** Water mills: the edge of the water and the way into it. */
  mills?: { at: Pt; out: Pt }[]
  /** Quarries: the middle of the ground and the way to the road. */
  quarries?: Quarry[]
  /** So many buildings at the end of the list are shacks of the poor. */
  huts?: number
  /** Ways of bare earth that nobody laid. */
  trails?: Line[]
  /** Forts with guns; `out` leads to the door. */
  forts?: { at: Pt; out: Pt; radius: number }[]
  /** Chains across a harbour mouth, and which ends have a tower. */
  chains?: { line: Pt[]; towers: boolean[] }[]
  centre: Pt
  land: Land
}

/** A shipyard: metres inland from the water and along it. */
export const DOCK = { deep: 40, wide: 46 } as const
/** A water mill with a small yard. */
export const MILL = { deep: 15, wide: 16 } as const
const lotAt = ({ at, out: d }: { at: Pt; out: Pt }, { deep, wide }: { deep: number; wide: number }): Ring => ([[-deep, -wide / 2], [0, -wide / 2], [0, wide / 2], [-deep, wide / 2]] as const).map(([x, y]): Pt => [at[0] + d[0] * x - d[1] * y, at[1] + d[1] * x + d[0] * y])
/** The ground of a shipyard. */
export const dockRing = (o: { at: Pt; out: Pt }): Ring => lotAt(o, DOCK)
export const millRing = (o: { at: Pt; out: Pt }): Ring => lotAt(o, MILL)
/** Ground outside the blocks where something of the plan stands. */
export const groundsOf = (g: Given | undefined): Ring[] => [...(g?.docks ?? []).map(dockRing), ...(g?.mills ?? []).map(millRing), ...(g?.quarries ?? []).map(quarryRing), ...(g?.built ?? []).map(h => h.ring)]

export type BuildingRole = 'house' | 'castle' | 'cathedral' | 'church'

export interface BuildingEdge {
  /** Smallest free distance outwards to another building, capped at 12 m. Near 0 means a shared wall. */
  clearance: number
  /** Fraction (0..1) of the edge that has more than 1 m of free space in front of it. */
  open: number
  /** The wall with the front door, where the map tells it. */
  street?: true
}

export interface Building {
  id: number
  /** Pulled down by the user. The number stays, so that no other house changes. */
  gone?: true
  /** How it stands on the map, when the user moved it or something beside it. What a house is and how the land lies follow from this. */
  was?: Building
  ring: Ring
  /** edges[i] describes ring[i] -> ring[i + 1]. */
  edges: BuildingEdge[]
  area: number
  centre: Pt
  role: BuildingRole
  /** A shack outside the wall. */
  poor?: true
  /** Index into City.districts, or -1 for the outskirts. */
  district: number
  /** 1 at the main square, 0 at the edge of the built-up area. */
  centrality: number
}

/** A fence between yards or a low wall. Without a kind of its own it is of planks or of stone; height is against the usual one, `round` cuts its corners. */
export interface Fence { pts: Pt[]; stone: boolean; kind?: FenceKind; height?: number; round?: number; /** The user chose its kind. */ own?: true }

export interface Gate {
  /** Its number, when the user has moved the walls: whatever stands at the gate is known by it. */
  no?: number
  pos: Pt
  /** Unit vector along the road, pointing out of the walled area. */
  dir: Pt
  /** Ends of the wall on both sides of the passage. The passage between them is free. */
  jambs: readonly [Pt, Pt]
  /** What the user calls it. */
  name?: string
  roadWidth: number
  /** Sides without a tower: 1 is to the left of `dir`. */
  bare?: (1 | -1)[]
}

/** A wall that meets a river between two towers. */
export interface WaterGate {
  /** Centres of the towers, or of the ends of the wall, on both banks. */
  a: Pt; b: Pt
  /** Of the river. */
  width: number
  /** The wall goes on over the water; otherwise a chain hangs there. */
  arches: boolean
}

export interface WallCircuit {
  role: 'city' | 'citadel'
  /** The former wall between the old town and the new one. */
  inner?: true
  width: number
  /** Straight wall pieces that must be built. Shoreline, gates and river gaps are already cut out. */
  spans: (readonly [Pt, Pt])[]
  towers: Pt[]
  /** Radius of the towers where the usual one does not fit. */
  slim?: number
  gates: Gate[]
  /** Lone towers of a drawn map: under a roof of their own, or square, and how they are turned. */
  crown?: 'cone' | 'peak' | 'square'
  turn?: number
  /** A palisade, whatever the walls of the town are made of. */
  wood?: true
  /** Only own maps know them. */
  waters?: WaterGate[]
  /** Corners of the wall that are filled with earth up to the walk, with the wall around them. */
  bastions?: Ring[]
  /** A solid part of a castle inside the spans: filled with stone up to the walk. */
  solid?: Ring
  /** Towers that differ from the others. */
  looks?: TowerLook[]
  /** What the user gave this wall of its own: height and thickness against the usual ones, stuff and top. */
  tall?: number
  thick?: number
  material?: Rampart
  top?: Merlon | 'none'
  /** Every point of its line counts: the user has drawn or bent it. */
  bent?: true
}

export interface Bridge {
  /** Centre line of the deck from bank to bank, on dry land at both ends. */
  path: readonly Pt[]
  width: number
  /** `draw`: over a ditch, with a leaf that is pulled up; the path begins outside. */
  kind: 'road' | 'foot' | 'draw'
  /** Written on boards at both ends. */
  name?: string
}

export interface City extends RawCity {
  /** Part of the world that is rendered. Holds every building. */
  extent: Box
  /** The town itself without distant farmsteads; gets the sharpest ground map. */
  town: Box
  /** Main square centre, or the middle of the built-up area. */
  centre: Pt
  houses: Building[]
  circuits: WallCircuit[]
  citadel: Ring | null
  bridges: Bridge[]
  piers: Line[]
  /** Streets laid by the user on a map that does not name its side streets. */
  own?: Line[]
  /** Fences that the user has put up or moved. */
  fences?: Fence[]
  /** Points on stairs that the user made a slope again. */
  plain?: Pt[]
  /** Land put right by the user. */
  patches?: LandPatch[]
}
