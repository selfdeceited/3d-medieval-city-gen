import { INKS } from '../../core/arms.ts'
import type { Lot } from '../../core/halls.ts'
import { mix, shade, type MaterialId, type MeshBuffer, type Rgb, type V3 } from '../../core/mesh.ts'
import type { Gables } from '../../core/options.ts'
import { facade, panel, plan, point, strip, walls } from './brush.ts'
import type { Site } from './landmarks.ts'
import { drawWindow } from './openings.ts'
import { makeRoof, ridgeOf, wallProfiles } from './roof.ts'
import { drawGables, drawRoof, TUCK } from './roofMesh.ts'
import { drawBargeboards, drawBeasts, drawHorses } from './timber.ts'

/** Height and depth of a step of the stairs, and the edge of the terrace around the walls. */
const STEP = [0.19, 0.34] as const, WALK = 1.7, RIM = 0.3
/** Fall of the roofs over the aisles and of the great roof, metres per metre. */
const AISLE = 0.72, GREAT = 1.3

/** Four-cornered sheet with a thickness, as a roof that leans against a wall. Corners in any order of turning. */
function sheet(m: MeshBuffer, pts: readonly [V3, V3, V3, V3], thick: number, c: Rgb): void {
  const [a, b, d] = [pts[0], pts[1], pts[2]], up = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) > 0, top = up ? [...pts] : [...pts].reverse(), low = top.map(([x, y, z]): V3 => [x, y, z - thick])
  m.polygon(top, c)
  m.polygon([...low].reverse(), shade(c, 0.5))
  top.forEach((p, i) => { const k = (i + 1) % 4; m.polygon([low[i]!, low[k]!, top[k]!, p], shade(c, 0.85)) })
}

/** The hall of a lord in a country of wood: a long nave under one steep roof, low aisles beside it, a porch on carved posts, and a stone terrace with stairs below. */
export function drawMeadHall(site: Site, l: Lot, { gables, cover }: { gables: Gables; cover: MaterialId }): void {
  const { s, brush, low, ground, rng } = site, k = s.scale, { D, W } = l, rock = brush.pure('masonry').base('masonry'), wood = brush.base('planks'), carved = brush.detail('planks'), stone = mix([150, 146, 136], s.stone, 0.15), gold = s.metal, pale = shade(s.stone, 1.3), dark = shade(s.stone, 0.72)
  // The terrace, and stairs as wide as the nave.
  const P = site.floor + Math.min(1.5, 0.05 * D + 0.35), before = Math.min(ground.height(...l.p(D, 0)), ground.height(...l.p(D - 2, 0))), steps = Math.max(1, Math.ceil((P - before) / STEP[0])), deep = Math.min(0.3 * D, steps * STEP[1]), X = D - deep, B = -D + RIM, Y = W - RIM
  rock.prism(l.box(B, X, -Y, Y), low, P, stone, { top: true })
  const porch = Math.max(2.2, Math.min(4.6, 0.13 * 2 * D)), F = X - 0.9 - porch, back = B + 1.3, w = Y - WALK, aisled = w > 5.2, n = aisled ? w * 0.6 : w, stair = Math.min(Y - 0.6, n * 0.95)
  for (let i = 0; i < steps; i++) { const u = X + (deep * i) / steps; rock.prism(l.box(u - 0.02, u + deep / steps, -stair, stair), before - 0.5, P - ((i + 1) * (P - before)) / (steps + 1), shade(stone, i % 2 ? 1.04 : 1.1), { top: true }) }
  for (const v of [-1, 1]) {
    rock.prism(l.box(X, X + deep * 0.55, v * (stair + 0.35) - 0.35, v * (stair + 0.35) + 0.35), before - 0.5, P + 0.35, shade(stone, 0.94), { top: true })
    // Seats for those who keep the door.
    if (Y - stair > 1.1 || porch > 3) rock.prism(l.box(X - 1.1, X - 0.5, v * n * 0.62 - 1.1, v * n * 0.62 + 1.1), P, P + 0.5, shade(stone, 1.12), { top: true })
  }
  // Nave and aisles.
  const side = P + 3.2 * k, lean = side + (w - n) * AISLE, eave = aisled ? lean + 2.1 * k : P + 4.4 * k, nave = l.box(back, F, -n, n)
  walls(wood, nave, P, eave, s.stone, i => (i % 2 ? 0 : TUCK))
  if (aisled) for (const v of [-1, 1]) {
    const box = v > 0 ? l.box(back, F, n, w) : l.box(back, F, -w, -n), outer = facade(box, v > 0 ? 2 : 0), out = w + 1.05, at = (u: number, y: number, z: number): V3 => [...l.p(u, v * y), z] as unknown as V3
    panel(wood, outer, 0, outer.len, P, side, 0, s.stone)
    for (const u of [F, back]) { const end = [at(u, n, P), at(u, w, P), at(u, w, side), at(u, n, lean)]; wood.polygon((u === F) === v > 0 ? end : end.reverse(), s.stone) }
    sheet(brush.base(cover), [at(back - 0.6, out, side - 1.05 * AISLE + 0.28), at(F + 0.6, out, side - 1.05 * AISLE + 0.28), at(F + 0.6, n, lean + 0.28), at(back - 0.6, n, lean + 0.28)], 0.28, s.roof)
  }
  // Posts along the terrace carry the eaves, and windows stand between them.
  const long = F - back, bays = Math.max(3, Math.round(long / 3.5)), posts = aisled ? w + 0.75 : n + 0.75, head = aisled ? side - 0.75 * AISLE : eave - 0.75 * GREAT
  for (const v of [-1, 1]) {
    for (let i = 0; i <= bays; i++) { const p = l.p(back + 0.3 + ((long - 0.6) * i) / bays, v * posts); carved.box(p, l.d, 0.3, 0.3, P, head + 0.06, pale, { top: false }); carved.box(p, l.d, 0.46, 0.46, head - 0.3, head - 0.08, gold, { top: true, bottom: true }) }
    if (!s.windows) continue
    const wall = facade(aisled ? (v > 0 ? l.box(back, F, n, w) : l.box(back, F, -w, -n)) : nave, v > 0 ? 2 : 0), above = facade(nave, v > 0 ? 2 : 0)
    for (let i = 0; i < bays; i++) {
      const x = ((i + 0.5) * long) / bays
      drawWindow(brush, wall, x, P + 1.3, { frame: pale, shutters: null, width: 0.75, height: 1.1 * k }, rng.chance(0.5))
      if (aisled) drawWindow(brush, above, x, lean + 0.6, { frame: pale, shutters: null, width: 0.95, height: 0.6 * k }, rng.chance(0.6))
    }
  }
  // One roof over the nave and the porch.
  const whole = l.box(back, F + porch, -n, n), reach = 0.85, roof = makeRoof(whole, { type: 'gable', slope: GREAT * s.pitch, maxRise: 13, along: l.d }), thick = cover === 'thatch' ? 0.42 : 0.28
  drawRoof(brush, roof, eave, { cover, colour: s.roof, thickness: thick, overhang: () => reach, ridge: true, corners: 0 })
  drawGables(brush, roof, eave, 'planks', s.stone)
  wood.polygon([l.p(F, -n), l.p(F, n), l.p(F + porch, n), l.p(F + porch, -n)].map(([x, y]): V3 => [x, y, eave - 0.02]), dark)
  for (const [i, profile] of wallProfiles(roof).entries()) {
    const f = facade(whole, i), [x, z] = profile.reduce((m, p) => (p[1] > m[1] ? p : m), [0, 0] as [number, number])
    if (z < 1) continue
    drawBargeboards(brush, f, profile, [x, z], eave, reach, 0.1, gold)
    strip(carved, f, 0.1, eave + 0.16, f.len - 0.1, eave + 0.16, 0.34, 0.06, pale)
    for (const a of [-0.3, 0.3]) strip(carved, f, x + a * f.len, eave, x, eave + z * 0.94, 0.22, 0.05, pale)
    // A golden sun over the door.
    const r = Math.min(1.5, z * 0.17), sun = (t: number, q: number, off: number): V3 => point(f, x + Math.cos(t) * q, eave + z * 0.36 + Math.sin(t) * q, off), m = brush.detail('planks')
    m.polygon(Array.from({ length: 14 }, (_, j) => sun((j * Math.PI) / 7, r * 0.55, 0.1)), gold)
    for (let j = 0; j < 12; j++) { const t = (j * Math.PI) / 6; m.polygon([sun(t - 0.16, r * 0.62, 0.09), sun(t, r, 0.09), sun(t + 0.16, r * 0.62, 0.09)], gold) }
  }
  const size = Math.max(1.5, Math.min(2.4, n * 0.26))
  if (gables === 'horses') drawHorses(brush, roof, eave, reach, size, gold); else drawBeasts(brush, roof, eave, reach, size, gold)
  // The porch: a beam on posts with golden bands.
  const edge = F + porch - 0.45, tall = eave - P
  for (const v of [-0.94, -0.36, 0.36, 0.94]) {
    const p = l.p(edge, v * n)
    rock.box(p, l.d, 0.95, 0.95, P, P + 0.4, shade(stone, 1.1), { top: true })
    wood.box(p, l.d, 0.56, 0.56, P + 0.4, eave, pale)
    for (const [a, h] of [[0.12, 0.28], [0.5, 0.16], [0.86, 0.34]] as const) carved.box(p, l.d, 0.7, 0.7, P + tall * a, P + tall * a + h, gold, { top: true, bottom: true })
    for (const t of [-1, 1]) if (Math.abs(v + t * 0.2) < 0.94) { const q = l.p(edge, v * n + t * 1.15); carved.beam([...p, eave - 1.5] as unknown as V3, [...q, eave - 0.3] as unknown as V3, 0.24, 0.26, pale) }
  }
  wood.box(l.p(edge, 0), l.n, 2 * n, 0.5, eave - 0.45, eave, pale, { top: false, bottom: true })
  // The door, and hangings beside it.
  const f = facade(nave, 1), x = f.len / 2, wide = Math.min(1.5, n * 0.24), high = Math.min(4.4 * k, tall * 0.62)
  brush.door = { at: plan(f, x), out: f.n, width: wide * 2 }
  panel(carved, f, x - wide - 0.35, x + wide + 0.35, P, P + high + 0.35, 0.05, gold)
  panel(carved, f, x - wide, x + wide, P, P + high, 0.09, shade(s.wood, 0.9))
  strip(carved, f, x, P, x, P + high, 0.1, 0.11, dark)
  for (const h of [0.2, 0.5, 0.8]) for (const t of [-1, 1]) strip(carved, f, x + t * 0.16, P + high * h, x + t * wide * 0.82, P + high * h, 0.14, 0.11, gold)
  const cloth = brush.detail('plaster'), field = INKS[s.arms.field]
  if (n > 3.5) for (const t of [-1, 1]) {
    const c = x + t * n * 0.66, z = P + high + 0.2, half = 0.6
    for (const [q, off, ink] of [[half, 0.07, INKS[s.arms.ink]], [half - 0.13, 0.1, field]] as const) { panel(cloth, f, c - q, c + q, z - 2.8, z, off, ink); cloth.polygon([point(f, c - q, z - 2.8, off), point(f, c, z - 2.8 - q, off), point(f, c + q, z - 2.8, off)], ink) }
    cloth.polygon([[0, -0.34], [0.26, 0], [0, 0.34], [-0.26, 0]].map(([a, b]) => point(f, c + a!, z - 1.35 + b!, 0.12)), INKS[s.arms.ink])
  }
  // A louver on the ridge lets the smoke of the hearth out.
  const line = ridgeOf(roof)
  if (!line) return
  const top = eave + roof.rise, mid = -D * 0.12, vent = l.box(mid - 1.5, mid + 1.5, -0.8, 0.8)
  walls(wood, vent, top - 1.2, top + 0.75, dark, i => (i % 2 ? 0 : TUCK))
  const lid = makeRoof(vent, { type: 'gable', slope: 1, maxRise: 2, along: l.d })
  drawRoof(brush, lid, top + 0.75, { cover, colour: s.roof, thickness: 0.2, overhang: () => 0.4, ridge: true, corners: 0 })
  drawGables(brush, lid, top + 0.75, 'planks', dark)
}
