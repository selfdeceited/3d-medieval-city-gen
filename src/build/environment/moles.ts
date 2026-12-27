import type { City } from '../../core/city.ts'
import { add, dist, scale, sub, unit, type Pt } from '../../core/geom.ts'
import { BED_LEVEL, WATER_LEVEL, type Ground } from '../../core/ground.ts'
import { circle, mix, shade, type MeshSink, type Rgb, type V3 } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import { Rng } from '../../core/random.ts'
import { disc, Frame, frustum, sweep } from './frame.ts'
import { shining } from './glow.ts'
import { IRON, TIMBER, TIMBER_DARK, wallColours } from './palette.ts'

/** Height of the top, a good step above the highest usual tide, and the steepest way down to the shore. */
const TOP = WATER_LEVEL + 1.45, STEEP = 0.16
const STEP = 3, KERB = 0.5, LIP = 0.22, BATTER = 0.7
const FLAME: Rgb = [255, 176, 84]

export interface Bank { pts: Pt[]; /** Height of the way at every point. */ deck: number[]; half: number; /** The round end with the beacon, or null when both ends are ashore. */ head: { at: Pt; r: number } | null }

/** Breakwaters of the city, each from the shore out to its beacon. */
export function banksOf(city: City, ground: Ground): Bank[] {
  return (city.given?.moles ?? []).flatMap(({ pts: line, width }): Bank[] => {
    const pts: Pt[] = [line[0]!], half = width / 2
    for (let i = 1; i < line.length; i++) { const a = line[i - 1]!, b = line[i]!, n = Math.max(1, Math.round(dist(a, b) / STEP)); for (let k = 1; k <= n; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]) }
    if (pts.length < 3 || !pts.every(([x, y]) => ground.contains(x - half - 6, y - half - 6) && ground.contains(x + half + 6, y + half + 6))) return []
    const shore = (p: Pt) => ground.shore(...p)
    if (shore(pts.at(-1)!) > shore(pts[0]!)) pts.reverse()
    const land = pts.map(p => { const h = ground.height(...p); return h > WATER_LEVEL + 0.5 ? h + 0.07 : -Infinity }), deck = land.map(h => Math.max(h, TOP))
    // High ground comes down to the water slowly, and the top meets low ground where the bank ends.
    for (let i = 1; i < deck.length; i++) deck[i] = Math.max(deck[i]!, deck[i - 1]! - STEEP * STEP)
    for (let i = deck.length - 2; i >= 0; i--) deck[i] = Math.max(deck[i]!, deck[i + 1]! - STEEP * STEP)
    for (const e of [0, pts.length - 1]) if (land[e]! > -Infinity) deck.forEach((h, i) => { deck[i] = Math.max(land[i]!, Math.min(h, land[e]! + STEEP * STEP * Math.abs(i - e))) })
    const end = pts.at(-1)!
    return [{ pts, deck, half, head: shore(end) < 0 ? { at: end, r: Math.max(half + 1.2, 3.9) } : null }]
  })
}

/** Breakwaters: a paved way on a bank of rough stones, with a beacon where the ships come in. */
export function buildMoles(city: City, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  if (!city.given?.moles?.length) return
  const c = wallColours(o), wet = mix(shade(c.stone, 0.5), [62, 74, 58], 0.4)
  banksOf(city, ground).forEach(({ pts, deck, half, head }, n) => {
    const across = pts.map((_, i): Pt => { const d = unit(sub(pts[Math.min(pts.length - 1, i + 1)]!, pts[Math.max(0, i - 1)]!)); return [-d[1], d[0]] })
    const at = (i: number, off: number): Pt => add(pts[i]!, scale(across[i]!, off)), v = (i: number, off: number, h: number): V3 => [...at(i, off), h], edge = half + KERB, r = new Rng(o.seed, 61, n)
    const foot = (p: Pt) => Math.max(BED_LEVEL, ground.height(...p)) - 0.6, inHead = (p: Pt) => !!head && dist(p, head.at) < head.r
    /** A rough boulder, partly in the bank. */
    const stone = (p: Pt, z: number, size: number) => {
      const b = sink.get('soil', 'base', p), sides = r.int(5, 7), turn = r.range(0, 6), lean: Pt = [r.range(-0.2, 0.2) * size, r.range(-0.2, 0.2) * size], tone: Rgb = mix(shade(c.stone, r.range(0.6, 0.86)), wet, z < WATER_LEVEL + 0.15 ? 0.6 : 0)
      const ring = (wide: number, h: number, shift: number) => Array.from({ length: sides }, (_, i): V3 => { const a = turn + ((i + r.range(-0.22, 0.22)) / sides) * Math.PI * 2, d = size * wide * r.range(0.82, 1.15); return [p[0] + Math.cos(a) * d + lean[0] * shift, p[1] + Math.sin(a) * d + lean[1] * shift, z + size * (h + r.range(-0.1, 0.1))] })
      const low = ring(0.95, -0.8, 0), belt = ring(1, 0, 0.4), top = ring(0.5, 0.48, 1), peak: V3 = [p[0] + lean[0], p[1] + lean[1], z + size * 0.56]
      for (let i = 0; i < sides; i++) { const k = (i + 1) % sides, t = shade(tone, r.range(0.9, 1.08)); b.polygon([low[i]!, low[k]!, belt[k]!, belt[i]!], shade(t, 0.9)); b.polygon([belt[i]!, belt[k]!, top[k]!, top[i]!], t); b.polygon([top[i]!, top[k]!, peak], shade(t, 1.12)) }
    }
    for (let i = 0; i + 1 < pts.length; i++) {
      const k = i + 1, mid = pts[i]!, paving = sink.get('paving', 'base', mid), side = sink.get('masonry', 'base', mid), trim = sink.get('masonry', 'detail', mid), z = deck[i]!, y = deck[k]!
      paving.quad(v(i, -half, z), v(k, -half, y), v(k, half, y), v(i, half, z), shade(c.stone, 0.98))
      for (const s of [-1, 1]) {
        const quad = (b: typeof side, p: V3, q: V3, u: V3, t: V3, colour: Rgb) => (s < 0 ? b.quad(p, q, u, t, colour) : b.quad(q, p, t, u, colour))
        const low = (j: number): V3 => { const f = foot(at(j, s * (edge + 1.5))); return v(j, s * (edge + Math.max(0, deck[j]! - f) * BATTER), f) }
        quad(side, low(i), low(k), v(k, s * edge, y + LIP), v(i, s * edge, z + LIP), shade(c.stone, 0.74))
        if (inHead(at(i, s * half)) && inHead(at(k, s * half))) continue
        quad(trim, v(i, s * edge, z + LIP), v(k, s * edge, y + LIP), v(k, s * half, y + LIP), v(i, s * half, z + LIP), c.trim)
        quad(trim, v(k, s * half, y), v(i, s * half, z), v(i, s * half, z + LIP), v(k, s * half, y + LIP), shade(c.trim, 0.85))
        if (z - foot(at(i, s * (edge + 1.5))) < 1.4) continue
        for (const [off, h, big] of [[0.55, z - 0.85, 0.75], [1.1, WATER_LEVEL + 0.35, 0.95], [1.5, WATER_LEVEL + 0.1, 1.05], [2.1, WATER_LEVEL - 0.35, 1.1]] as const) { const p = add(at(i, s * (edge + off + r.range(-0.2, 0.35))), scale(unit(sub(pts[k]!, mid)), r.range(0, STEP))); stone(p, h + r.range(-0.15, 0.15), big * r.range(0.7, 1.2)) }
      }
    }
    // Where the bank starts it has a face of its own.
    const ends: (readonly [number, number])[] = [[0, 1], ...(head ? [] : [[pts.length - 1, -1] as const])]
    for (const [i, turn] of ends) { const low = foot(pts[i]!), out = edge + Math.max(0, deck[i]! - low) * BATTER, face = [v(i, -out, low), v(i, -edge, deck[i]! + LIP), v(i, -half, deck[i]!), v(i, half, deck[i]!), v(i, edge, deck[i]! + LIP), v(i, out, low)]; sink.get('masonry', 'base', pts[i]!).polygon(turn > 0 ? face : face.reverse(), shade(c.stone, 0.8)) }
    if (!head) return
    const z = deck.at(-1)! + 0.012, low = foot(head.at), b = sink.get('masonry', 'base', head.at), back = unit(sub(pts.at(-2)!, head.at)), sides = 16
    disc(sink.get('paving', 'base', head.at), head.at, head.r, z, sides, shade(c.stone, 0.98))
    frustum(b, head.at, head.r + (z - low) * BATTER, low, head.r, z, sides, shade(c.stone, 0.74))
    // A kerb around, open to the way that comes in.
    circle(head.at, head.r - KERB / 2, sides).forEach(p => { const d = unit(sub(p, head.at)); if (d[0] * back[0] + d[1] * back[1] > 0 && Math.abs(d[0] * -back[1] + d[1] * back[0]) * head.r < half + 0.7) return; b.box(p, [-d[1], d[0]], (head.r * 2 * Math.PI) / sides, KERB, z, z + LIP, c.trim, { top: true }) })
    for (let i = 0; i < 34; i++) { const a = (i / 34) * Math.PI * 2, d: Pt = [Math.cos(a), Math.sin(a)]; if (d[0] * back[0] + d[1] * back[1] > 0.8) continue; const lower = i % 2; stone(add(head.at, scale(d, head.r + (lower ? 1.6 : 0.5) + r.range(-0.1, 0.4))), lower ? WATER_LEVEL + 0.1 : z - 0.75, r.range(0.75, 1.25)) }
    beacon(head.at, back, z, Math.min(2.3, 1.35 + half * 0.12), o, sink)
  })
}

/** A small round tower with a fire behind glass; `back` is the way to the shore, where its door is. */
function beacon(at: Pt, back: Pt, z: number, r: number, o: StyleOptions, sink: MeshSink): void {
  const c = wallColours(o), b = sink.get('masonry', 'base', at), trim = sink.get('masonry', 'detail', at), wood = sink.get('timber', 'detail', at), n = 12, h = r * 4.6, top = z + h, f = new Frame(at, back)
  frustum(b, at, r + 0.25, z, r + 0.2, z + 0.7, n, c.base); disc(b, at, r + 0.2, z + 0.7, n, c.trim, 0, r * 0.9)
  frustum(b, at, r, z + 0.7, r * 0.74, top, n, c.stone)
  // The gallery and the lamp room.
  frustum(b, at, r * 0.74, top, r * 1.12, top + 0.5, n, c.trim); disc(b, at, r * 1.12, top + 0.5, n, c.walk)
  for (let i = 0; i < n; i++) { const p = circle(at, r * 1.04, n)[i]!, q = circle(at, r * 1.04, n)[(i + 1) % n]!; trim.box(p, [1, 0], 0.09, 0.09, top + 0.5, top + 1.3, IRON); trim.beam([...p, top + 1.28], [...q, top + 1.28], 0.07, 0.07, IRON) }
  const lamp = top + 0.5, high = r * 0.95, wide = r * 0.52
  frustum(b, at, wide + 0.08, lamp, wide + 0.08, lamp + 0.35, 8, c.trim)
  shining(sink.get('glow', 'base', at), 0, 0, () => frustum(sink.get('glow', 'base', at), at, wide * 0.86, lamp + 0.35, wide * 0.86, lamp + 0.35 + high, 8, FLAME))
  circle(at, wide, 8).forEach(p => b.box(p, [1, 0], 0.13, 0.13, lamp + 0.35, lamp + 0.35 + high, IRON))
  const eave = lamp + 0.35 + high, roof = sink.get(c.cover, 'base', at)
  sweep(roof, at, wide + 0.4, eave, eave + r * 1.05, 8, c.roof, c.curve); disc(b, at, wide + 0.4, eave, 8, TIMBER_DARK); frustum(b, at, 0.07, eave + r * 0.95, 0.05, eave + r * 1.05 + 0.9, 6, IRON)
  // The door and a few slits up the stair.
  f.box(trim, r * 0.84, r + 0.3, -0.72, 0.72, z, z + 2.3, c.trim); f.box(wood, r * 0.9, r + 0.36, -0.5, 0.5, z, z + 2.05, TIMBER)
  for (let i = 0; i < 3; i++) { const a = 1.9 + i * 1.7, t = 0.42 + i * 0.17, k = r * (1 - 0.26 * t); new Frame(at, [Math.cos(a), Math.sin(a)]).box(trim, k * 0.85, k + 0.03, -0.12, 0.12, z + h * t, z + h * t + 0.9, [40, 38, 36]) }
}
