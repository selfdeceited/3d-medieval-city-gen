import type { MeshPart, Wheel } from '../core/mesh.ts'

export type TreeKind = 'broadleaf' | 'conifer' | 'bush' | 'palm' | 'cypress' | 'bare' | 'giant' | 'birch' | 'cherry' | 'bamboo' | 'reed'

export interface TreeBatch {
  kind: TreeKind
  /** Per tree: x, y, z (ground), scale, rotation, tint 0..1. */
  data: Float32Array
}

/** Houses are kept apart from the rest, so that an edit replaces only their cells. */
export interface CityMeshes { houses: MeshPart[]; parts: MeshPart[]; trees: TreeBatch[]; /** Wheels of the water mills. */ wheels: Wheel[] }
