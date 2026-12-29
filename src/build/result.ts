import type { Beacon, MeshPart, Pier, Wheel } from '../core/mesh.ts'

export type TreeKind = 'broadleaf' | 'conifer' | 'bush' | 'palm' | 'cypress' | 'bare' | 'giant' | 'birch' | 'cherry' | 'bamboo' | 'reed'
  | 'oak' | 'rowan' | 'poplar' | 'willow' | 'pine' | 'apple' | 'pear' | 'plum' | 'citrus' | 'olive' | 'berry' | 'bloom' | 'vine' | 'flowers'
/** Plants without a trunk to bump into. */
export const LOW: ReadonlySet<TreeKind> = new Set(['bush', 'berry', 'bloom', 'reed', 'vine', 'flowers'])

export interface TreeBatch {
  kind: TreeKind
  /** Per tree: x, y, z (ground), scale, rotation, tint 0..1. */
  data: Float32Array
}

/** Houses are kept apart from the rest, so that an edit replaces only their cells. */
export interface CityMeshes { houses: MeshPart[]; parts: MeshPart[]; trees: TreeBatch[]; /** Wheels of the water mills. */ wheels: Wheel[]; /** Whatever stands in the water and may part a stream. */ piers: Pier[]; /** Fires of the lighthouses. */ beacons: Beacon[] }
