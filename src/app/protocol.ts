import type { Box, Pt } from '../core/geom.ts'
import type { GroundGrid } from '../core/ground.ts'
import type { StyleOptions } from '../core/options.ts'
import type { CityMeshes } from '../build/result.ts'

export interface CityInfo {
  name: string
  buildings: number
  districts: string[]
  extent: Box
  centre: Pt
  /** Radius around `centre` that holds the built-up area. */
  radius: number
}

/** Ground seen from above: the town in detail and the whole slab. */
export interface GroundMaps { town: ImageBitmap; all: ImageBitmap }

export type Request =
  | { type: 'load'; id: number; name: string; text: string }
  | { type: 'build'; id: number; options: StyleOptions; paint: boolean }

export type Response =
  | { type: 'loaded'; id: number; info: CityInfo; grid: Omit<GroundGrid, 'shore'> }
  | { type: 'built'; id: number; meshes: CityMeshes; heights: Float32Array; maps: GroundMaps | null; ms: number }
  | { type: 'failed'; id: number; message: string }
