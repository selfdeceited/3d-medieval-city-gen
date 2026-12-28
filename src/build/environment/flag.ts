import { clothOf, type Arms } from '../../core/arms.ts'
import type { Pt } from '../../core/geom.ts'
import type { MeshBuffer, Rgb, V3 } from '../../core/mesh.ts'

/** Texture coordinates above this mark cloth on a pole: u - FLAG = metres from the pole, the sign of v = side. See app/air.ts. */
export const FLAG = 5000
const PIECES = 7

/** Flag cut into upright strips, so that the wind can turn and ripple it. `shape` lists [part of the length, lower edge, upper edge] below `top`. */
export function waving(b: MeshBuffer, at: Pt, turn: number, length: number, shape: readonly (readonly [number, number, number])[], top: number, c: Rgb | Arms): void {
  const dx = Math.cos(turn), dy = Math.sin(turn)
  const edge = (t: number): [number, number] => {
    const i = Math.max(1, shape.findIndex(s => s[0] >= t)), p = shape[i - 1]!, q = shape[i]!, k = (t - p[0]) / (q[0] - p[0])
    return [p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k]
  }
  // Arms need rows as well as strips.
  const rows = 'field' in c ? 4 : 1
  for (let row = 0; row < rows; row++) for (const side of [1, -1]) {
    const n: V3 = [dy * side, -dx * side, 0]
    for (let i = 0; i < PIECES; i++) {
      const colour = 'field' in c ? clothOf(c, (i + 0.5) / PIECES, (row + 0.5) / rows) : c, [[p, q], [r, s]] = [i + 1, i].map(at => ends(at, colour)) as [[number, number], [number, number]]
      if (side > 0) { b.triangle(r, p, q); b.triangle(r, q, s) } else { b.triangle(r, q, p); b.triangle(r, s, q) }
    }
    function ends(i: number, colour: Rgb): [number, number] {
      const l = (length * i) / PIECES, [low, high] = edge(i / PIECES), sway = 0.12 * Math.sin((i / PIECES) * 6) * (i / PIECES)
      return [low + ((high - low) * row) / rows, low + ((high - low) * (row + 1)) / rows].map(h => b.vertex([at[0] + dx * (l + 0.05) - dy * sway, at[1] + dy * (l + 0.05) + dx * sway, top + h], n, FLAG + l, side * (1 + h * -0.1), colour)) as [number, number]
    }
  }
}
