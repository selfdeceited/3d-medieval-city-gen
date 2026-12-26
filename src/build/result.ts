import type { MeshPart } from '../core/mesh.ts'

export type TreeKind = 'broadleaf' | 'conifer' | 'bush'

export interface TreeBatch {
  kind: TreeKind
  /** Per tree: x, y, z (ground), scale, rotation, tint 0..1. */
  data: Float32Array
}

export interface CityMeshes { parts: MeshPart[]; trees: TreeBatch[] }
