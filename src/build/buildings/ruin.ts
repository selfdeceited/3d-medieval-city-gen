import type { Building } from '../../core/city.ts'
import { bounds, lerp, pointInRing, type Pt, type Ring } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'
import { mix, rgb, shade, type MeshBuffer, type Rgb, type V3 } from '../../core/mesh.ts'
import { Rng } from '../../core/random.ts'
import type { Ruin } from '../../core/ruins.ts'
import { frustum } from '../environment/frame.ts'
import { TIMBER_DARK } from '../environment/palette.ts'
import { facade, plan, type Brush } from './brush.ts'
import { floorsOf, hex, vary, type HouseFact, type HouseStyle } from './house.ts'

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

/** Soot and charred wood. */
const SOOT: Rgb = [46, 42, 40], CHAR: Rgb = [38, 33, 30], GREY: Rgb = [112, 104, 94]
export interface RuinLook { kind: Ruin; /** What it was; a church or a castle leaves higher walls. */ was: HouseFact['kind']; grand: boolean; /** Colour of the stone of a great building. */ stone?: Rgb; /** Of the grass around. */ green: string }

/** A building left long ago and grown over, or burnt down. */
export function drawFallen(h: Building, ground: Ground, s: HouseStyle, brush: Brush, { kind, was, grand, stone: own, green }: RuinLook): HouseFact {
  const r = new Rng(s.seed, h.id, 213), { stone: bare, brick, logs, planks } = s.options, solid = grand || r.next() < Math.min(1, bare + brick + (1 - bare - brick) * (kind === 'old' ? 0.75 : Math.max(0, 0.45 - logs - planks)))
  const clay = s.walls[r.int(0, s.walls.length - 1)] ?? s.stone, face = vary(own ?? (bare + brick > 0.6 && brick > bare ? s.bricks[0] ?? s.stone : mix(s.stone, clay, grand ? 0 : 0.35)), r, 0.5), grass = shade(rgb(green), 0.8)
  const full = grand ? Math.max(7, Math.min(16, Math.sqrt(h.area) * r.range(0.42, 0.5))) : Math.min(3, floorsOf(h, s)) * 2.7, site: Remains = { h, ground, brush, r, face, full, grand, kind, grass }
  if (solid) masonry(site); else charred(site)
  if (kind === 'burnt') ash(site); else bushes(site)
  rubble(site)
  if (grand && was !== 'castle') pillars(site)
  return { kind: was, ruin: kind, floors: 1, walls: solid ? 'stone' : 'timber', roof: 'flat', cover: 'shingle', wallColour: hex(face), roofColour: hex(face) }
}

interface Remains { h: Building; ground: Ground; brush: Brush; r: Rng; face: Rgb; /** Height of the eaves that were. */ full: number; grand: boolean; kind: Ruin; grass: Rgb }

/** Broken walls with the holes of windows. One gable often stands to its tip. */
function masonry({ h: { ring }, ground, brush, r, face, full, grand, kind, grass }: Remains): void {
  const m = brush.base('masonry'), green = brush.detail('turf'), n = ring.length, sides = ring.map((_, i) => facade(ring, i)), wide = grand ? 1.4 : 1.05, thick = grand ? 1.05 : THICK, floor = ground.range(ring).min
  const long = sides.reduce((b, f, i) => (f.len > sides[b]!.len ? i : b), 0), short = sides.map((f, i) => ({ i, l: f.len })).filter(o => o.i !== long && o.l > 3.6 && o.l < (grand ? 26 : 13)).sort((a, b) => a.l - b.l)[0]?.i ?? -1, gable = r.chance(grand ? 0.95 : 0.55) ? short : -1
  const high = gable >= 0 ? gable : r.int(0, n - 1), corner = ring.map((_, i) => { const far = Math.min((i - high + n) % n, (high + 1 - i + n) % n) / Math.max(1, n / 2); return grand ? full * (1 - far * 0.4) * r.range(0.75, 1) : Math.max(0.4, full * (1 - far * 1.05) * r.range(0.7, 1)) })
  sides.forEach((f, i) => {
    const k = Math.max(1, Math.round(f.len / wide)), w = f.len / k, whole = i === gable, gate = i === long ? Math.floor(k / 2) : -1, columns: Column[] = []
    for (let j = 0; j < k; j++) {
      const t = (j + 0.5) / k, edge = Math.min(j, k - 1 - j), x = j * w, mid = x + w / 2, z = Math.min(ground.height(...plan(f, mid, -thick / 2)), ground.height(...plan(f, mid))), drop = r.next(), dark = 0.9 + 0.14 * r.next()
      const raw = whole ? full + (1 - Math.abs(2 * t - 1)) * Math.min(f.len * 0.5, grand ? 9 : 5) - drop * (t < 0.5 ? 0.5 : 1.3) : lerpOf(corner[i]!, corner[(i + 1) % n]!, t) * (1 - (grand ? 0.2 : 0.3) * Math.sin(Math.PI * t) - 0.25 * drop), top = j === gate && raw < 3.4 ? 0.15 : Math.max(0.25, Math.round(raw / ROW) * ROW)
      // Soot grows upwards, course by course.
      const tone = (at: number): Rgb => (kind === 'burnt' ? mix(shade(face, dark), SOOT, Math.min(0.85, 0.2 + ((at - z) / (full + 2)) * 0.6)) : shade(face, dark))
      // Holes stand in rows, one over the other.
      const hole = edge > 0 && j % (grand ? 3 : 2) === 1 && top > (grand ? 5 : 2.5), cuts: [number, number][] = !hole ? [] : grand ? [[2.2, Math.min(full * 0.72, top - 0.9)]] : Array.from({ length: Math.ceil(top / 2.7) }, (_, l): [number, number] => [l * 2.7 + 0.95, l * 2.7 + 2.15]).filter(c => c[1] < top - 0.3)
      const solid: [number, number][] = []
      let from = floor - 1
      for (const [a, b] of cuts) { solid.push([from, z + a]); from = z + b }
      solid.push([from, z + top])
      for (const [a, b] of solid) {
        const n = kind === 'burnt' ? Math.max(1, Math.round((b - Math.max(a, z)) / 1.5)) : 1, foot = Math.max(a, z)
        for (let q = 0; q < n; q++) { const lo = q ? foot + ((b - foot) * q) / n : a, hi = foot + ((b - foot) * (q + 1)) / n, c = tone((Math.max(lo, foot) + hi) / 2); m.wall(plan(f, x), plan(f, x + w), lo, hi, c); m.wall(plan(f, x + w, -thick), plan(f, x, -thick), lo, hi, c) }
        m.polygon(flat(f, x, x + w, 0, -thick, b), tone(b))
        if (a > z) m.polygon(flat(f, x, x + w, 0, -thick, a).reverse(), tone(a))
      }
      columns.push({ solid, tone: tone(z + top * 0.6) })
      if (kind !== 'old' || top < 0.3) continue
      // Grass on the broken edge, ivy on the face.
      if (r.chance(0.45)) { const up = z + top + r.range(0.08, 0.2), c = shade(grass, r.range(0.85, 1.1)); green.wall(plan(f, x, 0.05), plan(f, x + w, 0.05), z + top - 0.05, up, c); green.wall(plan(f, x + w, -thick - 0.05), plan(f, x, -thick - 0.05), z + top - 0.05, up, c); green.polygon(flat(f, x, x + w, 0.05, -thick - 0.05, up), c) }
      for (let q = 0; q < 2; q++) {
        const at = x + ((q + 0.5) / 2) * w, grown = Math.sin(at * 0.75 + i * 2 + full) * 0.75 + 0.35 * Math.sin(at * 2.3 + i) - 0.2 + r.range(-0.12, 0.12)
        if (grown < 0.08) continue
        const up = Math.min(top + 0.1, top * Math.min(1, grown * 1.25)), mid = up * r.range(0.45, 0.7), half = w / 4 + 0.03
        leaf(green, f, at, half, 0.15, z - 0.3, z + mid, shade(grass, r.range(0.68, 0.9))); leaf(green, f, at, half * r.range(0.6, 1), 0.08, z + mid, z + up, shade(grass, r.range(0.8, 1.05)))
      }
    }
    // Sides show only where the neighbour is lower or has a hole.
    for (let j = 0; j <= k; j++) {
      const a = columns[j - 1], b = columns[j], p = plan(f, j * w), q = plan(f, j * w, -thick)
      if (a) for (const [lo, hi] of bare(a.solid, b?.solid ?? [])) m.wall(p, q, lo, hi, a.tone)
      if (b) for (const [lo, hi] of bare(b.solid, a?.solid ?? [])) m.wall(q, p, lo, hi, b.tone)
    }
  })
}
interface Column { solid: [number, number][]; tone: Rgb }
type Side = ReturnType<typeof facade>
const flat = (f: Side, x0: number, x1: number, y0: number, y1: number, z: number): V3[] => [[...plan(f, x0, y1), z], [...plan(f, x0, y0), z], [...plan(f, x1, y0), z], [...plan(f, x1, y1), z]]
/** Parts of `a` that `b` does not cover; both go upwards. */
function bare(a: readonly [number, number][], b: readonly [number, number][]): [number, number][] {
  return b.reduce<[number, number][]>((left, [lo, hi]) => left.flatMap(([p, q]) => ([[p, Math.min(q, lo)], [Math.max(p, hi), q]] as [number, number][]).filter(s => s[1] - s[0] > 0.02)), [...a])
}
/** A patch of ivy: its face, its sides and its top. */
function leaf(m: MeshBuffer, f: Side, x: number, half: number, out: number, lo: number, hi: number, c: Rgb): void {
  const [a, b, a0, b0] = [plan(f, x - half, out), plan(f, x + half, out), plan(f, x - half), plan(f, x + half)]
  m.wall(a, b, lo, hi, c); m.wall(a0, a, lo, hi, c); m.wall(b, b0, lo, hi, c); m.polygon(flat(f, x - half, x + half, out, 0, hi), c)
}

/** What fire or rot leaves of a timber house: the footing, a few posts and the chimney. */
function charred({ h: { ring }, ground, brush, r, face, full, kind }: Remains): void {
  // Wood left to the rain turns grey.
  const post = kind === 'burnt' ? CHAR : GREY, soot = kind === 'burnt' ? 1 : 0.15
  const wood = brush.base('timber'), m = brush.base('masonry'), low = ground.range(ring)
  ring.forEach((_, i) => {
    const f = facade(ring, i), k = Math.max(1, Math.round(f.len / 1.9)), tops: V3[] = []
    for (let x = 0; x < f.len - 0.2; x += 1.1) { const l = Math.min(1.1, f.len - x), at = plan(f, x + l / 2, -0.25), z = ground.height(...at); m.box(at, f.d, l, 0.5, low.min - 1, z + r.range(0.2, 0.65), mix(shade(face, 0.9), SOOT, r.range(0.35, 0.65) * soot), { top: true }) }
    for (let j = 0; j < k; j++) {
      const p = plan(f, (j / k) * f.len + 0.15, -0.25), z = ground.height(...p), up = r.chance(0.3) ? full * r.range(0.85, 1) : full * r.range(0.12, 0.6)
      wood.box(p, f.d, 0.24, 0.24, z - 0.2, z + up, shade(post, r.range(0.8, 1.5)), { top: true }); tops.push([...p, z + up])
    }
    // A rail still hangs where two high posts stand side by side.
    for (let j = 1; j < k; j++) { const a = tops[j - 1]!, b = tops[j]!; if (Math.abs(a[2] - b[2]) < full * 0.25 && a[2] - low.max > full * 0.3) brush.detail('timber').beam([a[0], a[1], a[2] - 0.15], [b[0], b[1], b[2] - 0.15], 0.2, 0.22, post) }
  })
  for (let i = 0; i < 3 + Math.min(5, full); i++) { const p = spotIn(ring, r), e = facade(ring, r.int(0, ring.length - 1)), q = plan(e, e.len * r.range(0.2, 0.8), -0.4); if (p) wood.beam([...p, ground.height(...p) + 0.15], [...q, ground.height(...q) + full * r.range(0.25, 0.8)], 0.2, 0.2, shade(post, r.range(0.9, 1.5))) }
  const at = spotIn(ring, r)
  if (at) { const z = ground.height(...at), d = facade(ring, 0).d, c = mix(face, SOOT, 0.45 * soot); m.box(at, d, 1.7, 1.2, low.min - 1, z + 1.7, c, { top: true }); m.box(at, d, 0.95, 0.85, z + 1.7, z + full + r.range(1, 2.6), shade(c, 0.92), { top: true }) }
}

/** Burnt ground inside. */
function ash({ h, ground, brush, r }: Remains): void {
  const m = brush.base('soil'), c = h.centre
  if (pointInRing(c, h.ring)) h.ring.forEach((a, i) => { const b = h.ring[(i + 1) % h.ring.length]!, up = (p: Pt): V3 => [...p, ground.height(...p) + 0.07]; m.polygon([up(c), up(a), up(b)], shade(SOOT, r.range(1, 1.35))) })
}
function bushes({ h: { ring, area }, ground, brush, r, grass, grand }: Remains): void {
  const m = brush.detail('turf')
  for (let i = 0; i < Math.min(grand ? 12 : 5, 2 + area / 30); i++) {
    const p = spotIn(ring, r), size = r.range(0.45, 1.25), c = shade(grass, r.range(0.7, 1.05))
    if (!p) continue
    for (let k = 0; k < 2; k++) {
      const q: Pt = [p[0] + r.range(-0.7, 0.7) * size, p[1] + r.range(-0.7, 0.7) * size], s = size * r.range(0.45, 0.8), z = ground.height(...q), phase = r.range(0, 3), own = shade(c, r.range(0.9, 1.15))
      frustum(m, q, s * 0.85, z - 0.2, s, z + s * 0.6, 5, shade(own, 0.82), phase); frustum(m, q, s, z + s * 0.6, 0, z + s * 1.3, 5, own, phase)
    }
  }
}
function rubble({ h: { ring, area }, ground, brush, r, face, kind, grand }: Remains): void {
  const m = brush.detail('masonry')
  for (let i = 0; i < Math.min(grand ? 26 : 12, 4 + area / 12); i++) {
    const p = spotIn(ring, r), a = r.range(0, Math.PI), size = r.range(0.3, grand ? 1.5 : 1)
    if (!p) continue
    const z = ground.height(...p)
    m.box(p, [Math.cos(a), Math.sin(a)], size, size * r.range(0.6, 1), z - 0.3, z + size * r.range(0.25, 0.6), kind === 'burnt' ? mix(face, SOOT, r.range(0.3, 0.7)) : shade(face, r.range(0.8, 1.02)), { top: true })
  }
}
/** Two rows of pillars along the nave, broken at different heights. */
function pillars({ h: { ring }, ground, brush, r, face, full, kind }: Remains): void {
  const m = brush.base('masonry'), f = ring.map((_, i) => facade(ring, i)).sort((a, b) => b.len - a.len)[0]!, deep = Math.max(...ring.map(p => (f.a[0] - p[0]) * f.n[0] + (f.a[1] - p[1]) * f.n[1]))
  if (deep < 9) return
  for (let x = 4; x < f.len - 3; x += 4.6) for (const t of [0.3, 0.7]) {
    const p = plan(f, x, -deep * t), up = full * (r.chance(0.25) ? 0.85 : r.range(0.1, 0.5)), z = ground.height(...p), c = kind === 'burnt' ? mix(face, SOOT, 0.4) : shade(face, r.range(0.9, 1.05))
    if (!pointInRing(p, ring)) continue
    frustum(m, p, 0.85, z - 0.5, 0.85, z + 0.35, 8, c); frustum(m, p, 0.55, z + 0.35, 0.55, z + up, 8, c); frustum(m, p, 0.55, z + up, 0, z + up + 0.12, 8, shade(c, 1.05))
  }
}
function spotIn(ring: Ring, r: Rng): Pt | null { const b = bounds([ring]); for (let t = 0; t < 8; t++) { const p: Pt = [r.range(b.minX + 0.8, b.maxX - 0.8), r.range(b.minY + 0.8, b.maxY - 0.8)]; if (pointInRing(p, ring)) return p } return null }
