import { mix, normalise, shade, type Rgb, type V3 } from '../../core/mesh.ts'
import { Rng } from '../../core/random.ts'
import type { TreeKind } from '../result.ts'
import { TreeBuffer, type Crown } from './foliage.ts'

/** Plants that stand without leaves in the snow. */
export const SHEDS: ReadonlySet<TreeKind> = new Set(['broadleaf', 'birch', 'cherry', 'oak', 'rowan', 'poplar', 'willow', 'apple', 'pear', 'plum', 'bush', 'berry', 'bloom', 'vine', 'flowers'])
/** Their berries stay for the birds. */
const KEEPS: ReadonlySet<TreeKind> = new Set(['rowan', 'berry'])
/** How steeply the boughs rise, from level to upright. */
const STEEP: Partial<Record<TreeKind, number>> = { poplar: 0.95, birch: 0.6, pear: 0.6, rowan: 0.55, oak: 0.2, apple: 0.15, willow: 0.35 }
const TWIG: Partial<Record<TreeKind, Rgb>> = { willow: [176, 148, 84], birch: [92, 70, 62], bush: [104, 82, 66], berry: [112, 76, 62], bloom: [100, 82, 68], cherry: [96, 66, 60] }

const between = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const long = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** The same plant in winter: its own stem, and boughs that fill the outline of the crowns it has in summer. */
export function winterModel(kind: TreeKind, summer: TreeBuffer): TreeBuffer {
  const b = new TreeBuffer(), { limbs, crowns } = summer, low = kind === 'bush' || kind === 'berry' || kind === 'bloom'
  const grow = (p: V3, q: V3, r: number, c: Rgb, end = 0.55) => { if (long(p, q) > 0.01) b.taper(p, q, r, r * end, c) }
  if (kind === 'flowers') {
    for (let i = 0; i < 16; i++) { const r = new Rng(411, i), a = i * 2.4, d = 0.47 * Math.sqrt((i + 0.5) / 16), x = Math.cos(a) * d, y = Math.sin(a) * d; grow([x, y, -0.02], [x + r.range(-0.03, 0.03), y + r.range(-0.03, 0.03), r.range(0.06, 0.15)], 0.005, [140, 118, 84]) }
    return b
  }
  for (const l of limbs) b.taper(l.a, l.b, l.ra, l.rb, l.c)
  if (kind === 'vine') {
    // The canes are cut short for the winter; a few hang on the wire.
    const cane: Rgb = [104, 78, 60]
    grow([-0.5, 0, 0.36], [0.5, 0, 0.36], 0.006, [90, 82, 76])
    for (let i = 0; i < 6; i++) { const r = new Rng(412, i), x = i < 3 ? -0.27 : 0.23, to = x + r.range(-0.22, 0.22); grow([x, 0, 0.19], [to, r.range(-0.03, 0.03), r.range(0.33, 0.44)], 0.009, cane) }
    return b
  }
  const thick = Math.max(0.03, ...limbs.map(l => l.ra)), stem = limbs.reduce<(typeof limbs)[number] | null>((m, l) => (!m || (l.b[2] > m.b[2] && l.ra > thick * 0.5) ? l : m), null), bark = stem?.c ?? [104, 82, 66], twig = TWIG[kind] ?? shade(mix(bark, [84, 72, 66], 0.5), 0.94)
  const steep = STEEP[kind] ?? 0.35, main = crowns.reduce((m, c) => (c.size[0] * c.size[1] * c.size[2] > m.size[0] * m.size[1] * m.size[2] ? c : m), crowns[0]!), top: V3 = stem ? stem.b : [0, 0, -0.04]
  const fill = (o: Crown, n: number, from: V3, k: number) => {
    const { at, size: [sx, sy, sz] } = o, peak: V3 = [at[0], at[1], at[2] + sz * (low ? 0.5 : 0.84)], width = (stem ? stem.rb : 0.022) * k
    // A leader up through the crown, with boughs along it.
    if (!low) { const on = between(from, peak, 0.55); grow(from, on, width, bark, 0.5); grow(on, peak, width * 0.5, mix(bark, twig, 0.5), 0.15) }
    for (let i = 0; i < n; i++) {
      const r = new Rng(413, o.seed, i), a = i * 2.39996 + r.range(-0.3, 0.3), t = (i + 0.4) / n, z = -0.35 + 1.15 * t + r.range(-0.1, 0.1), w = Math.sqrt(Math.max(0.08, 1 - z * z)) * r.range(0.84, 1), end: V3 = [at[0] + Math.cos(a) * sx * w, at[1] + Math.sin(a) * sy * w, at[2] + sz * z]
      const reach = Math.hypot(end[0] - at[0], end[1] - at[1]), foot: V3 = low ? [at[0] * 0.3 + Math.cos(a) * 0.03, at[1] * 0.3 + Math.sin(a) * 0.03, -0.03] : between(from, peak, Math.max(0.02, Math.min(0.8, (end[2] - reach * (0.45 + steep * 1.3) - from[2]) / Math.max(0.05, peak[2] - from[2]))))
      // Boughs bend up on their way out.
      const half = between(foot, end, 0.52), knee: V3 = [half[0], half[1], half[2] - (low ? -0.03 : 0.05 * (1 - steep)) * (reach / 0.4)]
      const thin = Math.min(0.02, width * (low ? 0.6 : 0.5)) * (1 - 0.35 * t)
      grow(foot, knee, thin, mix(bark, twig, 0.6)); grow(knee, end, thin * 0.55, twig, 0.25)
      for (const s of [-1, 1]) {
        const d = normalise([end[0] - knee[0], end[1] - knee[1], end[2] - knee[2]]), side: V3 = [-Math.sin(a) * s, Math.cos(a) * s, 0.35 + steep], l = Math.min(sx, sz) * r.range(0.3, 0.5), start = between(knee, end, r.range(0.05, 0.55)), way = normalise([d[0] + side[0] * 0.8, d[1] + side[1] * 0.8, d[2] + side[2] * 0.6])
        grow(start, [start[0] + way[0] * l, start[1] + way[1] * l, start[2] + way[2] * l], thin * 0.38, twig, 0.25)
      }
      if (kind === 'willow') for (let j = 0; j < 3; j++) { const p = between(knee, end, 0.35 + j * 0.32), q: V3 = [p[0] * 1.12 + r.range(-0.04, 0.04), p[1] * 1.12 + r.range(-0.04, 0.04), Math.max(0.1, p[2] - r.range(0.3, 0.55))]; grow(p, q, thin * 0.34, twig) }
    }
  }
  for (const o of crowns) {
    if (o === main) { fill(o, low ? 7 : 9, top, 0.9); continue }
    const hang: V3 = [o.at[0], o.at[1], o.at[2] - o.size[2] * 0.45]
    // Limbs that the summer model has already lead to their crowns.
    const near = limbs.find(l => l !== stem && long(l.b, o.at) < Math.max(...o.size) * 1.1)
    if (!low && !near) grow(between(stem?.a ?? top, top, 0.86), hang, (stem?.rb ?? 0.02) * 0.6, bark)
    fill(o, low ? 3 : 4, low ? top : near ? near.b : hang, 0.55)
  }
  if (KEEPS.has(kind)) for (const f of summer.fruits) b.berry(f.at, f.r, f.c)
  return b
}
