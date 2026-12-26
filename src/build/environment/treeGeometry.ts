import { MeshBuffer, circle, type MeshArrays } from '../../core/mesh.ts'
import type { TreeKind } from '../result.ts'

/** One tree about 1 unit wide and standing on z = 0; instances scale it in metres. */
export function treeGeometry(_kind: TreeKind): MeshArrays {
  const b = new MeshBuffer()
  b.prism(circle([0, 0], 0.4, 6), 0, 1.2, [90, 120, 60])
  return b.finish()
}
