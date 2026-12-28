import type { Building } from '../../core/city.ts'
import { bounds, lerp, pointInRing, type Pt } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'
import { shade, type V3 } from '../../core/mesh.ts'
import { Rng } from '../../core/random.ts'
import { TIMBER_DARK } from '../environment/palette.ts'
import { facade, plan, type Brush } from './brush.ts'
import { hex, vary, type HouseFact, type HouseStyle } from './house.ts'

/** Thickness of a broken wall, width of its steps and the rows of stone that fell out, metres. */
const THICK = 0.62, STEP = 1.05, ROW = 0.38

/** What is left of a house or, when `tall`, of a tower: broken walls, a way in, fallen stones and burnt beams. */
export function drawRuin(h: Building, ground: Ground, s: HouseStyle, brush: Brush, tall: boolean): HouseFact {
  const r = new Rng(s.seed, h.id, 210), m = brush.base('masonry'), stone = vary(shade(s.stone, 0.94), r, 0.6), most = tall ? r.range(7, 11) : r.range(2.6, 4.2), least = tall ? 2.2 : 0.3, n = h.ring.length
  // The walls are highest in one corner and lowest across from it.
  const high = r.int(0, n - 1), corner = h.ring.map((_, i) => { const far = Math.min((i - high + n) % n, (high - i + n) % n) / Math.max(1, n / 2); return Math.max(least, most * (1 - far * 0.75) * r.range(0.75, 1)) })
  const door = h.ring.reduce((best, _, i) => (facade(h.ring, i).len > facade(h.ring, best).len ? i : best), 0)
  h.ring.forEach((a, i) => {
    const f = facade(h.ring, i), k = Math.max(1, Math.round(f.len / STEP)), wide = f.len / k, way = i === door && f.len > 3.4 ? Math.floor(k / 2) : -1
    for (let j = 0; j < k; j++) {
      const t = (j + 0.5) / k, sag = tall ? 0.8 : 0.55, raw = lerpOf(corner[i]!, corner[(i + 1) % n]!, t) * (1 - sag * Math.sin(Math.PI * t) * r.next()), top = j === way ? 0.18 : Math.max(0.2, Math.round(raw / ROW) * ROW), at = plan(f, (j + 0.5) * wide, -THICK / 2), z = ground.height(...plan(f, (j + 0.5) * wide))
      m.box(at, f.d, wide, THICK, Math.min(z, ground.height(...a)) - 1, z + top, shade(stone, 0.92 + 0.14 * r.next()), { top: true })
    }
  })
  const b = bounds([h.ring]), spot = (): Pt | null => { for (let t = 0; t < 8; t++) { const p: Pt = [r.range(b.minX, b.maxX), r.range(b.minY, b.maxY)]; if (pointInRing(p, h.ring)) return p } return null }
  for (let i = 0; i < Math.min(14, 4 + h.area / 12); i++) {
    const p = spot(), a = r.range(0, Math.PI), size = r.range(0.35, 1.1)
    if (!p) continue
    const z = ground.height(...p)
    m.box(p, [Math.cos(a), Math.sin(a)], size, size * r.range(0.6, 1), z - 0.3, z + size * r.range(0.25, 0.6), shade(stone, r.range(0.8, 1.02)), { top: true })
  }
  const wood = brush.base('timber')
  for (let i = 0; i < (tall ? 1 : 2) + Math.min(3, Math.floor(h.area / 45)); i++) {
    const p = spot(), e = r.int(0, n - 1), f = facade(h.ring, e)
    if (!p) continue
    const q = plan(f, f.len * r.range(0.25, 0.75), -THICK * 0.8), up = lerpOf(corner[e]!, corner[(e + 1) % n]!, 0.5) * 0.45, c = lerp(p, q, 0.5), a: V3 = [...p, ground.height(...p) + 0.1]
    if (Number.isFinite(c[0])) wood.beam(a, [...q, ground.height(...q) + Math.max(0.4, up)], 0.2, 0.2, shade(TIMBER_DARK, 0.62))
  }
  return { kind: 'house', floors: 1, walls: 'stone', roof: 'flat', cover: 'shingle', wallColour: hex(stone), roofColour: hex(stone) }
}
const lerpOf = (a: number, b: number, t: number) => a + (b - a) * t
