import { circle, mix, shade, type Beacon, type MeshBuffer, type Rgb } from '../../core/mesh.ts'
import { disc, Frame, frustum, sweep } from './frame.ts'
import { IRON, TIMBER, TIMBER_DARK } from './palette.ts'

/** What a piece is made of; who draws decides which material that is. */
export type Piece = 'stone' | 'trim' | 'wood' | 'roof' | 'glow'
export type Puts = (piece: Piece, draw: (b: MeshBuffer) => void) => void
export interface LighthouseLook { stone: Rgb; trim: Rgb; roof: Rgb; /** Wide painted rings around the shaft. */ band?: Rgb; /** The roof sweeps up. */ curve?: number }

/** Fire behind the glass, and a window lit from within. */
export const FLAME: Rgb = [255, 176, 84]
const DARK: Rgb = [44, 42, 42]
/** Height of the gallery against the radius of the foot, and how wide the tower still is up there. */
const TALL = 5, NECK = 0.66
/** Width of the tower at a share of its height: broad at the foot, then almost straight. */
const waist = (t: number): number => NECK + (1 - NECK) * (1 - t) ** 1.7

/**
 * A tall round tower with a fire behind glass, for the end of a breakwater, a cape or any other place.
 * `r` is the radius of its foot at height `z`, `low` is where its stones start in the ground; `f` looks out of its door.
 * With a `step` it stands on a low round terrace of this width with stairs before the door. Returns its fire.
 */
export function drawLighthouse(put: Puts, f: Frame, r: number, z: number, low: number, look: LighthouseLook, step = 0): Beacon {
  const { at } = f, n = r > 2.4 ? 14 : 12, h = r * TALL, floor = z + (step ? 0.75 : 0), top = floor + h, wide = r + step
  if (step) put('stone', b => {
    frustum(b, at, wide + 0.12, low, wide, floor - 0.16, n, shade(look.stone, 0.8)); frustum(b, at, wide + 0.1, floor - 0.16, wide + 0.1, floor, n, look.trim); disc(b, at, wide + 0.1, floor, n, shade(look.trim, 0.94))
    for (let i = 0; i < 3; i++) f.box(b, wide * 0.9, wide + 0.95 - i * 0.3, -1.05, 1.05, low, z + 0.25 * (i + 1) - 0.02, shade(look.trim, 0.98))
  })
  // The shaft goes up in rings, so painted ones have a clean edge and bare stone is not of one tone.
  put('stone', b => {
    if (!step) frustum(b, at, r + 0.25, low, r + 0.2, floor + 0.05, n, shade(look.stone, 0.8))
    frustum(b, at, r + 0.18, floor, r + 0.14, floor + 0.6, n, shade(look.stone, 0.86)); disc(b, at, r + 0.14, floor + 0.6, n, look.trim, 0, r * 0.9)
    const rings = 9
    for (let i = 0; i < rings; i++) { const a = i / rings, e = (i + 1) / rings, painted = look.band && (i % 4 === 2 || i % 4 === 3); frustum(b, at, r * waist(a), floor + (i ? h * a : 0.5), r * waist(e), floor + h * e, n, painted ? look.band! : shade(look.stone, look.band ? 1 : 0.97 + (i % 2) * 0.05)) }
  })
  const neck = r * NECK, out = r * 1.04, walk = top + r * 0.2, rail = Math.min(1.05, r * 0.5)
  put('trim', b => {
    frustum(b, at, neck, top - r * 0.12, out, walk, n, look.trim); frustum(b, at, out, walk, out, walk + 0.12, n, shade(look.trim, 0.9)); disc(b, at, out, walk + 0.12, n, shade(look.stone, 0.9))
    const posts = circle(at, out - 0.08, n), bar = 0.07
    posts.forEach((p, i) => { const q = posts[(i + 1) % n]!; b.box(p, [1, 0], bar, bar, walk + 0.1, walk + 0.12 + rail, IRON); for (const k of [1, 0.5]) b.beam([...p, walk + 0.12 + rail * k], [...q, walk + 0.12 + rail * k], bar * 0.8, bar * 0.8, IRON) })
  })
  // The lamp room: eight posts, glass between them and the fire inside.
  const lamp = walk + 0.12, room = r * 0.5, sill = lamp + r * 0.2, eave = sill + r * 0.92
  put('stone', b => { frustum(b, at, room + 0.08, lamp, room + 0.08, sill, 8, look.trim); frustum(b, at, room + 0.05, eave, room + 0.12, eave + 0.12, 8, look.trim) })
  put('glow', b => frustum(b, at, room * 0.88, sill, room * 0.88, eave, 8, FLAME))
  put('trim', b => { for (const p of circle(at, room, 8)) b.box(p, [1, 0], 0.12, 0.12, sill, eave, IRON) })
  const peak = eave + r * 0.95
  put('roof', b => sweep(b, at, room + r * 0.2, eave + 0.1, peak, 8, look.roof, look.curve ?? 0.35)); put('wood', b => disc(b, at, room + r * 0.2, eave + 0.1, 8, TIMBER_DARK, 0, 0, true))
  // A ball and a vane that points out to where the door looks.
  put('trim', b => {
    frustum(b, at, 0.05, peak - 0.15, 0.04, peak + 1.1, 6, IRON); frustum(b, at, 0.05, peak + 0.05, 0.2, peak + 0.22, 8, IRON); frustum(b, at, 0.2, peak + 0.22, 0.04, peak + 0.4, 8, IRON)
    f.box(b, -0.5, 0.55, -0.02, 0.02, peak + 0.8, peak + 0.87, IRON, true); f.box(b, -0.62, -0.25, -0.02, 0.02, peak + 0.68, peak + 0.99, IRON, true)
  })
  // The door with a lamp over it, and small windows up the winding stair.
  const face = (t: number) => r * waist(t), tall = 2.2
  put('trim', b => f.box(b, face(0) * 0.8, r + 0.3, -0.8, 0.8, floor, floor + tall + 0.3, look.trim)); put('wood', b => f.box(b, face(0) * 0.8, r + 0.36, -0.55, 0.55, floor, floor + tall, TIMBER))
  put('trim', b => { f.box(b, r + 0.2, r + 0.62, -0.04, 0.04, floor + tall + 0.62, floor + tall + 0.7, IRON, true) }); put('glow', b => f.box(b, r + 0.44, r + 0.62, -0.09, 0.09, floor + tall + 0.36, floor + tall + 0.6, FLAME, true))
  const windows = r > 2.4 ? 5 : 3
  for (let i = 0; i < windows; i++) {
    const a = 1.9 + i * 1.5, t = 0.3 + (i * 0.58) / windows, k = face(t), y = floor + h * t, g = new Frame(at, [f.dir[0] * Math.cos(a) - f.dir[1] * Math.sin(a), f.dir[1] * Math.cos(a) + f.dir[0] * Math.sin(a)]), w = Math.min(0.3, r * 0.1), high = Math.min(1.25, r * 0.42)
    put('trim', b => { g.box(b, k * 0.85, k + 0.07, -w - 0.12, w + 0.12, y - 0.12, y + high + 0.14, look.trim, true); g.box(b, k * 0.85, k + 0.1, -w, w, y, y + high, i % 2 ? DARK : mix(DARK, FLAME, 0.35), true) })
  }
  return { at: [...at, (sill + eave) / 2], room }
}
