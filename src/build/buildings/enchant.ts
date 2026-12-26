import { add, scale, type Pt, type Ring } from '../../core/geom.ts'
import { grown, LOOKS, type Flavour } from '../../core/fantasy.ts'
import { circle, GLASS_DARK, GLASS_LIT, mix, rgb, shade, type MaterialId, type Rgb, type V3 } from '../../core/mesh.ts'
import type { Gables, Openings, RoofCover } from '../../core/options.ts'
import { Rng } from '../../core/random.ts'
import { disc, frustum, sweep, type Vault } from '../environment/frame.ts'
import { crystal, orb, RUNES, shining } from '../environment/glow.ts'
import { facade, panel, plan, point, strip, type Brush, type Facade } from './brush.ts'
import { cornerPost, spike } from './details.ts'
import { innermost, stack } from './fittings.ts'
import { archOutline } from './openings.ts'
import { safeOffset } from './plan.ts'
import { roofHeight, type Roof } from './roof.ts'

export interface Magic { kind: Flavour; degree: number }

/** What the fairy tale does to one house. The rolls never depend on the degree, so a stronger spell only adds to a weaker one. */
export interface Spell extends Magic {
  r: Rng
  light: Rgb
  metal: Rgb
  wall: (c: Rgb) => Rgb
  roof: (c: Rgb) => Rgb
  stone: boolean
  /** No beams on the walls. */
  plain: boolean
  ziggurat: boolean
  curve: number
  turrets: number
  finials: number
  openings: Openings | null
  gables: Gables | null
  vault: Vault
  on: (stream: number, share: number, from: number, to: number) => boolean
}

export function spellOf(magic: Magic, own: number | undefined, seed: number, id: number): Spell | null {
  const degree = own ?? magic.degree, { kind } = magic
  if (degree <= 0) return null
  const look = LOOKS[kind], r = new Rng(seed, id, 60), tint = rgb(r.pick(look.walls)), roof = rgb(r.pick(look.roofs)), much = Math.min(0.88, degree * 1.1)
  const on = (stream: number, share: number, from: number, to: number) => new Rng(seed, id, 60 + stream).next() < share * grown(degree, from, to)
  return {
    kind, degree, r, light: rgb(look.light), metal: rgb(look.metal), on, wall: c => mix(c, tint, much), roof: c => mix(c, roof, much),
    stone: kind === 'dwarven' && on(1, 1, 0.1, 0.8), plain: on(2, 1, 0.1, 0.8), ziggurat: kind === 'dwarven' && on(3, 0.5, 0.4, 1),
    curve: kind === 'elven' ? grown(degree, 0.15, 0.85) : kind === 'arcane' ? 0.5 * grown(degree, 0.3, 0.9) : 0,
    turrets: kind === 'dwarven' ? 0 : (kind === 'elven' ? 0.4 : 0.25) * grown(degree, 0.2, 0.9), finials: kind === 'dwarven' ? 0 : 0.6 * grown(degree, 0.05, 0.6),
    openings: kind === 'dwarven' ? null : on(4, 1, 0.05, 0.6) ? (kind === 'elven' ? 'pointed' : 'round') : null,
    gables: kind === 'dwarven' && on(5, 0.8, 0.2, 0.8) ? 'stepped' : null, vault: kind === 'elven' ? 'pointed' : kind === 'arcane' ? 'onion' : 'half',
  }
}

/** Roof of ever smaller terraces. */
export function ziggurat(brush: Brush, ring: Ring, z: number, wall: Rgb, roof: Rgb, body: MaterialId): void {
  let r: Ring | null = ring, at = z
  for (let k = 0; k < 3; k++) {
    r = safeOffset(r, () => -1.25)
    if (!r || innermost(r).r < 0.8) return
    brush.base(body).prism(r, at, at + 1.35, shade(wall, 1 - k * 0.05), { top: false })
    const lip = safeOffset(r, () => 0.16) ?? r
    brush.base('masonry').prism(lip, at + 1.35, at + 1.6, shade(roof, 1.05), { top: true, bottom: true })
    at += 1.6
  }
}

interface Shell {
  front: Facade | null; door: { x: number; width: number } | null; floor: number; storey: number; floors: number; eave: number; roof: Roof; top: Ring
  wall: Rgb; roofColour: Rgb; cover: RoofCover; body: MaterialId; windows: boolean; faces: { low: Facade; high: Facade; door: boolean }[]
  /** Nothing of a trade stands on the roof. */
  bare: boolean
}

export function drawSpell(brush: Brush, s: Spell, h: Shell): void {
  const { on, light } = s, r = new Rng(s.r.next() * 1e9, 1), f = h.front, room = innermost(h.top), over = (roofHeight(h.roof, room.at)?.z ?? 0) + h.eave
  if (f && h.door && on(10, 0.75, 0.05, 0.6)) {
    const z = h.floor + 2.75
    if (s.kind === 'elven') for (const d of [-1, 1]) { const x = h.door.x + d * (h.door.width / 2 + 0.45); if (x > 0.2 && x < f.len - 0.2) { brush.detail('metal').beam(point(f, x, z, 0), point(f, x, z + 0.12, 0.42), 0.05, 0.05, s.metal); orb(brush.detail('glow'), plan(f, x, 0.42), z - 0.2, 0.17, light) } }
    else runes(brush, f, h.door.x, z, s.kind === 'dwarven' ? 3 : 1, 0.42, light, r)
    if (s.kind === 'arcane') halo(brush, f, h.door.x, z + 0.21, 0.42, light)
  }
  if (s.kind === 'elven') {
    for (const [i, { low, door }] of h.faces.entries()) if (on(20 + i, 0.36, 0.05, 0.7) && low.len > 3) ivy(brush, low, h.floor - 0.4, Math.min(h.storey * h.floors, 3 + r.next() * 5), r, door)
    if (h.bare && room.r > 1.9 && on(11, 0.16, 0.3, 1)) spireTower(brush, room.at, Math.min(1.9, room.r * 0.5), over - 1, h.eave + h.roof.rise + 3 + r.range(1, 5) * (0.6 + s.degree), h, s)
  } else if (s.kind === 'dwarven') {
    if (on(12, 1, 0.05, 0.7)) for (const { low } of h.faces) if (low.len > 2.4) cornerPost(brush, low, h.floor, h.eave - 0.15, 0.55, 0.07, shade(h.wall, 1.16))
    if (on(13, 0.8, 0.2, 0.9)) for (const { high } of h.faces) zigzag(brush, high, h.eave - 0.56, 0.32, s.metal, shade(h.wall, 0.72))
    if (h.bare && room.r > 1.2 && on(14, 0.2, 0.3, 0.9)) stack(brush, room.at, over - 1.5, h.eave + h.roof.rise + (h.roof.type === 'flat' ? 6 : 2.4), 0.95, shade(h.wall, 0.8), light)
  } else {
    const p = h.bare && room.r > 1.7 ? room : null
    if (p && on(15, 0.13, 0.3, 1)) mageTower(brush, p.at, Math.min(2.2, p.r * 0.6), over - 1, h.eave + h.roof.rise + 4 + r.range(1, 8) * (0.5 + s.degree), h, s, r)
    else if (on(16, 0.22, 0.3, 1)) {
      const k = r.range(0.5, 0.9), z = h.eave + Math.max(h.roof.rise, 1) + 1.3
      crystal(brush.base('glow'), room.at, z, k, k * 3.4, light, r.range(0, 6), 0.22)
    } else if (h.roof.type === 'flat' && on(17, 0.4, 0.2, 0.9)) cluster(brush, room.at, h.eave, 0.9, light, r)
  }
}

/** A few letters in a row. */
export function runes(brush: Brush, f: Facade, x: number, z: number, n: number, size: number, c: Rgb, r: Rng, off = 0.12): void {
  const b = brush.detail('glow')
  shining(b, 0, 0, () => {
    for (let i = 0; i < n; i++) { const x0 = x + (i - n / 2) * size * 1.05; for (const [a, p, d, q] of r.pick(RUNES)) strip(b, f, x0 + a * size, z + p * size, x0 + d * size, z + q * size, size * 0.13, off, c) }
  })
}

function halo(brush: Brush, f: Facade, x: number, z: number, radius: number, c: Rgb): void {
  const b = brush.detail('glow'), at = (i: number) => [x + Math.cos((i / 6) * Math.PI) * radius, z + Math.sin((i / 6) * Math.PI) * radius] as const
  shining(b, 0, 0, () => { for (let i = 0; i < 12; i++) strip(b, f, ...at(i), ...at(i + 1), 0.05, 0.1, c) })
}

function zigzag(brush: Brush, f: Facade, z: number, h: number, gold: Rgb, back: Rgb): void {
  const m = brush.detail('metal'), n = Math.max(2, Math.round(f.len / 0.7)), w = f.len / n
  panel(brush.detail('masonry'), f, 0, f.len, z, z + h, 0.05, back)
  for (let i = 0; i < n; i++) m.polygon([point(f, i * w + w * 0.12, z + 0.06, 0.08), point(f, (i + 1) * w - w * 0.12, z + 0.06, 0.08), point(f, (i + 0.5) * w, z + h - 0.06, 0.08)], gold)
}

/** Climbing leaves that start at one corner of the wall. */
function ivy(brush: Brush, f: Facade, z: number, height: number, r: Rng, door: boolean): void {
  const m = brush.detail('plaster'), left = r.chance(0.5), wide = Math.min(f.len * (door ? 0.28 : 0.5), 4), n = Math.round(5 + height * 1.3)
  for (let i = 0; i < n; i++) {
    const t = r.next(), x = wide * r.next() * (1 - t * 0.65), size = r.range(0.35, 0.75), cx = Math.max(size, Math.min(f.len - size, left ? x : f.len - x)), cz = z + t * height + size, k = 7, turn = r.range(0, 1)
    m.polygon(Array.from({ length: k }, (_, j) => { const a = turn + (j / k) * Math.PI * 2, q = size * (j % 2 ? 1 : 0.72); return point(f, cx + Math.cos(a) * q, cz + Math.sin(a) * q, 0.1 + i * 0.004) }), mix([58, 104, 56], [138, 164, 78], r.next()))
  }
}

function rings(brush: Brush, at: Pt, r: number, z: number, n: number, count: number, s: Pick<Shell, 'windows'>, trim: Rgb, pointed: boolean, h = 1.7): void {
  const ring = circle(at, r, n)
  for (let i = 0; i < n; i += Math.max(1, Math.round(n / count))) {
    const f = facade(ring, i)
    brush.detail('masonry').polygon(archOutline(f, f.len / 2, z - 0.12, f.len * 0.85, h + 0.25, 0.03, pointed, 2), trim)
    if (s.windows) brush.detail('glass').polygon(archOutline(f, f.len / 2, z, f.len * 0.55, h, 0.05, pointed, 2), i % 4 ? GLASS_LIT : GLASS_DARK)
  }
}

/** Slender white tower with a tall swept roof. */
export function spireTower(brush: Brush, at: Pt, r: number, z0: number, z1: number, h: Pick<Shell, 'wall' | 'roofColour' | 'cover' | 'windows'>, s: Pick<Spell, 'metal' | 'curve' | 'light'>): void {
  const m = brush.base('plaster'), n = 12, trim = shade(h.wall, 1.08), bell = Math.min(2.6, (z1 - z0) * 0.3), neck = z1 - bell
  frustum(m, at, r, z0, r * 0.84, neck, n, h.wall)
  frustum(m, at, r * 0.84, neck - 0.5, r * 1.15, neck, n, trim); disc(m, at, r * 1.15, neck, n, trim)
  frustum(m, at, r * 0.92, neck, r * 0.92, z1, n, h.wall); rings(brush, at, r * 0.92, neck + 0.3, n, 6, h, trim, true, bell - 0.7)
  for (let z = neck - 3.4; z > z0 + 2.5; z -= 3.2) rings(brush, at, r * 0.95, z, n, 3, h, trim, true)
  const tip = z1 + r * 4.6
  disc(brush.base(h.cover), at, r * 1.4, z1, n, shade(h.roofColour, 0.5), 0, 0, true)
  sweep(brush.base(h.cover), at, r * 1.4, z1, tip, n, h.roofColour, Math.max(0.4, s.curve))
  spike(brush, at, tip - 0.4, 1.8, s.metal)
  orb(brush.detail('glow'), at, tip + 1.6, 0.16, s.light)
}

/** Tower that widens at the top, with a study full of light under a crooked hat. */
export function mageTower(brush: Brush, at: Pt, r: number, z0: number, z1: number, h: Pick<Shell, 'wall' | 'roofColour' | 'cover' | 'windows'>, s: Pick<Spell, 'metal' | 'light' | 'degree'>, rng: Rng): void {
  const m = brush.base('masonry'), n = 12, trim = shade(h.wall, 1.1), study = 3, neck = z1 - study, wide = r * 1.45
  frustum(m, at, r, z0, r * 0.8, neck - r, n, h.wall); frustum(m, at, r * 0.8, neck - r, wide, neck, n, shade(h.wall, 0.9))
  frustum(m, at, wide, neck, wide, z1, n, h.wall); rings(brush, at, wide, neck + 0.7, n, 6, h, trim, false, 1.7)
  for (let z = neck - r - 2.6, k = 0; z > z0 + 2; z -= 3, k++) rings(brush, at, r * 0.88, z, n, 3, h, trim, false, 1.3)
  // The hat leans a little more with every piece.
  const cover = brush.base(h.cover), turn = rng.range(0, 6.28), d: Pt = [Math.cos(turn), Math.sin(turn)], rows = [[0, wide * 1.32, 0], [0.16, wide * 0.86, 0], [0.42, wide * 0.5, 0.1], [0.72, wide * 0.22, 0.32], [1, 0, 0.75]] as const, tall = r * 4.2
  disc(cover, at, wide * 1.32, z1, n, shade(h.roofColour, 0.5), 0, 0, true)
  const row = ([t, q, lean]: readonly [number, number, number]): V3[] => circle(add(at, scale(d, lean * r)), Math.max(q, 0.01), n).map(([x, y]): V3 => [x, y, z1 + t * tall])
  for (let k = 0; k + 1 < rows.length; k++) { const a = row(rows[k]!), b = row(rows[k + 1]!); a.forEach((p, i) => { const j = (i + 1) % n; cover.polygon(rows[k + 1]![1] ? [p, a[j]!, b[j]!, b[i]!] : [p, a[j]!, b[i]!], h.roofColour) }) }
  const tip = add(at, scale(d, 0.75 * r)), z = z1 + tall
  crystal(brush.base('glow'), tip, z + 0.35, r * 0.28, r * 1.15, s.light, turn, 0.16)
  // Rings of a star globe around the crystal.
  if (s.degree > 0.55) for (const tilt of [0.35, -0.6]) {
    const metal = brush.detail('metal'), q = r * 0.95, mid = z + 0.35 + r * 0.5, p = (i: number): V3 => { const a = (i / 12) * Math.PI * 2; return [tip[0] + Math.cos(a) * q, tip[1] + Math.sin(a) * q * Math.cos(tilt), mid + Math.sin(a) * q * Math.sin(tilt)] }
    for (let i = 0; i < 12; i++) metal.beam(p(i), p(i + 1), 0.07, 0.07, s.metal)
  }
}

/** Crystals growing out of a surface. */
export function cluster(brush: Pick<Brush, 'base'>, at: Pt, z: number, size: number, c: Rgb, r: Rng): void {
  const n = r.int(3, 5)
  for (let i = 0; i < n; i++) { const a = r.range(0, 6.28), d = i ? size * r.range(0.4, 0.75) : 0, k = i ? r.range(0.4, 0.75) : 1; crystal(brush.base('glow'), [at[0] + Math.cos(a) * d, at[1] + Math.sin(a) * d], z - 0.2, size * 0.3 * k, size * 2.4 * k, mix(c, [255, 255, 255], r.range(0, 0.25)), a, 0, 0.04, [Math.cos(a) * 0.16 * (i ? 1 : 0), Math.sin(a) * 0.16 * (i ? 1 : 0)]) }
}
