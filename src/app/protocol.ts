import type { PartGroup } from '../build/environment/index.ts'
import type { Barriers } from '../core/foundry.ts'
import type { Floor } from '../build/environment/floors.ts'
import type { HouseFact } from '../build/buildings/house.ts'
import type { CityMeshes } from '../build/result.ts'
import type { Bridge, BuildingRole, NamedStreet } from '../core/city.ts'
import type { Edits } from '../core/edits.ts'
import type { Box, Pt, Ring } from '../core/geom.ts'
import type { HallShape } from '../core/halls.ts'
import type { GroundGrid } from '../core/ground.ts'
import type { MeshPart } from '../core/mesh.ts'
import type { StyleOptions } from '../core/options.ts'
import type { Reach } from '../core/cuts.ts'
import type { Quarry } from '../core/quarry.ts'
import type { Pool } from '../core/land.ts'
import type { Terrain } from '../core/relay.ts'
import type { Flight } from '../core/stairs.ts'
import type { StreetMask } from '../core/streets.ts'
import type { PlacedThing } from '../core/things.ts'
import type { Goal } from '../build/things/guide.ts'
import type { Ground } from '../core/paving.ts'
import type { Ward } from '../core/wards.ts'

/** Outline of a building for picking; `door` is the middle of its street wall and `front` points away from it. The index is the building id. */
export interface Plot { ring: Ring; centre: Pt; door: Pt; front: Pt; district: number; role: BuildingRole; /** Pulled down. */ gone?: boolean }

export interface CityInfo {
  name: string
  buildings: number
  /** `at` is a place well inside, for the name. */
  districts: { name: string; ward: Ward; at: Pt; area: number }[]
  /** Named streets, the main ones first; empty where the map knows no names. */
  streets: readonly NamedStreet[]
  /** Names given by the user to gates, squares and parts of the land. */
  labels: readonly { name: string; at: Pt; of: 'gate' | 'square' | 'land' }[]
  extent: Box
  centre: Pt
  /** Radius around `centre` that holds the built-up area. */
  radius: number
  roadWidth: number
  /** How many squares there are, and the surfaces that a drawn map brings for them. */
  squares: number
  grounds?: readonly (Ground | null)[]
  /** The same for the ways of `land.streets`. */
  surfaces?: readonly (Ground | null)[]
  /** Whether a main road runs mostly outside the town, by its number. */
  country: readonly boolean[]
  /** Steep land in the town is bare rock, not a bank faced with stones. */
  cliffs?: true
  citadel: boolean
  /** It has drawbridges, and chains across a harbour. */
  watch: { bridges: boolean; chains: boolean }
  /** The land has its hills from a plan of the own generator. */
  planned: boolean
  /** Height of the highest mountain that the plan shows, metres; 0 when it has only hills. */
  peak: number
  /** The map names its side streets, so steep ones can have steps. */
  lanes: boolean
  /** Open water with tides, and any water at all. */
  sea: boolean
  wet: boolean
  /** Current at every point of the ground grid, two numbers each; null without rivers. */
  flow: Float32Array | null
  plots: Plot[]
  /** Lanterns on the outer side of the city gates; `z` is metres above the ground. */
  lanterns: { x: number; y: number; z: number }[]
  /** Places besides buildings that can be clicked: piers, squares, gates and parks. */
  spots: { key: string; ring: Ring }[]
  /** Big buildings of the plan with the looks that it gave them. */
  halls: { ring: Ring; form: HallShape['form']; name?: string }[]
  /** Bridges with their numbers in this order; those over a ditch are `draw`. */
  bridges: { pts: readonly Pt[]; width: number; kind: Bridge['kind']; name?: string }[]
  /** Houses, streets, walls and water of the map itself, without the changes of the user. */
  land: Terrain & { fences: readonly (readonly Pt[])[]; /** Main roads come first in `streets`. */ main: number }
}

/** Ground seen from above: the town in detail and the whole slab. */
export interface GroundMaps { town: ImageBitmap; all: ImageBitmap }

/** Drawn on the ground by the scene. `tiles` come until the scene has them, the masks once per city. */
export interface RoadData { tiles: Uint8Array | null; town: StreetMask; all: StreetMask }

export type Request =
  /** Comes first: lines to two threads that work on the ground beside the build. */
  | { type: 'helpers'; ports: MessagePort[] }
  | { type: 'load'; id: number; name: string; text: string }
  /** `fresh` asks for everything, even when only edits differ from the last build; `tiled` says that the scene has the paving tiles. */
  | { type: 'build'; id: number; options: StyleOptions; edits: Edits; paint: boolean; fresh: boolean; tiled: boolean }
  /** The models of the last build but the houses, sorted for a file. */
  | { type: 'groups'; id: number }
  /** Walls and doors around a part of the map as the last build has them. */
  | { type: 'barriers'; id: number; frame: Ring }

export type Response =
  | { type: 'loaded'; id: number; info: CityInfo; grid: Omit<GroundGrid, 'shore'> }
  | { type: 'built'; id: number; meshes: CityMeshes; heights: Float32Array; pools: Pool[]; /** Ditches with their water. */ reaches: readonly Reach[]; quarries: readonly Quarry[]; maps: GroundMaps | null; roads: RoadData | null; facts: Map<number, HouseFact>; /** Every house where it stands now, and stairs in the streets. */ plots: Plot[]; /** The user may move walls, and gates with them. */ gates: Pick<CityInfo, 'labels' | 'spots' | 'lanterns'>; flights: Flight[]; /** Platforms of castles. */ floors: Floor[]; ms: number }
  /** New houses for some map cells; everything else stays. */
  | { type: 'patched'; id: number; cells: string[]; houses: MeshPart[]; facts: Map<number, HouseFact>; ms: number }
  /** Ends every build; null when nothing about the things changed. */
  | { type: 'things'; id: number; things: { list: PlacedThing[]; goals: Goal[] } | null; ms: number }
  | { type: 'groups'; id: number; groups: { group: PartGroup; parts: MeshPart[] }[] }
  | { type: 'barriers'; id: number; barriers: Barriers | null }
  /** Ends a build or a load that went wrong. */
  | { type: 'failed'; id: number; message: string }
