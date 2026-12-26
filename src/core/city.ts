import type { Box, Pt, Ring } from './geom.ts'

export interface Line { pts: readonly Pt[]; width: number }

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
  districts: { name: string; ring: Ring }[]
  water: Ring[]
}

export type BuildingRole = 'house' | 'castle' | 'cathedral' | 'church'

export interface BuildingEdge {
  /** Smallest free distance outwards to another building, capped at 12 m. Near 0 means a shared wall. */
  clearance: number
  /** Fraction (0..1) of the edge that has more than 1 m of free space in front of it. */
  open: number
}

export interface Building {
  id: number
  ring: Ring
  /** edges[i] describes ring[i] -> ring[i + 1]. */
  edges: BuildingEdge[]
  area: number
  centre: Pt
  role: BuildingRole
  /** Index into City.districts, or -1 for the outskirts. */
  district: number
  /** 1 at the main square, 0 at the edge of the built-up area. */
  centrality: number
}

export interface Gate {
  pos: Pt
  /** Unit vector along the road, pointing out of the walled area. */
  dir: Pt
  /** Ends of the wall on both sides of the passage. The passage between them is free. */
  jambs: readonly [Pt, Pt]
  roadWidth: number
}

export interface WallCircuit {
  role: 'city' | 'citadel'
  width: number
  /** Straight wall pieces that must be built. Shoreline, gates and river gaps are already cut out. */
  spans: (readonly [Pt, Pt])[]
  towers: Pt[]
  gates: Gate[]
}

export interface Bridge {
  /** Centre line of the deck from bank to bank, on dry land at both ends. */
  path: readonly Pt[]
  width: number
  kind: 'road' | 'foot'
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
}
