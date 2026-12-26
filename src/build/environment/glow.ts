import type { Pt } from '../../core/geom.ts'
import { circle, shade, type MeshBuffer, type Rgb, type V3 } from '../../core/mesh.ts'
import { frustum } from './frame.ts'

/** Draws into the shining material and tells it how the piece bobs: 0 = it stands still. */
export function shining(b: MeshBuffer, phase: number, swing: number, draw: () => void): void { const from = b.vertexCount; draw(); b.mark(from, phase, swing) }

/** Pointed crystal; `low` is the share of its height below the widest part. */
export function crystal(b: MeshBuffer, at: Pt, z: number, r: number, h: number, c: Rgb, phase = 0, swing = 0, low = 0.35, lean: Pt = [0, 0]): void {
  shining(b, phase, swing, () => {
    const n = 6, belt = circle(at, r, n, phase), waist = z + h * low, top = waist + h * (1 - low) * 0.62
    const up = (p: Pt, k: number): V3 => [at[0] + (p[0] - at[0]) * k + lean[0] * h, at[1] + (p[1] - at[1]) * k + lean[1] * h, top], tip: V3 = [at[0] + lean[0] * h * 1.5, at[1] + lean[1] * h * 1.5, z + h]
    belt.forEach((p, i) => {
      const q = belt[(i + 1) % n]!, k = shade(c, 0.72 + ((i * 5) % n) * 0.075)
      if (low > 0.01) b.polygon([[at[0], at[1], z], [...q, waist], [...p, waist]], shade(k, 0.8))
      b.polygon([[...p, waist], [...q, waist], up(q, 0.72), up(p, 0.72)], k)
      b.polygon([up(p, 0.72), up(q, 0.72), tip], shade(k, 1.15))
    })
  })
}

export function orb(b: MeshBuffer, at: Pt, z: number, r: number, c: Rgb, phase = 0, swing = 0): void {
  shining(b, phase, swing, () => { frustum(b, at, 0, z - r, r * 0.8, z - r * 0.55, 6, shade(c, 0.85)); frustum(b, at, r * 0.8, z - r * 0.55, r * 0.8, z + r * 0.55, 6, c); frustum(b, at, r * 0.8, z + r * 0.55, 0, z + r, 6, c) })
}

/** Strokes of angular letters inside a unit square. */
export const RUNES: readonly (readonly [number, number, number, number])[][] = [
  [[0.3, 0, 0.3, 1], [0.3, 1, 0.75, 0.7], [0.75, 0.7, 0.3, 0.45]], [[0.25, 0, 0.25, 1], [0.75, 0, 0.75, 1], [0.25, 0.65, 0.75, 0.35]], [[0.5, 0, 0.5, 1], [0.15, 0.7, 0.5, 1], [0.85, 0.7, 0.5, 1]],
  [[0.2, 0, 0.8, 1], [0.8, 0, 0.2, 1]], [[0.3, 0, 0.3, 1], [0.3, 0.8, 0.8, 0.55], [0.3, 0.5, 0.8, 0.25]], [[0.2, 0.5, 0.5, 1], [0.5, 1, 0.8, 0.5], [0.8, 0.5, 0.5, 0], [0.5, 0, 0.2, 0.5]],
]
